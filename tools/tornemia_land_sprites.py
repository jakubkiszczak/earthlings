"""Sprite'y okolic Tornemii do atlasu świata: kolorowe drzewa, rośliny łąk i brzegów, zboże i dynie, wiatraki, płoty, zwierzęta
na wypasie oraz wioska półolbrzymów Leviathan's Rib (żebra i czaszka lewiatana, kotły, liny, wraki). Układ terenu: tornemia_land.py."""
import math
from multiprocessing import Pool

import numpy as np

import pixelkit as K
import props
import props2
from tornemia_sprites import _lit, _shade, trim

HX = K.hexs
_RGB = {}


class Px(props2.Px):
    """płótno z pamięcią kolorów (szybsze stawianie pojedynczych pikseli)"""
    def px(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            if c not in _RGB:
                _RGB[c] = (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255)
            self.a[y, x] = _RGB[c]


class Iso(props2.Iso):
    def __init__(self, w, h, ox, oy, rot=0):
        super().__init__(w, h, ox, oy, rot)
        self.p = Px(w, h)

    def dots(self, u, v, z, pal, k, bias=0.0):
        """wiele punktów naraz: jasność k (0–1) wybiera kolor z palety; bliższy widza wygrywa"""
        u, v, z, k = [np.asarray(q, np.float64).ravel() for q in np.broadcast_arrays(u, v, z, k)]
        p, q = self.T(u, v)
        x, y = np.round(p - q + self.ox).astype(int), np.round((p + q) / 2 - z + self.oy).astype(int)
        ok = (x >= 0) & (y >= 0) & (x < self.p.w) & (y < self.p.h)
        x, y, d, k = x[ok], y[ok], (p + q + z * 0.02 + bias)[ok], k[ok]
        o = np.argsort(d, kind='stable')
        x, y, d, k = x[o], y[o], d[o], k[o]
        m = d >= self.depth[y, x]
        x, y, d, k = x[m], y[m], d[m], k[m]
        c = HX(pal).astype(np.uint8)[np.clip(np.floor(k * len(pal) + (K.BAYER[y % 4, x % 4] - 0.5) * 0.6), 0, len(pal) - 1).astype(int)]
        self.depth[y, x] = d
        self.p.a[y, x, :3], self.p.a[y, x, 3] = c, 255


def _norm(g, nu, nv, nz):
    tu, tv = nu, nv
    for _ in range(g.rot):
        tu, tv = tv, -tu
    return 0.40 + 0.26 * tv - 0.20 * tu + 0.36 * nz


def _blob(g, c, r, pal, bias=0.0):
    n = int(max(r) * 5) + 8
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, n * 2, endpoint=False), np.linspace(-math.pi / 2, math.pi / 2, n))
    nu, nv, nz = np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)
    g.dots(c[0] + nu * r[0], c[1] + nv * r[1], c[2] + nz * r[2], pal, _norm(g, nu, nv, nz), bias)


def _tube(g, cu, cv, z0, z1, r0, r1, pal, bias=0.0):
    a, z = np.meshgrid(np.linspace(0, 2 * math.pi, int(max(r0, r1) * 9) + 14), np.arange(z0, z1 + 1e-6, 0.5))
    r = r0 + (r1 - r0) * (z - z0) / max(1e-6, z1 - z0)
    g.dots(cu + np.cos(a) * r, cv + np.sin(a) * r, z, pal, _norm(g, np.cos(a), np.sin(a), 0.12), bias)
# ------------------------------------------------------------------ drzewa: palety od cienia do światła
LEAF = {
    'linden': ['#10301c', '#1a4a22', '#28652a', '#3c8432', '#58a23c', '#78bc48', '#9cd45c', '#bee678', '#dcf49a', '#f0fcc0'],
    'maple': ['#3a0f12', '#5e1616', '#86201a', '#ac3220', '#cc4a26', '#e2662e', '#f0863c', '#f8a654', '#fcc478', '#ffe0a4'],
    'gold': ['#3e260c', '#614010', '#875c14', '#ac7c1a', '#cc9c24', '#e4b834', '#f2d04c', '#fae26e', '#fef09a', '#fffac8'],
    'cherry': ['#46162e', '#6c2444', '#94385e', '#b8527a', '#d47096', '#e88eae', '#f4aac2', '#fac4d4', '#fedce6', '#fff0f4'],
    'lilac': ['#26164a', '#3a246a', '#50368a', '#6a4ca6', '#8666c0', '#a084d4', '#b8a0e4', '#ccbaf0', '#e0d4f8', '#f2ecfe'],
    'aspen': ['#1c3420', '#2c5030', '#406e40', '#5a8c50', '#7aa862', '#9ac078', '#b8d490', '#d0e4ac', '#e6f2c8', '#f6fce4'],
    'teal': ['#0a2a2a', '#103e3c', '#185450', '#226c64', '#308678', '#46a08c', '#64b8a0', '#88ceb6', '#aee2cc', '#d2f2e4'],
}
TREES = [('linden', 34, 24, 8), ('maple', 32, 24, 8), ('gold', 30, 26, 7), ('cherry', 30, 20, 7), ('lilac', 26, 20, 6), ('linden', 40, 28, 10), ('maple', 38, 28, 10),
         ('aspen', 26, 34, 6), ('teal', 32, 26, 8), ('gold', 36, 30, 8), ('cherry', 34, 24, 8), ('aspen', 30, 38, 6)]


