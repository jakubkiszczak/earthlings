"""Two pixel-art inventory window proposals for Glastemia (rendered at native resolution, previews scaled)."""
import random, math
from PIL import Image, ImageDraw, ImageFilter
import pxfont as F
import icons as I

R = random.Random(7)
try:                                   # podgląd postaci do makiet (w repo niepotrzebny – tło ekwipunku rysuje inventory_bg.py)
    HERO = Image.open('/home/claude/glastemia_art/docs/preview/compose_check.png').convert('RGBA').crop((0, 0, 82, 93))
    _bg = HERO.getpixel((0, 0))
    HERO.putdata([(0, 0, 0, 0) if p == _bg else p for p in HERO.getdata()])
    HERO = HERO.crop(HERO.getbbox())
except OSError:
    HERO = None

def rect(im, b, c):
    ImageDraw.Draw(im).rectangle(b, fill=tuple(c) + (255,))
def bevel(im, b, base, light, dark, w=1):
    x0, y0, x1, y1 = b; rect(im, b, base); d = ImageDraw.Draw(im)
    for i in range(w):
        d.line([(x0 + i, y1 - i), (x0 + i, y0 + i), (x1 - i, y0 + i)], fill=light + (255,))
        d.line([(x0 + i, y1 - i), (x1 - i, y1 - i), (x1 - i, y0 + i)], fill=dark + (255,))
def noise(im, b, amp=10, seed=1):
    rr = random.Random(seed); px = im.load()
    for y in range(b[1], b[3] + 1):
        for x in range(b[0], b[2] + 1):
            if rr.random() < .35:
                p = px[x, y]; k = rr.randint(-amp, amp); px[x, y] = tuple(max(0, min(255, v + k)) for v in p[:3]) + (255,)
def vignette(im, b, strength=50):
    px = im.load(); cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; rx, ry = (b[2] - b[0]) / 2, (b[3] - b[1]) / 2
    for y in range(b[1], b[3] + 1):
        for x in range(b[0], b[2] + 1):
            q = max(abs(x - cx) / rx, abs(y - cy) / ry) ** 4
            k = int(strength * q / 4) * 4                    # banded -> pixel-art friendly
            p = px[x, y]; px[x, y] = tuple(max(0, v - k) for v in p[:3]) + (255,)
def rivet(im, x, y, c=(150, 130, 110)):
    for (u, v, k) in ((0, 0, c), (1, 0, (90, 76, 66)), (0, 1, (90, 76, 66)), (1, 1, (40, 30, 28)), (-1, 0, (200, 186, 160))):
        im.putpixel((x + u, y + v), k + (255,))
def paste_icon(im, icon, box, scale=1):
    if scale != 1: icon = icon.resize((icon.width * scale, icon.height * scale), Image.NEAREST)
    x0, y0, x1, y1 = box
    im.alpha_composite(icon, (int((x0 + x1 + 1 - icon.width) / 2), int((y0 + y1 + 1 - icon.height) / 2)))
def ghost(icon, col):
    g = Image.new('RGBA', icon.size, (0, 0, 0, 0)); px = icon.load(); gp = g.load()
    for y in range(icon.height):
        for x in range(icon.width):
            if px[x, y][3]: gp[x, y] = col + (255,)
    return g

def slot(im, x, y, w, h, theme, icon=None, empty_icon=None, scale=1, count=None, rarity=None):
    fr, inner, hi, lo = theme['slot']
    rect(im, (x, y, x + w - 1, y + h - 1), fr)
    bevel(im, (x + 1, y + 1, x + w - 2, y + h - 2), inner, lo, hi)
    if rarity:
        ImageDraw.Draw(im).rectangle((x + 1, y + 1, x + w - 2, y + h - 2), outline=rarity + (255,))
    if icon is not None:
        paste_icon(im, icon, (x, y, x + w - 1, y + h - 1), scale)
    elif empty_icon is not None:
        paste_icon(im, ghost(empty_icon, theme['ghost']), (x, y, x + w - 1, y + h - 1), scale)
    if count:
        F.text(im, (x + w - 2, y + h - 10), str(count), 'tiny5', 10, fill=(250, 245, 230), shadow=(0, 0, 0), anchor='r')

