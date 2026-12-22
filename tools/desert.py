"""Pustynia za Open Sea (komórki 1…2 × 8…9): ukształtowanie terenu i obiekty. Północny brzeg – plaża (dopływa się łodzią),
z trzech pozostałych stron wielkie pionowe ściany piaskowca (część w komórkach, dalej w komórkach-ramach).
W środku: wydmy (łagodny stok od wiatru, stroma zawietrzna), wzgórza, ostańce skalne, oaza i miejsca trzech obozów."""
import numpy as np

import pixelkit as K
from pixelkit import vnoise, fbm, hsh, ramp

C, BASE = 1280, 48
U0, U1, V0, V1 = C, 3 * C, 8 * C, 10 * C
EDGE = 96                                     # szerokość pasa gór wewnątrz komórek
RECT = (U0 + EDGE, V0, U1 - EDGE, V1 - EDGE)  # wnętrze pustyni bez pasa gór
SEA_RECT = (U0, 5 * C, U1, V0 + 190)
CAMPS = [(1700, 11060), (3330, 11000), (2660, 12170)]    # = src/data/structures.ts CAMPS (pustynia)
CAMP_R = 250
OASIS = (2080.0, 11740.0, 120.0)
# ostańce: (u, v, promień, wysokość nad gruntem)
MESAS = [(2280, 10960, 62, 96), (2420, 11010, 34, 60), (2900, 10800, 44, 72), (1560, 11560, 70, 120), (1660, 11660, 36, 72),
         (3020, 11480, 78, 132), (3150, 11560, 40, 84), (2480, 11520, 40, 72), (3520, 11500, 48, 84), (1700, 12240, 56, 96),
         (2160, 12360, 66, 108), (3240, 12300, 60, 120), (3560, 12060, 44, 84), (1980, 10760, 30, 48)]
WALLS = ((0, 9, 12), (84, 5, 7), (190, 4, 7))          # ściany gór: odległość od skraju, wysokość (poziomy 24 px) od–do


def coast(gu):
    return V0 + 190 + 60 * np.sin(np.asarray(gu) / 260 + 0.4) + 24 * np.sin(np.asarray(gu) / 90)


def shore(gu, gv):
    """odległość w głąb lądu od poszarpanej linii brzegu"""
    return gv - coast(np.clip(gu, U0, U1 - 1)) + (vnoise(gu, gv, 48, 361) - 0.5) * 34 + (vnoise(gu, gv, 13, 362) - 0.5) * 10


def in_cells(gu, gv):
    return (gu >= U0) & (gu < U1) & (gv >= V0) & (gv < V1)


def _smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def ground(gu, gv, s):
    """wysokość piasku nad gruntem (teksele): wzgórza i wydmy; płasko przy brzegu, w obozach i oazie"""
    flat = _smooth((s - 60) / 200)
    for (u, v) in CAMPS:
        flat = flat * _smooth((np.hypot(gu - u, gv - v) - CAMP_R) / 130)
    flat = flat * _smooth((np.hypot(gu - OASIS[0], gv - OASIS[1]) - OASIS[2] - 20) / 120)
    hills = _smooth((fbm(gu, gv, 37, (420, 210), (1, .4)) - 0.5) / 0.24) * 84
    # wydmy: grzbiety w poprzek wiatru, wygięte szumem
    ph = (gu * 0.55 + gv * 0.83) / 165 + (vnoise(gu, gv, 230, 371) - 0.5) * 2.6 + (vnoise(gu, gv, 90, 372) - 0.5) * 0.5
    t = ph - np.floor(ph)
    prof = np.where(t < 0.72, _smooth(t / 0.72), 1 - _smooth((t - 0.72) / 0.28))
    amp = 10 + 34 * _smooth((vnoise(gu, gv, 310, 373) - 0.28) / 0.4)
    return flat * (hills + prof * amp)


