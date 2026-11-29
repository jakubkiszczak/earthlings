"""Tło okna ekwipunku gry wg projektu B2 z paczki hud_v2 (inventory_b2.py): ramy, panel postaci z runicznym kręgiem,
miejsca ekwipunku z ikonami-cieniami, pergamin statystyk z ikonami wierszy, pasek efektów, siatka plecaka.
Bez tekstu, bez postaci i przedmiotów – te rysuje gra (DOM). Zapisuje assets/art/ui/inventory/inventory_bg.png
i inventory.json (pozycje elementów w pikselach natywnych, 680×470).

Uruchom z katalogu tools/hud_v2:  ../../.venv/bin/python inventory_bg.py
"""
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

import icons as I
from inventory import bevel, noise, rect, rivet, scrollbar, vignette, wood, leaf_corner, paste_icon, ghost
from inventory_b2 import GOLDT, TH, gold_frame, rotate_button

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'art' / 'ui' / 'inventory'
W, H = 680, 470


def gloves():
    """rękawica (w paczce jej nie ma) – w stylu ikon icons.py"""
    im, d = I.canvas()
    I.P(d, [(5, 3), (12, 3), (13, 10), (11, 15), (6, 15), (4, 10)], (150, 96, 50))
    for x in (5, 7, 9, 11):
        I.R(d, (x, 1, x + 1, 5), (170, 112, 60))
    I.R(d, (5, 12, 12, 15), (110, 70, 36))
    I.P(d, [(3, 7), (5, 6), (6, 10), (4, 11)], (170, 112, 60))
    I.L(d, (6, 8), (11, 8), (120, 76, 40))
    return I.outline(im)


def empty_slot(im, x, y, w, h, ghost_fn=None, scale=1, locked=False):
    fr, inner, hi, lo = TH['slot']
    rect(im, (x, y, x + w - 1, y + h - 1), fr)
    bevel(im, (x + 1, y + 1, x + w - 2, y + h - 2), (inner[0] - 10, inner[1] - 14, inner[2] - 10) if locked else inner, lo, hi)
    for (cx, cy) in ((x, y), (x + w - 2, y), (x, y + h - 2), (x + w - 2, y + h - 2)):
        rect(im, (cx, cy, cx + 1, cy + 1), GOLDT[2])
    if ghost_fn is not None:
        g = ghost(ghost_fn(), (64, 80, 60) if locked else TH['ghost'])
        paste_icon(im, g, (x, y, x + w - 1, y + h - 1), scale)


