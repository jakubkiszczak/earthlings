"""Tła okien w stylu ekwipunku (inventory_bg.py): drzewko umiejętności i mapa świata, puste miejsce na umiejętność oraz dwie
ikony przycisków HUD (mapa, drzewko). Bez tekstu – napisy, linie zależności i znaczniki rysuje gra.
Zapisuje assets/art/ui/skilltree/{skilltree_bg,slot}.png + skilltree.json, assets/art/ui/map/map_bg.png + map.json,
assets/art/ui/hud/icons/{map,skilltree}.png. Wpisy w assets/art/manifest.json dopisuje tools/manifest_add.py.

Uruchom z katalogu tools/hud_v2:  ../../.venv/bin/python windows_bg.py
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

from inventory import bevel, noise, rect, rivet, vignette, wood, leaf_corner
from inventory_b2 import GOLDT, TH, gold_frame
from inventory_bg import empty_slot

ART = Path(__file__).resolve().parents[2] / 'assets' / 'art' / 'ui'


def frame(W, H, seed, rb_half=96):
    """drewniana rama ze złotą listwą, wstęgą tytułu i przyciskiem zamknięcia – jak okno ekwipunku"""
    L = {'size': [W, H]}
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    wood(im, (0, 0, W - 1, H - 1), seed=seed)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W - 1, H - 1), outline=(26, 14, 8, 255))
    d.rectangle((2, 2, W - 3, H - 3), outline=GOLDT[2] + (255,)); d.rectangle((3, 3, W - 4, H - 4), outline=GOLDT[3] + (255,))
    for (x, y, fx, fy) in ((5, 5, 1, 1), (W - 6, 5, -1, 1), (5, H - 6, 1, -1), (W - 6, H - 6, -1, -1)):
        leaf_corner(im, x, y, fx, fy)
    for x in range(40, W - 40, 60):
        rivet(im, x, H - 6, (220, 180, 90)); rivet(im, x, 6, (220, 180, 90))
    rb = (W // 2 - rb_half, 3, W // 2 + rb_half, 27)
    for (sx, tip) in ((rb[0], -1), (rb[2], 1)):
        d.polygon([(sx, rb[1] + 5), (sx + tip * 18, rb[1] + 5), (sx + tip * 12, rb[1] + 14), (sx + tip * 18, rb[3] + 2), (sx, rb[3] + 2)], fill=(28, 62, 40, 255))
    bevel(im, rb, (40, 92, 58), (96, 156, 104), (20, 46, 28))
    d.line([(rb[0] + 3, rb[1] + 3), (rb[2] - 3, rb[1] + 3)], fill=GOLDT[1] + (255,)); d.line([(rb[0] + 3, rb[3] - 3), (rb[2] - 3, rb[3] - 3)], fill=GOLDT[1] + (255,))
    L['title'] = [rb[0], rb[1], rb[2] - rb[0], rb[3] - rb[1]]
    bevel(im, (W - 26, 7, W - 9, 24), (130, 40, 30), (196, 90, 66), (60, 18, 12))
    d.line([(W - 21, 11), (W - 14, 19)], fill=(255, 226, 210, 255), width=2); d.line([(W - 14, 11), (W - 21, 19)], fill=(255, 226, 210, 255), width=2)
    L['close'] = [W - 26, 7, 18, 18]
    return im, d, L


TIERS, ROW, SLOT = 5, 74, 45


def skilltree():
    W, H = 700, 440
    im, d, L = frame(W, H, 11)
    # panel drzewka: ciemna zieleń jak panel postaci, pasy kolejnych progów poziomu
    b = (12, 36, 500, H - 14)
    gold_frame(im, b)
    for y in range(b[1], b[3] + 1):
        k = (y - b[1]) / (b[3] - b[1])
        d.line([(b[0], y), (b[2], y)], fill=(int(22 + 14 * k), int(40 + 18 * k), int(34 + 8 * k), 255))
    noise(im, b, 4, 12)
    top = b[1] + 14
    for i in range(TIERS):
        y = top + i * ROW
        if i:
            for x in range(b[0] + 6, b[2] - 5):
                if x % 3:
                    im.putpixel((x, y - 8), (72, 96, 70, 255))
        # tabliczka progu poziomu
        bevel(im, (b[0] + 8, y + 8, b[0] + 51, y + 36), (58, 38, 24), (120, 86, 52), (26, 16, 10))
    L['tree'] = dict(box=[b[0], b[1], b[2] - b[0], b[3] - b[1]], top=top, row=ROW, slot=SLOT, plate=[b[0] + 8, 8, 44, 29], x0=b[0] + 62, x1=b[2] - 10)
    # pergamin opisu
    p = (512, 36, W - 14, H - 14)
    gold_frame(im, p)
    rect(im, p, (226, 204, 160)); noise(im, p, 8, 13); vignette(im, p, 44)
    L['info'] = [p[0], p[1], p[2] - p[0], p[3] - p[1]]
    out = ART / 'skilltree'
    out.mkdir(parents=True, exist_ok=True)
    im.save(out / 'skilltree_bg.png')
    s = Image.new('RGBA', (SLOT, SLOT), (0, 0, 0, 0))
    empty_slot(s, 0, 0, SLOT, SLOT)
    s.save(out / 'slot.png')
    json.dump(L, open(out / 'skilltree.json', 'w'), indent=1)


def worldmap():
    W, H = 712, 396
    im, d, L = frame(W, H, 23)
    b = (12, 36, W - 14, H - 14)
    gold_frame(im, b)
    rect(im, b, (214, 190, 144)); noise(im, b, 8, 13); vignette(im, b, 50)
    L['map'] = [b[0], b[1], b[2] - b[0], b[3] - b[1]]
    out = ART / 'map'
    out.mkdir(parents=True, exist_ok=True)
    im.save(out / 'map_bg.png')
    json.dump(L, open(out / 'map.json', 'w'), indent=1)


K, P = {}, {
    '.': None, 'o': (22, 14, 16), 'p': (236, 214, 166), 'q': (206, 178, 126), 'g': (104, 150, 74), 'b': (74, 120, 180), 'r': (200, 60, 50),
    'y': (255, 222, 120), 'e': (92, 168, 92), 'd': (60, 112, 72), 'w': (110, 74, 44),
}
ICONS = {
    'map': ['.ooo....ooo.', 'oppqoooopqqo', 'opggppqqppqo', 'opgggpqqppro', 'oppggpqqprpo', 'oppppbqbbppo',
            'opyppbqbpppo', 'oppyppqpbbpo', 'opppypqppbbo', 'oppqooooppqo', '.ooo....ooo.', '............'],
    'skilltree': ['....oooo....', '....oyyo....', '....oyyo....', '....oooo....', '.....ww.....', '..wwwwwwww..',
                  '..w......w..', 'oooo....oooo', 'oeeo....oddo', 'oeeo....oddo', 'oooo....oooo', '............'],
}


def icons():
    for n, rows in ICONS.items():
        im = Image.new('RGBA', (12, 12), (0, 0, 0, 0))
        for y, r in enumerate(rows):
            assert len(r) == 12, (n, y, len(r))
            for x, c in enumerate(r):
                if P[c]:
                    im.putpixel((x, y), P[c] + (255,))
        im.save(ART / 'hud' / 'icons' / f'{n}.png')


if __name__ == '__main__':
    skilltree(); worldmap(); icons()
    print('zapisano okna i ikony')
