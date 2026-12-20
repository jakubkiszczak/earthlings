# Wspólny świat (etap 2: prototyp online)

## Uruchomienie
- `npm run server` – serwer Colyseus (`server/index.ts`) na `ws://127.0.0.1:2567`; `HOST` i `PORT` w zmiennych środowiska. Słucha tylko na tym komputerze.
- `npm run dev` łączy się z nim sam. Bez serwera gra działa solo, jak dotąd. Serwer trzeba uruchomić przed wejściem do gry (gdy go nie było na starcie, gra nie ponawia prób).
- Adres (`serverUrl` w `src/net/online.ts`): `VITE_SERVER_URL` przy budowaniu; `?server=<port>` – inny port na tym komputerze (testy); `?server=off` – solo. Pełnego adresu w linku celowo nie przyjmujemy (obcy serwer podsunięty linkiem).
- Wersja na GitHub Pages nie ma adresu serwera, więc jest solo.

## Co jest wspólne, a co nie (krok 1)
- Wspólne: obecność, ruch, wygląd i wyposażenie, poziom, pasek zdrowia (gdy ranny), łódź, czat ogólny z dymkami, gracze na minimapie.
- Nadal u każdego osobno: potwory, łup, obrażenia, exp, złoto, skrzynie, NPC, drzewa i złoża. Postać żyje w `localStorage`, więc poziom i wyposażenie serwer bierze od gracza na słowo. Walka na serwerze – krok 2, konta i baza – krok 3.

## Podział kodu
- `src/logic/online.ts` – typy wiadomości, sprawdzanie danych (`cleanJoin`, `cleanPose`, `cleanGear`, `cleanChat`), mapa przejść z `world.json` (`onlineMap`, `passageOk`) i `Presence` (gracze, ruch, widoczność, limit czatu). Bez grafiki i sieci.
- `server/room.ts` – pokój `world`: jeden na cały świat (GDD mówi o pokoju na sekcję; jeden pokój pozwala widzieć graczy przez granicę komórek, podział dojdzie przy większym ruchu). Bez stanu schema: co takt każdy dostaje `snap` tylko z graczami w zasięgu.
- `src/net/online.ts` – połączenie, ponawianie po zerwaniu (4–6 s), wysyłanie pozy. `src/game/players.ts` (`OtherPlayers`) – rysowanie innych graczy.
- Liczby: `BALANCE.online` (takt 10/s, zasięg, najszybszy ruch, tolerancje, czat, 60 graczy).

## Wiadomości
- Gra → serwer: wejście (`JoinOptions`), `pose`, `info` (wyposażenie, poziom), `chat`.
- Serwer → gra: `hello` (liczba graczy), `snap` (`enter`, `leave`, `poses`), `chat`, `sys`, `fix` (cofnięcie postaci).
- Odmowy: 4001 – złe dane, 4002 – imię zajęte; zamknięcie 4100 – ta sama postać weszła z innej karty (stara karta gra dalej solo). `key` (id postaci z zapisu) jest tajny, nie trafia do innych.

## Zasady, o których łatwo zapomnieć
- Ruch: przeskok większy niż `maxSpeed` × czas przechodzi tylko znanym przejściem (portal, odrodzenie, zwój, mgła na morzu). **Nowe miejsce teleportu** trzeba dodać do `onlineMap`, inaczej serwer cofnie postać. Kolizji ze ścianami serwer jeszcze nie sprawdza.
- Kierunek postaci idzie jako oktant świata (`worldOct` / `dirOfOct` w `src/world/view.ts`), bo każdy może mieć inaczej obrócony widok.
- Poza ma czas nadania (`t`); odbiorca odtwarza ruch 0,25 s z tyłu. Bez tego postać szarpie (zegary gracza i serwera się mijają).
- Nowe animacje bohatera (`hero_<DIR>_<nazwa><k>`) przechodzą same; nazwa 2–10 małych liter.
- Haki `place` i `warp` z `window.__game` serwer uzna za oszustwo i cofnie postać – w testach online używać `goTo`.
- Testy: `tests/online.test.ts` (zasady), `tests/server.test.ts` (prawdziwy serwer), `e2e/online.spec.ts` (dwie przeglądarki, portal, awaria serwera). Jeden plik e2e: `npx playwright test 'e2e/online\.spec'` (samo „online” pasuje też do nazwy folderu `wieza-online`).
