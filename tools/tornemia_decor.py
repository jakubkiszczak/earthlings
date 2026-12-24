"""Ozdoby Tornemii do atlasu świata: herb ze złotym lwem, sztandary, lwy fontanny, studnia, balkon, mur nad bramą, wielkie drzewo,
ławki na okrągłym murze, trzy nowe stragany, szyldy oraz wyposażenie sklepów (regały, towar na ladzie, gabloty)."""
import math

import numpy as np
from scipy import ndimage as ndi

import pixelkit as K
import props
import props2
import shop2
import terrain as TR
from props2 import Iso, Px, iso_face
from tornemia_sprites import STONE, _shade, blob, tube

GOLDP = ['#5a3a10', '#8a5a18', '#c08a28', '#e2ac38', '#ffd65a', '#fff0a8']
IRON = ['#1e1e26', '#34343e', '#4e4e5a', '#6e6e7c', '#9696a4', '#c4c4d0']
WOOD = ['#2c1a0e', '#48290f', '#6a4020', '#8c5a2c', '#ae763c', '#cc9450']
RED = ['#5a0c14', '#8a141e', '#b8202a', '#d83a3c', '#f06a5a']

# lew wspięty (herb Tornemii), zwrócony w lewo; # – złoto, o – cień, . – tło
LION = """
....####............
...######......##...
..#o####o#....####..
.########o.....o##..
..######oo......##..
.#..###o##.....##...
.##.####o##...##o...
..#########..##o....
...o#######.o##.....
##..o######o##......
.####o########o.....
..###.o#######o.....
......##o#####o.....
.##..##.o######.....
..####o..#####o.....
...##...###o###.....
.......###..o###....
......##o....o##....
.....##o......##....
....###.....####....
""".strip('\n').split('\n')
LW, LH = 20, 20


def lion_px(put, x0, y0, k=1, gold='#f0bc3c', dark='#a8741c'):
    """rysuje lwa funkcją put(x, y, kolor), k – powiększenie"""
    for j, row in enumerate(LION):
        for i, c in enumerate(row):
            if c != '.':
                for a in range(k):
                    for b in range(k):
                        put(x0 + i * k + a, y0 + j * k + b, dark if c == 'o' else gold)


def lion_mask():
    return np.array([[{'.': 0, '#': 2, 'o': 1}[c] for c in row] for row in LION], np.int8)


def lion_flag(frame):
    """sztandar na maszcie: czerwony płat ze złotą lamówką i lwem, jaskółczy ogon; 3 klatki łopotania"""
    W, H = 40, 92
    p = Px(W, H)
    p.put(18, 6, 21, H, IRON[2]); p.put(18, 6, 19, H, IRON[4])
    p.put(17, 2, 22, 6, GOLDP[3]); p.put(18, 0, 21, 3, GOLDP[4])
    p.put(4, 8, 36, 10, WOOD[1]); p.put(4, 8, 36, 9, WOOD[4]); p.put(3, 7, 5, 11, GOLDP[3]); p.put(35, 7, 37, 11, GOLDP[3])
    sw = (0, 1.4, -1.4)[frame % 3]
    for y in range(10, 62):
        off = int(round(sw * max(0, (y - 26) / 36)))
        for x in range(6, 34):
            if y > 50 and abs(x - 19.5) < (y - 50) * 1.15:
                continue
            f = 2 + (0.9 if x < 9 else 0) - (0.9 if x > 30 else 0) + 0.55 * math.sin(x * 0.55 + frame * 2.1 + y * 0.05)
            c = RED[int(max(0, min(4, round(f))))]
            if x in (7, 8, 31, 32) and y < 56 or y in (12, 13):
                c = GOLDP[4 if x < 20 else 3]
            p.px(x + off, y, c)
    lion_px(p.px, 10 + int(round(sw * 0.3)), 19)
    return p.done(), (19, H - 1)


def lion_statue(rot):
    """lew siedzący na cokole, pysk w stronę +u; woda tryska z pyska (strumień rysuje gra)"""
    g = Iso(72, 92, 36, 72, rot)
    P = ['#6a4a1c', '#8a6426', '#b08434', '#d0a44a', '#ecc66a', '#ffe9a6']
    g.box(-13, 13, -11, 11, 0, 14, STONE[5], STONE[3], STONE[1])
    g.box(-15, 15, -13, 13, 14, 18, STONE[5], STONE[4], STONE[2])
    b = lambda c, r, pal=P, bias=0.0: _blob(g, c, r, pal, bias)
    b((-6, 0, 25), (8, 8, 8)); b((-1, 0, 32), (7, 6.5, 11))                       # zad i tułów
    for s in (-1, 1):
        b((-4, 7 * s, 22), (7, 3, 4.5)); b((4, 7.4 * s, 20), (4, 2.6, 2.4))        # tylne łapy
        _tube(g, 7, 4 * s, 18, 33, 2.6, 3.0, P); b((9, 4 * s, 19.6), (3.6, 2.8, 2))   # przednie łapy
    M = ['#4e3212', '#6e4a1a', '#946a26', '#b88a38', '#d6aa50', '#f0cc78']
    b((3, 0, 45), (8.5, 10, 11), M)                                              # grzywa
    for a in np.linspace(0, 2 * math.pi, 13)[:-1]:
        b((5, 10 * math.cos(a), 45 + 11 * math.sin(a)), (3, 3, 3.4), M)
    b((9, 0, 46), (5.5, 5.6, 6.4), P, 1); b((14, 0, 43.4), (3.4, 3.2, 2.8), P, 2)   # głowa, pysk
    for s in (-1, 1):
        b((7, 5.6 * s, 53), (2, 1.8, 2.2), P, 2)                                 # uszy
        for q in (0, 0.5, 1):
            g.dot(14.4, 2.6 * s + q * s, 47.6, '#2a1a0a', 5)                     # oczy
    for q in np.arange(-1.6, 1.7, 0.5):
        g.dot(17.4, q, 45.2, '#3a2410', 6); g.dot(17, q, 41.4, '#2a1408', 6); g.dot(17, q, 41.9, '#2a1408', 6)
    for t in np.arange(0, 1, 0.02):                                             # ogon
        g.dot(-13 - 3 * math.sin(t * 3), 5 + 5 * t, 20 + 14 * t, P[2], 2); g.dot(-13 - 3 * math.sin(t * 3), 5.5 + 5 * t, 20 + 14 * t, P[3], 2)
    b((-13, 10, 35), (2, 2, 2.6), M)
    return g.p.done(), g.P(0, 0, 0)


def _litr(g, nu, nv, nz):
    a, b = g.Tn(nu, nv)
    return 0.40 + 0.26 * b - 0.20 * a + 0.36 * nz


def _blob(g, c, r, pal, bias=0.0):
    """elipsoida oświetlona w układzie widoku (bryła może być obrócona)"""
    n = int(max(r) * 6) + 8
    for a in np.linspace(0, 2 * math.pi, n * 2, endpoint=False):
        for q in np.linspace(-math.pi / 2, math.pi / 2, n):
            nu, nv, nz = math.cos(q) * math.cos(a), math.cos(q) * math.sin(a), math.sin(q)
            x, y = g.Tn(nu, nv)
            if x + y + nz * 0.8 < -0.1:
                continue
            g.dot(c[0] + nu * r[0], c[1] + nv * r[1], c[2] + nz * r[2], _shade(pal, _litr(g, nu, nv, nz)), bias)