def main():
    L = {'size': [W, H]}
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    wood(im, (0, 0, W - 1, H - 1), seed=5)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W - 1, H - 1), outline=(26, 14, 8, 255))
    d.rectangle((2, 2, W - 3, H - 3), outline=GOLDT[2] + (255,)); d.rectangle((3, 3, W - 4, H - 4), outline=GOLDT[3] + (255,))
    for (x, y, fx, fy) in ((5, 5, 1, 1), (W - 6, 5, -1, 1), (5, H - 6, 1, -1), (W - 6, H - 6, -1, -1)):
        leaf_corner(im, x, y, fx, fy)
    for x in range(40, W - 40, 60):
        rivet(im, x, H - 6, (220, 180, 90)); rivet(im, x, 6, (220, 180, 90))
    # wstęga tytułu (napis rysuje gra)
    rb = (W // 2 - 96, 3, W // 2 + 96, 27)
    for (sx, tip) in ((rb[0], -1), (rb[2], 1)):
        d.polygon([(sx, rb[1] + 5), (sx + tip * 18, rb[1] + 5), (sx + tip * 12, rb[1] + 14), (sx + tip * 18, rb[3] + 2), (sx, rb[3] + 2)], fill=(28, 62, 40, 255))
    bevel(im, rb, (40, 92, 58), (96, 156, 104), (20, 46, 28))
    d.line([(rb[0] + 3, rb[1] + 3), (rb[2] - 3, rb[1] + 3)], fill=GOLDT[1] + (255,)); d.line([(rb[0] + 3, rb[3] - 3), (rb[2] - 3, rb[3] - 3)], fill=GOLDT[1] + (255,))
    L['title'] = [rb[0], rb[1], rb[2] - rb[0], rb[3] - rb[1]]
    # zamknij
    bevel(im, (W - 26, 7, W - 9, 24), (130, 40, 30), (196, 90, 66), (60, 18, 12))
    d.line([(W - 21, 11), (W - 14, 19)], fill=(255, 226, 210, 255), width=2); d.line([(W - 14, 11), (W - 21, 19)], fill=(255, 226, 210, 255), width=2)
    L['close'] = [W - 26, 7, 18, 18]

    # ---------------- panel postaci
    lb = (12, 36, 262, H - 14)
    gold_frame(im, lb)
    for y in range(lb[1], lb[3] + 1):
        k = (y - lb[1]) / (lb[3] - lb[1])
        d.line([(lb[0], y), (lb[2], y)], fill=(int(22 + 14 * k), int(40 + 18 * k), int(34 + 8 * k), 255))
    rr = random.Random(4)
    for i in range(14):
        x = lb[0] + rr.randint(0, lb[2] - lb[0]); hgt = rr.randint(50, 110); base = lb[1] + 220
        d.polygon([(x, base - hgt), (x - hgt // 5, base), (x + hgt // 5, base)], fill=(18 + i % 3 * 3, 34 + i % 3 * 3, 28, 255))
    noise(im, lb, 4, 12)
    for i in range(30):
        x, y = rr.randint(lb[0] + 4, lb[2] - 4), rr.randint(lb[1] + 30, lb[1] + 200)
        im.putpixel((x, y), (200, 230, 150, 255) if i % 3 else (255, 250, 200, 255))
    L['left'] = [lb[0], lb[1], lb[2] - lb[0], lb[3] - lb[1]]
    # pasek doświadczenia (wypełnienie rysuje gra)
    xb = (lb[0] + 40, lb[1] + 38, lb[2] - 40, lb[1] + 46)
    bevel(im, xb, (40, 28, 20), (24, 16, 10), (150, 120, 84))
    L['xp'] = [xb[0] + 1, xb[1] + 1, xb[2] - xb[0] - 2, xb[3] - xb[1] - 2]
    cx, fy = (lb[0] + lb[2]) // 2, 292
    d.ellipse((cx - 52, fy - 12, cx + 52, fy + 12), fill=(30, 58, 40, 255), outline=(120, 190, 120, 255))
    d.ellipse((cx - 42, fy - 8, cx + 42, fy + 8), outline=(80, 150, 90, 255))
    for k in range(12):
        a = 2 * math.pi * k / 12
        im.putpixel((int(cx + 47 * math.cos(a)), int(fy + 10 * math.sin(a))), (190, 250, 180, 255))
    L['hero'] = [cx, fy]
    rotate_button(im, cx - 34, fy + 24, True); rotate_button(im, cx + 34, fy + 24, False)
    L['rotL'] = [cx - 34 - 9, fy + 24 - 9, 18, 18]; L['rotR'] = [cx + 34 - 9, fy + 24 - 9, 18, 18]
    L['rotLabel'] = [cx, fy + 34]
    E = I.EQUIP
    # miejsca: klucz panelu gry, ikona-cień, zablokowane w prototypie
    left = [('helm', E['helm'], False), ('cape', E['peleryna'], True), ('chest', E['zbroja'], False), ('gloves', gloves, False), ('boots', E['buty'], False)]
    right = [('amulet', E['amulet'], False), ('ring', E['pierscien'], False), ('ring2', E['pierscien'], True), ('belt', E['pas'], True), ('talisman', E['talizman'], True)]
    slots = {}
    for items, xs, anc in ((left, lb[0] + 8, 'l'), (right, lb[2] - 38, 'r')):
        for i, (key, fn, locked) in enumerate(items):
            y = lb[1] + 56 + i * 44
            empty_slot(im, xs, y, 30, 30, fn, 1, locked)
            slots[key] = dict(r=[xs, y, 30, 30], label=[xs if anc == 'l' else xs + 30, y + 30], anchor=anc, locked=locked)
    for (x, key, fn) in ((cx - 52, 'sword', E['bron']), (cx + 8, 'shield', E['tarcza'])):
        empty_slot(im, x, fy + 46, 44, 44, fn, 2)
        slots[key] = dict(r=[x, fy + 46, 44, 44], label=[x + 22, fy + 90], anchor='m', locked=False)
    L['eq'] = slots
    im.alpha_composite(I.coin(), (lb[0] + 8, lb[3] - 16))
    L['gold'] = [lb[0] + 22, lb[3] - 19]
    L['leftInfo'] = [lb[2] - 6, lb[3] - 19]

    # ---------------- pergamin statystyk (3 kolumny)
    sb = (272, 36, W - 14, 222)
    gold_frame(im, sb)
    rect(im, sb, (226, 204, 160)); noise(im, sb, 8, 13); vignette(im, sb, 44)
    cw = (sb[2] - sb[0]) // 3
    for k in (1, 2):
        x = sb[0] + k * cw
        for y in range(sb[1] + 8, sb[3] - 8):
            im.putpixel((x, y), (176, 146, 104, 255) if y % 3 else (226, 204, 160, 255))
    cols = [sb[0] + 6, sb[0] + cw + 6, sb[0] + 2 * cw + 6]
    L['stats'] = dict(cols=cols, colW=cw - 12, top=sb[1] + 3, lh=15)

    def rows(x, y, icons_, w):
        out = []
        for i, fn in enumerate(icons_):
            yy = y + i * 15
            im.alpha_composite(fn(), (x, yy + 3))
            if i < len(icons_) - 1:
                for xx in range(x + 12, x + w, 2):
                    im.putpixel((xx, yy + 13), (196, 172, 130, 255))
            out.append(yy)
        return out
    w_ = cw - 12
    # kol. 1: atrybuty (4) i walka (obrażenia, pancerz, zasięg)
    attr_y = rows(cols[0], sb[1] + 20, [I.i_attr((200, 70, 60)), I.i_attr((200, 60, 110)), I.i_attr((90, 180, 90)), I.i_attr((90, 130, 220))], w_)
    free_y = attr_y[-1] + 15
    combat_head = free_y + 16
    combat_y = rows(cols[0], combat_head + 17, [I.i_sword, I.i_armor, I.i_range], w_)
    # kol. 2: szczegóły
    det_y = rows(cols[1], sb[1] + 20, [I.i_air, I.i_resist, I.i_attr((220, 190, 70)), I.i_heart, I.i_star], w_)
    # kol. 3: regeneracja, paski, postać
    reg_y = rows(cols[2], sb[1] + 20, [I.i_heart, I.i_star], w_)
    yb = reg_y[-1] + 15
    bars = []
    for k, ic in enumerate((I.i_heart, I.i_star)):
        b = (cols[2] + 12, yb + 8 + k * 20, sb[2] - 8, yb + 18 + k * 20)
        bevel(im, b, (40, 28, 20), (24, 16, 10), (150, 120, 84))
        im.alpha_composite(ic(), (b[0] - 11, b[1] + 1))
        bars.append([b[0] + 1, b[1] + 1, b[2] - b[0] - 2, b[3] - b[1] - 2])
    L['stats'].update(attr=attr_y, free=free_y, combatHead=combat_head, combat=combat_y, det=det_y, reg=reg_y, bars=bars,
                      charHead=yb + 48, char=[yb + 64, yb + 79])

    # ---------------- pasek efektów
    bfb = (272, 232, W - 14, 266)
    gold_frame(im, bfb)
    rect(im, bfb, (26, 34, 24))
    buffs = []
    for i in range(10):
        x = bfb[0] + 120 + i * 27; y = bfb[1] + 3
        ImageDraw.Draw(im).rectangle((x, y, x + 20, y + 20), outline=(60, 72, 56, 255))
        buffs.append([x, y, 21, 21])
    L['buffs'] = dict(label=[bfb[0] + 6, bfb[1] + 3], slots=buffs)

    # ---------------- plecak
    bb = (272, 276, W - 14, H - 14)
    gold_frame(im, bb)
    rect(im, bb, (32, 44, 30)); noise(im, bb, 3, 14)
    gx, gy, cs, ncol, nrow = bb[0] + 6, bb[1] + 22, 27, 13, 5
    for r in range(nrow):
        for c in range(ncol):
            empty_slot(im, gx + c * cs, gy + r * cs, cs - 1, cs - 1)
    scrollbar(im, bb[2] - 13, gy, nrow * cs - 1, TH, pos=0, frac=1.0)
    L['bag'] = dict(box=[bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]], grid=[gx, gy], cell=cs, cols=ncol, rows=nrow,
                    tabs=[bb[0] + 4, bb[1] + 2], count=[bb[2] - 6, bb[1] + 2])

    OUT.mkdir(parents=True, exist_ok=True)
    im.save(OUT / 'inventory_bg.png')
    json.dump(L, open(OUT / 'inventory.json', 'w'), indent=1)
    print('zapisano', OUT / 'inventory_bg.png', im.size)


if __name__ == '__main__':
    main()
