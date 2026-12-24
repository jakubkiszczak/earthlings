# Wspólny świat, konta i zapis (etap 2: prototyp online)

## Uruchomienie
- `npm run server` – serwer Colyseus (`server/index.ts`) na `ws://127.0.0.1:2567`; `HOST` i `PORT` w zmiennych środowiska. Słucha tylko na tym komputerze.
- `npm run dev` łączy się z nim sam. Bez serwera gra działa solo, jak dotąd. Serwer trzeba uruchomić przed wejściem do gry (gdy go nie było na starcie, gra nie ponawia prób).
- Adres (`serverUrl` w `src/net/online.ts`): `VITE_SERVER_URL` przy budowaniu; `?server=<port>` – inny port na tym komputerze (testy); `?server=off` – solo. Pełnego adresu w linku celowo nie przyjmujemy (obcy serwer podsunięty linkiem).
- Wersja na GitHub Pages nie ma adresu serwera, więc jest solo.
- Dagastus (katedra): z `ANTHROPIC_API_KEY` w środowisku serwera odpowiada model Claude (`DAGASTUS_MODEL` zmienia model, `DAGASTUS_AI=off` wyłącza), bez klucza – gotowe wskazówki. Klucza nie wolno wpisać do repozytorium ani do zmiennych `VITE_*` (trafiłby do publicznej strony).

## Co jest wspólne, a co nie (kroki 1 i 2)
- Wspólne od kroku 2: potwory (ruch, atak, zdrowie, odradzanie), ich obrażenia, exp, łup, party, strażnicy (jako zasada dla potworów), strzał z katapulty i pomoc przy niej.
- Mieszkańcy Stilden walczący z potworami za murami (`folk` w konstruktorze `MobWorld`, opis w `miasto.md`) zadają obrażenia na serwerze, tak jak strażnicy.
- Wspólne: obecność, ruch, wygląd i wyposażenie, poziom, pasek zdrowia (gdy ranny), łódź, czat ogólny z dymkami, gracze na minimapie.
- Nadal u każdego osobno (w zapisie postaci, nie we wspólnym świecie): złoto, skrzynie, zadania, NPC, drzewa i złoża, rekiny, ściany ognia (zadają obrażenia przez `act`, ale potwór z serwera ich nie omija). Postać żyje w `localStorage`, więc poziom, wyposażenie, Szczęście i zdrowie maksymalne serwer bierze od gracza na słowo do kroku 3 (konta i baza); obrażenia przycina do możliwych (`BALANCE.online.mobs.hit`).

