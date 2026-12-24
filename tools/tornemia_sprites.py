"""Obiekty Tornemii do atlasu świata: kolumny, posągi, manekin ćwiczebny, barki handlowe (4 kierunki) i krata bramy (2 osie).
Bryły w izometrii 2:1 rysuje props2.Iso (światło z lewej-góry, kontur INK)."""
import math

import numpy as np

import props2
from props2 import Iso, Px

STONE = ['#4a4650', '#6a6672', '#8e8a92', '#b0aaa8', '#cfc7ba', '#e8e0d0']
BRONZE = ['#26302c', '#37564c', '#4f7f6c', '#74a68c', '#a6ccaa', '#d8ecc8']


def _shade(pal, k):
    return pal[int(max(0, min(len(pal) - 1, math.floor(k * len(pal)))))]


def _lit(nu, nv, nz):
    """jasność ściany o normalnej (układ widoku): lewa-dolna (+v) jaśniejsza, prawa-dolna (+u) ciemniejsza, wierzch najjaśniejszy"""
    return 0.40 + 0.26 * nv - 0.20 * nu + 0.36 * nz


def trim(sp):
    """przycięcie do widocznych pikseli (oszczędza miejsce w atlasie)"""
    a, (ax, ay) = sp
    ys, xs = np.nonzero(a[..., 3])
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return a[y0:y1, x0:x1].copy(), (int(ax - x0), int(ay - y0))


def blob(g, c, r, pal, bias=0.0):
    """elipsoida o środku c i promieniach r"""
    n = int(max(r) * 7) + 8
    for a in np.linspace(0, 2 * math.pi, n * 2, endpoint=False):
        for b in np.linspace(-math.pi / 2, math.pi / 2, n):
            nu, nv, nz = math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)
            if nu + nv + nz * 0.8 < -0.1:
                continue
            g.dot(c[0] + nu * r[0], c[1] + nv * r[1], c[2] + nz * r[2], _shade(pal, _lit(nu, nv, nz)), bias)


def tube(g, cu, cv, z0, z1, r0, r1, pal, flute=0, bias=0.0):
    """walec / stożek pionowy; flute – liczba kanelur"""
    for z in np.arange(z0, z1 + 1e-6, 0.5):
        r = r0 + (r1 - r0) * (z - z0) / max(1e-6, z1 - z0)
        for a in np.linspace(-0.3 * math.pi, 0.8 * math.pi, int(r * 9) + 12):
            nu, nv = math.cos(a), math.sin(a)
            k = _lit(nu, nv, 0.12) + (0.0 if not flute else 0.10 * math.cos(a * flute))
            g.dot(cu + nu * r, cv + nv * r, z, _shade(pal, k), bias)
    for a in np.linspace(0, 2 * math.pi, int(r1 * 9) + 12):
        for q in np.arange(0, r1, 0.5):
            g.dot(cu + math.cos(a) * q, cv + math.sin(a) * q, z1, _shade(pal, 0.86), bias + 0.3)


def column():
    """majestatyczna kolumna z kanelurami, złotym pierścieniem i misą ognia bez płomienia (wys. ~116 px)"""
    g = Iso(48, 150, 24, 134)
    g.box(-10, 10, -10, 10, 0, 6, STONE[4], STONE[3], STONE[1])
    g.box(-8, 8, -8, 8, 6, 11, STONE[5], STONE[3], STONE[1])
    tube(g, 0, 0, 11, 15, 7.6, 6.6, STONE)
    tube(g, 0, 0, 15, 96, 6.0, 5.0, STONE, flute=9)
    tube(g, 0, 0, 24, 26, 6.6, 6.6, ['#7a4c12', '#7a4c12', '#b47a1e', '#e2ac38', '#ffe08a', '#ffe08a'])
    tube(g, 0, 0, 90, 92, 5.8, 5.8, ['#7a4c12', '#7a4c12', '#b47a1e', '#e2ac38', '#ffe08a', '#ffe08a'])
    tube(g, 0, 0, 96, 101, 5.2, 8.0, STONE)
    g.box(-9, 9, -9, 9, 101, 106, STONE[5], STONE[3], STONE[1])
    blob(g, (0, 0, 112), (5.5, 5.5, 5.5), ['#5a3a10', '#8a5a18', '#c08a28', '#e2ac38', '#ffe08a', '#fff4c0'])
    return g.p.done(), g.P(0, 0, 0)


