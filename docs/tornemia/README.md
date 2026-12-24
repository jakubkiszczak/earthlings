# Tornemia – stolica krainy Glastemia

Plan z góry: `docs/tornemia/plan.png` (rysuje go `tools/tornemia_plan.py` z danych generatora, więc zawsze zgadza się z grą).

## Gdzie co jest w kodzie
- `tools/tornemia.py` – cały układ (stałe na górze pliku, w kaflach 0–120), teren, budowle, rekwizyty; dopisuje do `world.json` komórki 40–44 × −1…3 (`group: 'tornemia'`; samo miasto 41–43 × 0–2, `CITY`), wnętrza i blok `tornemia` (posterunki, patrole, bramy, rzeka, pomosty, ławki, miejsca na mapę). Całość: `WG_JOBS=6 .venv/bin/python -W ignore tools/tornemia.py` (ok. 40 min), same komórki: `… 42,1 43,1`, samo wnętrze karczmy: `… inn`, podgląd jednego widoku: `WG_ROTS=0`.
- `tools/tornemia_sprites.py` – posągi, kolumny, łodzie w warstwach: kadłub `barge{0-3}_{r}` (rodzaj 3 = maszt położony), żagiel `bsail_{r}`, wiosła `boars{0-4}_{r}` (fazy ruchu, 4 = złożone), kraty bram. `tools/tornemia_decor.py` – lew (herb, sztandary, posągi w fontannie), studnia, balkon, mur nad bramą, wielkie drzewo, ławki na murach, trzy nowe stragany, szyldy oraz wyposażenie sklepów (regały `tsh_*`, towar na ladach `titem_*`, gabloty, kocioł, szlifierka).
- `tools/tornemia_inn.py` – karczma (parter `swan`, piętro `swan_up`) i wspólny potok wnętrza `room()`: `blocks` + `paint` to meble w terenie (lada, zaplecze, scena), `floor` – posadzka. `tools/tornemia_shops.py` – cztery wnętrza sklepów `tshop_*`.
- `tools/tornemia_races.py` – dystrykty ras: godła, barwy i obszary (`D`), sztandary na słupach `dflag_*` i na ścianach `dban_*`, herby `dcrest_*`, posągi `dstat_<rasa>_{0-3}` (w skali postaci gracza, z `tools/statues_src.png`), stragan minotaura `stall6_g*`, trony `hthrone_*`, stoły narad `htable_*`, ozdoby `hdeco_*`. Podgląd arkusza: uruchom plik. `tools/tornemia_halls.py` – siedem wnętrz siedzib rad `thall_<rasa>` (wystrój, imiona i kwestie w `HALLS`); same wnętrza: `… tornemia.py halls noinfo`, potem `… info`.
- `tools/tornemia_palace.py` – pałac w środku: cztery piętra `palace`, `palace_2`, `palace_3`, `palace_4` (łańcuch `parent` w `world.json`) i ich meble `pal_*`. Układ na piętro: ścianki `WALLS`, dywany `RUGS`, kominki `FIRES`, świeczniki `CAND`, krzesła `chairs()`, reszta `furnish()`, ludzie `staff()`. Lica ścian (adamaszek, pilastry, okna) maluje `wall_paint`. Jedno piętro: `… tornemia_palace.py 2` (ok. minuty, można puścić wszystkie naraz), po zmianie ludzi `… tornemia.py info`. Schody w górę zaczynają się w `S_U0`; tę samą liczbę ma poręcz w `src/main.ts`.
- `tools/tornemia_land.py` – okolice miasta (16 komórek wokół: 40–44 × −1…3): wzgórza, strumienie i jeziora, drogi z mostkami, pola, pastwiska, wiatraki, zagrody, wrota podziemi i wioska Leviathan's Rib. Stałe na górze pliku w tych samych kaflach co miasto (mogą być ujemne). `tools/tornemia_land_sprites.py` – ich sprite'y (drzewa `ctree*`, rośliny, zboże, dynie, wiatraki, zwierzęta, żebra, kotły, bazalt); podgląd arkusza: uruchom plik. `src/game/herd.ts` – ruch zwierząt na pastwiskach (`world.json` → `tornemia.pastures`).
- `tools/tornemia_plan.py`, `tools/tornemia_districts.py` – plan miasta i plan dystryktów (`districts.png`).
- Szybki podgląd komórki bez zapisu do gry: `WG_PREVIEW=1 WG_ROTS=0 … tools/tornemia.py 42,1 noinfo` → `build_tmp/preview_c421.png`. Po zmianie sprite'ów: `tools/worldgen.py atlas`. Sama siatka chodzenia (bez malowania): `WG_WALK=1 … tools/tornemia.py 41,1 noinfo`. Drożność mostów, bram, wioski i pastwisk sprawdza `tests/tornemia.test.ts`.
- `src/data/tornemia.ts` – mieszkańcy, sprzedawcy na targu, patrole kuszników (`WATCH`); `src/game/tornemia.ts` – kraty, łodzie, fontanna (tylko obraz); `src/logic/barges.ts` – ruch łodzi i brama rzeczna; `src/logic/decks.ts` – pomosty mostów; `src/chars/cityfolk.ts` – kusznicy, Loftus i wyglądy mieszkańców, załóg i dowódców (`LOOKS`, wczytywane przy pierwszym użyciu: `citySheet`, `loadCityLooks`); `src/ui/loftus.ts` – okno Loftusa; `STOCK` i `STALLS` (stragany) w `src/logic/shop.ts` i `BALANCE.tornemia` – towar i ceny.
- Kuźnia i warsztat to drugie egzemplarze modeli ze Stilden (`tforge`, `tworkshop` w `src/data/structures.ts`, pole `art`).
- Mapa (M): osobny plan `assets/generated/map/tornemia_{0..3}.png` – `tools/map_image.py tornemia`.

