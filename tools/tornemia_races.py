"""Dystrykty ras Tornemii: godła, barwy i obszary oraz sprite'y do atlasu świata – sztandary (na słupie i na ścianie), herby nad drzwiami,
marmurowe i metalowe posągi (z postaci w skali gry: tools/statues_src.png – 7 ras × 4 strony), stragan minotaura i wyposażenie
siedzib rad: trony, stoły narad, ozdoby. Budynki i wnętrza: tornemia.py (HALLS), tornemia_halls.py; plan: tornemia_districts.py."""
import math
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import pixelkit as K
import props2
import shop2
from props2 import INK, Iso, Px, iso_face
from tornemia_decor import GOLDP, IRON, WOOD, _blob, _tube
from tornemia_sprites import STONE, _lit, _shade, trim

# godła 9×11 ('#' – barwa godła)
ART = {
    'human': ['.#..#..#.', '.##.#.##.', '.#######.', '.#######.', '.........', '..#####..', '.##.#.##.', '.#######.', '..##.##..', '...###...', '.........'],      # korona i lew
    'elf': ['....#....', '...###...', '..##.##..', '..#.#.#..', '.##.#.##.', '.#.###.#.', '.##.#.##.', '..#.#.#..', '...###...', '....#....', '....#....'],          # liść
    'orc': ['##.....##', '##.....##', '.##...##.', '.##...##.', '..##.##..', '...###...', '...###...', '..##.##..', '.##...##.', '##.....##', '#.......#'],          # skrzyżowane topory
    'undead': ['..#####..', '.#######.', '.#..#..#.', '.#..#..#.', '.###.###.', '..#####..', '..#.#.#..', '.........', '##.....##', '..#####..', '##.....##'],       # czaszka
    'halfling': ['...#.#...', '..#####..', '...###...', '.##.#.##.', '####.####', '#########', '.##.#.##.', '....#....', '....#....', '...##....', '..##.....'],     # koniczyna
    'minotaur': ['#.......#', '#.......#', '##.....##', '.#######.', '..#####..', '..#.#.#..', '..#####..', '...###...', '...#.#...', '...###...', '....#....'],     # rogata głowa
    'dwarf': ['.#######.', '.#######.', '.#######.', '....#....', '....#....', '....#....', '....#....', '.#######.', '..#####..', '...###...', '.#######.'],        # młot i kowadło
}
# rasa: nazwa, tło sztandaru, godło, obszar, miejsce napisu, opis
D = [
    ('human', 'Lion Ward', 'Ludzie', (176, 34, 42), (240, 196, 84), [(80, 42), (120, 42), (120, 77.4), (92, 77.4), (92, 68), (80, 68)], (102, 60.5),
     ['Plac handlowy i sklepy, przy bramie wschodniej', 'Sztandar: złoty lew na czerwieni', 'Posąg: złoty wojownik z tarczą', 'NPC: herold, woźnica; siedziba: Lion Hall']),
    ('elf', 'Silverleaf Gardens', 'Elfy', (30, 96, 74), (214, 232, 226), [(35.4, 0), (62, 0), (62, 40), (35.4, 40)], (45.5, 21),
     ['Ogrody królewskie na północy, dużo drzew i lampionów', 'Sztandar: srebrny liść na zieleni', 'Posąg: elfia łuczniczka z brązu', 'NPC: ogrodniczka, strażnik; Hall of Leaves']),
    ('orc', 'Tusk Yard', 'Orkowie', (44, 38, 40), (214, 74, 48), [(62, 0), (120, 0), (120, 42), (80, 42), (62, 36)], (91, 33.6),
     ['Przy koszarach i placu ćwiczeń', 'Sztandar: czerwone topory na czerni', 'Posąg: orkowy wojownik z żelaza', 'NPC: trener, szamanka; Warchief’s Hall']),
    ('undead', 'Pale Quarter', 'Nieumarli', (84, 52, 128), (226, 218, 236), [(83, 68), (92, 68), (92, 77.4), (120, 77.4), (120, 120), (64, 120), (64, 101), (88, 100), (88, 82), (83, 78)], (101, 92),
     ['Za katedrą, przy krypcie i małym cmentarzu', 'Sztandar: blada czaszka na fiolecie', 'Posąg: blady szkielet w kapturze', 'NPC: grabarz, bibliotekarka; Silent Court']),
    ('halfling', 'Barrel Row', 'Niziołki', (38, 116, 52), (188, 236, 132), [(34, 68), (54, 82), (54, 120), (28, 120), (33, 90)], (43, 100.5),
     ['Wokół karczmy: ogródki, piekarnia, okrągłe drzwi', 'Sztandar: jasna koniczyna na zieleni', 'Posąg: mosiężny niziołek', 'NPC: piwowarka, staruszek; Barrel Hall']),
    ('minotaur', "Horn's Wharf", 'Minotaury', (150, 92, 50), (246, 232, 204), [(0, 61.5), (22.6, 61.5), (22, 90), (20.6, 120), (0, 120)], (12, 92.5),
     ['Port, magazyny i warsztat machin', 'Sztandar: biała głowa byka na brązie', 'Posąg: minotaur z toporem', 'NPC: tragarz, szkutnik; Horn Hall']),
    ('dwarf', 'Anvil Bank', 'Krasnoludy', (62, 98, 150), (226, 158, 92), [(0, 0), (22, 0), (24.4, 30), (24.2, 58), (0, 58)], (12, 40.5),
     ['Kuźnia i domy na zachodnim brzegu', 'Sztandar: miedziany młot i kowadło na błękicie', 'Posąg: miedziany krasnolud', 'NPC: kowalka, górnik; Anvil Hall']),
]

KEYS = [d[0] for d in D]
BY = {d[0]: d for d in D}
hx = lambda c: '#%02x%02x%02x' % tuple(int(max(0, min(255, q))) for q in c)
mul = lambda c, k: hx([q * k for q in c])


def inside(key, x, y):
    """czy punkt (kafle) leży w dystrykcie"""
    P, c = BY[key][5], False
    for (x0, y0), (x1, y1) in zip(P, P[1:] + P[:1]):
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            c = not c
    return c


