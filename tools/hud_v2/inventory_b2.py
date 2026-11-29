"""Proposal B, refined: clearer font, more detail, active buffs strip, hero rotation controls, item tooltip."""
import math, random
from PIL import Image, ImageDraw
import pxfont as F
import icons as I
from inventory import (rect, bevel, noise, vignette, rivet, paste_icon, ghost, scrollbar, wood, leaf_corner,
                       ATTR, COMBAT, RES, BAG_ITEMS)

FONT, FS = 'jersey', 15          # layout metrics (native)
HFONT, HS = 'pixelify_b', 13
Q = []                           # text is drawn after the 2x upscale with crisp fonts at full resolution
ROLE = {'body': ('jersey', 24, 0), 'head': ('jersey', 30, -4), 'title': ('jersey', 30, -4), 'small': ('jersey', 20, -1), 'tiny': ('tiny5', 20, -4)}
def qtext(xy, s, role='body', fill=(240, 232, 206), anchor='l', outline=None):
    Q.append((xy, s, role, fill, anchor, outline))
def flush(big):
    for (xy, s, role, fill, anchor, outline) in Q:
        fn, sz, dy = ROLE[role]
        F.text(big, (xy[0] * 2, xy[1] * 2 + dy), s, fn, sz, fill=fill, anchor=anchor, outline=outline)
def qwidth(s, role='body'):
    fn, sz, _ = ROLE[role]; return F.width(s, fn, sz) / 2

def load_hero(row=1, frame=0):
    sheet = Image.open('/home/claude/glastemia_art/docs/preview/compose_check.png').convert('RGBA')
    h = sheet.crop((frame * 82, row * 93, frame * 82 + 82, row * 93 + 93))
    bg = h.getpixel((0, 0)); px = h.load()
    for y in range(h.height):
        for x in range(h.width):
            if px[x, y] == bg: px[x, y] = (0, 0, 0, 0)
    return h.crop(h.getbbox())

TH = {'slot': ((26, 18, 10), (56, 72, 50), (104, 126, 88), (22, 30, 20)), 'ghost': (84, 104, 78),
      'btn': (112, 80, 44), 'btn_hi': (184, 146, 88), 'btn_lo': (50, 32, 18), 'text': (240, 232, 206),
      'value': (255, 222, 120), 'head': (236, 200, 104), 'shadow': None}
INK, INK_V, INK_H = (58, 36, 20), (128, 56, 16), (100, 60, 14)
GOLDT = [(252, 226, 130), (232, 186, 70), (184, 134, 40), (120, 84, 26)]

def t(im, xy, s, fill=None, anchor='l', dark=False, font=FONT, size=FS, role=None):
    """text on dark panels gets a dark outline, on parchment plain dark ink"""
    r = role or ('title' if font == HFONT else 'small' if font == 'tiny5' else 'body')
    if dark: qtext(xy, s, r, fill or INK, anchor)
    else: qtext(xy, s, r, fill or TH['text'], anchor, (12, 16, 10))

def gold_frame(im, b):
    bevel(im, (b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3), GOLDT[2], GOLDT[0], GOLDT[3])
    bevel(im, (b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1), (60, 40, 20), (30, 18, 10), (110, 80, 40))
    for (x, y) in ((b[0] - 3, b[1] - 3), (b[2] - 1, b[1] - 3), (b[0] - 3, b[3] - 1), (b[2] - 1, b[3] - 1)):
        rect(im, (x, y, x + 4, y + 4), GOLDT[1]); im.putpixel((x + 1, y + 1), GOLDT[0] + (255,)); im.putpixel((x + 3, y + 3), GOLDT[3] + (255,))

def slot2(im, x, y, w, h, icon=None, empty=None, scale=1, count=None, rarity=None, hover=False):
    fr, inner, hi, lo = TH['slot']
    rect(im, (x, y, x + w - 1, y + h - 1), fr)
    bevel(im, (x + 1, y + 1, x + w - 2, y + h - 2), inner, lo, hi)
    d = ImageDraw.Draw(im)
    # tiny gold corner studs
    for (cx, cy) in ((x, y), (x + w - 2, y), (x, y + h - 2), (x + w - 2, y + h - 2)):
        rect(im, (cx, cy, cx + 1, cy + 1), GOLDT[2])
    if rarity: d.rectangle((x + 2, y + 2, x + w - 3, y + h - 3), outline=rarity + (255,))
    if hover:
        d.rectangle((x - 1, y - 1, x + w, y + h), outline=(255, 244, 190, 255))
        d.rectangle((x + 1, y + 1, x + w - 2, y + h - 2), outline=(250, 220, 120, 255))
    if icon is not None: paste_icon(im, icon, (x, y, x + w - 1, y + h - 1), scale)
    elif empty is not None: paste_icon(im, ghost(empty, TH['ghost']), (x, y, x + w - 1, y + h - 1), scale)
    if count: qtext((x + w - 3, y + h - 10), str(count), 'tiny', (255, 250, 235), 'r', (0, 0, 0))

