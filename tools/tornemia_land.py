"""Okolice Tornemii: 16 komórek wokół miasta (kolumny 40–44, rzędy −1…3) – zielone wzgórza z kolorowymi drzewami (korony nad 20% lądu),
rzeki, pola zboża i dyni, wiatraki, pastwiska, morze na południu i wioska półolbrzymów Leviathan's Rib w południowo-wschodniej zatoce.
Współrzędne w kaflach miasta (0–120 to blok miasta, okolice −40…160); teren dopisuje się do tornemia.apply. Sprite'y: tornemia_land_sprites.py."""
import math
import random
from functools import lru_cache

import numpy as np
from scipy import ndimage as ndi

import pixelkit as K
import terrain as TR
from pixelkit import hsh, vnoise, fbm, stretch

T = 32
X0, X1, Y0, Y1 = -40, 160, -40, 160                     # kraina w kaflach miasta
BASE, WATER_H = 48, 34
MID, R = 60.0, 58.0
NAMES = {**{(i, -1): 'Thistledown Hills' for i in range(40, 45)}, **{(40, j): 'Millbrook Fields' for j in range(0, 3)}, **{(44, j): 'Amberwood' for j in range(0, 3)},
         **{(i, 3): 'Saltreed Coast' for i in range(40, 44)}, (44, 3): "Leviathan's Rib"}

river_x = lambda y: 28.5 + 1.8 * np.sin((np.asarray(y, np.float64) - 10) / 19)       # jak w tornemia.py
# mniejsze rzeki (łamane wygładzane), pół-szerokość; jeziorka: x, y, promień
STREAMS = [([(168, -13), (150, -17), (134, -25), (116, -26), (98, -18), (80, -16), (62, -21), (44, -24), (28, -20)], 2.5),
           ([(-22, 2), (-20, 16), (-26, 32), (-27, 48), (-23, 60), (-22, 74), (-27, 90), (-24, 106), (-16, 120), (-14, 134), (-18, 152)], 2.3),
           ([(140, 24), (137, 42), (133, 60), (136, 78), (130, 96), (117, 110), (109, 124), (106, 136), (107, 152)], 2.4)]
LAKES = [(-22, 0, 6.5), (140, 22, 7.0), (-31, 128, 4.5), (112, -31, 4.0)]
# drogi za bramami: utwardzone (PATH) i polne (DIRT)
ROADS = [([(60, 0), (60, -44)], 3.6), ([(120, 60), (164, 60)], 3.6), ([(0, 60), (-44, 60)], 3.6), ([(60, 120), (60, 131), (70, 136), (88, 131), (104, 129), (118, 127), (131, 131), (139, 135)], 3.4)]
LANES = [([(-6, 60), (-5, 50), (-3, 42), (-10, 41)], 1.6), ([(60, -9), (72, -9), (83, -8), (92, -9)], 1.6), ([(141, 60), (141, 70), (146, 77)], 1.6), ([(60, 129), (52, 131)], 1.6),
         ([(-14, 60), (-13, 78)], 1.5), ([(-32, 60), (-32, 42)], 1.5), ([(148, 60), (149, 8)], 1.5), ([(149, 60), (150, 92)], 1.5), ([(60, -30), (72, -33), (90, -33)], 1.5)]
CAUSEWAYS = [(60, -21, 'v', 2.5), (-23, 60, 'u', 2.5), (133, 60, 'u', 2.5), (108.3, 127.8, 'u', 2.4)]     # mostki przez małe rzeki: x, y, oś drogi, pół-szerokość
# pola: x, y, szer., gł., uprawa; pastwiska: x, y, szer., gł., zwierzę, ile
FIELDS = [(-18, 43, 11, 13, 'wheat'), (-11, 64, 9, 9, 'pumpkin'), (-39, 64, 11, 12, 'wheat'), (-39, 45, 6, 10, 'pumpkin'), (40, -14, 15, 10, 'wheat'), (66, -7, 14, 5, 'pumpkin'),
          (151, 64, 8, 13, 'wheat'), (138.5, 45, 8, 11, 'pumpkin'), (151, 40, 8, 16, 'wheat'), (36, 126, 13, 9, 'wheat'), (76, 134.5, 12, 5.5, 'pumpkin')]