## Konta i zapis (krok 3)
- Gra z adresem serwera pokazuje prawdziwe logowanie (`src/ui/menu.ts`): konto, nowe konto, zmiana hasła kodem z e-maila albo „Play without an account” (solo, zapis w przeglądarce). Wersja www bez adresu serwera działa jak dawniej.
- Serwer: `server/db.ts` (baza i migracje – wykonanych nie zmieniać, tylko dopisywać), `server/accounts.ts` (konta, postacie, zapis, wejście do świata), `server/api.ts` (adresy `/api/…`). Gra: `src/net/account.ts` (`Account` – sesja i zapis w tle, `GameStore` – konto albo `localStorage`, reszta gry nie rozróżnia).
- Baza: `DATABASE_URL` → PostgreSQL; bez niego PGlite (PostgreSQL w procesie serwera) w `DATA_DIR` (`.data/`, poza repozytorium; `:memory:` – tylko w pamięci, testy). Jeden proces serwera na jeden katalog.
- Zmienne: `ALLOWED_ORIGINS` (strony z grą, po przecinku; ten komputer zawsze wolno), `TRUST_PROXY=1` (adres gracza z `X-Forwarded-For`, tylko za własnym serwerem pośredniczącym), `GUESTS=on` (wejście bez konta – testy), `IMPORT=on|off` (przenoszenie postaci z przeglądarki; domyślnie tylko na serwerze lokalnym).
- Hasła: Argon2id, 10–128 znaków, lista najprostszych odrzucana. Token sesji: w bazie tylko skrót, w grze `sessionStorage` karty. Limity (`BALANCE.account`): na 15 min 10 nieudanych logowań z adresu i 60 na jeden login, 10 nowych kont na godzinę z adresu. Zmiana hasła zamyka pozostałe sesje. Odpowiedzi nie zdradzają, czy konto istnieje (poza zajętą nazwą przy rejestracji).
- Poczta: dostawca jeszcze niewybrany – serwer lokalny zapisuje wiadomości do `.data/mail/`, na innym adresie zmiana hasła e-mailem odpowiada, że jest niedostępna.
- Zapis: cała postać (`SavedChar`) jako JSON + kolumny do wyszukiwania; skrzynia przy fontannie na koncie. Zapisuje tylko karta, która ostatnio otworzyła konto (`writer`), starsze zapisy odpadają (`seq`).
- Strażnik postępu (`src/logic/guard.ts`, `audit`): serwer porównuje kolejne zapisy i obcina to, czego nie da się wyjaśnić łupem i doświadczeniem rozdanymi w pokoju (`Grants`), sklepem, rzemiosłem, jednorazową nagrodą albo zbieractwem w możliwym tempie (`BALANCE.guard`). Odrzucone rzeczy trafiają do tabeli `denials`, gracz dostaje komunikat. **Każde nowe źródło złota, doświadczenia albo przedmiotów trzeba dopisać w `guard.ts`**, inaczej konto straci nagrodę.
- Czego strażnik nie sprawdza: samych wyników minigier, liczby zabitych zombie w zadaniu Liwii, liczników zleceń Walle'a i Gorma (nagrodę daje raz), odkrytej mapy, odwiedzenia skrzyń i obrażeń zgłaszanych przez gracza. Postęp zdobyty po zerwaniu połączenia (potwory lokalne) nie wchodzi do zapisu konta.
- Do świata wchodzi się z `token` i `char`: imię, rasa, klasa i wygląd są z bazy, poziom najwyżej taki, jaki wynika z zapisu. Odmowa 4003 – brak konta albo sesji.
- Testy: `tests/guard.test.ts`, `tests/accounts.test.ts` (HTTP, pokój, baza w pamięci), `e2e/account.spec.ts`.

## Podział kodu
- `src/logic/online.ts` – typy wiadomości, sprawdzanie danych (`cleanJoin`, `cleanPose`, `cleanGear`, `cleanChat`), mapa przejść z `world.json` (`onlineMap`, `passageOk`) i `Presence` (gracze, ruch, widoczność, limit czatu). Bez grafiki i sieci.
- `server/room.ts` – pokój `world`: jeden na cały świat (GDD mówi o pokoju na sekcję; jeden pokój pozwala widzieć graczy przez granicę komórek, podział dojdzie przy większym ruchu). Bez stanu schema: co takt każdy dostaje `snap` tylko z graczami w zasięgu.
- `src/net/online.ts` – połączenie, ponawianie po zerwaniu (4–6 s), wysyłanie pozy. `src/game/players.ts` (`OtherPlayers`) – rysowanie innych graczy.
- Liczby: `BALANCE.online` (takt 10/s, zasięg, najszybszy ruch, tolerancje, czat, 60 graczy).

## Potwory, walka i party (krok 2)
- `server/world.ts` wczytuje siatki chodzenia z `assets/generated/world` (`server/png.ts` – odczyt PNG bez bibliotek), z budowlami stawianymi kodem (`src/logic/structcells.ts`). `src/logic/mobmap.ts` – teren dla potworów, `src/logic/mobspawn.ts` – rozmieszczenie (to samo co w grze solo), `src/logic/mobworld.ts` (`MobWorld`) – takt potworów, trafienia, efekty, punkty wkładu.
- W grze: `src/game/netmobs.ts` (`NetMobs`) nakłada stan z serwera na `MobManager` (`setNet`); bez serwera działa dotychczasowa symulacja.
- Party (`src/logic/party.ts`, okno `src/ui/party.ts`, klawisz P, `BALANCE.party`): do 5 osób, ustawia zakładający. Exp: po równo (różnica poziomów do 15) albo wg wkładu. Łup: kto podniesie / losowo / wg wkładu. Dzielą osoby żywe w zasięgu 1100 tekseli.
- Wkład = obrażenia + wsparcie: leczenie osoby walczącej z potworem (1 pkt za 1 zdrowia), 20% obrażeń osoby pod Błogosławieństwem, 1% zdrowia potwora za sekundę ogłuszenia, unieruchomienia, zamrożenia, klątwy i osłabienia. Wsparcie – najwyżej połowa zdrowia potwora.