def stat_rows2(im, x, y, w, rows, kind, lh=15, plus=False):
    for i, row in enumerate(rows):
        yy = y + i * lh
        name, val, ic = row
        icon = I.i_attr(ic)() if kind == 'attr' else ic()
        im.alpha_composite(icon, (x, yy + 3))
        t(im, (x + 12, yy - 1), name, dark=True)
        vx = x + w - (13 if plus else 0)
        t(im, (vx, yy - 1), val, fill=INK_V, anchor='r', dark=True)
        if plus:
            bevel(im, (x + w - 10, yy + 2, x + w - 1, yy + 11), (70, 120, 60), (130, 190, 110), (30, 60, 26))
            d = ImageDraw.Draw(im)
            d.line([(x + w - 8, yy + 6), (x + w - 3, yy + 6)], fill=(230, 255, 220, 255))
            d.line([(x + w - 6, yy + 4), (x + w - 6, yy + 9)], fill=(230, 255, 220, 255))
        if i < len(rows) - 1:
            for xx in range(x + 12, x + w - (14 if plus else 0), 2): im.putpixel((xx, yy + 13), (196, 172, 130, 255))
    return y + len(rows) * lh

def head(im, x, y, s, anchor='l', dark=True):
    if dark: qtext((x, y), s, 'head', INK_H, anchor)
    else: qtext((x, y), s, 'head', TH['head'], anchor, (12, 16, 10))

def bar(im, b, frac, col, label, icon=None):
    bevel(im, b, (40, 28, 20), (24, 16, 10), (150, 120, 84))
    x1 = b[0] + 1 + int((b[2] - b[0] - 2) * frac)
    rect(im, (b[0] + 1, b[1] + 1, x1, b[3] - 1), col)
    rect(im, (b[0] + 1, b[1] + 1, x1, b[1] + 2), tuple(min(255, c + 60) for c in col))
    for xx in range(b[0] + 10, b[2], 10): ImageDraw.Draw(im).line([(xx, b[3] - 3), (xx, b[3] - 1)], fill=(0, 0, 0, 90))
    qtext(((b[0] + b[2]) / 2, b[1] - 2), label, 'small', (255, 250, 240), 'm', (0, 0, 0))
    if icon: im.alpha_composite(icon, (b[0] - 11, b[1] + 1))

def rotate_button(im, cx, cy, ccw):
    d = ImageDraw.Draw(im)
    d.ellipse((cx - 9, cy - 9, cx + 9, cy + 9), fill=(30, 20, 12, 255))
    d.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), fill=GOLDT[2] + (255,))
    d.ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill=(60, 96, 62, 255))
    d.ellipse((cx - 7, cy - 7, cx + 4, cy + 3), fill=(80, 124, 80, 255))
    # curved arrow
    a0, a1 = (40, 300) if ccw else (240, 140 + 360)
    d.arc((cx - 4, cy - 4, cx + 4, cy + 4), 60 if ccw else -120, 300 if ccw else 120, fill=(250, 240, 200, 255), width=2)
    if ccw: d.polygon([(cx + 1, cy - 7), (cx + 5, cy - 4), (cx + 1, cy - 1)], fill=(250, 240, 200, 255))
    else: d.polygon([(cx - 1, cy - 7), (cx - 5, cy - 4), (cx - 1, cy - 1)], fill=(250, 240, 200, 255))

def direction_ring(im, cx, cy, active=1):
    for k in range(8):
        a = math.radians(90 + 45 * k)                 # S, SE, E ... clockwise on screen (S at bottom)
        x, y = int(round(cx + 9 * math.cos(a) * -1 if False else cx + 9 * math.cos(math.radians(90 - 45 * k)))), int(round(cy + 5 * math.sin(math.radians(90 - 45 * k))))
        c = (255, 226, 120) if k == active else (90, 120, 86)
        rect(im, (x - 1, y - 1, x + 1, y + 1), c if k == active else (40, 60, 40))
        im.putpixel((x, y), c + (255,))

