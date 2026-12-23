# Tornemia – stolica krainy Glastemia

Plan z góry: `docs/tornemia/plan.png` (rysuje go `tools/tornemia_plan.py` z danych generatora, więc zawsze zgadza się z grą).

## Gdzie co jest w kodzie
- `tools/tornemia.py` – cały układ (stałe na górze pliku, w kaflach 0–120), teren, budowle, rekwizyty; dopisuje do `world.json` komórki 41–43 × 0–2 (`group: 'tornemia'`), wnętrza i blok `tornemia` (posterunki, patrole, bramy, rzeka, pomosty, ławki, miejsca na mapę). Całość: `.venv/bin/python -W ignore tools/tornemia.py` (ok. 25 min), same komórki: `… 42,1 43,1`, samo wnętrze karczmy: `… inn`, podgląd jednego widoku: `WG_ROTS=0`.
- `tools/tornemia_sprites.py` – posągi, kolumny, stragany, łodzie, kraty bram. `tools/tornemia_inn.py` – karczma (parter `swan`, piętro `swan_up`).
- `src/data/tornemia.ts` – mieszkańcy; `src/game/tornemia.ts` – kraty, łodzie, fontanna (tylko obraz); `src/logic/barges.ts` – ruch łodzi; `src/chars/cityfolk.ts` – kusznicy i Loftus; `src/ui/loftus.ts` – okno Loftusa; `STOCK` w `src/logic/shop.ts` i `BALANCE.tornemia` – towar i ceny.
- Kuźnia i warsztat to drugie egzemplarze modeli ze Stilden (`tforge`, `tworkshop` w `src/data/structures.ts`, pole `art`).
- Mapa (M): osobny plan `assets/generated/map/tornemia_{0..3}.png` – `tools/map_image.py tornemia`.

## Układ
- Koło o średnicy 116 kafli = ok. 8× powierzchnia Stilden, 3×3 komórki. Mur 156 tekseli (Stilden 120), 4 bramy po 2 strażników, 16 kuszników, 4 patrole.
- Środek: pałac na wyspie, fosa, jeden most od południa, 2 strażników; Loftus tuż za mostem.
- Południe: aleja kolumn, Wielki plac, fontanna 4× większa niż w Stilden, karczma „The Gilded Swan”, katedra dwa razy większa niż w Stilden.
- Wschód: plac handlowy ze straganami, sklepy: broń, uzbrojenie, akcesoria, alchemik.
- Północ: ogrody królewskie i koszary z placem ćwiczeń. Zachód, za rzeką: kuźnia, warsztat, port z trzema pomostami i magazynami.
- 64 domy mieszkalne w całym mieście.

## Zasady
- Do miasta prowadzi tylko Scroll of Tornemia (`tornemia_scroll`): 500 złota u alchemika w Tornemii. W Stilden nikt go na razie nie sprzedaje. Z powrotem: zwykły Town Scroll, czar Portal albo Loftus (za darmo).
- Dookoła miasta stoi mgła; pieszo z krain się tu nie wejdzie (serwer też tego pilnuje: `capital()` w `src/logic/online.ts`).
- Loftus wyjmuje duszę za `BALANCE.souls.extract` = 10 000 złota za sztukę; dusza wraca do plecaka.
- Kraty nie blokują przejścia. Pałacu, koszar i katedry nie da się na razie zwiedzić w środku. Sklepy używają wspólnego wnętrza sklepu z różnym towarem i sprzedawcą.