# ------------------------------------------------------------------ sztandary i herby
def _cloth(p, key, x0, y0, w, h, sw=0.0, ph=0):
    """płat w barwach rasy: lamówka, fałdy, godło ×2, wcięty dół"""
    bg, fg = BY[key][3], BY[key][4]
    for y in range(h):
        off = int(round(sw * max(0, (y - h * 0.3) / h) * 1.4))
        for x in range(w):
            if y > h - 9 and abs(x - w / 2 + 0.5) < (y - h + 9) * 1.2:
                continue
            k = 1.0 + 0.13 * math.sin(x * 0.55 + ph * 2.1 + y * 0.05) + (0.12 if x < 3 else -0.14 if x > w - 4 else 0)
            c = mul(fg, 0.95 if x < w / 2 else 0.78) if x in (1, 2, w - 3, w - 2) and y < h - 7 or y in (2, 3) else mul(bg, k)
            p.px(x0 + x + off, y0 + y, c)
    ex, ey = x0 + (w - 18) // 2, y0 + 9
    for j, row in enumerate(ART[key]):
        for i, ch in enumerate(row):
            if ch == '#':
                p.put(ex + i * 2, ey + j * 2, ex + i * 2 + 2, ey + j * 2 + 2, hx(fg)); p.px(ex + i * 2 + 1, ey + j * 2 + 1, mul(fg, 0.78))


def pole_flag(key, f):
    """sztandar dystryktu na kutym słupie, 3 klatki łopotania"""
    W, H = 40, 100
    p = Px(W, H)
    p.put(18, 6, 21, H, IRON[2]); p.put(18, 6, 19, H, IRON[4]); p.put(14, H - 5, 25, H, STONE[2]); p.put(14, H - 5, 25, H - 4, STONE[4])
    p.put(17, 2, 22, 6, GOLDP[3]); p.put(18, 0, 21, 3, GOLDP[4]); p.put(4, 8, 36, 10, WOOD[1]); p.put(4, 8, 36, 9, WOOD[4])
    _cloth(p, key, 6, 10, 28, 50, (0, 1.4, -1.4)[f], f)
    return p.done(), (19, H - 2)


def wall_banner(key):
    """długa chorągiew na ścianę (widok z przodu)"""
    p = Px(36, 74)
    p.put(1, 2, 35, 5, WOOD[1]); p.put(1, 2, 35, 3, WOOD[4]); p.put(0, 1, 3, 6, GOLDP[3]); p.put(33, 1, 36, 6, GOLDP[3])
    _cloth(p, key, 4, 5, 28, 66)
    return p.done(), (18, 73)


def crest(key):
    """herb nad drzwiami siedziby: tarcza w barwach rasy w kamiennej ramie"""
    bg, fg = BY[key][3], BY[key][4]
    p = Px(34, 36)
    for y in range(36):
        w = 17 if y < 22 else 17 - (y - 22) * 1.15
        for x in range(34):
            d = w - abs(x - 16.5)
            if d > 0:
                p.px(x, y, GOLDP[4 if x < 17 else 2] if d < 2.5 or y < 2 else mul(bg, 1.12 if x < 17 else 0.92))
    for j, row in enumerate(ART[key]):
        for i, ch in enumerate(row):
            if ch == '#':
                p.put(8 + i * 2, 6 + j * 2, 10 + i * 2, 8 + j * 2, hx(fg))
    return p.done(), (17, 35)


# ------------------------------------------------------------------ posągi
SRC, CW = Path(__file__).with_name('statues_src.png'), 110
STAT = {  # paleta postaci od najciemniejszej, cokół
    'human': (['#3c2408', '#6e4612', '#a06c1c', '#cc9430', '#ecbe54', '#ffe69a'], STONE),
    'elf': (['#28463e', '#42695c', '#66937e', '#92bba2', '#c0dcc6', '#ecf8ec'], ['#5a6a64', '#7a8c84', '#9caca2', '#bccabe', '#d8e2d8', '#f2f8f0']),
    'orc': (['#141418', '#26262e', '#3e3e4a', '#5c5c6a', '#808090', '#b0b0c0'], ['#2a2220', '#443832', '#5e4e44', '#7a675a', '#968272', '#b6a290']),
    'undead': (['#4a4458', '#6c6680', '#948ea6', '#b8b4c6', '#dad8e2', '#f8f6fc'], ['#241c34', '#382c50', '#4e3e6c', '#66548a', '#8270a6', '#a494c4']),
    'halfling': (['#4a2a0c', '#744616', '#a06824', '#c88e3c', '#e8b868', '#fce4ac'], ['#5a4a38', '#7a664e', '#9c8668', '#bca684', '#d8c6a4', '#f0e4c8']),
    'minotaur': (['#28160c', '#4a2a16', '#724424', '#9a6238', '#c08a58', '#e8bc8c'], ['#4a4238', '#665c4e', '#847866', '#a29682', '#c0b4a0', '#dcd4c2']),
    'dwarf': (['#3a160c', '#6c2c18', '#a04a28', '#cc7040', '#ec9e68', '#ffd0a4'], ['#2c3646', '#42506a', '#5c6e8c', '#7a8eae', '#9cb0cc', '#c6d6ea']),
}


def statue(key, rot):
    """posąg na cokole, w skali postaci gracza; rot 0–3 – strona ekranu, w którą patrzy: SW, SE, NE, NW"""
    pal, st = STAT[key]
    src = np.asarray(Image.open(SRC).convert('RGBA'))[KEYS.index(key) * CW:(KEYS.index(key) + 1) * CW, rot * CW:(rot + 1) * CW]
    a = np.where(src[..., 3:] > 0, src, 0).astype(np.uint8)
    m = a[..., 3] > 0
    L = a[..., :3].astype(np.float32) @ np.array([0.35, 0.5, 0.15], np.float32)
    w_ = ndi.uniform_filter(m.astype(np.float32), 7)                      # wyostrzone rysy (twarz, broda, fałdy) względem otoczenia
    L = L + 1.1 * (L - ndi.uniform_filter(np.where(m, L, 0), 7) / np.maximum(w_, 0.01))
    lo, hi = np.percentile(L[m], (4, 97))
    k = np.clip((L - lo) / max(1, hi - lo), 0, 1) ** 0.8
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    i = np.clip(np.floor(k * 4.6 + 0.5 + (K.BAYER[yy % 4, xx % 4] - 0.5) * 0.5 - (xx - 55) / 45), 0, 5).astype(int)
    fig = np.zeros_like(a)
    fig[..., :3], fig[..., 3] = K.hexs(pal)[i], np.where(m, 255, 0)
    g = Iso(110, 140, 55, 124)
    g.box(-10, 10, -10, 10, 0, 3, st[4], st[3], st[1])
    fg, bg = hx(BY[key][4]), hx(BY[key][3])
    plate = lambda f, x, z: (GOLDP[3] if x < 5 or x > 12 or z < 3 or z > 8 else fg if 7 < x < 10 and 4 < z < 7 else bg) if f != 't' and 4 < x < 13 and 2 < z < 9 else None
    g.box(-8.5, 8.5, -8.5, 8.5, 3, 14, st[4], st[3], st[1], plate)
    g.box(-9.5, 9.5, -9.5, 9.5, 14, 16, st[5], st[4], st[2])
    o = g.p.a
    ox, oy = g.P(0, 0, 16)
    x0, y0 = ox - 55, oy - 98 + 2
    for (y, x) in zip(*np.nonzero(m)):
        if 0 <= y + y0 < o.shape[0] and 0 <= x + x0 < o.shape[1]:
            o[y + y0, x + x0] = fig[y, x]
    return trim((g.p.done(), g.P(0, 0, 0)))


