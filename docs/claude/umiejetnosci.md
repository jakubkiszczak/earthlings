# Rasy, klasy, umiejętności i drzewko (arkusz autora)

Źródło: `Glastemia_rasy_klasy_umiejetnosci.xlsx` (tylko lokalnie, w `docs/`; arkusz jest dalej pisany – po nowej wersji porównać z tym plikiem).
- Z zakładki „Drzewko” bierzemy punkty i rangi, z „Umiejętności” – manę, obrażenia, poziom, opis. Zwinność zostaje osobnym atrybutem (start = Zręczność klasy), Siła / Zręczność wchodzą do obrażeń w całości, magia × 0,5.
- Dane: `src/logic/character.ts` (`RACES` z premią i `trait`, `CLASSES`, `RACE_CLASSES`, klasy zapowiedziane `LOCKED_CLASSES` / `UPCOMING_CLASSES`), `src/data/skills.ts` (`SKILL_DEFS` – nazwa, mana, odnowienie, opis; `SKILL_TREES` – miejsca w drzewku), liczby w `BALANCE.skills`, `BALANCE.races`.
- Nowa umiejętność: wpis w `SKILL_DEFS`, wiersz w `SKILL_TREES`, liczby w `balance.ts`, ikona w `src/ui/icons.ts` (`SKILL_ICONS`, 14×14 kodem) i działanie: `src/game/newskills.ts` (`NewSkills.use`) albo `src/game/combat.ts`. Odblokowanie klasy: przenieść z `LOCKED_CLASSES` do `CLASSES` i `RACE_CLASSES`, dodać drzewko, broń startową (`startInventory`) i klatki łowienia / ścinania (`PLAY` w `racepack.ts`, `tools/racepack/`).

## Drzewko
- `src/logic/skilltree.ts`: `SkillState {ranks, points}` w zapisie postaci (`skills`), 1 punkt za poziom, rangi 1–5; umiejętność startowa za darmo. `nodeState`, `canLearn`, `learn`. Zapis sprzed drzewka: dawne umiejętności na randze 1 i punkty za poziomy ponad pierwszy (`sanitizeSkills`).
- Okno N (`src/ui/skilltree.ts`): 4 gałęzie × 2 miejsca, progi 1/5/10/20/30/40/50/65/80/95, pięć wierszy naraz (kółko, ▲▼); próg inny niż w wierszu – napis „lv N”. Nauka przyciskiem albo dwuklikiem; nowa umiejętność idzie na pierwszy wolny klawisz 1–0 (`autoBind`). Na tacy i w wyborze klawisza są tylko poznane.
- Rangi: `PlayerCombat.rankMul(id, premia)` i `extra(id)`; opis premii w `perRank`.

## Działanie (`NewSkills`, pole `PlayerCombat.more`)
- Rzucane z paskiem (`sing` / `updateChant`; trafienie przerywa, WSAD nie przesuwa): Ściana ognia (1 × 3 kafle w poprzek rzutu; `MobManager.barrier` – potwory nie przechodzą, chyba że odporność na ogień ≥ 60%; dotknięcie rani i odpycha), Lodowa strzała (`Mob.frozen`, krócej przy odporności na wodę), Meteor (rzucanie `meteorCast`: każdy punkt Zręczności ponad 10 skraca je o `dexPct` proporcjonalnie, najkrócej `castMin` s) (pełne obrażenia do 40 tekseli, odłamki 30% do 5 kafli, małe padają), Mroczna tarcza (20% ciosów leczy zamiast ranić), Klątwa (`Mob.curse`: pancerz, obrażenia i odporności −20%).
- Wojownik: Wirujący atak (jak Rotatoro, bez klatek obrotu – postać obraca się przez 8 kierunków), Rzut łańcuchem (`Mob.dragged`; nie rusza ciężkich), Piękna seria (cięcia za kursorem do ruchu, ponownego użycia albo końca many; bez mikstur). Obrona mieczem (`parry`) jest teraz w drzewku.
- Łowca: Deszcz strzał (3 × 3 kafle, 5 strzał), Przebijająca, Paraliżująca (`Mob.root` – stoi, ale bije w zasięgu), Kamuflaż (`Hero.disguise`, rysunek wg krainy w `src/game/disguise.ts`; `aggroCap` 0 – potwory go nie widzą).
- Czarodziej: Chodzenie po wodzie (`waterWalk`; `hero.swimming` = false, mana ubywa tylko na wodzie). Firebolt: 35 many, 1,5 × Inteligencja + 50% od ognia, podpalenie 1/3 Inteligencji na sekundę. Pocisk magii kosztuje 5 many, odstęp ze Zręczności (`boltInterval`).
- Mroczny rycerz (elf, nieumarły; miecz): Ostrze cieni (150% + 10 za każde 5 Siły, `Mob.darkWeak`), Mroczna tarcza, Klątwa; na kółku myszy teleport z liczbami czarodzieja.
- Cechy ras: szał orka poniżej 30% zdrowia (+30% obrażeń, +20% szybkości ataku), nieumarły nie tonie, niziołka potwory widzą z 5 kafli, odporności w oknie ekwipunku (`raceResist` – na razie tylko informacja, potwory ranią fizycznie).
- Testy: `tests/skills.test.ts`, `e2e/skills.spec.ts`; w grze `window.__game.learn(id, ranga)`, `.skills()`.

## Postacie ras z paczki (ork, nieumarły, niziołek, półolbrzym)
- `src/chars/racepack.ts` (`loadPack`, `packSheet`, `PackSheet`) i `assets/art/hero_races/`: strój klasy wrysowany w postać, broń osobną nakładką (`*_w_<broń>_*`); poziom broni zmienia barwę stali (`steel`). Zbroja nie zmienia wyglądu. `isPackRace` – bez fryzury, brody i koloru skóry.
- Składanie: `tools/racepack/build.py` (z `art_source/rasy_klasy/`). Brakujące w paczce klatki renderuje `tools/racepack/render_extra.py` generatorami autora: laska nieumarłego, łuk w dłoni orka, łowienie i ścinanie klas grywalnych (wynik w `build_tmp/racepack/`, ok. godziny liczenia).
- Arkusze mają też klasy zapowiedziane – kreator pokazuje je z opisem i „Coming soon”. Półolbrzym: trzy wersje (`GIANT_KINDS`), bez grywalnej klasy.
