"""Pałac królewski w Tornemii: wnętrza czterech pięter (palace, palace_2, palace_3, palace_4) i ich wyposażenie.
Parter – przedsionek, sala tronowa, biblioteka, wartownia, kuchnia, sala rady; I piętro – sala balowa i bankietowa; II – komnaty;
III – skarbiec, gabinet króla, sala wojenna, obserwatorium. Potok wnętrza: tornemia_inn.room(). Postacie: src/chars/cityfolk.ts (LOOKS).
Środek głównej osi: u = AX. Kamienne schody reprezentacyjne pod ścianą v = 0 w północno-wschodniej sali (środek ST_U), w dół – otwór z balustradą obok.
Obroty mebli (Iso): 0 – przodem ku +v, 1 – ku +u, 2 – ku −v, 3 – ku −u (RF)."""
import math

import numpy as np

import pixelkit as K
from props2 import Iso
from tornemia_decor import GOLDP, WOOD, _blob, _tube
from tornemia_inn import BASE, BRASS, MAHO, TORCH_H, _edge, counter_top, marble, panels, room, tone
from tornemia_races import VELVET, _candle, _paper
from tornemia_sprites import STONE, trim

U, V, WALL, HI, PH = 1024, 832, 224, 246, 40
AX = 512
IV = ['#7c7480', '#a49ca4', '#c6beC2', '#e0d9d4', '#f2ece2', '#ffffff']
IVORY = K.hexs(['#6e6872', '#918a92', '#b2abb0', '#cec7c6', '#e4ddd6', '#f3eee6', '#fffdf8'])
CRIMSON = K.hexs(['#3a0a12', '#5a101a', '#7c1824', '#9a2430', '#b63a42'])
NAVY = K.hexs(['#0e1630', '#182346', '#24345e', '#344a7c', '#4c669a'])
PINE = K.hexs(['#0e2018', '#173226', '#234836', '#326048', '#487c60'])
RUG = (150, 24, 34)
# schody w górę: bieg ku ścianie v = 0 (podstopnice przodem do widza), oś ST_U, pół szerokości ST_W; ST_N stopni ST_RUN × ST_RISE, podest ST_LAND
ST_U, ST_W, ST_N, ST_RUN, ST_RISE, ST_LAND = 832, 52, 14, 12, 8, 32
ST_V = ST_LAND + ST_N * ST_RUN                    # początek biegu (stopa schodów)
UP_DOOR = (float(ST_U), 14.0)
DOWN = (932, 1012, 104, 164)                      # otwór schodów w dół (u0, u1, v0, v1), wejście od −u
RF = {'vp': 0, 'up': 1, 'vm': 2, 'um': 3}         # kierunek przodu mebla -> obrót Iso


# ------------------------------------------------------------------ meble
def throne():
    """wielki złoty tron: trzy stopnie, lwy na poręczach, wysokie oparcie z promieniami i koroną"""
    g = Iso(150, 190, 75, 146)
    p, W = GOLDP, 17
    g.box(-W, W, -12, 14, 0, 16, p[4], p[3], p[1], lambda f, a, b: p[5] if f != 't' and b > 14 else VELVET[2] if f != 't' and 3 < b < 13 and int(a) % 9 > 1 else None)
    g.box(-W + 4, W - 4, -7, 12, 16, 20, VELVET[4], VELVET[3], VELVET[1])
    g.box(-W, W, -16, -10, 0, 78, p[4], p[3], p[1], lambda f, a, b: VELVET[2 if (int(a / 4) + int(b / 6)) % 2 else 3] if f == 'v' and 4 < a < 2 * W - 4 and 18 < b < 73 else p[5] if f == 'v' and (a < 1 or b > 76) else None)
    for s in (-W, W - 5):
        g.box(s, s + 5, -10, 14, 16, 29, p[5], p[4], p[2])
        _blob(g, (s + 2.5, 14, 32), (4.4, 4.4, 5), p, 1); _blob(g, (s + 2.5, 18, 30), (2.2, 2.4, 2.2), p, 2)
    for s in (-1, 1):
        _tube(g, s * W, -13, 78, 92, 2.6, 1.4, p, 1); _blob(g, (s * W, -13, 94), (3.4, 3.4, 3.4), ['#5a0c14', '#8a141e', '#b8202a', '#d83a3c', '#f06a5a', '#ffb0a0'], 2)
    for i in range(9):                                                       # promienie
        a = math.radians(20 + 17.5 * i)
        for t in np.arange(0, 1, 0.03):
            g.dot(math.cos(a) * (9 + 13 * t), -12, 78 + math.sin(a) * (9 + (17 if i % 2 == 0 else 11) * t), p[5 if t > 0.7 else 4], 1)
    for u in np.arange(-10, 10.1, 0.5):
        for z in np.arange(78, 78 + 11 * math.sqrt(max(0, 1 - (u / 10.5) ** 2)), 0.5):
            g.dot(u, -11, z, p[4 if u < 0 else 3], 2)
    _blob(g, (0, -10, 83), (3.4, 1.5, 3.4), ['#5a0c14', '#8a141e', '#b8202a', '#d83a3c', '#f06a5a', '#ffb0a0'], 3)
    return trim((g.p.done(), g.P(0, 0, 0)))


def bed(pal):
    """łoże z baldachimem: złocone słupy, kotary, haftowana kołdra; wezgłowie od −v"""
    g = Iso(190, 200, 95, 130)
    a, b = 30, 42
    g.box(-a, a, -b, b, 4, 15, MW[4], MW[3], MW[1], lambda f, x, y: GOLDP[3] if f != 't' and 1 < y < 2.6 else None)
    g.box(-a + 2, a - 2, -b + 2, b - 2, 15, 23, '#f6f0e4', '#e2d8c8', '#b8aca0')
    g.box(-a, a, -14, b, 15, 25, pal[3], pal[2], pal[1], lambda f, x, y: GOLDP[4] if (f == 't' and (y < 3 or x < 3 or x > 2 * a - 3 or (x - a) % 14 < 1.4 and y % 14 < 1.4)) or (f != 't' and y < 1.6) else None)
    for s in (-15, 15):
        _blob(g, (s, -27, 26), (12, 8, 4.5), ['#a89c94', '#c4b8ae', '#dcd2c8', '#ece4da', '#f8f2ea', '#ffffff'])
    g.box(-a, a, -b - 3, -b, 0, 58, MW[4], MW[3], MW[1], lambda f, x, y: GOLDP[3] if f == 'v' and (y > 55 or 3 < x < 5 or 2 * a - 5 < x < 2 * a - 3) else None)
    for (u, v) in ((-a, -b), (a, -b), (-a, b), (a, b)):
        _tube(g, u, v, 0, 92, 1.9, 1.7, GOLDP); _blob(g, (u, v, 100), (2.8, 2.8, 3.4), GOLDP, 1)
    for v in np.arange(-b, -b + 16, 0.5):                                      # upięte kotary przy wezgłowiu
        for z in np.arange(16, 88, 0.5):
            if v + b < 16 * (0.45 + 0.55 * abs(z - 40) / 48):
                for u in (-a, a):
                    g.dot(u, v, z, pal[2 + (math.sin(v * 1.7) > 0)], 0.5)
    for (u0, u1, v0, v1) in ((-a, a, b - 1, b), (a - 1, a, -b, b), (-a, a, -b, -b + 1), (-a, -a + 1, -b, b)):   # lambrekin – bez dachu, żeby było widać łoże
        g.box(u0, u1, v0, v1, 86, 94, GOLDP[4], pal[3], pal[2], lambda f, x, y: GOLDP[4] if f != 't' and (y < 1.4 or y > 7) else None)
    return trim((g.p.done(), g.P(0, 0, 0)))


MW = ['#24100a', '#3e1c10', '#5c2c18', '#7e4222', '#a05c30', '#c88a50']


