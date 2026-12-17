"""Obóz bandytów – własny model i renderer (zamiast paczki maly_oboz_v2). Bryły analityczne (pola odległości SDF: zaokrąglone
stożki, elipsoidy, skrzynie, namiot jako graniastosłup z fałdami) śledzone promieniem w rzucie gry osobno dla każdego piksela,
więc krawędzie i detale mają rozdzielczość 1 piksela gry (bez woksli i powiększania).
Układ modelu: u, v w tekselach świata względem środka obozu, z w pikselach; wymiary dobrane do bohatera (ok. 60 px):
namiot 84 px, koń 66 px w kłębie, krąg ogniska 44 px. Światło z lewej-góry ekranu w każdym z 4 widoków.
Część 0 – podłoże (wydeptana ziemia, popiół, cienie) pod postaciami; pozostałe części mają własną głębię (namiot i koń
pocięte na plastry). Wynik: assets/art/props/camp/camp_<1..4>.png + camp.json (format src/game/structures.ts).
Uruchomienie: .venv/bin/python tools/camp.py [szybko]   (szybko – tylko podgląd widoku 1)"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import pixelkit as K

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'art' / 'props' / 'camp'
Q = math.sqrt(2)                       # teksele → jednostki modelu (1 jednostka = 1 piksel gry)
INK = np.array([24, 16, 18])

PAL = {k: K.hexs(v) for k, v in {
    'canvas': ['#3c3028', '#5e4e3c', '#857253', '#a8946c', '#c6b488', '#dccca4', '#ece0c0', '#f8f1da'],
    'patch': ['#33261f', '#533f2e', '#745a3e', '#957650', '#b09066', '#c8aa80'],
    'dark': ['#120c0e', '#1c1416', '#281d1c', '#362824', '#44342c'],
    'wood': ['#22130c', '#3c2314', '#58361d', '#764b29', '#946538', '#b0824c', '#caa066'],
    'bark': ['#1a110d', '#2e1f18', '#453024', '#5e4433', '#7a5c45', '#97785b'],
    'cut': ['#4a2e18', '#7a5230', '#a87a48', '#c89c64', '#dfba84'],
    'coat': ['#1f0f0a', '#381b11', '#532a18', '#703a20', '#8c4d2a', '#a86538', '#c0804e', '#d69c68'],
    'mane': ['#0d090b', '#191214', '#271d1f', '#382b2c', '#4c3c3b'],
    'hoof': ['#17120f', '#2a221d', '#40352c', '#5a4c3f'],
    'sock': ['#6a5c50', '#93836f', '#b8a88f', '#d8ccb4', '#efe6d2'],
    'leather': ['#24110c', '#3e1f16', '#5a2f20', '#78432d', '#965a3d', '#b27652'],
    'red': ['#300c10', '#4e1418', '#701e20', '#942c2a', '#b44338', '#cf6450'],
    'stone': ['#26222a', '#3f3a44', '#5b545d', '#7a7276', '#99918e', '#b7aea4', '#d2c8ba'],
    'rope': ['#4a3720', '#735834', '#9c7c4c', '#c2a26a', '#dec48e'],
    'straw': ['#5a4218', '#86662a', '#b08c3e', '#d2b058', '#ead07e', '#f6e6a6'],
    'iron': ['#15151b', '#25262f', '#393c48', '#555a68', '#7a8190', '#a9b0bc'],
    'coal': ['#100c0e', '#1e1719', '#2e2426', '#40332f'],
    'ember': ['#6a1a10', '#a83214', '#e0601c', '#f89a38', '#ffd878'],
    'wicker': ['#38240f', '#5a3c1a', '#7e5928', '#a27a3c', '#c29c58', '#dabd7e'],
    'clay': ['#3c180e', '#602a18', '#864026', '#a85a38', '#c47a52', '#da9c74'],
    'sack': ['#3a2e1e', '#5c4a30', '#806a46', '#a28c60', '#c0ac7e', '#d8c8a0'],
    'water': ['#14344e', '#1c5474', '#2c7c9c', '#58acc4', '#a8dce6'],
}.items()}


# ------------------------------------------------------------------ bryły (p: tablica N×3 w jednostkach modelu)
def V(u, v, z=0.0):
    return np.array([u * Q, v * Q, z], float)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def ball(c, r):
    c, r = np.asarray(c, float), np.asarray(r, float)
    def f(p):
        q = (p - c) / r
        k0 = np.linalg.norm(q, axis=1); k1 = np.linalg.norm(q / r, axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f


def cone(a, b, ra, rb, flat=None):
    """zaokrąglony stożek od a (promień ra) do b (rb); flat = (oś, skala) – spłaszczenie wzdłuż osi świata"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ba = b - a; L2 = ba @ ba
    def f(p):
        pa = p - a
        t = np.clip(pa @ ba / L2, 0, 1)
        d = pa - t[:, None] * ba
        return np.linalg.norm(d, axis=1) - (ra + (rb - ra) * t)
    return f


def box(c, h, r=1.0, yaw=0.0):
    c, h = np.asarray(c, float), np.asarray(h, float) - r
    cy, sy = math.cos(yaw), math.sin(yaw)
    def f(p):
        q = p - c
        q = np.stack([q[:, 0] * cy + q[:, 1] * sy, -q[:, 0] * sy + q[:, 1] * cy, q[:, 2]], 1)
        d = np.abs(q) - h
        return np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(1), 0) - r
    return f


def drum(c, r, h, bulge=0.0, rr=1.0):
    """pionowy walec (beczka, kosz, wiadro): środek podstawy c, promień r (bulge – wybrzuszenie w połowie), wysokość h"""
    c = np.asarray(c, float)
    def f(p):
        q = p - c
        t = np.clip(q[:, 2] / h, 0, 1)
        d = np.stack([np.hypot(q[:, 0], q[:, 1]) - (r + bulge * np.sin(np.pi * t)) + rr, np.abs(q[:, 2] - h / 2) - h / 2 + rr], 1)
        return (np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(1), 0) - rr) * 0.9
    return f


def union(*fs, k=0.0):
    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            d = smin(d, g(p), k) if k else np.minimum(d, g(p))
        return d
    return f


def minus(a, b):
    return lambda p: np.maximum(a(p), -b(p))