def trees():
    out, tp = {}, props.TP
    for i, (pal, R, th, tw) in enumerate(TREES):
        props.TP = HX(LEAF[pal])
        col, al, anc = props.tree(R, 900 + 37 * i, th, tw)
        can = props.tree.canopy
        out[f'ctree{i}_t'], out[f'ctree{i}_c'] = [trim((np.dstack([np.clip(col, 0, 255).astype(np.uint8), np.where(m, 255, 0).astype(np.uint8)]), anc)) for m in (al & ~can, can)]
    props.TP = tp
    return out


# ------------------------------------------------------------------ rośliny (bez dotychczasowych krzewów)
G1, G2, G3, G4 = '#24582a', '#3a7c30', '#5aa03c', '#8cc654'


def _stalk(p, x, y0, h, lean, col, rng):
    for k in range(h):
        p.px(int(round(x + lean * (k / h) ** 2)), y0 - k, col)
    return int(round(x + lean)), y0 - h


def flowers(seed, kind):
    """kępa łąkowych kwiatów: mak, chaber, rumianek, lawenda, słonecznik, dzwonki, jaskier"""
    rng, p = np.random.default_rng(seed), Px(40, 48)
    by, tall = 44, dict(sunflower=30, lavender=17).get(kind, 12)
    n = dict(sunflower=4, lavender=13).get(kind, 10)
    for _ in range(26):                                              # źdźbła
        _stalk(p, rng.integers(6, 34), by - rng.integers(0, 6), int(rng.integers(4, 9)), rng.uniform(-3, 3), (G1, G2, G3)[rng.integers(3)], rng)
    for (x, dy) in sorted(((rng.uniform(7, 33), rng.integers(0, 7)) for _ in range(n)), key=lambda q: -q[1]):
        x, y = _stalk(p, x, by - int(dy), int(tall + rng.integers(-3, 5)), rng.uniform(-3, 3), G2, rng)
        if kind == 'poppy':
            for (a, b, c) in ((-1, 0, '#8e1418'), (0, 0, '#2a1012'), (1, 0, '#b8201e'), (-1, -1, '#d83428'), (0, -1, '#f05a3c'), (1, -1, '#d83428'), (0, 1, '#a01a1a')):
                p.px(x + a, y + b, c)
        elif kind == 'cornflower':
            for (a, b, c) in ((-1, -1, '#4a78e8'), (1, -1, '#6a98f8'), (0, 0, '#2a3a9a'), (-1, 1, '#2e54c0'), (1, 1, '#2e54c0'), (0, -2, '#8ab4ff')):
                p.px(x + a, y + b, c)
        elif kind == 'daisy':
            for (a, b, c) in ((-1, 0, '#e4e8f0'), (1, 0, '#c8d0e0'), (0, -1, '#ffffff'), (0, 1, '#c8d0e0'), (0, 0, '#f4b820')):
                p.px(x + a, y + b, c)
        elif kind == 'lavender':
            for k in range(8):
                p.px(x + (k % 2), y + k, ('#c8a8f4', '#9a70dc', '#7448b8')[min(2, k // 3)])
                p.px(x + 1 - (k % 2) * 2, y + k, '#7e54c4')
        elif kind == 'sunflower':
            for a in range(-4, 5):
                for b in range(-4, 5):
                    d = math.hypot(a, b)
                    if d < 4.4:
                        p.px(x + a, y + b, '#4a2410' if d < 1.6 else '#7a4218' if d < 2.4 else '#f8d040' if a + b < 1 else '#dc9a1c')
            p.px(x - 3, y + 11, G3); p.px(x - 4, y + 10, G4); p.px(x + 3, y + 14, G2); p.px(x + 4, y + 13, G3)
        elif kind == 'bell':
            for (a, b, c) in ((0, 0, '#d8c0f8'), (-1, 1, '#b48cec'), (0, 1, '#c8a4f4'), (1, 1, '#8c60cc'), (-1, 2, '#9a70dc'), (1, 2, '#7448b8')):
                p.px(x + a, y + b, c)
        else:
            for (a, b, c) in ((0, 0, '#fce860'), (-1, 0, '#f0c428'), (1, 0, '#d8a41c'), (0, -1, '#fff4a0')):
                p.px(x + a, y + b, c)
    return p.done(), (20, 42)


def fern(seed):
    rng, p = np.random.default_rng(seed), Px(48, 40)
    for a in np.linspace(-1.35, 1.35, 9):
        L = 19 + rng.integers(-2, 4)
        for k in range(L):
            t = k / L
            x, y = 24 + math.sin(a) * k * 1.05, 36 - math.cos(a) * k * 0.95 + 9 * t * t
            c = (G1, G2, G3, G4)[min(3, int(1 + 2.6 * t * (1.2 - abs(a) * 0.4)))]
            p.px(int(x), int(y), c)
            w = int(3.4 * math.sin(math.pi * min(1, t + 0.12)))
            if k % 2 == 0:
                for q in range(1, w + 1):
                    p.px(int(x - q), int(y + q * 0.6), c); p.px(int(x + q), int(y + q * 0.6), G1 if q == w else c)
    return p.done(), (24, 35)


def grass(seed, reed=False):
    rng, p = np.random.default_rng(seed), Px(44, 60)
    for (x, dy) in sorted(((rng.uniform(8, 36), rng.integers(0, 8)) for _ in range(26 if reed else 34)), key=lambda q: -q[1]):
        h = int(rng.integers(24, 40) if reed else rng.integers(9, 18))
        c = ('#3c6a34', '#5c8c3c', '#84a84a')[rng.integers(3)] if reed else (G1, G2, G3, G4)[rng.integers(4)]
        X, Y = _stalk(p, x, 56 - int(dy), h, rng.uniform(-5, 5), c, rng)
        if reed and rng.random() < 0.4:                              # pałka wodna
            for k in range(8):
                p.px(X, Y + k, '#5a3418' if k % 3 else '#7e4e26'); p.px(X + 1, Y + k, '#3c2010')
            p.px(X, Y - 1, '#c8a868')
        elif not reed and rng.random() < 0.35:
            p.px(X, Y, '#d8c878'); p.px(X, Y - 1, '#ece0a0')
    return p.done(), (22, 53)


def mushrooms(seed):
    rng, p = np.random.default_rng(seed), Px(30, 26)
    for (x, y, r) in ((9, 21, 3), (19, 22, 4), (14, 16, 5), (24, 18, 3)):
        for k in range(r + 2):
            p.px(x, y - k, '#f0e4cc'); p.px(x + 1, y - k, '#b8a688')
        for a in range(-r, r + 1):
            for b in range(-r, 1):
                if (a / r) ** 2 + (b / r) ** 2 <= 1.05:
                    p.px(x + a, y - r - 1 + b, '#f6ead0' if rng.random() < 0.14 else '#e08a3c' if a + b < -r * 0.6 else '#b85a24' if a < r * 0.5 else '#7e3616')
    return p.done(), (15, 21)


PLANTS = ['poppy', 'cornflower', 'daisy', 'lavender', 'sunflower', 'bell', 'buttercup']


def wheat(k):
    """pas dojrzałego zboża (szer. 48): kłosy złote, u dołu zielonawe źdźbła"""
    rng, p = np.random.default_rng(60 + k), Px(52, 46)
    for (x, dy) in sorted(((rng.uniform(2, 50), rng.integers(0, 10)) for _ in range(110)), key=lambda q: -q[1]):
        h, lean, y = int(rng.integers(20, 28)), rng.uniform(-3, 4), 43 - int(dy)
        for t in range(h):
            p.px(int(round(x + lean * (t / h) ** 2)), y - t, ('#7a7a30', '#a8903a', '#c8a440', '#dcb84c')[min(3, t * 4 // h)])
        X = int(round(x + lean))
        for t in range(6):
            p.px(X, y - h - t + 2, '#f6da74' if t % 2 else '#e0b040'); p.px(X + 1, y - h - t + 2, '#a87820' if t % 2 else '#c8942c')
        p.px(X, y - h - 5, '#fff0b0')
    return p.done(), (26, 39)


def pumpkin(k):
    """rząd dyni w liściach"""
    rng, p = np.random.default_rng(80 + k), Px(56, 38)

    def leaf(x, y, r):
        for a in range(-r, r + 1):
            for b in range(-r // 2, r // 2 + 1):
                if abs(a) / r + abs(b) / (r / 2 + 0.5) < 1.2 + 0.25 * rng.random():
                    p.px(x + a, y + b, G4 if a + 2 * b < -r * 0.5 else G3 if a + b < r * 0.3 else G2 if a < r * 0.7 else G1)
    for _ in range(9):
        leaf(int(rng.integers(7, 49)), int(rng.integers(20, 32)), int(rng.integers(4, 7)))
    for (x, y, r) in ((15 + k, 25, 7 + k % 3), (35 - k, 27, 8 - k % 2)):
        for a in range(-r - 2, r + 3):
            for b in range(-r, r):
                if (a / (r + 2)) ** 2 + (b / r) ** 2 <= 1:
                    rib = abs(math.sin((a / (r + 2)) * 4.6))
                    v = 2.7 - 1.5 * (a / (r + 2)) - 1.2 * (b / r) + 0.8 * rib
                    p.px(x + a, y + b, ('#6a2408', '#a03e0c', '#cc5c14', '#ec7e20', '#f8a040', '#ffc878')[int(max(0, min(5, v)))])
        for q in range(4):
            p.px(x - q // 2, y - r - q, '#5a7a30'); p.px(x + 1 - q // 2, y - r - q, '#34501c')
        leaf(x + r, y + r - 2, 4)
    return p.done(), (28, 31)


# ------------------------------------------------------------------ płoty, wiatrak, snopy
OAK = ['#3a2414', '#5a3a20', '#7e5630', '#a07444', '#c09660', '#dcb888']


def fence(rot):
    """przęsło płotu długości 32 (oś u, rot 1 – oś v)"""
    g = Iso(48, 60, 24, 38, rot)
    for u in (-15, 0):
        g.box(u - 1.5, u + 1.5, -1.5, 1.5, 0, 20, OAK[4], OAK[3], OAK[1])
    for z in (7, 14):
        g.box(-16, 16, -0.8, 0.8, z, z + 2.6, OAK[5], OAK[4], OAK[2])
    return trim((g.p.done(), g.P(0, 0, 0)))


LIME = ['#6a6258', '#948a7c', '#bcb09c', '#dcd2bc', '#f0e8d6', '#fffaf0']
THATCH = ['#4a2a18', '#6e3c20', '#94502a', '#b46a36', '#d08a4c', '#e8ac6c']
MILL_N = 6


def windmill(rot, k):
    """wiatrak: kamienna podmurówka, bielona wieża, drewniana czapa, cztery śmigi (oś +u, rot – strona, w którą patrzy); k – faza obrotu"""
    g = Iso(230, 260, 115, 220, rot)
    _tube(g, 0, 0, 0, 16, 27, 25.5, ['#4a4650', '#6a6672', '#8e8a92', '#a8a4a4', '#c0bab0', '#d8d2c4'])
    _tube(g, 0, 0, 16, 96, 24, 17, LIME)
    _tube(g, 0, 0, 94, 99, 20, 20, OAK)
    for z in np.arange(99, 126, 0.5):                                 # czapa
        r = 19 * math.sqrt(max(0, 1 - ((z - 99) / 27) ** 2))
        for a in np.linspace(0, 2 * math.pi, int(r * 9) + 12):
            nu, nv = g.Tn(math.cos(a), math.sin(a))
            g.dot(math.cos(a) * r, math.sin(a) * r, z, _shade(THATCH, _lit(nu, nv, 0.5) - 0.12 * (int(z) % 4 == 0)))
    for z in np.arange(0, 32, 0.5):                                   # drzwi i okienka w murze od strony śmigieł
        for v in np.arange(-7, 7.1, 0.5):
            if z < 25 or v * v + (z - 25) ** 2 < 49:
                g.dot(25.8 - z * 0.05 - v * v * 0.02, v, z, OAK[0] if abs(v) > 6 or int(v + 20) % 4 == 0 else OAK[2], 1.2)
    for z in np.arange(56, 70, 0.5):
        for v in np.arange(-4, 4.1, 0.5):
            g.dot(20.6 - (z - 56) * 0.09, v, z, OAK[1] if abs(v) > 3 or z < 57.5 or z > 68 else '#f4c050' if v < 0 else '#c88a2c', 1.4)
    g.box(12, 28, -2.5, 2.5, 107, 112, OAK[3], OAK[2], OAK[1])
    for q in range(4):                                                # śmigi: maszt, listwy i płótno
        a = (q + k / MILL_N) * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        for d in np.arange(3, 76, 0.45):
            for w in np.arange(-1, 13.1, 0.45):
                spar, cloth = abs(w) <= 1, d > 16 and w <= 13
                if not (spar or cloth):
                    continue
                lat = int(d) % 9 == 0 or w > 12
                col = OAK[2] if spar else OAK[3] if lat else ('#f4ead2' if (int(d) // 9 + q) % 2 else '#e2d4b4')
                g.dot(29 + (0.4 if spar else 0), d * c - w * s, 109.5 + d * s + w * c, col, 0.5)
    _blob(g, (30, 0, 109.5), (3.5, 3.5, 3.5), OAK)
    return trim((g.p.done(), g.P(0, 0, 0)))


def sheaf():
    """snop zboża"""
    p = Px(28, 36)
    rng = np.random.default_rng(4)
    for x in range(-9, 10):
        for t in range(26):
            w = 0.55 + 0.75 * abs(t - 11) / 13
            X = int(round(14 + x * w))
            p.px(X, 32 - t, ('#8a6420', '#b88a30', '#d8ac44', '#f0cc68')[int(max(0, min(3, 2.2 - x * 0.14 + rng.uniform(-0.9, 0.9) + (t > 20))))])
    for x in range(-6, 7):
        p.px(14 + x, 21, '#6a3c1c'); p.px(14 + x, 22, '#94602c')
    return p.done(), (14, 31)


# ------------------------------------------------------------------ zwierzęta (4 strony, klatki: stoi, pasie się ×2, krok ×2)
WOOL = ['#7a7468', '#a49c8c', '#c8c0ae', '#e2dccc', '#f4f0e4', '#ffffff']
FACE = ['#181416', '#2a2426', '#3e3638', '#544a4a', '#6a5e5c', '#7e7270']
PIG = ['#8a4a4e', '#b06a6a', '#d08c86', '#e8a8a0', '#f6c2b8', '#ffdcd2']
COWW = ['#8a8078', '#b4aa9e', '#d4ccc0', '#eae4da', '#f8f4ee', '#ffffff']
COWB = ['#1e1412', '#34221c', '#4e3228', '#684434', '#825844', '#9a6e56']


def animal(kind, rot, f):
    """bryły z elipsoid, pyskiem w stronę +u"""
    g = Iso(76, 72, 38, 50, rot)
    eat, step = f in (1, 2), {3: 1, 4: -1}.get(f, 0)
    B = lambda c, r, pal, b=0.0: _blob(g, c, r, pal, b)
    if kind == 'sheep':
        L, W, zb, legs = 9.5, 6.5, 13, FACE
        for u in (-6, 6):
            for v in (-3.4, 3.4):
                _tube(g, u + step * 2.2 * (1 if u * v > 0 else -1), v, 0, 9, 1.4, 1.5, legs)
        for (a, b, c, r) in ((-6, 0, 14, 6), (0, 0, 15, 7), (6, 0, 14, 6), (-3, 3, 13, 5), (3, -3, 13, 5), (3, 3, 13, 5), (-3, -3, 13, 5)):
            B((a, b, c), (r, r * 0.92, r * 0.86), WOOL)
        hz, hu = (6 + f % 2, 14.5) if eat else (18, 13)
        B((hu, 0, hz), (4.4, 3, 3.2), FACE, 1); B((hu - 3, 0, hz + 2.4), (3, 3, 2.6), WOOL, 1.5)
        for v in (-3.4, 3.4):
            B((hu - 2, v, hz + 0.8), (1.2, 1.8, 0.9), FACE, 2)
    elif kind == 'pig':
        for u in (-6, 5.5):
            for v in (-3, 3):
                _tube(g, u + step * 1.8 * (1 if u * v > 0 else -1), v, 0, 6, 1.5, 1.7, PIG)
        B((0, 0, 10), (11, 6.4, 6.2), PIG)
        hz, hu = (4.6 + f % 2, 13) if eat else (11.5, 12)
        B((hu, 0, hz), (4.8, 4.2, 4.2), PIG, 1); B((hu + 4.4, 0, hz - 0.6), (1.6, 2.2, 1.9), ['#8a3e48', '#a8545c', '#c86e72', '#e08c8c', '#f0a4a0', '#ffc0b8'], 2)
        for v in (-3.2, 3.2):
            B((hu - 1.6, v, hz + 4), (1.6, 1.3, 2), PIG[:5], 2)
        for t in range(8):
            g.dot(-11 - t * 0.3, math.sin(t) * 1.4, 12 + t * 0.4, PIG[2], 1)
    else:
        for u in (-9, 9):
            for v in (-4.2, 4.2):
                _tube(g, u + step * 2.6 * (1 if u * v > 0 else -1), v, 0, 13, 1.8, 2.2, COWW)
        n = 90
        for a in np.linspace(0, 2 * math.pi, n * 2, endpoint=False):         # łaciaty tułów
            for b in np.linspace(-math.pi / 2, math.pi / 2, n):
                nu, nv, nz = math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)
                tu, tv = g.Tn(nu, nv)
                if tu + tv + nz * 0.8 < -0.1:
                    continue
                spot = math.sin(nu * 5.2 + 1) + math.sin(nv * 4.4 + nz * 3.1 + 2) > 0.45
                g.dot(nu * 15, nv * 8, 20 + nz * 8, _shade(COWB if spot else COWW, _lit(tu, tv, nz)))
        B((-7, 0, 12), (3, 2.6, 2.2), PIG)
        hz, hu = (7 + f % 2, 20) if eat else (27, 18)
        B(((15 + hu) / 2, 0, (24 + hz) / 2), (5, 3.6, 4.6), COWB, 0.5)
        B((hu, 0, hz), (5, 3.6, 3.8), COWB, 1); B((hu + 4, 0, hz - 1.4), (2.4, 2.8, 2.3), PIG, 2)
        B((hu + 1.6, 0, hz + 2.2), (3, 1.3, 1.6), COWW, 2.4)
        for v in (-1, 1):
            B((hu - 2.4, v * 4.6, hz + 2), (1.3, 2.2, 1), COWB, 2)
            for t in range(6):
                g.dot(hu - 2.4, v * (2.6 + t * 0.55), hz + 3 + t * 0.8, '#f0e4c8', 2.6)
        for t in range(20):
            g.dot(-15.4 - min(2, t * 0.3), 0, 24 - t * 0.75, COWB[2] if t < 16 else COWB[0], 1)
    return trim((g.p.done(), g.P(0, 0, 0)))


# ------------------------------------------------------------------ Leviathan's Rib
BONE = ['#5e5446', '#847862', '#a89a80', '#c8bca0', '#e2d8c0', '#f4eedc']
SALT = ['#38342e', '#565048', '#787064', '#9a9284', '#b8b0a2', '#d4cec2']
COPPER = ['#3a1a10', '#6a3018', '#9a4c24', '#c06c34', '#dc9250', '#f4bc80']
PATINA = ['#123a34', '#1e5a50', '#2e7e6e', '#48a08c', '#72c0aa', '#a4dcc8']
HEMP = ['#6a5432', '#9a8050', '#c8ac74']


def _bone(g, pts, r0, r1, pal=BONE, bias=0.0):
    """kość wzdłuż krzywej (kule o malejącym promieniu)"""
    n = len(pts)
    for i, (u, v, z) in enumerate(pts):
        r = r0 + (r1 - r0) * i / max(1, n - 1)
        m = int(r * 4) + 6
        a, b = np.meshgrid(np.linspace(0, 2 * math.pi, m * 2, endpoint=False), np.linspace(-1.2, 1.4, m))
        nu, nv, nz = np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)
        g.dots(u + nu * r, v + nv * r, z + nz * r, pal, _norm(g, nu, nv, nz) - 0.16 * ((i * 7919) % 23 == 0) - 0.12 * (z < 14), bias)


RIBS = {'a': (96, 172, 7.5), 'b': (120, 214, 9.0)}                      # odległość stopy od osi, wysokość, grubość


def rib(k, rot):
    """żebro: stopa w (0,0), łukiem ku −u (nad kadłubem albo uliczką); rot – strona"""
    w, h, r = RIBS[k]
    g = Iso(int(w * 1.7) + 60, int(h + w + 60), int(w * 0.85) + 30, int(h + w * 0.5 + 30), rot)
    pts = []
    for t in np.linspace(0, 1, 230):
        a = t * 1.62
        pts.append((18 * math.sin(t * math.pi) * (1 - t) - w * 0.92 * (1 - math.cos(a)) / 1.05, 0, h * math.sin(a)))
    _bone(g, pts, r, r * 0.36)
    for z0 in (34, 40, 46):                                            # wiązanie z liny okrętowej
        i = int(np.argmin([abs(p[2] - z0) for p in pts[:110]]))
        _bone(g, [pts[i]], r + 1.6, r + 1.6, HEMP * 2, 0.5)
    return trim((g.p.done(), g.P(0, 0, 0)))


def skull(rot):
    """czaszka lewiatana z rozwartą paszczą (dł. ~150), pyskiem ku +u"""
    g = Iso(330, 270, 165, 190, rot)
    _blob(g, (-30, 0, 48), (46, 40, 40), BONE)
    for u in np.arange(-10, 84, 1.6):                                  # szczęka górna
        t = (u + 10) / 94
        _blob(g, (u, 0, 56 - 16 * t), (7, 31 * (1 - 0.62 * t), 15 * (1 - 0.45 * t)), BONE)
    for s in (-1, 1):
        for u in np.arange(-24, 82, 1.8):                              # żuchwa
            t = (u + 24) / 106
            _blob(g, (u, s * 27 * (1 - 0.6 * t), 9 + 3 * math.sin(t * 3)), (5, 5, 6), BONE)
        for i, u in enumerate(range(0, 80, 9)):                        # zęby
            t = (u + 10) / 94
            for k in range(15 + 4 * (i % 2)):
                r = 2.7 * (1 - k / 19)
                _blob(g, (u, s * 28 * (1 - 0.62 * t), 45 - 15 * t - k), (r, r, 1.4), ['#a89a80', '#c8bca0', '#e2d8c0', '#f4eedc', '#fffaf0', '#ffffff'], 1)
        _blob(g, (4, s * 27, 62), (12, 7, 10), ['#0c0a10', '#14101a', '#1c1622', '#241c2a', '#2c2230', '#34283a'], 3)      # oczodół
        _blob(g, (8, s * 31, 60), (3, 2, 3), ['#1e5a50', '#2e9e8a', '#5ad0b8', '#8cf0d8', '#c4fff0', '#f0fffa'], 5)
        for k in range(26):                                            # rogi
            r = 6 * (1 - k / 28)
            _blob(g, (-46 - k * 1.7, s * (24 + k * 0.9), 76 + 15 * math.sin(k / 26 * 2.2)), (r, r, r), BONE)
    return trim((g.p.done(), g.P(0, 0, 0)))


def vertebra(rot):
    g = Iso(90, 80, 45, 52, rot)
    _blob(g, (0, 0, 11), (10, 13, 11), BONE)
    for s in (-1, 1):
        _bone(g, [(0, s * (10 + k * 0.8), 14 + k * 0.45) for k in range(20)], 4, 1.8)
    _bone(g, [(-k * 0.35, 0, 20 + k) for k in range(18)], 4.5, 2)
    return trim((g.p.done(), g.P(0, 0, 0)))


def cauldron(k):
    """miedziany kocioł z zieloną patyną na trójnogu nad paleniskiem; k – klatka ognia"""
    g = Iso(90, 100, 45, 76)
    rng = np.random.default_rng(5 + k)
    for i in range(14):
        a = i / 14 * 2 * math.pi
        _blob(g, (17 * math.cos(a), 17 * math.sin(a), 2), (4, 4, 3), ['#1c1e26', '#2a2e3a', '#3c424e', '#525a66', '#6a727e', '#848c96'])
    for _ in range(80):
        a, d = rng.uniform(0, 6.28), rng.uniform(0, 12)
        h = rng.uniform(5, 17) * (1 - d / 16)
        for z in np.arange(1, h, 0.7):
            q = z / 17
            g.dot(d * math.cos(a) * (1 - q * 0.5), d * math.sin(a) * (1 - q * 0.5), z, '#fff0a0' if q < 0.22 else '#ffc040' if q < 0.45 else '#f8882a' if q < 0.7 else '#d04a1c', 1)
    for z in np.arange(15, 41, 0.5):                                   # brzusiec z patyną
        t = (z - 15) / 26
        r = 19 * math.sqrt(max(0.05, 1 - (1 - t * 1.25) ** 2)) if t < 0.8 else 18.4 - 6 * (t - 0.8)
        for a in np.linspace(-0.35 * math.pi, 0.85 * math.pi, 190):
            nu, nv = math.cos(a), math.sin(a)
            pat = math.sin(a * 5 + z * 0.33) + math.sin(a * 11 - z * 0.7) + (t - 0.45) * 1.6 > 0.35
            g.dot(nu * r, nv * r, z, _shade(PATINA if pat else COPPER, _lit(nu, nv, 0.5 * (t - 0.4)) + 0.1 * (t < 0.15)), 2)
    for a in np.linspace(0, 2 * math.pi, 150):
        for r in np.arange(0, 19.6, 0.5):
            b = r > 17
            g.dot(math.cos(a) * r, math.sin(a) * r, 41, (PATINA[4] if math.sin(a * 7) > 0 else COPPER[4]) if b else ('#7a8c3c' if math.sin(a * 3 + r * 0.6 + k * 2) > 0.2 else '#566a2c'), 4 if b else 3)
    for i in range(3):                                                 # trójnóg
        a = i * 2.094 + 0.5
        for t in np.linspace(0, 1, 120):
            g.dot(24 * (1 - t) * math.cos(a), 24 * (1 - t) * math.sin(a), 74 * t, '#4a4650' if i else '#26242c', 6)
            g.dot(24 * (1 - t) * math.cos(a) + 1, 24 * (1 - t) * math.sin(a), 74 * t, '#26242c', 6)
    for z in np.arange(42, 72, 1):
        g.dot(0, 0, z, '#8a8890' if int(z) % 3 else '#3a3842', 7)
    return trim((g.p.done(), g.P(0, 0, 0)))


def rope(rot, L=150, sag=26):
    """lina okrętowa z latarenkami między kadłubami (oś u, długość L)"""
    g = Iso(int(L * 1.2) + 20, int(L * 0.6) + 80, int(L * 0.6) + 10, int(L * 0.3) + 20, rot)
    for t in np.linspace(-1, 1, L * 3):
        z = -sag * (1 - t * t)
        g.dot(t * L / 2, 0, z, HEMP[2] if int((t + 1) * L / 4) % 2 else HEMP[1]); g.dot(t * L / 2, 0, z - 1, HEMP[0])
    for t in (-0.5, 0, 0.5):
        z = -sag * (1 - t * t) - 9
        g.box(t * L / 2 - 2, t * L / 2 + 2, -2, 2, z, z + 7, '#3a2e22', '#ffd070', '#f0962c')
    return trim((g.p.done(), g.P(0, 0, 0)))


def hull_door(rot):
    """drzwi w burcie: rama z wręg, deski, latarnia; ściana prostopadła do u, front ku +u"""
    g = Iso(90, 120, 45, 90, rot)
    g.box(-14, 0, -20, 20, 0, 62, SALT[3], SALT[3], SALT[2])
    for z in np.arange(0, 56, 0.5):
        for v in np.arange(-15, 15.1, 0.5):
            if z < 42 or (z - 42) ** 2 * 1.4 + v * v < 225:
                e = abs(v) > 12.5 or (z >= 42 and (z - 42) ** 2 * 1.4 + v * v > 165)
                g.dot(1, v, z, BONE[4] if e else ('#ffb648' if z < 30 and abs(v) < 5 else '#7a3e18') if abs(v) < 6 else SALT[1] if int(v + 30) % 5 == 0 else '#6e5c48', 2)
    g.box(0, 9, -17, 17, 0, 4, SALT[5], SALT[4], SALT[2])
    g.box(1, 6, 19, 24, 38, 47, '#3a2e22', '#ffe08a', '#f0962c')
    g.box(-1, 7, -23, 27, 58, 63, SALT[5], SALT[4], SALT[2])
    return trim((g.p.done(), g.P(0, 0, 0)))


def wreck_mast(k):
    """złamany maszt z resztkami żagla i wantami"""
    g = Iso(150, 190, 75, 168)
    lean = (0.16, -0.12)[k]
    for z in np.arange(-6, 130 - 26 * k, 0.6):
        r = 4.6 - z * 0.017
        for a in np.linspace(-0.35 * math.pi, 0.85 * math.pi, 26):
            g.dot(z * lean + math.cos(a) * r, math.sin(a) * r, z, _shade(SALT, _lit(math.cos(a), math.sin(a), 0.1)))
    zy = 84 - 12 * k
    for v in np.arange(-44, 44, 0.5):
        for a in (-1, 0, 1):
            g.dot(zy * lean + 4, v, zy + a + v * 0.12, SALT[4] if a > 0 else SALT[2], 3)
        for d in np.arange(0, 38 + 12 * math.sin(v * 0.23) + 7 * math.sin(v * 0.9), 0.6):
            if math.sin(v * 0.31 + 2) * math.sin(d * 0.22 + 1) > 0.62:
                continue
            g.dot(zy * lean + 5 + 3 * math.sin(d * 0.07 + v * 0.05), v, zy - 2 - d + v * 0.12, ('#8e8878', '#aea898', '#c8c2b2', '#dad6c8')[int(1.6 + 1.3 * math.sin(v * 0.2 + d * 0.05))], 3)
    return trim((g.p.done(), g.P(0, 0, 0)))


def basalt(seed):
    """grupa sześciokątnych słupów bazaltu"""
    rng = np.random.default_rng(seed)
    g = Iso(150, 170, 75, 130)
    BAS = ['#14161e', '#20242e', '#303642', '#444c5a', '#5c6674', '#7a8492']
    for (u, v) in sorted([(a * 13 + (b % 2) * 6.5, b * 11.5) for a in range(-2, 3) for b in range(-2, 3)], key=sum):
        d = math.hypot(u, v)
        if d > 31 or rng.random() < 0.1:
            continue
        h = max(8, 74 - d * 1.5 + rng.integers(-14, 15))
        for z in np.arange(0, h, 0.7):
            for a in np.linspace(-0.35 * math.pi, 0.85 * math.pi, 46):
                s = round(a / (math.pi / 3)) * math.pi / 3
                r = 7.2 * math.cos(math.pi / 6) / max(0.8, math.cos(a - s))
                g.dot(u + math.cos(a) * r, v + math.sin(a) * r, z, _shade(BAS, _lit(math.cos(s), math.sin(s), 0) - 0.12 * (abs(a - s) > 0.47) + 0.06 * (rng.random() - 0.5)))
        for a in np.linspace(0, 6.283, 60):
            for r in np.arange(0, 6.6, 0.6):
                g.dot(u + math.cos(a) * r, v + math.sin(a) * r, h, BAS[4] if r < 5.4 else BAS[5], 0.5)
    return trim((g.p.done(), g.P(0, 0, 0)))


def anchor():
    g = Iso(80, 90, 40, 74)
    IR = ['#1a1c22', '#2e323a', '#464c56', '#6a5a50', '#8a6a54', '#a88a70']
    _bone(g, [(0, 0, 6 + z) for z in range(52)], 3.2, 2.6, IR)
    _bone(g, [(0, v, 50) for v in range(-15, 16)], 2.4, 2.4, IR)
    _bone(g, [(0, 26 * math.sin(a), 30 - 25 * math.cos(a)) for a in np.linspace(-1.35, 1.35, 60)], 3.2, 3.2, IR)
    return trim((g.p.done(), g.P(0, 0, 0)))


def _build(job):
    fn, a = job
    return globals()[fn](*a)


def _small():
    out = trees()
    for i, k in enumerate(PLANTS):
        for s in range(2):
            out[f'plant_{k}_{s}'] = trim(flowers(200 + i * 10 + s, k))
    for s in range(2):
        out[f'plant_fern_{s}'], out[f'plant_grass_{s}'], out[f'plant_reed_{s}'], out[f'plant_shroom_{s}'] = [trim(q) for q in (fern(s), grass(s), grass(s + 7, True), mushrooms(s))]
    for k in range(4):
        out[f'wheat_{k}'], out[f'pumpkin_{k}'] = trim(wheat(k)), trim(pumpkin(k))
    out['sheaf'] = trim(sheaf())
    for r in range(2):
        out[f'lfence_{r}'] = fence(r)
    out['lanchor'] = anchor()
    return out


def sprites():
    """wszystkie sprite'y; bryły liczone równolegle"""
    jobs = {}
    for r in range(4):
        for k in range(MILL_N):
            jobs[f'mill{r}_{k}'] = ('windmill', (r, k))
        for a in ('sheep', 'pig', 'cow'):
            for f in range(5):
                jobs[f'{a}{r}_{f}'] = ('animal', (a, r, f))
        for k in RIBS:
            jobs[f'lrib_{k}_{r}'] = ('rib', (k, r))
        jobs[f'lskull_{r}'], jobs[f'lvert_{r}'], jobs[f'hulldoor_{r}'] = ('skull', (r,)), ('vertebra', (r,)), ('hull_door', (r,))
    for r in range(2):
        jobs[f'lrope_{r}'], jobs[f'wmast_{r}'] = ('rope', (r,)), ('wreck_mast', (r,))
    for k in range(3):
        jobs[f'ccauldron_{k}'], jobs[f'basalt_{k}'] = ('cauldron', (k,)), ('basalt', (k,))
    with Pool(5) as pool:
        big = pool.map(_build, list(jobs.values()), chunksize=1)
    return {**_small(), **dict(zip(jobs, big))}


if __name__ == '__main__':                                          # arkusz podglądu
    from PIL import Image
    S = sprites()
    x = y = rh = 0
    im = Image.new('RGBA', (1900, 1900), (92, 140, 70, 255))
    for n, (a, _) in sorted(S.items(), key=lambda q: -q[1][0].shape[0]):
        if n.startswith('mill') and not n.endswith('_1'):
            continue
        h, w = a.shape[:2]
        if x + w > 1900:
            x, y, rh = 0, y + rh + 4, 0
        im.alpha_composite(Image.fromarray(a), (x, y))
        x, rh = x + w + 4, max(rh, h)
    im.crop((0, 0, 1900, y + rh)).save('scratch/land.png')
    print(len(S), sum(a.shape[0] * a.shape[1] for a, _ in S.values()))