def statue(kind):
    """posąg na cokole: 0 – król z mieczem (brąz), 1 – czarodziej z kosturem (kamień), 2 – rycerz z tarczą (brąz)"""
    g = Iso(76, 170, 38, 144)
    pal = STONE if kind == 1 else BRONZE
    g.box(-18, 18, -18, 18, 0, 6, STONE[4], STONE[3], STONE[1])
    g.box(-15, 15, -15, 15, 6, 34, STONE[5], STONE[3], STONE[1], lambda f, a, b: (STONE[2] if f == 'v' and (abs(b - 14) > 9.5 or abs(a - 15) > 11) and (abs(b - 14) < 10.5 and abs(a - 15) < 12)
                                                                                  else '#e2ac38' if f == 'v' and abs(b - 14) < 2 and abs(a - 15) < 7 and int(a) % 3 else None))
    g.box(-17, 17, -17, 17, 34, 38, STONE[5], STONE[4], STONE[1])
    z = 38
    if kind == 1:                                                    # szata do ziemi
        tube(g, 0, 0, z, z + 30, 9.5, 5.5, pal, flute=8)
    else:
        for s in (-1, 1):                                             # nogi
            tube(g, 3.6 * s, -3.6 * s, z, z + 18, 3.6, 4.2, pal)
            blob(g, (3.6 * s + 1.5, -3.6 * s + 1.5, z + 2), (4, 4, 2.6), pal)
        tube(g, 0, 0, z + 15, z + 24, 8.6, 6.4, pal, flute=8)          # poły tuniki
        for a in np.arange(-9, 9.1, 0.5):                              # płaszcz za plecami
            for q in np.arange(z + 2, z + 42, 0.5):
                g.dot(a - 4, -a - 4, q, _shade(pal, 0.28 + 0.08 * math.sin(a * 1.4)), -6)
    blob(g, (0, 0, z + 35), (7, 7, 9.5), pal)                          # tors
    for s in (-1, 1):
        blob(g, (6.2 * s, -6.2 * s, z + 41), (3.8, 3.8, 3.8), pal)       # naramienniki
        blob(g, (6.6 * s + 1.5, -6.6 * s + 1.5, z + 33), (2.8, 2.8, 6), pal, 1)
    blob(g, (0.4, 0.4, z + 51), (5, 5, 5.8), pal, 1)                    # głowa
    if kind == 0:
        for a in np.linspace(0, 2 * math.pi, 9)[:-1]:                  # korona
            tube(g, 4.6 * math.cos(a), 4.6 * math.sin(a), z + 54, z + 59, 1.1, 0.5, ['#7a4c12', '#b47a1e', '#e2ac38', '#e2ac38', '#ffe08a', '#ffe08a'], bias=2)
        tube(g, 9, 9, z, z + 30, 1.0, 1.6, pal, bias=6)                  # miecz oparty przed sobą
        g.box(5, 13, 8.4, 9.6, z + 29, z + 31, pal[5], pal[4], pal[2])
        blob(g, (9, 9, z + 35), (1.6, 1.6, 2.4), pal, 8)
        for s in (-1, 1):
            blob(g, (7.6 + s, 7.6 - s, z + 32), (2.4, 2.4, 2.2), pal, 8)
    elif kind == 1:
        tube(g, 2, 2, z + 55, z + 72, 5.4, 0.6, pal, bias=2)             # szpiczasty kapelusz
        tube(g, 2, 2, z + 54, z + 55.5, 8.4, 8.0, pal, bias=1)
        blob(g, (3.6, 3.6, z + 44), (3, 3, 7), STONE[1:] + ['#ffffff'], 4)    # broda
        tube(g, 13, -4, z, z + 60, 1.1, 1.1, pal, bias=5)
        blob(g, (13, -4, z + 63), (3.4, 3.4, 3.4), ['#14507e', '#1883b4', '#2cc0d6', '#86eae8', '#c4f6f2', '#f0fffc'], 6)
    else:
        tube(g, 0.4, 0.4, z + 54, z + 60, 5.2, 1.6, pal, bias=2)         # hełm z kitą
        blob(g, (-1.5, -1.5, z + 61), (3, 3, 4), pal, 3)
        for a in np.arange(-7, 7.1, 0.4):                               # tarcza oparta po prawej stronie widza
            for q in np.arange(0, 26, 0.4):
                if abs(a) < 7 - max(0, 9 - q) * 0.75:
                    e = abs(a) > 5.4 - max(0, 9 - q) * 0.75 or q > 24
                    g.dot(10 + a * 0.7, -1 - a * 0.7 + 4, z + 4 + q, pal[4] if e else pal[2] if (abs(a) < 1 or abs(q - 16) < 1) else pal[3], 9)
        tube(g, -5, 13, z, z + 58, 0.9, 0.9, pal, bias=6)                # włócznia
        tube(g, -5, 13, z + 58, z + 66, 2.0, 0.2, pal, bias=6)
    return g.p.done(), g.P(0, 0, 0)


