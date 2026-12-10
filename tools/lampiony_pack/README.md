# Sznur z lampionami między budynkami – propozycja (Glastemia)

Proponuję 3 style sznura, każdy w wersji dziennej i nocnej. Wszystkie są narysowane w skali i palecie przesłanego zrzutu miasta. Lampion ma 9x15 px, czyli mniej więcej 1/3 wysokości postaci.

| Styl | Opis | Odstęp między elementami |
|---|---|---|
| A_festyn | Papierowe lampiony w barwach miasta (czerwony, żółty, niebieski, pomarańczowy, zielony), z żeberkami i chwościkiem | co 17 px |
| B_latarnie | Małe żelazne latarenki olejne pasujące do latarni ulicznych. W dzień szkło jest matowe, w nocy świeci płomień | co 26 px |
| C_jarmark | Papierowe lampiony na przemian z trójkątnymi proporczykami w kolorach straganów | co 11 px |

Budowa sznura:
- Na obu ścianach jest żelazny wspornik z kółkiem.
- Lina zwisa łukiem, wyrysowana ciemnym rdzeniem z jaśniejszymi „skrętami”.
- Lampiony wiszą na sznureczkach na przemian 3 i 6 px, co daje rytm.
- W dzień pod lampionami leży delikatny cień na bruku.
- Nocą każdy lampion daje poświatę i plamę światła na ziemi. Poświata jest ditherowana, żeby zachować pixel-art.
- W animacji (8 klatek, 140 ms) lampiony kołyszą się o ±1 px z przesunięciem fazy, lina faluje, a płomienie migoczą.

## Pliki
- `podglad_<styl>_dzien.png` / `_noc.png`: sznury wstawione na zrzut ekranu miasta.
  - Pierwszy sznur biegnie od kamiennego domu do domu z muru pruskiego.
  - Drugi, krótki, biegnie od kamiennego domu do górnego budynku.
  - Wersja nocna jest przyciemniona automatycznie; latarnie, okna i portale świecą dalej.
- `porownanie_stylow.png`: zbliżenie x2, 3 style x dzień/noc.
- `noc_A_festyn_kolysanie.gif`: animacja nocna.
- `silnik/`: przezroczyste paski 4 klatek.
  - Warianty: 3 style x 2 kierunki izometryczne (SE, NE) x 3 rozpiętości (96, 160, 224 px) x dzień/noc.
  - Punkty zaczepienia są w `sznur_lampiony.json`.
- `lampiony_sprite_sheet.png` (+ x6): pojedyncze lampiony.
  - Wiersze: red, yellow, blue, orange, green, white, iron.
  - Kolumny: dzień, noc f0–f3.
  - Komórka 10x16, punkt zawieszenia (4,0).
- `lantern_string.py`: generator.
  - Funkcja `draw_string(img, A, B, sag, style, lit, frame)` rysuje sznur między dowolnymi dwoma punktami na ścianach i zwraca punkty światła do nocnego oświetlenia w silniku.
