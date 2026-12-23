# Instrukcje dla Claude Code – Glastemia

## O projekcie
Kooperacyjne MMORPG w przeglądarce, izometria pixel art. Pełny opis gry: `docs/GDD_*.docx` (tylko lokalnie, poza repozytorium; wersja online w claude.ai). Rozmawiamy po polsku, ale cała gra (menu, HUD, przedmioty, NPC, nazwy miejsc w `tools/worldgen.py`, komunikaty) jest po angielsku – nowe teksty też po angielsku. Kod i komentarze po polsku.

## Zasady grafiki (nie łamać)
- Jedna siatka pikseli: kafel 64×32 (izometria 2:1), poziom terenu co 24 px, postać 42×63 (rysowana w skali 1,5 względem dawnych 28×42, twarz i detale w pełnej rozdzielczości) z kotwicą w środku stóp (21, 62), ikony 14×14.
- Skalowanie tylko całkowite (x2, x3, x4), filtrowanie nearest, `roundPixels`.
- Paleta i światło z lewej-góry jak w `tools/scene.py` i `tools/ui2.py`. Teksty w interfejsie pisane kodem, nigdy wtopione w grafiki: HUD, ekwipunek, napisy w świecie (imiona, „[F] …”, dymki) – font `UI` = Fira Sans Condensed 500/600 (`assets/fonts`, OFL; czytelniejsza od Jersey 15), menu i ekran wczytywania – Jersey 15.
- Nie kopiujemy cudzej szaty graficznej (np. Diablo, ArcoMage) – tylko ogólne wzorce układu.
- Pixel art: skala całkowita, nearest, roundPixels. Nie odbijać sprite'ów (tarcza zawsze w lewej ręce).
- Miecz zawsze rysowany przed tarczą (kopia miecza z maską tarczy, gdy miecz jest za ciałem).
- Wygląd (rasa, fryzura, broda, kolory): items.json → appearance; kolory włosów i brody przez zamianę palety przy ładowaniu.
- Nie zmieniać grafik ani JSON-ów w assets/art/ bez zgody. Nowe assety dopisywać do manifest.json.
- Teksty UI zawsze kodem (HUD i gra: Fira Sans Condensed – font `UI`; menu: Jersey 15), nigdy w bitmapach.
- Grafiki: assets/art/ (start: START_HERE.md, metadane: assets/art/manifest.json). Postać gracza: docs/CHARACTER_SPEC.md + assets/art/sprites/items.json. Wzorzec: tools/compose_preview.py.

## Potok budowania
- Klient: TypeScript + Vite + PixiJS 8 (`src/`). Grafiki z `assets/` serwowane jako osobne pliki (publicDir), ścieżki przez `assetUrl()`.
- `npm run dev` – podgląd na żywo; `npm run build` – `dist/` (sprawdza typy); `npm test` – Vitest (`tests/`); `npm run test:e2e` – Playwright (`e2e/`).
- Grafiki (Python, środowisko `.venv`): `.venv/bin/python tools/ui2.py` → `assets/generated/ui2/`; `.venv/bin/python tools/worldgen.py [cx,cy ...]` → `assets/generated/world/` (świat 5×5 + drugi rząd morza, komórki −1…3 (morze do v = 4), komórka 40×40 kafli + margines 128 tekseli; miasto w 1,1).
- Publikacja: push do `main` → GitHub Actions (`.github/workflows/pages.yml`) testuje i wystawia GitHub Pages.
- Node i gh są w `~/.local` (ścieżka w `~/.zprofile`).
- Testy w przeglądarce wchodzą do gry przez `enterGame()` z `e2e/helpers.ts`.
- Balans: wszystkie wartości do strojenia w `src/data/balance.ts` (potwory, łup, sklep, walka, poziomy); moduły logiki tylko je czytają.
- Wersja gry z `package.json` (`__APP_VERSION__`, vite `define`) – na ekranie startowym; v0.1.0 = prototyp dla testerów.
Po każdej zmianie: `npm run build`, `npm test`, `npm run test:e2e` (zrzut w `test-results/smoke.png`, brak błędów w konsoli).

## Szczegóły – czytaj tylko plik potrzebny do zadania
Opis stanu gry jest w `docs/claude/`. Przed pracą w danym obszarze przeczytaj odpowiedni plik (albo wyszukaj w nim nazwę funkcji lub stałej), a po zmianie dopisz lub popraw tam opis – nie w tym pliku.
- `docs/claude/swiat.md` – generator świata (`tools/worldgen.py`), komórki i ich wczytywanie, obrót widoku, klif, strumień i mosty, morze, Open Sea i pustynia za mgłą, mgła, cmentarzysko, drzewa, budowle stawiane kodem (kuźnia, port, warsztat, statek-widmo), wydajność i pomiar zacięć.
- `docs/claude/miasto.md` – Stilden: domy, katedra, mur, bramy, fontanna, ławki, latarnie i sztandary, sklep i karczma (wnętrza, piętro), NPC i patrole, zadanie Liwii, Walle.
- `docs/tornemia/README.md` – Tornemia, stolica: układ, pliki generatora i gry, sklepy, karczma, port, Loftus, zwój.
- `docs/claude/postacie.md` – paper doll, kreator, wygląd z ekwipunku, rasy, minotaur, NPC z generatora, grafiki AI, menu i usuwanie postaci.
- `docs/claude/walka.md` – sterowanie (WSAD, mysz, taca, skok, unik), walka, klasy i umiejętności, czary, atrybuty, potwory, śmierć, przedmioty.
- `docs/claude/umiejetnosci.md` – rasy, klasy, umiejętności i drzewko z arkusza autora (gdzie co dopisać), postacie ork / nieumarły / niziołek / półolbrzym.
- `docs/claude/online.md` – wspólny świat: serwer Colyseus (`npm run server`), protokół, widok innych graczy.
- `docs/claude/rzemiosla.md` – łowienie, ścinanie, górnictwo, kowalstwo, stocznia, łódź, poziomy rzemiosł i trenerzy.
- `docs/claude/panel.md` – panel superadmina (`admin/`, `server/admin.ts`): logowanie z kodem, kary, dziennik, zgłoszenia błędów, połączenie z serwerem gry.
- `docs/claude/wdrozenie.md` – instrukcja wdrożenia: strona, gra i serwer na VPS (DNS, Caddy, PostgreSQL, kopie, aktualizacja).
- `docs/claude/ui_dzwiek.md` – HUD, minimapa, okno ekwipunku, skrzynia, sklep i okno handlu, muzyka i dźwięki, Tavern Siege.

## Najbliższe zadania: prototyp v0.1
Zakres, liczby i etapy: `docs/PLAN_PROTOTYPU.md` (gra solo, zapis w `localStorage`, link na GitHub Pages).
Logika gry w `src/logic/` bez zależności od grafiki – w etapie 2 przenosimy ją na serwer (Node.js + Colyseus, PostgreSQL, Redis; patrz GDD).

## Skille
Zainstalowane z `gamedev-skills/awesome-gamedev-agent-skills`: używaj ich przy assetach, PixiJS, systemach RPG, shaderach, kamerze i projektowaniu poziomów.