## Wiadomości
- Gra → serwer: wejście (`JoinOptions`), `pose`, `info` (wyposażenie, poziom), `chat` (tekst albo `{ party, text }`), `sense`, `act` (trafienia i efekty), `aid`, `stone`, `take`, `party`, `powder`, `ask` (pytanie do Dagastusa, tylko z wnętrza katedry).
- Serwer → gra: `hello` (liczba graczy), `snap` (`enter`, `leave`, `poses`), `chat`, `sys`, `fix` (cofnięcie postaci), `mobs`, `mobev`, `reward`, `loot`, `took`, `aid`, `stone`, `party`, `invite`, `oracle`.
- Poza (`Pose`): `bl` – balon gracza (miejsce, kierunek, klatka, wysokość, czy w koszu), `tr` – drzewo nad głową półolbrzyma (klatki atlasu). `stone` ma opcjonalne 6. pole: `bomb` albo `tree:<klatki>` – wygląd pocisku; obrażenia jak zwykle przez `act`.
- Odmowy: 4001 – złe dane, 4002 – imię zajęte; zamknięcie 4100 – ta sama postać weszła z innej karty (stara karta gra dalej solo). `key` (id postaci z zapisu) jest tajny, nie trafia do innych.

## Zasady, o których łatwo zapomnieć
- Ruch: przeskok większy niż `maxSpeed` × czas przechodzi tylko znanym przejściem (portal, odrodzenie, zwój, mgła na morzu). **Nowe miejsce teleportu** trzeba dodać do `onlineMap`, inaczej serwer cofnie postać. Kolizji ze ścianami serwer jeszcze nie sprawdza.
- Kierunek postaci idzie jako oktant świata (`worldOct` / `dirOfOct` w `src/world/view.ts`), bo każdy może mieć inaczej obrócony widok.
- Poza ma czas nadania (`t`); odbiorca odtwarza ruch 0,25 s z tyłu. Bez tego postać szarpie (zegary gracza i serwera się mijają).
- Nowe animacje bohatera (`hero_<DIR>_<nazwa><k>`) przechodzą same; nazwa 2–10 małych liter.
- Haki `place` i `warp` z `window.__game` serwer uzna za oszustwo i cofnie postać – w testach online używać `goTo`.
- Testy: `tests/online.test.ts` (zasady), `tests/server.test.ts` (prawdziwy serwer), `e2e/online.spec.ts` (dwie przeglądarki, portal, awaria serwera). Jeden plik e2e: `npx playwright test 'e2e/online\.spec'` (samo „online” pasuje też do nazwy folderu `wieza-online`).

## Moderacja i panel (krok 6)
- Opis w `docs/claude/panel.md`. Serwer gry tworzy `Moderation` i `Hub` (`server/index.ts`) i otwiera panel na `ADMIN_PORT` (2580, tylko 127.0.0.1; `ADMIN=off` wyłącza – testy e2e).
- Logowanie i wejście do świata sprawdzają blokadę; wyrzucenie i blokada zamykają połączenie kodem `CLOSE_STAFF` (4105) po wiadomości `staff` – gra pokazuje okno i nie łączy się ponownie. Wyciszenie odrzuca czat; czat jest zapisywany (30 dni).
- `POST /api/bugs` – zgłoszenie z gry (opis, miejsce, zrzut JPEG albo nagranie WebM do 10 s).
- Poza (`Pose`): `mt` – w siodle (1 – jazda, 2 – kłus); koń albo kucyk wynika z rasy.
- Fryzura u Clary: `info` niesie opcjonalne `look` (serwer przyjmuje z niego tylko włosy – `restyle`), zapis sprawdza `audit`: zmiana włosów kosztuje `BALANCE.stylist.price`, bez złota zostaje poprzednia. Tak samo reset u Dagastusa.
- Dusze w przedmiotach: `audit` liczy przedmiot i jego dusze osobno (`count`), więc włożenie nic nie kosztuje, a wymyślona dusza odpada; wyjęcie (`sockets`, `extracted`) kosztuje `BALANCE.souls.extract`, bez złota ekwipunek i skrzynia wracają do poprzedniego zapisu.
- Tornemia to osobny obszar (`OnlineMap.tornemia`): miasto i okolice (`tornemia.land`, komórki 40–44 × −1…3), wejście tylko w okolice `tornemia.start` (zwój), wyjście do Stilden. Ceny jej sklepów są w `PRICE` (`src/logic/guard.ts`, z `STOCK`).
