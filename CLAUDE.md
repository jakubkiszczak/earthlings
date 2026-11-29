# Instrukcje dla Claude Code – Glastemia

## O projekcie
Kooperacyjne MMORPG w przeglądarce, izometria pixel art. Pełny opis gry: `docs/GDD_*.docx` (tylko lokalnie, poza repozytorium; wersja online w claude.ai). Rozmawiamy po polsku, ale cała gra (menu, HUD, przedmioty, NPC, nazwy miejsc w `tools/worldgen.py`, komunikaty) jest po angielsku – nowe teksty też po angielsku. Kod i komentarze po polsku.

## Zasady grafiki (nie łamać)
- Jedna siatka pikseli: kafel 64×32 (izometria 2:1), poziom terenu co 24 px, postać 42×63 (rysowana w skali 1,5 względem dawnych 28×42, twarz i detale w pełnej rozdzielczości) z kotwicą w środku stóp (21, 62), ikony 14×14.
- Skalowanie tylko całkowite (x2, x3, x4), filtrowanie nearest, `roundPixels`.
- Paleta i światło z lewej-góry jak w `tools/scene.py` i `tools/ui2.py`. Teksty w interfejsie pisane kodem (font Jersey 15), nigdy wtopione w grafiki.
- Nie kopiujemy cudzej szaty graficznej (np. Diablo, ArcoMage) – tylko ogólne wzorce układu.