# ------------------------------------------------------------------ stragan minotaura
def stall_tools(rot):
    """stragan 6: siekiery, kilofy i liny (układ jak tornemia_decor.stall_more)"""
    L, DD, CT = 44, 24, 14
    g = Iso(120, 120, 60, 76, rot, L / 2, DD / 2)
    st = ('#e4eaf2', '#a0a8b6', '#5a6272')
    for u in (1, L - 3):
        g.box(u, u + 2, 0, 2, 0, 58, WOOD[3], WOOD[2], WOOD[1]); g.box(u, u + 2, DD + 1, DD + 3, 0, 46, WOOD[3], WOOD[2], WOOD[1])
    g.box(0, L, 0, 5, 24, 26, WOOD[4], WOOD[3], WOOD[1])
    g.box(0, L, 10, DD, 0, CT, WOOD[4], WOOD[3], WOOD[1], lambda f, a, b: (WOOD[5] if b > CT - 1.5 else WOOD[1] if int(a) % 6 == 0 else WOOD[3] if int(a) % 6 < 3 else WOOD[2]) if f == 'v' else None)
    for i, u in enumerate((3, 15, 27)):                                            # siekiery i kilofy na blacie
        g.box(u, u + 9, 15, 16.4, CT, CT + 1.6, WOOD[5], WOOD[4], WOOD[2])
        if i % 2 == 0:
            g.box(u + 6, u + 9.4, 13, 20, CT + 1, CT + 2.4, *st)
        else:
            g.box(u + 7, u + 8.6, 11.6, 21, CT + 1, CT + 2.6, *st)
    for t in np.linspace(0, 6 * math.pi, 220):                                     # zwój liny
        g.dot(39 + 3 * math.cos(t), 17 + 3 * math.sin(t), CT + 1 + t * 0.22, ['#d8bc84', '#a88850'][int(t * 3) % 2], 1)
    for i in range(6):                                                           # narzędzia wiszące z tyłu
        u = 4 + i * 6.6
        g.box(u, u + 1.2, 3, 4, 28, 44, WOOD[5], WOOD[4], WOOD[2]); g.box(u - 2, u + 3, 3, 4.4, 39 if i % 2 else 28, 43 if i % 2 else 32, *st)
    for u in np.arange(-3, L + 3 + 1e-6, 0.5):
        c = '#96562c' if int((u + 3) // 5) % 2 == 0 else '#f6e8cc'
        for t in np.arange(0, 1 + 1e-6, 0.02):
            g.dot(u, -3 + t * (DD + 10), 60 - t * 14, WOOD[2] if t < 0.04 else c)
        drop = 5 if int((u + 3) // 5) % 2 == 0 else 3
        for dz in np.arange(0, drop + 1e-6, 0.5):
            g.dot(u, DD + 7, 46 - dz, c if dz < drop - 0.5 else '#1e1418')
    return g.p.done(), g.P(L / 2, DD / 2, 0)


# ------------------------------------------------------------------ siedziby rad: trony (front ku +v)
BONE = ['#6a6050', '#8a8068', '#b0a688', '#d0c8a8', '#e8e2c8', '#fbf8ea']
LEAF = ['#1e4a34', '#2c6a44', '#429058', '#6ab474', '#9cd498', '#d4f0c0']
OBS = ['#120e1c', '#221a34', '#342a4e', '#4a3e6a', '#6a5a8e', '#9484b8']
SLATE = ['#2c3646', '#42506a', '#5c6e8c', '#7a8eae', '#9cb0cc', '#c6d6ea']
COPPER = ['#4a1c0e', '#7c3820', '#b05c34', '#d8844e', '#f4b078', '#ffdcb0']
HIDE = ['#3a2416', '#5a3a22', '#7e5632', '#a07648', '#c09a66', '#dcc094']


def _seat(g, p, cush, W=11, back=46, arms=True, D0=-8, D1=9):
    """rama tronu: siedzisko z poduszką, oparcie, poręcze"""
    g.box(-W, W, D0, D1, 0, 14, p[4], p[3], p[1], lambda f, a, b: p[5] if f != 't' and b > 12 else p[1] if f != 't' and b < 1.5 else None)
    g.box(-W + 2, W - 2, D0 + 3, D1 - 1, 14, 17, cush[4], cush[3], cush[1])
    g.box(-W, W, D0 - 3, D0 + 1, 0, back, p[4], p[3], p[1], lambda f, a, b: (cush[2 if (int(a / 4) + int(b / 5)) % 2 else 3] if f == 'v' and 3 < a < 2 * W - 3 and 18 < b < back - 5 else None))
    if arms:
        for s in (-W, W - 3):
            g.box(s, s + 3, D0, D1, 14, 24, p[5], p[4], p[2])


VELVET = ['#4a0a14', '#7a1420', '#a42030', '#c83a44', '#e46a68', '#ffa89a']


def throne(key):
    g = Iso(96, 128, 48, 96)
    if key == 'human':
        _seat(g, GOLDP, VELVET, back=54)
        for u in (-11, 11):
            _tube(g, u, -9, 54, 60, 2, 2, GOLDP); _blob(g, (u, -9, 62), (3, 3, 3), GOLDP)
        for u in np.arange(-9, 9.1, 0.5):
            for z in np.arange(54, 54 + 11 * math.sqrt(max(0, 1 - (u / 9.5) ** 2)), 0.5):
                g.dot(u, -7, z, GOLDP[4 if u < 0 else 3], 1)
        for s in (-9.5, 9.5):
            _blob(g, (s, 9, 25), (3, 3.4, 3.4), GOLDP, 1)                          # lwie głowy na poręczach
            _blob(g, (s, 11.4, 24), (1.8, 2, 1.6), GOLDP, 2)
    elif key == 'elf':
        _seat(g, ['#4a3a24', '#6a5636', '#8c744a', '#ae9462', '#ccb482', '#e8d6aa'], LEAF, back=40)
        for s in (-1, 1):                                                       # żywe gałęzie splecione nad oparciem
            for t in np.arange(0, 1, 0.012):
                g_u, z = s * (12 + 4 * math.sin(t * 3)) * (1 - t * 0.9), 4 + t * 70
                _blob(g, (g_u, -10, z), (2.2 - t, 2.2 - t, 2), ['#4a3a24', '#6a5636', '#8c744a', '#ae9462', '#ccb482', '#e8d6aa'])
        r = np.random.default_rng(4)
        for i in range(26):
            a = i / 26 * math.pi
            _blob(g, (math.cos(a) * 15 + r.uniform(-2, 2), -9, 46 + math.sin(a) * 24 + r.uniform(-3, 3)), (3.4, 2, 3), LEAF, 1)
    elif key == 'orc':
        _seat(g, HIDE, ['#2a1c14', '#46301f', '#6a4a30', '#8c6644', '#aa8460', '#c8a684'], W=13, back=38)
        for s in (-1, 1):                                                       # wielkie kły
            for t in np.arange(0, 1, 0.01):
                _blob(g, (s * (14 + 7 * math.sin(t * math.pi)), -8, 10 + t * 58), (3.2 * (1 - t) + 0.5,) * 3, BONE, 1)
        _blob(g, (0, -6, 44), (6, 4, 6), BONE, 1)
        for s in (-2.4, 2.4):
            _blob(g, (s, -2.4, 44), (1.3, 1, 1.6), ['#1a1210'] * 6, 3)
        for s in (-11.5, 11.5):
            _blob(g, (s, 9, 26), (3, 3, 3.4), BONE, 1)
    elif key == 'undead':
        _seat(g, OBS, ['#2e1244', '#4a1e6a', '#6c3292', '#8e50b8', '#b27cd8', '#d8b0f0'], back=66)
        for (u, h) in ((-11, 82), (-6, 74), (0, 90), (6, 74), (11, 82)):
            _tube(g, u, -9.5, 60, h, 2.4, 0.3, OBS, 1)
        _blob(g, (0, -6.4, 58), (4.6, 3, 5), BONE, 2)
        for s in (-1.8, 1.8):
            _blob(g, (s, -3.6, 58), (1.1, 0.8, 1.2), ['#8af0c0'] * 6, 3)
        for s in (-9.5, 9.5):
            _tube(g, s, 7, 24, 31, 1.2, 1.2, BONE, 1); g.dot(s, 7, 32.5, '#8af0c0', 3); g.dot(s, 7, 33.5, '#e0fff0', 3); g.dot(s, 7, 34.5, '#8af0c0', 3)
    elif key == 'halfling':                                                     # pulchny fotel
        P = ['#3a4a1c', '#546a28', '#728c38', '#94ac50', '#b8ca74', '#dce6a4']
        g.box(-13, 13, -8, 10, 3, 12, P[4], P[3], P[1])
        for (u, v) in ((-11, 8), (10, 8), (-11, -8), (10, -8)):
            g.box(u, u + 2, v, v + 2, 0, 3, WOOD[3], WOOD[2], WOOD[1])
        _blob(g, (0, 2, 13), (10, 8, 4), P); _blob(g, (0, -8, 26), (13, 5, 15), P)
        for s in (-12, 12):
            _tube(g, s, -4, 8, 20, 4, 4, P); _blob(g, (s, 5, 17), (4.4, 6, 4.4), P, 0.5)
        for (u, z) in ((-5, 24), (5, 24), (0, 31), (0, 19)):
            _blob(g, (u, -3.4, z), (1, 0.8, 1), GOLDP, 2)
        _blob(g, (-5, 2, 18), (5, 3, 4.4), VELVET, 1)
    elif key == 'minotaur':
        _seat(g, WOOD, ['#1c3050', '#284a78', '#3c68a0', '#5c8cc4', '#8ab2de', '#c0daf4'], W=14, back=48)
        for s in (-1, 1):
            for t in np.arange(0, 1, 0.01):
                _blob(g, (s * (6 + 17 * math.sin(t * 1.9)), -9, 50 + 22 * t * t), (3.4 * (1 - t) + 0.6,) * 3, BONE, 1)
        _blob(g, (0, -8, 50), (7, 4, 5), WOOD, 1)
        for u in range(-12, 13, 4):
            g.dot(u, 10, 11, GOLDP[4], 2); g.dot(u + 0.5, 10, 11, GOLDP[3], 2)
    else:                                                                       # krasnolud: ciosany kamień, miedź i kamienie szlachetne
        _seat(g, SLATE, COPPER, W=13, back=44)
        g.box(-9, 9, -11, -7, 44, 52, SLATE[5], SLATE[4], SLATE[1]); g.box(-5, 5, -11, -7, 52, 58, SLATE[5], SLATE[4], SLATE[1])
        for (u, z, c) in ((-7, 48, '#4ab0ff'), (0, 52, '#ff4a6a'), (7, 48, '#5ae06a')):
            _blob(g, (u, -6, z), (2.4, 1, 2.8), [c] * 4 + ['#ffffff'] * 2, 2)
        for s in (-11.5, 11.5):
            g.box(s - 2.5, s + 2.5, 5, 11, 24, 29, COPPER[4], COPPER[3], COPPER[1])
    return trim(shop2.outline((g.p.done(), g.P(0, 0, 0))))


# ------------------------------------------------------------------ stoły narad
def _top(g, r, z, pal, h=4):
    _tube(g, 0, 0, z - h, z, r, r, pal)
    for a in np.linspace(0, 2 * math.pi, int(r * 14)):
        for q in np.arange(0, r, 0.45):
            u, v = q * math.cos(a), q * math.sin(a)
            g.dot(u, v, z, pal[5] if q > r - 1.6 else pal[3] if int(u + 200) % 7 == 0 else pal[4], 0.5)


def _paper(g, u, v, w, d, z, ink='#8a5a30'):
    g.box(u, u + w, v, v + d, z, z + 0.6, '#f2e4c0', '#c8b488', '#a08c60', lambda f, a, b: ink if f == 't' and (int(a * 1.3 + b * 0.7) % 6 == 0 and 1 < a < w - 1 and 1 < b < d - 1) else None)


def _candle(g, u, v, z, flame=('#ffc040', '#fff0a0')):
    g.box(u, u + 1.6, v, v + 1.6, z, z + 6, '#f4ecd4', '#e4d8b8', '#b8a888')
    for (dz, c) in ((7, flame[0]), (8, flame[1]), (9, flame[0])):
        g.dot(u + 0.8, v + 0.8, z + dz, c, 2)


def table(key):
    g = Iso(150, 120, 75, 72)
    if key == 'human':                                                          # długi dębowy stół z mapą i pieczęciami
        for (u, v) in ((-30, -13), (27, -13), (-30, 10), (27, 10)):
            g.box(u, u + 4, v, v + 4, 0, 16, WOOD[4], WOOD[3], WOOD[1])
        g.box(-34, 34, -16, 16, 16, 20, WOOD[4], WOOD[3], WOOD[1], lambda f, a, b: WOOD[3] if f == 't' and int(b) % 8 == 0 else GOLDP[3] if f != 't' and 1 < b < 2.4 else None)
        _paper(g, -16, -10, 30, 20, 20, '#4a7a9a')
        for (u, v, c) in ((-6, -4, '#c83a3a'), (4, 3, '#3a6ac8'), (9, -6, '#c83a3a')):
            _tube(g, u, v, 20.6, 25, 1.4, 0.6, [c] * 5 + ['#ffffff'], 1)
        _candle(g, -27, -6, 20); _candle(g, 24, 4, 20); _tube(g, 24, -8, 20, 25, 1.6, 2.4, GOLDP); _tube(g, -25, 6, 20, 25, 1.6, 2.4, GOLDP)
    elif key == 'elf':                                                          # krągła sadzawka z księżycową wodą
        P = ['#5a6a64', '#7a8c84', '#9caca2', '#bccabe', '#d8e2d8', '#f2f8f0']
        _tube(g, 0, 0, 0, 5, 14, 11, P); _tube(g, 0, 0, 5, 12, 10, 12, P); _tube(g, 0, 0, 12, 18, 26, 28, P)
        for a in np.linspace(0, 2 * math.pi, 500):
            for q in np.arange(0, 25, 0.45):
                k = math.sin(q * 0.8 + a * 2) * 0.5 + 0.5
                g.dot(q * math.cos(a), q * math.sin(a), 18.4, '#e8fcff' if k > 0.96 else '#8ad8e8' if k > 0.6 else '#4aa8c8' if k > 0.25 else '#2f86ac', 1)
        for (u, v) in ((-10, 8), (9, -9), (12, 7)):
            _blob(g, (u, v, 19), (4, 4, 0.8), LEAF, 1); _blob(g, (u, v, 21), (1.8, 1.8, 1.8), ['#e890c0', '#f0a8d0', '#f8c4e0', '#ffdcee', '#fff0f8', '#ffffff'], 2)
    elif key == 'orc':                                                          # wielkie ognisko w kamiennym kręgu
        for i in range(15):
            a = i / 15 * 2 * math.pi
            _blob(g, (23 * math.cos(a), 23 * math.sin(a), 4), (5, 5, 5.5), ['#2a2220', '#443832', '#5e4e44', '#7a675a', '#968272', '#b6a290'])
        r = np.random.default_rng(8)
        for a in np.linspace(0, 2 * math.pi, 260):
            for q in np.arange(0, 19, 0.6):
                g.dot(q * math.cos(a), q * math.sin(a), 1, ['#2a1410', '#5a1c0c', '#c8481a', '#ff9a30'][min(3, int(r.random() * 2 + (1 - q / 19) * 2.4))])
        for i in range(6):
            a = i * 1.05
            for t in np.arange(0, 1, 0.02):
                _blob(g, (15 * (1 - t) * math.cos(a), 15 * (1 - t) * math.sin(a), 3 + 14 * t), (2, 2, 2), WOOD, 0.5)
    elif key == 'undead':                                                       # sarkofag z księgą i świecami
        g.box(-32, 32, -14, 14, 0, 5, OBS[4], OBS[3], OBS[1])
        g.box(-29, 29, -12, 12, 5, 17, OBS[4], OBS[3], OBS[1], lambda f, a, b: OBS[5] if f == 'v' and int(a) % 12 in (0, 1) or f != 't' and b > 10.5 else '#8af0c0' if f == 'v' and int(a) % 12 == 6 and 3 < b < 8 else None)
        g.box(-32, 32, -14, 14, 17, 21, OBS[5], OBS[4], OBS[2], lambda f, a, b: OBS[3] if f == 't' and (3 < b < 4 or 24 < b < 25 or 3 < a < 4 or 60 < a < 61) else None)
        _paper(g, -8, -6, 7, 11, 21.4, '#5a3a7a'); _paper(g, 0, -6, 7, 11, 21.4, '#5a3a7a')
        gh = ('#8af0c0', '#e0fff0')
        for (u, v) in ((-27, -10), (-23, 6), (24, -9), (20, 7)):
            _candle(g, u, v, 21, gh)
        _blob(g, (14, -2, 25), (3.6, 3.6, 4), BONE, 1)
        for s in (-1.4, 1.4):
            _blob(g, (14 + s, 1.6, 25), (0.9, 0.8, 1), ['#1a1210'] * 6, 3)
    elif key == 'halfling':                                                     # okrągły stół zastawiony na ucztę
        _tube(g, 0, 0, 0, 14, 7, 5, WOOD); _top(g, 30, 17, ['#7a5a48', '#a08a78', '#c8b8a8', '#e4d8ca', '#f6eee4', '#c83a3a'])
        _blob(g, (0, 0, 20), (8, 6, 4.4), ['#6a3410', '#92501c', '#b8702c', '#d89448', '#f0bc74', '#fde0a8'], 1)
        _tube(g, -15, 8, 17, 21, 5, 5, ['#a86a10', '#c88a1c', '#e8b030', '#f4c848', '#ffe07a', '#fff0b0'], 1)
        for i in range(7):
            a = i * 0.9 + 0.3
            u, v = 23 * math.cos(a), 23 * math.sin(a)
            _tube(g, u, v, 17, 18, 3.6, 3.6, STONE, 1); _blob(g, (u, v, 19), (2, 2, 1.6), [['#7ac040'], ['#e03a2a'], ['#e0a050']][i % 3] * 5 + ['#ffffff'], 1)
        for (u, v) in ((13, -10), (8, 14), (-9, -14)):
            _tube(g, u, v, 17, 23, 2.4, 2.4, WOOD, 1); _blob(g, (u, v, 24), (2.4, 2.4, 1.4), ['#f0e4c8'] * 4 + ['#ffffff'] * 2, 1.5)
        _tube(g, 14, 6, 17, 24, 2.6, 3.4, COPPER, 1)
    elif key == 'minotaur':                                                     # stół z mapą rzeki i modelem łodzi
        for (u, v) in ((-30, -14), (26, -14), (-30, 10), (26, 10)):
            _tube(g, u + 2, v + 2, 0, 15, 3, 3, WOOD)
        g.box(-34, 34, -18, 18, 15, 20, WOOD[3], WOOD[2], WOOD[0], lambda f, a, b: IRON[3] if f != 't' and int(a) % 11 < 2 else WOOD[2] if f == 't' and int(a) % 9 == 0 else None)
        _paper(g, -28, -12, 30, 24, 20, '#2f7ab0')
        for u in np.arange(6, 29, 0.5):                                          # model łodzi
            w = 4.4 * math.sqrt(max(0, 1 - ((u - 17.5) / 11.8) ** 2))
            for z in np.arange(0, 6, 0.5):
                for s in (-1, 1):
                    g.dot(u, s * w * (0.6 + z / 15), 21 + z, WOOD[4 if s > 0 else 2], 1)
        g.box(17, 18, -0.5, 0.5, 22, 45, WOOD[4], WOOD[3], WOOD[1])
        for v in np.arange(-7, 7.1, 0.5):
            for z in np.arange(29, 43, 0.5):
                g.dot(18.5 + 2 * math.sin((z - 29) / 14 * math.pi), v, z, '#f0e8d4' if int(v + 20) // 4 % 2 else '#3c68a0', 2)
        _tube(g, -6, 8, 20, 21.4, 3, 3, GOLDP, 1)
    else:                                                                       # kamienny stół krasnoludów: złoto i klejnoty
        g.box(-22, 22, -9, 9, 0, 14, SLATE[3], SLATE[2], SLATE[0], lambda f, a, b: COPPER[3] if f != 't' and (4 < b < 6 or int(a) % 11 < 1) else None)
        g.box(-34, 34, -17, 17, 14, 20, SLATE[5], SLATE[4], SLATE[1], lambda f, a, b: COPPER[4] if f != 't' and 2 < b < 4 else SLATE[4] if f == 't' and (int(a) % 17 == 0 or int(b) % 17 == 0) else None)
        r = np.random.default_rng(3)
        for i in range(90):
            a, q = r.uniform(0, 6.28), 9 * math.sqrt(r.random())
            _blob(g, (-14 + q * math.cos(a), q * math.sin(a), 20 + 6 * (1 - q / 9)), (1.3, 1.3, 0.8), GOLDP, 0.5 + i * 0.002)
        for (u, v, c) in ((8, -8, '#ff4a6a'), (14, -5, '#4ab0ff'), (10, 2, '#5ae06a'), (17, 4, '#ffd84a'), (6, 8, '#c87aff')):
            _blob(g, (u, v, 21.6), (2.4, 2.4, 2.4), [c] * 4 + ['#ffffff'] * 2, 1)
        _tube(g, 27, -8, 20, 26, 2.6, 3, COPPER, 1); _candle(g, 26, 8, 20)
    return trim(shop2.outline((g.p.done(), g.P(0, 0, 0))))


# ------------------------------------------------------------------ ozdoby
def deco(kind):
    g = Iso(110, 160, 55, 124)
    if kind == 'tree':                                                          # srebrzyste drzewko z lampionami
        _tube(g, 0, 0, 0, 10, 11, 12, ['#5a6a64', '#7a8c84', '#9caca2', '#bccabe', '#d8e2d8', '#f2f8f0'])
        _tube(g, 0, 0, 10, 62, 3.4, 2, ['#6a6a62', '#8a8a80', '#aaaaa0', '#c6c6ba', '#dedece', '#f4f4e8'])
        r = np.random.default_rng(12)
        for i in range(70):
            a, b = r.uniform(0, 6.28), r.uniform(-1, 1)
            q = math.sqrt(1 - b * b) * 21
            _blob(g, (q * math.cos(a), q * math.sin(a), 80 + b * 22), (6, 6, 5), LEAF)
        for (u, v, z) in ((18, 6, 66), (4, 20, 60), (12, 16, 80), (20, -6, 84)):
            g.box(u, u + 0.6, v, v + 0.6, z, z + 8, WOOD[3], WOOD[2], WOOD[1]); _blob(g, (u, v, z - 2), (2.8, 2.8, 3.4), ['#e8a83a', '#f4c458', '#ffdc80', '#ffecb0', '#fff8d8', '#ffffff'], 4)
    elif kind == 'crystal':
        _tube(g, 0, 0, 0, 24, 5, 3, ['#5a6a64', '#7a8c84', '#9caca2', '#bccabe', '#d8e2d8', '#f2f8f0']); _tube(g, 0, 0, 24, 27, 7, 8, GOLDP)
        P = ['#2f86ac', '#4aa8c8', '#8ad8e8', '#c0f0f8', '#e8fcff', '#ffffff']
        _tube(g, 0, 0, 27, 34, 3, 5, P); _tube(g, 0, 0, 34, 52, 5, 0.4, P)
        for (u, v, h) in ((-4, 3, 40), (4, 2, 43), (0, 5, 38)):
            _tube(g, u, v, 27, h, 2.4, 0.3, P, 1)
    elif kind == 'drum':
        P = ['#3a0e0c', '#5e1a14', '#8a2a1e', '#b0442e', '#cc6a4a', '#e89a78']
        _tube(g, 0, 0, 0, 22, 11, 13, P)
        for i in range(12):
            a = i / 12 * 2 * math.pi
            for t in np.arange(0, 1, 0.03):
                g.dot((11 + 2.4 * t) * math.cos(a + (0.26 if i % 2 else -0.26) * t), (11 + 2.4 * t) * math.sin(a + (0.26 if i % 2 else -0.26) * t), 22 * t, '#e0cfa4', 1)
        _tube(g, 0, 0, 22, 25, 13.6, 13.6, HIDE)
        for a in np.linspace(0, 2 * math.pi, 220):
            for q in np.arange(0, 12.4, 0.5):
                g.dot(q * math.cos(a), q * math.sin(a), 25.4, '#f0e2c0' if q < 9 else '#d4bf92', 1)
    elif kind == 'skulls':                                                      # słup z czaszkami i rogami
        _tube(g, 0, 0, 0, 78, 3, 2.4, WOOD)
        for (z, s) in ((26, 5), (46, 5.6), (68, 7)):
            _blob(g, (1.4, 2.6, z), (s, s, s), BONE, 1)
            for o in (-0.36, 0.36):
                a = math.pi / 4 + o
                _blob(g, (1.4 + s * math.cos(a), 2.6 + s * math.sin(a), z), (s * 0.22, s * 0.22, s * 0.3), ['#1a1210'] * 6, 3)
        for s in (-1, 1):
            for t in np.arange(0, 1, 0.02):
                _blob(g, (s * (6 + 9 * t), -s * (6 + 9 * t) + 2, 70 + 14 * t * t), (2 * (1 - t) + 0.4,) * 3, BONE, 1)
        _tube(g, 0, 0, 54, 58, 4, 4, VELVET)
    elif kind == 'coffin':                                                      # trumna oparta o ścianę, uchylone wieko
        for z in np.arange(0, 78, 0.5):
            w = 9 + 5 * (z / 54) if z < 54 else 14 - 6 * (z - 54) / 24
            for u in np.arange(-w, w + 0.1, 0.5):
                e = w - abs(u) < 2 or z < 2 or z > 76
                g.dot(u, 5, z, OBS[4] if e else ('#d8b0f0' if (int(u + 40) % 7 == 0) else '#6c3292') if z > 6 else OBS[2])
            for v in np.arange(-5, 5, 0.5):
                g.dot(w, v, z, OBS[1], -0.2)
        _blob(g, (0, 6, 60), (5, 3, 5.6), BONE, 1); g.box(-6, 6, 5, 8, 24, 48, BONE[4], BONE[3], BONE[1], lambda f, a, b: '#3a1c54' if f == 'v' and int(b) % 5 > 2 and abs(a - 6) > 1 else None)
        for s in (-2, 2):
            _blob(g, (s, 9, 60.6), (1.3, 1, 1.5), ['#1a1210'] * 6, 3)
    elif kind == 'ghostfire':
        _tube(g, 0, 0, 0, 4, 8, 6, OBS); _tube(g, 0, 0, 4, 34, 2.4, 2.4, OBS); _tube(g, 0, 0, 34, 42, 4, 10, OBS)
        for t in np.arange(0, 1, 0.02):
            r_ = 8 * math.sin((0.25 + t * 0.75) * math.pi) + 0.4
            for a in np.linspace(0, 2 * math.pi, 30):
                for q in (1, 0.6, 0.25):
                    g.dot(q * r_ * math.cos(a) + 2 * math.sin(t * 7), q * r_ * math.sin(a), 42 + t * 24, ('#3ac890', '#8af0c0', '#e8fff4')[(1, 0.6, 0.25).index(q)], 1 - q)
    elif kind == 'keg':                                                         # wielka beczka na kozłach, z kranem
        for u in (-15, 11):
            g.box(u, u + 4, -14, 14, 0, 8, WOOD[3], WOOD[2], WOOD[0])
        for u in np.arange(-20, 20.1, 0.5):
            R_ = 15 + 3 * (1 - (u / 20) ** 2)
            hoop = int(abs(u)) in (17, 16, 9, 8)
            for a in np.linspace(0, 2 * math.pi, 150):
                nv, nz = math.cos(a), math.sin(a)
                k = _lit(0, nv, nz) - (0.12 if int(a * 9) % 4 == 0 else 0)
                g.dot(u, R_ * nv, 23 + R_ * nz, _shade(IRON if hoop else WOOD, k))
        for a in np.linspace(0, 2 * math.pi, 240):
            for q in np.arange(0, 15, 0.5):
                g.dot(20.5, q * math.cos(a), 23 + q * math.sin(a), WOOD[1] if int(q * math.cos(a) + 40) % 6 == 0 else WOOD[2], 0.4)
        g.box(20, 25, -1, 1, 14, 16, GOLDP[4], GOLDP[3], GOLDP[1]); g.box(23, 24, -1, 1, 16, 20, GOLDP[4], GOLDP[3], GOLDP[1])
    elif kind == 'hearth':                                                      # kominek z ciasta-kamienia, front ku +v
        g.box(-22, 22, -10, 6, 0, 46, STONE[4], STONE[3], STONE[1], lambda f, a, b: ('#1a0e0c' if abs(a - 22) < 13 and b < 24 + 5 * math.sqrt(max(0, 1 - ((a - 22) / 13) ** 2)) else STONE[1] if int(b) % 8 == 0 or (int(a) + (int(b) // 8 % 2) * 6) % 12 == 0 else None) if f != 't' else None)
        g.box(-25, 25, -10, 9, 46, 50, WOOD[5], WOOD[4], WOOD[2]); g.box(-14, 14, -10, 2, 50, 90, STONE[4], STONE[3], STONE[1], lambda f, a, b: STONE[1] if f != 't' and (int(b) % 8 == 0 or (int(a) + (int(b) // 8 % 2) * 5) % 10 == 0) else None)
        r = np.random.default_rng(6)
        for i in range(300):
            u, t = r.uniform(-9, 9), r.random() ** 1.5
            if abs(u) < 9 * (1 - t * 0.8):
                g.dot(u, 7, 3 + t * 18, ['#fff0a0', '#ffc040', '#ff8a24', '#d8481a'][min(3, int(t * 3 + r.random()))], 2)
        g.box(-10, 10, 6.4, 7.4, 1, 4, WOOD[2], WOOD[2], WOOD[0])
        for (u, c) in ((-18, '#e8c040'), (-10, '#c83a3a'), (12, '#4a92d8'), (19, '#e8c040')):
            _tube(g, u, 4, 50, 56, 2, 2.4, [c] * 5 + ['#ffffff'], 1)
    elif kind == 'wheel':                                                       # koło sterowe na stojaku
        g.box(-9, 9, -5, 5, 0, 4, WOOD[4], WOOD[3], WOOD[1]); g.box(-2.4, 2.4, -3, 0, 4, 38, WOOD[4], WOOD[3], WOOD[1])
        for a in np.linspace(0, 2 * math.pi, 420):
            for q in (17, 17.7, 18.4, 19.1, 19.8):
                g.dot(q * math.cos(a), 2, 38 + q * math.sin(a), WOOD[5] if q > 19 else WOOD[4] if q > 17 else WOOD[2], 1); g.dot(q * math.cos(a), 1, 38 + q * math.sin(a), WOOD[1])
        for i in range(8):
            a = i * math.pi / 4
            for q in np.arange(3, 26, 0.4):
                for o in (-0.7, 0, 0.7):
                    g.dot(q * math.cos(a) - o * math.sin(a), 2.6, 38 + q * math.sin(a) + o * math.cos(a), GOLDP[3] if q > 23 else WOOD[4], 1.4)
        _blob(g, (0, 3, 38), (4, 1.6, 4), GOLDP, 2)
    elif kind == 'anchor':
        g.box(-10, 10, -6, 6, 0, 6, WOOD[4], WOOD[3], WOOD[1]); g.box(-1.8, 1.8, -1.5, 1.5, 8, 62, IRON[5], IRON[4], IRON[2]); g.box(-10, 10, -1.5, 1.5, 52, 55.6, IRON[5], IRON[4], IRON[2])
        for a in np.linspace(math.pi * 1.08, math.pi * 1.92, 160):
            for q in np.arange(17, 21, 0.45):
                g.dot(q * math.cos(a), 1.5, 30 + q * math.sin(a), IRON[4 if q < 19 else 2], 1)
        for s in (-1, 1):
            for t in np.arange(0, 1, 0.04):
                for q in np.arange(-5 * (1 - t), 5 * (1 - t) + 0.1, 0.5):
                    g.dot(s * (18 + q * 0.7), 1.8, 24 + t * 10 + abs(q) * 0.2, IRON[4], 1.5)
        for a in np.linspace(0, 2 * math.pi, 80):
            for q in (4, 4.7, 5.4):
                g.dot(q * math.cos(a), 0.6, 67 + q * math.sin(a), IRON[4], 1)
        for t in np.linspace(0, 1, 120):
            g.dot(5 + 8 * math.sin(t * 9), 3, 66 - 54 * t, ['#d8bc84', '#a88850'][int(t * 40) % 2], 2); g.dot(5.6 + 8 * math.sin(t * 9), 3, 66 - 54 * t, '#c0a068', 2)
    elif kind == 'anvil':
        _tube(g, 0, 0, 0, 14, 11, 10, WOOD); _tube(g, 0, 0, 3, 5, 11.4, 11.4, IRON)
        g.box(-6, 6, -4, 4, 14, 18, IRON[4], IRON[3], IRON[1]); g.box(-4, 4, -3, 3, 18, 22, IRON[4], IRON[3], IRON[1]); g.box(-12, 8, -5, 5, 22, 28, IRON[5], IRON[4], IRON[2])
        for t in np.arange(0, 10, 0.4):
            for v in np.arange(-4 * (1 - t / 10), 4 * (1 - t / 10) + 0.1, 0.5):
                for z in np.arange(23 + t * 0.25, 28, 0.5):
                    g.dot(8 + t, v, z, IRON[5] if z > 27 else IRON[3], 0.6)
        g.box(-7, 5, -1, 1, 28, 29.4, '#ffd060', '#ff8a24', '#c8481a'); g.box(-6, -2, -4, 2, 28.6, 33, IRON[5], IRON[4], IRON[2]); g.box(-4.6, -3.4, 2, 13, 30, 31.4, WOOD[5], WOOD[4], WOOD[2])
    elif kind == 'gold':
        r = np.random.default_rng(9)
        for a in np.linspace(0, 2 * math.pi, 260):
            for q in np.arange(0, 19, 0.6):
                z = 17 * (1 - (q / 19) ** 1.4)
                g.dot(q * math.cos(a), q * math.sin(a), z, GOLDP[int(r.integers(1, 6))])
        for i in range(60):
            a, q = r.uniform(0, 6.28), 18 * math.sqrt(r.random())
            _blob(g, (q * math.cos(a), q * math.sin(a), 17 * (1 - (q / 19) ** 1.4) + 1), (1.8, 1.8, 0.9), GOLDP, 1)
        for (u, v, z, c) in ((6, 6, 12, '#ff4a6a'), (-3, 12, 9, '#4ab0ff'), (12, -2, 9, '#5ae06a'), (1, 2, 19, '#c87aff')):
            _blob(g, (u, v, z), (2.6, 2.6, 2.6), [c] * 4 + ['#ffffff'] * 2, 2)
        _tube(g, -7, 7, 11, 19, 2, 4, GOLDP, 1)
    else:                                                                       # 'gem': kolumna z klejnotem
        g.box(-10, 10, -10, 10, 0, 6, SLATE[5], SLATE[4], SLATE[1])
        g.box(-7, 7, -7, 7, 6, 64, SLATE[4], SLATE[3], SLATE[1], lambda f, a, b: COPPER[4] if f != 't' and (int(b) % 26 in (12, 13) or (int(b) % 26 > 13 and abs(a - 7) < 1)) else None)
        g.box(-10, 10, -10, 10, 64, 70, SLATE[5], SLATE[4], SLATE[1], lambda f, a, b: COPPER[4] if f != 't' and 2 < b < 4 else None)
        P = ['#1c4a9a', '#2c6cc8', '#4a98f0', '#86c4ff', '#c4e4ff', '#ffffff']
        _tube(g, 0, 0, 70, 78, 2, 7, P, 1); _tube(g, 0, 0, 78, 88, 7, 0.4, P, 1)
    return trim(shop2.outline((g.p.done(), g.P(0, 0, 0))))


DECO = ('tree', 'crystal', 'drum', 'skulls', 'coffin', 'ghostfire', 'keg', 'hearth', 'wheel', 'anchor', 'anvil', 'gold', 'gem')


def sprites():
    out = {}
    for k in KEYS:
        for f in range(3):
            out[f'dflag_{k}_{f}'] = pole_flag(k, f)
        for ax in 'uv':
            out[f'dban_{k}_{ax}'] = trim(iso_face(*wall_banner(k), along=ax, depth=2)); out[f'dcrest_{k}_{ax}'] = trim(iso_face(*crest(k), along=ax, depth=3))
        for r in range(4):
            out[f'dstat_{k}_{r}'] = statue(k, r)
        out[f'hthrone_{k}'] = throne(k); out[f'htable_{k}'] = table(k)
    for k in DECO:
        out[f'hdeco_{k}'] = deco(k)
    for r in range(4):
        out[f'stall6_g{r}'] = stall_tools(r)
    return out


if __name__ == '__main__':
    im, x, y, rh = Image.new('RGBA', (1700, 1700), (90, 120, 90, 255)), 0, 0, 0
    for nm, (a, _) in sorted(sprites().items(), key=lambda kv: (kv[0][:6], -kv[1][0].shape[0])):
        if x + a.shape[1] > 1700:
            x, y, rh = 0, y + rh + 4, 0
        im.alpha_composite(Image.fromarray(np.ascontiguousarray(a)), (x, y)); x += a.shape[1] + 4; rh = max(rh, a.shape[0])
    im.crop((0, 0, 1700, y + rh)).save('scratch/races.png'); print(y + rh)