## Układ
- Koło o średnicy 116 kafli = ok. 8× powierzchnia Stilden, 3×3 komórki. Mur 156 tekseli (Stilden 120), 4 bramy po 2 strażników, 16 kuszników, 4 patrole. Nad bramami jest mur (`gate_wall`), na murach czerwone sztandary ze złotym lwem i 18 ławek (co ok. 20 kafli). Kusznicy powoli chodzą po łuku muru (`FolkDef.arc` → `Townfolk.arcStep`).
- Chodniki: duże, jasne, nieregularne płyty (`slabs` w `terrain.render`). Domy stoją drzwiami do najbliższej ulicy (`houses()`), są zadbane (`tidy`: bez mchu i odprysków), z kamienia i belek. Posągi stoją tylko przy czterech głównych alejach.
- Rzeka: po obu brzegach rzędy domów jeden przy drugim, uliczka co 5 domów (`rows()`).
- Trzy łukowe mosty z prześwitem (`br_top`, `br_arch`, `open_arches`). Pomost to wpis `decks` w `meta.json` komórki z dodatkowymi polami łuku: wysokość zależy od miejsca (`deckH` w `src/logic/decks.ts`), a pod spodem w `walk.png` jest zwykłe koryto. Bohater chodzi po moście warstwą `upper`, pod mostem płynie. Kliknięcie w wodę za mostem prowadzi wpław pod łukiem (`WorldGrid.pathTo` → `lowRoute`, `Hero.pathLow`).
- Dwie bramy rzeczne w murze (`river_gates()`, `riverGates` w `world.json`): jeden wielki łuk z kratą. Krata podnosi się, gdy łódź jest bliżej niż `OPEN_AT`, i opada za nią (`gateOpen`).
- Łodzie (`src/game/tornemia.ts`): każda ma sternika i dwoje wioślarzy. Żaglowa płynie na żaglu, a przy mostach kładzie maszt i wiosłuje (w bramie rzecznej żagiel się mieści); pozostałe wiosłują cały czas. Łodzi nie da się wejść na pokład ani przepłynąć przez nią: `shove` (`src/logic/barges.ts`, `boatShove` w `main.ts`) zsuwa pływaka albo łódkę gracza na bliższą burtę, a gdy tam jest brzeg – na drugą; łódź nie zwalnia, a wioślarz krzyczy (`BOAT_SHOUT`, najwyżej co `SHOUT_GAP` s). W teście: `__game.craft('river', [nr, v])` ustawia łódź i zwraca stan.
- Łodzie nie przepływają przez siebie: każdy kierunek ma swój tor (`trackAt` w `src/logic/barges.ts`), a przy pomostach z zacumowanymi łodziami oba tory łagodnie przesuwają się na wschodnią połowę rzeki (`PORT_LANES`). Załogi (`CREWS` w `src/game/tornemia.ts`) są na każdej łodzi z innych ras.
- 6 studni (`wells()`).
- Środek: pałac z białego kamienia (wąskie wysokie okna, spiczaste czerwone dachy, balkony, sztandary, wielkie drzewo na dziedzińcu, do którego się nie wchodzi) na wyspie, fosa, jeden most od południa, 2 strażników; Loftus tuż za mostem.
- Południe: aleja kolumn, Wielki plac, fontanna 4× większa niż w Stilden z czterema lwami, karczma „The Gilded Swan”, katedra dwa razy większa niż w Stilden.
- Wschód: plac handlowy, siedem straganów w dwóch rzędach (niziołka, ork, ludzka kobieta, elfka; nieumarły, krasnoludka, minotaurka – każdy z innym towarem). Sprzedawcy poprawiają towar na ladzie, a gdy ktoś podejdzie, odwracają się do klienta (`choreStep` w `src/game/townfolk.ts`), sklepy: broń, uzbrojenie, akcesoria, alchemik.
- Północ: ogrody królewskie i koszary z placem ćwiczeń. Zachód, za rzeką: kuźnia, warsztat, port z trzema pomostami i magazynami.
- Siedem dystryktów ras (`RC.D`): ludzie, elfy, orkowie, nieumarli, niziołki, minotaury, krasnoludy (bez półolbrzymów). W każdym: sztandary na słupach przy ulicach, posąg, mieszkańcy (`RESIDENTS` w `src/data/tornemia.ts`) i siedziba rady (`HALLS` w `tornemia.py`) – z herbem i chorągwiami przy drzwiach, a w środku dowódca na podeście i dwoje radnych (`staff` z polem `city` = klucz z `LOOKS`).
- Balkony pałacu są tylko przy oknach. Okna za balkonami są takie same jak na reszcie ściany: wąskie, wysokie, zamknięte (`BALCONIES`).
- Wielka brama pałacu (`great_gate`, `PG_*` w `tornemia.py`) stoi w korpusie bramnym od frontu i jest wejściem do środka.
- Pałac w środku: parter – przedsionek, sala tronowa (dwa puste trony, przed podestem kanclerz Odric, w gablotach miecze), biblioteka, wartownia, kuchnia, sala rady; I piętro – sala balowa z orkiestrą i tańczącymi parami, sala bankietowa, salon, zbrojownia; II – komnaty króla i królowej, cztery pokoje gościnne, łaźnia; III – skarbiec, gabinet króla, sala wojenna, obserwatorium, galeria. Strażnicy stoją i chodzą na każdym piętrze. Diadem księżniczki i zwój Odo dorysowuje `held` w `src/chars/cityfolk.ts`.
- Liczbę domów wypisuje generator na końcu.
- Karczma: bar pośrodku (lada z trzech stron, z czwartej zaplecze z drzwiami i beczkami), duża scena, cztery kolumny w równych odstępach. Pochodnie we wszystkich wnętrzach wiszą na jednej wysokości.

