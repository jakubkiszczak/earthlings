"""Plan Tornemii z góry (docs/tornemia/plan.png) – rysowany z danych generatora (tools/tornemia.py), więc zawsze zgodny z grą.
Uruchomienie: .venv/bin/python -W ignore tools/tornemia_plan.py. Północ u góry; jednostka opisu: kafel."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import terrain as TR
import tornemia as TO

OUT = Path(__file__).resolve().parents[1] / 'docs' / 'tornemia' / 'plan.png'
S, LEG = 14, 520                            # piksele na kafel, szerokość legendy
INK, PAPER = (38, 30, 24), (238, 230, 207)
FONT = lambda n: ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', n)
NAMES = [(('palace', 'ptower'), 'Pałac królewski', (228, 194, 92)), (('church', 'ctower'), 'Katedra (2× Stilden)', (150, 150, 176)), ('inn', 'Karczma „The Gilded Swan”', (200, 104, 74)),
         (('barracks', 'btower'), 'Koszary', (150, 70, 60)), ('weapons', 'Sklep z bronią', (174, 70, 68)), ('armour', 'Sklep z uzbrojeniem', (88, 116, 170)),
         ('jewels', 'Sklep z akcesoriami', (154, 100, 180)), ('alchemist', 'Sklep alchemiczny', (76, 154, 106)), ('store', 'Port i magazyny', (140, 110, 62))]


def main():
    n = TO.NCELL * TO.C // TO.T
    gu, gv = np.meshgrid(TO.OU + (np.arange(n * S) + 0.5) * TO.T / S, TO.OV + (np.arange(n * S) + 0.5) * TO.T / S)
    H, mat, _ = TO.apply(gu.astype(np.float32), gv.astype(np.float32))
    img = np.zeros(H.shape + (3,), np.uint8)
    img[:] = (143, 184, 102)
    for k, c in {TR.DIRT: (190, 160, 110), TR.PATH: (214, 200, 168), TR.PAVE: (208, 196, 168), TR.WATER: (78, 146, 196), TR.WALL: (126, 122, 118), TR.STONE: (150, 146, 140), TR.ROOF: (200, 142, 92), TR.WOOD: (150, 110, 64)}.items():
        img[mat == k] = c
    im = Image.new('RGB', (n * S + LEG, n * S), PAPER)
    im.paste(Image.fromarray(img), (0, 0))
    d = ImageDraw.Draw(im)
    P = lambda x, y: (x * S, y * S)
    at = {}
    for b in TO.buildings():
        i = next((i for i, (t, _, _) in enumerate(NAMES) if str(b['tag']).startswith(t)), None)
        box = [(b['u0'] - TO.OU) / TO.T * S, (b['v0'] - TO.OV) / TO.T * S, (b['u1'] - TO.OU) / TO.T * S, (b['v1'] - TO.OV) / TO.T * S]
        d.rectangle(box, fill=NAMES[i][2] if i is not None else (200, 142, 92), outline=INK)
        if i is not None:
            at.setdefault(i, []).append(box)
    for (x, y, w, h), c in zip(TO.STRUCT_LOTS, ((116, 86, 74), (140, 112, 64))):
        d.rectangle([*P(x, y), *P(x + w, y + h)], fill=c, outline=INK)
    dot = lambda x, y, r, c: d.ellipse([x * S - r, y * S - r, x * S + r, y * S + r], fill=c, outline=(255, 255, 255))
    for x, y in TO.COLUMNS:
        dot(x, y, 5, (250, 246, 232))
    for x, y in TO.STATUES:
        d.rectangle([x * S - 7, y * S - 7, x * S + 7, y * S + 7], fill=(250, 246, 232), outline=INK)
    for s in TO.STALLS:
        d.rectangle([s[0][0] * S - 11, s[0][1] * S - 7, s[0][0] * S + 11, s[0][1] * S + 7], fill=(240, 226, 196), outline=(170, 40, 40))
    for x, y in TO.wells():
        dot(x, y, 8, (40, 110, 190))
    T = TO.info()
    local = lambda p: ((p['cx'] - TO.CX0) * 40 + p['u'] / 32, (p['cy'] - TO.CY0) * 40 + p['v'] / 32)
    for p in T['guards'] + T['crossbows']:
        dot(*local(p), 6, (196, 40, 56))
    dot(*TO.LOFTUS, 9, (60, 80, 200))
    badge = lambda x, y, t: (d.ellipse([x - 17, y - 17, x + 17, y + 17], fill=(255, 250, 232), outline=INK, width=2), d.text((x, y), t, font=FONT(19), fill=INK, anchor='mm'))
    for i, bs in at.items():
        badge((min(b[0] for b in bs) + max(b[2] for b in bs)) / 2, (min(b[1] for b in bs) + max(b[3] for b in bs)) / 2, str(i + 1))
    rows = [(f'{i + 1}. {t}', c) for i, (_, t, c) in enumerate(NAMES)]
    for (x, y, w, h), t, c in zip(TO.STRUCT_LOTS, ('Kuźnia', 'Warsztat'), ((116, 86, 74), (140, 112, 64))):
        rows.append((f'{len(rows) + 1}. {t}', c))
        badge((x + w / 2) * S, (y + h / 2) * S, str(len(rows)))
    label = lambda x, y, t: d.text(P(x, y), t, font=FONT(20), fill=INK, stroke_width=3, stroke_fill=(255, 252, 240), anchor='mm')
    for x, y, t in [(60, 97.8, 'Wielki plac'), (94, 62.6, 'Plac handlowy'), (57, 17, 'Ogrody królewskie'), (TO.LOFTUS[0] + 4, TO.LOFTUS[1], 'Loftus'), (28, 33, 'Rzeka'), (60, 1, 'Brama północna'), (60, 119, 'Brama południowa'), (6, 60, 'Brama zach.'), (113, 60, 'Brama wsch.')]:
        label(x, y, t)
    x, y = n * S + 30, 40
    d.text((x, y), 'Tornemia – plan z góry', font=FONT(32), fill=INK)
    y += 70
    for t, c in rows + [('Domy mieszkalne', (200, 142, 92)), ('Strażnik lub kusznik', (196, 40, 56)), ('Loftus (wyjmuje dusze)', (60, 80, 200)), ('Kolumna, posąg', (250, 246, 232)), ('Studnia', (40, 110, 190))]:
        d.rectangle([x, y + 3, x + 24, y + 23], fill=c, outline=INK)
        d.text((x + 36, y), t, font=FONT(21), fill=INK)
        y += 36
    im.save(OUT, optimize=True)


if __name__ == '__main__':
    main()
