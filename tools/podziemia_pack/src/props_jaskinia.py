"""Glastemia „Podziemia” – faza 3, partia 2: obiekty jaskini (SPEC C) + nowe: szyb_w_dol, drabina_linowa, tunel_kopalni.
Ten sam silnik, skala i format co props_grobowiec.py (front w +v = widok _1; _2 = obrót o 90°, front w +u).
Uruchomienie: python3 props_jaskinia.py [nazwa ...]
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import props_grobowiec as PG                       # noqa: E402
from props_grobowiec import P, E, W, flame, CLOTH, WEB, URND, FLAMEB   # noqa: E402
from engine import (STONE, PLINTH, IRON, BONE, WOOD, PLANK, ROPE, FLAME, COAL, GOLDW, OCULUS, MOSS,  # noqa: E402
                    LEATHER, ROCK, ROCKDK, CRYST)
from widoki import CAVEF, CAVEFD, FERN, RUST, DUSTM                     # noqa: E402

ROOT = os.path.dirname(HERE)

# nowe materiały partii 2
WETR, CRYSTB, CRYSTD, FSTEM, FUNGT, FUNGTB, FUNGV, FUNGVB, COCO, COCOD, PUDL, PUDLH, ORE, ASH = range(150, 164)
E.PAL.update({
    WETR:   [(126, 122, 130), (118, 114, 124), (134, 130, 138)],    # mokry połysk skały
    CRYSTB: [(196, 240, 255), (180, 232, 255), (210, 246, 255)],    # rozjarzony rdzeń kryształu
    CRYSTD: [(70, 136, 196), (62, 126, 186), (78, 146, 206)],       # kryształ w cieniu
    FSTEM:  [(196, 196, 176), (186, 186, 166), (204, 204, 184)],    # trzon grzyba
    FUNGT:  [(64, 170, 160), (58, 160, 150), (72, 180, 170)],       # kapelusz turkus
    FUNGTB: [(150, 255, 230), (136, 250, 222), (166, 255, 238)],    # świecące plamki turkus
    FUNGV:  [(130, 84, 172), (120, 76, 162), (140, 92, 182)],       # kapelusz fiolet
    FUNGVB: [(226, 170, 255), (216, 156, 255), (236, 184, 255)],    # świecące plamki fiolet
    COCO:   [(214, 210, 198), (204, 200, 188), (222, 218, 206)],    # jedwab kokonu
    COCOD:  [(168, 164, 154), (158, 154, 146), (176, 172, 162)],    # nici w cieniu
    PUDL:   [(58, 70, 84), (54, 66, 80), (62, 74, 88)],             # kałuża
    PUDLH:  [(112, 134, 150), (104, 126, 142), (120, 142, 158)],    # odbicie na wodzie
    ORE:    [(164, 96, 58), (152, 88, 52), (176, 104, 64)],         # jasne ziarna rudy
    ASH:    [(120, 116, 112), (110, 106, 102), (128, 124, 120)],    # popiół
})
E.EMISSIVE += [CRYSTB, FUNGTB, FUNGVB]
E.ROCKY = list(E.ROCKY) + [WETR]


def noise3(seed, n=64, cells=8):
    return E.value_noise(n, cells, seed)


def rock_lump(pr, cx, cy, z0, rx, ry, rz, seed, mat=ROCK, dark=ROCKDK, moss=0.0, top_wet=False):
    """nieregularna bryła skały (elipsoida zaburzona szumem)"""
    nz = noise3(seed, 64, 6)
    for x in range(int(cx - rx - 2), int(cx + rx + 3)):
        for y in range(int(cy - ry - 2), int(cy + ry + 3)):
            for z in range(z0, int(z0 + rz + 2)):
                dx, dy, dz = (x + .5 - cx) / rx, (y + .5 - cy) / ry, (z + .5 - z0) / rz
                d = dx * dx + dy * dy + dz * dz
                if d <= 1 + (nz[x % 64, (y * 3 + z) % 64] - .5) * .45:
                    m = mat
                    if (x * 5 + y * 3 + z * 7) % 11 == 0 or nz[(x * 2) % 64, (z * 2) % 64] > .78:
                        m = dark
                    pr.p(x, y, z, m)
    # wierzch: mech / wilgoć
    G = pr.s.G
    for x in range(int(cx - rx - 2), int(cx + rx + 3)):
        for y in range(int(cy - ry - 2), int(cy + ry + 3)):
            col = np.nonzero(G[x, y])[0]
            if len(col):
                zt = col.max()
                if moss and nz[(x * 4) % 64, (y * 4) % 64] > 1 - moss:
                    pr.p(x, y, zt, MOSS if (x + y) % 3 else FERN)
                elif top_wet and (x + y * 2) % 5 == 0:
                    pr.p(x, y, zt, WETR)


def cone(pr, cx, cy, z0, h, r0, seed, mat=ROCK, power=1.25, tip_wet=True):
    """stalagmit: zaokrąglony stożek z lekkimi zgrubieniami i zaciekami (bez schodków)"""
    nz = noise3(seed, 64, 8)
    for k in range(h):
        t = k / h
        r = max(.55, r0 * (1 - t) ** power * (1 + .08 * math.sin(k * .45 + seed)))
        if t > .9:
            r = max(.5, r * .8)
        wx = (nz[k % 64, 3] - .5) * .9; wy = (nz[k % 64, 9] - .5) * .6
        for x in range(int(cx - r - 2), int(cx + r + 3)):
            for y in range(int(cy - r - 2), int(cy + r + 3)):
                if math.hypot(x + .5 - cx - wx, y + .5 - cy - wy) <= r:
                    v = nz[(x * 3 + k) % 64, (y * 5 + k // 2) % 64]
                    m = mat
                    if v > .72:
                        m = CAVEFD                       # ciemniejsze smugi nacieku
                    elif tip_wet and t > .8:
                        m = WETR
                    elif v < .2:
                        m = WETR
                    pr.p(x, y, z0 + k, m)


# ======================================================================= obiekty
def stalagmit(state=None, frame=0, var=1):
    cfg = {1: (1, 15, 4.2), 2: (1, 30, 5.2), 3: (1, 46, 6.0), 4: (2, 68, 9.0)}
    t, h, r = cfg[var]
    pr = P(t, t, h + 6, seed=200 + var)
    cx, cy = pr.cx, pr.cy
    rock_lump(pr, cx, cy, 0, r + 1.5, r + 1.0, 2.5, 200 + var)              # podstawa z naciekiem
    cone(pr, cx, cy, 1, h, r, 200 + var)
    if var >= 2:
        cone(pr, cx + r * .9, cy + r * .6, 0, h // 3, r * .45, 210 + var)
    if var == 4:
        cone(pr, cx - 7, cy + 6, 0, 30, 4.4, 221)
        cone(pr, cx + 6, cy - 7, 0, 18, 3.4, 222)
        cone(pr, cx - 9, cy - 4, 0, 10, 2.4, 223)
    for _ in range(6 * t):                                                  # kamyki i kapiąca woda (mokre plamy)
        x, y = pr.r.integers(pr.o, pr.o + 16 * t), pr.r.integers(pr.o, pr.o + 16 * t)
        if not pr.s.G[x, y].any():
            pr.p(x, y, 0, CAVEFD if pr.r.random() < .5 else WETR)
    return pr


def naciek(state=None, frame=0, var=1):
    """kolumna naciekowa: stalagmit z dołu i stalaktyt z góry złączone; u góry rozszerza się i urywa
    nierównym, ciemnym przełomem (dalej ciągnie się poza kadr, w ciemność stropu)"""
    H = 88
    pr = P(1, 1, H + 6, seed=230 + var)
    cx, cy = pr.cx, pr.cy
    nz = noise3(231 + var)
    thin = 2.2 if var == 1 else 3.0
    for z in range(H):
        t = z / H
        r_low = 6.2 * (1 - min(1, t / .55)) ** 1.1
        r_top = 6.6 * max(0, (t - .42) / .58) ** 1.3
        r = max(r_low, r_top, thin)
        wx = (nz[z % 64, 5] - .5) * 1.0; wy = (nz[z % 64, 11] - .5) * .6
        for x in range(cx - 8, cx + 9):
            for y in range(cy - 8, cy + 9):
                if math.hypot(x + .5 - cx - wx, y + .5 - cy - wy) <= r:
                    v = nz[(x * 3 + z) % 64, (y * 5 + z // 2) % 64]
                    m = CAVEFD if v > .72 else (WETR if (v < .18 or abs(t - .5) < .05) else ROCK)
                    if t > .93:
                        m = ROCKDK                    # przełom w ciemność stropu
                    pr.p(x, y, z, m)
    # nierówny wierzch
    for x in range(cx - 8, cx + 9):
        for y in range(cy - 8, cy + 9):
            if pr.s.G[x, y, H - 1]:
                for z in range(H, H + int(nz[(x * 7) % 64, (y * 7) % 64] * 5)):
                    pr.p(x, y, z, ROCKDK)
    if var == 2:
        # draperia naciekowa: falujące płetwy po bokach
        for z in range(8, 60):
            for k in range(-1, 2):
                x = int(cx + 4 + 2.2 * math.sin(z * .35 + k))
                pr.p(x, int(cy + k * 2), z, ROCK if (z + k) % 4 else CAVEFD)
    rock_lump(pr, cx, cy, 0, 7.5, 7.0, 2.0, 232 + var, top_wet=True)
    return pr


def glaz_jaskinia(state=None, frame=0, var=1):
    t = 2 if var == 2 else 1
    pr = P(t, t, 26, seed=240 + var)
    cx, cy = pr.cx, pr.cy
    if var == 1:
        rock_lump(pr, cx, cy, 0, 6.5, 5.5, 11, 241, moss=.55)               # głaz z mchem (przy wylocie)
        for k in range(5):
            pr.p(int(cx - 6 + k), int(cy + 6), 0, FERN)
    elif var == 2:
        rock_lump(pr, cx - 2, cy - 1, 0, 12, 10, 17, 242, top_wet=True)
        rock_lump(pr, cx + 9, cy + 8, 0, 4, 3.5, 5, 243)
        for z in range(3, 16):                                              # pęknięcie przez głaz
            x = int(cx - 2 + math.sin(z * .6) * 1.5)
            for y in range(int(cy - 12), int(cy + 12)):
                if pr.s.G[x, y, z] and not pr.s.G[x, y + 1, z]:
                    pr.p(x, y, z, ROCKDK)
    else:
        rock_lump(pr, cx, cy, 0, 6, 5, 6, 244)
        rock_lump(pr, cx + 5, cy + 4, 0, 2.5, 2, 3, 245)
        rock_lump(pr, cx - 5, cy + 5, 0, 2, 2, 2, 246)
    return pr


def krysztaly(state=None, frame=0, var=1):
    pr = P(1, 1, 34, seed=250 + var)
    cx, cy = pr.cx, pr.cy
    rock_lump(pr, cx, cy, 0, 6.5, 6.0, 3.5, 250 + var)
    # (pochylenie x, pochylenie y, wysokość, promień, przesunięcie)
    cl = {1: [(0, 0, 16, 2.4, (0, 0)), (.35, .1, 10, 1.7, (3, 2)), (-.3, .2, 8, 1.5, (-3, 2)), (.1, -.3, 7, 1.3, (1, -3))],
          2: [(0, 0, 23, 2.8, (0, 0)), (.3, .2, 15, 2.0, (3, 2)), (-.35, .1, 12, 1.8, (-4, 1)), (.0, .35, 9, 1.4, (0, 4)),
              (-.2, -.3, 8, 1.3, (-2, -3))],
          3: [(.25, .1, 9, 1.8, (1, 0)), (-.3, .15, 7, 1.5, (-3, 2)), (.1, .3, 6, 1.3, (1, 3)), (-.1, -.2, 5, 1.1, (-1, -2)),
              (.4, -.2, 5, 1.1, (4, -1))]}[var]
    pulse = [0, 1, 2, 1][frame % 4]
    for i, (tx, ty, h, r, (ox, oy)) in enumerate(cl):
        for k in range(h):
            tt = k / h
            rr = r if tt < .7 else r * (1 - (tt - .7) / .3) + .35
            x, y = cx + ox + tx * k, cy + oy + ty * k
            for dx in range(-3, 4):
                for dy in range(-3, 4):
                    # sześciokąt ≈ |dx|+|dy|/2 < r
                    if abs(dx) * .87 + abs(dy) * .5 <= rr and abs(dy) <= rr:
                        X, Y = int(round(x + dx)), int(round(y + dy))
                        edge = abs(dx) * .87 + abs(dy) * .5 > rr - 1
                        m = (CRYST if pulse else CRYSTD) if edge else (CRYSTD if pulse < 2 else CRYST)
                        core = (abs(dx) + abs(dy) <= 1) and (tt > .2)
                        if core and (pulse == 2 or (pulse == 1 and (k + i) % 2 == 0) or tt > .85):
                            m = CRYSTB
                        pr.p(X, Y, 3 + k, m)
            if tt > .85 and pulse == 2:
                pr.p(int(round(x)), int(round(y)), 3 + k, CRYSTB)
    return pr


def grzyby_swiecace(state=None, frame=0, var=1):
    pr = P(1, 1, 18, seed=260 + var)
    cx, cy = pr.cx, pr.cy
    cap, glow = (FUNGT, FUNGTB) if var == 1 else (FUNGV, FUNGVB)
    rock_lump(pr, cx - 2, cy - 3, 0, 4, 3, 3, 261 + var, moss=.4)
    shrooms = [(0, 0, 7, 2.6), (3, 2, 5, 2.0), (-3, 2, 4, 1.7), (2, -3, 6, 2.2), (-2, -2, 3, 1.4), (4, -1, 3, 1.3), (-4, 0, 2, 1.1)]
    pulse = [0, 1, 2, 1][frame % 4]
    rs = np.random.RandomState(260 + var)
    for i, (ox, oy, h, r) in enumerate(shrooms):
        x, y = cx + ox, cy + oy
        pr.f(int(x), int(x), int(y), int(y), 0, h - 1, FSTEM)
        pr.s.ell((x + .5, y + .5, h + .3), (r, r, 1.4), cap)
        pr.s.cyl(x + .5, y + .5, max(.6, r - .8), h - 1, h - 1, FSTEM)   # blaszki
        # świecące plamki – liczba rośnie z pulsem
        for k in range(1 + pulse + (i % 2)):
            a = rs.random_sample() * 6.28
            pr.p(int(x + .5 + (r - .6) * math.cos(a)), int(y + .5 + (r - .6) * math.sin(a)), h + 1, glow)
        pr.p(int(x), int(y), h + 1, glow if (i + frame) % 2 else cap)
    for k in range(pulse + 1):                                             # unoszące się zarodniki
        pr.p(cx + rs.randint(-4, 5), cy + rs.randint(-4, 5), 9 + rs.randint(0, 6) + frame, glow)
    return pr


def zyla_rudy(state='full', frame=0, var=1):
    """wychodnia rudy w skale przy ścianie v−; stany full / mined"""
    pr = P(1, 1, 30, seed=270 + var)
    cx, o = pr.cx, pr.o
    cy = o + 3
    if var == 1:
        rock_lump(pr, cx, cy, 0, 8, 6.5, 20 if state == 'full' else 12, 271)
    else:
        rock_lump(pr, cx - 1, cy, 0, 7, 6, 24 if state == 'full' else 13, 272)
        rock_lump(pr, cx + 5, cy + 3, 0, 3.5, 3, 7, 273)
    G = pr.s.G
    rs = np.random.RandomState(274 + var)
    # żyły: skośne pasma rudy na widocznych powierzchniach
    surf = np.argwhere(G > 0)
    for x, y, z in surf:
        if y < o:
            continue
        exposed = (G[x, y + 1, z] == 0) or (G[x + 1, y, z] == 0) or (z + 1 < G.shape[2] and G[x, y, z + 1] == 0)
        if not exposed:
            continue
        band = math.sin((x * .7 + z * 1.1 + y * .3) * (0.9 if var == 1 else 1.3))
        dens = .55 if state == 'full' else .1
        if band > .55 and rs.rand() < dens + .25:
            G[x, y, z] = RUST if rs.rand() < .65 else ORE
        elif rs.rand() < (0.05 if state == 'full' else .01):
            G[x, y, z] = ORE
    if state == 'mined':
        # wybrany środek: wgłębienie i gruz u stóp
        for x in range(cx - 4, cx + 4):
            for z in range(4, 11):
                for y in range(cy + 2, cy + 9):
                    if G[x, y, z] and math.hypot(x + .5 - cx, (z - 7.5) * 1.3) < 4.2:
                        G[x, y, z] = 0
        for x in range(cx - 4, cx + 4):
            for z in range(4, 11):
                ys = np.nonzero(G[x, :, z])[0]
                if len(ys) and math.hypot(x + .5 - cx, (z - 7.5) * 1.3) < 4.2:
                    G[x, ys.max(), z] = ROCKDK
        for _ in range(9):
            x, y = cx + rs.randint(-6, 7), cy + 7 + rs.randint(0, 5)
            pr.p(x, y, 0, ROCK if rs.rand() < .6 else RUST)
            if rs.rand() < .3:
                pr.p(x, y, 1, ROCKDK)
    return pr


def kladka_linowa(state=None, frame=0):
    """kładka z desek na linach (wzdłuż v, 4 kafle); deska ugina się do środka; słupki na końcach; kotwica: poziom podłogi"""
    Gz = 5
    pr = P(1, 4, 28, seed=280, ground=Gz)
    o = pr.o
    x0, x1 = o + 3, o + 12
    L = 64
    rs = np.random.RandomState(281)
    sag = lambda y: Gz - 4 * math.sin(math.pi * min(1, max(0, (y - o) / (L - 1))))
    for y in range(o + 2, o + L - 2):
        z = int(round(sag(y)))
        if (y - o) % 3 != 2 and not (y - o in (30, 31) ):
            pr.f(x0, x1, y, y, z, z, PLANK if (y // 3) % 2 else WOOD)
            if rs.rand() < .15:
                pr.p(x0 + rs.randint(0, 10), y, z, WOOD)
    # brakująca deska (31) – zostaje szpara; liny nośne pod deskami
    for y in range(o + 1, o + L - 1):
        z = int(round(sag(y)))
        pr.p(x0 + 1, y, z - 1 if z > 0 else 0, ROPE); pr.p(x1 - 1, y, z - 1 if z > 0 else 0, ROPE)
        zr = int(round(sag(y) + 8 - 2 * math.sin(math.pi * (y - o) / (L - 1))))
        pr.p(x0 - 1, y, zr, ROPE); pr.p(x1 + 1, y, zr, ROPE)                 # poręcze
        if (y - o) % 6 == 0:
            for zz in range(z, zr):
                pr.p(x0 - 1, y, zz, ROPE); pr.p(x1 + 1, y, zz, ROPE)         # pionowe linki
    # słupki na obu końcach
    for y in (o, o + L - 2):
        for x in (x0 - 2, x1 + 1):
            pr.f(x, x + 1, y, y + 1, 0, Gz + 12, WOOD)
            pr.f(x, x + 1, y, y + 1, Gz + 7, Gz + 8, ROPE)
        pr.f(x0 - 2, x1 + 2, y, y + 1, Gz - 1, Gz, WOOD)                     # próg
    return pr


def tory(state=None, frame=0, var=1):
    pr = P(1, 2, 8, seed=290 + var)
    o = pr.o
    if var == 1:
        for y in range(o, o + 32):
            if (y - o) % 4 == 1:
                pr.f(o + 2, o + 13, y, y + 1, 0, 0, PLANK)                    # podkłady
        for x in (o + 4, o + 11):
            pr.f(x, x, o, o + 31, 1, 1, IRON)                                 # szyny
        for _ in range(10):
            pr.p(o + pr.r.integers(1, 15), o + pr.r.integers(0, 32), 0, CAVEFD)
    else:
        # łuk: wejście od +u w pierwszym kaflu (y = o+8), wyjście w dół w osi kafla (x = o+8) na dole drugiego
        C = (o + 16, o + 32)
        for a in np.linspace(math.pi, 1.5 * math.pi, 120):
            for da in (-3.5, 3.5):
                x = C[0] + (8 + da) * math.cos(a); y = C[1] + (24 + da) * math.sin(a)
                pr.p(int(x), int(y), 1, IRON)
        for k, a in enumerate(np.linspace(math.pi, 1.5 * math.pi, 9)):
            for t in np.linspace(-5.5, 5.5, 12):
                x = C[0] + (8 + t) * math.cos(a); y = C[1] + (24 + t) * math.sin(a)
                pr.p(int(x), int(y), 0, PLANK)
    return pr


def wozek_gorniczy(state=None, frame=0):
    """wózek jedzie wzdłuż u (na torach 'dir 2'); koła po stronach ±v"""
    pr = P(1, 1, 22, seed=300)
    cx, cy = pr.cx, pr.cy
    x0, x1, y0, y1 = cx - 6, cx + 5, cy - 4, cy + 3
    for x in (x0 + 2, x1 - 2):                                               # koła
        for y in (y0 - 1, y1 + 1):
            for dx in range(-2, 3):
                for dz in range(-2, 3):
                    if dx * dx + dz * dz <= 4.5:
                        pr.p(x + dx, y, 3 + dz, IRON if dx * dx + dz * dz > 1.5 else COAL)
    pr.f(x0 + 2, x1 - 2, y0, y1, 3, 3, IRON)                                 # osie/rama
    for z in range(5, 13):
        k = (z - 5) // 3                                                     # skrzynia rozszerza się ku górze
        pr.f(x0 - k, x1 + k, y0, y1, z, z, WOOD if (z % 3) else PLANK)
    pr.f(x0 + 1 - 0, x1 - 1, y0 + 1, y1 - 1, 6, 12, 0)
    pr.f(x0, x1, y0 + 1, y1 - 1, 5, 5, WOOD)
    for x in (x0 - 2, x1 + 2):
        pr.f(x, x, y0, y1, 11, 13, IRON)                                     # okucia
    pr.f(x0 - 2, x1 + 2, y0, y0, 13, 13, IRON); pr.f(x0 - 2, x1 + 2, y1, y1, 13, 13, IRON)
    # urobek: ruda i skała z górką
    rs = np.random.RandomState(301)
    for x in range(x0, x1 + 1):
        for y in range(y0 + 1, y1):
            h = 13 + int(2.5 * (1 - abs((x - cx) / 7)) + rs.rand() * 1.5)
            for z in range(8, h):
                pr.p(x, y, z, RUST if rs.rand() < .35 else (ORE if rs.rand() < .15 else ROCK))
    pr.f(x1 + 3, x1 + 4, cy - 1, cy, 9, 10, IRON)                            # zaczep
    return pr


def oboz_gornika(state=None, frame=0):
    pr = P(2, 2, 26, seed=310)
    o = pr.o
    rs = np.random.RandomState(311)
    # skała z tyłu, o którą oparty kilof
    rock_lump(pr, o + 22, o + 5, 0, 8, 5, 12, 312)
    # legowisko: koc na słomie (lewa strona)
    pr.f(o + 3, o + 12, o + 6, o + 24, 0, 0, PLANK)                         # słoma/ dechy pod spodem
    pr.f(o + 4, o + 11, o + 7, o + 23, 1, 1, CLOTH)
    pr.f(o + 4, o + 11, o + 7, o + 9, 2, 3, LEATHER)                         # zwinięty koc pod głową
    for y in range(o + 12, o + 23):
        if y % 4 == 0:
            pr.f(o + 4, o + 11, y, y, 1, 1, URND)                            # pasy na kocu
    pr.f(o + 5, o + 10, o + 16, o + 21, 2, 2, CLOTH)                         # odrzucona pled
    # ognisko: krąg kamieni, węgle, popiół, ruszt z kociołkiem
    fx, fy = o + 19, o + 20
    for a in range(0, 360, 30):
        x = fx + 4.2 * math.cos(math.radians(a)); y = fy + 4.2 * math.sin(math.radians(a))
        pr.s.ell((x, y, .6), (1.1, 1.1, 1.0), ROCK if a % 60 else ROCKDK)
    for x in range(fx - 3, fx + 4):
        for y in range(fy - 3, fy + 4):
            if math.hypot(x + .5 - fx, y + .5 - fy) < 3.2:
                pr.p(x, y, 0, ASH if rs.rand() < .55 else COAL)
    for k in range(4):                                                       # zwęglone szczapy
        pr.f(fx - 2 + k, fx - 2 + k, fy - 1 + (k % 2), fy - 1 + (k % 2), 1, 1, COAL)
    for x in (fx - 4, fx + 4):
        pr.f(x, x, fy, fy, 0, 8, WOOD)
    pr.f(fx - 4, fx + 4, fy, fy, 9, 9, WOOD)
    pr.s.cyl(fx + .5, fy + .5, 1.8, 4, 6, IRON)                              # kociołek na łańcuszku
    pr.f(fx, fx, fy, fy, 7, 8, IRON)
    # plecak przy skale
    pr.s.ell((o + 14.5, o + 6.5, 4), (2.6, 2.0, 4.0), LEATHER)
    pr.f(o + 13, o + 16, o + 8, o + 8, 2, 6, URND)                           # kieszeń
    pr.f(o + 14, o + 15, o + 6, o + 7, 8, 8, CLOTH)                          # zwinięty koc na plecaku
    # kilof oparty o skałę (ukośnie)
    for k in range(14):
        pr.p(o + 26 - k // 5, o + 11 - k // 3 // 2, k, WOOD)
    pr.f(o + 22, o + 27, o + 9, o + 9, 14, 14, IRON)
    pr.p(o + 21, o + 9, 13, IRON); pr.p(o + 28, o + 9, 13, IRON)
    # beczułka / manierka
    pr.s.cyl(o + 27.5, o + 26.5, 2.2, 0, 5, WOOD)
    pr.f(o + 25, o + 30, o + 26, o + 26, 2, 2, IRON)
    return pr


def latarnia_gornika(state=None, frame=0):
    """latarnia na drewnianym haku wbitym w ziemię; płomień w żelaznej klatce, 4 klatki"""
    pr = P(1, 1, 34, seed=320)
    cx, cy = pr.cx, pr.cy
    px = cx - 4
    pr.f(px, px + 1, cy - 1, cy, 0, 26, WOOD)                                # słupek
    rock_lump(pr, px + .5, cy - .5, 0, 3, 3, 2, 321)                         # kamienie u podstawy
    pr.f(px + 2, cx + 2, cy - 1, cy - 1, 26, 26, WOOD)                       # ramię
    pr.p(cx + 1, cy - 1, 25, IRON)                                           # hak
    pr.p(cx + 1, cy - 1, 24, IRON)
    lx, ly, lz = cx - 1, cy - 2, 15                                          # latarnia 4×4×7
    pr.f(lx, lx + 3, ly, ly + 3, lz, lz, IRON)
    pr.f(lx, lx + 3, ly, ly + 3, lz + 7, lz + 7, IRON)
    pr.f(lx + 1, lx + 2, ly + 1, ly + 2, lz + 8, lz + 8, IRON)
    pr.p(lx + 1, ly + 1, lz + 9, IRON)
    for (x, y) in ((lx, ly), (lx + 3, ly), (lx, ly + 3), (lx + 3, ly + 3)):
        pr.f(x, x, y, y, lz + 1, lz + 6, IRON)                               # pręty klatki
    # płomień w środku (widać między prętami); z klatką zmienia się wysokość
    hh = [3, 4, 3, 2][frame % 4]
    for k in range(hh):
        if k < 2:
            pr.f(lx + 1, lx + 2, ly + 1, ly + 2, lz + 1 + k, lz + 1 + k, FLAMEB)
        else:
            pr.p(lx + 1 + (frame + k) % 2, ly + 2, lz + 1 + k, FLAME)
    pr.f(lx + 1, lx + 2, ly + 3, ly + 3, lz + 1, lz + 3, FLAMEB)               # światło widać przez przednią szybkę
    return pr


def pajeczyna_jaskinia(state=None, frame=0, var=1):
    """gęsta sieć wypełniająca przejście (2×1): kilka warstw nici i płatów, zaczepionych o skałę u dołu"""
    pr = P(2, 1, 40, seed=330 + var)
    o = pr.o
    rs = np.random.RandomState(331 + var)
    # kamienie/naciekowe kikuty na obu końcach
    cone(pr, o + 2, o + 8, 0, 18 + 6 * var, 3.0, 332 + var, tip_wet=False)
    cone(pr, o + 29, o + 8, 0, 26 - 4 * var, 3.2, 334 + var, tip_wet=False)

    def line(a, b, sag=0.0):
        n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1]), abs(b[2] - a[2]))) + 1
        for k in range(n + 1):
            t = k / max(1, n)
            x = a[0] + (b[0] - a[0]) * t; y = a[1] + (b[1] - a[1]) * t
            z = a[2] + (b[2] - a[2]) * t - sag * math.sin(math.pi * t)
            pr.p(int(round(x)), int(round(y)), int(round(z)), WEB)
    # 3 warstwy (y) nici między kikutami i podłożem
    for layer, y in enumerate((o + 5, o + 8, o + 11)):
        for _ in range(8):
            a = (o + 3, y + rs.randint(-1, 2), rs.randint(4, 24))
            b = (o + 28, y + rs.randint(-1, 2), rs.randint(4, 24))
            line(a, b, sag=rs.uniform(2, 7))
        for _ in range(4):
            x = o + rs.randint(4, 28)
            line((x, y, rs.randint(0, 4)), (x + rs.randint(-12, 13), y, rs.randint(12, 26)))
    # płaty gęstej sieci (pełne woksele, półmatowe)
    for _ in range(3 + var):
        x, z = o + rs.randint(6, 26), rs.randint(3, 20)
        for dx in range(-2, 3):
            for dz in range(-1, 2):
                if rs.rand() < .7:
                    pr.p(x + dx, o + 8, z + dz, CLOTH if rs.rand() < .2 else COCO)
    if var == 2:
        pr.s.ell((o + 18, o + 8.5, 12), (1.6, 1.6, 3.2), COCO)               # mały kokon wplątany w sieć
    return pr


def kokon(state=None, frame=0, var=1):
    pr = P(1, 1, 24, seed=340 + var)
    cx, cy = pr.cx, pr.cy
    rock_lump(pr, cx - 3, cy - 4, 0, 5, 3.5, 9 if var == 1 else 5, 341 + var)
    if var == 1:
        c, rad = (cx + .5, cy + 1, 8), (3.4, 3.0, 7.0)
    else:
        c, rad = (cx + 1, cy + 1.5, 3), (5.6, 3.0, 2.6)                     # leżący
    pr.s.ell(c, rad, COCO)
    G = pr.s.G
    for x, y, z in np.argwhere(G == COCO):                                   # owinięcie nićmi (spirala)
        if (z * 2 + (x if var == 1 else y) + (y if var == 1 else z)) % 5 == 0:
            G[x, y, z] = COCOD
    # nici przyczepiające do skały
    for k in range(6):
        a = k * 1.1
        for t in range(6):
            pr.p(int(c[0] + (rad[0] + t * .7) * math.cos(a)), int(c[1] - 1 - t * .4), int(c[2] + rad[2] * .5 + t * .6) % 20, WEB)
    return pr


def kaluza(state=None, frame=0, var=1):
    t = 2 if var == 2 else 1
    pr = P(t, t, 4, seed=350 + var)
    o = pr.o
    n = 16 * t
    nz = noise3(351 + var, 64, 4)
    cx, cy = o + n / 2, o + n / 2
    for x in range(o, o + n):
        for y in range(o, o + n):
            dx, dy = (x + .5 - cx) / (n * .45), (y + .5 - cy) / (n * .38)
            d = math.hypot(dx, dy) + (nz[x % 64, y % 64] - .5) * .5
            if d < .8:
                hl = (d > .58 and (x + .5 - cx) + (y + .5 - cy) < -n * .12)            # połysk na brzegu od światła
                ring = abs(d - .32) < .035 and (x * 7 + y * 3) % 3 == 0                 # jeden krąg od kropli
                m = PUDLH if (hl or ring) else PUDL
                pr.p(x, y, 0, m)
            elif d < 1.0:
                pr.p(x, y, 0, CAVEFD)                                           # mokry brzeg
    return pr


def kosci_zwierzat(state=None, frame=0):
    pr = P(1, 1, 8, seed=360)
    cx, cy = pr.cx, pr.cy
    # czaszka kozicy z rogami
    pr.s.ell((cx - 2, cy - 1, 1.5), (2.6, 1.8, 1.4), BONE)
    pr.f(cx - 5, cx - 3, cy - 2, cy, 0, 1, BONE)                             # pysk
    pr.p(cx - 5, cy - 1, 1, COAL)                                            # nozdrze
    pr.p(cx - 2, cy + 1, 2, COAL)                                            # oczodół
    for k in range(6):                                                       # rogi (zagięte do tyłu)
        pr.p(cx - 1 + k, cy - 2 - (k // 3), 3 + (1 if k < 3 else 0), URND)
        pr.p(cx - 1 + k, cy + (k // 3) - 1, 3 + (1 if k < 3 else 0), URND)
    # żebra i kręgosłup
    for k in range(5):
        x = cx + 1 + k
        pr.p(x, cy + 4, 0, BONE)
        pr.p(x, cy + 3, 1, BONE); pr.p(x, cy + 5, 1, BONE)
    pr.f(cx + 1, cx + 6, cy + 4, cy + 4, 1, 1, BONE)
    # piszczel i kości nietoperza (cienkie skrzydło)
    pr.f(cx - 6, cx - 1, cy + 5, cy + 5, 0, 0, BONE)
    for k in range(4):
        pr.p(cx + 3 + k, cy - 5 + k // 2, 0, BONE)
        pr.p(cx + 3 + k, cy - 6, 0, BONE)
    return pr


def skrzynia_gornika(state='closed', frame=0):
    pr = P(1, 1, 22, seed=370)
    cx, cy = pr.cx, pr.cy
    x0, x1, y0, y1 = cx - 6, cx + 5, cy - 4, cy + 4
    pr.f(x0, x1, y0, y1, 0, 7, PLANK)
    for z in (2, 5):
        pr.f(x0, x1, y1, y1, z, z, WOOD); pr.f(x1, x1, y0, y1, z, z, WOOD)   # szpary między deskami
    for x in (x0, x1):
        pr.f(x, x, y0, y1, 0, 7, WOOD)                                       # narożne listwy
    pr.f(x0, x0, y1, y1, 0, 7, WOOD); pr.f(x1, x1, y1, y1, 0, 7, WOOD)
    pr.f(x1 + 1, x1 + 1, cy - 1, cy, 4, 5, ROPE); pr.f(x0 - 1, x0 - 1, cy - 1, cy, 4, 5, ROPE)   # uchwyty z liny
    pr.p(cx - 3, y1, 3, COAL)                                                # wypalony znak (kółko) – bez liter
    pr.p(cx - 2, y1, 4, COAL); pr.p(cx - 1, y1, 3, COAL); pr.p(cx - 2, y1, 2, COAL)
    if state == 'open':
        pr.f(x0 + 1, x1 - 1, y0 + 1, y1 - 1, 4, 7, 0)
        pr.f(x0 + 1, x1 - 1, y0 + 1, y1 - 1, 3, 3, URND)
        for (x, y, m) in ((cx - 3, cy, RUST), (cx - 2, cy + 1, ORE), (cx + 1, cy - 1, RUST), (cx + 2, cy + 1, GOLDW),
                          (cx, cy + 2, GOLDW), (cx - 1, cy - 2, LEATHER), (cx, cy - 2, LEATHER)):
            pr.p(x, y, 4, m)
        pr.p(cx + 2, cy + 1, 5, GOLDW)
        pr.f(x0, x1, y0 - 2, y0 - 1, 8, 15, PLANK)                           # wieko odchylone
        pr.f(x0, x1, y0 - 2, y0 - 1, 11, 11, WOOD)
    else:
        pr.f(x0, x1, y0, y1, 8, 8, PLANK)
        pr.f(x0, x1, cy - 1, cy, 9, 9, WOOD)                                 # listwa wieka
        pr.f(x0 + 2, x0 + 2, y0, y1, 9, 9, WOOD); pr.f(x1 - 2, x1 - 2, y0, y1, 9, 9, WOOD)
    return pr


def szyb_w_dol(state=None, frame=0):
    """szyb w dnie jaskini: drewniana cembrowina, kołowrót z liną, drabina w głąb; podłoga na z = G"""
    Gz = 16
    pr = P(2, 2, Gz + 24, seed=380, ground=Gz)
    o = pr.o
    x0, x1, y0, y1 = o, o + 31, o, o + 31
    pr.f(x0, x1, y0, y1, 0, Gz - 1, ROCK)
    ix0, ix1, iy0, iy1 = x0 + 6, x1 - 6, y0 + 6, y1 - 6
    pr.f(ix0, ix1, iy0, iy1, 1, Gz - 1, 0)
    for z in range(0, Gz, 4):                                               # obudowa szybu (deski) na ściankach
        pr.f(ix0 - 1, ix0 - 1, iy0, iy1, z, z + 2, PLANK)
        pr.f(ix0, ix1, iy0 - 1, iy0 - 1, z, z + 2, PLANK)
    pr.f(ix0, ix1, iy0, iy1, 0, 0, OCULUS)                                  # ciemność
    for z in range(1, Gz, 2):                                               # drabina przy tylnej ściance
        pr.f(ix0 + 4, ix0 + 9, iy0, iy0, z, z, WOOD if z % 4 == 1 else 0)
    pr.f(ix0 + 4, ix0 + 4, iy0, iy0, 1, Gz + 3, WOOD); pr.f(ix0 + 9, ix0 + 9, iy0, iy0, 1, Gz + 3, WOOD)
    # cembrowina z belek wokół otworu
    for (a, b, c, d) in ((ix0 - 3, ix1 + 3, iy0 - 3, iy0 - 1), (ix0 - 3, ix1 + 3, iy1 + 1, iy1 + 3),
                         (ix0 - 3, ix0 - 1, iy0 - 3, iy1 + 3), (ix1 + 1, ix1 + 3, iy0 - 3, iy1 + 3)):
        pr.f(a, b, c, d, Gz, Gz + 1, WOOD)
    pr.f(ix0 - 3, ix1 + 3, iy1 + 2, iy1 + 2, Gz + 1, Gz + 1, PLANK)
    # kołowrót: dwa słupy w osi u, wałek z liną, korba
    for x in (ix0 - 2, ix1 + 2):
        pr.f(x, x + 1, (iy0 + iy1) // 2, (iy0 + iy1) // 2 + 1, Gz + 2, Gz + 16, WOOD)
    yc = (iy0 + iy1) // 2
    for x in range(ix0 - 1, ix1 + 2):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                if dy * dy + dz * dz <= 1:
                    pr.p(x, yc + dy, Gz + 14 + dz, WOOD if abs(x - (ix0 + ix1) // 2) > 4 else ROPE)
    pr.f(ix1 + 4, ix1 + 4, yc, yc, Gz + 14, Gz + 14, IRON); pr.f(ix1 + 4, ix1 + 4, yc, yc + 3, Gz + 11, Gz + 11, IRON)
    pr.f(ix1 + 4, ix1 + 4, yc, yc, Gz + 11, Gz + 13, IRON)
    for z in range(2, Gz + 14):                                              # lina w dół
        pr.p((ix0 + ix1) // 2, yc + 1, z, ROPE)
    pr.s.cyl((ix0 + ix1) / 2 + .5, yc + 1.5, 1.6, 4, 7, WOOD)               # wiadro na linie
    return pr


def drabina_linowa(state=None, frame=0):
    """drabina z liny i szczebli zwisająca z szybu w stropie, przy ścianie v−; zwój liny na ziemi"""
    pr = P(1, 1, 52, seed=390)
    cx, o = pr.cx, pr.o
    y = o + 2
    top = 50
    for z in range(0, top):
        sw = int(round(math.sin(z * .12) * .6))
        pr.p(cx - 3 + sw, y + (1 if z < 6 else 0), z, ROPE); pr.p(cx + 3 + sw, y + (1 if z < 6 else 0), z, ROPE)
        if z % 4 == 2:
            pr.f(cx - 3 + sw, cx + 3 + sw, y + (1 if z < 6 else 0), y + (1 if z < 6 else 0), z, z, WOOD)
    pr.f(cx - 5, cx + 5, o, y, top, top + 1, WOOD)                           # belka zaczepu w otworze stropu
    pr.f(cx - 4, cx + 4, o, o, top - 3, top - 1, OCULUS)                     # ciemny otwór szybu
    # zwój liny u stóp
    for a in np.linspace(0, 6.28 * 2, 60):
        r = 2.2 + a * .12
        pr.p(int(cx + 3 + r * math.cos(a)), int(y + 7 + r * math.sin(a) * .8), int(a // 6.28), ROPE)
    return pr


def tunel_kopalni(state=None, frame=0):
    """obudowany drewnem wylot chodnika w ścianie v−: odrzwia z belek, ciemny chodnik, tory wychodzące na zewnątrz"""
    pr = P(3, 1, 40, seed=400)
    o = pr.o
    xa, xb = o + 10, o + 37                                                  # światło otworu
    y = o
    # ciemny chodnik (głębia w murze) i obudowa
    pr.f(xa, xb, y, y + 1, 0, 26, OCULUS)
    pr.f(xa, xb, y + 2, y + 2, 0, 0, CAVEFD)
    for (xx) in (xa - 3, xb + 1):                                            # stojaki 3×3
        pr.f(xx, xx + 2, y, y + 3, 0, 29, WOOD)
        pr.f(xx, xx + 2, y + 3, y + 3, 0, 29, PLANK)
    pr.f(xa - 4, xb + 4, y, y + 3, 27, 30, WOOD)                             # stropnica
    pr.f(xa - 4, xb + 4, y + 3, y + 3, 28, 28, PLANK)
    for k in range(6):                                                       # zastrzały w narożach
        pr.p(xa + k, y + 2, 26 - k, WOOD); pr.p(xb - k, y + 2, 26 - k, WOOD)
    for x in range(xa + 2, xb - 1, 5):                                       # okładzina nad stropnicą
        pr.f(x, x + 3, y, y + 2, 31, 34, PLANK)
    for x in (xa + 3, xb - 3):                                               # klamry
        pr.p(x, y + 3, 28, IRON)
    # skalne obramienie (przejście w mur)
    rock_lump(pr, o + 4, y + 3, 0, 5, 3, 14, 401)
    rock_lump(pr, o + 43, y + 3, 0, 5, 3, 18, 402)
    # tory wychodzące z chodnika
    for yy in range(y + 1, y + 16):
        if (yy - y) % 4 == 1:
            pr.f(xa + 7, xa + 18, yy, yy, 0, 0, PLANK)
    for x in (xa + 9, xa + 16):
        pr.f(x, x, y + 1, y + 15, 1, 1, IRON)
    pr.s.cyl(xb - 3, y + 9, 1.8, 0, 4, WOOD)                                 # beczka/stempel obok
    return pr


PROPS = {
    'stalagmit_1': (lambda **k: stalagmit(var=1, **k), None, 1, 0, 1, True, [1, 1], 'mały stalagmit'),
    'stalagmit_2': (lambda **k: stalagmit(var=2, **k), None, 1, 0, 1, True, [1, 1], 'średni stalagmit z odrostem'),
    'stalagmit_3': (lambda **k: stalagmit(var=3, **k), None, 1, 0, 1, True, [1, 1], 'wysoki stalagmit'),
    'stalagmit_4': (lambda **k: stalagmit(var=4, **k), None, 1, 0, 1, True, [2, 2], 'grupa stalagmitów, najwyższy ok. 140 px'),
    'naciek_1': (lambda **k: naciek(var=1, **k), None, 1, 0, 1, True, [1, 1], 'kolumna naciekowa – górą poza kadr'),
    'naciek_2': (lambda **k: naciek(var=2, **k), None, 1, 0, 1, True, [1, 1], 'kolumna naciekowa z draperią'),
    'glaz_jaskinia_1': (lambda **k: glaz_jaskinia(var=1, **k), None, 1, 0, 1, True, [1, 1], 'głaz z mchem (przy wylocie)'),
    'glaz_jaskinia_2': (lambda **k: glaz_jaskinia(var=2, **k), None, 1, 0, 1, True, [2, 2], 'duży spękany głaz'),
    'glaz_jaskinia_3': (lambda **k: glaz_jaskinia(var=3, **k), None, 1, 0, 1, True, [1, 1], 'płaski kamień z odłamkami'),
    'krysztaly_1': (lambda **k: krysztaly(var=1, **k), None, 4, 4, 1, True, [1, 1], 'kryształy – pulsowanie rdzeni'),
    'krysztaly_2': (lambda **k: krysztaly(var=2, **k), None, 4, 4, 1, True, [1, 1], 'wysokie kryształy'),
    'krysztaly_3': (lambda **k: krysztaly(var=3, **k), None, 4, 4, 1, True, [1, 1], 'niska kępa kryształów'),
    'grzyby_swiecace_1': (lambda **k: grzyby_swiecace(var=1, **k), None, 4, 4, 1, False, [1, 1], 'grzyby turkusowe'),
    'grzyby_swiecace_2': (lambda **k: grzyby_swiecace(var=2, **k), None, 4, 4, 1, False, [1, 1], 'grzyby fioletowe'),
    'zyla_rudy_1': (lambda **k: zyla_rudy(var=1, **k), ['full', 'mined'], 1, 0, 2, True, [1, 1], 'wychodnia rudy przy ścianie'),
    'zyla_rudy_2': (lambda **k: zyla_rudy(var=2, **k), ['full', 'mined'], 1, 0, 2, True, [1, 1], 'wychodnia rudy (wyższa)'),
    'kladka_linowa': (kladka_linowa, None, 1, 0, 1, False, [1, 4], 'kładka wzdłuż v; kotwica na poziomie brzegu, pod deskami otchłań'),
    'tory_1': (lambda **k: tory(var=1, **k), None, 1, 0, 2, False, [1, 2], 'prosty odcinek; _2 wzdłuż u'),
    'tory_2': (lambda **k: tory(var=2, **k), None, 1, 0, 1, False, [1, 2], 'łuk: od +u w 1. kaflu do +v w 2. kaflu'),
    'wozek_gorniczy': (wozek_gorniczy, None, 1, 0, 1, True, [1, 1], 'wózek z rudą, jedzie wzdłuż u'),
    'oboz_gornika': (oboz_gornika, None, 1, 0, 1, True, [2, 2], 'legowisko, zgaszone ognisko, plecak, kilof'),
    'latarnia_gornika': (latarnia_gornika, None, 4, 6, 1, False, [1, 1], 'latarnia na haku'),
    'pajeczyna_jaskinia_1': (lambda **k: pajeczyna_jaskinia(var=1, **k), None, 1, 0, 1, True, [2, 1], 'gęsta sieć – zamyka przejście'),
    'pajeczyna_jaskinia_2': (lambda **k: pajeczyna_jaskinia(var=2, **k), None, 1, 0, 1, True, [2, 1], 'gęsta sieć z małym kokonem'),
    'kokon_1': (lambda **k: kokon(var=1, **k), None, 1, 0, 1, True, [1, 1], 'kokon stojący przy skale'),
    'kokon_2': (lambda **k: kokon(var=2, **k), None, 1, 0, 1, True, [1, 1], 'kokon leżący'),
    'kaluza_1': (lambda **k: kaluza(var=1, **k), None, 1, 0, 1, False, [1, 1], 'kałuża'),
    'kaluza_2': (lambda **k: kaluza(var=2, **k), None, 1, 0, 1, False, [2, 2], 'duża kałuża'),
    'kosci_zwierzat': (kosci_zwierzat, None, 1, 0, 1, False, [1, 1], 'czaszka kozicy, żebra, kości nietoperza'),
    'skrzynia_gornika': (skrzynia_gornika, ['closed', 'open'], 1, 0, 1, True, [1, 1], 'drewniana skrzynia'),
    # nowe (poza SPEC C)
    'szyb_w_dol': (szyb_w_dol, None, 1, 0, 1, False, [2, 2], 'szyb z kołowrotem; kotwica na poziomie dna'),
    'drabina_linowa': (drabina_linowa, None, 1, 0, 1, False, [1, 1], 'drabina z szybu w stropie, przy ścianie v-'),
    'tunel_kopalni': (tunel_kopalni, None, 1, 0, 2, False, [3, 1], 'wylot chodnika w ścianie; _2 w ścianie u-'),
}

if __name__ == '__main__':
    names = sys.argv[1:] or list(PROPS)
    for n in names:
        js = PG.build(n, ROOT, PROPS)
        print(n, js['anchors'], flush=True)