def table(L, feast):
    """długi stół na złoconych nogach (wzdłuż u): biały obrus z czerwonym bieżnikiem i ucztą albo mapa i księgi"""
    g = Iso(L + 90, L // 2 + 90, L // 2 + 45, L // 4 + 48)
    h, d = 18, 17
    for u in np.linspace(-L / 2 + 5, L / 2 - 8, max(2, L // 60)):
        for v in (-d + 2, d - 5):
            g.box(u, u + 3, v, v + 3, 0, h, *[GOLDP[i] for i in (4, 3, 1)])
    if feast:
        g.box(-L / 2, L / 2, -d, d, h - 7, h + 2, '#f6f0e6', '#e2dace', '#b4aaa6', lambda f, a, b: GOLDP[3] if f != 't' and b < 1.4 else (VELVET[2] if (int(a) // 4 + int(b)) % 5 else GOLDP[4]) if f == 't' and abs(b - d) < 4.6 else GOLDP[3] if f == 't' and abs(b - d) < 5.6 else None)
        R = np.random.default_rng(L)
        for i, u in enumerate(np.arange(-L / 2 + 12, L / 2 - 6, 17)):
            for s in (-1, 1):
                _tube(g, u, s * 11.5, h + 2, h + 3, 3.6, 3.8, GOLDP, 1); _blob(g, (u, s * 11.5, h + 3.6), (2.2, 2.2, 1.3), [['#6a3416', '#8a4a20', '#a8642c', '#c8823c', '#dca056', '#f0c480'], ['#28502a', '#3a6e38', '#52904a', '#74b060', '#9cd080', '#c8eca8']][int(R.integers(0, 2))], 2)
                _tube(g, u + 6.5, s * 13, h + 2, h + 6, 0.8, 1.6, GOLDP, 1)
            if i % 3 == 1:
                for q in (-3, 0, 3):
                    _candle(g, u + q, -0.8, h + 4 + (3 if q == 0 else 0))
                _tube(g, u + 0.8, 0, h + 2, h + 5, 3.6, 2, GOLDP, 1)
            elif i % 3 == 2:
                _tube(g, u, 0, h + 2, h + 5, 3, 4.6, GOLDP, 1)
                for (x, y, c) in ((-2, 0, '#c83a3a'), (2, 1, '#6aa83a'), (0, -2, '#e8a030'), (0, 1, '#8a3a9a')):
                    _blob(g, (u + x, y, h + 6.4), (1.8, 1.8, 1.8), [c] * 5 + ['#ffffff'], 3)
            else:
                _blob(g, (u, 0, h + 4.6), (6, 3.4, 3.2), ['#5a2a10', '#7a3e18', '#a05a24', '#c47a34', '#dc9a50', '#f4c07c'], 1)
    else:
        g.box(-L / 2, L / 2, -d, d, h - 3, h + 2, MW[5], MW[4], MW[2], lambda f, a, b: GOLDP[3] if (f != 't' and 1 < b < 2.2) or (f == 't' and (abs(b - d) > d - 1.4 or a < 1.4 or a > L - 1.4)) else MW[4] if f == 't' and int(b) % 7 == 0 else None)
        _paper(g, -L / 4, -11, L / 2, 22, h + 2, '#4a7a9a')
        for (u, v, c) in ((-10, -5, '#c83a3a'), (8, 4, '#3a6ac8'), (18, -6, '#c83a3a'), (-20, 5, '#3a6ac8')):
            _tube(g, u, v, h + 2.6, h + 7, 1.4, 0.6, [c] * 5 + ['#ffffff'], 2)
        for s in (-1, 1):
            _candle(g, s * (L / 2 - 8), -5, h + 2)
            g.box(s * (L / 2 - 12) - 4, s * (L / 2 - 12) + 4, 3, 9, h + 2, h + 5, ['#8a2a2a', '#2a4a8a'][s > 0], '#e8dcc0', '#b8a888')
    return trim((g.p.done(), g.P(0, 0, 0)))


def chair(rot):
    """złocone krzesło z czerwonym obiciem; rot 0 – twarzą ku +v"""
    g = Iso(50, 80, 25, 54, rot)
    p = GOLDP
    for (u, v) in ((-7, -7), (5, -7), (-7, 5), (5, 5)):
        g.box(u, u + 2, v, v + 2, 0, 12, p[4], p[3], p[1])
    g.box(-7, 7, -7, 7, 11, 13, p[4], p[3], p[1])
    g.box(-6, 6, -5, 6, 13, 15, VELVET[4], VELVET[3], VELVET[1])
    g.box(-7, 7, -8, -5.5, 12, 38, p[4], p[3], p[1], lambda f, a, b: VELVET[3 if (int(a / 3) + int(b / 4)) % 2 else 2] if f == 'v' and 2 < a < 12 and 4 < b < 23 else None)
    for s in (-6.5, 6.5):
        _blob(g, (s, -6.8, 39), (1.6, 1.6, 1.8), p, 1)
    return trim((g.p.done(), g.P(0, 0, 0)))


def sofa(rot):
    """kanapa: złocona rama, czerwony pikowany aksamit; rot 0 – twarzą ku +v"""
    g = Iso(110, 100, 55, 58, rot)
    p = GOLDP
    for (u, v) in ((-29, -8), (26, -8), (-29, 6), (26, 6)):
        g.box(u, u + 3, v, v + 3, 0, 6, p[4], p[3], p[1])
    g.box(-29, 29, -8, 9, 5, 8, p[4], p[3], p[1])
    g.box(-27, 27, -5, 8, 8, 14, VELVET[4], VELVET[3], VELVET[1], lambda f, a, b: VELVET[2] if f == 't' and abs(a % 18 - 0.4) < 0.6 else None)
    q = lambda f, a, b: p[4] if b > 23 else (p[5] if a % 9 < 1.2 and b % 8 < 1.2 else VELVET[2] if (a + b) % 9 < 1 or (a - b) % 9 < 1 else None)
    g.box(-29, 29, -10, -5, 8, 33, p[5], VELVET[3], VELVET[1], q)
    for s in (-29, 25):
        g.box(s, s + 4, -6, 9, 8, 21, p[5], VELVET[3], VELVET[2], lambda f, a, b: p[4] if b > 11.4 else None)
    return trim((g.p.done(), g.P(0, 0, 0)))


def hearth(k):
    """wolno stojący kominek z białego marmuru ze złotym lwim kartuszem (front ku +v), 3 klatki ognia"""
    g = Iso(130, 190, 65, 146)
    fire = ['#3a120a', '#8a240c', '#d8541a', '#ff9a2a', '#ffd860', '#fff4b8']

    def face(f, a, z):
        if f != 'v':
            return None
        x = a - 32
        if abs(x) < 17 and z < 24 + math.sqrt(max(0, 1 - (x / 17) ** 2)) * 9:
            t = z / (15 + 9 * math.sin(x * 0.55 + k * 2.1) + 5 * math.sin(x * 1.3 - k * 2.6))
            return ['#1a0e0c', '#2a1610'][int(z) % 6 == 0] if t > 1 else fire[int(max(0, min(5, 5.4 - t * 4.6 - abs(x) / 9)))]
        if abs(x) < 19.5 and z < 26 + math.sqrt(max(0, 1 - (x / 19.5) ** 2)) * 10:
            return GOLDP[3]
        return IV[3] if abs(abs(x) - 26) < 3 and 6 < z < 34 else None
    g.box(-38, 38, -8, 15, 0, 4, IV[4], IV[3], IV[1])
    g.box(-32, 32, -8, 7, 4, 46, IV[5], IV[4], IV[2], face)
    g.box(-36, 36, -8, 11, 46, 51, IV[5], IV[4], IV[2], lambda f, a, b: GOLDP[3] if f != 't' and b < 1.5 else None)
    g.box(-24, 24, -8, 3, 51, 100, IV[4], IV[4], IV[2], lambda f, a, b: GOLDP[3] if f == 'v' and (3 < a < 4.6 or 43.4 < a < 45 or 3 < b < 4.6 or 43 < b < 44.6) else None)
    g.box(-27, 27, -8, 6, 100, 105, IV[5], IV[4], IV[2], lambda f, a, b: GOLDP[4] if f != 't' and 1.4 < b < 3 else None)
    for u in np.arange(-10, 10.1, 0.5):
        for z in np.arange(-12, 12.1, 0.5):
            if (u / 10) ** 2 + (z / 12) ** 2 < 1:
                g.dot(u, 3.6, 76 + z, GOLDP[4] if (u / 10) ** 2 + (z / 12) ** 2 > 0.74 else VELVET[2], 1)
    _blob(g, (0, 4, 76), (4.5, 2.5, 6), GOLDP, 3)
    for s in (-28, 28):
        _candle(g, s, 4, 51)
    return trim((g.p.done(), g.P(0, 0, 0)))


def chest():
    g = Iso(70, 70, 35, 44)
    g.box(-15, 15, -9, 9, 0, 13, MW[4], MW[3], MW[1], lambda f, a, b: GOLDP[3] if f != 't' and (a % 13 < 2.4 or b < 1.4 or b > 11.4) else None)
    R = np.random.default_rng(5)
    for _ in range(150):
        u, v = R.uniform(-13, 13), R.uniform(-7, 7)
        z = 13 + 5 * (1 - (u / 15) ** 2) * (1 - (v / 9) ** 2) * R.uniform(0.6, 1)
        g.box(u, u + 1.4, v, v + 1.4, z, z + 0.5, GOLDP[int(R.integers(3, 6))], GOLDP[3], GOLDP[2])
    for (u, v, c) in ((-6, 3, '#d83a3c'), (5, 4, '#3a8ad8'), (0, -2, '#3aa85a')):
        _blob(g, (u, v, 18), (2, 2, 2), [c] * 4 + ['#ffffff'] * 2, 3)
    g.box(-15, 15, -12, -9, 12, 30, MW[4], MW[3], MW[1], lambda f, a, b: GOLDP[3] if a % 13 < 2.4 or b > 16 else None)
    return trim((g.p.done(), g.P(0, 0, 0)))


def pedestal():
    """korona na aksamitnej poduszce"""
    g = Iso(60, 90, 30, 70)
    g.box(-11, 11, -11, 11, 0, 5, IV[4], IV[3], IV[1]); g.box(-8, 8, -8, 8, 5, 28, IV[5], IV[4], IV[2], lambda f, a, b: GOLDP[3] if 2 < a < 3.2 or 13 < a < 14.2 else None)
    g.box(-10, 10, -10, 10, 28, 31, GOLDP[5], GOLDP[4], GOLDP[2])
    _blob(g, (0, 0, 33), (8, 8, 3), VELVET, 1)
    for a in np.linspace(0, 2 * math.pi, 160):
        top = 41 + 5 * abs(math.cos(a * 2.5))
        for z in np.arange(35, top, 0.5):
            g.dot(6 * math.cos(a), 6 * math.sin(a), z, '#d83a3c' if abs(z - 37.5) < 1 and int(a * 5) % 3 == 0 else GOLDP[4 if math.sin(a) > 0 else 2], 3 if math.sin(a) + math.cos(a) > 0 else 0)
    return trim((g.p.done(), g.P(0, 0, 0)))


def harp():
    g = Iso(70, 110, 35, 90)
    _tube(g, 0, 0, 0, 4, 8, 7, MW)
    for t in np.arange(0, 1, 0.008):
        _blob(g, (-13 + 2 * math.sin(t * 3), 0, 4 + 62 * t), (2, 2, 2), GOLDP, 1)
        _blob(g, (-13 + 27 * t, 0, 66 - 16 * t + 7 * math.sin(t * math.pi * 1.4)), (2, 2, 2), GOLDP, 1)
        _blob(g, (14 - 20 * t, 0, 50 - 46 * t), (2.6, 2.6, 2.2), GOLDP, 1)
    for i in range(8):
        u = -10 + i * 2.9
        for z in np.arange(8 + max(0, (u + 6) * 2.2), 64 - (u + 13) * 0.4, 0.5):
            g.dot(u, 0, z, '#fdf4d8', 0)
    return trim((g.p.done(), g.P(0, 0, 0)))


def globe():
    g = Iso(60, 80, 30, 62)
    for i in range(3):
        a = i * 2.1
        for t in np.arange(0, 1, 0.03):
            _blob(g, (9 * (1 - t) * math.cos(a), 9 * (1 - t) * math.sin(a), 16 * t), (1.5, 1.5, 1.5), MW)
    _tube(g, 0, 0, 14, 17, 9, 11, GOLDP)
    _blob(g, (0, 0, 27), (11, 11, 11), ['#163a5c', '#1e5280', '#2c70a4', '#4490c0', '#74b6d8', '#c4e6f4'], 1)
    for (a, z, r) in ((0.3, 30, 4), (1.1, 25, 5), (1.6, 32, 3.4), (-0.3, 22, 3)):
        q = math.sqrt(max(0, 121 - (z - 27) ** 2))
        _blob(g, (q * math.cos(a), q * math.sin(a), z), (r * 0.7, r * 0.7, r * 0.7), ['#3a6a34', '#4e8440', '#6aa04e', '#8abc62', '#aad480', '#d0f0a8'], 2)
    return trim((g.p.done(), g.P(0, 0, 0)))


def telescope():
    g = Iso(90, 110, 45, 88)
    for i in range(3):
        a = i * 2.1 + 0.5
        for t in np.arange(0, 1, 0.02):
            _blob(g, (13 * (1 - t) * math.cos(a), 13 * (1 - t) * math.sin(a), 38 * t), (1.5, 1.5, 1.5), MW)
    for t in np.arange(0, 1, 0.012):
        r = 3 if t < 0.3 else 4 if t < 0.65 else 5
        _blob(g, (0, 18 - 38 * t, 32 + 36 * t), (r, r, r), GOLDP if int(t * 10) % 3 else MW, 1)
    return trim((g.p.done(), g.P(0, 0, 0)))


def bath():
    """marmurowa sadzawka kąpielowa z parującą wodą i płatkami róż"""
    g = Iso(230, 150, 115, 78)
    g.box(-52, 52, -34, 34, 0, 14, IV[5], IV[4], IV[2], lambda f, a, b: GOLDP[3] if f != 't' and 10 < b < 11.6 else None)
    R = np.random.default_rng(3)
    for u in np.arange(-46, 46.1, 0.5):
        for v in np.arange(-28, 28.1, 0.5):
            k = math.sin(u * 0.3 + math.sin(v * 0.24) * 2)
            c = '#dff6fa' if k > 0.97 else '#8ad0dc' if k > 0.5 else '#5cb0c4' if k > -0.5 else '#48a0b8'
            g.dot(u, v, 14.2, IV[1] if min(u + 46, 46 - u, v + 28, 28 - v) < 1.4 else c, 2)
    for _ in range(46):
        u, v = R.uniform(-42, 42), R.uniform(-24, 24)
        g.box(u, u + 1.6, v, v + 1, 14.4, 14.6, ['#e03a5a', '#f07a94', '#ffc0cc'][int(R.integers(0, 3))], '#e03a5a', '#e03a5a')
        for q in (0, 1):
            g.dot(u + q, v, 14.6, '#f07a94', 4)
    for s in (-1, 1):
        _blob(g, (s * 44, -30, 20), (4, 4, 5), GOLDP, 3)
    return trim((g.p.done(), g.P(0, 0, 0)))


MARBLE = ['#5c5862', '#86808a', '#aaa4a8', '#cbc5c2', '#e4ded6', '#f8f4ec']


def _vein(a, b, seed):
    """żyłka marmuru w punkcie (a, b)"""
    return abs(math.sin(a * 0.11 + b * 0.23 + 2.2 * math.sin(a * 0.05 + seed) + 1.6 * math.sin(b * 0.09 + seed * 2))) < 0.07


def _baluster(g, u, v, z, bias=0.0):
    """toczona marmurowa tralka (wys. 20)"""
    for (z0, z1, r0, r1) in ((0, 2, 2.0, 2.0), (2, 7, 1.0, 2.0), (7, 12, 2.0, 0.9), (12, 17, 0.9, 1.3), (17, 20, 2.0, 2.0)):
        _tube(g, u, v, z + z0, z + z1, r0, r1, MARBLE, bias)


def stair_step(k):
    """jeden stopień schodów (wspólny dla całego biegu): podstopnica z listwą, stopnica z noskiem, czerwony chodnik ze złotym prętem
    i lewa balustrada; kotwica – środek przedniej krawędzi na wysokości niższego stopnia"""
    W, r, h = ST_W, ST_RUN, ST_RISE
    g = Iso(2 * W + r + 40, W + r + 70, W + r + 14, W // 2 + 52)
    def pat(f, a, b):
        u = a - W
        if abs(u) < 26:                                                          # chodnik
            if f == 'v' and b < 1.6:
                return GOLDP[4 if int(a) % 9 else 5]
            if abs(u) > 22.5:
                return GOLDP[4 if f == 't' else 3]
            d = (abs(u) / 7 + (b if f == 't' else r + b) / 10) % 2
            return GOLDP[3] if d < 0.22 and f == 't' else VELVET[3 if f == 't' else 2]
        if f == 't':
            return MARBLE[3] if _vein(a, b + k * r, 3) else MARBLE[5] if b > r - 2 else MARBLE[4]
        if f == 'v':
            return MARBLE[5] if b > h - 2 else MARBLE[1] if b > h - 3.2 else MARBLE[2] if _vein(a, b, 5) else MARBLE[3]
        return None
    g.box(-W, W, -r, 0, 0, h, MARBLE[4], MARBLE[3], MARBLE[1], pat)
    g.box(-W, W, 0, 1.2, h - 2, h, MARBLE[5], MARBLE[4], MARBLE[2], lambda f, a, b: (GOLDP[4] if 22.5 < abs(a - W) < 26 else VELVET[4] if abs(a - W) <= 22.5 else None))
    _stair_rail(g, -W + 3)
    return trim((g.p.done(), g.P(0, 0, 0)))


def _stair_rail(g, u):
    """odcinek balustrady na jednym stopniu: podwalina, dwie tralki, ukośny pochwyt z marmuru ze złotą listwą"""
    r, h = ST_RUN, ST_RISE
    for t in np.arange(0, r + 0.01, 0.5):                                         # t – od przedniej krawędzi w głąb
        z = h * (t / r) + 1
        g.box(u - 3, u + 3, -t, -t + 0.5, z + 4, z + 8.5, MARBLE[4], MARBLE[3], MARBLE[1])
        g.box(u - 3.4, u + 3.4, -t, -t + 0.5, z + 27, z + 31, MARBLE[5], MARBLE[4], MARBLE[2], lambda f, a, b: GOLDP[4 if f == 't' else 3] if (f == 't' and 2.6 < a < 4.2) or (f == 'u' and b < 1.4) else None)
    for t in (3, 9):
        _baluster(g, u, -t, h * (t / r) + 8, 0.2)


def stair_rail():
    """prawa balustrada jednego stopnia – osobno, bo zasłania stojących na schodach"""
    g = Iso(50, 90, 25, 60)
    _stair_rail(g, 0)
    return trim((g.p.done(), g.P(0, 0, 0)))


def stair_side():
    """prawy bok schodów (lico +u): marmurowe płyciny w złotych ramach, ząbkowany profil stopni; kotwica – stopa schodów"""
    L, T = ST_V, ST_N * ST_RISE
    g = Iso(L + 30, L // 2 + T + 40, 12, L // 2 + T + 16)
    prof = lambda v: min(T, (int((L - v) // ST_RUN) + 1) * ST_RISE)
    for v in np.arange(0, L, 0.5):
        P_ = prof(v)
        x = v % 42
        for z in np.arange(0, P_, 0.5):
            fr = min(x - 5, 37 - x, z - 9, P_ - 9 - z)
            c = MARBLE[4] if z > P_ - 3 else MARBLE[1] if z > P_ - 4 else MARBLE[3] if z < 6 else MARBLE[1] if z < 7 else GOLDP[3] if 0 <= fr < 1.2 else MARBLE[1] if 1.2 <= fr < 2.2 else MARBLE[1 if _vein(v, z * 2, 1) else 3] if fr >= 2.2 else MARBLE[2]
            g.dot(0, v - L, z, c)
    return trim((g.p.done(), g.P(0, 0, 0)))


def stair_landing():
    """podest z arkadą: dwuskrzydłowe złocone drzwi w marmurowym portalu z frontonem; kotwica – środek przedniej krawędzi podestu na jego wysokości"""
    W, L = ST_W, ST_LAND
    g = Iso(2 * W + L + 60, 260, W + L + 22, 200)
    g.box(-W, W, -L, 0, -4, 0, MARBLE[4], MARBLE[3], MARBLE[1], lambda f, a, b: (GOLDP[4] if abs(a - W) > 22.5 else VELVET[3]) if f == 't' and abs(a - W) < 26 else MARBLE[3] if f == 't' and _vein(a, b, 7) else None)
    y = -L
    for s in (-1, 1):                                                              # kolumny portalu
        g.box(s * 27 - 5, s * 27 + 5, y, y + 8, 0, 5, MARBLE[5], MARBLE[4], MARBLE[2])
        _tube(g, s * 27, y + 4, 5, 60, 3.6, 3.0, MARBLE, 0.2)
        g.box(s * 27 - 5, s * 27 + 5, y, y + 8, 60, 64, GOLDP[5], GOLDP[4], GOLDP[2])
    g.box(-34, 34, y, y + 8, 64, 71, MARBLE[5], MARBLE[4], MARBLE[2], lambda f, a, b: GOLDP[3] if f != 't' and 2 < b < 3.6 else None)
    for q in np.arange(0, 15, 0.5):                                                # fronton
        w = 33 * (1 - q / 15)
        g.box(-w, w, y, y + 7, 71 + q, 71.5 + q, MARBLE[5], MARBLE[4], MARBLE[2], lambda f, a, b, w=w, q=q: GOLDP[3] if f == 'v' and (a < 2.4 or a > 2 * w - 2.4 or q < 1) else None)
    _blob(g, (0, y + 7, 76), (4, 1.6, 4), GOLDP, 2)
    def door(f, a, b):
        x = a - 22
        if f != 'v':
            return None
        if b > 36 + math.sqrt(max(0, 1 - (x / 22) ** 2)) * 22:
            return MARBLE[3]
        if abs(x) < 0.8:
            return '#1c0e08'
        q = (abs(x) - 1) % 20
        e = min(q - 3, 17 - q, b % 27 - 3, 24 - b % 27)
        return GOLDP[4] if 0 <= e < 1.2 else MW[4 if e > 1.2 else 3]
    g.box(-22, 22, y, y + 2, 0, 60, MW[3], MW[3], MW[2], door)
    for s in (-1, 1):
        _blob(g, (s * 4, y + 3, 24), (1.6, 1.2, 1.6), GOLDP, 3)
    for s in (-1, 1):                                                              # balustrada podestu po bokach
        for v in np.arange(-L + 5, -1, 6):
            _baluster(g, s * (W - 3), v, 0, 0.2)
        g.box(s * (W - 3) - 3.4, s * (W - 3) + 3.4, -L, 0, 20, 24, MARBLE[5], MARBLE[4], MARBLE[2], lambda f, a, b: GOLDP[4] if f == 't' and 2.6 < a < 4.2 else None)
    return trim((g.p.done(), g.P(0, 0, 0)))


def newel():
    """słup balustrady u stóp schodów: cokół z płyciną i złota kula"""
    g = Iso(50, 90, 25, 72)
    g.box(-8, 8, -8, 8, 0, 5, MARBLE[5], MARBLE[4], MARBLE[2])
    g.box(-6.5, 6.5, -6.5, 6.5, 5, 36, MARBLE[5], MARBLE[4], MARBLE[1], lambda f, a, b: GOLDP[3] if f != 't' and ((2 < a < 11 and (3 < b < 4.4 or 26 < b < 27.4)) or (3 < b < 27.4 and (2 < a < 3.2 or 9.8 < a < 11))) else None)
    g.box(-8, 8, -8, 8, 36, 40, MARBLE[5], MARBLE[4], MARBLE[2])
    _tube(g, 0, 0, 40, 43, 4, 2.4, GOLDP, 1); _blob(g, (0, 0, 48), (6, 6, 6), GOLDP, 2)
    return trim((g.p.done(), g.P(0, 0, 0)))


def case(kind, rot):
    """szklana gablota z mieczami na aksamicie (długość wzdłuż u, przód ku +v): mahoniowa podstawa, złocone krawędzie; kind – zestaw"""
    g = Iso(130, 130, 65, 84, rot)
    L, D, z0, z1 = 30, 11, 17, 50
    g.box(-L, L, -D, D, 0, 4, MW[3], MW[2], MW[1])
    g.box(-L + 1, L - 1, -D + 1, D - 1, 4, z0, MW[4], MW[3], MW[1], lambda f, a, b: GOLDP[3] if f != 't' and (b > 11 or min(a % 19.3 - 3, 16 - a % 19.3, b - 2, 10 - b) >= 0 and min(a % 19.3 - 3, 16 - a % 19.3, b - 2, 10 - b) < 1) else None)
    for u in np.arange(-L + 2, L - 2, 0.5):                                         # pochylony aksamitny pulpit
        for t in np.arange(0, 1, 0.025):
            v, z = D - 3 - 12 * t, z0 + 1 + 24 * t
            g.dot(u, v, z, VELVET[2 + (int(u / 6) + int(t * 5)) % 2], 0)
    sets = [((-17, '#e4eaf2', 4), (0, '#e4eaf2', 4), (17, '#e4eaf2', 4)), ((-14, '#a8d8f0', 4), (12, '#f0c070', 5)), ((0, '#ffe9a6', 5), (-19, '#c4ccd8', 3), (19, '#c4ccd8', 3))][kind]
    for (u, blade, gi) in sets:                                                    # miecze ostrzem w dół
        big = 1.0 if kind != 2 or u == 0 else 0.8
        for t in np.arange(0.08, 0.08 + 0.62 * big, 0.012):
            v, z = D - 3 - 12 * t, z0 + 1 + 24 * t
            w = 1.6 if t > 0.14 else 0.6
            for q in np.arange(-w, w + 0.1, 0.5):
                g.dot(u + q, v, z, '#ffffff' if abs(q) < 0.4 else blade if q < 0 else '#8a94a6', 2)
        t = 0.08 + 0.62 * big
        v, z = D - 3 - 12 * t, z0 + 1 + 24 * t
        for q in np.arange(-5, 5.1, 0.5):
            g.dot(u + q, v, z, GOLDP[gi], 3); g.dot(u + q, v - 0.4, z + 0.8, GOLDP[gi - 1], 3)
        for q in np.arange(0, 0.2, 0.012):
            for w in (-0.5, 0, 0.5):
                g.dot(u + w, v - 12 * q, z + 24 * q, MW[1 if int(q * 60) % 3 else 4], 3)
        _blob(g, (u, v - 2.6, z + 5.6), (1.5, 1.5, 1.5), ['#5a0c14', '#8a141e', '#b8202a', '#d83a3c', '#f06a5a', '#ffb0a0'] if kind == 1 else GOLDP, 4)
    for (u, v) in ((-L, -D), (L - 1.4, -D), (-L, D - 1.4), (L - 1.4, D - 1.4)):      # złocony szkielet
        g.box(u, u + 1.4, v, v + 1.4, z0, z1, GOLDP[5], GOLDP[4], GOLDP[2])
    for z in (z0, z1):
        for (u0, u1, v0, v1) in ((-L, L, D - 1.2, D), (-L, L, -D, -D + 1.2), (-L, -L + 1.2, -D, D), (L - 1.2, L, -D, D)):
            g.box(u0, u1, v0, v1, z, z + 1.6, GOLDP[5], GOLDP[4], GOLDP[2])
    for (a, b) in ((-20, 9), (6, 12)):                                              # odblaski szkła
        for t in np.arange(0, 22, 0.5):
            if int(t * 2) % 5:
                g.dot(a + t * 0.45, D, z0 + 6 + t, '#f2fbff', 6)
                if b > 10:
                    g.dot(a + 3 + t * 0.45, D, z0 + 6 + t, '#dcf0f8', 6)
    return trim((g.p.done(), g.P(0, 0, 0)))


SAND = ['#5a4a3a', '#84705a', '#a89076', '#c8b094', '#e0cdb0', '#f4e8d0']
JADE = ['#17322c', '#27584a', '#3c7e68', '#62a488', '#98ccb0', '#d4f0e0']


def pstatue(kind, rot):
    """posąg pałacowy przodem ku +v (obracany, więc zawsze patrzy na dywan albo środek sali): 0 – król z mieczem (brąz),
    1 – dama z dzbanem (biały marmur), 2 – rycerz z tarczą (stal), 3 – mędrzec z księgą (piaskowiec), 4 – gryf (jadeit), 5 – jeleń (złocony)"""
    g = Iso(90, 150, 45, 122, rot)
    pal = [['#2e2018', '#5a3c22', '#86602e', '#b08a44', '#d8b468', '#f4dca0'], MARBLE, ['#2a3040', '#465066', '#69768e', '#94a2b6', '#c0ccda', '#f0f6fc'], SAND, JADE, GOLDP][kind]
    b = lambda c, r, p=pal, bias=0.0: _blob(g, c, r, p, bias)
    if kind in (1, 4):                                                              # okrągły cokół
        _tube(g, 0, 0, 0, 5, 16, 16, MARBLE); _tube(g, 0, 0, 5, 24, 13, 13, MARBLE)
        for z in (8, 20):
            _tube(g, 0, 0, z, z + 1.4, 13.4, 13.4, GOLDP, 0.1)
        for r_ in np.arange(0, 15, 0.4):
            for a in np.linspace(0, 2 * math.pi, int(r_ * 14) + 6):
                g.dot(r_ * math.cos(a), r_ * math.sin(a), 27, MARBLE[4], 0.4)
        _tube(g, 0, 0, 24, 27, 15, 15, MARBLE, 0.1)
    else:
        dk = kind == 5
        st = ['#1c1a22', '#2c2a34', '#403c4a', '#565060', '#6e6878', '#8a8494'] if dk else MARBLE
        g.box(-16, 16, -16, 16, 0, 5, st[5], st[4], st[2]); g.box(-14, 14, -14, 14, 5, 24, st[5], st[4], st[2], lambda f, a, c: GOLDP[3] if f == 'v' and (abs(c - 9.5) < 2 and abs(a - 14) < 8 and int(a) % 3 or abs(a - 14) > 11 and abs(a - 14) < 12.2) else None)
        g.box(-16, 16, -16, 16, 24, 27, st[5], st[4], st[2])
    z = 27
    if kind in (0, 2):
        for s in (-1, 1):
            _tube(g, 4 * s, 0, z, z + 17, 3.2, 3.8, pal); b((4 * s, 2.4, z + 2), (3, 5, 2.4))
        _tube(g, 0, 0, z + 14, z + 23, 8, 6.2, pal)
        for a in np.arange(-9, 9.1, 0.5):                                            # płaszcz z tyłu
            for q in np.arange(z + 2, z + 41, 0.5):
                g.dot(a, -6 - 1.2 * math.sin(a * 0.9), q, _shd(pal, 0.34 + 0.12 * math.sin(a * 1.5)), 0)
        b((0, 0, z + 32), (7.6, 5.4, 9))
        for s in (-1, 1):
            b((8.4 * s, 0, z + 38), (3.8, 3.8, 3.6))
        b((0, 0.6, z + 48), (4.6, 4.8, 5.6), pal, 1)
        if kind == 0:
            for a in np.linspace(0, 2 * math.pi, 9)[:-1]:
                _tube(g, 4.4 * math.cos(a), 4.4 * math.sin(a), z + 51, z + 56, 1.1, 0.5, GOLDP, 2)
            b((0, 4.6, z + 43), (2.8, 2, 4.4), pal, 2)                                # broda
            for s in (-1, 1):
                b((5 * s, 5, z + 30), (2.4, 5, 2.6), pal, 1)
            _tube(g, 0, 9.5, z, z + 27, 0.8, 1.5, pal, 3); g.box(-5, 5, 9, 10.2, z + 27, z + 29, pal[5], pal[4], pal[2]); b((0, 9.5, z + 33), (1.5, 1.5, 3.4), pal, 4)
        else:
            b((0, 0.4, z + 50.4), (5.2, 5.4, 4.6), pal, 2)
            for q in np.arange(-2.6, 2.7, 0.5):
                g.dot(q, 5.8, z + 48, pal[0], 5)
            for t in np.arange(0, 1, 0.04):                                          # kita
                b((0, -1 - 7 * t, z + 56 - 5 * t * t), (1.6, 1.6, 2), ['#5a0c14', '#8a141e', '#b8202a', '#d83a3c', '#f06a5a', '#ffb0a0'], 2)
            for a in np.arange(-6.5, 6.6, 0.4):                                      # tarcza w lewej ręce
                for q in np.arange(0, 24, 0.4):
                    if abs(a) < 6.5 - max(0, 9 - q) * 0.68:
                        g.dot(9 + a * 0.8, 7.6 - abs(a) * 0.12, z + 9 + q, GOLDP[4] if abs(a) > 5.4 - max(0, 9 - q) * 0.68 or q > 22.6 else GOLDP[3] if abs(a) < 1 or abs(q - 15) < 1 else VELVET[3], 4)
            _tube(g, -11, 3, z, z + 56, 0.9, 0.9, pal, 2); _tube(g, -11, 3, z + 56, z + 65, 2.2, 0.2, pal, 3); b((-10, 2, z + 30), (2.6, 3, 2.6), pal, 3)
    elif kind in (1, 3):
        _tube(g, 0, 0, z, z + 28, 9 if kind == 1 else 9.6, 5 if kind == 1 else 6.4, pal)
        for a in np.arange(0, 2 * math.pi, 0.5):                                      # fałdy szaty
            for q in np.arange(0, 26, 0.5):
                r_ = (9.2 if kind == 1 else 9.8) - 3.9 * q / 28
                g.dot(r_ * math.cos(a), r_ * math.sin(a), z + q, _shd(pal, 0.26), 0.3)
        b((0, 0, z + 34), (5.6 if kind == 1 else 7, 4.4 if kind == 1 else 5.4, 8))
        b((0, 0.6, z + 48), (4.2, 4.4, 5.2), pal, 1)
        if kind == 1:
            b((0, -2, z + 50), (4.8, 4.6, 5), pal, 1); b((0, -5.4, z + 53), (2.6, 2.6, 2.6), pal, 1)     # upięte włosy
            for t in np.arange(0, 1, 0.05):                                          # ręce podtrzymują dzban na ramieniu
                b((-6 - 3 * math.sin(t * 3.1), 0, z + 38 + 14 * t), (1.7, 1.7, 1.7), pal, 1); b((6 - 9 * t, 3 + 2 * t, z + 38 - 6 * t), (1.7, 1.7, 1.7), pal, 2)
            b((-10, 0, z + 53), (4.6, 4.6, 5.4), GOLDP, 2); _tube(g, -10, 0, z + 57, z + 61, 1.8, 3, GOLDP, 3)
        else:
            _tube(g, 0, 0, z + 50, z + 55, 5.2, 3.4, pal, 2)                            # czapka uczonego
            b((0, 4.6, z + 41), (3, 2.2, 7), ['#8a8078', '#a89e94', '#c4bab0', '#dcd4ca', '#f0eae0', '#ffffff'], 3)
            for s in (-1, 1):
                b((6 * s, 3, z + 31), (2.6, 5, 2.8), pal, 1)
            for q in np.arange(-7, 7.1, 0.5):                                        # otwarta księga
                for t in np.arange(0, 1, 0.08):
                    g.dot(q, 7 + 5 * t, z + 32 - 3 * t + abs(q) * 0.14, '#8a2a2a' if abs(q) > 6.4 or t > 0.9 else '#fff8e4' if int(t * 12) % 3 else '#c8b890', 5)
    elif kind == 4:                                                                  # gryf: siedzący lew z głową orła i skrzydłami
        b((0, -5, z + 8), (7, 7, 8)); b((0, 0, z + 16), (6, 6, 10))
        for s in (-1, 1):
            _tube(g, 3.6 * s, 6, z, z + 15, 2.2, 2.8, pal); b((3.6 * s, 8, z + 1.6), (2.6, 3.2, 1.8)); b((6.4 * s, -3, z + 5), (2.8, 6, 4))
            for t in np.arange(0, 1, 0.02):                                          # uniesione skrzydło
                for q in np.arange(0, 1, 0.05):
                    if q < 0.35 + 0.65 * (1 - t) or t < 0.2:
                        g.dot((6 + 10 * t) * s, -4 - 9 * q, z + 16 + 26 * t - 14 * q, pal[2 + (int(q * 8) % 2) + (t > 0.6)], 0.5)
        b((0, 3, z + 29), (5, 5.4, 6), pal, 1); _tube(g, 0, 8.6, z + 24, z + 28, 0.6, 2, GOLDP, 4)
        for s in (-1, 1):
            _tube(g, 3 * s, 1, z + 33, z + 38, 1.6, 0.4, pal, 2); g.dot(2.6 * s, 7.6, z + 30, GOLDP[5], 6)
    else:                                                                           # jeleń z porożem
        b((0, -4, z + 17), (5, 11, 6))
        for (u, v) in ((-3, 4), (3, 4), (-3, -12), (3, -12)):
            _tube(g, u, v, z, z + 15, 1.3, 1.9, pal)
        for t in np.arange(0, 1, 0.06):
            b((0, 5 + 4 * t, z + 20 + 13 * t), (3.4 - t, 3.4 - t, 3.4), pal, 1)
        b((0, 11, z + 35), (2.8, 5, 3), pal, 2)
        for s in (-1, 1):
            b((3.6 * s, 8, z + 37), (2, 1, 1.4), pal, 2)
            for t in np.arange(0, 1, 0.03):
                b((s * (2 + 9 * math.sin(t * 1.7)), 7 - 3 * t, z + 38 + 17 * t), (0.9, 0.9, 0.9), pal, 2)
            for (t0, du, dz) in ((0.3, 1, 7), (0.6, 3, 7), (0.5, -4, 6)):
                for t in np.arange(0, 1, 0.08):
                    b((s * (2 + 9 * math.sin(t0 * 1.7) + du * t), 7 - 3 * t0 + 2 * t, z + 38 + 17 * t0 + dz * t), (0.8, 0.8, 0.8), pal, 2)
    return trim((g.p.done(), g.P(0, 0, 0)))


def _shd(pal, k):
    return pal[int(max(0, min(len(pal) - 1, k * len(pal))))]


def down():
    """otwór schodów w dół z marmurową balustradą i czerwonym chodnikiem na stopniach; wejście od −u, kotwica w środku"""
    L, D = DOWN[1] - DOWN[0], DOWN[3] - DOWN[2]
    g = Iso(L + D + 40, (L + D) // 2 + 70, D + 24, (L + D) // 4 + 46)
    n = 9
    for u in np.arange(-L / 2, L / 2, 0.5):
        i = int((u + L / 2) / (L / n))
        for v in np.arange(-D / 2, D / 2, 0.5):
            q = (u + L / 2) % (L / n)
            c = VELVET[3] if abs(v) < 17 else GOLDP[3] if abs(v) < 18.8 else IV[4]
            k = max(0.10, 1 - i * 0.115) * (0.62 if q < 1.6 else 1.0)
            cc = [int(int(c[j:j + 2], 16) * k) for j in (1, 3, 5)]
            g.dot(u, v, 0, '#%02x%02x%02x' % tuple(cc), -40)
    def rail(u0, u1, v0, v1):
        g.box(u0, u1, v0, v1, 0, 3, IV[4], IV[3], IV[1]); g.box(u0, u1, v0, v1, 19, 22, GOLDP[4], GOLDP[3], GOLDP[1])
        m = max(u1 - u0, v1 - v0)
        for t in np.arange(1, m - 1, 6):
            a, b = (u0 + t, v0) if u1 - u0 > v1 - v0 else (u0, v0 + t)
            g.box(a, a + 3, b, b + 3, 3, 19, IV[5], IV[4], IV[2])
    rail(-L / 2, L / 2, -D / 2 - 4, -D / 2 - 1); rail(-L / 2, L / 2, D / 2 + 1, D / 2 + 4); rail(L / 2 + 1, L / 2 + 4, -D / 2 - 4, D / 2 + 4)
    for (u, v) in ((-L / 2, -D / 2 - 2.5), (-L / 2, D / 2 + 2.5), (L / 2 + 2.5, D / 2 + 2.5), (L / 2 + 2.5, -D / 2 - 2.5)):
        g.box(u - 3, u + 3, v - 3, v + 3, 0, 25, IV[5], IV[4], IV[2]); _blob(g, (u, v, 28), (3, 3, 3.4), GOLDP, 1)
    return g.p.done(), g.P(0, 0, 0)


def _remap(sp, pal, sel):
    """przemalowanie sprite'a: wybrane piksele na paletę według jasności"""
    a, anc = sp
    a = a.copy()
    c = a[..., :3].astype(np.float32)
    m = sel(c) & (a[..., 3] > 0)
    a[..., :3][m] = pal[np.clip(np.floor((c.mean(-1)[m] - 24) / 175 * len(pal)), 0, len(pal) - 1).astype(int)]
    return a, anc


def sprites():
    import tavern2
    import tornemia_decor as TD
    out = dict(pal_throne=throne(), pal_bed_r=bed(VELVET), pal_bed_b=bed(['#101a3a', '#1c2c5c', '#2a4488', '#4064b0', '#6a8ccc', '#a8c0e8']),
               pal_feast=table(190, True), pal_desk=table(96, False), pal_map=table(140, False), pal_chest=chest(), pal_crown=pedestal(), pal_harp=harp(),
               pal_globe=globe(), pal_scope=telescope(), pal_bath=bath(), pal_down=down(), pal_step=stair_step(0), pal_rail=stair_rail(), pal_stside=stair_side(),
               pal_landing=stair_landing(), pal_newel=newel())
    for nm, r in RF.items():
        out[f'pal_chair_{nm}'] = chair(r)
        out[f'pal_sofa_{nm}'] = sofa(r)
    for (k, f) in sorted({(k, f) for n in STATUES for (k, _, _, f) in STATUES[n]}):
        out[f'pal_statue{k}_{f}'] = pstatue(k, RF[f])
    for (k, f) in sorted({(k, f) for n in CASES for (k, _, _, f) in CASES[n]}):
        out[f'pal_case{k}_{f}'] = case(k, RF[f])
    for k in range(3):
        out[f'pal_hearth_{k}'] = hearth(k)
        out[f'pal_fire_{k}'] = trim(_remap(tavern2.hearth3(k), IVORY, lambda c: (np.ptp(c, axis=-1) < 30) & (c.mean(-1) > 34)))
    dec = TD.sprites()
    for nm in ('tsh_alchemist1', 'tsh_alchemist1_u'):
        out['pal_books' + nm[14:]] = trim(_remap(dec[nm], K.hexs(MW), lambda c: (c[..., 1] >= c[..., 0]) & (c[..., 1] > c[..., 2] + 14) & (np.ptp(c, axis=-1) < 70)))
    return out


# ------------------------------------------------------------------ ściany, podesty, posadzki
def wall_paint(damask, wu, wv):
    """lica ścian: boazeria, adamaszek ze złotym wzorem, pilastry co 128 (środki przęseł w 0, 128, …), gzyms, wysokie okna w przęsłach wu / wv"""
    def f(img, k):
        z, fu, by, h, top = k['z'], k['fu'], k['by'], k['h'], k['top']
        a = np.where(fu, k['v'], k['u'])
        low = h <= PH
        # niskie ścianki między pokojami: marmur ze złotą listwą i mahoniowym wierzchem
        c = np.where((z > PH - 5)[:, None], tone(BRASS, 2.6 + by - 0.7 * fu), panels(a, z, PH, by, fu, IVORY, BRASS, 32))
        c = np.where(top[:, None], tone(MAHO, 3.4 + by), c)
        # wysokie ściany
        x = (a + 64) % 128 - 0.0
        pil = np.minimum(x, 128 - x)
        d = (np.abs((a % 24) - 12) / 12 + np.abs((z % 34) - 17) / 17)
        t = tone(damask, 1.7 + by * 0.9 - 0.7 * fu + 0.5 * (d < 0.5))
        t = np.where((np.abs(d - 0.72) < 0.07)[:, None], tone(BRASS, 1.0 + by), t)
        t = np.where((d < 0.16)[:, None], tone(BRASS, 1.8 + by), t)
        t = np.where((pil < 9)[:, None], tone(IVORY, 4.2 + by - 0.9 * fu - 1.4 * (np.abs(pil - 5) < 0.8)), t)
        t = np.where(((pil < 11) & ((np.abs(z - 190) < 5) | (np.abs(z - 52) < 4)))[:, None], tone(BRASS, 2.4 + by - 0.7 * fu), t)
        t = np.where((z < 46)[:, None], panels(a, z, 46, by, fu, IVORY, BRASS, 32), t)
        t = np.where((z > 200)[:, None], tone(IVORY, 4.4 + by - 0.8 * fu - 1.6 * ((z < 208) & (a % 8 < 3))), t)
        t = np.where(((np.abs(z - 200) < 1.6) | (np.abs(z - 219) < 1.6))[:, None], tone(BRASS, 2.8 + by - 0.6 * fu), t)
        for (lst, side) in ((wu, fu), (wv, ~fu)):                                  # okna: wu – ściana u = 0, wv – ściana v = 0
            for m in lst:
                e, zz = np.abs(a - m), z - 62
                arch = lambda w: (e < w) & (zz > -(w - 13)) & (zz < 92 + np.sqrt(np.clip(w * w - e * e, 0, None)))
                sel = side & (z < 199)
                t = np.where((sel & arch(19))[:, None], tone(IVORY, 5.0 + by - 0.7 * fu), t)
                t = np.where((sel & arch(15))[:, None], tone(BRASS, 2.6 + by), t)
                s_ = a - m
                ld = (e < 0.8) | ((s_ + zz + 90) % 12 < 1) | ((s_ - zz + 900) % 12 < 1)
                sky = K.hexs(['#5a86b0', '#7ca8cc', '#a4cce4', '#cfe8f2', '#f2fbfc'])
                gl = tone(sky, 0.8 + zz / 40 + by + 1.0 * ((s_ + zz * 0.35 + 90) % 25 < 6))
                t = np.where((sel & arch(13))[:, None], np.where(ld[:, None], np.array([70, 62, 66.]), gl), t)
        t = np.where(top[:, None], tone(IVORY, 3.0 + by), t)
        img[:] = np.where(low[:, None], c, t)
    return f


def dais(boxes):
    """podesty: marmurowe stopnie ze złotą krawędzią i czerwonym chodnikiem na osi"""
    def f(img, k):
        u, v, z, by, fu, top = k['u'], k['v'], k['z'], k['by'], k['fu'], k['top']
        ed = np.full(len(u), 99.0)
        for (u0, u1, v0, v1, h) in boxes:
            q = (u >= u0) & (u < u1) & (v >= -20) & (v < v1)
            ed = np.where(q, np.minimum(np.minimum(u - u0, u1 - 1 - u), v1 - 1 - v), ed)
        m = (boxes[0][0] + boxes[0][1]) / 2
        c = np.where(top[:, None], tone(IVORY, 4.2 + by + 0.8 * K.vnoise(u.astype(np.float32), v.astype(np.float32), 13, 5) - 0.4), tone(IVORY, 3.4 + by - 0.9 * fu))
        c = np.where(((top & (ed < 3)) | (~top & (z % 8 > 5)))[:, None], tone(BRASS, 2.8 + by - 0.6 * fu), c)
        e = np.abs(u - m)
        rug = (e < 34) & (top | ~fu)
        dia = (e / 9 + v / 9) % 3
        r = np.where((e > 30)[:, None], BRASS[3], np.where((dia < 0.5)[:, None], np.array([232, 198, 120.]), np.array(RUG, float) * (0.92 + 0.16 * by)[:, None]))
        img[:] = np.where(rug[:, None], np.where(top[:, None], r, r * 0.86), c)
    return f


def ballfloor(cu, cv, box, R=150):
    """marmur, a w sali balowej jasny parkiet z wielką rozetą"""
    def f(img, kind, H, pu, pv, pl, ql, area):
        marble(img, kind, H, pu, pv, pl, ql, area)
        ys, xs = np.nonzero((kind >= 0) & (H[ql, pl] == BASE) & (pu >= box[0]) & (pu < box[1]) & (pv >= box[2]) & (pv < box[3]))
        u, v = pu[ys, xs].astype(np.float64), pv[ys, xs].astype(np.float64)
        by = K.BAYER[ys % 4, xs % 4]
        honey = K.hexs(['#8a5c30', '#a87440', '#c48e54', '#d8a86c', '#e8c08a', '#f4d6a8'])
        pu8, pv8 = np.floor(u / 32), np.floor(v / 32)
        w = np.where((pu8 + pv8) % 2 == 0, u, v)                                   # parkiet: kwadraty klepek na przemian
        c = tone(honey, 2.6 + by + 1.0 * K.hsh(np.floor(w / 8), pu8, pv8) - 1.3 * (w % 8 < 1))
        r, a = np.hypot(u - cu, v - cv), np.arctan2(v - cv, u - cu)
        for (r0, r1, pal, i) in ((R - 8, R, BRASS, 2.6), (R - 26, R - 8, IVORY, 4.4), (R - 30, R - 26, BRASS, 2.4), (0, R - 30, IVORY, 4.8)):
            c = np.where(((r >= r0) & (r < r1))[:, None], tone(pal, i + by), c)
        for (n, big, pal, i, ph) in ((8, R - 34, NAVY, 2.4, math.pi / 8), (8, R - 34, CRIMSON, 2.8, 0), (8, 52, BRASS, 2.8, math.pi / 8)):
            q = np.abs((a + ph + math.pi / n) % (2 * math.pi / n) - math.pi / n) / (math.pi / n)     # gwiazda
            s = r < big * (1 - 0.62 * np.clip(q * 1.6, 0, 1))
            c = np.where(s[:, None], tone(pal, i + by + 0.7 * (np.sin((a + ph) * n / 2) > 0)), c)
        c = np.where((r < 16)[:, None], tone(BRASS, 3 + by), c)
        e = _edge(u, v, box)
        c = np.where(((e > 12) & (e < 18))[:, None], tone(MAHO, 3 + by), np.where(((e >= 18) & (e < 20))[:, None], tone(BRASS, 2.6 + by), c))
        img[ys, xs] = c
    return f


# ------------------------------------------------------------------ rozkład pięter
def split(v0, v1, u0, u1, gaps, along):
    """ścianka z przejściami: along 'v' – biegnie wzdłuż v (grubość u0–u1), 'u' – wzdłuż u (grubość v0–v1); gaps – (środek, pół-szerokość)"""
    out, x, end = [], v0 if along == 'v' else u0, v1 if along == 'v' else u1
    for (m, w) in sorted(gaps) + [(end + 1, 0)]:
        a, b = x, min(end, m - w - 1)
        if b > a:
            out.append((u0, u1, a, b, PH) if along == 'v' else (a, b, v0, v1, PH))
        x = m + w
    return out


VX, UX = lambda u, gaps, v0=0, v1=V + 5: split(v0, v1, u, u + 5, gaps, 'v'), lambda v, u0, u1, gaps: split(v, v + 5, u0, u1, gaps, 'u')
WALLS = {
    1: [*VX(294, [(136, 24), (410, 24), (690, 24)]), *VX(725, [(136, 24), (410, 24), (690, 24)]), *UX(500, 300, 724, [(AX, 62)]),
        *UX(272, 0, 293, []), *UX(548, 0, 293, []), *UX(272, 731, U + 5, []), *UX(548, 731, U + 5, [])],
    2: [*VX(725, [(136, 32), (410, 24), (690, 24)]), *UX(540, 0, 724, [(180, 40), (544, 40)]), *UX(272, 731, U + 5, []), *UX(548, 731, U + 5, [])],
    3: [*VX(725, [(435, 32)]), *VX(358, [], 0, 394), *UX(394, 0, 724, [(180, 24), (544, 24)]), *UX(470, 0, 724, [(90, 22), (271, 22), (453, 22), (634, 22)]),
        *[w for u in (178, 360, 541) for w in VX(u, [], 476)], *UX(470, 731, U + 5, [(877, 26)])],
    4: [*VX(725, [(435, 32)]), *VX(358, [], 0, 394), *UX(394, 0, 724, [(180, 24), (544, 24)]), *UX(470, 0, 724, [(180, 24), (544, 24)]),
        *VX(360, [], 476), *UX(470, 731, U + 5, [(877, 26)])],
}
DAIS = [(402, 622, 0, 104, 8), (442, 582, 0, 66, 16)]          # stopnie po 8 – tyle postać wchodzi bez skoku (maxStep w pathfinding.ts)
STAGE = [(256, 512, 0, 84, 8)]
BALL = (362, 306)
WIN_V = {1: (256, 384, 640), 2: (128,), 3: (256, 384, 640), 4: (512,)}         # okna w ścianie v = 0
WIN_U = {1: (384, 640), 2: (128, 384, 640), 3: (256, 640), 4: (256, 640)}              # … i u = 0
TORCH_V = {1: (320, 704, 768, 896), 2: (64, 576, 704, 768, 896), 3: (64, 320, 448, 704, 768, 896), 4: (64, 320, 448, 704, 832)}       # nigdy przy sztandarach
TORCH_U = {1: (192, 320, 704), 2: (192, 320, 704), 3: (192, 435, 704), 4: (192, 435, 704)}
CAND = {1: [(330, 620), (694, 620), (330, 790), (694, 790), (330, 470), (694, 470), (760, 300), (1000, 300), (760, 800), (270, 800), (270, 30)],
        2: [(200, 120), (524, 120), (200, 500), (524, 500), (40, 300), (690, 300), (40, 580), (690, 580), (40, 800), (690, 800), (760, 300), (760, 800)],
        3: [(30, 370), (330, 370), (390, 370), (690, 370), (20, 800), (200, 800), (382, 800), (563, 800), (760, 455), (1000, 455), (760, 800), (1000, 800)],
        4: [(30, 370), (330, 370), (390, 370), (690, 370), (30, 800), (330, 800), (390, 800), (690, 800), (760, 455), (1000, 455), (760, 800), (1000, 800)]}
FIRES = {1: [(90, 0, 'pal_fire'), (384, 516, 'pal_hearth'), (640, 516, 'pal_hearth'), (975, 288, 'pal_hearth'), (146, 564, 'hdeco_hearth')],
         2: [(604, 0, 'pal_fire'), (362, 556, 'pal_hearth'), (975, 288, 'pal_hearth')],
         3: [(128, 0, 'pal_fire'), (544, 0, 'pal_fire'), (975, 486, 'pal_hearth')],
         4: [(604, 0, 'pal_fire'), (270, 486, 'pal_hearth')]}
RUGS = {1: [(474, 550, 104, V - 4, RUG), (550, 724, 398, 422, RUG), (300, 474, 398, 422, RUG), (550, 1010, 678, 702, RUG), (14, 474, 678, 702, RUG), (733, 776, 110, 162, RUG), (806, 858, 204, 264, RUG), (60, 236, 120, 230, RUG), (790, 964, 340, 510, (34, 58, 128))],
        2: [(560, 776, 108, 168, RUG), (806, 858, 204, 264, RUG), (60, 664, 596, 800, RUG), (770, 984, 330, 510, RUG), (770, 984, 590, 800, (34, 58, 128)), (522, 566, 500, 596, RUG), (158, 202, 500, 596, RUG)],
        3: [(10, 928, 412, 458, RUG), (806, 858, 204, 412, RUG), (60, 300, 170, 340, RUG), (424, 664, 170, 340, (34, 58, 128)), (850, 904, 458, 560, RUG)] + [(x + 40, x + 140, 640, 740, c) for x, c in zip((0, 182, 364, 545), (RUG, (34, 58, 128), (40, 96, 66), RUG))],
        4: [(10, 928, 412, 458, RUG), (850, 904, 170, 412, RUG), (120, 240, 120, 394, RUG), (430, 658, 160, 340, (34, 58, 128)), (60, 300, 580, 760, RUG), (430, 660, 580, 760, (34, 58, 128)), (850, 904, 458, 800, RUG)]}
NAMES = {1: 'Royal Palace', 2: 'Royal Ballroom', 3: 'Royal Chambers', 4: 'Royal Treasury'}
FEAST = [(180, 700), (544, 700)]                                                   # stoły bankietowe
COUNCIL = (877, 425)
BALL_CHAIRS = [(24, v, 'up') for v in (200, 232, 420, 452, 484)]
CFACE = {'up': (1, 0), 'um': (-1, 0), 'vp': (0, 1), 'vm': (0, -1)}


# posągi: rodzaj, u, v, kierunek przodu – zawsze ku dywanowi albo środkowi sali; na każdym piętrze inne
STATUES = {1: [(0, AX - 150, 720, 'up'), (1, AX + 150, 720, 'um'), (5, 985, 770, 'um')],
           3: [(4, 1000, 330, 'um'), (3, 750, 330, 'up'), (1, 1000, 780, 'um')],
           4: [(2, 760, 560, 'up'), (3, 1000, 560, 'um'), (0, 760, 330, 'up')]}
# gabloty z mieczami: zestaw, u, v, kierunek przodu
CASES = {1: [(0, 330, 560, 'up'), (1, 326, 250, 'up')], 2: [(2, 768, 700, 'up'), (0, 877, 710, 'vp')], 3: [(1, 940, 340, 'vp')],
         4: [(0, 760, 650, 'up'), (2, 760, 740, 'up'), (1, 800, 492, 'vp'), (0, 955, 492, 'vp')]}


def chairs(n):
    """złocone krzesła i kanapy, na których można usiąść: u, v, kierunek"""
    if n == 1:
        cu, cv = COUNCIL
        return [(cu + d, cv + s * 27, 'vp' if s < 0 else 'vm') for d in (-48, -16, 16, 48) for s in (-1, 1)] + [(cu - 86, cv, 'up'), (cu + 86, cv, 'um')]
    if n == 2:
        return [(cu + d, cv + s * 27, 'vp' if s < 0 else 'vm') for (cu, cv) in FEAST for d in (-76, -46, -16, 16, 46, 76) for s in (-1, 1)] + [(cu + s * 112, cv, 'up' if s < 0 else 'um') for (cu, cv) in FEAST for s in (-1, 1)] + BALL_CHAIRS
    if n == 4:
        return [(544, 196, 'vp'), (150, 636, 'vp'), (210, 636, 'vp'), (150, 696, 'vm'), (210, 696, 'vm')]
    return [(x + 90, 664, 'vp') for x in (0, 182, 364, 545)]


def furnish(n):
    def f(put, st, uc, vc):
        st['walk'] |= (st['H'] > BASE) & (st['H'] <= BASE + 16) & (uc > 4) & (vc > 4) & (uc < U - 4) & (vc < V - 4)          # na podest tronu i scenę można wejść
        big = lambda nm, a, b, r=9, **k: put(nm, a, b, k='anim', big=1, block=(r, r), **k)
        for a in TORCH_V[n]:
            put('torch0', a, 0, BASE + TORCH_H, k='torch', big=1)
        for b in TORCH_U[n]:
            put('torch0', 0, b, BASE + TORCH_H, k='torch', big=1)
        for i, (a, b) in enumerate(CAND[n]):
            big(f'candelab_{i % 4}', a, b)
        for i, (a, b, nm) in enumerate(FIRES[n]):
            if nm == 'pal_fire':
                put('pal_fire_0', a, 2, k='fire', ph=0.3 * i); st['walk'] &= ~((np.abs(uc - a) < 66) & (vc < 34))
            elif nm == 'pal_hearth':
                put('pal_hearth_0', a, b, k='fire', ph=0.3 * i, block=(41, 18))
            else:
                put(nm, a, b, block=(26, 14))
        for (a, b, f_) in chairs(n):
            put(f'pal_chair_{f_}', a, b)
        P = lambda nm, a, b, r=None, h=0, **k: put(nm, a, b, BASE + h, block=(r, r) if isinstance(r, (int, float)) else r, **k)
        # schody reprezentacyjne: każdy stopień osobno (głębia rośnie ku widzowi), prawa balustrada przed stojącymi na schodach
        if n < 4:
            u0, u1 = ST_U - ST_W, ST_U + ST_W
            put('pal_landing', ST_U, ST_LAND, BASE + ST_N * ST_RISE, zd=u0 - 2)
            for i in range(ST_N):
                v1 = ST_V - i * ST_RUN
                put('pal_step', ST_U, v1, BASE + i * ST_RISE, zd=u0 + v1 - ST_RUN)
                put('pal_rail', u1 - 3, v1, BASE + i * ST_RISE, zd=u1 + v1 - 6)
            put('pal_stside', u1, ST_V, zd=u1 + 4)
            for a in (u0 + 3, u1 - 3):
                put('pal_newel', a, ST_V + 7, zd=a + ST_V + 7)
            m = lambda e: (uc > u0 - e) & (uc < u1 + e) & (vc < ST_V + 16)
            st['walk'] &= ~(m(6) & ~((np.abs(uc - ST_U) < ST_W - 12) & (vc >= ST_V)))
            st['lane'] = ((np.abs(uc - ST_U) < ST_W - 8) & (vc >= 6) & (vc < ST_V),
                          BASE + np.clip(np.floor((ST_V - 1 - vc) / ST_RUN) + 1, 0, ST_N) * ST_RISE)
        if n > 1:
            put('pal_down', (DOWN[0] + DOWN[1]) / 2, (DOWN[2] + DOWN[3]) / 2)
            st['walk'] &= ~((uc > DOWN[0] - 4) & (uc < DOWN[1] + 6) & (vc > DOWN[2] - 6) & (vc < DOWN[3] + 6))
        P('planter1', 750, 30, 16); P('planter2', 750, 250, 16)
        for (k, a, b, f_) in STATUES.get(n, []):
            P(f'pal_statue{k}_{f_}', a, b, 17)
        for (k, a, b, f_) in CASES[n]:
            P(f'pal_case{k}_{f_}', a, b, (31, 13) if f_[0] == 'v' else (13, 31))
        if n == 1:
            P('pal_throne', AX, 30, (20, 18), h=16); P('hthrone_human', AX - 54, 40, (15, 15), h=16); P('hthrone_human', AX + 54, 40, (15, 15), h=16)
            for s in (-1, 1):
                P('flion_0' if s < 0 else 'flion_2', AX + s * 88, 80, (17, 15), h=8)
                for b in (140, 230, 320, 440):
                    P('column', AX + s * 150, b, 11)
                P('flion_0' if s < 0 else 'flion_2', AX + s * 84, 536, 20)
                P('planter0', AX + s * 190, 700, 16)
                for a in (0, 1):
                    P('dban_human_v', AX + s * (44 + 34 * a), 0, h=112)
            P('dcrest_human_v', AX, 0, h=168)
            for (a, nm) in ((196, 'pal_books'),):                     # biblioteka
                P(nm, a, 9, (40, 22))
            for b in (112, 208):
                P('pal_books_u', 9, b, (22, 40))
            P('pal_desk', 150, 176, (52, 22)); P('pal_globe', 250, 200, 12); P('pal_sofa_up', 60, 176, (12, 32))
            for b in (320, 440, 480, 520):                                            # wartownia (okno przy v = 384 wolne)
                P('weaponrack', 6, b, (14, 16))
            for a in (60, 100, 140):
                P('mannequin3', a, 296, 11)
            put('shieldsw0_v', 0, 430, BASE + 112)
            P('bed_0', 236, 306, (17, 27)); P('bed_0', 236, 506, (17, 27)); P('ttable2_1', 130, 420, (46, 37)); P('tspears', 60, 520, 14)
            for (a, b, f_) in ((117, 395, 'vp'), (143, 445, 'vm'), (96, 420, 'up')):
                P(f'chair_{f_}', a, b)
            P('hdeco_keg', 40, 600, 24); P('barrel', 30, 740, 9); P('barrel', 46, 752, 9); P('tcauldron', 236, 584, 18); P('crates1', 36, 790, 18)   # kuchnia
            P('ttable2_0', 100, 760, (46, 37)); P('ttable2_2', 200, 760, (46, 37)); P('logpile', 90, 590, (20, 16))
            P('pal_map', *COUNCIL, (74, 21)); P('planter3', 1000, 520, 16); P('dflag_human_0', 760, 520, 8, k='flag')
            P('pal_sofa_vp', 850, 580, (32, 12)); P('pal_sofa_vp', 940, 580, (32, 12)); P('pal_harp', 996, 720, 12); P('planter2', 1000, 800, 16); P('pal_sofa_up', 760, 740, (12, 32)); P('pal_sofa_vm', 877, 800, (32, 12))
        elif n == 2:
            for (a, b) in ((60, 60), (664, 60), (60, 500), (664, 500), (362, 516)):
                P('column', a, b, 11)
            P('pal_harp', 300, 34, h=8)
            for a in (268, 500):
                put('candelab_1', a, 66, BASE + 8, k='anim', big=1)
            for a in (320, 384, 448):
                P('dban_human_v', a, 0, h=118)
            for b in (260, 512):
                put('painting0_v' if b == 260 else 'painting2_v', 0, b, BASE + 118)
            for (cu, cv) in FEAST:
                P('pal_feast', cu, cv, (99, 21))
            P('pal_sofa_up', 770, 420, (12, 32)); P('pal_sofa_vm', 877, 510, (32, 12)); P('pal_globe', 990, 320, 12); P('planter3', 1000, 520, 16)
            for i, a in enumerate((780, 830, 924, 974)):                                 # zbrojownia królewska
                P('mannequin3' if i % 2 else 'mannequin2', a, 580, 11)
            P('tsh_weapons0', 877, 562, (40, 22)); P('tspears', 990, 780, 14); P('dflag_human_0', 760, 580, 8, k='flag')
        elif n == 3:
            P('pal_bed_r', 256, 62, (34, 48)); P('pal_bed_b', 660, 62, (34, 48))
            for x in (0, 366):
                P('nstand_0', x + 208 if x == 0 else 612, 24, 10)
                P('wardrobe', x + 24, 130, (14, 20)); P('pal_sofa_up', x + 36, 262, (12, 32)); P('planter0', x + 30, 330, 16); P('pal_chest', x + 330 if x == 0 else 700, 150, (16, 11))
            P('pal_harp', 690, 300, 12); P('mannequin3', 40, 60, 11); put('painting1_v', 0, 128, BASE + 112)
            for i, x in enumerate((0, 182, 364, 545)):                                    # cztery komnaty gości
                P('pal_bed_r' if i % 2 == 0 else 'pal_bed_b', x + 130, 536, (34, 48)); P('nstand_1', x + 80, 500, 10); P('wardrobe', x + 22, 590, (12, 20)); P('nstand_0', x + 90, 690, 10); P(f'planter{i}', x + 150, 800, 16)
            P('pal_bath', 877, 650, (56, 38)); P('pal_sofa_vp', 780, 510, (32, 12)); P('hdeco_tree', 1000, 600, 16); P('hdeco_tree', 760, 740, 16); P('pal_sofa_um', 1000, 250, (12, 32))
        else:
            for (a, b) in ((60, 60), (300, 60), (60, 160), (300, 160), (60, 250), (300, 250), (110, 40), (250, 40), (60, 320), (300, 320)):   # skarbiec
                P('hdeco_gold', a, b, 20)
            for (a, b) in ((150, 40), (210, 40), (104, 120), (256, 120), (104, 220), (256, 220)):
                P('pal_chest', a, b, (16, 11))
            P('hdeco_gem', 110, 300, 12); P('hdeco_gem', 250, 300, 12); P('pal_crown', 180, 90, 12); P('tsh_jewels0_u', 9, 90, (22, 40)); P('tsh_jewels1_u', 9, 180, (22, 40))
            for a in (412,):                                                          # gabinet króla (okno przy u = 512 wolne)
                P('pal_books', a, 9, (40, 22))
            P('pal_desk', 544, 230, (52, 22)); P('pal_globe', 660, 220, 12); P('pal_sofa_up', 390, 260, (12, 32)); P('planter1', 700, 90, 16)
            P('pal_map', 180, 666, (74, 21)); P('dflag_human_0', 40, 500, 8, k='flag'); P('dflag_human_0', 340, 500, 8, k='flag')   # sala wojenna
            for b in (560, 600, 730, 770):
                P('weaponrack', 6, b, (14, 16))
            P('mannequin3', 330, 620, 11); P('mannequin3', 330, 700, 11)
            P('pal_scope', 560, 640, 14); P('hdeco_crystal', 420, 560, 9); P('hdeco_crystal', 680, 560, 9); P('pal_globe', 460, 700, 12); P('pal_desk', 610, 730, (52, 22)); P('tsh_alchemist2', 440, 496, (40, 22))   # obserwatorium
            P('pal_crown', 980, 330, 12); P('pal_sofa_um', 1000, 200, (12, 32))
        for q in staff(n):                                                           # stojący nie dają przez siebie przejść
            if not q.get('route'):
                st['walk'] &= ~((np.abs(uc - q['u']) < 7) & (np.abs(vc - q['v']) < 7))
    return f


# ------------------------------------------------------------------ ludzie
GL = ['The throne is empty and it stays empty. Keep your hands where I can see them.', 'No running, no shouting, no touching the gold.', 'Four floors, and I have polished this armour on every one of them.', 'Carpets are for walking. Slowly.',
      'I once stood here for nine hours. Best nine hours of my life, sir.']


def staff(n):
    W = lambda name, u, v, face, lines, h=0, **k: dict(name=name, u=float(u), v=float(v), h=BASE + h, face=list(face), role='talk', lines=lines, **k)
    c = [0]

    def guard(u, v, face, h=0, **k):
        c[0] += 1
        return W('Royal Guard', u, v, face, [GL[(c[0] + n) % len(GL)], GL[(c[0] + n + 2) % len(GL)]], h, pack='straznik', **k)
    walk = lambda pts, sp=34.0: dict(route=dict(pts=[[float(a), float(b), float(w)] for (a, b, w) in pts], speed=sp))
    if n == 1:
        return [W('Chancellor Odric', AX, 128, (0, 1), ['The throne of Tornemia stands empty, and seven peoples are ready to bleed for it.', 'I have kept the seal since the old king died. It grows heavier every day.'], city='odric'),
                *[guard(AX + s * 62, v, (-s, 0)) for v in (200, 360) for s in (-1, 1)], *[guard(AX + s * 58, 776, (0, 1)) for s in (-1, 1)],
                guard(694, 60, (0, 1)), guard(200, 400, (-1, 0.2)),
                guard(400, 640, (1, 0), **walk([(400, 640, 2), (400, 770, 1), (450, 640, 0)])),
                W('Keeper Linnea', 200, 214, (0, -1), ['Four thousand books, and the old king only ever read the one about fishing.', 'Quiet, please. The pages are older than the walls.'], city='scholar'),
                W('Cook Bertilda', 150, 700, (0, 1), ['Out of my kitchen! Oh, a guest. Taste this.', 'Tonight: roast boar, honey cakes and forty complaints.'], pack='karczmarka', **walk([(150, 706, 4), (70, 706, 3), (230, 706, 3)], 30.0))]
    if n == 2:
        ring = lambda k, m=16, r=104: [(BALL[0] + r * math.cos(2 * math.pi * (i / m + k)), BALL[1] + r * math.sin(2 * math.pi * (i / m + k)), 0) for i in range(m)]
        dance = [('Lady Marisol', 'lady1', 0.0), ('Lord Percival', 'noble1', 0.045), ('Lady Odette', 'lady2', 0.5), ('Lord Fenwick', 'noble2', 0.545)]
        T = {'Lady Marisol': ['One, two, three, and – oh, you stepped into my turn!', 'This waltz has nine verses. We are on the fourth.'], 'Lord Percival': ['I lead. She decides where. It works.', 'Careful, the floor is waxed.'],
             'Lady Odette': ['The star under our feet has eight points, one for each people and one for the guests.', 'Do you dance? Everyone does, sooner or later.'], 'Lord Fenwick': ['My boots hurt. Do not tell Odette.', 'I came for the cakes and stayed for the music.']}
        return [*[W(nm, *ring(k)[0][:2], (1, 0), T[nm], city=ct, **walk(ring(k), 40.0)) for (nm, ct, k) in dance],
                W('Maestro Lirio', 362, 44, (0, 1), ['The palace orchestra. It is mostly me.', 'Any song, as long as it is a waltz.'], 8, pack='bard', anim='play'), W('Celeste the Singer', 420, 50, (0, 1), ['I hold the high note until the candles flicker.', 'The echo in this hall is my best student.'], 8, city='lady3'),
                guard(690, 104, (0, 1)), guard(690, 172, (0, 1)), guard(130, 516, (0, -1)), guard(594, 516, (0, -1)),
                guard(825, 660, (0, 1), **walk([(825, 660, 2), (930, 660, 1), (930, 775, 1), (825, 775, 0)])), guard(40, 760, (1, 0), **walk([(40, 770, 1), (690, 770, 2), (690, 630, 1), (362, 630, 2), (40, 630, 0)])),
                W('Steward Hobart', 362, 700, (0, 1), ['Dinner is served at eight. At eight, not at about eight.', 'Forty-two forks per table. I count them. Every night.'], city='steward')]
    if n == 3:
        return [guard(700, 420, (-1, 0)), guard(214, 418, (0, 1)), guard(578, 418, (0, 1)), guard(834, 452, (0, -1)),
                guard(40, 435, (1, 0), **walk([(40, 435, 2), (680, 435, 2)])),
                W('Princess Elowen', 500, 290, (0, 1), ['I am practising the harp. The harp is winning.', 'From my window I can see the river gates open. I count the boats.'], city='princess'),
                W('Maid Tilda', 90, 620, (0, 1), ['Fresh linen, fresh flowers, and no boots on the bed!', 'The last guest left a sword under the pillow. Again.'], pack='karczmarka', **walk([(60, 700, 3), (60, 760, 2), (120, 760, 3)], 26.0)),
                W('Valet Ansel', 150, 250, (1, 0), ['The old king left forty red cloaks. I still brush every one of them.', 'The royal bath is across the hall. The water is always warm.'], city='steward')]
    return [guard(146, 418, (0, 1)), guard(214, 418, (0, 1)), guard(180, 150, (0, 1)), guard(578, 418, (0, 1)), guard(700, 452, (-1, 0)),
            guard(877, 540, (0, 1), **walk([(877, 540, 2), (877, 780, 2)])),
            W('Treasurer Quillon', 180, 210, (0, 1), ['Eleven million, four hundred and two coins. You owe me two.', 'Look with your eyes. Only with your eyes.'], city='noble2'),
            W('Captain Roderic', 250, 640, (-1, 0.3), ['This table has won three wars. It lost one, but it was a different table.', 'The walls are strong. The people on them are stronger.'], city='herald'),
            W('Seraphine, court mage', 610, 660, (-0.6, 0.6), ['The stars moved last night. They seldom do that without a reason.', 'Loftus? A gifted elf. He still owes me a crystal.'], city='mage')]


def infos():
    out = {}
    for n in (1, 2, 3, 4):
        d = dict(dir='palace' if n == 1 else f'palace_{n}', name=NAMES[n], floor=BASE, staff=staff(n), seats=[dict(u=float(a), v=float(b), face=list(CFACE[f]), h=15) for (a, b, f) in chairs(n)])
        if n == 1:
            d.update(spawn=[float(AX), 750.0], exit=[float(AX), 812.0])
        else:
            d.update(spawn=[904.0, 138.0], exit=[926.0, 138.0], parent='palace' if n == 2 else f'palace_{n - 1}', door=dict(cx=-1, cy=-1, u=UP_DOOR[0], v=UP_DOOR[1]), back=[0.0, 14.0])
        out[d['dir']] = d
    return out


def one(n):
    blocks = DAIS if n == 1 else STAGE if n == 2 else []
    src = [(a, 12, 0.20, 90) for a in TORCH_V[n]] + [(12, b, 0.20, 90) for b in TORCH_U[n]] + [(a, b, 0.16, 70) for (a, b) in CAND[n]] + [(a, b + 26, 0.34, 100) for (a, b, _) in FIRES[n]]
    room('palace' if n == 1 else f'palace_{n}', NAMES[n], U, V, WALL, HI, WALLS[n], True, furnish(n), src, RUGS[n], 260 + n, blocks=blocks, paint=dais(blocks) if blocks else None,
         floor=ballfloor(*BALL, (0, 724, 0, 540)) if n == 2 else marble, wall_paint=wall_paint({1: CRIMSON, 2: CRIMSON, 3: NAVY, 4: PINE}[n], WIN_U[n], WIN_V[n]))


def gen():
    from multiprocessing import Pool
    with Pool(4) as p:
        p.map(one, (1, 2, 3, 4), chunksize=1)


if __name__ == '__main__':
    import sys
    for a in sys.argv[1:] or ('1', '2', '3', '4'):
        one(int(a))