# ------------------------------------------------------------------ scena
class Obj:
    """bryła: pole odległości, materiał, część (głębia), czy blokuje chodzenie, otoczka (środek, promień) do przyspieszenia"""
    def __init__(s, f, mat, part, c, r, solid=True, tex=None, tone=0.0):
        s.f, s.mat, s.part, s.c, s.r, s.solid, s.tex, s.tone = f, mat, part, np.asarray(c, float), r, solid, tex, tone


FIRE = (46, 26)


def hs(*a):
    return K.hsh(*[np.floor(x).astype(int) for x in a])


def tex_wood(axis):
    """słoje wzdłuż osi (0 – u, 1 – v, 2 – z)"""
    o = [i for i in range(3) if i != axis]
    def t(p, n):
        g = hs(p[:, o[0]] / 1.3, p[:, o[1]] / 1.3, p[:, axis] / 9, np.full(len(p), 3))
        return 1.3 * (g - 0.5)
    return t


def tex_planks(step, axis=2, off=0.0):
    """poziome deski (axis = 2) ze szczelinami"""
    def t(p, n):
        q = (p[:, axis] - off) / step
        seam = (q % 1) < 1.2 / step
        along = p[:, 0] + p[:, 1]
        return np.where(seam, -2.2, 0.9 * (hs(q, along * 0 + 5) - 0.5) + 0.8 * (hs(along / 7, p[:, axis] / 1.2) - 0.5))
    return t


def tex_bark(axis):
    o = [i for i in range(3) if i != axis]
    def t(p, n):
        a = np.arctan2(p[:, o[1]] - 0, p[:, o[0]])
        w = K.vnoise(p[:, axis] * 0.35 + 40, (p[:, o[0]] + p[:, o[1]]) * 1.2 + 60, 3.0, 11)
        return 3.0 * (w - 0.5) + 0 * a
    return t


def tent(objs):
    """namiot: kalenica wzdłuż u, wejście od +u w stronę ognia; ścianki boczne 16 px, kalenica 80 px, dach lekko zapada się"""
    U0, U1, VC = -88 * Q, 6 * Q, -38 * Q                                  # długość 133 px, szerokość 108 px
    HW, WALL, TOP = 54.0, 16.0, 80.0

    def shape(p, grow=0.0):
        x, y, z = p[:, 0], np.abs(p[:, 1] - VC), p[:, 2]
        t = np.clip((x - U0) / (U1 - U0), 0, 1)
        sag = 5.0 * np.sin(np.pi * t)                                     # płótno opada między masztami
        slope = (TOP - WALL) / HW
        fold = 0.9 * np.sin(x * 0.21 + 0.8 * np.sin(z * 0.05)) * np.clip((TOP - z) / TOP, 0, 1)
        belly = 4.0 * np.sin(np.pi * np.clip(y / HW, 0, 1))
        dr = (z - (TOP - sag - belly - slope * y)) / math.hypot(1, slope) - fold * 0.6   # połać dachu
        dw = y - HW + fold * 0.5                                          # ścianka boczna
        de = np.maximum(U0 - x, x - U1)
        return np.maximum(np.maximum(np.maximum(dr, dw), de), -z) - grow

    def opening(p):                                                       # trójkątne wejście, klapy odchylone na boki
        y, z = np.abs(p[:, 1] - VC), p[:, 2]
        w = 25.0 * np.clip(1 - z / 64.0, 0, 1) ** 0.75
        return np.maximum(np.maximum(y - w, z - 62), (U1 - 5) - p[:, 0])

    def cloth(p, n):
        x, y, z = p[:, 0], p[:, 1] - VC, p[:, 2]
        t = 1.5 * (K.vnoise(x + 300, z * 0.8 + y * 0.6 + 300, 11, 21) - 0.5)
        front = n[:, 0] > 0.7
        s = (x - U0) % 33.2
        seam = ~front & ((s < 1.3))
        stitch = ~front & (s >= 2.4) & (s < 3.6) & ((z * 0.9 + np.abs(y)) % 5 < 2.2)
        hem = (z < 3.4) | (front & (np.abs(opening(p)) < 2.6))
        wallseam = ~front & (np.abs(z - (WALL + 3)) < 0.8) & (np.abs(y) > HW - 8)
        dirt = np.clip((12 - z) / 12, 0, 1) * 1.6 * K.vnoise(x + 90, y + 90, 6, 5)
        return t - 1.5 * seam - 0.9 * stitch - 0.8 * hem - 1.1 * wallseam - dirt

    body = shape
    c = ((U0 + U1) / 2, VC, 40)
    inner = lambda p: np.maximum(opening(p), shape(p) - 3)
    for k in range(5):                                                    # plastry wzdłuż kalenicy – osobna głębia
        a, b = U0 + (U1 - U0) * k / 5, U0 + (U1 - U0) * (k + 1) / 5
        last = k == 4
        f = (lambda p, a=a, b=b, last=last, first=(k == 0): np.maximum(
            np.maximum(body(p), -opening(p)) if last else body(p),
            np.maximum(np.full(len(p), -1e3) if first else a - p[:, 0], np.full(len(p), -1e3) if last else p[:, 0] - b)) * 0.8)
        objs.append(Obj(f, 'canvas', f'tent{k}', ((a + b) / 2, VC, 40), 92, tex=cloth, tone=-1.0))
    back = lambda p: np.maximum(np.abs(p[:, 0] - (U1 - 4.8)) - 1.0, np.maximum(shape(p) + 1.0, p[:, 2] - 64))
    objs.append(Obj(back, 'dark', 'tent4', (U1 - 5, VC, 34), 70, tone=-0.7, tex=lambda p, n: -1.6 * np.clip(p[:, 2] / 60, 0, 1) + 1.1 * (p[:, 2] < 8)))
    for s in (-1, 1):                                                     # klapy wejścia związane z boku
        pts = [(U1 + 1.5, VC + s * 5, 59), (U1 + 4.5, VC + s * 18, 33), (U1 + 4, VC + s * 24, 20), (U1 + 5, VC + s * 28, 2)]
        fl = union(cone(pts[0], pts[1], 1.8, 4.6), cone(pts[1], pts[2], 4.6, 2.6), cone(pts[2], pts[3], 2.6, 5.4), k=2.5)
        objs.append(Obj(fl, 'canvas', 'tent4', (U1 + 4, VC + s * 16, 30), 42, tex=lambda p, n: 1.4 * np.sin(p[:, 1] * 1.5), tone=-0.5))
        objs.append(Obj(cone((U1 + 1, VC + s * 21.5, 21), (U1 + 7.5, VC + s * 24.5, 21), 1.9, 1.9), 'red', 'tent4', (U1 + 4, VC + s * 23, 21), 8))
    # łata na połaci od strony +v, przyszyta nicią
    def patch(p):
        x, z = p[:, 0] - (U0 + 49), p[:, 2] - 40
        return np.maximum(np.maximum(np.abs(x + 0.12 * z) - 9.5, np.abs(z) - 8), np.maximum(shape(p) - 0.9, VC - p[:, 1])) * 0.8
    def patch_tex(p, n):
        x, z = p[:, 0] - (U0 + 49) + 0.12 * (p[:, 2] - 40), p[:, 2] - 40
        e = np.minimum(9.5 - np.abs(x), 8 - np.abs(z))
        return np.where((e > 1.1) & (e < 2.3) & ((x + z) % 4 < 2), 1.9, 0) - 0.6
    objs.append(Obj(patch, 'patch', 'tent2', (U0 + 49, VC + 28, 40), 26, tex=patch_tex))
    # maszty i drążek kalenicowy, odciągi ze śledziami
    for x, part in ((U0 - 2, 'tent0'), (U1 + 3, 'tent4')):
        objs.append(Obj(cone((x, VC, 0), (x, VC, TOP + 9), 2.5, 2.1), 'wood', part, (x, VC, 44), 50, tex=tex_wood(2)))
        objs.append(Obj(ball((x, VC, TOP + 10), (3, 3, 2.8)), 'wood', part, (x, VC, TOP + 10), 5, tone=0.6))
    for x, dx, part in ((U0 - 2, -18, 'peg0'), (U1 + 3, 15, 'peg1')):
        for s in (-1, 1):
            q = (x + dx, VC + s * (HW + 15), 2)
            objs.append(Obj(cone((x, VC + s * 2, TOP + 4), q, 0.55, 0.55), 'rope', part + ('a' if s < 0 else 'b'), ((x + q[0]) / 2, (VC + q[1]) / 2, 42), 68, solid=False, tone=0.6))
            objs.append(Obj(cone((q[0] + dx * 0.05, q[1] + s, 0), (q[0] - dx * 0.1, q[1] - s * 2, 8), 1.9, 1.6), 'wood', part + ('a' if s < 0 else 'b'), q, 11, solid=False))