def dummy():
    """manekin ćwiczebny koszar: słup, poprzeczka, worek ze słomą, hełm i tarcza strzelnicza"""
    p = Px(38, 58)
    p.put(17, 30, 21, 55, '#6a4220'); p.put(17, 30, 18, 55, '#8a5a30')
    p.put(11, 53, 27, 56, '#5a3418'); p.put(11, 53, 27, 54, '#8a5626')
    p.put(4, 21, 34, 25, '#7a4a20'); p.put(4, 21, 34, 22, '#a06a38')
    p.put(11, 17, 27, 40, '#c8a050'); p.put(11, 17, 15, 40, '#e2c070'); p.put(23, 17, 27, 40, '#9a7634')
    for y in range(19, 40, 4):
        p.line(12, y, 26, y + 1, '#a88240')
    p.put(11, 24, 27, 26, '#6a4a20'); p.put(11, 34, 27, 36, '#6a4a20')
    for (r, c) in ((6, '#f0e8d8'), (4, '#c83a3a'), (2, '#f0e8d8'), (1, '#c83a3a')):
        for y in range(-r, r + 1):
            for x in range(-r, r + 1):
                if x * x + y * y <= r * r + 1:
                    p.px(19 + x, 30 + y, c)
    p.put(14, 6, 24, 17, '#d2ac5c'); p.put(14, 6, 17, 17, '#e8cc84')
    p.put(13, 3, 25, 10, '#8a90a0'); p.put(13, 3, 17, 10, '#b8c0d0'); p.put(22, 3, 25, 10, '#5c6272'); p.put(18, 1, 20, 12, '#d0d8e8')
    p.px(31, 26, '#c8a050'); p.px(6, 26, '#e2c070'); p.px(7, 27, '#c8a050')
    return p.done(), (19, 55)


HULL = ['#3a2414', '#54341c', '#7a4a24', '#9a6230', '#b87a3c', '#d49a56']
BL, BW2, BH = 76, 21, 15                     # pół-długość, pół-szerokość i wysokość burty barki
DECK = 7                                     # pokład nad wodą
OARS = (34, -34)                             # ławki wioślarzy (u); dulki i wiosła obok nich (też w src/logic/barges.ts)
MAST = 6                                     # maszt (u)


def _half(u):
    """obrys burty: pełny środek, zwężony dziób (+u) i zaokrąglona rufa"""
    t = u / BL
    return BW2 * (1 - max(0, (t - 0.45) / 0.55) ** 2) ** 0.8 if t > 0.45 else BW2 * (1 - max(0, (-t - 0.72) / 0.28) ** 2 * 0.55)


