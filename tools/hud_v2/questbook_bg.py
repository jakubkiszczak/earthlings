"""Tło dziennika zadań (J): otwarta księga – skórzana okładka ze złotymi okuciami, dwie pergaminowe strony, zakładka; bez tekstu.
Zapisuje assets/art/ui/questlog/questlog_bg.png + questlog.json i ikonę assets/art/ui/hud/icons/questlog.png.

Uruchom z katalogu tools/hud_v2:  ../../.venv/bin/python questbook_bg.py
"""
import json

from PIL import Image, ImageDraw

from inventory import bevel, noise, rect, rivet, vignette
from inventory_b2 import GOLDT
from windows_bg import ART, P

W, H = 600, 400


def book():
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    top = 16
    # okładka
    bevel(im, (0, top, W - 1, H - 1), (98, 42, 30), (150, 76, 50), (48, 18, 14))
    noise(im, (2, top + 2, W - 3, H - 3), 7, 31)
    d.rectangle((0, top, W - 1, H - 1), outline=(26, 12, 8, 255))
    for k, c in ((4, GOLDT[2]), (5, GOLDT[3])):
        d.rectangle((k, top + k, W - 1 - k, H - 1 - k), outline=c + (255,))
    for (x, y, fx, fy) in ((0, top, 1, 1), (W - 1, top, -1, 1), (0, H - 1, 1, -1), (W - 1, H - 1, -1, -1)):   # okucia rogów
        for i in range(26):
            c = GOLDT[1] if i in (0, 1) else GOLDT[3] if i > 22 else GOLDT[2]
            d.line([(x + fx * (26 - i), y + fy * i), (x, y + fy * i)], fill=c + (255,))
        rivet(im, x + fx * 7, y + fy * 7, (250, 226, 150))
    # brzegi kartek, potem strony
    mid = W // 2
    pl, pr = (14, top + 14, mid - 1, H - 15), (mid, top + 14, W - 15, H - 15)
    for i, c in enumerate(((150, 122, 84), (206, 182, 136), (168, 140, 98), (222, 200, 154))):
        d.rectangle((pl[0] - 4 + i, pl[1] + 2, pr[2] + 4 - i, pr[3] + 4 - i), outline=c + (255,))
    for n, b in enumerate((pl, pr)):
        rect(im, b, (230, 210, 166)); noise(im, b, 7, 40 + n); vignette(im, b, 34)
    # wgięcie kartek przy grzbiecie: cień zwężający się od środka
    for x in range(26):
        a = int(110 * (1 - x / 26) ** 2)
        for px in (mid - 1 - x, mid + x):
            for y in range(pl[1], pl[3] + 1):
                r, g, b_, _ = im.getpixel((px, y))
                im.putpixel((px, y), (r * (255 - a) // 255, g * (255 - a) // 255, b_ * (255 - a) // 255, 255))
    for b in (pl, pr):
        x0, x1 = (b[0] + 12, b[2] - 26) if b is pl else (b[0] + 26, b[2] - 12)
        d.line([(x0, b[1] + 26), (x1, b[1] + 26)], fill=(150, 112, 70, 255)); d.line([(x0, b[1] + 28), (x1, b[1] + 28)], fill=(196, 164, 116, 255))
    # wstążka-zakładka
    d.polygon([(W - 58, H - 15), (W - 46, H - 15), (W - 46, H - 1), (W - 52, H - 6), (W - 58, H - 1)], fill=(170, 40, 40, 255))
    d.line([(W - 58, H - 15), (W - 58, H - 2)], fill=(222, 90, 76, 255))
    # wstęga tytułu i zamykanie jak w innych oknach
    rb = (mid - 86, 3, mid + 86, 27)
    for (sx, t) in ((rb[0], -1), (rb[2], 1)):
        d.polygon([(sx, rb[1] + 5), (sx + t * 18, rb[1] + 5), (sx + t * 12, rb[1] + 14), (sx + t * 18, rb[3] + 2), (sx, rb[3] + 2)], fill=(28, 62, 40, 255))
    bevel(im, rb, (40, 92, 58), (96, 156, 104), (20, 46, 28))
    for y in (rb[1] + 3, rb[3] - 3):
        d.line([(rb[0] + 3, y), (rb[2] - 3, y)], fill=GOLDT[1] + (255,))
    c = (W - 36, 22, W - 19, 39)
    bevel(im, c, (130, 40, 30), (196, 90, 66), (60, 18, 12))
    d.line([(c[0] + 5, c[1] + 4), (c[0] + 12, c[1] + 12)], fill=(255, 226, 210, 255), width=2); d.line([(c[0] + 12, c[1] + 4), (c[0] + 5, c[1] + 12)], fill=(255, 226, 210, 255), width=2)
    L = dict(size=[W, H], title=[rb[0], rb[1], rb[2] - rb[0], rb[3] - rb[1]], close=[c[0], c[1], 18, 18],
             left=[pl[0] + 12, pl[1] + 8, pl[2] - pl[0] - 38, pl[3] - pl[1] - 16], right=[pr[0] + 26, pr[1] + 8, pr[2] - pr[0] - 38, pr[3] - pr[1] - 16])
    out = ART / 'questlog'
    out.mkdir(parents=True, exist_ok=True)
    im.save(out / 'questlog_bg.png')
    json.dump(L, open(out / 'questlog.json', 'w'), indent=1)


ICON = ['............', '.oooo..oooo.', 'orppqooqpppo', 'orpwpqqpwwpo', 'orpppqqpppro', 'orpwwqqpwwpo', 'orpppqqppppo', 'orpwpqqpwwpo', 'orpppqqppppo', 'orrrroorrrro', '.oooo..oooo.', '............']


def icon():
    im = Image.new('RGBA', (12, 12), (0, 0, 0, 0))
    for y, r in enumerate(ICON):
        assert len(r) == 12, y
        for x, c in enumerate(r):
            if P[c]:
                im.putpixel((x, y), P[c] + (255,))
    im.save(ART / 'hud' / 'icons' / 'questlog.png')


if __name__ == '__main__':
    book(); icon()
    print('zapisano dziennik zadań')