## Potok budowania
- Klient: TypeScript + Vite + PixiJS 8 (`src/`). Grafiki z `assets/` serwowane jako osobne pliki (publicDir), ścieżki przez `assetUrl()`.
- `npm run dev` – podgląd na żywo; `npm run build` – `dist/` (sprawdza typy); `npm test` – Vitest (`tests/`); `npm run test:e2e` – Playwright (`e2e/`).
- Grafiki (Python, środowisko `.venv`): `.venv/bin/python tools/ui2.py` → `assets/generated/ui2/`; `.venv/bin/python tools/worldgen.py [cx,cy ...]` → `assets/generated/world/` (świat 3×3, komórka 40×40 kafli + margines 128 tekseli; miasto w 1,1).
- Obrót widoku co 90° (klawisze `,` `.`): generator rysuje każdą komórkę z 4 stron (`ground_rN.webp`, `bands_rN`, `pick_rN`, `water_*_rN`, `meta_rN.json`; `walk.png` wspólny). Logika gry zawsze w układzie świata (u, v); rzut, zIndex i kierunek postaci przez `src/world/view.ts` (zgodny z `rot_pt` w `tools/worldgen.py`, test `tests/view.test.ts`). Mapa wyboru zawsze w układzie świata. Wnętrza tylko widok 0. Obiekty kierunkowe (stragany, szyldy, most) mają warianty na każdy widok.
- Miasto: w pierwszej linii wokół fontanny tylko sklep i karczma; 9 domów w drugiej linii w stylu paczki `domy_drewniane` (wzorzec, nie sprite'y – te mają drzwi ~8 px): ściany `walls` = `logs` (bale), `planks` (deski), `merchant` (deski + mur pruski), `timber_stone` (kamienny parter + mur pruski), dachy `TR.ROOF_PAL` (orange, blue, teal, purple), lista `HOUSES` w `tools/worldgen.py`, rysowanie w `tools/terrain.py`.
- Budynki miasta w skali postaci 42×63: wysokości ×1,5 (`BLD_HS`, drzwi `DOOR_H`, okna, piętro muru pruskiego co 60) w `tools/worldgen.py` / `tools/terrain.py`; `MAXH` = zapas wysokości obrazu.
- Drzwi 11×45 (pół-szerokość × wysokość; o 20% mniejsze niż 14×56). Okna parteru bliżej drzwi niż pół-szerokość drzwi + okno + 10 są pomijane (okiennice nie nachodzą na drzwi), piętro zostaje.
- Katedra: nawa `CHURCH` 256×136 (4× dawny rzut, wysokość ścian i kalenicy bez zmian – `pitch` 0,6), wieża `CHURCH_TW` przy zachodnim końcu. Sklep z fasadą 176 (2× szerszy), karczma 2 piętra z okapem 92×1,5. Miasto nazywa się Stilden (komórka 1,1).
- Ławki `BENCHES` (sprite `bench_r0/1`, blokują chodzenie): kliknięcie – postać podchodzi z bliższej strony i siada na siedzisku (`Hero.takeSeat`, uniesienie `BENCH_LIFT` = 19); wstanie (X, kliknięcie w mapę lub obiekt) stawia obok ławki, kliknięcie w mapę od razu prowadzi postać w to miejsce.
- Patrole `PATROLS`: 2 strażnicy chodzą po ulicach (A* między punktami trasy, prędkość połowy chodu bohatera, `PATROL_SPEED` w `src/game/guards.ts`), tylko gdy miasto jest bieżącą komórką.
- Mitrandus (mieszkaniec z `heal=True`): rozmowa przywraca całe HP i manę (`Combat.restore`).
- Fontanna z lwami: sprite z `assets/art/props/fountain_lions/` (4 strony × 8 klatek, 9 kl./s; strona wg obrotu widoku `SIDE_OF_VIEW` w `src/render/fountain.ts`), kotwica = środek misy. Teren pod nią to bruk, przejście blokuje maska chodzenia (`FOUNTAIN_R` = 66). Skrzynia, donice, Mitrandus i ławki odsunięte od misy.
- Latarnie 19×80 (o 30% wyższe). Wąskie chodniki (przecznice, ścieżka wzdłuż muru) usunięte – zostają główne ulice, plac i bruk przy domach; patrole chodzą głównymi ulicami.
- Najechanie na ławkę: podpis „Sit on the bench”.
- NPC z paczki `assets/art/npc/` (`src/chars/npcpack.ts`, `npcSheet`): strażnik (straznik), Mitrandus (czarodziej), Liwia (czarodziejka), szkielet-potwór (szkielet: obrót czaszki co 5 s, rozpad na kości po śmierci). 8 kierunków bez odbić, komórka 82×93, kotwica (41, 82); bez paczki – postacie z generatora. Patrol: ćwierć prędkości bohatera.
- Sztandary: co drugi z dawnej listy. Mur: lekkie uszkodzenia (`wall_damage()` – wyszczerbiona korona, gruz u stóp). Karczma: rzut 152×146 (3× dawny), dach `pitch` 0,9; dawna wieża za karczmą usunięta (`TOWER = None`). Przy katedrze donice `CHURCH_PLANTERS` i ogród `GARDEN` (rabaty, krzewy).
- Wnętrze sklepu (`tools/shop2.py`): ściany `SHOP_WALL` = 170, trzy duże regały z towarem przy tylnej ścianie, za sprzedawcą wystawa broni (`weaponwall`: miecze, łuk, kołczan, napierśnik, hełm, tarcza), skrzynie `crates0–3`, ozdobny dywan na podłodze (`RUG`).
- Wnętrze karczmy: ściany `TAV_WALL` = 228 (ozdoby, kominek i schody mieszczą się na ścianach), beczki odsunięte od ściany (u = 24); ciepłe światło wypalone w podłodze i ścianach (plamy wokół kominka, pochodni `TAV_TORCHES`, kandelabrów `TAV_CANDELABRA`, świec), świeczniki na każdym stole i kandelabry (`tools/stage2.py`, rodzaj `anim`, 4 klatki płomienia), w grze mocniejsza poświata (`big` w obiekcie); mała scena `TAV_STAGE` w kącie przy ścianie u (podest z rampą świec, kotary rozsunięte i podpięte, stołek z lutnią); wyposażenie w `tools/tavern2.py` (stoły 52×34 i osobne krzesła – o 30% większe, hokery, duży bar z kuflami, piramidy leżących beczek za barem, regały z butelkami i serami, schody na piętro, kominek z detalami, wyraźne ozdoby ścian). Miejsca do siedzenia `seats` we wnętrzu (`tavern_seats()`; krzesło – postać przesunięta ku stołowi, hoker – przed sprite'em); kliknięcie krzesła/hokera działa jak ławka.
- Mur miejski: rzadkie okienka z łukiem bez szyb (`wall_windows()`, sprite `wwin_u/v`), przy każdej bramie po 2 pochodnie od zewnątrz i od miasta (`gate_torches()`); widoczne tylko na licach zwróconych do widza. Donice północne odsunięte od straganów (`PLANTERS`); stragany `STALLS` dalej od fontanny i poza pasami |Δu−Δv| < 95 oraz |Δu+Δv| < 95 od drzwi sklepu i karczmy – w żadnym obrocie widoku nie zasłaniają wejść (strona klientów `u`, `v`, `-u`, `-v`).
- Drzewa: ok. 20% z paczki `assets/art/props/trees` (dąb, sosna, jabłoń × 4 strony; `PACK_TREES`, strona zmienia się z obrotem widoku), reszta z generatora. Po zmianie terenu przy granicach komórek trzeba przegenerować sąsiadów (ich margines 128 tekseli pokazuje sąsiednią komórkę).
- HUD bez portretu: imię, paski HP/many/PD, poziom przy pasku doświadczenia („Lv N · %”).
- Okno ekwipunku wg projektu B2 z paczki (`src/ui/inventory.ts`): tło `assets/art/ui/inventory/inventory_bg.png` + pozycje `inventory.json` z `tools/hud_v2/inventory_bg.py` (skrypty paczki w `tools/hud_v2/`); postać ×2 z obrotem, 12 miejsc (5 zablokowanych w prototypie), statystyki, efekty, plecak 60 miejsc (`BAG_SIZE`) z zakładkami i stosami mikstur/materiałów.
- HUD (paczka `hud_v2`, grafiki `assets/art/ui/hud/`): `src/ui/hud.ts` – ramka postaci (lewy górny róg: imię, HP/mana/PD z poziomem przy pasku PD, złoto, 6 przycisków skrótów I/C/K/F/H/Esc, buffy), czat (lewy dolny: zakładki, H chowa, Enter pisze), taca 10 miejsc; `src/ui/minimap.ts` – okrągła minimapa z obrazów ziemi wczytanych komórek (`World.groundImages`), kropki NPC/strażników/potworów, kierunki N/E/S/W na obręczy liczone z obrotu widoku (N = v malejące, klif z głową), +/− przybliżenie. Grupy HUD w pikselach natywnych makiety 640×300, powiększane całkowicie CSS `zoom` (`hudScale()` w `src/ui/hudscale.ts`: 2 przy 1280×720, 3 przy 1920×1080). Esc – ustawienia (głośność muzyki i efektów).
- Muzyka wioski: `src/audio/music.ts`, pliki `assets/audio/village.ogg` (Chrome/Firefox) i `village.m4a` (Safari). Gra w murach miasta i w budynkach, po wyjściu cichnie przez 5 s, po końcu utworu 15 s przerwy i od nowa; głośność i M wspólne z efektami.
- Północny kraniec świata: płaskowyż nad klifem wysokości `CLIFF_H` = 216 (`north_cliff_v`, niedostępny); u stóp klifu na końcu drogi z miasta mur z kamienną głową (`assets/art/props/stone_head`, `src/render/stonehead.ts`; widoki 0 i 1, w 2–3 zasłania go klif). Sprite cięty na pionowe paski z własną głębokością (jak pasma terenu), żeby klif go nie zasłaniał.
- Przejścia: wejście do budynku odkłada komórki świata (ukryte, nie zwalniane) – wyjście bez wczytywania; przejście do wczytanego sąsiada bez ekranu wczytywania; obrót widoku – przenikanie zdjęcia starego widoku, pozostałe widoki bieżącej komórki pobierane w tle (`World.prefetchViews`). Ekran wczytywania tylko, gdy cel nie jest w pamięci.
- Świat w grze: w pamięci tylko bieżąca komórka (`src/world/world.ts`), przejście przez krawędź wczytuje sąsiada (`src/logic/cells.ts`). Teren = `ground.webp` pod wszystkim + `bands.webp` (pasma głębi tylko dla murów, klifów i dachów).
- Publikacja: push do `main` → GitHub Actions (`.github/workflows/pages.yml`) testuje i wystawia GitHub Pages.
- Node i gh są w `~/.local` (ścieżka w `~/.zprofile`).
Po każdej zmianie: `npm run build`, `npm test`, `npm run test:e2e` (zrzut w `test-results/smoke.png`, brak błędów w konsoli).

## Postacie i menu
- Postać gracza: paper doll z paczki grafik (`src/chars/paperdoll.ts` – składanie klatek identyczne co do piksela z `tools/compose_preview.py`, także rasa, fryzura, broda i kolory z palet; `src/chars/doll.ts` – wczytanie (wspólne pliki na starcie, warstwy wyglądu przez `prepareLook`) i arkusz `PlayerSheet`, 8 kierunków bez odbić). Wygląd w `Look` (`src/logic/character.ts`): płeć, kolor skóry (`warm` = tony człowieka, `fair` = tony elfa; zamiana tylko w miejscach skóry wg ciała elfa), fryzura, kolor włosów, broda (tylko człowiek-mężczyzna), kolor brody; stare zapisy migruje `normalizeLook`. Łuk: dwuręczny, klatki `hero_<DIR>_shoot0..3` z arkuszy `*_shoot`, poza strzałem przewieszony przez plecy. Strona testowa: `dev/character-test.html` (`npm run dev`).
- Wygląd NPC i potworów rysowany w przeglądarce: `src/chars/chargen.ts` (rasa, klasa, budowa, włosy, broda; 5 kierunków + lustro) → `CharSheet` (`src/chars/sheet.ts`). NPC (kupiec, mieszkańcy, strażnicy) też z generatora; obiekty świata z atlasu `sprites.png`.
- Grafiki malowane (AI, opis w `assets/art/README.md`): `assets/art/` + `assets/art/manifest.json` (`assets[].path`, czyta `src/ui/art.ts`). `avatars/<rasa>_<klasa>_<płeć>_96.png` – portret w HUD (w wyborze postaci i kreatorze nie używamy ilustracji AI, tylko podglądu postaci z gry z ekwipunkiem); `loading/loading_dragon_2560x1440.webp` – tło ekranu wczytywania i menu (pełna rozdzielczość, wygładzane). Oryginały i wersje ×4 tylko lokalnie w `art_source/` (poza repo). Nowy plik dopisz do manifestu.
- Menu (`src/ui/menu.ts`): logowanie (login/e-mail, hasło, przypomnienie; konta jeszcze nie działają – „Zaloguj” wpuszcza zawsze, nic nie jest wysyłane ani zapisywane) → menu główne (Graj, Ustawienia gry: głośność muzyki `glastemia.music` i efektów `glastemia.volume`, Wesprzyj → https://www.patreon.com/cw/glastemia, Ustawienia konta: zmiana hasła – na razie komunikat, Wyloguj) → wybór (do 3 postaci) → kreator. Tło: ilustracja ekranu wczytywania, duże logo `logo/logo_stacked_native.png` w skali całkowitej. Logika i zapis: `src/logic/character.ts`, `src/logic/save.ts` (localStorage `earthlings.saves`, wersja 1).
- Testy w przeglądarce wchodzą do gry przez `enterGame()` z `e2e/helpers.ts`.

## Walka
- Logika: `src/logic/combat.ts` (statystyki potworów, AI, obrażenia, umiejętności, exp) – czysta, testy w `tests/combat.test.ts`.
- Gra: `src/game/mobs.ts` (15 potworów na komórkę poza miastem; na cmentarzu same zombie, 2/3 w ogrodzeniu, odradzają się w nim; deterministyczne rozmieszczenie, widoki), `src/game/combat.ts` (cel, auto-atak, strzały, umiejętności, śmierć).
- Klasy: wojownik, łowca, czarodziej (człowiek i elf). Start: wojownik – Krótki miecz (+10 obrażeń), łowca – Krótki łuk (+10) i 200 strzał, czarodziej – Laska ucznia (`staff1`, +10; laski `staff1–3`, kula niebieska/zielona/ognista).
- Czarodziej: obrażenia z Energii/2, z laską atakuje pociskiem magii bez amunicji (zasięg `staffRange` – 160 tekseli, +1 kafel za 10 Energii ponad 25), bez laski pięściami. Umiejętności: Firebolt (kula ognia, ×2 obrażeń, 10 many, 5 s) i Magic Shield (20 many, 30 s; przez 15 s pochłania 50% obrażeń, bez tonięcia; bańka wokół postaci, buff `mana` w HUD – `hud.setBuff`). Laska rysowana kodem (`staffImage`/`staffTool` w `src/chars/paperdoll.ts`), trzymana pionowo w prawej dłoni.
- Łuk: kliknięcie potwora poza zasięgiem – postać podchodzi tylko na odległość strzału (80% zasięgu). Maks. poziom 10 (`BALANCE.maxLevel`, `expToNext`). Łowca strzela (atak i umiejętności) tylko z łukiem; bez łuku walczy wręcz pięściami (`Combat.ranged`). Po najechaniu na potwora: nazwa, HP liczbowo i pasek.
- Potwór nie zauważa ani nie atakuje gracza, gdy różnica wysokości terenu przekracza `MOB_MAX_DH` (30; mur ma 120); goniąc gracza poza zasięgiem, po 3 s wraca (`updateMob`, wysokość z `World.heightGlobal`).
- Współrzędne potworów są globalne (teksele świata); `World.toScreenGlobal/walkableGlobal` przeliczają na bieżącą komórkę.
- Grafika potworów z paczek, 8 kierunków, natywnie 1:1: wilk `assets/art/mobs/wolf/` (`wolfSheet`: idle 4, chód 8, atak 6, śmierć 6 klatek; komórka 109×89, kotwica 54,64), szkielet i zombie `assets/art/npc/` (`npcSheet`; zombie: upadek 8 klatek `fall`, potem `dead`, opis w `npc_zombie.json`). Bez paczek – generator kodem (`chargen.ts`, `wolfgen.ts`) w skali K × 1,2.
- Strzała leci na wysokości interpolowanej od bohatera (np. na murze) do celu (`toScreenGlobalH`). Zasięg łuku na start 180 tekseli (8 kafli − 30%), +1 kafel za 10 Zręczności ponad 20.
- Cmentarzysko (`CEM` w `tools/worldgen.py`, globalnie u 60–1116, v 2346–3066 – na granicy Lasu i Cmentarza, ok. 4× dawna powierzchnia; `world.json` → `cemetery` globalnie): ogrodzenie i otwarta brama od wschodu (`tools/opengate.py` usuwa skrzydła z grafiki bramy i dorysowuje otwarte), aleja główna i poprzeczna z płyt `sciezka` (płaskie, `dz=-300`), krypta (budynek `crypt_building`, wejście `world.json` → `crypt` – na razie zamknięte, komunikat), nagrobki z terenu oraz obiekty z `assets/art/props/cemetery/` (latarnie i świece – rodzaj `anim`). Każdy obiekt ma 4 wersje = obroty widoku (`(strona + r) % 4 + 1`). Zombie (300 HP, 140 obrażeń) – 2/3 w ogrodzeniu, odradzają się w nim.
- Strumień przez północny rząd komórek (`stream_v`, koryto `STREAM_H`) z mostami z paczki `mosty.zip` (`assets/art/props/bridges/`, `STREAM_BRIDGES`: kładka z poręczą, kamienny łukowy na drodze z miasta, kamienny, drewniany) – pomosty przechodnie; mostów z paczki używamy w dalszym tworzeniu świata.
- Drzewa z paczki: przy wczytaniu usuwana „wyspa” ziemi (`tools/treebase.py`; sosna – tylko kolory wyspy), drzewo stoi na terenie gry. Bez drzew, krzewów i kamieni bliżej niż 50 tekseli od morza i przy strumieniu.
- Domy tuż przy murze (≤ 70 tekseli) usunięte; sklep i karczma mają otwarte drzwi (`open_door`, `tools/terrain.py`), poświata wejścia w drzwiach (`Portal.du/dv`).
- Morze (`SEA`, `SEA_H = BASE − 4`): od północnego brzegu dawnej rzeki na południe (dolny rząd komórek), plaża na poziomie gruntu, wodospad na krawędzi świata; mostu nie ma. W siatce chodzenia komórka o wysokości `SEA_H` = pływanie (`World.seaGlobal`); bohater pływa wg paczki `bohater_plywanie_scinanie` (klatki składane z warstw postaci: `buildActionFrames` w `src/chars/paperdoll.ts`, `hero_<DIR>_swimidle0–3` / `swim0–7`, nakładki fal w `assets/art/hero_actions/`), 60% szybkości, plusk (sfx). W wodzie bez ataków, umiejętności i odskoku; po 20 s (`SWIM_SAFE`) −1% zdrowia na sekundę. Psa nie ma. Potwory i łup tylko na lądzie (`World.landGlobal`).
- Nad Liwią żółty „!” (zadanie do wzięcia) i „?” (można oddać księgę) – pixel art kodem w `main.ts`.
- Ścinanie: animacja siekiery z paczki (`hero_<DIR>_chop0–6`, czasy klatek z paczki, wióry), dźwięki `tree_chop_1–3` przy uderzeniu i `tree_fall` (paczka `glastemia_tree_sfx`).
- Szata Mitrandusa poprawiana przy wczytaniu (`robeEnhance` w `src/chars/npcpack.ts`, pliki paczki bez zmian): łupkowo-niebieska szata i kapelusz, szarfa ze złotą klamrą, obszyty rąbek, w chodzie dół szaty kołysze się ±1 px.
- Liwia spaceruje bardzo powoli wokół fontanny, Mitrandus między fontanną a drzwiami katedry (`Townfolk.stroll`, 15% szybkości bohatera, stają przy graczu).
- Muzyka stref (`src/audio/music.ts`): wioska (miasto, budynki), poza miastem (`wild`), cmentarzysko (`graveyard`, prostokąt cmentarza + 120); zmiana strefy: stary utwór cichnie 5 s, nowy narasta 2 s; po końcu utworu 15 s przerwy.
- Wydajność: woda liczona w shaderze GPU (`src/render/water.ts`, ten sam wzór co dawna wersja CPU, 10 kl./s; renderer WebGL), obiekty poza ekranem nie są rysowane (`World.cull`, flaga `renderable`), gwiazdy nieba 10× na s.
- Ścinanie drzew (`src/game/trees.ts`): siekiera `axe` (sklep, 60 zł, działa z plecaka); drzew w mieście nie można ścinać (`choppable`); podwójne kliknięcie w drzewo → podejście, 10 s rąbania (`BALANCE.chopTime`, pasek nad drzewem), drzewo przewraca się, zostaje pieniek, odrost po 60 s (`treeRespawn`) w tym samym miejscu (id drzewa z pozycji globalnej – `World.treeRefs`). Łup: drewno 100%, soczewica 25% – materiały jako liczniki `inv.mats` (jak mikstury), podnoszą się same, do sprzedania u kupca.
- Dźwięki z paczki `dzwieki_glastemia` (`assets/audio/sfx/*.ogg` + `.m4a` dla Safari, `sfx.sample`, głośność wg odległości, losowa wysokość): cios mieczem, strzał, wilk (warczenie przy zauważeniu, atak, śmierć), szkielet (kroki na 2. i 4. klatce chodu, śmierć), zombie (jęk przy zauważeniu i co 9–21 s, śmierć), zamach przy ataku szkieletu i zombie.
- Zadanie Liwii (`src/game/quest.ts`, teksty po angielsku): rozmowa otwiera okno dialogu (Accept / „I don't have time for this now”); księga wypada z 10. zombie zabitego w komórce cmentarza (łup `quest`, podnosi się sam, nie znika); nagroda 100 złota, „Liwia's Ring” (`ring2`, +3 Szczęście, nie wypada z potworów) i 300 PD. Stan w zapisie postaci `quests.liwia`.
- Ruch postaci: ścieżka A* wygładzana (`smoothPath`), pozycja bez zaokrąglania do pikseli świata (roundPixels przyciąga do pikseli ekranu), klatki chodu wg przebytej drogi (`WALK_STRIDE`).

## Dźwięk, balans, wersja
- Dźwięki: `src/audio/sfx.ts` – syntetyzowane Web Audio (bez plików): cios, strzał, trafienie, umiejętność, obrażenia, unik, odskok, śmierć gracza i każdego typu potwora, awans, monety, łup, mikstura, leczenie. Głośność na ekranie startowym (localStorage `glastemia.volume`), M w grze – wycisz.
- Balans: wszystkie wartości do strojenia w `src/data/balance.ts` (potwory, łup, sklep, walka, poziomy); moduły logiki tylko je czytają.
- Wersja gry z `package.json` (`__APP_VERSION__`, vite `define`) – na ekranie startowym; v0.1.0 = prototyp dla testerów.

## Przedmioty i ekwipunek
- Logika: `src/logic/items.ts` (20 przedmiotów, łup, statystyki z ekwipunku) – testy `tests/items.test.ts`.
- Gra: `src/game/inventory.ts` (ekwipunek, punkty, mikstury → widok panelu HUD), `src/game/loot.ts` (łup na ziemi).
- Widoczny ekwipunek: `Gear` w `chargen.ts` (zbroja, hełm, tarcza, broń, buty, rękawice); po zmianie ekwipunku powstaje nowy `CharSheet`.

## Sklep
- Logika: `src/logic/shop.ts` (oferta, kupno, skup 25%) – testy `tests/shop.test.ts`; okno: `src/ui/shop.ts`; kupiec: kliknięcie NPC we wnętrzu sklepu (`src/main.ts`).

## Najbliższe zadania: prototyp v0.1
Zakres, liczby i etapy: `docs/PLAN_PROTOTYPU.md` (gra solo, zapis w `localStorage`, link na GitHub Pages).
Logika gry w `src/logic/` bez zależności od grafiki – w etapie 2 przenosimy ją na serwer (Node.js + Colyseus, PostgreSQL, Redis; patrz GDD).

## Skille
Zainstalowane z `gamedev-skills/awesome-gamedev-agent-skills`: używaj ich przy assetach, PixiJS, systemach RPG, shaderach, kamerze i projektowaniu poziomów.

## Grafika 2D
- Grafiki: assets/art/ (start: START_HERE.md, metadane: assets/art/manifest.json).
- Postać gracza: docs/CHARACTER_SPEC.md + assets/art/sprites/items.json. Wzorzec: tools/compose_preview.py.
- Pixel art: skala całkowita, nearest, roundPixels. Nie odbijać sprite'ów (tarcza zawsze w lewej ręce).
- Miecz zawsze rysowany przed tarczą (kopia miecza z maską tarczy, gdy miecz jest za ciałem).
- Wygląd (rasa, fryzura, broda, kolory): items.json → appearance; kolory włosów i brody przez zamianę palety przy ładowaniu.
- Nie zmieniać grafik ani JSON-ów w assets/art/ bez zgody. Nowe assety dopisywać do manifest.json.
- Teksty UI zawsze kodem (Jersey 15), nigdy w bitmapach.