def barge(kind, rot):
    """barka handlowa (bez załogi, wioseł i żagla – to osobne sprite'y): 0 – skrzynie i beczki, 1 – bele tkanin i maszt, 2 – worki
    pod plandeką, 3 – barka 1 z położonym masztem; dziób w stronę +u. Ładunek stoi na śródokręciu, ławki wioślarzy przed nim i za nim."""
    low, kind = kind == 3, 1 if kind == 3 else kind
    g = Iso(212, 160, 106, 92, rot)
    lift = lambda u: 5.0 * max(0, abs(u) / BL - 0.55) ** 1.4 * 3
    for u in np.arange(-BL, BL + 1e-6, 0.5):
        w, up = _half(u), lift(u)
        for s in (-1, 1):
            nu, nv = g.Tn(0, s)
            for z in np.arange(0, BH + 1e-6, 0.5):
                ww = w * (0.80 + 0.20 * z / BH)
                k = _lit(nu, nv, 0) - 0.05 + (-0.16 if int(z) % 5 == 0 else 0) + (0.2 if z > BH - 2 else 0) + 0.05 * math.sin(u * 0.9)
                c = '#c83a3a' if kind == 1 and 9 < z < 12 else '#2f6ab0' if kind == 0 and 9 < z < 12 else '#3f8a52' if kind == 2 and 9 < z < 12 else _shade(HULL, k)
                g.dot(u, s * ww, z + up, c, 0.4)
        for v in np.arange(-w + 2, w - 1.9, 0.5):                      # pokład z desek
            g.dot(u, v, DECK + up * 0.8, HULL[1] if int(u + 200) % 7 == 0 and int(u * 2) % 2 == 0 else HULL[3 if int(v + 40) % 5 else 2])
        for s in (-1, 1):                                              # nadburcie
            for q in (0, 0.5, 1, 1.5):
                g.dot(u, s * (w - q), BH + up, HULL[5] if s > 0 else HULL[4], 0.8)
    for (u, s) in ((u, s) for u in OARS for s in (-1, 1)):             # dulki
        g.box(u - 7, u - 5, s * (BW2 - 1.5) - 1, s * (BW2 - 1.5) + 1, BH, BH + 4, '#8a8a94', '#6a6a74', '#44444c')
    for u in OARS:                                                     # ławki
        g.box(u - 3, u + 3, -BW2 + 3, BW2 - 3, DECK, DECK + 6, HULL[4], HULL[3], HULL[1])
    r = np.random.default_rng(50 + kind)
    crate = lambda u, v, a, h, z=DECK: g.box(u, u + a, v, v + a, z, z + h, '#c89048', '#a06a30', '#6a4220', lambda f, x, y: '#5a3418' if min(x, a - x) < 1 or (f != 't' and min(y, h - y) < 1) else None)
    if kind == 0:
        crate(-22, -14, 12, 12); crate(-22, 2, 11, 10); crate(-20, -10, 9, 9, 19); crate(11, -14, 11, 11); crate(11, 1, 12, 9)
        for (u, v) in ((-3, -9), (-3, 5), (6, 9)):
            tube(g, u, v, DECK, 20, 4.8, 4.8, ['#3a2414', '#5a3418', '#8a5626', '#a06a30', '#c08a48', '#d49a56'], flute=5)
            for z in (10, 16):
                tube(g, u, v, z, z + 1, 5.2, 5.2, ['#2a2a30', '#44444c', '#6a6a74', '#8a8a94', '#a8a8b0', '#c0c0c8'])
    elif kind == 1:
        for i, u in enumerate((-24, -17, -10, 12, 19)):
            c = ['#c83a6a', '#3a8ac8', '#e8c040', '#3aa05a', '#8a4ac0'][i]
            for v0 in (-14, 2):
                g.box(u, u + 5.5, v0, v0 + 11, DECK, 13 + (i % 2) * 3, c, c, '#3a2a30', lambda f, x, y: '#fff4e0' if f == 't' and int(x) == 2 else None)
        if low:                                                        # maszt leży na belach, żagiel zwinięty wokół rei
            for u in np.arange(-28, 28, 0.5):
                for a in np.linspace(0, 2 * math.pi, 26):
                    y_, z_ = math.cos(a), math.sin(a)
                    sx, sy = g.Tn(0, y_)
                    rr = 3.6 + 0.5 * math.sin(u * 0.7) if abs(u) < 23 else 1.5
                    if abs(u) >= 23:
                        pal = HULL[1:5]
                    elif int(u + 30) % 9 < 1:
                        pal = ['#6a4a20', '#8a6428', '#b08a40', '#d4b060']
                    else:
                        pal = ['#7a1e24', '#a02a30', '#c83a3a', '#e05a50'] if int(u + 30) // 9 % 2 else ['#b8a888', '#d8cdb0', '#f0e8d4', '#fffaf0']
                    g.dot(u, y_ * rr, 21 + z_ * rr, _shade(pal, _lit(sx, sy, z_)), 3)
    else:
        for _ in range(7):
            u, v = r.uniform(-22, -10), r.uniform(-11, 11)
            blob(g, (u, v, 11), (5, 5, 5), ['#6a5434', '#8a7048', '#b0925c', '#ccb07a', '#e2cc9c', '#f4e4bc'])
        for u in np.arange(-6, 24, 0.5):                                 # plandeka na pałąkach
            for a in np.linspace(0, math.pi, 90):
                nv, nz = math.cos(a), math.sin(a)
                x_, y_ = g.Tn(0, nv)
                g.dot(u, nv * 15, 9 + nz * 17, _shade(['#7a6a50', '#a09070', '#c4b48e', '#e0d2ac', '#f0e6c8', '#fffaf0'], _lit(x_, y_, nz) - (0.18 if int(u + 6) % 10 == 0 else 0)), 0.5)
        for v in np.arange(-13, 13, 0.5):
            for z in np.arange(8, 9 + 16 * math.sqrt(max(0, 1 - (v / 15) ** 2)), 0.5):
                g.dot(-6, v, z, '#2a1e18', 0.3); g.dot(23.5, v, z, '#2a1e18', 0.3)
    return g.p.done(), g.P(0, 0, 0)


