"""Procedural pixel-art item / stat icons (no anti-aliasing) with auto outline."""
from PIL import Image, ImageDraw
OUT = (18, 12, 14)

def outline(im, col=OUT):
    px = im.load(); w, h = im.size
    pts = [(x, y) for y in range(h) for x in range(w) if not px[x, y][3] and any(
        0 <= x + u < w and 0 <= y + v < h and px[x + u, y + v][3] and px[x + u, y + v][:3] != col for u, v in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for p in pts: px[p] = col + (255,)
    return im

def canvas(n=18):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)

def P(d, pts, c): d.polygon(pts, fill=c + (255,))
def R(d, b, c): d.rectangle(b, fill=c + (255,))
def E(d, b, c): d.ellipse(b, fill=c + (255,))
def L(d, a, b, c, w=1): d.line([a, b], fill=c + (255,), width=w)
def pt(im, xy, c):
    if 0 <= xy[0] < im.width and 0 <= xy[1] < im.height: im.putpixel(xy, c + (255,))

STEEL = [(232, 236, 242), (186, 192, 204), (138, 144, 160), (96, 100, 116)]
GOLD = [(252, 226, 130), (232, 186, 70), (184, 134, 40), (126, 86, 26)]
LEATH = [(176, 120, 70), (138, 90, 50), (100, 62, 36), (70, 42, 26)]

def helm():
    im, d = canvas()
    E(d, (3, 2, 14, 13), STEEL[2]); R(d, (3, 8, 14, 13), STEEL[2])
    E(d, (4, 3, 10, 9), STEEL[1]); pt(im, (6, 4), STEEL[0]); pt(im, (7, 4), STEEL[0]); pt(im, (5, 5), STEEL[0])
    R(d, (3, 8, 14, 9), GOLD[1]); R(d, (8, 2, 9, 8), GOLD[2])
    R(d, (4, 10, 7, 10), (20, 18, 24)); R(d, (10, 10, 13, 10), (20, 18, 24)); R(d, (8, 9, 9, 14), STEEL[1])
    R(d, (3, 13, 4, 15), STEEL[3]); R(d, (13, 13, 14, 15), STEEL[3])
    return outline(im)

def armor():
    im, d = canvas()
    P(d, [(2, 3), (6, 2), (8, 4), (9, 4), (11, 2), (15, 3), (15, 8), (13, 8), (13, 15), (4, 15), (4, 8), (2, 8)], STEEL[2])
    for y in range(4, 15, 2):
        for x in range(4 + (y // 2) % 2, 14, 2): pt(im, (x, y), STEEL[1])
    R(d, (2, 3, 4, 7), STEEL[1]); R(d, (13, 3, 15, 7), STEEL[3])
    R(d, (4, 11, 13, 12), LEATH[2]); R(d, (8, 11, 9, 12), GOLD[1])
    P(d, [(7, 4), (10, 4), (9, 6), (8, 6)], STEEL[3])
    return outline(im)

def sword():
    im, d = canvas()
    for i in range(10):
        pt(im, (5 + i, 12 - i), STEEL[0]); pt(im, (6 + i, 12 - i), STEEL[1]); pt(im, (6 + i, 13 - i), STEEL[2])
    pt(im, (16, 2), STEEL[0]); pt(im, (16, 3), STEEL[1])
    for i in range(-3, 4): pt(im, (5 + i, 12 + i), GOLD[1]); pt(im, (6 + i, 12 + i), GOLD[2])
    for i in range(3): pt(im, (3 - i, 14 + i), LEATH[1]); pt(im, (4 - i, 14 + i), LEATH[2])
    E(d, (0, 16, 2, 17), GOLD[0])
    return outline(im)

def shield():
    im, d = canvas()
    P(d, [(2, 2), (15, 2), (15, 9), (12, 13), (8, 16), (5, 13), (2, 9)], (46, 72, 156))
    P(d, [(3, 3), (8, 3), (8, 15), (5, 12), (3, 9)], (62, 96, 186))
    R(d, (8, 3, 9, 14), GOLD[1]); R(d, (4, 6, 13, 7), GOLD[1]); pt(im, (8, 6), GOLD[0]); pt(im, (8, 7), GOLD[0])
    L(d, (2, 2), (15, 2), GOLD[2])
    return outline(im)

def boots():
    im, d = canvas()
    for ox, sh in ((1, LEATH[1]), (8, LEATH[0])):
        R(d, (ox + 1, 3, ox + 5, 13), sh); R(d, (ox + 1, 12, ox + 8 if ox == 8 else ox + 7, 15), sh)
        R(d, (ox + 1, 3, ox + 5, 4), LEATH[3]); R(d, (ox + 1, 15, ox + 8 if ox == 8 else ox + 7, 15), LEATH[3])
        pt(im, (ox + 2, 6), LEATH[0] if ox == 1 else (210, 160, 100))
    return outline(im)

def pants():
    im, d = canvas()
    P(d, [(4, 2), (13, 2), (14, 16), (10, 16), (9, 7), (8, 7), (7, 16), (3, 16)], (86, 78, 120))
    P(d, [(4, 2), (8, 2), (8, 7), (7, 16), (3, 16)], (110, 100, 150))
    R(d, (4, 2, 13, 3), LEATH[2]); pt(im, (8, 2), GOLD[1]); pt(im, (9, 2), GOLD[1])
    return outline(im)

def ring(gem=(200, 40, 50)):
    im, d = canvas()
    d.ellipse((4, 6, 13, 15), outline=GOLD[1] + (255,), width=2)
    d.arc((4, 6, 13, 15), 200, 300, fill=GOLD[0] + (255,))
    P(d, [(8, 2), (10, 4), (8, 6), (6, 4)], gem); pt(im, (7, 3), (255, 200, 200))
    return outline(im)

def amulet():
    im, d = canvas()
    for i in range(6): pt(im, (3 + i, 2 + i), GOLD[2] if i % 2 else GOLD[0]); pt(im, (14 - i, 2 + i), GOLD[2] if i % 2 else GOLD[0])
    E(d, (5, 8, 12, 15), GOLD[1]); E(d, (6, 9, 11, 14), (40, 110, 200)); pt(im, (7, 10), (180, 230, 255)); pt(im, (8, 10), (120, 190, 250))
    return outline(im)

def cloak():
    im, d = canvas()
    P(d, [(5, 2), (12, 2), (15, 16), (2, 16)], (140, 30, 40))
    P(d, [(5, 2), (8, 2), (6, 16), (2, 16)], (170, 46, 52))
    for x in (6, 9, 12): L(d, (x, 6), (x + (1 if x > 8 else -1), 15), (100, 20, 30))
    E(d, (7, 2, 10, 5), GOLD[1]); pt(im, (8, 3), GOLD[0])
    return outline(im)

def belt():
    im, d = canvas()
    R(d, (1, 7, 16, 11), LEATH[1]); R(d, (1, 7, 16, 7), LEATH[0]); R(d, (1, 11, 16, 11), LEATH[3])
    d.rectangle((6, 5, 11, 13), outline=GOLD[1] + (255,)); R(d, (8, 6, 9, 12), GOLD[2]); pt(im, (6, 5), GOLD[0])
    for x in (3, 13, 15): pt(im, (x, 9), LEATH[3])
    return outline(im)

def talisman():
    im, d = canvas()
    L(d, (8, 1), (8, 4), (160, 160, 170))
    P(d, [(8, 4), (13, 9), (8, 16), (3, 9)], (150, 150, 162)); P(d, [(8, 6), (11, 9), (8, 13), (5, 9)], (40, 170, 110))
    pt(im, (7, 8), (170, 250, 200)); pt(im, (8, 7), (120, 230, 170))
    return outline(im)

def potion(c=(200, 30, 40), hi=(255, 140, 140)):
    im, d = canvas()
    R(d, (7, 1, 10, 3), LEATH[1]); R(d, (7, 4, 10, 6), (170, 190, 210))
    E(d, (3, 5, 14, 16), (170, 190, 210)); E(d, (4, 8, 13, 16), c); E(d, (5, 9, 7, 11), hi)
    return outline(im)

def scroll():
    im, d = canvas()
    R(d, (3, 4, 14, 13), (222, 200, 150)); R(d, (2, 3, 15, 4), (190, 160, 110)); R(d, (2, 13, 15, 14), (190, 160, 110))
    for y in (6, 8, 10): L(d, (5, y), (12, y), (150, 120, 90))
    E(d, (9, 11, 13, 15), (170, 30, 30))
    return outline(im)

def gem():
    im, d = canvas()
    P(d, [(4, 6), (8, 2), (13, 6), (8, 15)], (40, 180, 220)); P(d, [(4, 6), (8, 2), (8, 15)], (110, 220, 245))
    L(d, (4, 6), (13, 6), (200, 245, 255)); pt(im, (7, 4), (255, 255, 255))
    return outline(im)

def gold_pile():
    im, d = canvas()
    for (x, y) in ((3, 11), (8, 11), (12, 11), (5, 8), (10, 8), (8, 5), (6, 13), (11, 13)):
        E(d, (x - 2, y - 1, x + 2, y + 1), GOLD[2]); E(d, (x - 2, y - 2, x + 2, y), GOLD[1]); pt(im, (x - 1, y - 1), GOLD[0])
    return outline(im)

def coin(n=11):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    E(d, (1, 1, n - 2, n - 2), GOLD[1]); E(d, (2, 2, n - 4, n - 4), GOLD[0]); E(d, (3, 3, n - 3, n - 3), GOLD[1])
    pt(im, (n // 2, n // 2), GOLD[2])
    return outline(im)

def bow():
    im, d = canvas()
    d.arc((-6, 1, 12, 17), 300, 60, fill=LEATH[1] + (255,), width=2)
    L(d, (9, 2), (9, 15), (230, 230, 230))
    L(d, (3, 9), (15, 9), (150, 110, 70)); pt(im, (16, 9), STEEL[0]); pt(im, (15, 8), STEEL[1]); pt(im, (15, 10), STEEL[1])
    return outline(im)

def apple():
    im, d = canvas()
    E(d, (3, 5, 14, 16), (190, 30, 36)); E(d, (5, 7, 8, 10), (240, 110, 100)); L(d, (8, 2), (9, 6), LEATH[2])
    P(d, [(9, 4), (13, 2), (12, 5)], (60, 150, 50))
    return outline(im)

def key():
    im, d = canvas()
    d.ellipse((2, 2, 8, 8), outline=GOLD[1] + (255,), width=2); L(d, (7, 7), (14, 14), GOLD[1], 2)
    R(d, (11, 13, 12, 15), GOLD[2]); R(d, (13, 11, 15, 12), GOLD[2])
    return outline(im)

def mushroom():
    im, d = canvas()
    P(d, [(2, 9), (8, 3), (15, 9)], (170, 40, 40)); E(d, (2, 4, 15, 11), (190, 50, 50)); R(d, (2, 9, 15, 10), (190, 50, 50))
    for p in ((6, 6), (10, 5), (12, 8), (5, 9)): pt(im, p, (250, 240, 230))
    R(d, (7, 11, 10, 16), (232, 220, 196))
    return outline(im)

# ---------- 9x9 stat icons
def small(n=9): return canvas(n)
def i_fire():
    im, d = small(); P(d, [(4, 0), (7, 4), (7, 7), (1, 7), (1, 4)], (240, 110, 30)); P(d, [(4, 3), (6, 6), (2, 6)], (255, 220, 90)); return im
def i_air():
    im, d = small()
    for (a, b, c) in (((1, 2), (6, 2), (200, 236, 250)), ((0, 4), (8, 4), (150, 210, 240)), ((2, 6), (6, 6), (200, 236, 250))): L(d, a, b, c)
    pt(im, (7, 1), (150, 210, 240)); pt(im, (7, 7), (150, 210, 240)); return im
def i_water():
    im, d = small(); P(d, [(4, 0), (7, 5), (4, 8), (1, 5)], (50, 120, 220)); E(d, (1, 3, 7, 8), (50, 120, 220)); pt(im, (3, 4), (180, 220, 255)); return im
def i_earth():
    im, d = small(); P(d, [(1, 7), (3, 2), (6, 1), (8, 5), (7, 8)], (130, 96, 60)); P(d, [(3, 2), (6, 1), (5, 4)], (176, 140, 92)); pt(im, (4, 6), (90, 150, 60)); return im
def i_mind():
    im, d = small(); E(d, (0, 2, 8, 6), (180, 120, 230)); E(d, (3, 2, 5, 6), (90, 40, 140)); pt(im, (4, 3), (240, 220, 255)); return im
def i_dark():
    im, d = small(); E(d, (1, 0, 7, 6), (70, 60, 80)); R(d, (2, 5, 6, 7), (70, 60, 80)); pt(im, (3, 3), (200, 60, 220)); pt(im, (5, 3), (200, 60, 220))
    pt(im, (3, 7), (20, 16, 24)); pt(im, (5, 7), (20, 16, 24)); return im
def i_heart():
    im, d = small(); E(d, (0, 1, 4, 5), (210, 40, 50)); E(d, (4, 1, 8, 5), (210, 40, 50)); P(d, [(0, 3), (8, 3), (4, 8)], (210, 40, 50)); pt(im, (2, 2), (255, 150, 150)); return im
def i_star():
    im, d = small(); P(d, [(4, 0), (5, 3), (8, 3), (6, 5), (7, 8), (4, 6), (1, 8), (2, 5), (0, 3), (3, 3)], (70, 150, 240)); return im
def i_sword():
    im, d = small(); L(d, (1, 7), (7, 1), STEEL[0]); L(d, (1, 5), (3, 7), GOLD[1]); pt(im, (0, 8), LEATH[1]); return im
def i_armor():
    im, d = small(); P(d, [(1, 1), (7, 1), (7, 4), (4, 8), (1, 4)], STEEL[1]); L(d, (4, 1), (4, 7), STEEL[3]); return im
def i_resist():
    im, d = small(); d.ellipse((0, 0, 8, 8), outline=(200, 180, 120, 255)); P(d, [(4, 2), (6, 4), (4, 7), (2, 4)], (200, 180, 120)); return im
def i_range():
    im, d = small(); d.ellipse((0, 0, 8, 8), outline=(220, 60, 50, 255)); d.ellipse((2, 2, 6, 6), outline=(240, 230, 220, 255)); pt(im, (4, 4), (220, 60, 50)); return im
def i_attr(c):
    def f():
        im, d = small(); P(d, [(4, 0), (8, 4), (4, 8), (0, 4)], c); P(d, [(4, 0), (4, 8), (0, 4)], tuple(min(255, v + 50) for v in c)); return im
    return f

EQUIP = {'helm': helm, 'zbroja': armor, 'bron': sword, 'tarcza': shield, 'buty': boots, 'spodnie': pants,
         'pierscien': ring, 'amulet': amulet, 'peleryna': cloak, 'pas': belt, 'talizman': talisman}
BAG = [potion, lambda: potion((40, 90, 210), (150, 190, 255)), scroll, gem, gold_pile, bow, apple, key, mushroom,
       lambda: ring((40, 170, 110)), belt, talisman]
