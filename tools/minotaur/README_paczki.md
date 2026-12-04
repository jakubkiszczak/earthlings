# Glastemia - bohater Minotaur (komplet)

Postać: ciemnobrązowa sierść, byczy garb z grzywą, groźne ludzkie oczy (białko + krwistoczerwona tęczówka),
kły, długie rogi z ciemnymi szpicami, blizny, kolczasty naramiennik, klamra-czaszka, dwusieczny topór.
Kierunki zawsze: S, SE, E, NE, N, NW, W, SW.

| Folder | Pliki | Komórka / kotwica stóp | Zawartość |
|---|---|---|---|
| `podstawowe/` | `hero_minotaur_{dir}.png`, `hero_minotaur.json` | 82x93 / (41,82) | 15 klatek: idle 0-1, walk 2-5, attack 6-7, sit 8-9, power_strike 10-13, death 14 |
| `lowienie/` | `hero_minotaur_{dir}_fishing.png`, `fishing.json`, `fishing.js` | 192x144 / (96,100) | 19 klatek, 6 s, format jak u wojownika |
| `scinanie/` | `hero_minotaur_{dir}_chop.png`, `drzewo_{dir}_chop.png`, `chop.json`, `chop.js` | 192x144 / (96,100); drzewo 240x208 / (120,140) | 9 klatek postaci + 8 klatek drzewa (kołysanie, upadek, pniak) |
| `ataki_specjalne/` | `hero_minotaur_{dir}_charge.png`, `hero_minotaur_{dir}_spin.png`, `combat_moves.json`, `combat_moves.js` | 192x144 / (96,100) | szarża rogami (2,1 s biegu), wir toporem (3 obroty) |
| `generator/` | `mino.py` + skrypty czynności | - | model 3D minotaura i generatory arkuszy (Python + numpy + Pillow) |

Każdy folder ma podglądy (PNG/GIF) i, tam gdzie jest kod, test: `node fishing.test.mjs`, `node chop.test.mjs`,
`node combat_moves.test.mjs`.

Generator: uruchamiaj z folderu `generator/`: `python3 mino.py` (podstawowe, potem `export.py`),
`python3 fishing_mino.py`, `python3 chop_mino.py`, `python3 moves_mino.py`.