## Okolice miasta
- Biom `greenhills` (poziomy 7–10): motyle, wilki, szkielety. Komórki miasta i wioska mają biom `town` – bez potworów. Drzewa w 12 kolorach zajmują koronami 20% lądu (`TREE_SHARE`), krzaczków nie ma, są kwiaty, trzciny i wysokie trawy.
- Krainy: Thistledown Hills (północ, tu wrota podziemi `Sealed Gate`), Millbrook Fields (zachód, pola i wiatraki), Amberwood (wschód), Saltreed Coast (południe, morze), Leviathan's Rib (komórka 44,3).
- Miasto łączą z okolicą cztery bramy, drogi idą dalej przez mostki na strumieniach.
- **Leviathan's Rib** – wioska półolbrzymów: domy z odwróconych kadłubów (`HULLS`) wplecione w żebra lewiatana i związane linami, czaszka przy wejściu, bazalt, miedziane kotły z ogniem, kałuże odbijające światło, wraki i pomosty na mieliźnie. Mieszkańcy: `VILLAGERS` w `src/data/tornemia.ts`, przywódca Chief Brannoc Tidebreaker.

## Zadanie Odrica – „Seven Peoples, One Enemy”
- `src/logic/alliance.ts`: przywódcy (`LEADERS`), dialogi, kroki `ally:start`, `ally:met:<rasa>`, `ally:report`, zapis `quests.alliance`. Nagrody: `BALANCE.alliance`.
- Rozdział I: Odric w sali tronowej → sześciu przywódców w siedzibach rad i wódz w Leviathan's Rib → powrót do Odrica. Znaki „!” i „?” nad głowami: `allyMark` w `src/main.ts`.
- Rozdział II (zadania przywódców) czeka na arkusz autora `docs/Glastemia_quest_Odrica_pytania.xlsx` (tylko lokalnie). Ludzi reprezentuje Odric.

## Zasady
- Do miasta prowadzi tylko Scroll of Tornemia (`tornemia_scroll`): 500 złota u alchemika w Tornemii. W Stilden nikt go na razie nie sprzedaje. Z powrotem: zwykły Town Scroll, czar Portal albo Loftus (za darmo).
- Dookoła krainy (nie samego miasta) stoi mgła; pieszo z innych krain się tu nie wejdzie (serwer też tego pilnuje: `capital()` w `src/logic/online.ts`).
- Loftus wyjmuje duszę za `BALANCE.souls.extract` = 10 000 złota za sztukę; dusza wraca do plecaka.
- Kraty nie blokują przejścia. Koszar i katedry nie da się na razie zwiedzić w środku. Każdy sklep ma własne wnętrze: inny układ lady, posadzkę, regały i towar.
- Ławki na murze mają w `world.json` pole `n` (kierunek przodu, bo stoją pod kątem); `goBench` siada na wysokości, na której stoi postać.
- Woda pod łukami mostów (`open_arches`) bierze dane z teksela odbitego względem lica mostu; gdy wypadnie on na pomoście, piana jest wyłączana (inaczej biała plama).