def apply(gu, gv, H, MAT, TR):
    """piasek, wydmy, ostańce i oaza w komórkach pustyni (morze przy północnym brzegu zostaje)"""
    m = in_cells(gu, gv)
    if not m.any():
        return
    u, v = gu[m].astype(np.float64), gv[m].astype(np.float64)
    s = shore(u, v)
    h = BASE + np.round(ground(u, v, s)).astype(np.int32)
    mat = np.full(u.shape, TR.SAND, np.int8)
    for i, (a, b, R, top) in enumerate(MESAS):
        d = np.hypot(u - a, (v - b) * 1.1) / R - (vnoise(u, v, max(8.0, R * 0.5), 380 + i) - 0.5) * 0.55 - (vnoise(u, v, 7, 400 + i) - 0.5) * 0.2
        k = d < 1
        lev = np.where(d < 0.42, 1.0, np.where(d < 0.74, 0.7, 0.36))
        hh = BASE + np.round(top * lev / 12).astype(np.int32) * 12 + (vnoise(u, v, 9, 420 + i) * 4).astype(np.int32)
        h[k] = np.maximum(h[k], hh[k]); mat[k] = TR.STONE
    d = np.hypot(u - OASIS[0], v - OASIS[1]) + (vnoise(u, v, 40, 440) - 0.5) * 50 + (vnoise(u, v, 11, 441) - 0.5) * 12
    g = (d < OASIS[2]) & (hsh(np.floor(u / 2), np.floor(v / 2), 442) > (d - OASIS[2] + 22) / 24)
    mat[g] = TR.GRASS
    w = d < OASIS[2] * 0.52
    h[w], mat[w] = BASE - 4, TR.WATER
    land = s > 0
    Hs, Ms = H[m], MAT[m]
    Hs[land], Ms[land] = h[land], mat[land]
    H[m], MAT[m] = Hs, Ms


def mountains(gu, gv):
    """maska gór wokół pustyni (pas w komórkach i wszystko dalej na zachód, wschód i południe), bez morza"""
    a, b, c, d = RECT
    out = (gu < a) | (gu >= c) | (gv >= d)
    return out & (gv >= V0) & (shore(gu, gv) > 0) & (gu > U0 - 2 * C) & (gu < U1 + 2 * C)


def rise(gu, gv, TR):
    """góry: podstawa (piasek przy skraju) i pionowe ściany z wąskimi półkami. Zwraca H, MAT, podstawę."""
    a, b, c, d = RECT
    su, sv = np.clip(gu, a, c - 1), np.clip(gv, b, d - 1)
    s = shore(gu, gv)
    B = BASE + np.round(ground(su, sv, s)).astype(np.int32)
    x = np.hypot(gu - su, gv - sv) + (vnoise(gu, gv, 70, 451) - 0.5) * 90 + (vnoise(gu, gv, 22, 452) - 0.5) * 26 - 38
    lev = np.zeros(gu.shape, np.float64)
    for i, (at, lo, hi) in enumerate(WALLS):
        y = x - at - (vnoise(gu, gv, 44, 460 + i) - 0.5) * 34 * (i > 0)
        lev += np.where(y > 0, np.floor(lo + (hi - lo + 1) * vnoise(gu, gv, 120, 470 + i)), 0)
    tap = 0.35 + 0.65 * _smooth(s / 260)                       # przy morzu klify niższe
    H = B + 24 * np.floor(lev * tap).astype(np.int32)
    rock = lev > 0
    H = H + np.where(rock, (vnoise(gu, gv, 8, 480) * 5).astype(np.int32), 0)
    return H, np.where(rock, TR.STONE, TR.SAND).astype(np.int8), B


# ------------------------------------------------------------------ obiekty
STEP = 54
KINDS = (('cactus', 4, 0.055), ('deadtree', 4, 0.05), ('drock', 4, 0.07), ('drybush', 3, 0.12), ('skull', 3, 0.025), ('ribs', 2, 0.014))