def _tube(g, cu, cv, z0, z1, r0, r1, pal, bias=0.0):
    for z in np.arange(z0, z1 + 1e-6, 0.5):
        r = r0 + (r1 - r0) * (z - z0) / max(1e-6, z1 - z0)
        for a in np.linspace(0, 2 * math.pi, int(r * 12) + 14):
            g.dot(cu + math.cos(a) * r, cv + math.sin(a) * r, z, _shade(pal, _litr(g, math.cos(a), math.sin(a), 0.12)), bias)


def well():
    """studnia: kamienna cembrowina z wodą, dwa słupy, czerwony daszek, kołowrót z liną i wiadrem"""
    g = Iso(76, 116, 38, 92)
    for z in np.arange(0, 20, 0.5):
        for a in np.linspace(-0.35 * math.pi, 0.85 * math.pi, 190):
            row = int(z // 5)
            k = 0.42 + 0.26 * math.sin(a) - 0.2 * math.cos(a) + 0.12 * float(K.hsh(np.array(row), np.array(int((a * 16 + row * 5) // 7)), 7)) * 2
            joint = z % 5 < 0.6 or (a * 16 + row * 5) % 7 < 0.7
            g.dot(17 * math.cos(a), 17 * math.sin(a), z, STONE[1] if joint else _shade(STONE, k))
    for a in np.linspace(0, 2 * math.pi, 260):
        for r in np.arange(12.5, 18.6, 0.5):
            g.dot(r * math.cos(a), r * math.sin(a), 21, STONE[5] if r < 17.4 else STONE[3], 0.3)
        for r in np.arange(0, 12.5, 0.5):
            g.dot(r * math.cos(a), r * math.sin(a), 13, '#1b5f8c' if (r * 1.3 + a * 2) % 5 > 1 else '#4ab4d8', 0)
        for z in np.arange(13, 21, 0.5):
            if math.cos(a) + math.sin(a) < 0:
                g.dot(12.5 * math.cos(a), 12.5 * math.sin(a), z, STONE[1])
    for s in (-1, 1):
        g.box(-2, 2, 15.5 * s - 2, 15.5 * s + 2, 14, 58, WOOD[4], WOOD[3], WOOD[1])
    for v in np.arange(-15, 15.1, 0.5):                                         # wał i lina
        for a in np.linspace(0, 2 * math.pi, 16):
            c = ['#c8b088', '#a88c60'][int(v * 2) % 2] if abs(v) < 5 else WOOD[4 if math.sin(a) > 0 else 2]
            g.dot((2.6 if abs(v) < 5 else 2) * math.cos(a), v, 42 + (2.6 if abs(v) < 5 else 2) * math.sin(a), c)
    for z in np.arange(26, 41, 0.5):
        g.dot(1, 1, z, '#c8b088', 1)
    _tube(g, 1, 1, 20, 28, 3.6, 4.4, WOOD, 1); _tube(g, 1, 1, 26, 27, 4.8, 4.8, IRON, 1)
    for z in np.arange(0, 7, 0.5):                                              # korba
        g.dot(0, 19, 42 - z, IRON[3], 2)
    for t in np.arange(0, 1.0001, 0.02):                                        # daszek dwuspadowy z dachówką
        for v in np.arange(-22, 22.1, 0.5):
            for s in (-1, 1):
                u, z = s * 19 * t, 76 - 20 * t
                row = int(t * 9)
                k = 2 + (0.8 if s < 0 else -0.2) - (1.2 if (t * 9) % 1 < 0.2 else 0) + (0.7 if (int(v + 40) // 4 + row) % 3 == 0 else 0)
                g.dot(u, v, z, ['#5a1a14', '#8a2a1e', '#b43a28', '#d25a3c', '#ec8058'][int(max(0, min(4, k)))], 1)
    for v in np.arange(-22, 22.1, 0.5):
        g.dot(0, v, 77, GOLDP[3], 2)
    return g.p.done(), g.P(0, 0, 0)


def balcony(rot):
    """balkon pałacu na wspornikach: marmurowa balustrada, czerwony sztandar z lwem zwisający z przodu; front ku +u (rot 0) albo +v (rot 1)"""
    M = ['#8a8494', '#b0aab4', '#ccc6ca', '#e4ded8', '#f4efe6', '#ffffff']
    L, D = 52, 17
    g = Iso(96, 116, 44, 46, rot)
    for s in (-19, 0, 19):                                                      # wsporniki
        for t in np.arange(0, 1, 0.03):
            g.box(0, D * (1 - t) + 0.5, s - 2.2, s + 2.2, -4 - 13 * t, -3.5 - 13 * t, M[3], M[3], M[1])
    g.box(0, D, -L / 2, L / 2, -4, 0, M[5], M[4], M[2])
    for v in np.arange(-L / 2 + 2, L / 2 - 1, 5):                                 # tralki
        g.box(D - 4, D - 1.4, v, v + 2.4, 0, 12, M[5], M[4], M[1])
    for u in np.arange(2, D - 3, 5):
        for s in (-1, 1):
            g.box(u, u + 2.2, s * (L / 2 - 2.4) - 1.2, s * (L / 2 - 2.4) + 1.2, 0, 12, M[5], M[4], M[1])
    g.box(D - 5, D, -L / 2, L / 2, 12, 15, M[5], M[4], M[2])
    for s in (-1, 1):
        g.box(0, D, s * (L / 2 - 2.5) - 2.5, s * (L / 2 - 2.5) + 2.5, 12, 15, M[5], M[4], M[2])
        g.box(D - 5, D, s * (L / 2 - 2.5) - 2.5, s * (L / 2 - 2.5) + 2.5, 0, 18, M[5], M[4], M[2])
        g.box(D - 4, D - 1, s * (L / 2 - 2.5) - 1.5, s * (L / 2 - 2.5) + 1.5, 18, 21, GOLDP[4], GOLDP[3], GOLDP[1])
    m = lion_mask()
    for v in np.arange(-13, 13.01, 0.5):                                        # sztandar: 26 szer., 44 wys.
        for z in np.arange(0, 44, 0.5):
            if z > 36 and abs(v) < (z - 36) * 0.9:
                continue
            # lico widziane jest od strony normalnej: lewa strona widza = +v przy froncie ku +u, −v przy froncie ku +v
            a = -v if g.Tn(1, 0) == (1, 0) else v
            i, j = int(a + 10), int(z - 9)
            c = RED[2 if math.sin(v * 0.8) > -0.3 else 1]
            if abs(v) > 11 or z < 2:
                c = GOLDP[4]
            elif 0 <= i < 20 and 0 <= j < 20 and m[j, i]:
                c = GOLDP[4] if m[j, i] == 2 else GOLDP[2]
            g.dot(D + 0.7, v, 11 - z, c, 2)
    return g.p.done(), g.P(0, 0, 0)


def _tint(img, sel, pal):
    """przemalowuje kamień na paletę `pal` według jasności"""
    lum = img[sel].mean(1)
    img[sel] = pal[np.clip(np.floor((lum - 40) / 200 * len(pal)), 0, len(pal) - 1).astype(int)]


def gate_wall(along_p, half, th, top, spring, rise, pal=None, crest=True):
    """kawał muru nad przejazdem: łuk na dole (wolne przejście), herb z lwem, blanki; along_p – mur biegnie wzdłuż osi p widoku.
    half – pół-szerokość przejazdu, th – pół-grubość, top – wysokość chodnika, spring/rise – początek i strzałka łuku.
    Kotwica: środek przejazdu na poziomie chodnika."""
    import worldgen as WG
    L, Wd, pad = 2 * (half + 6), 2 * th, 4
    S = L + 2 * pad
    iv, iu = np.mgrid[0:S, 0:S]
    P, Q = iu - pad, iv - pad
    a, c = (P, Q) if along_p else (Q, P)
    body = (a >= 0) & (a < L) & (c >= 0) & (c < Wd)
    Z0 = 48
    H = np.full((S, S), Z0, np.int32); H[body] = Z0 + top
    e = body & ((c < 4) | (c >= Wd - 4))
    H[e] = Z0 + top + 8
    H[e & ((a // 8) % 2 == 0)] = Z0 + top + 14
    MAT = np.full((S, S), TR.WALL, np.int8)
    R = TR.render(P, Q, H, MAT, [], WG.PALS, 2 * S, S + 60 + Z0 + top, S, 40 + Z0 + top, seed=9)
    img, kind, pu, pv = R['img'], R['kind'], R['pu'], R['pv']
    lp, lq = (L, Wd) if along_p else (Wd, L)
    keep = (pu >= 0) & (pu < lp) & (pv >= 0) & (pv < lq) & (kind >= 0)
    ys, xs = np.nonzero(keep & (kind == TR.CLIFF_KIND))
    P_, Q_ = pu[ys, xs], pv[ys, xs]
    z = (P_ + Q_) // 2 + 40 + Z0 + top - ys - Z0
    al = (P_ if along_p else Q_) - L / 2 + 0.5
    face = (np.abs((Q_ if along_p else P_) - (Wd - 1)) < 1.5)                     # lico zwrócone do widza
    f_ = lambda r: spring + np.sqrt(np.clip(1 - (al / r) ** 2, 0, None)) * rise * (r / half)
    hole = (z < np.where(np.abs(al) < half, f_(half), 0)) | (~face & (z < spring + rise)) | ((np.abs(al) >= half) & (z < spring - 14))
    ring = face & ~hole & (np.abs(al) < half + 7) & (z < f_(half + 7) + 1)
    if pal is not None:
        _tint(img, keep, pal)
    lum = np.where((np.floor(np.arctan2(z - spring, al) * half / 9) % 2) == 0, 1.0, 0.86)
    img[ys[ring], xs[ring]] = np.array([224, 214, 194.]) * lum[ring, None]
    edge = face & ~hole & (z < f_(half) + 1.6) & (np.abs(al) < half + 1)
    img[ys[edge], xs[edge]] = (70, 62, 66)
    if crest:                                                                   # czerwona chorągiew z lwem ×2 nad łukiem
        m = lion_mask()
        zt = top - 10
        zl = f_(half).max() + 9
        b = face & (np.abs(al) < 27) & (z < zt) & (z > zl)
        side = 1
        i, j = np.floor((al * side + 20) / 2).astype(int), np.floor((zt - 5 - z) / 2).astype(int)
        inn = (i >= 0) & (i < 20) & (j >= 0) & (j < 20)
        v = np.where(inn, m[np.clip(j, 0, 19), np.clip(i if along_p else 19 - i, 0, 19)], 0)
        red = K.hexs(RED)[np.where(np.sin(al * 0.5) > -0.2, 2, 1)]
        gold = K.hexs(GOLDP)[np.where(v == 1, 2, 4)]
        col = np.where((v > 0)[:, None], gold, red)
        rim = (np.abs(al) > 24) | (z > zt - 3) | (z < zl + 3)
        col = np.where(rim[:, None], K.hexs(GOLDP)[3], col)
        img[ys[b], xs[b]] = col[b]
    keep[ys[hole], xs[hole]] = False
    yy, xx = np.nonzero(keep)
    y0, y1, x0, x1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
    out = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
    out[..., :3] = np.clip(img[y0:y1, x0:x1], 0, 255); out[..., 3] = keep[y0:y1, x0:x1] * 255
    return out, (int(round(lp / 2 - lq / 2 + S - x0)), int(round((lp + lq) / 4 - (Z0 + top) + 40 + Z0 + top - y0)))


def giant_tree():
    """ogromne drzewo ogrodu pałacowego: gruby pień z korzeniami i szeroka korona z tysięcy liści (ok. 330×520 px)"""
    W, H, cx, by = 356, 500, 178, 480
    r = np.random.default_rng(77)
    col, al = np.zeros((H, W, 3), np.float32), np.zeros((H, W), bool)
    yy, xx = np.mgrid[0:H, 0:W]
    BK = K.hexs(['#241610', '#3c281c', '#584028', '#765638', '#94704a', '#b48e62', '#ccaa7c'])

    def limb(x0, y0, x1, y1, w0, w1, bend=0.0):
        n = int(math.hypot(x1 - x0, y1 - y0)) + 2
        for t in np.linspace(0, 1, n):
            x = x0 + (x1 - x0) * t + bend * math.sin(t * math.pi); y = y0 + (y1 - y0) * t; w = w0 + (w1 - w0) * t
            a, b = max(0, int(x - w)), min(W, int(x + w) + 1)
            for iy in range(int(y) - 1, int(y) + 2):
                if 0 <= iy < H and b > a:
                    q = (np.arange(a, b) - x) / max(w, 1)
                    s = 3.6 - 2.1 * q + 1.1 * np.sin((np.arange(a, b) - x) * 0.7 + iy * 0.05 + 2 * math.sin(iy * 0.03)) + 0.9 * (K.hsh(np.arange(a, b) // 2, np.full(b - a, iy // 6), 5) - 0.5) * 2
                    col[iy, a:b] = BK[np.clip(np.floor(s), 0, 6).astype(int)]; al[iy, a:b] = True
    for (dx, dy, w) in ((-62, 8, 9), (-40, 16, 10), (44, 15, 10), (66, 6, 9), (-14, 18, 10), (18, 18, 9)):    # korzenie
        limb(cx + dx * 0.25, by - 34, cx + dx, by + dy - 10, 15, w * 0.35, dx * 0.12)
    for iy in range(by - 250, by - 2):
        t = (by - iy) / 250
        w = 21 + 20 * max(0, 1 - t * 4.2) ** 1.6 + 5 * max(0, t - 0.7) * 3
        limb(cx + 5 * math.sin(t * 3), iy, cx + 5 * math.sin(t * 3), iy + 1, w, w)
    for (x1, y1, w) in ((40, 230, 12), (300, 226, 12), (96, 150, 13), (246, 148, 13), (170, 110, 14), (84, 262, 9), (258, 258, 9)):
        limb(cx + (4 if x1 > cx else -4), by - 236, x1, y1, w, 3, (x1 - cx) * 0.1)
    # korona: kępy na trzech „piętrach”, malowane od tyłu; ciemne wnętrze widać między nimi
    PAL = K.hexs(['#0a2416', '#103420', '#184a28', '#236230', '#327c36', '#48983c', '#66b246', '#8acb54', '#b4e06c'])
    clumps = []
    for (ox, oy, rx, ry, n) in ((0, 178, 140, 96, 230), (-82, 246, 70, 52, 90), (82, 242, 70, 52, 90), (0, 108, 104, 70, 130), (0, 252, 60, 34, 40)):
        for _ in range(n):
            a, q = r.random() * 2 * math.pi, math.sqrt(r.random())
            x, y = cx + ox + math.cos(a) * q * rx, oy + math.sin(a) * q * ry
            clumps.append((y + 40 * r.random() - 30 * (1 - q), x, y, r.uniform(13, 25)))
    clumps.sort(key=lambda c: c[0])
    for (_, px, py, cr) in clumps:
        x0, x1, y0, y1 = int(max(0, px - cr - 2)), int(min(W, px + cr + 3)), int(max(0, py - cr - 2)), int(min(H, py + cr + 3))
        sy, sx = np.mgrid[y0:y1, x0:x1]
        dx, dy = (sx - px) / cr, (sy - py) / (cr * 0.82)
        f = 1 - dx * dx - dy * dy + 0.42 * (K.hsh(sx // 3, sy // 2, int(px)) - 0.5)
        mm = f > 0
        gl = -0.5 * (px - cx) / 150 - 0.9 * (py - 190) / 130
        ti = 3.3 + 1.5 * gl - 1.9 * dx * 0.55 - 2.1 * dy * 0.75 + 1.3 * (K.hsh(sx // 2, sy // 2, 11) > 0.72) - 1.2 * (K.hsh(sx // 2, sy // 2, 12) > 0.8) - 1.6 * (f < 0.2)
        cc = K.ramp(PAL, ti, True, sx, sy)
        col[y0:y1, x0:x1][mm] = cc[mm]; al[y0:y1, x0:x1][mm] = True
    out = ndi.binary_dilation(al) & ~al
    col[out] = PAL[0] * 0.8; al |= out
    return props_rgba(col, al), (cx, by)


def props_rgba(col, al):
    a = np.zeros(al.shape + (4,), np.uint8)
    a[..., :3] = np.clip(col, 0, 255); a[..., 3] = al * 255
    return a


def wall_bench(k):
    """kamienno-drewniana ławka na okrągłym murze, obrócona co 22,5° (k = 0–7): siedzisko w poprzek osi wzroku"""
    g = Iso(64, 52, 32, 32)
    a = k * math.pi / 8
    ca, sa = math.cos(a), math.sin(a)

    def slab(l0, l1, d0, d1, z0, z1, top, left, right):
        for l in np.arange(l0, l1 + 1e-6, 0.4):
            for d in np.arange(d0, d1 + 1e-6, 0.4):
                u, v = l * ca - d * sa, l * sa + d * ca
                c = top if int((d - d0) * 1.0) % 4 else WOOD[2]
                g.dot(u, v, z1, c, 0.2)
                if min(l - l0, l1 - l, d - d0, d1 - d) < 0.5:
                    for z in np.arange(z0, z1, 0.5):
                        g.dot(u, v, z, left if v - u > 0 else right)
    for s in (-14, 12):
        slab(s, s + 3, -4, 4, 0, 11, STONE[4], STONE[3], STONE[1])
    slab(-19, 19, -5.5, 5.5, 11, 14, WOOD[5], WOOD[3], WOOD[1])
    return g.p.done(), g.P(0, 0, 0)


STRIPES = {3: ('#2f8a96', '#f4f0e8'), 4: ('#d08a2a', '#fbf4e2'), 5: ('#7a3aa0', '#f0dcf4')}


def stall_more(kind, rot):
    """stragany 3–5: ryby na lodzie, pieczywo i sery, zioła i mikstury (układ jak props2.stall_iso)"""
    L, D, CT = 44, 24, 14
    g = Iso(120, 120, 60, 76, rot, L / 2, D / 2)
    sa, sb = STRIPES[kind]
    r = np.random.default_rng(61 + kind)
    for u in (1, L - 3):
        g.box(u, u + 2, 0, 2, 0, 58, WOOD[3], WOOD[2], WOOD[1]); g.box(u, u + 2, D + 1, D + 3, 0, 46, WOOD[3], WOOD[2], WOOD[1])
    g.box(0, L, 0, 5, 24, 26, WOOD[4], WOOD[3], WOOD[1])
    g.box(0, L, 10, D, 0, CT, WOOD[4], WOOD[3], WOOD[1], lambda f, a, b: (WOOD[5] if b > CT - 1.5 else WOOD[1] if int(a) % 6 == 0 else WOOD[3] if int(a) % 6 < 3 else WOOD[2]) if f == 'v' else None)
    if kind == 3:
        g.box(1, L - 1, 11, D - 1, CT, CT + 2, '#e4f4fa', '#b8d8e6', '#8ab0c4', lambda f, a, b: '#ffffff' if f == 't' and (int(a) * 3 + int(b) * 5) % 7 == 0 else None)
        for i in range(9):
            u, v, c = 3 + (i % 5) * 8 + (4 if i > 4 else 0), 13 + (i // 5) * 5, ['#8fa8b8', '#c87a5a', '#7a98a0'][i % 3]
            for t in np.arange(-3.6, 3.7, 0.4):
                w = 1.5 * math.sqrt(max(0, 1 - (t / 3.4) ** 2)) if t < 2.6 else 1.4
                for q in np.arange(-w, w + 0.1, 0.4):
                    g.dot(u + t, v + q, CT + 3, '#eef4f4' if q > w - 0.7 else c, 0.5)
            g.dot(u - 2.6, v, CT + 3.4, '#10141a', 1)
        for i in range(6):                                                       # wędzone, wiszące
            u = 5 + i * 6.5
            for z in np.arange(30, 44, 0.5):
                w = 1.8 * math.sin((z - 29) / 16 * math.pi)
                for q in np.arange(-w, w + 0.1, 0.5):
                    g.dot(u + q, 4, z, '#b8783a' if q < 0.4 else '#8a5222')
    elif kind == 4:
        for i, u in enumerate((3, 13, 24, 34)):
            if i % 2 == 0:
                g.box(u, u + 9, 12, 21, CT, CT + 4, '#c89048', '#b07a38', '#7a4a20', lambda f, a, b: '#8a5a28' if (int(a) + int(b)) % 3 == 0 else None)
                for (a, b) in ((2, 2), (6, 3), (3, 6), (7, 7)):
                    _blob(g, (u + a, 12 + b, CT + 5), (2.6, 1.9, 1.9), ['#7a4416', '#a0601e', '#c8842e', '#e0a448', '#f0c070', '#fbdc9c'], 1)
            else:
                _tube(g, u + 4, 16.5, CT, CT + 4, 4.4, 4.4, ['#a86a10', '#c88a1c', '#e8b030', '#f4c848', '#ffe07a', '#fff0b0'])
                for a in np.linspace(0, 2 * math.pi, 60):
                    for q in np.arange(0, 4.4, 0.4):
                        if not 0.1 < a < 1.0:
                            g.dot(u + 4 + q * math.cos(a), 16.5 + q * math.sin(a), CT + 4.2, '#ffe48a' if q < 3.8 else '#e8b030', 0.4)
        for i in range(8):
            _blob(g, (4 + i * 5.2, 2.6, 29), (2.3, 1.8, 3), ['#7a4416', '#a0601e', '#c8842e', '#e0a448', '#f0c070', '#fbdc9c'])
    else:
        for i in range(8):
            u, c = 3 + i * 5, shop2.POTIONS[i % 5]
            _tube(g, u + 1.5, 19, CT, CT + 5, 2, 1.6, [c] * 5 + ['#ffffff']); _tube(g, u + 1.5, 19, CT + 5, CT + 8, 0.8, 0.8, ['#c8c0b0'] * 6)
            for _ in range(20):                                                  # doniczki ziół z tyłu lady
                g.dot(u + r.uniform(-1, 4), 13 + r.uniform(-1.4, 1.4), CT + 3 + r.uniform(0, 6), ['#3a7a36', '#5aa048', '#8ac45a', '#c890e0'][int(r.integers(0, 4))], 0.3)
            g.box(u, u + 3, 11.6, 14.6, CT, CT + 3, '#c8643a', '#b05230', '#7a3418')
        for i in range(7):                                                       # suszone pęki
            for z in np.arange(30, 43, 0.5):
                for q in np.arange(-0.4 - (43 - z) * 0.14, 0.5 + (43 - z) * 0.14, 0.5):
                    g.dot(5 + i * 5.6 + q, 4, z, ['#6a8a3a', '#9a7a3a', '#a05aa0'][(i + int(z)) % 3] if z < 40 else '#8a6a3a')
    for u in np.arange(-3, L + 3 + 1e-6, 0.5):                                   # markiza z falbaną
        c = sa if int((u + 3) // 5) % 2 == 0 else sb
        for t in np.arange(0, 1 + 1e-6, 0.02):
            g.dot(u, -3 + t * (D + 10), 60 - t * 14, WOOD[2] if t < 0.04 else c)
        drop = 5 if int((u + 3) // 5) % 2 == 0 else 3
        for dz in np.arange(0, drop + 1e-6, 0.5):
            g.dot(u, D + 7, 46 - dz, c if dz < drop - 0.5 else '#1e1418')
    return g.p.done(), g.P(L / 2, D / 2, 0)


# ------------------------------------------------------------------ szyldy
def sign_board(kind):
    """duży szyld nad drzwiami (widok z przodu, 56×32): rzeźbiona rama, tło i godło: weapons, armour, jewels, alchemist, inn"""
    W, H = 56, 32
    p = Px(W, H)
    bg = dict(weapons='#6a1a1e', armour='#1e3a72', jewels='#4a1e6a', alchemist='#14524a', inn='#1c3a5a')[kind]
    p.put(0, 2, W, H, WOOD[2]); p.put(0, 2, W, 4, WOOD[5]); p.put(0, 2, 2, H, WOOD[4]); p.put(W - 2, 2, W, H, WOOD[1]); p.put(0, H - 2, W, H, WOOD[1])
    p.put(3, 5, W - 3, H - 3, GOLDP[3]); p.put(4, 6, W - 4, H - 4, bg)
    for x in (6, W - 8):
        p.put(x, 0, x + 2, 3, IRON[4])
    for (x, y) in ((5, 7), (W - 7, 7), (5, H - 7), (W - 7, H - 7)):
        p.put(x, y, x + 2, y + 2, GOLDP[4])
    c = W // 2
    if kind == 'weapons':                                                        # dwa skrzyżowane miecze
        for s in (-1, 1):
            for t in range(17):
                x, y = c + s * (11 - t * 1.3), 24 - t
                p.put(x, y, x + 2, y + 1, '#f0f4fa' if s < 0 else '#c4ccd8')
            p.line(c + s * 13, 20, c + s * 7, 25, GOLDP[4]); p.line(c + s * 13, 21, c + s * 7, 26, GOLDP[2]); p.put(c + s * 13 - 1, 25, c + s * 13 + 1, 27, WOOD[4])
    elif kind == 'armour':                                                       # tarcza z krzyżem
        for y in range(7, 28):
            w = 10 if y < 18 else 10 - (y - 17)
            for x in range(c - w, c + w):
                p.px(x, y, '#e8ecf4' if x in (c - w, c + w - 1) or y == 7 else '#d8b048' if abs(x - c + 0.5) < 2 or y in (13, 14, 15) else '#b8323a' if x < c else '#8e222a')
    elif kind == 'jewels':                                                       # pierścień z kamieniem
        for y in range(12, 28):
            for x in range(c - 9, c + 9):
                d = math.hypot(x - c + 0.5, (y - 20) * 1.15)
                if 5.2 < d < 8.2:
                    p.px(x, y, GOLDP[5] if x < c - 2 and y < 20 else GOLDP[4] if x < c + 3 else GOLDP[2])
        for y in range(6, 14):
            w = 5 - abs(y - 9) if y > 8 else 3 + (y - 6)
            p.put(c - w, y, c + w, y + 1, '#ff7aa0' if y < 9 else '#e0305e'); p.px(c - w + 1, y, '#ffe0ea')
    elif kind == 'alchemist':                                                    # kolba z bulgoczącą miksturą
        for y in range(7, 28):
            w = 2.5 if y < 14 else min(9.5, 2.5 + (y - 14) * 1.1)
            for x in range(int(c - w), int(c + w)):
                p.px(x, y, '#d8f0ec' if x < c - w + 1.4 or y == 7 else '#7ae86a' if y == 19 else '#3cc05a' if y > 19 else '#8ab8b4')
        for (x, y) in ((c - 3, 22), (c + 2, 24), (c, 16), (c + 1, 11)):
            p.put(x, y, x + 2, y + 2, '#c8ffb0')
        p.put(c - 4, 5, c + 4, 7, WOOD[4])
    else:                                                                       # złoty łabędź
        for y in range(16, 27):
            w = math.sqrt(max(0, 1 - ((y - 21) / 6) ** 2)) * 12
            for x in range(int(c - w + 3), int(c + w + 3)):
                p.px(x, y, GOLDP[5] if y < 19 else GOLDP[4] if y < 23 else GOLDP[2])
        for (x, y) in ((c - 7, 20), (c - 8, 18), (c - 8, 16), (c - 8, 14), (c - 7, 12), (c - 6, 10), (c - 7, 8), (c - 9, 7), (c - 11, 8)):
            p.put(x, y, x + 3, y + 3, GOLDP[5]); p.put(x + 2, y + 1, x + 3, y + 3, GOLDP[3])
        p.put(c - 14, 10, c - 10, 12, '#e8602a'); p.px(c - 9, 9, '#201008')
        p.line(c + 1, 19, c + 12, 15, GOLDP[5]); p.line(c + 2, 22, c + 13, 18, GOLDP[2])
        p.line(6, 27, W - 8, 27, '#5ab0d8')
    return p.done(), (W // 2, H - 1)


# ------------------------------------------------------------------ wyposażenie sklepów
def _goods(g, r, kind, u, W, D, z):
    """towar jednej półki od u do W − 6: broń, tarcze, zioła i słoje; reszta – shop2._goods"""
    st = ['#eef2f8', '#c4ccd8', '#7a8292']
    while u < W - 8:
        if kind == 'swords':                                                     # miecze stojące w stojaku
            h = r.uniform(15, 18)
            g.box(u, u + 1.6, 4, 5.4, z + 5, z + h, st[0], st[1], st[2], lambda f, a, b: '#ffffff' if a < 0.5 else None)
            g.box(u - 1.6, u + 3.2, 3.6, 5.8, z + 4, z + 5.2, GOLDP[4], GOLDP[3], GOLDP[1]); g.box(u, u + 1.6, 4, 5.4, z, z + 4, WOOD[3], WOOD[2], WOOD[1])
            u += 6
        elif kind == 'axes':
            g.box(u + 2, u + 3.4, 4, 5.4, z, z + 16, WOOD[5], WOOD[4], WOOD[2])
            g.box(u - 0.6, u + 6, 4.2, 5.6, z + 9, z + 15, st[0], st[1], st[2], lambda f, a, b: 'x' if False else ('#ffffff' if a < 0.8 else None))
            u += 9
        elif kind == 'shields':
            c = [('#b8323a', '#8a2028'), ('#2e58b0', '#1e3c80'), ('#2e8a4a', '#1e6032')][int(r.integers(0, 3))]
            for a in np.arange(-5, 5.1, 0.4):
                for q in np.arange(-7, 7.1, 0.4):
                    if (a / 5) ** 2 + (q / 7) ** 2 <= 1:
                        e = (a / 5) ** 2 + (q / 7) ** 2 > 0.7
                        g.dot(u + 5 + a, 5, z + 8 + q, st[1] if e else GOLDP[4] if abs(a) < 0.9 or abs(q - 1) < 0.9 else c[0] if a < 0 else c[1])
            u += 12
        elif kind == 'jars':
            c = ['#8ab86a', '#c89a4a', '#a86ab0', '#5aa0b0'][int(r.integers(0, 4))]
            _tube(g, u + 3, D / 2, z, z + 8, 2.8, 2.8, [c] * 4 + ['#e8f4f0', '#ffffff']); _tube(g, u + 3, D / 2, z + 8, z + 10, 2.4, 2.4, WOOD)
            u += 7.4
        elif kind == 'skulls':
            _blob(g, (u + 3, D / 2, z + 5), (3, 3, 3.4), ['#6a6050', '#8a8068', '#b0a688', '#d0c8a8', '#e8e2c8', '#fbf8ea'])
            for s in (0, 2.4):
                g.dot(u + 2 + s, D / 2 + 3, z + 5, '#1a1210', 2)
            g.box(u + 8, u + 9.6, D / 2 - 1, D / 2 + 1, z, z + 8, '#f4ecd4', '#e4d8b8', '#b8a888'); g.dot(u + 8.8, D / 2, z + 9.4, '#ffc040'); g.dot(u + 8.8, D / 2, z + 10, '#fff0a0')
            u += 13
        elif kind == 'amulets':                                                  # naszyjniki na aksamitnych popiersiach
            g.box(u, u + 6, D / 2 - 2, D / 2 + 2, z, z + 11, '#5a1a4a', '#48143c', '#2c0c26')
            for t in np.linspace(0, math.pi, 22):
                g.dot(u + 3 + 2.4 * math.cos(t), D / 2 + 2.2, z + 8.5 - 4.5 * math.sin(t), GOLDP[4], 1)
            g.dot(u + 3, D / 2 + 2.4, z + 3.6, ['#e83a4a', '#3a9ae8', '#4ac04a'][int(r.integers(0, 3))], 2)
            u += 9
        else:
            return shop2._goods(g, r, kind, u, W, D, z)


SHELF = dict(weapons=('#5a2a1e', WOOD), armour=('#2a3448', ['#23242c', '#3a3c48', '#565a68', '#747a8a', '#969cac', '#bcc2d0']),
             jewels=('#4a1e4e', ['#5a3a10', '#7a5018', '#a07028', '#c8963a', '#e6ba58', '#fbdf92']), alchemist=('#1e3a34', ['#1e241c', '#333c2c', '#4c583c', '#68744e', '#869066', '#a8b084']))


def shelf(shop, kinds, seed, W=72, rot=0):
    """regał w barwach sklepu; rot = 0 – przy ścianie v (front ku +v), 1 – przy ścianie u (front ku +u)"""
    D, Hh = 16, 112
    back, P = SHELF[shop]
    g = Iso(W + D + 8, (W + D) // 2 + Hh + 24, 3, W // 2 + Hh + 14, rot=1) if rot else Iso(W + D + 14, (W + D) // 2 + Hh + 24, D + 6, Hh + 14)
    r = np.random.default_rng(seed)
    g.box(1, W - 1, 0, 1.5, 0, Hh, back, back, '#1a1216', lambda f, a, b: P[0] if f == 'v' and a % 6 < 0.6 else None)
    for u0 in (0, W - 4):
        g.box(u0, u0 + 4, 0, D + 1, 0, Hh + 4, P[5], P[4], P[2], lambda f, a, b: P[2] if f == 'v' and 1.6 < a < 2.4 and 8 < b < Hh - 8 else None)
    g.box(-1, W + 1, -0.5, D + 2, 0, 5, P[3], P[2], P[1])
    g.box(-2, W + 2, -0.5, D + 2.5, Hh, Hh + 6, P[5], P[4], P[2], lambda f, a, b: GOLDP[4] if f == 'v' and 2 < b < 3 else None)
    n = len(kinds)
    for i, kd in enumerate(kinds):
        z = 6 + i * (Hh - 6) / n
        g.box(4, W - 4, 1.5, D + 0.5, z - 3, z, P[5], P[4], P[2])
        _goods(g, r, kd, 6.5, W, D, z)
    if shop == 'jewels':                                                         # łukowy wieniec
        for a in np.arange(-W / 2, W / 2, 0.5):
            for q in np.arange(0, 10 * math.sqrt(max(0, 1 - (2 * a / W) ** 2)), 0.5):
                g.dot(W / 2 + a, D + 2, Hh + 6 + q, P[4] if q > 1 else P[3])
    return shop2.outline((g.p.done(), g.P(W / 2, D / 2, 0)))


def item(kind):
    """przedmioty na ladzie, kotwica – środek na poziomie blatu"""
    g = Iso(64, 70, 32, 50)
    st = ['#5a6272', '#7a8292', '#a0a8b6', '#c4ccd8', '#e4eaf2', '#ffffff']
    if kind == 'daggers':
        g.box(-6, 6, -13, 13, 0, 1.2, '#7a1a26', '#5e121c', '#3a0a12')
        for v in (-9, -3, 3, 9):
            g.box(-1, 5, v - 0.7, v + 0.7, 1.2, 2.2, st[4], st[3], st[1]); g.box(-2, -1, v - 1.8, v + 1.8, 1.2, 2.6, GOLDP[4], GOLDP[3], GOLDP[1]); g.box(-5, -2, v - 0.6, v + 0.6, 1.2, 2.4, WOOD[3], WOOD[2], WOOD[1])
    elif kind == 'hammer':
        g.box(-1, 1, -10, 9, 1, 2.6, WOOD[5], WOOD[4], WOOD[2]); g.box(-5, 5, 6, 12, 0, 5.4, st[3], st[2], st[0], lambda f, a, b: GOLDP[3] if f != 't' and abs(b - 2.7) < 0.6 else None)
    elif kind == 'arrows':
        _tube(g, 0, 0, 0, 13, 4, 4.6, WOOD)
        for i in range(9):
            a = i * 2.4
            g.box(3 * math.cos(a), 3 * math.cos(a) + 0.6, 3 * math.sin(a), 3 * math.sin(a) + 0.6, 12, 20, WOOD[5], WOOD[4], WOOD[2]); g.dot(3 * math.cos(a), 3 * math.sin(a), 21, '#e83a3a', 1); g.dot(3 * math.cos(a), 3 * math.sin(a), 22, '#f4f0e8', 1)
    elif kind == 'gauntlets':
        for v in (-6, 5):
            _tube(g, 0, v, 0, 7, 3.2, 2.6, st); _blob(g, (0, v, 9), (2.6, 3, 3.2), st)
            g.box(-3, 3, v - 3, v + 3, 1, 2.2, GOLDP[4], GOLDP[3], GOLDP[1])
    elif kind == 'boots':
        for v in (-5, 4):
            _tube(g, -1, v, 0, 12, 3, 3.4, ['#2a160a', '#42240f', '#5e3618', '#7a4a24', '#946032', '#b07a46']); _blob(g, (3, v, 2), (5, 3, 2.6), ['#2a160a', '#42240f', '#5e3618', '#7a4a24', '#946032', '#b07a46'])
            _tube(g, -1, v, 10, 11, 3.8, 3.8, GOLDP)
    elif kind == 'shield':
        g.box(-3, 3, -2, 2, 0, 2, WOOD[4], WOOD[3], WOOD[1])
        for a in np.arange(-9, 9.1, 0.4):
            for q in np.arange(0, 24, 0.4):
                w = 9 * min(1, math.sqrt(max(0, q / 12)))
                if abs(a) <= w:
                    g.dot(1, a, 2 + q, st[4] if abs(a) > w - 1.4 or q > 22 else GOLDP[4] if abs(a) < 1.2 or abs(q - 15) < 1.2 else '#b8323a' if a > 0 else '#94222a', 1)
    elif kind == 'rings':
        g.box(-6, 6, -9, 9, 0, 4, '#8a1a3a', '#6a1430', '#4a0e22', lambda f, a, b: '#a82a4c' if f == 't' and int(b) % 5 == 0 else None)
        for i, (u, v) in enumerate([(a, b) for a in (-3, 2) for b in (-6, 0, 6)]):
            for t in np.linspace(0, 2 * math.pi, 16):
                g.dot(u, v + 1.7 * math.cos(t), 6 + 1.7 * math.sin(t), GOLDP[4] if i % 2 else st[4], 1)
            for q in (0, 0.6):
                g.dot(u, v + q, 8.4, ['#ff4a6a', '#4ab0ff', '#5ae06a'][i % 3], 2)
    elif kind == 'crown':
        g.box(-6, 6, -6, 6, 0, 4, '#5a1a6a', '#481454', '#300c3a')
        _tube(g, 0, 0, 4, 10, 5, 5.4, GOLDP)
        for i in range(8):
            a = i * math.pi / 4
            _tube(g, 5.2 * math.cos(a), 5.2 * math.sin(a), 10, 14, 1.4, 0.3, GOLDP, 1); g.dot(5.8 * math.cos(a), 5.8 * math.sin(a), 7, '#ff4a6a' if i % 2 else '#4ab0ff', 3)
    elif kind == 'mirror':
        _tube(g, 0, 0, 0, 3, 4, 3, GOLDP); _tube(g, 0, 0, 3, 9, 1, 1, GOLDP)
        for a in np.arange(-8, 8.1, 0.4):
            for q in np.arange(-10, 10.1, 0.4):
                d = (a / 8) ** 2 + (q / 10) ** 2
                if d <= 1:
                    g.dot(0, a, 19 + q, GOLDP[4] if d > 0.72 else '#eafaff' if 0 < a + q * 0.5 < 3 else '#a8d0e4', 1)
    elif kind == 'gems':
        g.box(-6, 6, -8, 8, 0, 6, WOOD[4], WOOD[3], WOOD[1], lambda f, a, b: GOLDP[3] if f != 't' and (b < 1 or b > 5) else None)
        r = np.random.default_rng(5)
        for _ in range(46):
            c = ['#ff4a6a', '#4ab0ff', '#5ae06a', '#ffd84a', '#c87aff', '#ffffff'][int(r.integers(0, 6))]
            u, v = r.uniform(-5, 5), r.uniform(-7, 7)
            g.dot(u, v, 7, c, 1); g.dot(u + 0.6, v, 7, c, 1)
    elif kind == 'alembic':
        for (v, c) in ((-7, '#4ac05a'), (7, '#b05ae8')):
            _tube(g, 0, v, 0, 4, 3.6, 3, IRON); _blob(g, (0, v, 9), (4.4, 4.4, 4.4), [c] * 4 + ['#e8fff0', '#ffffff'], 0.4); _tube(g, 0, v, 13, 17, 1.4, 1.2, ['#a8c8c4'] * 4 + ['#ffffff'] * 2)
        for t in np.arange(0, 1, 0.02):
            z = 17 + 5 * math.sin(t * math.pi)
            for q in (0, 0.6):
                g.dot(q, -7 + 14 * t, z, '#d8ecea', 2)
        g.dot(0, -7, 1, '#ffb030', 5); g.dot(0.6, -7, 2, '#fff0a0', 5)
    elif kind == 'mortar':
        _tube(g, 0, 0, 0, 7, 3, 5, STONE)
        for t in np.arange(0, 1, 0.04):
            for q in (0, 0.6, 1.2):
                g.dot(q, 4 - 7 * t, 6 + 9 * t, STONE[5 - int(q > 1)], 3)
    elif kind == 'potions':
        g.box(-4, 4, -13, 13, 0, 2, WOOD[4], WOOD[3], WOOD[1])
        for i, v in enumerate((-10, -5, 0, 5, 10)):
            c = shop2.POTIONS[i]
            _blob(g, (0, v, 5), (2.2, 2.2, 3), [c] * 4 + ['#ffffff'] * 2); _tube(g, 0, v, 7.4, 10, 0.9, 0.8, ['#d8d0c0'] * 6); _tube(g, 0, v, 10, 11, 1.1, 1.1, WOOD)
    else:                                                                        # otwarta księga
        for s in (-1, 1):
            for a in np.arange(0, 7, 0.4):
                for v in np.arange(-6, 6.1, 0.4):
                    g.dot(v * 0.8, s * a, 2 + 1.4 * math.sin(a / 7 * math.pi), '#b0702a' if a > 6.4 else '#4a3a2a' if int(v * 1.2 + 20) % 3 == 0 and 1 < a < 6 and abs(v) < 5 else '#fbf2d8')
    return shop2.outline((g.p.done(), g.P(0, 0, 0)))


def display_case(k):
    """gablota jubilera: złocona rama, szkło, aksamit i klejnoty"""
    g = Iso(70, 76, 34, 52)
    g.box(-13, 13, -13, 13, 0, 20, WOOD[4], WOOD[3], WOOD[1], lambda f, a, b: GOLDP[3] if f != 't' and (b < 1.5 or b > 18 or a < 1.2 or a > 24.6) else None)
    g.box(-12, 12, -12, 12, 20, 21, ['#6a1430', '#143a6a', '#1a5a3a'][k % 3], '#4a0e22', '#3a0a1a')
    r = np.random.default_rng(80 + k)
    for i in range(7):
        a = i * 0.9
        u, v, c = 8 * math.cos(a), 8 * math.sin(a), ['#ff4a6a', '#4ab0ff', '#5ae06a', '#ffd84a', '#ffffff'][int(r.integers(0, 5))]
        _blob(g, (u, v, 22.6), (1.7, 1.7, 1.7), [c] * 4 + ['#ffffff'] * 2); _tube(g, u, v, 21, 21.8, 2.4, 2.4, GOLDP)
    _tube(g, 0, 0, 21, 26, 1, 1, GOLDP); _blob(g, (0, 0, 29), (3.6, 3.6, 3.8), ['#8a1a4a', '#c02a60', '#ff4a80', '#ff7aa0', '#ffc0d4', '#ffffff'])
    for (u, v) in ((-13, 12), (12, -13), (12, 12)):
        g.box(u, u + 1, v, v + 1, 21, 38, GOLDP[5], GOLDP[4], GOLDP[2])
    for s in np.arange(-13, 13.1, 0.5):
        for (u, v) in ((s, 13), (13, s), (s, -13), (-13, s)):
            g.dot(u, v, 38, GOLDP[4], 2)
        for z in np.arange(22, 38, 0.5):                                         # odblask szkła: pojedyncze piksele
            if int(s * 2 + z * 2) % 23 < 2:
                g.dot(s, 13, z, '#eafaff', 3)
            if int(s * 2 - z * 2 + 200) % 29 < 2:
                g.dot(13, s, z, '#c4dcec', 3)
    return shop2.outline((g.p.done(), g.P(0, 0, 0)))


def cauldron():
    """kocioł na trójnogu nad żarem, zielony wywar z bąblami"""
    g = Iso(64, 70, 32, 50)
    for i in range(22):
        a = i * 1.7
        g.dot(8 * math.cos(a) * (i % 5) / 5, 8 * math.sin(a) * (i % 5) / 5, 1, ['#ff5a1a', '#ffb030', '#8a2a10'][i % 3]); g.dot(8 * math.cos(a) * (i % 5) / 5 + 0.6, 8 * math.sin(a) * (i % 5) / 5, 1.5, '#ffd060')
    for i in range(3):
        a = 0.5 + i * 2.1
        g.box(9 * math.cos(a) - 1, 9 * math.cos(a) + 1, 9 * math.sin(a) - 1, 9 * math.sin(a) + 1, 0, 9, IRON[3], IRON[2], IRON[1])
    _blob(g, (0, 0, 15), (13, 13, 10), IRON[:5] + [IRON[4]])
    for a in np.linspace(0, 2 * math.pi, 200):
        for q in np.arange(0, 11, 0.5):
            g.dot(q * math.cos(a), q * math.sin(a), 23, '#8af07a' if (q * 2 + a * 5) % 7 < 1.2 else '#3cb04a', 1)
        for q in (11, 11.6, 12.2):
            g.dot(q * math.cos(a), q * math.sin(a), 24, IRON[4 if math.sin(a) - math.cos(a) > 0 else 3], 1)
    for (u, v) in ((3, 2), (-4, 3), (0, -5), (6, -1)):
        _blob(g, (u, v, 24.5), (1.8, 1.8, 1.8), ['#4ac05a', '#5ad06a', '#7ae88a', '#a8ffb0', '#e0ffe4', '#ffffff'], 2)
    return shop2.outline((g.p.done(), g.P(0, 0, 0)))


def spear_barrel():
    """beczka z włóczniami i halabardami"""
    g = Iso(60, 112, 30, 92)
    _tube(g, 0, 0, 0, 20, 9, 9.6, WOOD)
    for z in (4, 15):
        _tube(g, 0, 0, z, z + 1.6, 9.9, 9.9, IRON)
    for i in range(6):
        a = i * 1.05
        u, v = 6 * math.cos(a), 6 * math.sin(a)
        for t in np.arange(0, 1, 0.01):
            for q in (0, 0.7):
                g.dot(u * (1 + t * 0.7) + q, v * (1 + t * 0.7), 16 + 50 * t, WOOD[5 if q == 0 else 3], 1)
        _tube(g, u * 1.7, v * 1.7, 66, 76, 2, 0.2, ['#5a6272', '#7a8292', '#a0a8b6', '#c4ccd8', '#e4eaf2', '#ffffff'], 1)
    return shop2.outline((g.p.done(), g.P(0, 0, 0)))


def grindstone():
    """koło szlifierskie na drewnianej ramie"""
    g = Iso(64, 64, 32, 44)
    for u in (-11, 8):
        g.box(u, u + 3, -7, -4, 0, 17, WOOD[4], WOOD[3], WOOD[1]); g.box(u, u + 3, 4, 7, 0, 17, WOOD[4], WOOD[3], WOOD[1])
    for s in (-7, 4):
        g.box(-13, 13, s, s + 3, 15, 18, WOOD[5], WOOD[4], WOOD[2])
    for v in np.arange(-2.5, 2.6, 0.5):
        for a in np.linspace(0, 2 * math.pi, 130):
            g.dot(9.5 * math.cos(a), v, 19 + 9.5 * math.sin(a), STONE[4 if math.sin(a) > 0.2 else 2])
            if v > 2:
                for q in np.arange(0, 9.5, 0.5):
                    g.dot(q * math.cos(a), v, 19 + q * math.sin(a), IRON[1] if q < 1.6 else STONE[3 + int((q * 2) % 5 < 1)], 0.5)
    return shop2.outline((g.p.done(), g.P(0, 0, 0)))


CASE = ('weapons', 'armour', 'jewels', 'alchemist')


def sprites_world():
    """ozdoby na zewnątrz (miasto)"""
    out = {'twell': well(), 'gianttree': giant_tree(), 'balcony_u': balcony(0), 'balcony_v': balcony(3)}
    pal = K.hexs(['#77727c', '#9a949c', '#b8b2b6', '#d0cac8', '#e2dcd6', '#f0ebe2', '#fbf8f0'])
    for nm, ap in (('p', True), ('q', False)):
        out[f'tgate_{nm}'] = gate_wall(ap, 44, 22, 196, 66, 40)
    for f in range(3):
        out[f'lflag_{f}'] = lion_flag(f)
    for r in range(4):
        out[f'flion_{r}'] = lion_statue(r)
        for k in (3, 4, 5):
            out[f'stall{k}_g{r}'] = stall_more(k, r)
    for k in range(8):
        out[f'wbench_{k}'] = wall_bench(k)
    for k in (*CASE, 'inn'):
        out[f'tsign_{k}_u'] = iso_face(*sign_board(k), along='u', depth=3); out[f'tsign_{k}_v'] = iso_face(*sign_board(k), along='v', depth=3)
    return out


def sprites():
    """wszystko do atlasu: miasto i wnętrza sklepów"""
    out = dict(sprites_world(), tcauldron=cauldron(), tspears=spear_barrel(), tgrind=grindstone())
    import tavern2
    for k in range(3):                                                           # kufle i butelki na ladzie karczmy
        g = Iso(40, 50, 20, 34)
        if k < 2:
            tavern2.mug(g, 0, -4, 0, 'u'); tavern2.mug(g, 1, 5, 0, 'v')
        if k:
            for (v, c) in ((-9, '#2a6a3a'), (-4, '#7a3a1a')) if k == 2 else ((12, '#2a6a3a'),):
                g.box(0, 3, v, v + 3, 0, 10, c, c, '#1a2a1a'); g.box(1, 2, v + 1, v + 2, 10, 14, c, c, '#1a2a1a'); g.dot(1.5, v + 1.5, 15, '#c8a070')
        out[f'barmug_{k}'] = (g.p.done(), g.P(0, 0, 0))
    KINDS = dict(weapons=[['swords', 'axes', 'swords', 'crates'], ['axes', 'swords', 'swords', 'axes'], ['crates', 'axes', 'swords', 'swords']],
                 armour=[['shields', 'helmets', 'shields', 'helmets'], ['boots', 'boots', 'helmets', 'shields', 'helmets'], ['shields', 'shields', 'helmets', 'boots']],
                 jewels=[['amulets', 'rings', 'amulets', 'rings', 'amulets'], ['rings', 'amulets', 'rings', 'rings', 'amulets']],
                 alchemist=[['jars', 'potions', 'jars', 'potions', 'skulls'], ['books', 'books', 'scrolls', 'skulls', 'books'], ['potions', 'jars', 'potions', 'scrolls', 'jars']])
    for s, ks in KINDS.items():
        for i, kd in enumerate(ks):
            out[f'tsh_{s}{i}'] = shelf(s, kd, 40 + i); out[f'tsh_{s}{i}_u'] = shelf(s, kd, 40 + i, rot=1)
    for k in ('daggers', 'hammer', 'arrows', 'gauntlets', 'boots', 'shield', 'rings', 'crown', 'mirror', 'gems', 'alembic', 'mortar', 'potions', 'book'):
        out[f'titem_{k}'] = item(k)
    for k in range(3):
        out[f'tcase{k}'] = display_case(k)
    return out


if __name__ == '__main__':
    from PIL import Image
    im = Image.new('RGBA', (1500, 2200), (90, 120, 80, 255))
    x = y = rh = 0
    for nm, (a, anc) in sorted(sprites().items(), key=lambda kv: -kv[1][0].shape[0]):
        if x + a.shape[1] > 1500:
            x, y, rh = 0, y + rh + 4, 0
        s_ = Image.fromarray(a)
        im.paste(s_, (x, y), s_)
        x += a.shape[1] + 4
        rh = max(rh, a.shape[0])
    im.crop((0, 0, 1500, y + rh)).save('scratch/decor.png')
    print(y + rh)
