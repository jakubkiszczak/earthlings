# Glastemia - łowienie ryb (wojownik_piwo)

- `npc_wojownik_piwo_{kierunek}_fishing.png` - 19 klatek, komórka 192x144 (większa niż zwykła przez wędkę,
  żyłkę i spławik), kotwica stóp (96,100). Wodę rysuje mapa; arkusz zawiera postać, wędkę, żyłkę, spławik,
  kręgi na wodzie, plusk i rybę.
- Fazy (klatki): zarzut 0-5, czekanie 6-9 (pętla), branie 10-12, zacięcie i wyciąganie 13-16, złowiona 17-18.
- `fishing.json` - czasy klatek, fazy, domyślna sekwencja 6,0 s (`default_timeline`) i pozycja spławika
  względem stóp dla każdego kierunku (`bobber_on_water`) - zarzucaj tylko, gdy to miejsce wypada na wodzie.
- `fishing.js` - `fishingSequence(meta)` = domyślne 6 s; `fishingSequence(meta, {biteAt: 9.5})` wydłuża czekanie
  do brania zgłoszonego przez serwer; `{caught: false}` = ryba uciekła. Test: `node fishing.test.mjs`.
- Widoki od tyłu (N, NE, NW): wędka, żyłka i ryba są rysowane za postacią.
- `make_fishing.py` (korzysta z `make_drinker.py`) - generator; `fishing_gif.py` - podgląd.
