# Wdrożenie: glastemia.com + serwer gry (jeden VPS)

Plan adresów:

| Adres | Co tam jest | Skąd |
| --- | --- | --- |
| `www.glastemia.com` (i `glastemia.com` → przekierowanie) | strona-wizytówka | folder `glastemia_website` |
| `play.glastemia.com` | gra (pliki statyczne, ok. 640 MB) | `build_tmp/www` |
| `api.glastemia.com` | serwer gry: konta, zapis, wspólny świat (WebSocket) | `npm run server` |
| panel superadmina | bez publicznego adresu, tylko przez tunel SSH | port 2580 na serwerze |

Zasada: haseł, kluczy i pliku `/etc/glastemia.env` nie wpisujemy do repozytorium ani do czatu.

## 1. Zakup VPS
Zwykły hosting WWW (PHP) nie uruchomi serwera gry: potrzebny jest stale działający proces Node.js. Potrzebny VPS z dostępem root, Debian 12 lub nowszy, co najmniej 2 GB RAM (zalecane 4 GB) i 30 GB dysku.
Serwer gry bez graczy zajmuje ok. 180 MB RAM (pomiar na Macu); pod obciążeniem nie był mierzony. W grze jest limit 60 graczy naraz.
Domena zostaje tam, gdzie jest – może wskazywać na VPS w dowolnej firmie.

## 2. Klucz SSH (na Macu)
```bash
ssh-keygen -t ed25519
```
```bash
cat ~/.ssh/id_ed25519.pub
```
Wypisaną linię (klucz publiczny) wklej w panelu VPS albo dodaj na serwerze do `~/.ssh/authorized_keys`. Potem sprawdź wejście: `ssh root@ADRES_IP`.
Dopiero gdy logowanie kluczem działa, wyłącz logowanie hasłem (`PasswordAuthentication no` w `/etc/ssh/sshd_config`, `systemctl reload ssh`). Nie zamykaj przy tym otwartej sesji, dopóki druga się nie zaloguje.

## 3. DNS (panel domeny → strefa DNS)
Zastąp obecny rekord A adresem IP serwera:

| Typ | Nazwa | Wartość |
| --- | --- | --- |
| A | `@` | ADRES_IP |
| A | `www` | ADRES_IP |
| A | `play` | ADRES_IP |
| A | `api` | ADRES_IP |

Nie dodawaj rekordów AAAA, jeśli VPS nie ma działającego IPv6. Rekordów MX i TXT (poczta) nie ruszaj. Sprawdzenie na Macu: `dig +short api.glastemia.com` ma pokazać ADRES_IP. Zmiana zwykle działa w ciągu godzin, czasem do doby.

## 4. Programy na serwerze (jako root)
```bash
apt update && apt -y upgrade && apt -y install git curl rsync sudo ufw postgresql caddy unattended-upgrades
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt -y install nodejs
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
```
Porty 2567 (gra), 2580 (panel) i 5432 (baza) mają pozostać zamknięte.

## 5. Użytkownik, baza i kod
```bash
adduser --system --group --home /srv/glastemia --shell /bin/bash glastemia
sudo -u postgres createuser glastemia && sudo -u postgres createdb -O glastemia glastemia
mkdir -p /srv/www/site /srv/www/play
sudo -u glastemia git clone --depth 1 https://github.com/jakubkiszczak/earthlings.git /srv/glastemia/app
cd /srv/glastemia/app && sudo -u glastemia npm ci && sudo -u glastemia npm run build:admin
```
Baza nie ma hasła: wpuszcza lokalnego użytkownika systemu `glastemia` przez gniazdo. Tabele serwer tworzy sam przy pierwszym starcie.

Plik `/etc/glastemia.env`:
```
HOST=127.0.0.1
PORT=2567
DATABASE_URL="postgresql://glastemia@/glastemia?host=/var/run/postgresql"
DATA_DIR=/srv/glastemia/data
ALLOWED_ORIGINS=https://play.glastemia.com
TRUST_PROXY=1
IMPORT=off
```
`IMPORT=off` jest konieczne: przy `HOST=127.0.0.1` serwer inaczej uzna się za testowy i pozwoli wgrywać postacie z przeglądarki.
`ANTHROPIC_API_KEY` (rozmowy z Dagastusem przez Claude) jest opcjonalny i płatny; bez niego są gotowe wskazówki.
```bash
chmod 600 /etc/glastemia.env
```