PASTURES = [(-17, 79, 14, 11, 'sheep', 9), (92, -15, 15, 11, 'sheep', 9), (-38, 26, 9, 9, 'pig', 7), (137.5, 82, 11, 10, 'cow', 6), (6, 125, 14, 10, 'cow', 6), (4, -16, 13, 10, 'pig', 6)]
MILLS = [(-1.6, 39.4, 2), (86, -11.6, 1), (143.6, 73.4, 2), (54, 134, 1), (-35.6, 40.6, 0)]              # x, y, strona śmig (0 +u, 1 +v, 2 −u, 3 −v)
FARMS = [(-8.6, 37.2, 3.0, 2.7, 'v'), (76, -13.2, 3.2, 2.7, 'v'), (143.4, 55.4, 3.2, 2.5, 'v'), (55.2, 126.2, 2.9, 2.6, 'u'), (-34, 36.6, 3.0, 2.7, 'v'), (144.2, 77.6, 2.7, 2.9, 'u')]
# ------------------------------------------------------------------ wioska: kadłuby galeonów dnem do góry (x, y, pół-długość, pół-szerokość, oś, wysokość, strona drzwi)
VC = (140.0, 134.0)                                       # główne palenisko
HULLS = [(140, 124.6, 6.2, 2.7, 'u', 116, 'v'), (128, 125.4, 4.0, 2.1, 'u', 84, 'v'), (152.4, 126, 4.2, 2.2, 'u', 88, 'v'), (125.6, 138, 2.1, 4.0, 'v', 82, 'u'), (154.4, 137, 2.2, 4.2, 'v', 86, '-u')]
WRECKS = [(134.5, 154, 5.0, 2.0, 'u', 26), (150, 151.6, 2.0, 5.2, 'v', 30)]
PIERS = [(139.2, 140, 1.7, 13), (134.6, 150.6, 10.8, 1.5), (147, 143, 1.5, 6.5)]     # pomosty: x, y, szer., gł.
CAULDRONS = [(140, 134), (131.5, 131.6), (149, 132.4), (133, 141)]
PUDDLES = [(142.6, 136.2, 1.5), (137.2, 132.4, 1.1), (144.6, 130.4, 1.3), (130.2, 133.6, 1.2), (150.6, 134.6, 1.2), (134.8, 142.4, 1.0), (127.8, 131, 1.0), (146.2, 139.2, 1.2), (138, 138.4, 0.9)]
GATE_ROCK = (149.0, -27.0, 7.5, 5.0)                      # skała z zapieczętowanymi wrotami podziemi: środek, półosie
VILLAGE = (141.0, 133.0, 20.0, 14.0)                      # obszar bez drzew i pagórków: środek, półosie

coast = lambda x: 143.5 + 2.2 * np.sin(np.asarray(x, np.float64) / 11) + 1.2 * np.sin(np.asarray(x, np.float64) / 4.3 + 1)
rect = lambda x, y, q, g=0: (x >= q[0] - g) & (x < q[0] + q[2] + g) & (y >= q[1] - g) & (y < q[1] + q[3] + g)


@lru_cache(None)
def _smooth(i):
    """rzeka i: gęste punkty krzywej Catmulla-Roma"""
    p = np.array(STREAMS[i][0], np.float64)
    q, out = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]), []
    for k in range(1, len(q) - 2):
        a, b, c, d = q[k - 1:k + 3]
        for t in np.arange(0, 1, 1 / 12):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


G0, G1 = -48.0, 168.0                                    # siatka odległości (co ćwierć kafla)