def campfire(objs):
    fx, fy = FIRE[0] * Q, FIRE[1] * Q
    rng = np.random.default_rng(4)
    n = 11
    for k in range(n):
        a = k / n * 2 * math.pi + rng.uniform(-0.1, 0.1)
        r = rng.uniform(5.0, 6.8)
        c = (fx + 20 * math.cos(a), fy + 20 * math.sin(a), r * 0.45)
        objs.append(Obj(ball(c, (r * 1.08, r * 0.95, r * 0.95)), 'stone', 'fire', c, r + 2, tone=rng.uniform(-0.7, 0.7),
                        tex=lambda p, n_: 2.0 * (K.vnoise(p[:, 0] + 50, p[:, 1] + p[:, 2] * 1.3 + 50, 3.2, 8) - 0.5)))
    objs.append(Obj(ball((fx, fy, -2), (17, 17, 5)), 'coal', 'fire', (fx, fy, 0), 19,
                    tex=lambda p, n_: 2.4 * (hs(p[:, 0] / 2, p[:, 1] / 2, p[:, 0] * 0) - 0.4)))
    for k in range(5):                                                    # polana oparte o siebie
        a = k / 5 * 2 * math.pi + 0.35
        A, B_ = (fx + 13 * math.cos(a), fy + 13 * math.sin(a), 3), (fx - 2 * math.cos(a), fy - 2 * math.sin(a), 14)
        objs.append(Obj(cone(A, B_, 2.9, 2.2), 'bark', 'fire', (fx, fy, 8), 20, tex=tex_bark(2), tone=-0.5))
        objs.append(Obj(ball((A[0] * 0.35 + B_[0] * 0.65, A[1] * 0.35 + B_[1] * 0.65, 11), (2.6, 2.6, 2.3)), 'ember', 'fire', (fx, fy, 9), 18, tone=1.2))
    # kociołek obok ognia
    kx, ky = fx + 25, fy + 23
    pot = minus(ball((kx, ky, 9), (10.5, 10.5, 9.5)), box((kx, ky, 22), (14, 14, 8), 0.5))
    objs.append(Obj(pot, 'iron', 'pot', (kx, ky, 9), 13, tone=0.3))
    objs.append(Obj(drum((kx, ky, 13), 9.6, 2.2), 'iron', 'pot', (kx, ky, 14), 11, tone=1.4))
    objs.append(Obj(drum((kx, ky, 13.4), 7.4, 2.0), 'dark', 'pot', (kx, ky, 14), 9))


def logs(objs):
    """kłoda do siedzenia z sękiem i jasnym przecięciem, pieniek z wbitym toporkiem"""
    a, b = V(-26, 62, 8), V(22, 74, 8)
    d = (b - a) / np.linalg.norm(b - a)
    part = 'log'
    mid = (a + b) / 2
    cyl = cone(a, b, 8.8, 8.0)
    cut = lambda p: np.maximum(cyl(p), np.maximum((p - b) @ d, -(p - a) @ d))
    objs.append(Obj(cut, 'bark', part, mid, 46, tex=tex_bark(0)))
    for e, s in ((b, 1), (a, -1)):                                        # słoje na końcach
        def rings(p, n_, e=e):
            r = np.linalg.norm(p - e, axis=1)
            return np.where((r % 2.6) < 0.9, -1.3, 0.3) - 0.8 * (r > 6.4)
        f = lambda p, e=e, s=s: np.maximum(np.linalg.norm((p - e) - ((p - e) @ d)[:, None] * d, axis=1) - 7.2, np.abs((p - e) @ d - s * 0.3) - 0.7)
        objs.append(Obj(f, 'cut', part, e, 10, tex=rings))
    objs.append(Obj(cone(mid + [0, 2, 5], mid + [2, 8, 15], 2.6, 1.7), 'bark', part, mid + [1, 5, 10], 10, tex=tex_bark(2)))
    s = V(90, 20)
    objs.append(Obj(drum(s, 11.5, 17, -1.0), 'bark', 'stump', s + [0, 0, 8], 16, tex=tex_bark(2)))
    objs.append(Obj(drum(s + [0, 0, 16.4], 10.2, 1.6, rr=0.5), 'cut', 'stump', s + [0, 0, 17], 12,
                    tex=lambda p, n_: np.where((np.hypot(p[:, 0] - s[0], p[:, 1] - s[1]) % 3) < 1, -1.2, 0.5)))
    h0, h1 = s + [-1, 1, 21], s + [15, -13, 36]
    objs.append(Obj(cone(h0, h1, 1.5, 1.7), 'wood', 'stump', (h0 + h1) / 2, 16, solid=False, tex=tex_wood(2)))
    objs.append(Obj(box(s + [0, 0, 21], (5.6, 1.7, 4.8), 0.8, yaw=0.8), 'iron', 'stump', s + [0, 0, 21], 9, solid=False, tone=1.2))