def barge_sail(rot):
    """maszt z żaglem w pasy i proporcem – osobno, bo zasłania załogę za nim"""
    g = Iso(84, 150, 42, 124, rot)
    tube(g, 0, 0, DECK, 108, 1.8, 1.3, HULL, bias=1)
    for a in np.arange(-27, 27.1, 0.5):
        g.dot(2, a, 100, HULL[4], 4); g.dot(2, a, 99.5, HULL[2], 4)
        for z in np.arange(46, 99, 0.5):
            sag = 9 * math.sin((z - 46) / 53 * math.pi) * (1 - (a / 29) ** 2 * 0.5)
            nu = g.Tn(1, 0)
            k = 0.1 * math.sin((z - 46) / 53 * math.pi * 2) + (0.06 if nu[1] > 0 else -0.06)
            pal = ['#7a1e24', '#a02a30', '#c83a3a', '#e05a50'] if int((a + 27) // 9) % 2 == 0 else ['#b8a888', '#d8cdb0', '#f0e8d4', '#fffaf0']
            g.dot(2 + sag, a, z, pal[int(max(0, min(3, 1.8 + k * 9)))], 2)
    for (dx, c) in ((0, '#e2ac38'), (1, '#b47a1e')):
        for t in np.arange(0, 10, 0.5):
            g.dot(-t, 0, 110 - dx - t * 0.15, c, 4)
    return g.p.done(), g.P(0, 0, 0)


def barge_oars(rot, k):
    """cztery wiosła i wiosło sterowe: k 0–3 – fazy pociągnięcia (zaciąg, napęd, wynurzenie, powrót), 4 – wiosła złożone wzdłuż burt"""
    g = Iso(236, 160, 118, 92, rot)
    sweep, dip = ((13, 0), (0, -2), (-13, 0), (0, 11), (0, 0))[k]
    for u in OARS:
        for s in (-1, 1):
            if k == 4:
                a, b = (u - 26, s * (BW2 - 5), BH + 2), (u + 20, s * (BW2 - 5), BH + 2)
            else:
                a, b = (u - 6 - sweep * 0.45, s * 5, 21 - dip * 0.3), (u - 6 + sweep, s * (BW2 + 28), dip)
            n = 200
            for i in range(n + 1):
                t = i / n
                p = [a[j] + (b[j] - a[j]) * t for j in range(3)]
                blade = t > 0.8
                for (dz, c) in ((0.6, HULL[5]), (0, HULL[4]), (-0.6, HULL[2])):
                    g.dot(p[0], p[1], p[2] + dz, c, 2)
                if blade:
                    for q in np.arange(-2.6, 2.7, 0.5):
                        g.dot(p[0] + q, p[1], p[2], '#e8c890' if abs(q) < 1.8 else HULL[3], 2)
    for t in np.arange(0, 1, 0.01):                                     # wiosło sterowe z rufy
        for (o, c) in ((0, HULL[4]), (0.6, HULL[2])):
            g.dot(-BL + 10 - 26 * t, 6 + o, 26 - 25 * t, c, 3)
        if t > 0.72:
            for q in np.arange(-2.2, 2.3, 0.5):
                g.dot(-BL + 10 - 26 * t, 6 + q, 26 - 25 * t, '#e8c890' if abs(q) < 1.6 else HULL[3], 3)
    return g.p.done(), g.P(0, 0, 0)


def portcullis(axis):
    """krata bramy wzdłuż osi p (prawo-dół) albo q (lewo-dół): szer. 88, wys. 104, żelazne pręty z grotami"""
    L, H = 88, 104
    p = Px(L + 12, H + L // 2 + 16)
    s = 1 if axis == 'p' else -1
    ox, oy = L // 2 + 6, H + L // 4 + 4
    for t in range(-L // 2, L // 2 + 1):
        x, y = ox + s * t, oy + t // 2
        bar = (t + L // 2) % 11
        for z in range(0, H):
            hb = z > 8 and (z - 12) % 16 < 4
            if bar < 4:
                c = '#8a8894' if bar == (0 if s > 0 else 3) else '#5c5a66' if bar in (1, 2) else '#34323c'
                if z < 8 and abs(bar - 1.5) > z / 4:
                    continue
                if hb and bar in (1, 2) and (z - 12) % 16 in (1, 2):
                    c = '#b8b6c2'
                p.px(x, y - z, c)
            elif hb:
                p.px(x, y - z, ('#34323c', '#5c5a66', '#6e6c78', '#8a8894')[(z - 12) % 16])
    return p.done(), (ox, oy)


def sprites():
    out = {'column': column(), 'dummy': dummy(), 'portc_p': portcullis('p'), 'portc_q': portcullis('q')}
    for k in range(3):
        out[f'statue{k}'] = statue(k)
    for k in range(4):
        for r in range(4):
            out[f'barge{k}_{r}'] = trim(barge(k, r))
    for r in range(4):
        out[f'bsail_{r}'] = trim(barge_sail(r))
        for k in range(5):
            out[f'boars{k}_{r}'] = trim(barge_oars(r, k))
    return out


if __name__ == '__main__':
    from PIL import Image
    im = Image.new('RGBA', (1000, 720), (70, 110, 60, 255))
    x = y = 0
    for nm, (a, anc) in sprites().items():
        if x + a.shape[1] > 1000:
            x, y = 0, y + 176
        s_ = Image.fromarray(a)
        im.paste(s_, (x, y), s_)
        x += a.shape[1]
    im.resize((2000, 1440), Image.NEAREST).save('scratch/tsprites.png')
