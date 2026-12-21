# Panel superadmina

Dokument zatwierdzony przez autora: „Glastemia – panel superadmina” (Claude Doc, https://claude.ai/artifact/8RLwG6BcxqLPFzSNGMmuYV). Ustalenia: wersja PL i EN, adres odwołań `glastemia.com/contact` (`APPEAL` w `server/moderation.ts`), superadmin bez limitu przy dawaniu złota i przedmiotów, lista zgłoszonych błędów (automatyczna analiza przez Claude – później).

## Gdzie co jest
- `server/admin.ts` – serwer panelu: `createAdmin`, `AdminAuth` (Argon2 + TOTP, sesja 15 min bezczynności / 12 h, `confirm` – ponowny kod), `adminApp` (adresy `/admin-api/*`, nagłówki CSP, `X-Frame-Options: DENY`, żądania tylko z tej samej strony) i statyczne `dist-admin/`.
- `server/totp.ts` – kody z aplikacji (RFC 6238, test z wektorem RFC w `tests/admin.test.ts`).
- `server/moderation.ts` – kary (`punish`, `lift`, `banned`, `muted`, `warnings`), ślady (logowania, sesje gry `plays`, zdarzenia, czat), `sweep` usuwa stare dane wg `KEEP` (logowania 90 dni, czat 30, zdarzenia 180), zgłoszenia błędów (`bug`).
- `server/hub.ts` – łącznik z pokojem świata (`online`, `kick`, `announce`, `maintenance`), szczyt dzienny, zamknięte wejścia (`closedAt`).
- `server/admin-cli.ts` – `npm run admin -- create|new-code|disable <login>` (hasło i sekret TOTP pokazane raz w terminalu; z PGlite serwer musi być zatrzymany).
- Baza: migracja 2 w `server/db.ts` (`logins`, `plays`, `events`, `chat`, `penalties`, `admins`, `admin_sessions`, `audit` bez kluczy obcych, `bugs`, `accounts.notes`).
- Strona: `admin/` (`main.ts` – ekrany, `i18n.ts` – PL/EN, `style.css` – leśny wieczór, pergaminowe karty liczb), `vite.admin.config.ts`, `npm run build:admin` → `dist-admin/` (poza repozytorium i poza GitHub Pages), `npm run dev:admin` – podgląd na 5299 z proxy do 2580.

## Uruchomienie
`npm run server` otwiera też panel na `http://127.0.0.1:2580` (`ADMIN_PORT`, `ADMIN_HOST`, `ADMIN=off`). Przed pierwszym wejściem: `npm run build:admin` i `npm run admin -- create <login>`.

## Gra
- Logowanie i wejście do świata sprawdzają blokadę (komunikat z datą końca i adresem odwołań). Blokada i wyrzucenie rozłączają od razu: wiadomość `staff` + zamknięcie `CLOSE_STAFF` (4105) – gra pokazuje okno (`staffNotice` w `src/main.ts`) i nie łączy się sama.
- Wyciszenie: czat odrzucany z powodem; czat ogólny i party zapisywany w `chat`.
- Ostrzeżenie: okno przy następnym wejściu do świata.
- Przerwa techniczna: wejścia zamknięte od razu, odliczanie 60/30/10 s, potem rozłączenie wszystkich; „Otwórz wejścia” w panelu.
- Zdarzenia z zapisu postaci (`Accounts.save`): awans, przyrost złota ≥ 5000, odrzucony postęp (alert na pulpicie).
- Zgłoszenie błędu: ikonka robaczka w pasku skrótów (lewy górny róg, `BUG_ICON` w `src/ui/hud.ts` – rysowana kodem) albo Ustawienia → „Report a bug”. Okno (`reportBug` w `src/main.ts`): instrukcja w 3 krokach, opis, zrzut sceny (JPEG ≤ 1280 px, `grabShot`) albo nagranie płótna gry do 10 s (`recordClip`, MediaRecorder WebM 700 kb/s, bez okien HTML), podgląd przed wysłaniem. `POST /api/bugs` (do 5,3 MB, 6 na godzinę z adresu); wideo w kolumnie `bugs.video` (migracja 3), w panelu przycisk „Nagranie”.

## Statystyki (ekran „Statystyki”, `stats` w `admin/main.ts`)
- `GET /admin-api/stats/online?from&to` (daty RRRR-MM-DD, `to` włącznie, najwyżej 400 dni – inaczej `bad_range`; domyślnie 7 dni): liczba różnych kont grających w każdym przedziale (godzina przy zakresie ≤ 7 dni, inaczej doba) z tabeli `plays`; wykres `lineChart` (SVG, linia i pole, celownik z dymkiem, tabela danych w `<details>`). Pulpit ma ten wykres za 7 dni.
- `GET /admin-api/stats/report?from&to`: gracze, sesje, łączny czas (sesje przycięte do okresu), nowe konta, średni czas na gracza i na sesję, wiersze na konto. Gotowe zakresy: 7 i 30 dni, bieżący miesiąc, bieżący rok. Eksport CSV raportu (podsumowanie, gracze, szereg czasowy).
- Lista graczy: zaznaczanie wierszy (i całej strony) i eksport zaznaczonych do CSV (`csv()`: separator `;`, BOM, ochrona przed formułami – komórka zaczynająca się od = + - @ dostaje `'`); e-mail w eksporcie zamaskowany.

## Nie ma jeszcze
Klucze dostępu (passkey) – na razie tylko kod z aplikacji; inne role niż superadmin; ostatnia kopia zapasowa (pole „brak” do czasu hostingu); blokada po IP; mapa na żywo; analiza zgłoszeń przez Claude; wideo w zgłoszeniu; poprawki postaci tylko, gdy postać jest poza światem.