def horse(objs):
    """koń przy palu: tułów wzdłuż u, głowa w stronę +u; grzbiet 66 px, głowa do 92 px; siodło, czaprak, juki, wodze"""
    o = V(44, -80)
    P = lambda x, y, z: o + np.array([x, y, z], float)
    coat = union(
        ball(P(0, 0, 50), (31, 13.5, 14.5)), ball(P(23, 0, 51), (13.5, 12.5, 16)), ball(P(-24, 0, 52), (14.5, 13.5, 15.5)),
        cone(P(27, 0, 56), P(43, 0, 78), 11.0, 6.8), k=7)
    head = union(cone(P(44, 0, 81), P(59, 0, 68), 6.6, 3.9), ball(P(47, 0, 77), (6.5, 5.0, 6.4)), cone(P(43, 0, 78), P(45, 0, 80), 6.8, 6.4), k=3)
    ears = union(*[cone(P(41.5, s * 3.2, 86), P(42.5, s * 4.0, 93), 1.9, 0.7) for s in (-1, 1)])
    legs, socks, hooves = [], [], []
    for x, knee, s in ((25, 1.5, 1), (22, 2.5, -1)):                      # przednie: lekko wysunięte
        y = s * 7.2
        legs += [cone(P(x, y, 44), P(x + knee, y, 24), 6.2, 3.6), ball(P(x + knee, y, 23), (3.8, 3.6, 4.2)), cone(P(x + knee, y, 23), P(x + knee - 0.6, y, 8), 2.9, 2.5)]
        hooves.append((x + knee, y, s > 0))
    for x, s in ((-27, 1), (-23, -1)):                                    # tylne: udo, staw skokowy cofnięty
        y = s * 7.4
        legs += [cone(P(x + 2, y, 46), P(x + 1.5, y, 31), 8.6, 4.6), cone(P(x + 1.5, y, 31), P(x - 5, y, 23), 4.4, 3.2), cone(P(x - 5, y, 23), P(x - 3, y, 8), 3.0, 2.5)]
        hooves.append((x - 3, y, s < 0))
    hide = union(coat, head, ears, union(*legs, k=2.0), k=3.5)

    def coat_tex(p, n):
        q = p - o
        sock = 0
        belly = -1.2 * np.clip((44 - q[:, 2]) / 10, 0, 1) * (np.abs(q[:, 0]) < 20)
        face = 2.6 * ((q[:, 0] > 47) & (np.abs(q[:, 1]) < 1.8) & (n[:, 2] > 0.35))     # strzałka na pysku
        low = -2.2 * np.clip((30 - q[:, 2]) / 14, 0, 1)                                # ciemne nogi gniadego konia
        muz = -2.0 * (q[:, 0] > 56.5)
        return 0.9 * (K.vnoise(q[:, 0] + 200, q[:, 2] + 200, 7, 2) - 0.5) + belly + face + low + muz + sock

    for k, (a, b) in enumerate(((-60, -14), (-14, 14), (14, 80))):        # zad, środek, przód – plastry głębi
        f = lambda p, a=a, b=b: np.maximum(hide(p), np.maximum(a - (p[:, 0] - o[0]), (p[:, 0] - o[0]) - b)) * 0.85
        objs.append(Obj(f, 'coat', f'horse{k}', P((a + b) / 2 if 0 < k < 2 else (-24 if k == 0 else 38), 0, 48), 60 if k else 58, tex=coat_tex))
    for x, y, white in hooves:
        part = 'horse2' if x > 14 else 'horse0'
        if white:
            objs.append(Obj(cone(P(x, y, 12), P(x, y, 5.5), 3.0, 3.3), 'sock', part, P(x, y, 9), 8))
        objs.append(Obj(cone(P(x + 0.4, y, 4), P(x + 1.2, y, 1.6), 3.5, 4.2), 'hoof', part, P(x, y, 3), 7))
    for s in (-1, 1):
        objs.append(Obj(ball(P(49.0, s * 4.7, 78.4), (1.5, 1.1, 1.5)), 'dark', 'horse2', P(49, s * 4.7, 78.4), 3, tone=-1))
        objs.append(Obj(ball(P(60.4, s * 2.4, 69.0), (1.0, 0.9, 1.0)), 'dark', 'horse2', P(60.4, s * 2.4, 69), 3, tone=-1))
    # grzywa (kosmyki opadające na stronę +v), grzywka, ogon
    mane = []
    for k in range(8):
        t = k / 7
        x, z = 23 + 18 * t, 68.5 + 17.5 * t
        mane.append(cone(P(x - 2.5, 0.5, z), P(x - 3.5 - 2 * (k % 2), 8.2, z - 11 - 2 * (k % 3)), 3.2, 1.2))
    mane.append(cone(P(43.5, 0, 88), P(50.5, 1.4, 81), 2.4, 1.1))
    objs.append(Obj(union(*mane, k=1.0), 'mane', 'horse2', P(34, 3, 74), 30, tex=lambda p, n: 1.8 * (hs(p[:, 0] / 1.6, p[:, 0] * 0) - 0.4)))
    tail = union(cone(P(-36, 0, 60), P(-43, 0, 50), 3.4, 4.2), cone(P(-43, 0, 50), P(-44.5, 1, 24), 4.4, 2.2), cone(P(-44.5, 1, 24), P(-43, 1.4, 16), 2.2, 0.7), k=3)
    objs.append(Obj(tail, 'mane', 'horse0', P(-42, 0, 38), 30, tex=lambda p, n: 1.8 * (hs(p[:, 0] / 1.5, p[:, 1] / 1.5) - 0.4)))
    # czaprak (czerwony z jasnym brzegiem), siodło, popręg, juki
    torso = union(ball(P(0, 0, 50), (31, 13.5, 14.5)), ball(P(23, 0, 51), (13.5, 12.5, 16)), ball(P(-24, 0, 52), (14.5, 13.5, 15.5)), k=7)
    blanket = lambda p: np.maximum(torso(p) - 1.5, np.maximum(np.abs(p[:, 0] - o[0] + 1) - 14, 43 - p[:, 2])) * 0.9
    def btex(p, n):
        e = np.minimum(14 - np.abs(p[:, 0] - o[0] + 1), p[:, 2] - 43)
        return 2.4 * ((e > 1.2) & (e < 3)) + 0.4 * np.sin(p[:, 0])
    objs.append(Obj(blanket, 'red', 'horse1', P(-1, 0, 52), 24, tex=btex))
    seat = union(ball(P(-1, 0, 65.5), (10.5, 7.6, 3.6)), ball(P(-10.5, 0, 68.5), (3, 7, 4.6)), ball(P(8.6, 0, 68.5), (2.6, 4, 4.8)),
                 *[ball(P(0, s * 11.6, 56), (6.6, 2.6, 8.4)) for s in (-1, 1)], k=3)
    objs.append(Obj(seat, 'leather', 'horse1', P(0, 0, 62), 20, tone=0.4))
    for s in (-1, 1):
        objs.append(Obj(cone(P(1, s * 14.2, 50), P(1, s * 14.6, 38), 0.7, 0.7), 'leather', 'horse1', P(1, s * 14, 44), 9, solid=False))
        objs.append(Obj(minus(ball(P(1, s * 14.8, 35), (3.2, 1.6, 3.4)), ball(P(1, s * 14.8, 35.4), (1.8, 4, 1.9))), 'iron', 'horse1', P(1, s * 14.8, 35), 6, solid=False, tone=1))
        objs.append(Obj(box(P(-21, s * 14.6, 51), (7.4, 3.8, 7.6), 2.4), 'leather', 'horse0', P(-21, s * 14.6, 51), 13, tone=0.2,
                        tex=lambda p, n: np.where(np.abs(p[:, 2] - 52) < 0.8, -2, 0) + 2.4 * ((np.abs(p[:, 0] - o[0] + 21) < 1.2) & (np.abs(p[:, 2] - 50) < 1.6))))
    objs.append(Obj(cone(P(-21, -12, 62), P(-21, 12, 62), 5.2, 5.2), 'sack', 'horse0', P(-21, 0, 62), 19, tone=0.3,
                    tex=lambda p, n: np.where(np.abs(np.abs(p[:, 1] - o[1]) - 7) < 1, -2.4, 0)))
    # uździenica i wodze do pala
    for a, b in (((55.5, -5, 73), (55.5, 5, 73)), ((55, 4.8, 72), (44, 6.6, 82)), ((55, -4.8, 72), (44, -6.6, 82))):
        objs.append(Obj(cone(P(*a), P(*b), 0.9, 0.9), 'leather', 'horse2', (P(*a) + P(*b)) / 2, 10, solid=False, tone=0.6))
    post = V(92, -78)
    objs.append(Obj(cone(post, post + [0, 0, 47], 4.0, 3.5), 'wood', 'post', post + [0, 0, 24], 30, tex=tex_wood(2)))
    objs.append(Obj(drum(post + [0, 0, 37], 4.8, 4), 'rope', 'post', post + [0, 0, 39], 8, tex=lambda p, n: np.where(p[:, 2] % 2 < 0.9, -1.2, 0.3)))
    m0, m1, m2 = P(57, 3, 69), P(61, 5, 45), post + [-3, 0, 39]
    objs.append(Obj(union(cone(m0, m1, 0.7, 0.7), cone(m1, m2, 0.7, 0.7)), 'rope', 'post', (m0 + m2) / 2, 24, solid=False))
    # siano i wiadro
    hay = V(82, -52)
    hf = union(ball(hay + [0, 0, 2], (15, 12, 9)), ball(hay + [7, 5, 1], (10, 9, 6)), k=3)
    objs.append(Obj(lambda p: (hf(p) + 1.0 * np.sin(p[:, 0] * 1.7 + p[:, 2]) * np.sin(p[:, 1] * 1.9 - p[:, 2])) * 0.7, 'straw', 'hay', hay + [3, 2, 4], 22,
                    tex=lambda p, n: 2.6 * (hs((p[:, 0] + p[:, 2]) / 1.3, (p[:, 1] - p[:, 2]) / 2.4) - 0.45)))
    b = V(62, -44)
    objs.append(Obj(drum(b, 8.2, 14), 'wood', 'bucket', b + [0, 0, 7], 13,
                    tex=lambda p, n: np.where(np.abs(p[:, 2] - 4) < 1, -2.2, np.where(np.abs(p[:, 2] - 11) < 1, -2.2, 1.4 * (hs(np.arctan2(p[:, 1] - b[1], p[:, 0] - b[0]) * 3 + 20, p[:, 0] * 0) - 0.5)))))
    objs.append(Obj(drum(b + [0, 0, 12.6], 6.6, 1.8, rr=0.4), 'water', 'bucket', b + [0, 0, 13], 8, tone=0.6))