BUFFS = [  # icon fn, frame colour, timer, stacks, name
    (I.i_sword, (90, 200, 90), '12:30', None), (I.i_heart, (90, 200, 90), '4:05', None), (I.i_armor, (90, 200, 90), '9:48', 2),
    (I.i_fire, (90, 200, 90), '2:10', None), (I.i_star, (90, 200, 90), '27:00', None), (I.i_air, (90, 200, 90), '0:45', None),
    (I.i_dark, (220, 60, 50), '0:18', 3),
]

def proposal_b2():
    W, H = 680, 470
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    wood(im, (0, 0, W - 1, H - 1), seed=5)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W - 1, H - 1), outline=(26, 14, 8, 255))
    d.rectangle((2, 2, W - 3, H - 3), outline=GOLDT[2] + (255,)); d.rectangle((3, 3, W - 4, H - 4), outline=GOLDT[3] + (255,))
    for (x, y, fx, fy) in ((5, 5, 1, 1), (W - 6, 5, -1, 1), (5, H - 6, 1, -1), (W - 6, H - 6, -1, -1)): leaf_corner(im, x, y, fx, fy)
    for x in range(40, W - 40, 60): rivet(im, x, H - 6, (220, 180, 90)); rivet(im, x, 6, (220, 180, 90))
    # title ribbon
    rb = (W // 2 - 96, 3, W // 2 + 96, 27)
    for (sx, tip) in ((rb[0], -1), (rb[2], 1)):
        d.polygon([(sx, rb[1] + 5), (sx + tip * 18, rb[1] + 5), (sx + tip * 12, rb[1] + 14), (sx + tip * 18, rb[3] + 2), (sx, rb[3] + 2)], fill=(28, 62, 40, 255))
    bevel(im, rb, (40, 92, 58), (96, 156, 104), (20, 46, 28))
    d.line([(rb[0] + 3, rb[1] + 3), (rb[2] - 3, rb[1] + 3)], fill=GOLDT[1] + (255,)); d.line([(rb[0] + 3, rb[3] - 3), (rb[2] - 3, rb[3] - 3)], fill=GOLDT[1] + (255,))
    qtext((W // 2, rb[1] + 3), 'EKWIPUNEK', 'head', (255, 236, 170), 'm', (16, 30, 18))
    bevel(im, (W - 26, 7, W - 9, 24), (130, 40, 30), (196, 90, 66), (60, 18, 12))
    d.line([(W - 21, 11), (W - 14, 19)], fill=(255, 226, 210, 255), width=2); d.line([(W - 14, 11), (W - 21, 19)], fill=(255, 226, 210, 255), width=2)

    # ---------------- left: hero panel
    lb = (12, 36, 262, H - 14)
    gold_frame(im, lb)
    # night-forest backdrop gradient + silhouettes
    for y in range(lb[1], lb[3] + 1):
        k = (y - lb[1]) / (lb[3] - lb[1])
        c = (int(22 + 14 * k), int(40 + 18 * k), int(34 + 8 * k))
        d.line([(lb[0], y), (lb[2], y)], fill=c + (255,))
    rr = random.Random(4)
    for i in range(14):                                     # pine silhouettes
        x = lb[0] + rr.randint(0, lb[2] - lb[0]); hgt = rr.randint(50, 110); base = lb[1] + 220
        d.polygon([(x, base - hgt), (x - hgt // 5, base), (x + hgt // 5, base)], fill=(18 + i % 3 * 3, 34 + i % 3 * 3, 28, 255))
    noise(im, lb, 4, 12)
    for i in range(30):                                     # fireflies / stars
        x, y = rr.randint(lb[0] + 4, lb[2] - 4), rr.randint(lb[1] + 30, lb[1] + 200)
        im.putpixel((x, y), (200, 230, 150, 255) if i % 3 else (255, 250, 200, 255))
    # name, level, xp
    t(im, ((lb[0] + lb[2]) // 2, lb[1] + 3), 'Aldric', fill=(255, 226, 140), anchor='m', font=HFONT, size=16)
    t(im, ((lb[0] + lb[2]) // 2, lb[1] + 20), 'Wojownik · poziom 27', fill=(210, 230, 200), anchor='m')
    bar(im, (lb[0] + 40, lb[1] + 38, lb[2] - 40, lb[1] + 46), .63, (170, 120, 230), 'XP 63%')
    # rune circle + hero
    cx = (lb[0] + lb[2]) // 2; fy = 292
    d.ellipse((cx - 52, fy - 12, cx + 52, fy + 12), fill=(30, 58, 40, 255), outline=(120, 190, 120, 255))
    d.ellipse((cx - 42, fy - 8, cx + 42, fy + 8), outline=(80, 150, 90, 255))
    for k in range(12):
        a = 2 * math.pi * k / 12
        im.putpixel((int(cx + 47 * math.cos(a)), int(fy + 10 * math.sin(a))), (190, 250, 180, 255))
    hero = load_hero(1)
    h2 = hero.resize((hero.width * 2, hero.height * 2), Image.NEAREST)
    im.alpha_composite(h2, (cx - h2.width // 2 + 4, fy + 4 - h2.height))
    # rotation controls under the hero
    rotate_button(im, cx - 34, fy + 24, True); rotate_button(im, cx + 34, fy + 24, False)
    direction_ring(im, cx, fy + 24, active=1)
    t(im, (cx, fy + 34), 'Obróć', fill=(200, 230, 190), anchor='m')
    # equipment slots
    E = I.EQUIP
    left = [('Hełm', E['helm'], (80, 140, 230), False), ('Peleryna', E['peleryna'], None, False), ('Zbroja', E['zbroja'], None, False),
            ('Spodnie', E['spodnie'], None, False), ('Buty', E['buty'], None, False)]
    right = [('Amulet', E['amulet'], (190, 120, 240), False), ('Pierścień', E['pierscien'], None, False), ('Pierścień', lambda: I.ring((40, 170, 110)), None, True),
             ('Akcesorium', E['pas'], None, False), ('Akcesorium', E['talizman'], None, True)]
    for col, items, xs, anc in ((0, left, lb[0] + 8, 'l'), (1, right, lb[2] - 38, 'r')):
        for i, (lab, fn, rar, emp) in enumerate(items):
            y = lb[1] + 56 + i * 44
            slot2(im, xs, y, 30, 30, None if emp else fn(), fn(), rarity=rar)
            t(im, (xs if anc == 'l' else xs + 30, y + 30), lab, fill=(200, 226, 190), anchor=anc, font='tiny5', size=10)
    for (x, lab, fn, rar, hov) in ((cx - 52, 'Broń', E['bron'], (230, 170, 60), True), (cx + 8, 'Tarcza', E['tarcza'], None, False)):
        slot2(im, x, fy + 46, 44, 44, fn(), fn(), 2, rarity=rar, hover=hov)
        t(im, (x + 22, fy + 90), lab, fill=(200, 226, 190), anchor='m', font='tiny5', size=10)
    im.alpha_composite(I.coin(), (lb[0] + 8, lb[3] - 16)); t(im, (lb[0] + 22, lb[3] - 19), '12 847', fill=(255, 222, 120))
    t(im, (lb[2] - 6, lb[3] - 19), 'Udźwig 46/120', anchor='r')

    # ---------------- right top: stats parchment
    sb = (272, 36, W - 14, 222)
    gold_frame(im, sb)
    rect(im, sb, (226, 204, 160)); noise(im, sb, 8, 13); vignette(im, sb, 44)
    cw = (sb[2] - sb[0]) // 3
    for k in (1, 2):
        x = sb[0] + k * cw
        for y in range(sb[1] + 8, sb[3] - 8):
            im.putpixel((x, y), (176, 146, 104, 255) if y % 3 else (226, 204, 160, 255))
    x0, x1, x2 = sb[0] + 6, sb[0] + cw + 6, sb[0] + 2 * cw + 6
    head(im, x0, sb[1] + 3, 'ATRYBUTY')
    y = stat_rows2(im, x0, sb[1] + 20, cw - 12, ATTR, 'attr', plus=True)
    t(im, (x0, y), 'Wolne punkty: 3', fill=(40, 120, 40), dark=True)
    head(im, x0, y + 16, 'WALKA')
    stat_rows2(im, x0, y + 33, cw - 12, [COMBAT[0], COMBAT[1], COMBAT[2], ('Zasięg strz.', '7 pól', I.i_range)], 'c')
    head(im, x1, sb[1] + 3, 'ODPORNOŚCI')
    stat_rows2(im, x1, sb[1] + 20, cw - 12, RES, 'r')
    head(im, x2, sb[1] + 3, 'REGENERACJA')
    y = stat_rows2(im, x2, sb[1] + 20, cw - 12, [('HP', '24/min', I.i_heart), ('SP', '12/min', I.i_star)], 'r')
    bar(im, (x2 + 12, y + 8, sb[2] - 8, y + 18), .79, (196, 44, 54), 'HP 412 / 520', I.i_heart())
    bar(im, (x2 + 12, y + 28, sb[2] - 8, y + 38), .54, (60, 112, 214), 'SP 140 / 260', I.i_star())
    head(im, x2, y + 48, 'POSTAĆ')
    t(im, (x2, y + 64), 'Rasa: człowiek', dark=True)
    t(im, (x2, y + 79), 'Gildia: Strażnicy', dark=True)

    # ---------------- buffs strip
    bfb = (272, 232, W - 14, 266)
    gold_frame(im, bfb)
    rect(im, bfb, (26, 34, 24))
    qtext((bfb[0] + 6, bfb[1] + 3), 'AKTYWNE', 'head', TH['head'], 'l', (12, 16, 10))
    qtext((bfb[0] + 6, bfb[1] + 15), 'EFEKTY', 'head', TH['head'], 'l', (12, 16, 10))
    for i in range(10):
        x = bfb[0] + 120 + i * 27; y = bfb[1] + 3
        if i < len(BUFFS):
            fn, col, timer, st = BUFFS[i]
            rect(im, (x, y, x + 20, y + 20), (14, 12, 10))
            ImageDraw.Draw(im).rectangle((x, y, x + 20, y + 20), outline=col + (255,))
            ic = fn().resize((18, 18), Image.NEAREST); im.alpha_composite(ic, (x + 2, y + 2))
            if st: qtext((x + 20, y + 11), str(st), 'tiny', (255, 255, 255), 'r', (0, 0, 0))
            qtext((x + 10, y + 20), timer, 'small', (255, 120, 100) if col[0] > 200 else (220, 236, 200), 'm', (0, 0, 0))
        else:
            ImageDraw.Draw(im).rectangle((x, y, x + 20, y + 20), outline=(60, 72, 56, 255))

    # ---------------- backpack
    bb = (272, 276, W - 14, H - 14)
    gold_frame(im, bb)
    rect(im, bb, (32, 44, 30)); noise(im, bb, 3, 14)
    tabs = [('Wszystko', None), ('Broń', I.i_sword), ('Zbroje', I.i_armor), ('Mikstury', I.i_heart), ('Inne', I.i_star)]
    tx = bb[0] + 4
    for i, (tname, ic) in enumerate(tabs):
        w = int(qwidth(tname)) + (22 if ic else 12)
        if i == 0: bevel(im, (tx, bb[1] + 2, tx + w, bb[1] + 18), (96, 128, 80), (150, 182, 126), (44, 64, 36))
        else: bevel(im, (tx, bb[1] + 4, tx + w, bb[1] + 18), (52, 70, 46), (84, 104, 72), (24, 32, 20))
        if ic: im.alpha_composite(ic(), (tx + 4, bb[1] + 6))
        t(im, (tx + (16 if ic else 6), bb[1] + 2), tname, fill=(255, 246, 214) if i == 0 else (180, 200, 160))
        tx += w + 3
    t(im, (bb[2] - 6, bb[1] + 2), 'Plecak 13 / 60', fill=TH['head'], anchor='r')
    gx, gy, cs = bb[0] + 6, bb[1] + 22, 27
    cols, rows = 13, 5
    for r in range(rows):
        for c in range(cols):
            slot2(im, gx + c * cs, gy + r * cs, cs - 1, cs - 1)
    hover_item = (11, 0)
    for (c, r, k, cnt, rar) in BAG_ITEMS:
        if c < cols and r < rows:
            slot2(im, gx + c * cs, gy + r * cs, cs - 1, cs - 1, I.BAG[k](), count=cnt, rarity=rar, hover=(c, r) == hover_item)
    scrollbar(im, bb[2] - 13, gy, rows * cs - 1, TH, pos=0, frac=.42)
    # tooltip for the hovered bow
    tb = (gx + 6 * cs - 4, gy + 14, gx + 11 * cs - 6, gy + 14 + 88)
    rect(im, tb, (16, 14, 20)); ImageDraw.Draw(im).rectangle(tb, outline=(190, 120, 240, 255))
    ImageDraw.Draw(im).rectangle((tb[0] + 2, tb[1] + 2, tb[2] - 2, tb[3] - 2), outline=(70, 44, 90, 255))
    lines = [('Łuk Elfiego Zwiadowcy', (206, 150, 255)), ('Epicki · łuk dwuręczny', (150, 140, 160)),
             ('Obrażenia 18–26', (240, 232, 206)), ('Zasięg strzału +2', (130, 220, 130)), ('Zręczność +5', (130, 220, 130)),
             ('Wymaga poziomu 24', (210, 190, 150))]
    for i, (s, c) in enumerate(lines):
        qtext((tb[0] + 6, tb[1] + 3 + i * 14), s, 'body', c, 'l', (8, 6, 10))
    return im

if __name__ == '__main__':
    im = proposal_b2()
    big = im.resize((im.width * 2, im.height * 2), Image.NEAREST)
    im.save('out/inventory_B2_grafika_bez_tekstu.png')
    flush(big); big.save('out/inventory_B2_x2.png')
    print(im.size)