Plik `/etc/systemd/system/glastemia.service`:
```
[Unit]
Description=Glastemia game server
After=network.target postgresql.service

[Service]
User=glastemia
WorkingDirectory=/srv/glastemia/app
EnvironmentFile=/etc/glastemia.env
ExecStart=/usr/bin/npm run server
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```
```bash
systemctl daemon-reload && systemctl enable --now glastemia
```
```bash
journalctl -u glastemia -n 20
```
W dzienniku ma być `Konta: baza PostgreSQL`.

## 6. Caddy (HTTPS sam się wystawia i odnawia)
Plik `/etc/caddy/Caddyfile`:
```
glastemia.com {
	redir https://www.glastemia.com{uri} permanent
}
www.glastemia.com {
	root * /srv/www/site
	encode gzip zstd
	file_server
}
play.glastemia.com {
	root * /srv/www/play
	encode gzip zstd
	file_server
}
api.glastemia.com {
	reverse_proxy 127.0.0.1:2567
}
```
```bash
caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
```

## 7. Wysłanie strony i gry (na Macu)
```bash
rsync -av --exclude CNAME ~/Downloads/Glastemia/glastemia_website/ root@ADRES_IP:/srv/www/site/
```
```bash
cd ~/wieza-online && VITE_SERVER_URL=wss://api.glastemia.com npx vite build --outDir build_tmp/www --emptyOutDir
```
```bash
rsync -av --delete ~/wieza-online/build_tmp/www/ root@ADRES_IP:/srv/www/play/
```
Adres serwera jest wpisywany do gry przy budowaniu. Zwykłe `npm run build` daje wersję solo (tę z GitHub Pages).

## 8. Konto superadmina
Na serwerze, w terminalu (hasło i sekret kodów pokazują się raz – zapisz je w menedżerze haseł):
```bash
cd /srv/glastemia/app && set -a && . /etc/glastemia.env && set +a && sudo -E -u glastemia npm run admin -- create TWOJ_LOGIN
```
Wejście do panelu: na Macu `ssh -N -L 2580:127.0.0.1:2580 root@ADRES_IP`, potem http://127.0.0.1:2580.

## 9. Kopie zapasowe
Plik `/etc/cron.daily/glastemia-backup` (potem `chmod 700`):
```
#!/bin/sh
umask 077
mkdir -p /var/backups/glastemia
sudo -u postgres pg_dump -Fc glastemia > /var/backups/glastemia/$(date +%F).dump
```
Raz w tygodniu skopiuj ostatni plik poza VPS, a najstarsze kopie usuwaj ręcznie. Raz przećwicz odtworzenie do pustej bazy (`pg_restore`).

## 10. Aktualizacja gry
1. Panel → przerwa techniczna (gracze dostają odliczanie).
2. Serwer: `cd /srv/glastemia/app && sudo -u glastemia git pull && sudo -u glastemia npm ci && sudo -u glastemia npm run build:admin && systemctl restart glastemia`.
3. Mac: budowanie i `rsync` gry z punktu 7. Gra i serwer mają być z tej samej wersji kodu.
4. Sprawdź wejście do gry, potem „Otwórz wejścia”, jeśli są nadal zamknięte.

## 11. Sprawdzenie
- https://www.glastemia.com i https://play.glastemia.com otwierają się z kłódką, http i adres bez `www` przekierowują.
- Nowe konto → postać → świat; drugie konto w innej przeglądarce: gracze się widzą i czat działa.
- Po `systemctl restart glastemia` postać ma ten sam poziom i ekwipunek.
- Z Maca `nc -zv -w 3 ADRES_IP 2567` i to samo dla 2580 oraz 5432 – połączenie ma się nie udać.

## Do zrobienia w kodzie przed wpuszczeniem obcych graczy
- **Poczta**: kody zmiany hasła serwer zapisuje dziś do plików w `DATA_DIR/mail`, nic nie wysyła. Trzeba dopisać wysyłkę przez dostawcę poczty.
- **`glastemia.com/contact`**: gra podaje ten adres przy odwołaniach od kar, a strony nie ma.
- **Polityka prywatności i regulamin**: serwer przechowuje e-maile, adresy IP i czat. Fonty strony ładują się z Google – lepiej trzymać je u siebie.
- **Przycisk „Coming soon”** na stronie: podmienić na link do `https://play.glastemia.com`.
- **Test obciążenia** z większą liczbą graczy.