def loot(objs):
    """łupy przy ścianie namiotu: skrzynie, worek, kosz z wikliny, dzban oleju, zwój liny, rulon płótna"""
    c = V(-74, 22)
    def crate(c, h, yaw, part):
        f = box(c + [0, 0, h], (h * 1.12, h * 1.12, h), 1.0, yaw)
        cy, sy = math.cos(yaw), math.sin(yaw)
        def t(p, n):
            q = p - c
            x, y = q[:, 0] * cy + q[:, 1] * sy, -q[:, 0] * sy + q[:, 1] * cy
            nx = np.abs(n[:, 0] * cy + n[:, 1] * sy)
            a = np.where(np.abs(n[:, 2]) > 0.7, x, np.where(nx > 0.7, y, x)); b_ = np.where(np.abs(n[:, 2]) > 0.7, y, q[:, 2] - h)
            e = h * 1.12 - np.maximum(np.abs(a), np.abs(b_) * 1.12)
            frame = e < 3.2
            brace = np.abs(a - b_ * 1.12) < 2.0
            seam = (b_ + 50) % 5.2 < 1.0
            line = ((e >= 3.2) & (e < 4.2)) | ((np.abs(np.abs(a - b_ * 1.12) - 2.4) < 0.5) & ~frame)
            return np.where(line, -2.0, np.where(frame | brace, 0.9, np.where(seam, -1.5, -0.3))) + 0.8 * (hs(a / 6, b_ / 1.3, a * 0) - 0.5)
        objs.append(Obj(f, 'wood', part, c + [0, 0, h], h * 2.1, tex=t, tone=0.3))
    crate(c, 14, 0.08, 'crate')
    crate(c + [2, -2, 28.2], 9.5, 0.5, 'crate')
    b = V(-50, 27)                                                        # worek
    sk = union(ball(b + [0, 0, 11], (12, 11, 12.5)), ball(b + [0, 0, 5], (13, 12, 6.5)), cone(b + [0, 0, 20], b + [0, 1, 27], 4, 2.6), ball(b + [0, 1, 29], (5, 4.4, 2.6)), k=4)
    objs.append(Obj(sk, 'sack', 'sack', b + [0, 0, 13], 22, tex=lambda p, n: 1.6 * (K.vnoise(p[:, 0] + 70, p[:, 2] * 0.5 + 70, 3.4, 3) - 0.5) - 0.8 * ((p[:, 0] + p[:, 2]) % 3 < 0.8)))
    objs.append(Obj(drum(b + [0, 0.6, 23.4], 3.9, 2.4), 'rope', 'sack', b + [0, 0, 24], 6))
    k = V(-28, 22)                                                        # kosz wiklinowy z rulonami płótna
    weave = lambda p, n: np.where(((np.floor(np.arctan2(p[:, 1] - k[1], p[:, 0] - k[0]) * 5.1) + np.floor(p[:, 2] / 3)) % 2) < 1, 0.9, -0.9) - 1.0 * (p[:, 2] % 3 < 0.8)
    objs.append(Obj(drum(k, 11, 19, 1.6), 'wicker', 'basket', k + [0, 0, 9], 17, tex=weave))
    objs.append(Obj(drum(k + [0, 0, 17.6], 12.2, 3.2, rr=1.4), 'wicker', 'basket', k + [0, 0, 19], 14, tone=0.9))
    for dx, dy, h, m in ((-3.5, 1, 35, 'canvas'), (4, -2, 31, 'canvas'), (1, 5, 27, 'red')):
        objs.append(Obj(cone(k + [dx * 0.6, dy * 0.6, 14], k + [dx * 1.6, dy * 1.4, h], 4.0, 3.8), m, 'basket', k + [dx, dy, 24], 16, solid=False,
                        tex=lambda p, n, h=h: np.where(np.abs(p[:, 2] - h + 5) < 0.9, -2.6, 0)))
    j = V(-12, 34)                                                        # dzban oleju
    jar = union(ball(j + [0, 0, 8.5], (7.6, 7.6, 8.6)), cone(j + [0, 0, 15], j + [0, 0, 20], 3.2, 2.8), drum(j + [0, 0, 19], 4.2, 2.2), k=2)
    objs.append(Obj(jar, 'clay', 'jar', j + [0, 0, 10], 15, tex=lambda p, n: -1.4 * ((np.abs(p[:, 2] - 11) < 0.8) | (np.abs(p[:, 2] - 7.5) < 0.6))))
    objs.append(Obj(ball(j + [0, 0, 22], (2.6, 2.6, 1.8)), 'cut', 'jar', j + [0, 0, 22], 5))
    r = V(-62, 46)                                                        # zwój liny na ziemi
    for q in range(3):
        rr = 9.4 - 1.2 * q
        z = 2.4 + 3.1 * q
        f = lambda p, rr=rr, z=z: np.hypot(np.hypot(p[:, 0] - r[0], p[:, 1] - r[1]) - rr, p[:, 2] - z) - 2.1
        objs.append(Obj(f, 'rope', 'coil', r + [0, 0, 4], 15, solid=q == 0,
                        tex=lambda p, n: np.where(((np.arctan2(p[:, 1] - r[1], p[:, 0] - r[0]) * 7 + p[:, 2] * 0.7) % 2) < 0.7, -1.5, 0.4)))