def props_in(gu0, gv0, gu1, gv1):
    """kandydaci obiektów (deterministycznie w układzie globalnym)"""
    out = []
    for gj in range(int(gv0 // STEP) - 1, int(gv1 // STEP) + 2):
        for gi in range(int(gu0 // STEP) - 1, int(gu1 // STEP) + 2):
            u, v = gi * STEP + float(hsh(gi, gj, 501)) * STEP, gj * STEP + float(hsh(gi, gj, 502)) * STEP
            if not (gu0 <= u < gu1 and gv0 <= v < gv1) or not in_cells(u, v):
                continue
            if float(shore(np.array([u]), np.array([v]))[0]) < 70 or any(np.hypot(u - a, v - b) < 215 for (a, b) in CAMPS):
                continue
            r, pick, od = float(hsh(gi, gj, 503)), float(hsh(gi, gj, 504)), np.hypot(u - OASIS[0], v - OASIS[1])
            if od < OASIS[2] + 60:
                continue
            for (k, n, p) in KINDS:
                if r < p:
                    out.append((k, int(pick * n) % n, u, v))
                    break
                r -= p
    # palmy i krzewy wokół oazy
    for i in range(11):
        a, r = i * 2 * np.pi / 11 + float(hsh(i, 1, 511)) * 0.4, OASIS[2] * (0.78 + 0.2 * float(hsh(i, 2, 511)))
        u, v = OASIS[0] + np.cos(a) * r, OASIS[1] + np.sin(a) * r
        if gu0 <= u < gu1 and gv0 <= v < gv1:
            out.append(('palm', i % 3, u, v) if i % 3 != 2 else ('bush', i % 8, u, v))
    return out


CA = K.hexs(['#0f2a1c', '#1a4228', '#2a5e34', '#3f7c40', '#5c9a4c', '#82b85e', '#aed27a'])
BN = K.hexs(['#3a3026', '#6a5a46', '#978468', '#c2b08e', '#e0d2b2', '#f4ead2'])
TK = K.hexs(['#2a180e', '#4a2e1a', '#6c4626', '#8c6034', '#ac7c46', '#c89a5e'])
FR = K.hexs(['#12301a', '#1e4a22', '#30682a', '#4a8832', '#6ca83e', '#94c452'])
DB = K.hexs(['#3a2616', '#5e4024', '#846034', '#a8804a', '#c8a468'])


class Pen:
    """rysik kapsuł: odcinki o promieniu, cieniowane z lewej-góry, ciemny kontur"""
    def __init__(self, w, h):
        self.f = np.full((h, w), -9.0, np.float32); self.col = np.zeros((h, w, 3), np.float32); self.al = np.zeros((h, w), bool)
        self.yy, self.xx = np.mgrid[0:h, 0:w]

    def seg(self, x0, y0, x1, y1, r0, r1, pal, base=3.2, rib=0, grain=0.6):
        L2 = (x1 - x0) ** 2 + (y1 - y0) ** 2 + 1e-6
        t = np.clip(((self.xx - x0) * (x1 - x0) + (self.yy - y0) * (y1 - y0)) / L2, 0, 1)
        dx, dy, r = self.xx - x0 - (x1 - x0) * t, self.yy - y0 - (y1 - y0) * t, r0 + (r1 - r0) * t
        m = np.hypot(dx, dy) <= r + 0.2
        f = base - 1.9 * dx / np.maximum(r, 0.6) - 0.9 * dy / np.maximum(r, 0.6) + grain * (hsh(self.xx // 2, self.yy // 2, 9) - 0.5)
        if rib:
            f = f - 1.1 * (np.round(dx) % rib == 0)
        self.col[m] = ramp(pal, f[m], True, self.xx[m], self.yy[m]); self.al |= m

    def done(self, ax, ay, line=(34, 20, 14)):
        from scipy import ndimage as ndi
        o = ndi.binary_dilation(self.al) & ~self.al
        self.col[o] = line
        al = self.al | o
        ys, xs = np.nonzero(al)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        return self.col[y0:y1, x0:x1], al[y0:y1, x0:x1], (int(ax - x0), int(ay - y0))


def cactus(k):
    p, h = Pen(60, 80), (52, 38, 60, 20)[k]
    if k == 3:                                              # kępa niskich kaktusów
        for (x, r, q) in ((22, 6, 12), (34, 7, 16), (28, 5, 8)):
            p.seg(x, 74 - q + r, x, 72, r, r - 1, CA, rib=3)
        p.seg(34, 56, 34, 56, 1.6, 1.6, K.hexs(['#7a2440', '#c43c62', '#f07a94']), 1)
        return p.done(29, 73, (12, 26, 18))
    p.seg(30, 74 - h, 30, 73, 5.2, 5.6, CA, rib=4)
    arms = (((-1, .45, 11, 16), (1, .6, 11, 20)), ((1, .5, 10, 12),), ((-1, .62, 12, 24), (1, .38, 11, 14)))[k]
    for (d, at, w, up) in arms:
        y = 73 - h * at
        p.seg(30, y, 30 + d * w, y, 3.4, 3.6, CA, 2.8); p.seg(30 + d * w, y, 30 + d * w, y - up, 3.6, 3.2, CA, 3.2, rib=3)
    return p.done(30, 73, (12, 26, 18))


def palm(k):
    p, h, lean = Pen(110, 120), (74, 62, 84)[k], (10, -12, 5)[k]
    x0, y0 = 55, 114
    pts = [(x0 + lean * (t / 8) ** 1.7, y0 - h * t / 8) for t in range(9)]
    for i in range(8):
        p.seg(*pts[i], *pts[i + 1], 4.4 - i * 0.22, 4.0 - i * 0.22, TK, 2.6)
        p.seg(pts[i][0] - 3, pts[i][1], pts[i][0] + 3, pts[i][1] + 1, 0.6, 0.6, TK, 1.2)
    tx, ty = pts[8]
    for i, a in enumerate((-2.9, -0.25, -2.45, -0.7, -1.95, -1.2, -3.4, 0.3)):     # liście: łuki z frędzlami
        L, px, py = 33 + 5 * ((i * 7 + k) % 3), tx, ty
        for t in range(1, 11):
            q = t / 10
            nx, ny = tx + np.cos(a) * L * q, ty + np.sin(a) * L * q * 0.8 + 21 * q * q
            p.seg(px, py, nx, ny, 1.5, 1.2, FR, 4.2 - (i > 5))
            if t > 1:
                w = 7.5 * (1 - abs(q - 0.5))
                p.seg(nx, ny, nx - 1.5 * np.sign(np.cos(a)), ny + w, 0.9, 0.5, FR, 2.6 - q); p.seg(nx, ny, nx + 2, ny + w * 0.7, 0.8, 0.5, FR, 3.2 - q)
            px, py = nx, ny
    for dx in (-3, 2):
        p.seg(tx + dx, ty + 4, tx + dx, ty + 4, 2.4, 2.4, TK, 2.4)
    return p.done(x0, y0, (18, 30, 18))


def ribs(k):
    """żebra wielkiego zwierzęcia wystające z piasku"""
    p, n = Pen(110, 56), (6, 4)[k]
    for i in range(n):                                       # dalszy rząd, potem bliższy
        x, y, s = 16 + i * 14, 38 - i * 3, 1 - abs(i - n / 2) / n * 0.7
        p.seg(x, y, x + 5, y - 20 * s, 1.8, 1.6, BN, 2.0); p.seg(x + 5, y - 20 * s, x + 13, y - 24 * s, 1.6, 0.9, BN, 2.2)
    p.seg(10, 40, 20 + n * 14, 38 - n * 3, 2.6, 2.0, BN, 2.8)
    for i in range(n):
        x, y, s = 22 + i * 14, 48 - i * 3, 1 - abs(i - n / 2) / n * 0.7
        p.seg(x, y, x + 2, y - 22 * s, 2.0, 1.8, BN, 3.6); p.seg(x + 2, y - 22 * s, x + 10, y - 29 * s, 1.8, 0.9, BN, 3.8)
    return p.done(20 + n * 7, 44 - n, (60, 42, 28))


def drybush(k):
    p, r = Pen(48, 36), np.random.default_rng(530 + k)
    for i in range((11, 15, 9)[k]):
        a, L = -np.pi / 2 + (r.random() - 0.5) * 2.6, (13, 16, 10)[k] * (0.6 + 0.5 * r.random())
        x, y = 24 + np.cos(a) * L * 0.55, 32 + np.sin(a) * L * 0.55
        p.seg(24, 32, x, y, 0.8, 0.6, DB, 1.5 + r.random()); b = a + (r.random() - 0.5) * 1.1
        p.seg(x, y, x + np.cos(b) * L * 0.6, y + np.sin(b) * L * 0.55, 0.6, 0.3, DB, 2.4 + r.random())
    return p.done(24, 32, (70, 44, 26))


def drock(k):
    """bryła piaskowca: ułożone warstwy o poszarpanych bokach, jasny wierzch każdej półki"""
    import terrain as TR
    from scipy import ndimage as ndi
    W, n = (18, 26, 36, 46)[k], (2, 3, 3, 4)[k]
    h, P = W + 34, 28                                       # zapas na przesunięte warstwy
    f, al = np.full((h, W + P), -9.0, np.float32), np.zeros((h, W + P), bool)
    yy, xx = np.mgrid[0:h, 0:W + P]
    y = h - 4 - W * 0.22
    for i in range(n):
        R = W / 2 * (1 - 0.2 * i - 0.08 * float(hsh(k, i, 521)))
        cx, t = (W + P) / 2 + (float(hsh(k, i, 522)) - 0.5) * W * 0.16, 4 + round(W * (0.13 + 0.1 * float(hsh(k, i, 523))))
        ang = np.arctan2((yy - y) * 2, xx - cx)
        jag = 1 + 0.16 * (vnoise(ang * 3 + 20, ang * 0 + i, 1.0, 524 + k) - 0.5) * 2
        side = np.zeros_like(al)
        for d in range(t):                                   # bok warstwy
            side |= np.hypot(xx - cx, (yy - y + d) * 2) < R * jag
        up = np.hypot(xx - cx, (yy - y + t) * 2) < R * jag
        q = (xx - cx) / R
        fs = 3.0 - 1.9 * q - 0.8 * ((yy - y) % 4 < 1) + 1.2 * (hsh(xx // 3, yy // 6, 525) - 0.5) - 1.6 * (hsh(xx // 5, i, 526) > 0.82) * ((xx % 5) < 1)
        f[side] = fs[side]; f[up] = (5.6 - 1.1 * q + 0.8 * (hsh(xx // 2, yy // 2, 527) - 0.5))[up]
        al |= side | up
        y -= t
    out = np.zeros((h, W + P, 3), np.float32)
    out[al] = ramp(TR.SS, f[al], True, xx[al], yy[al])
    o = ndi.binary_dilation(al) & ~al
    out[o] = (52, 26, 20); al |= o
    ys, xs = np.nonzero(al)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return out[y0:y1, x0:x1], al[y0:y1, x0:x1], (int((W + P) / 2 - x0), int(h - 4 - W * 0.22 - y0))


def sprites(rgba):
    out = {}
    for nm, f, n in (('cactus', cactus, 4), ('palm', palm, 3), ('ribs', ribs, 2), ('drybush', drybush, 3), ('drock', drock, 4)):
        for k in range(n):
            c, a, anc = f(k)
            out[f'{nm}{k}'] = (rgba(c, a), anc)
    return out
