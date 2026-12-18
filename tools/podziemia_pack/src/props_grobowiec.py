"""Glastemia „Podziemia” – faza 3, partia 1: obiekty grobowca (SPEC C) + nowe obiekty grobowca.

Każdy obiekt to model wokselowy (src/engine, BAKE_GLOW=False) renderowany do pixel artu 2:1:
1 kafel = 16×16 wokseli = 64×32 px, 1 woksel w pionie = 2 px, wysoka ściana gry = 36 wokseli (72 px).
Front obiektu patrzy w +v (widok _1). Widok _2 (dla obiektów stawianych przy ścianie u-, "dir": 2 w planach)
to ten sam model obrócony o 90° (front w +u), nie odbicie.

Wynik: props/{nazwa}/{nazwa}_1.png (lub {nazwa}_{stan}_1.png), opcjonalnie _2, {nazwa}.json
       (anchors = punkt na ziemi pod środkiem podstawy, osobno dla każdego widoku; klatki animacji obok siebie).
Uruchomienie: python3 props_grobowiec.py [nazwa ...]
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import widoki as W                                  # noqa: E402
from widoki import E                                # noqa: E402
from engine import (STONE, PLINTH, PILLAR, IRON, BONE, WOOD, PLANK, ROPE, FLAME, WAX, POST, COAL, GOLDW,  # noqa: E402
                    GATE_X, OCULUS, MOSS, EMBER, LEATHER)
from widoki import RELIEF, RELBG, SLABD, WFALL, WFALL2, WFOAM, WSLAB, DUSTM          # noqa: E402

ROOT = os.path.dirname(HERE)
E.BAKE_GLOW = False

# nowe materiały partii
CLOTH, URNC, WEB, URND, SOOT, FLAMEB = 141, 142, 143, 144, 145, 146
E.PAL.update({
    CLOTH: [(176, 166, 146), (166, 156, 136), (184, 174, 154)],     # stary całun
    URNC:  [(146, 100, 76), (136, 92, 70), (154, 108, 82)],         # wypalana glina
    WEB:   [(214, 214, 222), (204, 204, 214), (222, 222, 228)],     # pajęczyna (cienka nić)
    URND:  [(112, 74, 58), (104, 68, 54), (120, 80, 62)],           # glina w cieniu / wnętrze
    SOOT:  [(58, 52, 56), (52, 46, 50), (64, 58, 62)],              # okopcenie
    FLAMEB: [(255, 214, 120), (255, 200, 100), (255, 226, 150)],    # pełny woksel płomienia świecy
})
E.EMISSIVE.append(FLAMEB)
E.THIN = list(E.THIN) + [WEB]


class P:
    """kontener modelu jednego obiektu: siatka z marginesem, podstawa [w, d] kafli zaczyna się w (o, o)"""
    def __init__(self, w, d, zmax, seed=1, ground=0):
        self.w, self.d, self.o, self.ground = w, d, 4, ground
        n = max(w, d) * 16 + 8
        self.s = W.S(n, zmax, seed=seed)
        self.r = self.s.r

    # skróty
    def f(self, *a):
        self.s.fill(*a)

    def p(self, *a):
        self.s.put(*a)

    @property
    def cx(self):
        return self.o + self.w * 8

    @property
    def cy(self):
        return self.o + self.d * 8


# ======================================================================= pomocnicze kształty
def flame(pr, x, y, z, frame, big=False, seed=0):
    """płomień świecy/pochodni; kształt zmienia się z klatką (bez poświaty – światło robi kod)"""
    rs = np.random.RandomState(seed * 31 + frame * 7 + 3)
    if not big:
        h = [2, 3, 2, 3, 2, 1][frame % 6] if frame >= 0 else 2
        for k in range(h + 1):
            pr.p(x, y, z + k, FLAMEB if k == 0 else FLAME)
        if frame % 2 and h >= 2:
            pr.p(x + (1 if rs.rand() < .5 else 0), y + (0 if rs.rand() < .5 else 1), z + h - 1, FLAME)
        return
    # pochodnia: rdzeń z żaru i języki ognia
    hs = [7, 8, 6, 9, 7, 8][frame % 6]
    lean = [0, 1, 0, -1, 1, 0][frame % 6]
    for k in range(hs):
        r = 1.6 * (1 - k / hs) + .3
        cxk = x + lean * (k / hs) * 1.5
        for dx in range(-2, 3):
            for dy in range(-2, 3):
                if dx * dx + dy * dy <= r * r + .2:
                    m = EMBER if (k < 2 and dx * dx + dy * dy <= 1) else FLAME
                    if k >= hs - 2 and rs.rand() < .4:
                        continue
                    pr.p(int(round(cxk + dx)), y + dy, z + k, m)
    for _ in range(2):                                          # iskra nad płomieniem
        if rs.rand() < .6:
            pr.p(x + rs.randint(-1, 2), y + rs.randint(-1, 2), z + hs + rs.randint(1, 3), FLAME)


def skull(pr, x, y, z, face='y'):
    """mała czaszka (ok. 5×4×4 wokseli), oczodoły na froncie"""
    pr.s.ell((x + .5, y + .5, z + 2), (2.4, 2.1, 2.2), BONE)
    pr.f(x - 1, x + 1, y - 1, y + 1, z, z, BONE)                     # żuchwa
    if face == 'y':
        pr.p(x - 1, y + 2, z + 2, COAL); pr.p(x + 1, y + 2, z + 2, COAL); pr.p(x, y + 2, z + 1, URND)
    else:
        pr.p(x + 2, y - 1, z + 2, COAL); pr.p(x + 2, y + 1, z + 2, COAL); pr.p(x + 2, y, z + 1, URND)


def bone_x(pr, x0, x1, y, z):
    pr.f(x0, x1, y, y, z, z, BONE)
    pr.f(x0, x0, y - 1, y + 1, z, z + 1, BONE); pr.f(x1, x1, y - 1, y + 1, z, z + 1, BONE)


def urn_shape(pr, cx, cy, z0, h, rmax, mat, profile='amfora', neck=True, broken=None):
    for k in range(h):
        t = k / max(1, h - 1)
        if profile == 'amfora':
            r = rmax * (0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.25)))
            if t > 0.8:
                r = rmax * 0.38
        else:                                                  # waza: szeroka u góry
            r = rmax * (0.5 + 0.5 * t ** .7)
            if t < .12:
                r = rmax * .55
        if broken is not None and k >= broken:
            break
        m = mat
        if profile == 'amfora' and abs(t - 0.45) < 0.07:
            m = URND                                           # ciemny pas zdobienia
        pr.s.cyl(cx, cy, r, z0 + k, z0 + k, m)
    if broken is None:
        pr.s.cyl(cx, cy, rmax * .5, z0 + h, z0 + h, URND if mat == URNC else PLINTH)


# ======================================================================= obiekty
def schody_w_dol(state=None, frame=0):
    """kamienne schody z krypty: wznoszą się ku tylnej ścianie (v−) i znikają w ciemnym portalu; ściany po bokach"""
    pr = P(2, 3, 50, seed=11)
    o, W_, D = pr.o, 32, 48
    steps = 10
    for i in range(steps):                                     # stopnie: najniższy z przodu (+v)
        y1 = o + D - 1 - i * 4
        y0 = y1 - 3
        zt = 1 + i * 3
        pr.f(o + 4, o + W_ - 5, max(o, y0), y1, 0, zt, STONE)
        pr.f(o + 4, o + W_ - 5, y0, y0, zt, zt, PLINTH)        # krawędź stopnia
        for x in range(o + 4, o + W_ - 4):
            if pr.r.random() < .08:
                pr.p(x, y1, zt, SLABD)                         # wyszczerbienia
    # boczne ściany (policzki) – rosną razem ze stopniami
    for i in range(steps):
        y1 = o + D - 1 - i * 4
        zt = 6 + i * 3
        for x0 in (o, o + W_ - 4):
            pr.f(x0, x0 + 3, max(o, y1 - 3), y1, 0, min(zt, 40), STONE)
            pr.f(x0, x0 + 3, max(o, y1 - 3), y1, min(zt, 40) + 1, min(zt, 40) + 1, PLINTH)
    # portal w tylnej ścianie: ościeża + nadproże, w środku ciemność (bez czerni: OCULUS)
    pr.f(o, o + 3, o, o + 3, 0, 44, STONE); pr.f(o + W_ - 4, o + W_ - 1, o, o + 3, 0, 44, STONE)
    pr.f(o, o + W_ - 1, o, o + 3, 40, 46, STONE)
    pr.f(o - 1, o + W_, o + 3, o + 4, 45, 46, PLINTH)
    pr.f(o + 4, o + W_ - 5, o, o + 1, 31, 39, OCULUS)
    for x in range(o + 6, o + W_ - 6, 4):                     # łuk z klińców nad przejściem (proste bloki)
        pr.p(x, o + 4, 40, PLINTH)
    # mech i kurz na najniższych stopniach
    for _ in range(14):
        x = pr.r.integers(o + 4, o + W_ - 4); y = pr.r.integers(o + D - 8, o + D)
        pr.p(x, y, 2 if y > o + D - 4 else 4, MOSS if pr.r.random() < .4 else DUSTM)
    return pr


def posag_straznika(state=None, frame=0, var=1):
    pr = P(1, 1, 52, seed=20 + var)
    cx, cy = pr.cx, pr.cy
    # cokół
    pr.f(cx - 6, cx + 5, cy - 6, cy + 5, 0, 1, PLINTH)
    pr.f(cx - 5, cx + 4, cy - 5, cy + 4, 2, 5, STONE)
    pr.f(cx - 6, cx + 5, cy - 6, cy + 5, 6, 6, PLINTH)
    z = 7
    # nogi i nagolenniki
    for dx in (-3, 1):
        pr.f(cx + dx, cx + dx + 2, cy - 2, cy + 1, z, z + 11, PILLAR)
        pr.f(cx + dx, cx + dx + 2, cy - 2, cy + 2, z, z + 1, STONE)      # stopy
    # tunika / kolczuga (rozszerzona ku dołowi)
    for k in range(8):
        r = 4.6 - k * .15
        pr.s.ell((cx, cy, z + 11 + k), (r, 3.2, .6), STONE if k % 3 else PILLAR)
    # tors i napierśnik
    pr.s.ell((cx, cy, z + 23), (4.4, 3.0, 5.0), PILLAR)
    pr.f(cx - 3, cx + 2, cy + 2, cy + 2, z + 21, z + 26, STONE)           # krawędź napierśnika
    pr.f(cx - 5, cx + 4, cy - 2, cy + 1, z + 26, z + 28, PILLAR)          # naramienniki
    pr.p(cx - 5, cy - 1, z + 29, STONE); pr.p(cx + 4, cy - 1, z + 29, STONE)
    # ręce zgięte do przodu, dłonie na głowicy miecza
    for dx in (-5, 4):
        pr.f(cx + dx, cx + dx, cy - 1, cy + 1, z + 19, z + 26, PILLAR)
        pr.f(cx + dx // 3, cx + dx // 3, cy + 2, cy + 3, z + 18, z + 20, PILLAR)
    pr.f(cx - 2, cx + 1, cy + 3, cy + 4, z + 18, z + 20, PILLAR)           # dłonie
    # miecz ostrzem w dół, przed postacią
    pr.f(cx - 1, cx, cy + 5, cy + 5, z + 1, z + 17, PILLAR)                # głownia
    pr.f(cx - 3, cx + 2, cy + 5, cy + 5, z + 17, z + 17, STONE)            # jelec
    pr.f(cx - 1, cx, cy + 5, cy + 5, z + 18, z + 21, STONE)                # rękojeść
    pr.p(cx - 1, cy + 5, z + 22, PILLAR)
    # tarcza na plecach (krawędź widać zza ramienia)
    pr.f(cx - 4, cx + 3, cy - 4, cy - 3, z + 12, z + 25, PLINTH)
    if var == 1:
        # głowa w hełmie z przyłbicą i grzebieniem
        pr.s.ell((cx, cy, z + 33), (2.8, 2.8, 3.4), PILLAR)
        pr.f(cx - 2, cx + 1, cy + 2, cy + 2, z + 32, z + 32, OCULUS)        # szczelina przyłbicy
        pr.f(cx - 1, cx, cy - 2, cy + 1, z + 37, z + 38, STONE)             # grzebień
        pr.f(cx - 1, cx, cy - 1, cy + 1, z + 30, z + 30, STONE)             # szyja/kołnierz
    else:
        # bez głowy: odłupany kark, ukruszone ramię, odłamki na cokole
        pr.f(cx - 1, cx, cy - 1, cy, z + 29, z + 29, STONE)
        pr.f(cx + 3, cx + 5, cy - 2, cy + 1, z + 26, z + 29, 0)
        pr.f(cx + 4, cx + 4, cy - 1, cy + 1, z + 19, z + 23, 0)             # brak przedramienia
        pr.s.ell((cx + 4.5, cy + 4.5, 7.8), (1.6, 1.4, 1.0), PILLAR)        # kawałek ramienia na cokole
        pr.p(cx - 5, cy + 5, 7, STONE); pr.p(cx + 6, cy + 3, 0, PILLAR); pr.p(cx - 7, cy + 6, 0, STONE)
        for _ in range(10):                                                 # pęknięcia
            x, zz = pr.r.integers(cx - 4, cx + 4), pr.r.integers(z + 12, z + 27)
            pr.p(x, cy + 3, zz, SLABD)
    # kurz i mech u stóp
    for _ in range(10):
        x, y = pr.r.integers(cx - 5, cx + 5), pr.r.integers(cy - 5, cy + 5)
        pr.p(x, y, 7, DUSTM if pr.r.random() < .7 else MOSS)
    return pr


def kolumna(state=None, frame=0, var=1):
    pr = P(1, 1, 86, seed=30 + var)
    cx, cy = pr.cx, pr.cy
    s = pr.s
    pr.f(cx - 6, cx + 5, cy - 6, cy + 5, 0, 1, PLINTH)
    pr.f(cx - 5, cx + 4, cy - 5, cy + 4, 2, 4, STONE)
    top = 78 if var == 1 else 30
    fl = lambda x, y, z: PILLAR if (math.atan2(y + .5 - cy, x + .5 - cx) * 4 / math.pi) % 1 > 0.25 else STONE
    s.cyl(cx, cy, 3.4, 5, top, PILLAR, fn=fl)
    if var == 1:
        pr.f(cx - 5, cx + 4, cy - 5, cy + 4, top + 1, top + 3, STONE)
        pr.f(cx - 6, cx + 5, cy - 6, cy + 5, top + 4, top + 6, PLINTH)       # głowica (dalej strop, poza kadrem)
        for _ in range(6):
            x, z = pr.r.integers(cx - 3, cx + 3), pr.r.integers(10, 70)
            pr.p(x, cy + 3, z, SLABD)
        # pajęczyna między kolumną a niczym? – nie; mech nisko
        for _ in range(8):
            a = pr.r.random() * 6.28
            pr.p(int(cx + 3.6 * math.cos(a)), int(cy + 3.6 * math.sin(a)), int(pr.r.integers(5, 8)), MOSS)
    else:
        # nierówny przełom
        for x in range(cx - 4, cx + 4):
            for y in range(cy - 4, cy + 4):
                if math.hypot(x + .5 - cx, y + .5 - cy) <= 3.4:
                    h = int(2.5 * math.sin(x * 1.7 + y * .9) + 2)
                    for z in range(top + 1, top + 1 + max(0, h)):
                        pr.p(x, y, z, fl(x, y, z))
        # leżący odłam bębna kolumny (wzdłuż +u) i drobne kawałki
        for x in range(cx - 1, cx + 9):
            for y in range(cy + 1, cy + 8):
                for z in range(0, 8):
                    if math.hypot(y + .5 - (cy + 4.5), z + .5 - 3.5) <= 3.3:
                        pr.p(x, y, z, PILLAR if (y + z) % 3 else STONE)
        for (x, y) in ((cx - 6, cy + 6), (cx + 5, cy - 6), (cx - 3, cy + 7)):
            pr.p(x, y, 0, PILLAR)
    return pr


def sarkofag(state=None, frame=0, var=1):
    pr = P(1, 2, 30, seed=40 + var)
    o = pr.o
    x0, x1, y0, y1 = o + 2, o + 12, o + 2, o + 29
    pr.f(x0 - 1, x1 + 1, y0 - 1, y1 + 1, 0, 1, PLINTH)                     # stopień
    pr.f(x0, x1, y0, y1, 2, 10, STONE)
    for (x, y) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        pr.f(x, x, y, y, 2, 11, PILLAR)                                     # narożne listwy
    # znaki geometryczne na boku +u (romby) – nie litery
    for y in range(y0 + 4, y1 - 3, 6):
        pr.p(x1 + 1, y + 1, 7, RELIEF); pr.p(x1 + 1, y, 6, RELIEF); pr.p(x1 + 1, y + 2, 6, RELIEF); pr.p(x1 + 1, y + 1, 5, RELIEF)
    for x in range(x0 + 3, x1 - 1, 5):                                      # i na czole (+v)
        pr.p(x, y1 + 1, 7, RELIEF); pr.p(x + 1, y1 + 1, 6, RELIEF); pr.p(x - 1, y1 + 1, 6, RELIEF); pr.p(x, y1 + 1, 5, RELIEF)
    if var == 1:
        pr.f(x0 - 1, x1 + 1, y0 - 1, y1 + 1, 11, 12, PLINTH)                # wieko z daszkiem
        pr.f(x0 + 1, x1 - 1, y0 + 1, y1 - 1, 13, 13, PLINTH)
        pr.f(x0 + 4, x1 - 4, y0 + 2, y1 - 2, 14, 14, STONE)
        for _ in range(12):
            pr.p(pr.r.integers(x0, x1), pr.r.integers(y0, y1), 14, DUSTM)
    elif var == 2:
        # otwarty i pusty: wieko podniesione i oparte o bok, wnętrze ciemne
        pr.f(x0 + 2, x1 - 2, y0 + 2, y1 - 2, 4, 10, 0)
        pr.f(x0 + 2, x1 - 2, y0 + 2, y1 - 2, 3, 3, URND)                    # dno (kurz)
        for k in range(10):                                                 # wieko ukośnie na krawędzi +u
            pr.f(x1 + 1 + k // 4, x1 + 1 + k // 4, y0 + 1, y1 - 1, 12 - k, 12 - k, PLINTH)
        pr.p(x0 + 4, y0 + 6, 4, BONE)                                       # pojedyncza kostka
    else:
        # wieko zsunięte na ziemię i pęknięte, sarkofag zamknięty tylko w połowie
        pr.f(x0 - 1, x1 + 1, y0 - 1, y0 + 12, 11, 12, PLINTH)
        pr.f(x0 + 2, x1 - 2, y0 + 13, y1 - 2, 4, 10, 0)
        pr.f(x0 + 2, x1 - 2, y0 + 13, y1 - 2, 3, 3, URND)
        pr.f(x1 + 2, x1 + 3, y0 + 14, y1, 0, 1, PLINTH)                     # odłam wieka na posadzce
        pr.f(x1 + 2, x1 + 3, y0 + 14, y0 + 15, 2, 2, PLINTH)
        for y in range(y0 + 14, y1 + 1, 5):
            pr.p(x1 + 2, y, 2, SLABD)
    return pr


def sarkofag_pana(state='closed', frame=0):
    pr = P(2, 3, 34, seed=50)
    o = pr.o
    x0, y0 = o, o
    pr.f(x0, x0 + 31, y0, y0 + 47, 0, 1, PLINTH)                           # dolny stopień
    pr.f(x0 + 2, x0 + 29, y0 + 2, y0 + 45, 2, 3, PLINTH)                   # cokół
    pr.f(x0 + 2, x0 + 29, y0 + 2, y0 + 45, 4, 4, STONE)
    bx0, bx1, by0, by1 = x0 + 7, x0 + 24, y0 + 7, y0 + 40
    pr.f(bx0, bx1, by0, by1, 5, 15, STONE)
    for (x, y) in ((bx0 - 1, by0 - 1), (bx1, by0 - 1), (bx0 - 1, by1), (bx1, by1)):
        pr.f(x, x + 1, y, y + 1, 5, 17, PILLAR)                            # narożne kolumienki
    # fryz z rombów na bokach
    for y in range(by0 + 3, by1 - 2, 5):
        pr.p(bx1 + 1, y, 10, RELIEF); pr.p(bx1 + 1, y + 1, 11, RELIEF); pr.p(bx1 + 1, y + 2, 10, RELIEF); pr.p(bx1 + 1, y + 1, 9, RELIEF)
    for x in range(bx0 + 3, bx1 - 2, 5):
        pr.p(x, by1 + 1, 10, RELIEF); pr.p(x + 1, by1 + 1, 11, RELIEF); pr.p(x + 2, by1 + 1, 10, RELIEF); pr.p(x + 1, by1 + 1, 9, RELIEF)
    pr.f(bx0, bx1, by0, by1, 6, 6, PLINTH)                                 # listwa przy dole
    cx = (bx0 + bx1) / 2
    if state == 'open':
        pr.f(bx0 + 2, bx1 - 2, by0 + 2, by1 - 2, 7, 15, 0)
        pr.f(bx0 + 2, bx1 - 2, by0 + 2, by1 - 2, 6, 6, URND)
        # wieko odsunięte w bok (+u), oparte ukośnie o cokół
        for k in range(12):
            pr.f(bx1 + 1 + k // 3, bx1 + 2 + k // 3, by0 + 1, by1 - 1, 17 - k, 17 - k, PLINTH)
        # wizerunek na wieku – leży teraz ukośnie, widać krawędź
        pr.f(bx1 + 2, bx1 + 2, by0 + 6, by1 - 6, 15, 15, RELIEF)
    else:
        pr.f(bx0 - 1, bx1 + 1, by0 - 1, by1 + 1, 16, 17, PLINTH)          # wieko
        pr.s.ell((cx, by0 + 5, 19), (3.0, 2.6, 1.8), RELIEF)                # głowa w hełmie
        pr.f(int(cx - 4), int(cx + 3), by0 + 8, by0 + 22, 18, 18, RELIEF)   # tułów
        pr.f(int(cx - 5), int(cx + 4), by0 + 8, by0 + 9, 18, 19, RELIEF)    # ramiona
        pr.f(int(cx - 3), int(cx + 2), by0 + 23, by1 - 4, 18, 18, RELIEF)   # nogi
        pr.f(int(cx - 1), int(cx), by0 + 10, by1 - 6, 19, 19, PILLAR)       # miecz na piersi
        pr.f(int(cx - 3), int(cx + 2), by0 + 13, by0 + 13, 19, 19, PILLAR)  # jelec
        pr.f(int(cx - 2), int(cx + 1), by1 - 3, by1 - 2, 18, 19, RELIEF)    # stopy
    # kurz w rogach cokołu
    for _ in range(16):
        pr.p(pr.r.integers(x0 + 2, x0 + 30), pr.r.integers(y0 + 2, y0 + 46), 5, DUSTM)
    return pr


def nisza_kosci(state=None, frame=0, var=1):
    """fragment ściany ossuarium: blok kamienia przy ścianie (v−) z wnękami pełnymi kości i czaszek"""
    pr = P(2, 1, 44, seed=60 + var)
    o = pr.o
    x0, x1, y0, y1 = o, o + 31, o, o + 7
    pr.f(x0, x1, y0, y1, 0, 35, STONE)
    pr.f(x0, x1, y1 - 1, y1, 0, 2, PLINTH)                                  # cokół
    pr.f(x0 - 1, x1 + 1, y0, y1 + 1, 35, 36, PLINTH)                        # gzyms (na wysokości ściany gry)
    # fugi bloków
    for z in (9, 18, 27):
        pr.f(x0, x1, y1, y1, z, z, SLABD)
    for z0, z1 in ((0, 8), (10, 17), (19, 26), (28, 34)):
        off = 4 if (z0 // 9) % 2 else 0
        for x in range(x0 + 6 + off, x1, 12):
            pr.f(x, x, y1, y1, z0, z1, SLABD)
    niches = ([(x0 + 3, x0 + 14, 5, 16), (x0 + 17, x0 + 28, 5, 16), (x0 + 3, x0 + 14, 20, 31), (x0 + 17, x0 + 28, 20, 31)]
              if var == 1 else
              [(x0 + 3, x0 + 9, 5, 13), (x0 + 12, x0 + 19, 5, 13), (x0 + 22, x0 + 28, 5, 13),
               (x0 + 3, x0 + 9, 17, 25), (x0 + 12, x0 + 19, 17, 25), (x0 + 22, x0 + 28, 17, 25)])
    for i, (a, b, z0, z1) in enumerate(niches):
        pr.f(a, b, y0 + 2, y1, z0, z1, 0)                                  # wnęka
        pr.f(a, b, y0 + 2, y0 + 2, z0, z1, URND if False else OCULUS)       # ciemne tło
        pr.f(a - 1, b + 1, y1, y1, z0 - 1, z0 - 1, PLINTH)                  # parapet
        cxn = (a + b) // 2
        if var == 1:
            # stos piszczeli (wzdłuż u) i czaszki na nich
            for k in range(3):
                bone_x(pr, a + 1, b - 1, y1 - 2 - (k % 2), z0 + k)
            skull(pr, a + 2, y1 - 3, z0 + 3)
            if i % 2 == 0:
                skull(pr, b - 2, y1 - 3, z0 + 3)
            else:
                urn_shape(pr, b - 2, y1 - 3, z0, 6, 2.2, URNC)
        else:
            # rzędy czaszek i urna w środkowej
            if i in (1, 4):
                urn_shape(pr, cxn + .5, y1 - 3, z0, 7, 2.6, URNC)
            else:
                bone_x(pr, a + 1, b - 1, y1 - 2, z0)
                skull(pr, cxn, y1 - 3, z0 + 1)
    # zacieki i kurz
    for _ in range(6):
        x = pr.r.integers(x0, x1)
        for z in range(pr.r.integers(10, 30), 0, -1):
            if pr.s.G[x, y1, z] == STONE and pr.r.random() < .85:
                pr.p(x, y1, z, SLABD)
            else:
                break
    return pr


def urna(state=None, frame=0, var=1):
    pr = P(1, 1, 24, seed=70 + var)
    cx, cy = pr.cx + .0, pr.cy + .0
    if var == 1:
        urn_shape(pr, cx, cy, 0, 12, 4.2, URNC, 'amfora')
        pr.f(int(cx) - 5, int(cx) - 5, int(cy) - 1, int(cy), 7, 10, URNC)   # ucha
        pr.f(int(cx) + 4, int(cx) + 4, int(cy) - 1, int(cy), 7, 10, URNC)
    elif var == 2:
        urn_shape(pr, cx, cy, 0, 13, 4.4, STONE, 'waza')
        pr.s.cyl(cx, cy, 4.8, 13, 13, PLINTH)                               # pokrywa
        pr.s.cyl(cx, cy, 1.4, 14, 15, PILLAR)
        for a in range(0, 360, 45):                                         # pas rombów
            x = cx + 4.6 * math.cos(math.radians(a)); y = cy + 4.6 * math.sin(math.radians(a))
            pr.p(int(x), int(y), 8, RELIEF)
    else:
        # rozbita: dolna połowa, skorupy dookoła, rozsypany popiół
        urn_shape(pr, cx, cy, 0, 12, 4.2, URNC, 'amfora', broken=5)
        for k in range(8):
            a = k * 0.8 + .3
            r = 4 + (k % 3) * 1.3
            x, y = int(cx + r * math.cos(a)), int(cy + r * math.sin(a))
            pr.f(x, x + (k % 2), y, y, 0, 0, URNC if k % 3 else URND)
            if k % 3 == 0:
                pr.p(x, y, 1, URNC)
        for _ in range(10):
            pr.p(int(cx + pr.r.normal(0, 2.4)), int(cy + 3 + abs(pr.r.normal(0, 2))), 0, DUSTM)
        # jeden jagged rant
        for k in range(0, 360, 40):
            x = cx + 3.6 * math.cos(math.radians(k)); y = cy + 3.6 * math.sin(math.radians(k))
            pr.p(int(x), int(y), 5 + (k // 40) % 2, URNC)
    return pr


def kandelabr(state=None, frame=0):
    pr = P(1, 1, 40, seed=80)
    cx, cy = pr.cx, pr.cy
    # trójnóg
    for a in (90, 210, 330):
        for k in range(5):
            x = cx + (5 - k) * math.cos(math.radians(a)) * .9
            y = cy + (5 - k) * math.sin(math.radians(a)) * .9
            pr.p(int(x), int(y), k // 2, IRON)
    pr.f(cx - 1, cx, cy - 1, cy, 0, 2, IRON)
    pr.f(cx - 1, cx, cy - 1, cy, 3, 24, IRON)                               # trzon
    pr.f(cx - 2, cx + 1, cy - 2, cy + 1, 12, 12, IRON)                      # pierścień
    pr.f(cx - 6, cx + 5, cy - 1, cy, 24, 24, IRON)                          # poprzeczka
    for dx in (-6, 0, 5):
        x = cx + dx
        pr.f(x - 1, x, cy - 1, cy, 25, 25, IRON)                            # miseczki
        pr.f(x, x, cy, cy, 26, 28 + (2 if dx == 0 else 0), WAX)             # świece (środkowa wyższa)
        pr.p(x - 1, cy, 25, WAX)                                            # zaciek wosku
        top = 29 + (2 if dx == 0 else 0)
        flame(pr, x, cy, top, frame + (dx + 6), seed=dx + 6)
    return pr


def pochodnia_scienna(state=None, frame=0):
    """pochodnia w uchwycie przy ścianie v− (plecy do ściany); osmalony ślad na ścianie robi gra? – nie: daję
    tylko uchwyt i pochodnię, ściana jest z materiału"""
    pr = P(1, 1, 44, seed=90)
    cx, o = pr.cx, pr.o
    y = o
    pr.f(cx - 2, cx + 1, y, y, 20, 25, IRON)                                # płytka uchwytu na ścianie
    pr.p(cx - 1, y, 26, IRON); pr.p(cx, y, 19, IRON)
    pr.f(cx - 1, cx, y + 1, y + 2, 22, 22, IRON)                            # ramię
    pr.f(cx - 1, cx, y + 3, y + 3, 21, 24, IRON)                            # obejma
    for k in range(9):                                                      # drzewce pochylone od ściany
        pr.p(cx - 1 + (k % 2 == 0 and 0 or 0), y + 3 + k // 5, 17 + k, WOOD)
    pr.f(cx - 2, cx + 1, y + 3, y + 5, 26, 28, LEATHER)                     # owinięta głownia
    pr.f(cx - 2, cx + 1, y + 3, y + 5, 28, 28, SOOT)
    flame(pr, cx - 1, y + 4, 29, frame, big=True, seed=4)
    return pr


def pajeczyna_rog(state=None, frame=0, var=1):
    """_1: sieć rozpięta w narożniku (ściany u− i v−); _2: sieć zwisająca z tylnej ściany v−"""
    pr = P(1, 1, 46, seed=100 + var)
    o = pr.o
    th = WEB
    pts = []
    if var == 1:
        # płaszczyzna ukośna x+y = c, od narożnika (o, o)
        c0 = 11
        hub = (o + 3, o + 3, 33)
        anchors = [(o, o + c0, 38), (o, o + c0, 26), (o + c0, o, 38), (o + c0, o, 26), (o, o + 6, 42), (o + 6, o, 42),
                   (o, o + 3, 20), (o + 3, o, 20)]
    else:
        hub = (o + 8, o + 1, 30)
        anchors = [(o + 1, o, 40), (o + 15, o, 40), (o + 1, o, 24), (o + 15, o, 24), (o + 8, o, 42), (o + 4, o + 2, 18),
                   (o + 13, o + 2, 19)]
    for a in anchors:
        n = 18
        for k in range(n + 1):
            t = k / n
            x = hub[0] + (a[0] - hub[0]) * t; y = hub[1] + (a[1] - hub[1]) * t; z = hub[2] + (a[2] - hub[2]) * t
            pr.p(int(round(x)), int(round(y)), int(round(z)), th)
            pts.append((x, y, z))
    # nici poprzeczne (spirala) między sąsiednimi szprychami
    order = anchors
    for ring in (.35, .6, .85):
        for i in range(len(order)):
            a, b = order[i], order[(i + 1) % len(order)]
            pa = [hub[j] + (a[j] - hub[j]) * ring for j in range(3)]
            pb = [hub[j] + (b[j] - hub[j]) * ring for j in range(3)]
            sag = 1.2
            for k in range(9):
                t = k / 8
                x = pa[0] + (pb[0] - pa[0]) * t; y = pa[1] + (pb[1] - pa[1]) * t
                z = pa[2] + (pb[2] - pa[2]) * t - sag * math.sin(math.pi * t)
                if pr.r.random() < .85:
                    pr.p(int(round(x)), int(round(y)), int(round(z)), th)
    # dla wersji _1 brak rozdarć; dla _2 rozdarcie i zwisająca nitka
    if var == 2:
        for z in range(12, 20):
            pr.p(o + 4, o + 2, z, th)
    return pr


def gruz(state=None, frame=0, var=1):
    w, d = {1: (1, 1), 2: (2, 2), 3: (3, 2)}[var]
    hmax = {1: 9, 2: 14, 3: 20}[var]
    pr = P(w, d, hmax + 14, seed=110 + var)
    o = pr.o
    W_, D = w * 16, d * 16
    rs = pr.r
    hm = np.zeros((W_, D))
    # wysokość usypiska: kopiec z szumem
    for x in range(W_):
        for y in range(D):
            nx, ny = (x + .5) / W_ * 2 - 1, (y + .5) / D * 2 - 1
            hm[x, y] = max(0, 1 - (nx * nx + ny * ny) ** .8) * hmax
    nz = E.value_noise(64, 8, 110 + var)[:W_, :D]
    hm = np.clip(hm * (0.75 + nz * .5), 0, None)
    for x in range(W_):
        for y in range(D):
            h = int(hm[x, y])
            for z in range(h):
                pr.p(o + x, o + y, z, PLINTH if (x * 7 + y * 3 + z) % 5 == 0 else STONE)
            if h > 0 and rs.random() < .08:
                pr.p(o + x, o + y, h, DUSTM)
    # duże bloki stropu (prostopadłościany, część pochylona schodkowo)
    nb = {1: 2, 2: 4, 3: 7}[var]
    for i in range(nb):
        bw, bd, bh = rs.integers(4, 9), rs.integers(4, 8), rs.integers(3, 6)
        x = rs.integers(1, max(2, W_ - bw - 1)); y = rs.integers(1, max(2, D - bd - 1))
        z = int(hm[min(W_ - 1, x + bw // 2), min(D - 1, y + bd // 2)] * .7)
        tilt = rs.integers(-1, 2)
        for k in range(bw):
            dz = (k * tilt) // 3
            pr.f(o + x + k, o + x + k, o + y, o + y + bd - 1, z + dz, z + dz + bh, STONE if i % 2 else PILLAR)
        pr.f(o + x, o + x + bw - 1, o + y, o + y + bd - 1, z + bh + (bw * tilt) // 6, z + bh + (bw * tilt) // 6, PLINTH)
    # połamane belki
    nbeam = {1: 1, 2: 1, 3: 2}[var]
    for i in range(nbeam):
        y = o + rs.integers(3, D - 4)
        x0 = o + rs.integers(0, 4)
        ln = min(W_ - 2, rs.integers(10, 18) + (var - 1) * 6)
        z0 = int(hm[:, y - o].max() * .5) + 2
        for k in range(ln):
            z = z0 + int(k * .35) if i == 0 else z0 + int((ln - k) * .3)
            pr.f(x0 + k, x0 + k, y, y + 1, z, z + 1, WOOD)
        pr.p(x0 + ln, y, z0 + int(ln * .35) + 2, PLANK)                     # drzazgi na złamaniu
    # rozsypane kamienie wokół
    for _ in range(6 * w * d):
        x, y = rs.integers(0, W_), rs.integers(0, D)
        if hm[x, y] < 1:
            pr.p(o + x, o + y, 0, STONE if rs.random() < .6 else PILLAR)
    return pr


def krata_zelazna(state='closed', frame=0):
    pr = P(2, 1, 44, seed=120)
    o = pr.o
    y = o + 8
    pr.f(o, o + 3, y - 3, y + 3, 0, 34, STONE)                              # ościeża
    pr.f(o + 28, o + 31, y - 3, y + 3, 0, 34, STONE)
    pr.f(o, o + 31, y - 3, y + 3, 30, 35, STONE)                            # nadproże (do wysokości ściany)
    pr.f(o - 1, o + 32, y - 4, y + 4, 35, 36, PLINTH)
    for z in (8, 17, 26):                                                   # fugi
        pr.f(o, o + 3, y + 3, y + 3, z, z, SLABD); pr.f(o + 28, o + 31, y + 3, y + 3, z, z, SLABD)
    pr.f(o + 4, o + 27, y + 3, y + 3, 30, 30, PLINTH)
    for x in range(o + 10, o + 22, 4):
        pr.p(x, y + 3, 33, SLABD)
    lift = 26 if state == 'open' else 0
    for x in range(o + 4, o + 28):
        for z in range(1 + lift, 30):
            pr.p(x, y, z, GATE_X)
    if state == 'open':
        for x in range(o + 4, o + 28, 2):
            pr.p(x, y, lift, IRON); pr.p(x, y, lift + 1, IRON)              # zęby kraty pod nadprożem
    else:
        for x in range(o + 4, o + 28, 2):
            pr.p(x, y, 0, IRON)                                             # zęby w posadzce
    # łańcuch i kołowrót z boku (+u ościeże) – mechanizm
    pr.f(o + 29, o + 30, y + 4, y + 5, 14, 17, IRON)
    pr.s.cyl(o + 29.5, y + 5.5, 1.6, 18, 18, WOOD)
    for z in range(19, 30):
        if z % 2:
            pr.p(o + 29, y + 4, z, IRON)
    return pr


def oltarz(state=None, frame=0):
    pr = P(2, 1, 30, seed=130)
    o = pr.o
    x0, x1, y0, y1 = o + 2, o + 29, o + 3, o + 12
    pr.f(x0 - 1, x1 + 1, y0 - 1, y1 + 1, 0, 1, PLINTH)
    pr.f(x0 + 1, x1 - 1, y0 + 1, y1 - 1, 2, 11, STONE)
    pr.f(x0 - 1, x1 + 1, y0 - 1, y1 + 1, 12, 13, PLINTH)                    # blat z okapem
    # płaskorzeźba z rombami na froncie
    for x in range(x0 + 4, x1 - 3, 6):
        pr.p(x, y1, 7, RELIEF); pr.p(x - 1, y1, 6, RELIEF); pr.p(x + 1, y1, 6, RELIEF); pr.p(x, y1, 5, RELIEF)
    # stary całun: płasko na blacie, zwisa z przodu w środku, postrzępiony
    pr.f(x0 + 6, x1 - 6, y0, y1 + 1, 14, 14, CLOTH)
    for x in range(x0 + 6, x1 - 5):
        ln = 6 + int(2 * math.sin(x * .9)) + (1 if pr.r.random() < .3 else 0)
        for z in range(14 - ln, 14):
            pr.p(x, y1 + 2, z, CLOTH if (x + z) % 7 else URND)
    pr.f(x0 + 6, x1 - 6, y1 + 2, y1 + 2, 9, 9, PLANK)                       # wyblakły pas obszycia
    # świece: grupa po lewej i po prawej, stopione
    for (x, y, h) in ((x0 + 1, y0 + 2, 4), (x0 + 3, y0 + 4, 3), (x0 + 2, y0 + 6, 2), (x1 - 1, y0 + 3, 5), (x1 - 3, y0 + 5, 3)):
        pr.f(x, x, y, y, 14, 13 + h, WAX)
        pr.p(x + 1, y, 14, WAX)
        pr.p(x, y, 14 + h, FLAMEB); pr.p(x, y, 15 + h, FLAME)
    # misa ofiarna w środku
    pr.s.cyl((x0 + x1) / 2 + .5, (y0 + y1) / 2, 2.6, 15, 15, IRON)
    pr.s.cyl((x0 + x1) / 2 + .5, (y0 + y1) / 2, 1.6, 16, 16, IRON)
    return pr


def skrzynia_grobowa(state='closed', frame=0):
    pr = P(1, 1, 30, seed=140)
    cx, cy = pr.cx, pr.cy
    x0, x1, y0, y1 = cx - 6, cx + 5, cy - 4, cy + 4
    pr.f(x0, x1, y0, y1, 0, 7, WOOD)
    for x in (x0, x0 + 3, x1 - 3, x1):                                     # okucia pionowe
        pr.f(x, x, y0, y1, 0, 7, IRON)
    pr.f(x0, x1, y0, y1, 0, 0, IRON)
    for y in range(y0 + 1, y1):                                             # deski (fugi)
        pass
    for x in range(x0 + 1, x1):
        if (x - x0) % 3 == 0:
            pr.f(x, x, y1, y1, 1, 6, PLANK if False else WOOD)
    pr.f(x0 + 1, x1 - 1, y1, y1, 3, 3, LEATHER)                            # ciemna fuga deski
    if state == 'open':
        pr.f(x0 + 1, x1 - 1, y0 + 1, y1 - 1, 5, 7, 0)
        pr.f(x0 + 1, x1 - 1, y0 + 1, y1 - 1, 4, 4, COAL)
        for (x, y) in ((cx - 3, cy), (cx - 1, cy - 1), (cx + 1, cy + 1), (cx + 2, cy - 1), (cx - 2, cy + 2), (cx, cy)):
            pr.p(x, y, 5, GOLDW)                                            # monety
        pr.p(cx + 2, cy + 1, 6, GOLDW); pr.p(cx - 1, cy + 1, 6, GOLDW)
        # wieko odchylone do tyłu (pionowo nad tylną ścianką)
        pr.f(x0, x1, y0 - 2, y0 - 1, 8, 16, WOOD)
        pr.f(x0, x0, y0 - 2, y0 - 1, 8, 16, IRON); pr.f(x1, x1, y0 - 2, y0 - 1, 8, 16, IRON)
        pr.f(x0, x1, y0 - 2, y0 - 1, 16, 16, IRON)
    else:
        # wieko łukowe
        for k, (z, inset) in enumerate(((8, 0), (9, 0), (10, 1), (11, 2))):
            pr.f(x0, x1, y0 + inset, y1 - inset, z, z, WOOD)
        for x in (x0, x0 + 3, x1 - 3, x1):
            pr.f(x, x, y0, y1, 8, 9, IRON)
            pr.f(x, x, y0 + 1, y1 - 1, 10, 10, IRON); pr.f(x, x, y0 + 2, y1 - 2, 11, 11, IRON)
        pr.f(cx - 1, cx, y1 + 1, y1 + 1, 6, 8, IRON)                       # zamek
        pr.p(cx - 1, y1 + 1, 7, GOLDW)
    return pr


def plaskorzezba(state=None, frame=0, var=1):
    """płyta z płaskorzeźbą wmurowana w ścianę v−: rama, wpuszczone tło, motyw (procesja / łódź) – bez liter"""
    pr = P(3, 1, 40, seed=150 + var)
    o = pr.o
    x0, x1 = o + 1, o + 46
    y = o + 3                                       # lico płyty
    pr.f(x0, x1, o, y, 0, 35, STONE)
    pr.f(x0, x1, o, y + 1, 0, 2, PLINTH)                                    # cokół
    pr.f(x0 - 1, x1 + 1, o, y + 1, 34, 35, PLINTH)                          # gzyms
    pr.f(x0, x0 + 1, y + 1, y + 1, 3, 33, PLINTH); pr.f(x1 - 1, x1, y + 1, y + 1, 3, 33, PLINTH)   # rama
    kind = 'ship' if var == 3 else 'procession'
    M = W.mural(40, 24, 21 + var * 5, kind)
    if var == 2:
        M = M[:, ::-1].copy()                       # procesja idąca w drugą stronę (inny panel, nie odbicie postaci)
    W.relief(pr.s, M, 'y', y, x0 + 3, 6)
    # odłupane fragmenty i mech na dole
    for _ in range(5):
        x, z = pr.r.integers(x0 + 2, x1 - 2), pr.r.integers(3, 30)
        pr.f(x, x + 1, y, y, z, z + 1, 0); pr.f(x, x + 1, y - 1, y - 1, z, z + 1, SLABD)
    for x in range(x0, x1):
        if pr.r.random() < .35:
            pr.p(x, y + 1, 3, MOSS)
    return pr


def wodospad_scienny(state=None, frame=0):
    """woda wypływa z kamiennej rynny w ścianie v− i spada do niecki; 4 klatki"""
    pr = P(4, 1, 42, seed=160)
    o = pr.o
    y = o
    # rynna wystająca ze ściany
    pr.f(o + 20, o + 43, y, y + 4, 31, 32, PLINTH)
    pr.f(o + 20, o + 21, y, y + 4, 33, 34, PLINTH); pr.f(o + 42, o + 43, y, y + 4, 33, 34, PLINTH)
    pr.f(o + 22, o + 41, y, y + 4, 33, 33, WFALL)
    pr.f(o + 19, o + 44, y, y + 1, 26, 30, STONE)                           # wspornik w murze
    pr.f(o + 22, o + 41, y, y, 35, 36, OCULUS)                              # otwór w ścianie nad rynną
    pr.f(o + 20, o + 43, y, y, 37, 38, PLINTH)
    nz = E.value_noise(128, 8, 21)
    off = frame * 6
    for x in range(o + 22, o + 42):
        for z in range(1, 33):
            v = nz[(x * 3) % 128, (z + off) % 128]
            edge = x in (o + 22, o + 41)
            yy = y + 5 + (1 if z < 6 else 0)
            m = WFOAM if (v > 0.68 or z < 4 or (edge and (z + frame) % 3)) else (WFALL if v > 0.40 else WFALL2)
            pr.p(x, yy, z, m)
            if z < 30:
                pr.p(x, yy - 1, z, WFALL2)
    # piana i rozbryzgi na wodzie u dołu (na kaflach w)
    for x in range(o + 14, o + 50):
        for yy in range(y + 2, y + 15):
            d = math.hypot(x - (o + 32), (yy - (y + 6)) * 1.7)
            if d < 13:
                ph = (d + frame * 1.5) % 4
                if d < 7 and ph < 2.4:
                    pr.p(x, yy, 0, WFOAM)
                elif ph < 1.1:
                    pr.p(x, yy, 0, WFOAM)
    rs = np.random.RandomState(frame + 5)
    for _ in range(10):
        pr.p(o + 32 + rs.randint(-10, 11), y + 6 + rs.randint(-2, 6), rs.randint(1, 4), WFOAM)
    # mech i zacieki przy rynnie
    for x in range(o + 18, o + 46):
        if rs.random_sample() < .3:
            pr.p(x, y + 2, 25, MOSS)
    return pr


def zejscie_w_dol(state=None, frame=0):
    """schody w posadzce schodzące w dół (ku +v), kamienny krawężnik dookoła; podłoga gry na z = G"""
    G = 16
    pr = P(3, 2, G + 12, seed=170, ground=G)
    o = pr.o
    x0, x1, y0, y1 = o, o + 47, o, o + 31
    # ściany wykopu (widoczne od środka) i stopnie
    pr.f(x0, x1, y0, y1, 0, G - 1, STONE)
    ix0, ix1, iy0, iy1 = x0 + 6, x1 - 6, y0 + 4, y1 - 2
    pr.f(ix0, ix1, iy0, iy1, 1, G - 1, 0)
    for i in range(8):
        ya = iy0 + i * 3
        zt = G - 2 - i * 2
        if zt < 1:
            break
        pr.f(ix0, ix1, ya, min(iy1, ya + 2), 0, zt, STONE)
        pr.f(ix0, ix1, ya, ya, zt, zt, PLINTH)
    pr.f(ix0, ix1, iy0 + 24, iy1, 0, 0, OCULUS)                             # ciemność na dole
    # krawężnik (posadzka wokół otworu) i niska balustrada po bokach i z tyłu
    pr.f(x0, x1, y0, y1, G - 1, G - 1, PLINTH)
    pr.f(ix0, ix1, iy0, iy1, G - 1, G - 1, 0)
    for xs in ((x0 + 1, x0 + 4), (x1 - 4, x1 - 1)):
        pr.f(xs[0], xs[1], y0 + 1, y1 - 1, G, G + 4, STONE)
        pr.f(xs[0], xs[1], y0 + 1, y1 - 1, G + 5, G + 5, PLINTH)
        for yy in range(y0 + 2, y1, 7):
            pr.f(xs[0], xs[1], yy, yy, G + 6, G + 7, PLINTH)                # słupki
    pr.f(x0 + 1, x1 - 1, y0 + 1, y0 + 2, G, G + 4, STONE)
    pr.f(x0 + 1, x1 - 1, y0 + 1, y0 + 2, G + 5, G + 5, PLINTH)
    # zdejmij bryłę pod krawężnikiem tam, gdzie nie widać – zostaje tylko lico wykopu
    return pr


PROPS = {
    # nazwa: (fabryka, stany, klatki, fps, widoki, blokuje, footprint, opis)
    'schody_w_dol': (schody_w_dol, None, 1, 0, 1, True, [2, 3], 'schody z krypty, policzki po bokach; blokuje – gracz zaczyna u ich stóp na E'),
    'posag_straznika_1': (lambda **k: posag_straznika(var=1, **k), None, 1, 0, 1, True, [1, 1], 'kamienny rycerz, miecz ostrzem w dół'),
    'posag_straznika_2': (lambda **k: posag_straznika(var=2, **k), None, 1, 0, 1, True, [1, 1], 'rycerz bez głowy, ukruszony'),
    'kolumna_1': (lambda **k: kolumna(var=1, **k), None, 1, 0, 1, True, [1, 1], 'kolumna sali, ok. 160 px'),
    'kolumna_2': (lambda **k: kolumna(var=2, **k), None, 1, 0, 1, True, [1, 1], 'kolumna złamana z leżącym bębnem'),
    'sarkofag_1': (lambda **k: sarkofag(var=1, **k), None, 1, 0, 1, True, [1, 2], 'zamknięty'),
    'sarkofag_2': (lambda **k: sarkofag(var=2, **k), None, 1, 0, 1, True, [1, 2], 'otwarty i pusty'),
    'sarkofag_3': (lambda **k: sarkofag(var=3, **k), None, 1, 0, 1, True, [1, 2], 'wieko zsunięte na ziemię'),
    'sarkofag_pana': (sarkofag_pana, ['closed', 'open'], 1, 0, 1, True, [2, 3], 'wielki sarkofag na cokole, wizerunek rycerza na wieku'),
    'nisza_kosci_1': (lambda **k: nisza_kosci(var=1, **k), None, 1, 0, 1, True, [2, 1], 'fragment ściany ossuarium, 4 wnęki'),
    'nisza_kosci_2': (lambda **k: nisza_kosci(var=2, **k), None, 1, 0, 1, True, [2, 1], 'fragment ściany ossuarium, 6 wnęk'),
    'urna_1': (lambda **k: urna(var=1, **k), None, 1, 0, 1, True, [1, 1], 'gliniana amfora'),
    'urna_2': (lambda **k: urna(var=2, **k), None, 1, 0, 1, True, [1, 1], 'kamienna waza z pokrywą'),
    'urna_3': (lambda **k: urna(var=3, **k), None, 1, 0, 1, True, [1, 1], 'rozbita amfora i skorupy'),
    'kandelabr': (kandelabr, None, 4, 6, 1, True, [1, 1], 'żelazny kandelabr, 3 świece'),
    'pochodnia_scienna': (pochodnia_scienna, None, 6, 8, 2, False, [1, 1], 'pochodnia w uchwycie; _2 przy ścianie u-'),
    'pajeczyna_rog_1': (lambda **k: pajeczyna_rog(var=1, **k), None, 1, 0, 1, False, [1, 1], 'sieć w narożniku u-/v-'),
    'pajeczyna_rog_2': (lambda **k: pajeczyna_rog(var=2, **k), None, 1, 0, 1, False, [1, 1], 'sieć zwisająca z tylnej ściany v-'),
    'gruz_1': (lambda **k: gruz(var=1, **k), None, 1, 0, 1, True, [1, 1], 'kamienie i odłam belki'),
    'gruz_2': (lambda **k: gruz(var=2, **k), None, 1, 0, 1, True, [2, 2], 'usypisko z bloków stropu'),
    'gruz_3': (lambda **k: gruz(var=3, **k), None, 1, 0, 1, True, [3, 2], 'zawał: bloki stropu i połamane belki'),
    'krata_zelazna': (krata_zelazna, ['closed', 'open'], 1, 0, 1, True, [2, 1], 'krata w przejściu; open = uniesiona (wtedy nie blokuje)'),
    'oltarz': (oltarz, None, 1, 0, 1, True, [2, 1], 'ołtarz ze świecami i całunem'),
    'skrzynia_grobowa': (skrzynia_grobowa, ['closed', 'open'], 1, 0, 1, True, [1, 1], 'okuta skrzynia'),
    # nowe (poza SPEC C)
    'plaskorzezba_1': (lambda **k: plaskorzezba(var=1, **k), None, 1, 0, 2, False, [3, 1], 'płyta z procesją ku słońcu; _2 przy ścianie u-'),
    'plaskorzezba_2': (lambda **k: plaskorzezba(var=2, **k), None, 1, 0, 1, False, [3, 1], 'płyta z procesją (inny układ)'),
    'plaskorzezba_3': (lambda **k: plaskorzezba(var=3, **k), None, 1, 0, 2, False, [3, 1], 'płyta z łodzią na falach; _2 przy ścianie u-'),
    'wodospad_scienny': (wodospad_scienny, None, 4, 8, 1, False, [4, 1], 'woda z rynny w ścianie v-, spada do niecki w'),
    'zejscie_w_dol': (zejscie_w_dol, None, 1, 0, 1, False, [3, 2], 'schody w posadzce w dół; kotwica na poziomie podłogi'),
}


def rot_dir2(G, A):
    """front z +v na +u (obrót o 90°, nie odbicie)"""
    return E.rotate(G, A, 3)


def render_model(pr, view):
    G, A = pr.s.G, pr.s.A
    cx, cy = pr.cx, pr.cy
    if view == 2:
        G, A = rot_dir2(G, A)
        n = pr.s.N
        cx, cy = cy, n - cx          # (x, y) → (y, N−x)
    E.N, E.Z = pr.s.N, pr.s.Z
    img = E.render(G, A)
    if pr.ground > 0:
        # obiekt wpuszczony w posadzkę: usuń zewnętrzne boki bryły poniżej poziomu podłogi (w grze zasłania je podłoga)
        H, Wd = img.shape[:2]
        T = E.render.last_T.reshape(H, Wd)
        py_, px_ = np.mgrid[0:H, 0:Wd]
        sx = px_ - 2 * E.N + .5; sy = py_ - 2 * E.Z + .5
        a = (sy + sx / 2) / 2; b = (sy - sx / 2) / 2
        wx, wy, wz = a + T, b + T, T
        n = pr.s.N
        xm, ym = (pr.o + pr.w * 16, pr.o + pr.d * 16) if view == 1 else (pr.o + pr.d * 16 + 0, n)
        outer = (wz < pr.ground - .05) & ((wx > xm - .05) | (wy > ym - .05)) & (T > -1e8)
        img[outer] = 0
        # obrys od nowa wokół tego, co zostało
        al = img[..., 3] > 0
        body = al & ~np.all(img[..., :3] == np.array(E.OUTLINE), -1)
        ring = np.zeros_like(body)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ring |= np.roll(np.roll(body, dy, 0), dx, 1)
        ring &= ~body
        img[al & ~body & ~ring] = 0
        img[ring, :3] = E.OUTLINE; img[ring, 3] = 255
    px = 2 * (cx - cy) + 2 * pr.s.N
    py = cx + cy - 2 * pr.ground + 2 * pr.s.Z
    return img, (px, py)


def build(name, out_root, table=None):
    fab, states, frames, fps, views, blocking, fp, note = (table or PROPS)[name]
    d = os.path.join(out_root, 'props', name)
    os.makedirs(d, exist_ok=True)
    variants = states or [None]
    anchors = []
    for view in range(1, views + 1):
        imgs = {}
        for st in variants:
            for fr in range(frames):
                kw = {'frame': fr}
                if st:
                    kw['state'] = st
                pr = fab(**kw)
                img, anc = render_model(pr, view)
                imgs[(st, fr)] = img
        # wspólny kadr dla wszystkich stanów i klatek (stała kotwica)
        alpha = np.zeros(next(iter(imgs.values())).shape[:2], bool)
        for im in imgs.values():
            alpha |= im[..., 3] > 0
        ys, xs = np.where(alpha)
        y0, y1, x0, x1 = ys.min() - 1, ys.max() + 2, xs.min() - 1, xs.max() + 2
        ax, ay = int(round(anc[0])) - x0, int(round(anc[1])) - y0
        y1 = max(y1, int(round(anc[1])) + 2)
        for st in variants:
            strip = [imgs[(st, fr)][y0:y1, x0:x1] for fr in range(frames)]
            sheet = np.concatenate(strip, 1)
            sheet[..., 3] = np.where(sheet[..., 3] > 0, 255, 0)
            fn = f'{name}_{st}_{view}.png' if st else f'{name}_{view}.png'
            Image.fromarray(sheet.astype(np.uint8), 'RGBA').save(os.path.join(d, fn))
        anchors.append([int(ax), int(ay)])
    js = {'anchors': anchors, 'footprint': fp, 'blocking': blocking, 'frames': frames, 'fps': fps, 'note': note}
    if states:
        js['states'] = states
    with open(os.path.join(d, f'{name}.json'), 'w', encoding='utf-8') as f:
        json.dump(js, f, ensure_ascii=False, indent=1)
    return js


if __name__ == '__main__':
    names = sys.argv[1:] or list(PROPS)
    for n in names:
        js = build(n, ROOT)
        print(n, js['anchors'], flush=True)