@lru_cache(None)
def _field(what, i):
    """pole odległości od rzeki i / drogi i / dróżki i na siatce co ćwierć kafla (cały obszar naraz)"""
    s = np.arange(G0, G1 + 0.01, 0.25)
    pts = _smooth(i) if what == 'stream' else (ROADS if what == 'road' else LANES)[i][0]
    x, y = np.meshgrid(s, s)
    d = np.full(x.shape, 99.0)
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):                      # każdy odcinek liczy tylko swoje otoczenie
        q = [int(np.clip((v - G0) * 4, 0, len(s))) for v in (min(ax, bx) - 14, max(ax, bx) + 14, min(ay, by) - 14, max(ay, by) + 14)]
        w = np.s_[q[2]:q[3] + 1, q[0]:q[1] + 1]
        dx, dy = bx - ax, by - ay
        t = np.clip(((x[w] - ax) * dx + (y[w] - ay) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        d[w] = np.minimum(d[w], np.hypot(x[w] - ax - t * dx, y[w] - ay - t * dy))
    return d.astype(np.float32)


def dist_to(what, i, x, y):
    """odległość (kafle) od środka rzeki / drogi w dowolnych punktach – z siatki, dwuliniowo"""
    f = _field(what, i)
    a, b = np.clip((x - G0) * 4, 0, f.shape[1] - 1.001), np.clip((y - G0) * 4, 0, f.shape[0] - 1.001)
    i0, j0 = a.astype(np.int64), b.astype(np.int64)
    if f[j0.min():j0.max() + 2, i0.min():i0.max() + 2].min() > 12:
        return np.full(x.shape, 99.0)
    u, v = a - i0, b - j0
    return (f[j0, i0] * (1 - u) + f[j0, i0 + 1] * u) * (1 - v) + (f[j0 + 1, i0] * (1 - u) + f[j0 + 1, i0 + 1] * u) * v


def water_d(x, y):
    """odległość od brzegu wody w kaflach (< 0 – w wodzie) dla małych rzek i jezior; osobno rzeka główna i morze"""
    d = np.full(x.shape, 99.0)
    for i, (_, hw) in enumerate(STREAMS):
        d = np.minimum(d, dist_to('stream', i, x, y) - hw)
    if d.min() < 12:
        d = np.where(d < 12, d - 0.7 * (vnoise(x * T, y * T, 90, 611) - 0.5), d)
    for (a, b, r) in LAKES:
        an = np.arctan2(y - b, x - a)
        d = np.minimum(d, np.hypot(x - a, (y - b) * 1.15) - r * (1 + 0.09 * np.sin(3 * an + a) + 0.05 * np.sin(5 * an)))
    return d


def sea_d(x, y):
    """odległość od linii brzegu morza (kafle, > 0 na lądzie, w przybliżeniu)"""
    bay = np.hypot((x - 141) / 1.35, y - 154.5) - 9.5                     # płytka zatoka wraków
    rock = 1.1 * np.sin(x * 1.3) * np.clip((x - 118) / 6, 0, 1)
    c = np.where(x > 118, np.maximum(coast(x), 147.5 - 0.1 * np.abs(x - 141)), coast(x)) + rock
    return np.minimum(c - y, np.where(x > 118, bay, 99))


def in_village(x, y, k=1.0):
    a, b, p, q = VILLAGE
    return ((x - a) / (p * k)) ** 2 + ((y - b) / (q * k)) ** 2 < 1


def hull_ab(x, y, h):
    """położenie w kadłubie: a wzdłuż (−1…1), b w poprzek względem miejscowej szerokości, |b| < 1 w środku"""
    cx, cy, hx, hy, ax = h[:5]
    a, b, L, W = (x - cx, y - cy, hx, hy) if ax == 'u' else (y - cy, x - cx, hy, hx)
    a = a / L
    w = W * np.where(a > 0, np.sqrt(np.clip(1 - np.clip(a, 0, 1) ** 2.4, 0, 1)), 1 - 0.18 * np.clip(-a, 0, 1) ** 2)
    return a, b / np.maximum(w, 0.05)


@lru_cache(None)
def _flat():
    """siatka co ćwierć kafla: jak bardzo teren może się wznosić (0 przy murze, drogach, wodzie, polach, wiosce; 1 z dala od nich)"""
    s = np.arange(X0 - 6, X1 + 6, 0.25) + 0.125
    x, y = np.meshgrid(s, s)
    rr = np.hypot(x - MID, y - MID)
    keep = (rr < R + 3) | (np.abs(x - river_x(y)) < 6) | (water_d(x, y) < 0.6) | (sea_d(x, y) < 4) | in_village(x, y, 1.05)
    for what, q in (('road', ROADS), ('lane', LANES)):
        for i, (_, w) in enumerate(q):
            keep |= dist_to(what, i, x, y) < w / 2 + 0.6
    for q in FIELDS + PASTURES:
        keep |= rect(x, y, q, 0.8)
    for (a, b, *_) in MILLS:
        keep |= np.hypot(x - a, y - b) < 2.2
    for q in FARMS:
        keep |= rect(x, y, q, 1.2)
    keep |= np.hypot((x - GATE_ROCK[0]) / GATE_ROCK[2], (y - GATE_ROCK[1]) / GATE_ROCK[3]) < 1.7
    d = ndi.distance_transform_edt(~keep) * 0.25
    k = np.clip(d / 9, 0, 1)
    return s[0], ndi.gaussian_filter(k * k * (3 - 2 * k), 4)


def hills(gu, gv, x, y):
    """wysokość pagórków ponad gruntem (teksele): łagodne, bez ścian – nie zasłaniają postaci"""
    s0, F = _flat()
    f = ndi.map_coordinates(F, [((y - s0) * 4).ravel(), ((x - s0) * 4).ravel()], order=1, mode='nearest').reshape(x.shape)
    if not (f > 0.01).any():
        return np.zeros(x.shape, np.int32)
    n = 0.72 * vnoise(gu, gv, 540, 601) + 0.28 * vnoise(gu, gv, 230, 602)
    k = np.clip((n - 0.26) / 0.5, 0, 1)
    return np.floor(f * 78 * k * k * (3 - 2 * k)).astype(np.int32)


def apply(gu, gv, x, y, H, MAT):
    """teren poza murem: zmienia H i MAT w miejscu (x, y – kafle miasta); miasto bez zmian"""
    out = np.hypot(x - MID, y - MID) > R + 2.2
    if not out.any():
        return
    grass = out & (MAT != TR.WATER)
    MAT[grass] = TR.GRASS
    H[grass] = BASE + hills(gu, gv, x, y)[grass]
    dd = stretch(fbm(gu, gv, 7))
    MAT[grass & (dd > 0.9)] = TR.DIRT
    for i, (_, w) in enumerate(LANES):
        MAT[grass & (dist_to('lane', i, x, y) + 0.5 * (vnoise(gu, gv, 14, 603) - 0.5) < w / 2)] = TR.DIRT
    for q in FIELDS:
        MAT[grass & rect(x, y, q)] = TR.DIRT
    for q in PASTURES:
        MAT[grass & rect(x, y, q) & (vnoise(gu, gv, 26, 604) > 0.8)] = TR.DIRT
    for (a, b, *_) in MILLS:
        MAT[grass & (np.hypot(x - a, y - b) < 1.7)] = TR.DIRT
    vill = grass & in_village(x, y, 1 + 0) & (np.hypot((x - VILLAGE[0]) / VILLAGE[2], (y - VILLAGE[1]) / VILLAGE[3]) + 0.16 * (vnoise(gu, gv, 40, 605) - 0.5) < 0.95)
    MAT[vill] = TR.DIRT
    for i, (_, w) in enumerate(ROADS):
        MAT[grass & ~vill & (dist_to('road', i, x, y) + 0.35 * (vnoise(gu, gv, 12, 606) - 0.5) < w / 2)] = TR.PATH
    # morze i plaża: piasek schodzi do tafli
    sd = sea_d(x, y) + 0.6 * (vnoise(gu, gv, 50, 607) - 0.5)
    beach = grass & (sd < 3.4)
    H[beach] = np.minimum(H, WATER_H + 3 + np.floor(np.clip(sd, 0, 3.4) * 3.3))[beach].astype(np.int32)
    MAT[beach & ((sd < 2.6 + 0.8 * vnoise(gu, gv, 22, 608)) | vill)] = TR.SAND
    wd = water_d(x, y)
    wet = out & ((sd < 0) | (wd < 0))
    # rzeka główna też wpada do morza; brzeg małych rzek
    MAT[wet], H[wet] = TR.WATER, WATER_H
    # mostki: pełny nasyp z łukiem malowanym na licu, balustrada z kamienia
    for (a, b, ax, hw) in CAUSEWAYS:
        al, cr = (x - a, y - b) if ax == 'u' else (y - b, x - a)
        s = (np.abs(cr) < hw) & (np.abs(al) < 5.2)
        H[s], MAT[s] = BASE, TR.PAVE
        ed = s & (np.abs(cr) > hw - 0.2) & (np.abs(al) < 4.4)
        H[ed], MAT[ed] = BASE + 11, TR.WALL
        H[ed & (np.floor(al * 4) % 6 == 0)] = BASE + 17
    # skała z wrotami podziemi: strome ściany, płaskie lico od południa
    gx, gy, p, q = GATE_ROCK
    if (np.abs(x - gx) < p + 4).any() and (np.abs(y - gy) < q + 4).any():
        r = np.hypot((x - gx) / p, (y - gy) / q) + 0.22 * (vnoise(gu, gv, 38, 609) - 0.5)
        m = (r < 1) & (y < gy + 2.2)
        H[m] = (BASE + 20 + 24 * np.floor(np.clip((1 - r) * 9 + 1.6 * vnoise(gu, gv, 30, 610), 0, 5.2)))[m].astype(np.int32)
        front = m & (y > gy + 0.6) & (np.abs(x - gx) < 3.4)
        H[front] = BASE + 132
        MAT[m] = TR.STONE
        MAT[(np.abs(x - gx) < 3) & (y >= gy + 2.2) & (y < gy + 5)] = TR.PAVE
    # kadłuby (dnem do góry) i wraki w zatoce
    for h in HULLS + WRECKS:
        a, b = hull_ab(x, y, h)
        m = (np.abs(a) < 1) & (np.abs(b) < 1)
        if not m.any():
            continue
        land = len(h) > 6
        z = (16 if land else 4) + h[5] * np.sqrt(np.clip(1 - b * b, 0, 1)) * (1 - 0.22 * np.clip(a, 0, 1) ** 2 - 0.05 * np.clip(-a, 0, 1))
        if not land:                                                          # wyłamana burta
            m &= ~((a > 0.05) & (a < 0.42) & (b > 0.2)) & ((vnoise(gu, gv, 20, 612) < 0.8) | (np.abs(b) < 0.4))
        z = z + 6 * (np.abs(b) < 0.09)                                        # stępka
        H[m] = ((BASE if land else WATER_H) + z)[m].astype(np.int32)
        MAT[m] = TR.ROOF
    for q in PIERS:
        m = rect(x, y, q) & ((MAT == TR.WATER) | (MAT == TR.SAND) | (MAT == TR.DIRT))
        H[m], MAT[m] = BASE - 4, TR.WOOD


def wet(x, y):
    """woda także pod mostkami – żeby przy ich licach nie było brzegu ani piany"""
    m = np.zeros(x.shape, bool)
    for (a, b, ax, hw) in CAUSEWAYS:
        m |= (np.abs(x - a) < (5.2 if ax == 'u' else hw + 0.1)) & (np.abs(y - b) < (hw + 0.1 if ax == 'u' else 5.2)) & (water_d(x, y) < 0)
    for h in WRECKS:
        a, b = hull_ab(x, y, h)
        m |= (np.abs(a) < 1) & (np.abs(b) < 1)
    for q in PIERS:
        m |= rect(x, y, q) & (sea_d(x, y) < 0)
    return m


# ------------------------------------------------------------------ malowanie
SALT = K.hexs(['#2c2824', '#48423a', '#686056', '#8a8274', '#aaa292', '#c6beae', '#ded8ca'])      # drewno wybielone solą
BAS = K.hexs(['#12141a', '#1e222a', '#2e333d', '#40464f', '#545a62', '#6a7076', '#868a8c'])        # bazaltowy żwir i skała
SOIL = K.hexs(['#3a2214', '#54331c', '#6e4626', '#885a32', '#a2703e', '#ba8a52'])
GOLD = K.hexs(['#5a3a14', '#a8701e', '#e8b040', '#ffe08a'])


def paint(img, kind, U, V, xs, ys, ou, ov, Z, view):
    """kolory okolic po renderowaniu (wszystkie piksele widoku): bruzdy pól, bazalt i kałuże wioski, poszycie kadłubów, wrota podziemi.
    U, V – teksele świata, Z – wysokość piksela, view – kierunek (+u, +v świata) w osiach widoku: do światła"""
    x, y = (U - ou) / T, (V - ov) / T
    out = np.hypot(x - MID, y - MID) > R + 2.2
    if not out.any():
        return
    by = K.BAYER[ys % 4, xs % 4]
    ramp = lambda pal, i: pal[np.clip(np.floor(i), 0, len(pal) - 1).astype(int)]
    lum = img.mean(1) / 255
    ground = out & np.isin(kind, (TR.DIRT, TR.SAND, TR.STONE, TR.CLIFF_KIND, TR.GRASS))
    for q in FIELDS:
        m = ground & rect(x, y, q) & (kind != TR.CLIFF_KIND)
        fur = np.sin(V[m] * 2 * np.pi / 16) if q[4] == 'wheat' else np.sin(U[m] * 2 * np.pi / 22)
        img[m] = ramp(SOIL, 2.3 + 1.3 * fur + 1.0 * (lum[m] - 0.4) + by[m] * 0.8)
    v = ground & (x > 116) & (y > 112) & (np.hypot((x - VILLAGE[0]) / VILLAGE[2], (y - VILLAGE[1]) / VILLAGE[3]) + 0.3 * (vnoise(U, V, 22, 635) - 0.5) + 0.1 * by < 1.12) & np.isin(kind, (TR.DIRT, TR.STONE, TR.SAND, TR.CLIFF_KIND))
    sandy = v & (kind == TR.SAND)
    img[v] = ramp(BAS, 0.6 + lum[v] * 7.4 + by[v] * 0.7 + 1.1 * (kind[v] == TR.SAND))
    img[sandy] = img[sandy] * np.array([1.06, 1.0, 0.92])
    for (a, b, r) in PUDDLES:                                                  # kałuże: ciemna tafla z odbiciem ognia
        d = np.hypot(x - a, (y - b)) / r + 0.35 * (vnoise(U, V, 13, 620) - 0.5)
        m = v & (d < 1) & (kind != TR.CLIFF_KIND)
        if not m.any():
            continue
        f = min(math.hypot(a - c, b - e) for (c, e) in CAULDRONS)
        k = np.exp(-((x[m] - a) ** 2 + (y[m] - b) ** 2) / (0.35 * r * r)) * max(0.35, 1.25 - f / 8)
        wave = np.sin((U[m] + V[m]) * 0.55 + 3 * vnoise(U[m], V[m], 9, 621))
        img[m] = np.array([26, 40, 56.]) + (np.array([246, 142, 52.]) - np.array([26, 40, 56.])) * np.clip(np.floor((k * (0.85 + 0.35 * wave) + by[m] * 0.2) * 5) / 5, 0, 1)[:, None]
        rim = m & (d > 0.84)
        img[rim] = BAS[1]
    for (a, b) in CAULDRONS:                                                   # ciepły blask na ziemi
        d = np.hypot(x - a, y - b)
        m = v & (d < 4.2)
        g = np.floor((1 - d[m] / 4.2) * 4 + by[m]) / 4
        img[m] = np.clip(img[m] * (1 + 0.5 * g[:, None]) + g[:, None] * np.array([62, 26, 4.]), 0, 255)
    for h in HULLS + WRECKS:                                                   # poszycie: klepki wzdłuż kadłuba, światło z lewej-góry
        a, b = hull_ab(x, y, h)
        m = out & np.isin(kind, (TR.ROOF, TR.CLIFF_KIND)) & (np.abs(a) <= 1.02) & (np.abs(b) <= 1.02) & (Z > (BASE + 1 if len(h) > 6 else WATER_H + 1))
        if not m.any():
            continue
        A, B, al = a[m], np.clip(b[m], -1, 1), (U[m] if h[4] == 'u' else V[m])
        s = np.arcsin(B) * 57.3                                                # po łuku burty (stopnie)
        zz = Z[m] - (BASE if len(h) > 6 else WATER_H)
        low = zz < 17
        s = np.where(low & (np.abs(B) > 0.9), np.sign(B) * (92 + (17 - zz) * 1.2), s)
        side = np.sin(np.radians(np.clip(s, -90, 90)))
        lu, lv = view
        light = 0.62 * np.cos(np.radians(np.clip(s, -90, 90))) + 0.42 * side * (lv if h[4] == 'u' else lu)
        row = np.floor(s / 9)
        j = (al + 37 * hsh(row, 631)) % 58
        tone = 1.7 + 4.0 * light + 0.9 * (hsh(row, np.floor((al + 37 * hsh(row, 631)) / 58), 632) - 0.5)
        tone -= 1.5 * ((s % 9) < 1.5) + 1.2 * (j < 1.4) + 0.5 * (vnoise(al * 0.3, s * 2.0, 6, 633) - 0.5)
        tone += 1.0 * (np.abs(B) < 0.09)
        nail = (np.abs(j - 5) < 1) & (np.abs(s % 9 - 5) < 1.2)
        c = ramp(SALT, tone - 1.4 * nail + by[m] * 0.8)
        mould = (vnoise(al, s * 1.6, 17, 634) > 0.68) & (np.abs(s) > 48)
        c = np.where(mould[:, None], c * np.array([0.74, 0.92, 0.80]), c)
        if len(h) > 6:                                                         # iluminatory z miedzianą, spatynowaną obręczą
            r2 = np.hypot((al % 64) - 32, (np.abs(s) - 56) * h[5] * 0.012)
            pm = (np.abs(A) < 0.72) & (r2 < 7)
            c[pm] = np.where((r2[pm] > 4.6)[:, None], np.array([72, 160, 140.]), ramp(GOLD, 1.4 + 1.6 * (r2[pm] < 2.6) + by[m][pm]))
        img[m] = c
    for (a0, b0, ax, hw) in CAUSEWAYS:                                          # łuk mostku na licu
        al, cr = (x - a0, y - b0) if ax == 'u' else (y - b0, x - a0)
        m = out & (kind == TR.CLIFF_KIND) & (np.abs(np.abs(cr) - hw) < 0.2) & (np.abs(al) < 2.4) & (Z < BASE - 1)
        z, e = Z[m] - WATER_H, np.abs(al[m]) / 2.3
        top = 13 * np.sqrt(np.clip(1 - e * e, 0, 1))
        img[m] = np.where((z < top - 2)[:, None], np.array([12, 30, 46.]), np.where((z < top)[:, None], np.array([206, 194, 168.]), img[m]))
    # wrota podziemi: ciemna brama z runami w gładkim licu skały
    gx, gy, *_ = GATE_ROCK
    m = np.nonzero(out & (np.abs(x - gx) < 4) & (np.abs(y - gy - 2.2) < 0.25) & (kind == TR.CLIFF_KIND))[0]
    if len(m):
        a, z = (x[m] - gx) * T, Z[m] - BASE
        top = lambda r: 66 + np.sqrt(np.clip(r * r - a * a, 0, None))
        c, b_ = img[m], by[m]
        ring, hole = (np.abs(a) < 62) & (z < top(62)), (np.abs(a) < 48) & (z < top(48))
        c[ring] = ramp(BAS, 3.4 + b_[ring] - 1.6 * ((np.floor(np.arctan2(np.maximum(0, z - 66), a) * 7)[ring] + np.floor(z[ring] / 16)) % 2 < 1) * 0.8)
        pan = 1.4 + 0.9 * ((np.abs(a) % 16) > 2) + 0.8 * ((z % 30) > 3)
        c[hole] = ramp(K.hexs(['#0c0a10', '#1a1620', '#2a2430', '#3c3440', '#504654']), pan[hole] + b_[hole])
        c[hole & (np.abs(a) < 1.2)] = (8, 6, 10)
        rune = hole & (np.hypot(np.abs(a) - 24, z - 58) > 11) & (np.hypot(np.abs(a) - 24, z - 58) < 13.5)
        rune |= hole & (np.abs(np.abs(a) - 24) < 1.4) & (np.abs(z - 58) < 8) | hole & (np.abs(z - 58 - (np.abs(a) - 24)) < 1.3) & (np.abs(np.abs(a) - 24) < 8)
        c[rune] = np.where((b_[rune] > 0.5)[:, None], (255, 96, 72), (206, 48, 44))
        img[m] = c


def no_occ(x, y, H, MAT):
    """łagodne zbocza nie zasłaniają nikogo – zostają w warstwie gruntu (bez pasm głębi, mniejsze pliki)"""
    out = np.hypot(x - MID, y - MID) > R + 2.4
    return out & np.isin(MAT, (TR.GRASS, TR.DIRT, TR.PATH, TR.SAND, TR.WATER, TR.WOOD, TR.PAVE))


# ------------------------------------------------------------------ obiekty
CROWN = [34, 32, 30, 30, 26, 40, 38, 26, 32, 36, 34, 30]                      # promienie koron ctree0–11 (tornemia_land_sprites.TREES)
TREE_SHARE = 0.20                                                             # jaka część lądu ma być pod koronami


def props(add, height, ph, rot4):
    """dopisuje obiekty okolic: add(rodzaj, nazwy, x, y (teksele miasta), …) jak w tornemia.props; height – (H, MAT) siatki co 8 tekseli od X0, Y0"""
    H1, M1 = height
    rng = random.Random(77)
    n = H1.shape[0]
    at = lambda a, x, y: a[min(n - 1, max(0, int((y - Y0) * 4))), min(n - 1, max(0, int((x - X0) * 4)))]
    soft = ndi.distance_transform_edt(M1 == TR.GRASS) / 4                      # odległość do drogi, pola, wody (kafle)
    land = M1 != TR.WATER
    near_w = ndi.distance_transform_edt(land) / 4
    g = np.arange(X0, X1, 0.25) + 0.125
    GX, GY = np.meshgrid(g, g)
    rr = np.hypot(GX - MID, GY - MID)
    ground = land & (rr > R + 3)
    # szumy i odległości na tej samej siatce (jeden przelot zamiast liczenia dla każdego punktu)
    fine = np.arange(X0, X1, 0.25)
    FX, FY = np.meshgrid(fine * T, fine * T)
    NT, ND, NP = (vnoise(FX, FY, c, k) for (c, k) in ((420, 640), (260, 641), (190, 642)))
    SEA, VIL = sea_d(GX, GY), in_village(GX, GY, 1.05)
    grid = {}

    def free(x, y, r):
        for i in range(int(x // 3) - 1, int(x // 3) + 2):
            for j in range(int(y // 3) - 1, int(y // 3) + 2):
                for (a, b, c) in grid.get((i, j), ()):
                    if (a - x) ** 2 + (b - y) ** 2 < (r + c) ** 2:
                        return False
        return True

    def put(k, names, x, y, r=0.3, **kw):
        grid.setdefault((int(x // 3), int(y // 3)), []).append((x, y, r))
        add(k, names, x * T, y * T, **kw)
    # wiatraki, snopy, skrzydła obracają się 6 klatkami (rodzaj „spin”)
    for (x, y, f) in MILLS:
        face = [(1, 0), (0, 1), (-1, 0), (0, -1)][f]
        put('spin', lambda r, face=face: [f'mill{rot4(r, (1, 0), face)}_0'], x, y, 1.6, sh=(14, 2, 54, 22, 0.62), block=(28, 28), ph=ph())
    # uprawy
    for q in FIELDS:
        dx, dy = (1.25, 0.5) if q[4] == 'wheat' else (1.55, 1.0)
        for j, yy in enumerate(np.arange(q[1] + 0.45, q[1] + q[3] - 0.2, dy)):
            for xx in np.arange(q[0] + 0.7 + (j % 2) * dx / 2, q[0] + q[2] - 0.4, dx):
                if rng.random() < 0.96:
                    put('bush', [f'{q[4]}_{rng.randrange(4)}'], xx + rng.uniform(-0.1, 0.1), yy, 0.05, ph=ph())
        for _ in range(3 if q[4] == 'wheat' else 0):
            put('prop', ['sheaf'], q[0] - 0.7, q[1] + rng.uniform(1, q[3] - 1), 0.4, sh=(3, 0, 11, 5, 0.6), block=(7, 7))
    # płoty pastwisk (wejście pośrodku południowego boku)
    for q in PASTURES:
        for i in range(int(q[2])):
            for yy in (q[1], q[1] + q[3]):
                if yy == q[1] or abs(i + 0.5 - q[2] / 2) > 1.1:
                    put('prop', lambda r: [f'lfence_{r % 2}'], q[0] + i + 0.5, yy, 0.3, block=(17, 5))
        for i in range(int(q[3])):
            for xx in (q[0], q[0] + q[2]):
                put('prop', lambda r: [f'lfence_{(r + 1) % 2}'], xx, q[1] + i + 0.5, 0.3, block=(5, 17))
    # wioska
    for (cx, cy, hx, hy, ax, hh, d) in HULLS:
        nx, ny = {'u': (1, 0), 'v': (0, 1), '-u': (-1, 0), '-v': (0, -1)}[d]
        W = hx if ax == 'v' else hy
        put('prop', lambda r, n=(nx, ny): [f'hulldoor_{q}'] if (q := rot4(r, (1, 0), n)) in DOOR_SEEN else None, cx + nx * (W + 0.1), cy + ny * (W + 0.1), 0.9, h=BASE, dz=12)
        big = hh > 100
        for t in ((-0.62, 0.05, 0.62) if big else (-0.5, 0.45)):
            for s in (-1, 1):
                off = (3.0 if big else 2.5)
                x, y = (cx + t * hx, cy + s * off) if ax == 'u' else (cx + s * off, cy + t * hy)
                f = (0, s) if ax == 'u' else (s, 0)
                put('prop', lambda r, f=f, k='b' if big else 'a': [f'lrib_{k}_{rot4(r, (1, 0), f)}'], x, y, 0.5, h=BASE, sh=(2, 1, 13, 6, 0.6), block=(8, 8))
    for (x, y, k) in [(133.4, 128.6, 0), (146.4, 129, 0), (129.4, 134.4, 1), (150.4, 133.6, 1)]:                   # liny z latarenkami między domostwami
        put('prop', lambda r, k=k: [f'lrope_{(r + k) % 2}'], x, y, 0.1, h=BASE + 104)
    for i, (x, y) in enumerate(CAULDRONS):
        put('fire', ['ccauldron_0'], x, y, 0.9, ph=ph(), sh=(3, 1, 26, 11, 0.66), block=(20, 20))
    put('prop', lambda r: [f'lskull_{rot4(r, (1, 0), (-1, 0))}'], 121.6, 131.6 - 3.6, 2.2, h=BASE, sh=(6, 0, 74, 30, 0.6), block=(52, 34))
    for (x, y) in [(147.2, 138.6), (149.2, 139.6), (151, 141), (131, 144.4), (129.2, 143.2)]:
        a = rng.randrange(4)
        put('prop', lambda r, a=a: [f'lvert_{(r + a) % 4}'], x, y, 0.6, h=BASE, sh=(3, 0, 16, 7, 0.6), block=(12, 12))
    for (x, y) in [(136, 143.6), (145.4, 141.4), (126.4, 130)]:
        put('prop', ['lanchor'], x, y, 0.5, sh=(4, 0, 16, 6, 0.6), block=(9, 9))
    for (x, y) in [(137.6, 128.2), (142.6, 128.4), (130.6, 129.2), (128.8, 136.4), (151.4, 135.2)]:
        put('prop', ['barrel'], x, y, 0.4, block=(8, 8))
    for i, (x, y) in enumerate([(135, 129.2), (146, 127.4), (151.6, 139.4), (129, 141)]):
        put('prop', [f'crates{i % 4}'], x, y, 0.6, block=(16, 16))
    for i, (cx, cy, *_) in enumerate(WRECKS):
        put('prop', lambda r, i=i: [f'wmast_{i}'], cx - 0.8, cy + 0.6, 0.5, h=WATER_H + 12, dz=60)
    rocks = [(122, 142), (120.5, 138.4), (157.6, 132), (158.2, 142), (157, 147), (124, 148.6), (127.4, 151), (156, 153), (121, 122.6), (133, 119.4), (147, 119.0), (158, 122.6), (144.6, 157), (128.6, 157),
             (143.6, -21.4), (154.8, -21.6), (141.4, -28), (156.8, -29.6)]
    for i, (x, y) in enumerate(rocks):
        put('prop', [f'basalt_{i % 3}'], x, y, 1.2, h=WATER_H - 4 if at(land, x, y) == 0 else BASE, sh=(6, 0, 38, 16, 0.6) if at(land, x, y) else None, block=(30, 26))
    # latarnie i drogowskazy przy drogach
    for (p, w) in ROADS:
        for (a, b), (c, d) in zip(p, p[1:]):
            L = math.hypot(c - a, d - b)
            for t in np.arange(4, L, 11):
                x, y = a + (c - a) * t / L - (d - b) / L * (w / 2 + 0.6), b + (d - b) * t / L + (c - a) / L * (w / 2 + 0.6)
                if math.hypot(x - MID, y - MID) > R + 5 and at(M1, x, y) in (TR.GRASS, TR.DIRT) and free(x, y, 0.5):
                    put('lamp', ['lamp'], x, y, 0.5, sh=(2, 0, 7, 3, 0.7), block=(6, 6))
    # drzewa: gaje (szum) aż do 20% lądu pod koronami
    want, got, tries = TREE_SHARE * ground.sum() / 16, 0.0, 0
    while got < want and tries < 60000:
        tries += 1
        x, y = rng.uniform(X0 + 0.6, X1 - 0.6), rng.uniform(Y0 + 0.6, Y1 - 0.6)
        if math.hypot(x - MID, y - MID) < R + 5.5 or at(VIL, x, y) or at(SEA, x, y) < 4.2:
            continue
        den = float(at(ND, x, y))
        if rng.random() > (0.25 if tries < 20000 else 0.5) + 1.6 * max(0, den - 0.45) or at(soft, x, y) < 1.35 or not free(x, y, 0.72):
            continue
        # w każdej okolicy przeważa jedna barwa, reszta losowo
        i = (int(at(NT, x, y) * 23) % 12) if rng.random() < 0.5 else rng.randrange(12)
        R_ = CROWN[i]
        if rng.random() < 0.14:
            kind, s0 = rng.choice(('dab', 'jablon', 'sosna')), rng.randrange(4)
            put('prop', lambda r, kind=kind, s0=s0: [f'ptree_{kind}_{(s0 + r) % 4 + 1}'], x, y, 0.72, sh=(18, 0, 36, 13, 0.62), block=(6, 6))
            R_ = 34
        else:
            put('tree', [f'ctree{i}_t', f'ctree{i}_c'], x, y, 0.72, ph=ph(), sh=(R_ * 0.55, 0, R_ * 1.15, R_ * 0.42, 0.62), block=(9, 9))
        got += math.pi * (R_ * 1.15 / math.sqrt(2) / T) ** 2
    props.share = got / (ground.sum() / 16)
    # rośliny: kobierce jednego gatunku, trawy, paprocie i grzyby pod drzewami, trzcina nad wodą – bez krzewów
    kinds = ('poppy', 'cornflower', 'daisy', 'lavender', 'sunflower', 'bell', 'buttercup')
    for _ in range(15000):
        x, y = rng.uniform(X0 + 0.3, X1 - 0.3), rng.uniform(Y0 + 0.3, Y1 - 0.3)
        if math.hypot(x - MID, y - MID) < R + 2.6 or at(M1, x, y) != TR.GRASS or at(soft, x, y) < 0.3 or not free(x, y, 0.15):
            continue
        w = at(near_w, x, y)
        s = rng.randrange(2)
        if w < 1.5:
            put('bush', [f'plant_reed_{s}'], x, y, 0.2, ph=ph())
            continue
        m = float(at(NP, x, y))
        if m > 0.6 or rng.random() < 0.16:
            k = kinds[int(float(hsh(math.floor(x / 11), math.floor(y / 11), 643)) * 7) % 7] if rng.random() < 0.7 else rng.choice(kinds)
        elif rng.random() < 0.5:
            k = 'grass' if m > 0.36 else rng.choice(('fern', 'fern', 'shroom', 'grass'))
        else:
            continue
        put('bush', [f'plant_{k}_{s}'], x, y, 0.2, ph=ph())


DOOR_SEEN = (0, 3)                                                            # strony kadłuba, z których drzwi widać (przód ku +p albo +q)


def info(cellpos, ou, ov):
    """dane okolic dla gry (world.json → tornemia)"""
    g = lambda x, y: [round(ou + x * T, 1), round(ov + y * T, 1)]
    return dict(land=dict(cx=40, cy=-1, w=5, h=5), pastures=[dict(g=g(q[0] + 0.8, q[1] + 0.8), w=(q[2] - 1.6) * T, h=(q[3] - 1.6) * T, kind=q[4], n=q[5]) for q in PASTURES],
                village=dict(c=g(*VC), r=[VILLAGE[2] * T, VILLAGE[3] * T], center=g(VILLAGE[0], VILLAGE[1])), gate=g(GATE_ROCK[0], GATE_ROCK[1] + 3.4),
                fields=[dict(g=g(q[0], q[1]), w=q[2] * T, h=q[3] * T) for q in FIELDS], mills=[g(a, b) for (a, b, _) in MILLS])