def scrollbar(im, x, y, h, theme, pos=.0, frac=.45):
    fr, inner, hi, lo = theme['slot']
    rect(im, (x, y, x + 9, y + h - 1), fr); bevel(im, (x + 1, y + 1, x + 8, y + h - 2), inner, lo, hi)
    for (yy, up) in ((y + 1, True), (y + h - 10, False)):
        bevel(im, (x + 1, yy, x + 8, yy + 8), theme['btn'], theme['btn_hi'], theme['btn_lo'])
        d = ImageDraw.Draw(im)
        if up: d.polygon([(x + 4, yy + 2), (x + 6, yy + 5), (x + 2, yy + 5)], fill=theme['text'] + (255,))
        else: d.polygon([(x + 2, yy + 3), (x + 6, yy + 3), (x + 4, yy + 6)], fill=theme['text'] + (255,))
    track = h - 22; th = max(12, int(track * frac)); ty = y + 11 + int((track - th) * pos)
    bevel(im, (x + 2, ty, x + 7, ty + th - 1), theme['btn'], theme['btn_hi'], theme['btn_lo'])
    for k in (-2, 0, 2): im.putpixel((x + 4, ty + th // 2 + k), theme['btn_lo'] + (255,))

ATTR = [('Siła', '42', (200, 70, 60)), ('Witalność', '35', (200, 60, 110)), ('Zręczność', '28', (90, 180, 90)),
        ('Energia', '20', (90, 130, 220)), ('Szczęście', '12', (220, 190, 70))]
COMBAT = [('Obrażenia', '24–31', I.i_sword), ('Pancerz', '118', I.i_armor), ('Odporność', '8%', I.i_resist), ('Zasięg strzału', '7 pól', I.i_range)]
RES = [('Ogień', '12%', I.i_fire), ('Powietrze', '5%', I.i_air), ('Woda', '9%', I.i_water), ('Ziemia', '15%', I.i_earth),
       ('Magia umysłu', '3%', I.i_mind), ('Czarna magia', '0%', I.i_dark)]
REGEN = [('Regeneracja HP', '24/min', I.i_heart), ('Regeneracja SP', '12/min', I.i_star)]
BAG_ITEMS = [(0, 0, 0, 10, None), (1, 0, 1, 6, None), (2, 0, 2, 3, None), (5, 0, 3, None, (70, 160, 230)), (0, 1, 4, 34, None),
             (11, 0, 5, None, (190, 120, 240)), (3, 1, 6, 8, None), (7, 1, 7, None, None), (4, 2, 8, 5, None), (9, 2, 9, None, (90, 200, 120)),
             (10, 1, 10, None, None), (6, 3, 11, None, (230, 170, 60)), (11, 4, 0, 2, None)]

def stat_rows(im, x, y, w, theme, rows, lh=12, icon_fn=None, attr=False, plus=False):
    for i, row in enumerate(rows):
        yy = y + i * lh
        if attr:
            name, val, col = row
            I_ = I.i_attr(col)()
        else:
            name, val, fn = row; I_ = fn()
        im.alpha_composite(I_, (x, yy + 2))
        F.text(im, (x + 12, yy - 2), name, 'vt323', 16, fill=theme['text'], shadow=theme['shadow'])
        vx = x + w - (12 if plus else 0)
        F.text(im, (vx, yy - 2), val, 'vt323', 16, fill=theme['value'], shadow=theme['shadow'], anchor='r')
        if plus:
            bevel(im, (x + w - 9, yy + 2, x + w - 1, yy + 10), theme['btn'], theme['btn_hi'], theme['btn_lo'])
            ImageDraw.Draw(im).line([(x + w - 7, yy + 6), (x + w - 3, yy + 6)], fill=(120, 230, 120, 255))
            ImageDraw.Draw(im).line([(x + w - 5, yy + 4), (x + w - 5, yy + 8)], fill=(120, 230, 120, 255))
    return y + len(rows) * lh

def header(im, x, y, s, theme, anchor='l'):
    F.text(im, (x, y), s, 'jersey', 15, fill=theme['head'], shadow=theme['shadow'], anchor=anchor)

def hero_ghost(scale=2, tint=(120, 90, 60), alpha=110):
    h = HERO.resize((HERO.width * scale, HERO.height * scale), Image.NEAREST)
    g = Image.new('RGBA', h.size, (0, 0, 0, 0)); px, gp = h.load(), g.load()
    for y in range(h.height):
        for x in range(h.width):
            p = px[x, y]
            if p[3]:
                l = (p[0] * 3 + p[1] * 6 + p[2]) // 10
                gp[x, y] = (tint[0] + l // 4, tint[1] + l // 4, tint[2] + l // 5, alpha)
    return g

# ====================================================================== PROPOSAL A: gothic iron + stained glass (vertical)
def proposal_a():
    W, H = 340, 640
    th = {'slot': ((20, 14, 12), (44, 32, 28), (96, 78, 66), (16, 10, 10)), 'ghost': (78, 62, 52),
          'btn': (92, 70, 56), 'btn_hi': (150, 120, 96), 'btn_lo': (40, 28, 24), 'text': (226, 206, 170),
          'value': (250, 226, 140), 'head': (236, 190, 90), 'shadow': (10, 6, 6)}
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    bevel(im, (0, 0, W - 1, H - 1), (34, 26, 24), (120, 100, 86), (12, 8, 8), 2)
    bevel(im, (3, 3, W - 4, H - 4), (26, 20, 20), (70, 56, 48), (14, 10, 10))
    # stained-glass header
    gb = (6, 6, W - 7, 46)
    rect(im, gb, (96, 14, 18))
    px = im.load()
    for y in range(gb[1], gb[3] + 1):
        for x in range(gb[0], gb[2] + 1):
            u, v = (x + y) % 16, (x - y) % 16
            if u == 0 or v == 0: px[x, y] = (26, 8, 10, 255)
            else:
                cell = ((x + y) // 16, (x - y) // 16)
                r = random.Random(hash(cell)).random()
                c = (150, 24, 30) if r < .3 else (120, 18, 24) if r < .7 else (180, 50, 40)
                if u < 3 and v < 8: c = tuple(min(255, k + 30) for k in c)
                px[x, y] = c + (255,)
    vignette(im, gb, 60)
    for x in (gb[0], gb[2] - 1):
        for y in range(gb[1], gb[3] + 1): px[x, y] = (60, 46, 40, 255)
    # medallion
    cx, cy = W // 2, 26
    d = ImageDraw.Draw(im)
    d.ellipse((cx - 20, cy - 20, cx + 20, cy + 20), fill=(40, 30, 26, 255)); d.ellipse((cx - 18, cy - 18, cx + 18, cy + 18), fill=(176, 134, 52, 255))
    d.ellipse((cx - 16, cy - 16, cx + 16, cy + 16), fill=(120, 84, 34, 255)); d.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill=(30, 50, 110, 255))
    d.ellipse((cx - 13, cy - 13, cx + 5, cy + 5), fill=(44, 70, 150, 255))
    sack = I.gold_pile(); paste_icon(im, sack, (cx - 14, cy - 14, cx + 14, cy + 14), 1)
    for a in range(0, 360, 45): rivet(im, int(cx + 17 * math.cos(math.radians(a))), int(cy + 17 * math.sin(math.radians(a))), (220, 180, 90))
    # title bar
    bevel(im, (6, 48, W - 7, 62), (40, 30, 28), (90, 72, 60), (14, 10, 10))
    header(im, W // 2, 47, 'EKWIPUNEK', th, anchor='m')
    for x in (12, W - 16): rivet(im, x, 54)
    # parchment equipment area
    pb = (10, 66, W - 11, 312)
    bevel(im, (pb[0] - 2, pb[1] - 2, pb[2] + 2, pb[3] + 2), (60, 44, 36), (20, 14, 12), (110, 90, 74))
    rect(im, pb, (206, 178, 132)); noise(im, pb, 12, 3); vignette(im, pb, 90)
    g = hero_ghost(2, (110, 80, 50), 150)
    im.alpha_composite(g, (W // 2 - g.width // 2, 92))
    F.text(im, (16, 70), 'Aldric', 'jersey', 15, fill=(70, 40, 24))
    F.text(im, (16, 84), 'Wojownik · poz. 27', 'vt323', 16, fill=(96, 64, 40))
    E = I.EQUIP
    eq = {}
    def S(name, x, y, w, h, icon, scale=1, rarity=None, empty=False):
        slot(im, x, y, w, h, th, None if empty else icon(), icon(), scale, rarity=rarity); eq[name] = (x, y, w, h)
    S('peleryna', 112, 96, 26, 26, E['peleryna'])
    S('helm', 157, 90, 26, 26, E['helm'], rarity=(80, 140, 230))
    S('amulet', 202, 96, 26, 26, E['amulet'], rarity=(190, 120, 240))
    S('zbroja', 150, 124, 40, 44, E['zbroja'], 2)
    S('bron', 62, 132, 42, 62, E['bron'], 2, rarity=(230, 170, 60))
    S('tarcza', 236, 132, 42, 62, E['tarcza'], 2)
    S('pierscien1', 116, 142, 22, 22, E['pierscien'])
    S('pierscien2', 202, 142, 22, 22, lambda: I.ring((40, 170, 110)), empty=True)
    S('spodnie', 157, 174, 26, 26, E['spodnie'])
    S('akcesorium1', 112, 206, 26, 26, E['pas'])
    S('akcesorium2', 202, 206, 26, 26, E['talizman'], empty=True)
    S('buty', 157, 214, 26, 26, E['buty'])
    # labels under the big slots
    for nm, lab in (('bron', 'Broń'), ('tarcza', 'Tarcza')):
        x, y, w, h = eq[nm]; F.text(im, (x + w / 2, y + h + 1), lab, 'vt323', 16, fill=(90, 60, 40), anchor='m')
    # gold + weight
    im.alpha_composite(I.coin(), (18, 290)); F.text(im, (32, 286), '12 847', 'vt323', 16, fill=(70, 44, 20))
    F.text(im, (W - 18, 286), 'Udźwig 46/120', 'vt323', 16, fill=(90, 60, 40), anchor='r')
    # stats panel
    sb = (10, 318, W - 11, 476)
    bevel(im, (sb[0] - 2, sb[1] - 2, sb[2] + 2, sb[3] + 2), (60, 44, 36), (20, 14, 12), (110, 90, 74))
    rect(im, sb, (38, 28, 26)); noise(im, sb, 6, 4)
    d = ImageDraw.Draw(im); d.line([(W // 2, sb[1] + 6), (W // 2, sb[3] - 6)], fill=(70, 54, 46, 255))
    header(im, 16, 318, 'ATRYBUTY', th)
    F.text(im, (W // 2 - 6, 321), 'wolne: 3', 'vt323', 16, fill=(130, 220, 130), shadow=th['shadow'], anchor='r')
    y = stat_rows(im, 16, 334, W // 2 - 26, th, ATTR, attr=True, plus=True)
    header(im, 16, y + 1, 'WALKA', th)
    stat_rows(im, 16, y + 16, W // 2 - 26, th, COMBAT)
    header(im, W // 2 + 8, 318, 'ODPORNOŚCI', th)
    y = stat_rows(im, W // 2 + 8, 334, W // 2 - 24, th, RES)
    header(im, W // 2 + 8, y + 1, 'REGENERACJA', th)
    stat_rows(im, W // 2 + 8, y + 16, W // 2 - 24, th, [('HP', '24/min', I.i_heart), ('SP', '12/min', I.i_star)])
    # backpack
    bb = (10, 482, W - 11, H - 12)
    bevel(im, (bb[0] - 2, bb[1] - 2, bb[2] + 2, bb[3] + 2), (60, 44, 36), (20, 14, 12), (110, 90, 74))
    rect(im, bb, (30, 22, 20))
    header(im, 16, 482, 'PLECAK', th)
    F.text(im, (W - 30, 485), '13 / 60', 'vt323', 16, fill=th['text'], shadow=th['shadow'], anchor='r')
    gx, gy, cs = 16, 500, 24
    for r in range(5):
        for c in range(12):
            slot(im, gx + c * cs, gy + r * cs, cs - 1, cs - 1, th)
    for (c, r, k, cnt, rar) in BAG_ITEMS:
        slot(im, gx + c * cs, gy + r * cs, cs - 1, cs - 1, th, I.BAG[k](), count=cnt, rarity=rar)
    scrollbar(im, W - 24, gy, 5 * cs - 1, th, pos=0, frac=.4)
    return im

# ====================================================================== PROPOSAL B: elven wood + gold leaf (horizontal)
def wood(im, b, seed=3):
    rr = random.Random(seed); px = im.load()
    base = [(70, 44, 28), (84, 54, 34), (96, 62, 38)]
    for y in range(b[1], b[3] + 1):
        plank = (y - b[1]) // 9
        for x in range(b[0], b[2] + 1):
            c = base[(plank + (x // 60)) % 3]
            if (y - b[1]) % 9 == 0: c = (40, 24, 16)
            elif rr.random() < .06: c = tuple(v - 14 for v in c)
            elif (x * 7 + plank * 13) % 23 == 0: c = tuple(v + 10 for v in c)
            px[x, y] = c + (255,)

def leaf_corner(im, x, y, fx, fy):
    pts = [(0, 0), (1, 0), (2, 0), (0, 1), (0, 2), (1, 1), (3, 1), (1, 3), (2, 2), (4, 1), (1, 4), (3, 3), (5, 2), (2, 5), (4, 4), (6, 3), (3, 6)]
    for (u, v) in pts:
        im.putpixel((x + u * fx, y + v * fy), (232, 186, 70, 255) if (u + v) % 3 else (252, 226, 130, 255))

def proposal_b():
    W, H = 620, 400
    th = {'slot': ((30, 22, 14), (58, 74, 52), (110, 130, 92), (24, 32, 22)), 'ghost': (82, 102, 76),
          'btn': (108, 78, 44), 'btn_hi': (176, 140, 84), 'btn_lo': (50, 32, 18), 'text': (236, 226, 196),
          'value': (252, 220, 120), 'head': (232, 196, 100), 'shadow': (16, 20, 12)}
    thp = dict(th, text=(66, 44, 26), value=(120, 60, 20), head=(110, 70, 20), shadow=None)
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    wood(im, (0, 0, W - 1, H - 1))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W - 1, H - 1), outline=(30, 18, 10, 255)); d.rectangle((2, 2, W - 3, H - 3), outline=(184, 134, 40, 255))
    for (x, y, fx, fy) in ((4, 4, 1, 1), (W - 5, 4, -1, 1), (4, H - 5, 1, -1), (W - 5, H - 5, -1, -1)): leaf_corner(im, x, y, fx, fy)
    # title banner
    bevel(im, (W // 2 - 80, 4, W // 2 + 80, 24), (40, 86, 56), (90, 150, 100), (20, 44, 28))
    d.polygon([(W // 2 - 80, 4), (W // 2 - 92, 14), (W // 2 - 80, 24)], fill=(30, 66, 42, 255))
    d.polygon([(W // 2 + 80, 4), (W // 2 + 92, 14), (W // 2 + 80, 24)], fill=(30, 66, 42, 255))
    header(im, W // 2, 5, 'EKWIPUNEK', dict(th, head=(250, 230, 160)), anchor='m')
    # close button
    bevel(im, (W - 22, 6, W - 8, 20), (120, 40, 30), (180, 80, 60), (60, 20, 14))
    d.line([(W - 18, 10), (W - 12, 16)], fill=(250, 220, 200, 255)); d.line([(W - 12, 10), (W - 18, 16)], fill=(250, 220, 200, 255))
    # left: equipment on green cloth with the hero standing on a rune circle
    lb = (10, 30, 236, H - 11)
    bevel(im, (lb[0] - 2, lb[1] - 2, lb[2] + 2, lb[3] + 2), (184, 134, 40), (232, 186, 70), (120, 84, 26))
    rect(im, lb, (30, 50, 36)); noise(im, lb, 6, 9); vignette(im, lb, 40)
    cx = (lb[0] + lb[2]) // 2
    d.ellipse((cx - 44, 254, cx + 44, 276), outline=(120, 170, 110, 255)); d.ellipse((cx - 36, 258, cx + 36, 272), outline=(80, 130, 80, 255))
    h2 = HERO.resize((HERO.width * 2, HERO.height * 2), Image.NEAREST)
    im.alpha_composite(h2, (cx - h2.width // 2, 266 - h2.height))
    F.text(im, (cx, 32), 'Aldric · Wojownik · poz. 27', 'vt323', 16, fill=th['text'], shadow=th['shadow'], anchor='m')
    E = I.EQUIP
    left = [('helm', E['helm'], (80, 140, 230)), ('peleryna', E['peleryna'], None), ('zbroja', E['zbroja'], None), ('spodnie', E['spodnie'], None), ('buty', E['buty'], None)]
    right = [('amulet', E['amulet'], (190, 120, 240)), ('pierscien1', E['pierscien'], None), ('pierscien2', lambda: I.ring((40, 170, 110)), 'empty'),
             ('akcesorium1', E['pas'], None), ('akcesorium2', E['talizman'], 'empty')]
    labels = {'helm': 'Hełm', 'peleryna': 'Peleryna', 'zbroja': 'Zbroja', 'spodnie': 'Spodnie', 'buty': 'Buty', 'amulet': 'Amulet',
              'pierscien1': 'Pierścień', 'pierscien2': 'Pierścień', 'akcesorium1': 'Akcesorium', 'akcesorium2': 'Akcesorium'}
    for i, (nm, fn, rar) in enumerate(left):
        y = 50 + i * 40
        slot(im, 18, y, 28, 28, th, None if rar == 'empty' else fn(), fn(), rarity=rar if rar not in (None, 'empty') else None)
        F.text(im, (18, y + 27), labels[nm], 'tiny5', 10, fill=(170, 200, 160))
    for i, (nm, fn, rar) in enumerate(right):
        y = 50 + i * 40
        slot(im, lb[2] - 36, y, 28, 28, th, None if rar == 'empty' else fn(), fn(), rarity=rar if rar not in (None, 'empty') else None)
        F.text(im, (lb[2] - 8, y + 27), labels[nm], 'tiny5', 10, fill=(170, 200, 160), anchor='r')
    for (x, nm, fn, rar) in ((cx - 50, 'Broń', E['bron'], (230, 170, 60)), (cx + 8, 'Tarcza', E['tarcza'], None)):
        slot(im, x, 284, 42, 42, th, fn(), fn(), 2, rarity=rar)
        F.text(im, (x + 21, 326), nm, 'tiny5', 10, fill=(170, 200, 160), anchor='m')
    im.alpha_composite(I.coin(), (20, H - 32)); F.text(im, (34, H - 36), '12 847', 'vt323', 16, fill=(252, 220, 120), shadow=th['shadow'])
    F.text(im, (lb[2] - 6, H - 36), 'Udźwig 46/120', 'vt323', 16, fill=th['text'], shadow=th['shadow'], anchor='r')
    # right top: stats on parchment, three columns
    sb = (244, 30, W - 11, 206)
    bevel(im, (sb[0] - 2, sb[1] - 2, sb[2] + 2, sb[3] + 2), (184, 134, 40), (232, 186, 70), (120, 84, 26))
    rect(im, sb, (222, 200, 156)); noise(im, sb, 8, 11); vignette(im, sb, 50)
    cw = (sb[2] - sb[0]) // 3
    for k in (1, 2): d.line([(sb[0] + k * cw, sb[1] + 6), (sb[0] + k * cw, sb[3] - 6)], fill=(170, 140, 100, 255))
    x0 = sb[0] + 6
    header(im, x0, 31, 'ATRYBUTY', thp)
    y = stat_rows(im, x0, 48, cw - 12, thp, ATTR, attr=True, plus=True)
    F.text(im, (x0, y + 2), 'Wolne punkty: 3', 'vt323', 16, fill=(40, 120, 40))
    header(im, x0, y + 18, 'WALKA', thp)
    stat_rows(im, x0, y + 34, cw - 12, thp, [COMBAT[0], COMBAT[1], COMBAT[2], ('Zasięg', '7 pól', I.i_range)])
    x1 = sb[0] + cw + 6
    header(im, x1, 31, 'ODPORNOŚCI', thp)
    stat_rows(im, x1, 48, cw - 12, thp, RES)
    x2 = sb[0] + 2 * cw + 6
    header(im, x2, 31, 'REGENERACJA', thp)
    y = stat_rows(im, x2, 48, cw - 12, thp, [('HP', '24/min', I.i_heart), ('SP', '12/min', I.i_star)])
    y -= 10
    # HP / SP bars
    for i, (lab, col, f) in enumerate((('HP 412/520', (190, 40, 50), .79), ('SP 140/260', (60, 110, 210), .54))):
        yy = y + 14 + i * 18
        bevel(im, (x2, yy, sb[2] - 8, yy + 12), (70, 50, 36), (40, 28, 20), (160, 130, 96))
        rect(im, (x2 + 1, yy + 1, x2 + 1 + int((sb[2] - 10 - x2) * f), yy + 11), col)
        F.text(im, ((x2 + sb[2] - 8) / 2, yy), lab, 'tiny5', 10, fill=(250, 245, 235), shadow=(0, 0, 0), anchor='m')
    # right bottom: backpack with tabs and scrollbar
    bb = (244, 214, W - 11, H - 11)
    bevel(im, (bb[0] - 2, bb[1] - 2, bb[2] + 2, bb[3] + 2), (184, 134, 40), (232, 186, 70), (120, 84, 26))
    rect(im, bb, (34, 44, 32))
    tabs = ['Wszystko', 'Broń', 'Zbroje', 'Mikstury', 'Inne']
    tx = bb[0] + 4
    for i, t in enumerate(tabs):
        w = int(F.width(t, 'vt323', 16)) + 10
        if i == 0: bevel(im, (tx, bb[1] + 2, tx + w, bb[1] + 15), (90, 120, 76), (140, 170, 120), (40, 60, 34))
        else: bevel(im, (tx, bb[1] + 3, tx + w, bb[1] + 15), (50, 66, 44), (80, 100, 70), (24, 32, 20))
        F.text(im, (tx + 5, bb[1] + 1), t, 'vt323', 16, fill=(240, 230, 200) if i == 0 else (170, 190, 150))
        tx += w + 3
    F.text(im, (bb[2] - 6, bb[1] + 1), 'Plecak 13/60', 'vt323', 16, fill=(232, 196, 100), anchor='r')
    gx, gy, cs = bb[0] + 5, bb[1] + 19, 26
    cols = (bb[2] - bb[0] - 20) // cs
    rows = (bb[3] - gy - 3) // cs
    for r in range(rows):
        for c in range(cols):
            slot(im, gx + c * cs, gy + r * cs, cs - 1, cs - 1, th)
    for (c, r, k, cnt, rar) in BAG_ITEMS:
        if c < cols and r < rows:
            slot(im, gx + c * cs, gy + r * cs, cs - 1, cs - 1, th, I.BAG[k](), count=cnt, rarity=rar)
    scrollbar(im, bb[2] - 12, gy, rows * cs - 1, th, pos=.0, frac=.5)
    return im

if __name__ == '__main__':
    import os; os.makedirs('out', exist_ok=True)
    a = proposal_a(); a.save('out/inventory_propozycja_A.png'); a.resize((a.width * 2, a.height * 2), Image.NEAREST).save('out/inventory_propozycja_A_x2.png')
    b = proposal_b(); b.save('out/inventory_propozycja_B.png'); b.resize((b.width * 2, b.height * 2), Image.NEAREST).save('out/inventory_propozycja_B_x2.png')
    print(a.size, b.size)