def scene():
    objs = []
    tent(objs); campfire(objs); logs(objs); horse(objs); loot(objs)
    return objs


# ------------------------------------------------------------------ śledzenie promieni
VIEW = np.array([1, 1, 1 / Q]) / math.sqrt(2.5)                           # od sceny do kamery (rzut 2:1, z = 1 px)
RIGHT, FRONT = np.array([1, -1, 0]) / Q, np.array([1, 1, 0]) / Q
LIGHT = -0.62 * RIGHT + 0.36 * FRONT + 0.74 * np.array([0, 0, 1.0])
LIGHT /= np.linalg.norm(LIGHT)


def rot(p, k):
    """obrót modelu o k × 90° jak rotModel w src/data/structures.ts: (x, y) → (−y, x)"""
    p = np.array(p, float)
    for _ in range(k % 4):
        p = np.stack([-p[..., 1], p[..., 0], p[..., 2]], -1)
    return p


def sweep(objs, O, D, tmax, steps=110, eps=0.12):
    """najbliższe trafienie promieni O + tD: (t, numer bryły) – każda bryła osobno, tylko promienie przecinające jej otoczkę"""
    n = len(O)
    T, I = np.full(n, np.inf), np.full(n, -1)
    for i, o in enumerate(objs):
        oc = O - o.c
        b = oc @ D; c = (oc * oc).sum(1) - o.r ** 2
        h = b * b - c
        ids = np.nonzero(h > 0)[0]
        if not len(ids):
            continue
        sq = np.sqrt(h[ids])
        t0, t1 = np.maximum(-b[ids] - sq, 0), np.minimum(-b[ids] + sq, tmax)
        ok = (t1 > t0) & (t0 < T[ids])
        ids, t, t1 = ids[ok], t0[ok], t1[ok]
        for _ in range(steps):
            if not len(ids):
                break
            d = o.f(O[ids] + t[:, None] * D)
            hit = d < eps
            if hit.any():
                w = ids[hit]; better = t[hit] < T[w]
                T[w[better]] = t[hit][better]; I[w[better]] = i
            t = t + np.maximum(d, 0.06) * 0.92
            keep = ~hit & (t < t1) & (t < T[ids])
            ids, t, t1 = ids[keep], t[keep], t1[keep]
    return T, I


def render(objs, k):
    """widok k: obraz RGBA, numer części piksela (−1 tło), podłoże RGBA; kotwica = (ax, ay)"""
    W, H, ax, ay = 560, 360, 280, 200
    xs, ys = np.meshgrid(np.arange(W), np.arange(H))
    sx, sy = (xs + 0.5 - ax).ravel(), (ys + 0.5 - ay).ravel()
    # punkt płaszczyzny z = 0 pod pikselem (układ obrócony), potem w układzie modelu
    gx, gy = (sx / 1 + 2 * sy) / Q, (2 * sy - sx) / Q                      # x − y = √2·sx, x + y = 2√2·sy
    G = np.stack([gx, gy, np.zeros_like(gx)], 1)
    inv = (4 - k) % 4
    D, L = rot(VIEW, inv), rot(LIGHT, inv)
    Gm = rot(G, inv)
    far = 260.0
    T, I = sweep(objs, Gm + far * D, -D, far)
    hit = I >= 0
    P = Gm + (far - np.where(hit, T, 0))[:, None] * D
    tone = np.zeros(len(P)); N = np.zeros((len(P), 3))
    e = 0.45
    for i in np.unique(I[hit]):                                           # normalne z gradientu pola bryły
        s = np.nonzero(I == i)[0]
        g = np.stack([objs[i].f(P[s] + np.eye(3)[a] * e) - objs[i].f(P[s] - np.eye(3)[a] * e) for a in range(3)], 1)
        N[s] = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
    # cień rzucony i zacienienie w szczelinach
    hi = np.nonzero(hit)[0]
    S, _ = sweep(objs, P[hi] + N[hi] * 1.6 + L * 1.2, L, 130, steps=60)
    shadow = np.zeros(len(P), bool); shadow[hi] = np.isfinite(S)
    ao = np.ones(len(P))
    for dist_ in (3.0, 7.0):
        q = P[hi] + N[hi] * dist_
        dm = np.full(len(hi), 99.0)
        for o in objs:
            near = np.nonzero(((q - o.c) ** 2).sum(1) < (o.r + dist_) ** 2)[0]
            if len(near):
                dm[near] = np.minimum(dm[near], o.f(q[near]))
        dm = np.minimum(dm, q[:, 2])
        ao[hi] -= 0.22 * np.clip(1 - dm / dist_, 0, 1)
    rgb = np.zeros((len(P), 3), np.float32)
    px, py = xs.ravel(), ys.ravel()
    fire = V(*FIRE, 14)
    for i in np.unique(I[hit]):
        o = objs[i]; s = np.nonzero(I == i)[0]
        pal = PAL[o.mat]; n = len(pal)
        nl = N[s] @ L
        lit = np.where(shadow[s], np.minimum(nl, 0.0) * 0.5 - 0.12, nl)
        f = (0.36 + 0.54 * lit + 0.10 * N[s][:, 2]) * ao[s] * (n - 1) + 0.5 + o.tone
        if o.tex:
            f = f + o.tex(P[s], N[s]) * (n / 8 + 0.25)
        if o.mat == 'ember':
            f = np.full(len(s), 3.0) + 1.2 * (hs(P[s][:, 0] / 1.5, P[s][:, 1] / 1.5) - 0.3)
        f = np.clip(f, 0.2 if o.mat != 'dark' else 0, n - 1)
        # dithering tylko lekki: przejścia tonów bez szumu na całej powierzchni
        idx = np.clip(np.floor(f + 0.5 + 0.45 * K.BAYER[py[s] % 4, px[s] % 4]), 0, n - 1).astype(int)
        c = pal[idx]
        to = fire - P[s]; dl = np.linalg.norm(to, axis=1)                 # ciepły blask ogniska na najbliższych ściankach
        warm = np.clip(1 - dl / 62, 0, 1) * np.clip((to * N[s]).sum(1) / np.maximum(dl, 1), 0, 1)
        rgb[s] = c + (np.array([255, 170, 80]) - c) * (np.floor(warm * 4 + 0.4) / 4 * 0.42)[:, None]
    parts = {}
    for o in objs:
        parts.setdefault(o.part, len(parts) + 1)
    pid = np.where(hit, np.array([parts[o.part] for o in objs])[np.maximum(I, 0)], -1)
    shape = (H, W)
    rgb, hit2, pid, Z, I2 = rgb.reshape(H, W, 3), hit.reshape(shape), pid.reshape(shape), T.reshape(shape), I.reshape(shape)
    # kontury: wewnętrzny (granica brył z wyraźną różnicą głębi) przyciemnia, zewnętrzny – pełny ciemny piksel
    mat = np.array([hash(o.mat + o.part.rstrip('01234ab')) % 9973 for o in objs])[np.maximum(I2, 0)]
    inner = np.zeros(shape, bool)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        zn = np.roll(Z, (dy, dx), (0, 1)); mn = np.roll(mat, (dy, dx), (0, 1)); hn = np.roll(hit2, (dy, dx), (0, 1))
        dz = np.where(hn & hit2, Z, 0) - np.where(hn & hit2, zn, 0)
        inner |= hit2 & hn & ((dz > 5.5) | ((mn != mat) & (dz > 1.2)))
    rgb[inner] = rgb[inner] * 0.36 + INK * 0.64
    out = np.zeros((H, W, 4), np.uint8)
    out[..., :3] = np.clip(rgb, 0, 255); out[..., 3] = np.where(hit2, 255, 0)
    edge = ~hit2 & ndi.binary_dilation(hit2)
    out[edge] = [*INK, 255]
    _, (iy, ix) = ndi.distance_transform_edt(pid < 0, return_indices=True)
    pid = np.where(edge, pid[iy, ix], pid)
    # podłoże: wydeptana ziemia z poszarpanym brzegiem, popiół przy ogniu, cienie brył
    fl = np.zeros((H * W, 4), np.float32)
    u, v = Gm[:, 0] / Q, Gm[:, 1] / Q
    n1 = K.vnoise(u + 500, v + 500, 22, 31) * 0.6 + K.vnoise(u + 500, v + 500, 7, 32) * 0.4
    reach = np.maximum.reduce([1 - np.hypot(u - FIRE[0], v - FIRE[1]) / 62, 1 - np.hypot((u + 35) / 1.5, v - 18) / 48, 1 - np.hypot((u - 50) / 1.25, v + 72) / 52, 1 - np.hypot(u - 22, v + 20) / 50])
    f = reach * 1.5 + (n1 - 0.5) * 1.2 + K.BAYER[py % 4, px % 4] * 0.16
    dirt = f > 0.30
    d2 = K.hexs(['#4a3324', '#5c402b', '#6e4e33', '#80603f', '#94734e'])
    tn = 2.0 + 2.6 * (K.vnoise(u + 90, v + 90, 9, 44) - 0.5) + 1.6 * (K.hsh(np.floor(u / 1.5).astype(int), np.floor(v / 1.5).astype(int), 5) - 0.5) - 1.2 * (f < 0.40)
    fl[dirt, :3] = K.ramp(d2, tn[dirt], True, px[dirt], py[dirt]); fl[dirt, 3] = 255
    ash = np.hypot(u - FIRE[0], v - FIRE[1]) + 7 * (n1 - 0.5) < 21
    fl[ash, :3] = K.ramp(K.hexs(['#2a2422', '#38302c', '#4a403a', '#5e534a']), (1.2 + 2.2 * (K.hsh(px // 2, py, 8) - 0.5))[ash], True, px[ash], py[ash]); fl[ash, 3] = 255
    gi = np.nonzero(~hit)[0]
    S, _ = sweep([o for o in objs if o.solid or o.mat != 'rope'], Gm[gi] + L * 0.8, L, 170, steps=60)
    sh = np.zeros(H * W, bool); sh[gi] = np.isfinite(S)
    a0 = fl[:, 3] > 0
    fl[sh & a0, :3] *= 0.58
    fl[sh & ~a0] = [14, 16, 12, 96]
    floor = fl.reshape(H, W, 4).astype(np.uint8)
    return out, pid, floor, (ax, ay), parts


def footprint(objs):
    """pola 4×4 teksele zajęte przez bryły między 5 a 34 px nad ziemią; środki części (w polach) z ich rzutu"""
    n = 40
    c = np.arange(-n, n)
    cu, cv = np.meshgrid(c, c, indexing='ij')
    block = np.zeros(cu.shape, bool); foot = {}
    for o in objs:
        m = np.zeros(cu.shape, bool)
        for du in (1, 3):
            for dv in (1, 3):
                for z in (5, 12, 20, 28, 34):
                    p = np.stack([(cu * 4 + du).ravel() * Q, (cv * 4 + dv).ravel() * Q, np.full(cu.size, float(z))], 1)
                    near = ((p - o.c) ** 2).sum(1) < o.r ** 2
                    if near.any():
                        r = np.zeros(cu.size, bool); r[near] = o.f(p[near]) < 0
                        m |= r.reshape(cu.shape)
        foot.setdefault(o.part, np.zeros(cu.shape, bool))
        foot[o.part] |= m
        if o.solid:
            block |= m
    block = ndi.binary_fill_holes(block)
    return block, foot, cu, cv


def main(fast=False):
    objs = scene()
    scr = Path(sys.argv[-1]) if '/' in sys.argv[-1] else OUT          # katalog podglądu
    if fast:
        img, _, fl, _, _ = render(objs, 0)
        o = Image.fromarray(fl); o.alpha_composite(Image.fromarray(img)); o.save(scr / 'camp_fast.png')
        return
    block, foot, cu, cv = footprint(objs)
    OUT.mkdir(parents=True, exist_ok=True)
    views, names, anchor, full = [], None, None, []
    for k in range(4):
        img, pid, fl, anchor, parts = render(objs, k)
        names = list(parts)
        comp = Image.fromarray(fl); comp.alpha_composite(Image.fromarray(img)); full.append(comp)
        tiles = []
        for j in range(len(names) + 1):
            src, m = (fl, fl[..., 3] > 0) if j == 0 else (img, (img[..., 3] > 0) & (pid == j))
            if not m.any():
                continue
            yy, xx = np.nonzero(m)
            y0, y1, x0, x1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
            t = src[y0:y1, x0:x1].copy(); t[~m[y0:y1, x0:x1]] = 0
            tiles.append((j, t, int(x0 - anchor[0]), int(y0 - anchor[1])))
        SW, x, y, h_, place = 512, 0, 0, 0, {}
        for j, t, ox, oy in sorted(tiles, key=lambda q: -q[1].shape[0]):
            h, w = t.shape[:2]
            if x + w > SW:
                x, y, h_ = 0, y + h_ + 1, 0
            place[j] = [x, y, w, h, ox, oy]; x += w + 1; h_ = max(h_, h)
        sheet = np.zeros((y + h_, SW, 4), np.uint8)
        for j, t, _, _ in tiles:
            a, b, w, h = place[j][:4]; sheet[b:b + h, a:a + w] = t
        Image.fromarray(sheet).save(OUT / f'camp_{k + 1}.png', optimize=True)
        views.append([place.get(j) for j in range(len(names) + 1)])
        print('widok', k + 1, sheet.shape, flush=True)
    cen = [None]
    for nme in names:
        m = foot[nme]
        if m.any():
            cen.append([round(float(cu[m].mean() + 0.5), 2), round(float(cv[m].mean() + 0.5), 2)])
        else:
            q = np.mean([o.c for o in objs if o.part == nme], 0); cen.append([round(q[0] / Q / 4, 2), round(q[1] / Q / 4, 2)])
    fire = [FIRE[0] / 4, FIRE[1] / 4]
    meta = dict(anchor=list(anchor), scale=1, texelsPerVoxel=4, block=[[int(a), int(b)] for a, b in zip(cu[block], cv[block])], deck=[], parts=cen, names=names,
                views=views, fire=fire, smoke=fire + [34], note='własny model: tools/camp.py (pola, części i punkty w jednostkach 4 teksele)')
    (OUT / 'camp.json').write_text(json.dumps(meta, separators=(',', ':'), ensure_ascii=False))
    if scr != OUT:
        w, h = full[0].size
        s = Image.new('RGBA', (w * 2, h * 2), (74, 112, 52, 255))
        for k, f in enumerate(full):
            s.alpha_composite(f, ((k % 2) * w, (k // 2) * h))
        s.save(scr / 'camp_views.png')
    print('części', len(names), 'pola', int(block.sum()))


if __name__ == '__main__':
    main('szybko' in sys.argv)
