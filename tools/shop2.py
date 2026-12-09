"""Wyposażenie sklepu (wersja 2): duże, wyraźne regały z towarem (mikstury, zwoje, księgi, skrzynki, kryształy),
ściana za sprzedawcą z wystawą broni (miecze, łuki, kołczan ze strzałami, zbroja, hełm, tarcza), skrzynie i stosy skrzyń.
Bryły w izometrii 2:1 (Iso z props2), wystawa jako płaski obraz pochylony wzdłuż ściany (iso_face)."""
import numpy as np

from props2 import Iso, Px, big, iso_face
from tavern2 import vivid

POTIONS = ['#e83a4a', '#3a7ae8', '#4ac04a', '#e8c040', '#b05ae8']


def shelf_big(seed, W=72):
    """regał przy tylnej ścianie (wzdłuż u, plecy przy v = 0): 5 półek – mikstury w kolorowych butelkach, zwoje,
    księgi, drewniane skrzynki, kryształy; ciemne boki z wieńcem, mocny kontrast"""
    D, Hh = 16, 118
    g = Iso(W + D + 14, (W + D) // 2 + Hh + 16, D + 6, Hh + 10)
    r = np.random.default_rng(seed)
    # ciemny orzech (plecy, boki, wieniec) – odcina się od jasnego tynku i belek muru pruskiego za regałem
    g.box(0, W, 0, 1.5, 0, Hh, '#24140a', '#24140a', '#160c06')
    for u0 in (0, W - 3):
        g.box(u0, u0 + 3, 0, D, 0, Hh + 4, '#5a3418', '#46280f', '#2a180a')
    g.box(-1, W + 1, -0.5, D + 1, Hh, Hh + 5, '#6e4220', '#55321a', '#341e0e')        # wieniec
    shelves = [4, 28, 52, 76, 100]
    for z in shelves:
        g.box(3, W - 3, 1.5, D, z - 3, z, '#c89058', '#a06a34', '#5a3418')
    kinds = ['crates', 'potions', 'books', 'potions', 'scrolls']
    for si, z in enumerate(shelves):
        kind = kinds[(si + seed) % len(kinds)]
        u = 5.0
        while u < W - 9:
            if kind == 'potions':
                c = POTIONS[int(r.integers(0, len(POTIONS)))]
                big_ = r.random() < 0.4
                bw = 4 if big_ else 3
                g.box(u, u + bw, D / 2 - bw / 2, D / 2 + bw / 2, z, z + (9 if big_ else 7), c, c, '#1a1414',
                      lambda f, a, b: '#ffffff' if f == 'v' and a < 0.7 and 1.5 < b < 4 else None)
                g.box(u + bw / 2 - 0.6, u + bw / 2 + 0.6, D / 2 - 0.6, D / 2 + 0.6, z + (9 if big_ else 7), z + (12 if big_ else 10), '#d8d0c0', '#c8c0b0', '#8a8278')
                g.dot(u + bw / 2, D / 2, z + (13 if big_ else 11), '#8a5a30')
                u += bw + 2
            elif kind == 'books':
                n = int(r.integers(3, 6))
                for k in range(n):
                    c = ['#8a1a2a', '#1a4a8a', '#2a6a2a', '#7a4a1a', '#5a2a6a'][int(r.integers(0, 5))]
                    hgt = r.uniform(10, 15)
                    g.box(u, u + 2.4, 3, D - 2, z, z + hgt, c, c, '#1a1414', lambda f, a, b: '#e8c050' if f == 'v' and abs(b - hgt * 0.7) < 0.6 else None)
                    u += 2.6
                u += 3
            elif kind == 'scrolls':
                for zz in (z, z + 3.2):
                    g.box(u, u + 9, D / 2 - 1.5, D / 2 + 1.5, zz, zz + 3, '#f0e4c0', '#e0d0a0', '#a89060',
                          lambda f, a, b: '#b03020' if f == 'u' and 1 < b < 2 else None)
                u += 11
            else:                                                            # drewniane skrzynki z wiekiem
                g.box(u, u + 10, 3, D - 1, z, z + 9, '#b07a40', '#9a6230', '#5a3418',
                      lambda f, a, b: '#5a3418' if (f != 't' and (b < 0.8 or b > 8.2)) else None)
                g.box(u + 2, u + 8, 5, D - 3, z + 9, z + 11, '#e8c050', '#c8a040', '#8a6a20')      # złote monety / kryształy
                u += 13
    return vivid((g.p.done(), g.P(W / 2, D / 2, 0)), 1.15, 1.2)


def weapon_wall():
    """wystawa na ścianie za sprzedawcą (widok z przodu, 92×52): deski z hakami – dwa skrzyżowane miecze, łuk,
    kołczan ze strzałami, napierśnik, hełm, okrągła tarcza"""
    W, H = 92, 52
    p = Px(W, H)
    p.put(0, 0, W, H, '#5a3418')
    for y in range(1, H - 1, 6):
        p.put(1, y, W - 1, y + 5, '#8a5626'); p.put(1, y, W - 1, y + 1, '#a86e34')
    p.put(0, 0, W, 2, '#3a2010'); p.put(0, H - 2, W, H, '#3a2010')
    for x in (2, W - 4):
        for y in (3, H - 5):
            p.put(x, y, x + 2, y + 2, '#c8c0a8')
    # skrzyżowane miecze
    for (x0, y0, x1, y1) in ((6, 6, 26, 44), (26, 6, 6, 44)):
        p.line(x0, y0, x1, y1, '#e8ecf0')
        p.line(x0 + 1, y0, x1 + 1, y1, '#a8b0bc')
    p.put(12, 34, 22, 36, '#e0b850'); p.put(15, 36, 18, 44, '#5a3418'); p.px(16, 45, '#e0b850')
    # łuk
    for t in np.linspace(-1.2, 1.2, 40):
        p.px(int(36 + 6 * np.cos(t)), int(26 + 19 * np.sin(t)), '#8a5626')
        p.px(int(37 + 6 * np.cos(t)), int(26 + 19 * np.sin(t)), '#c08a50')
    p.line(38, 8, 38, 44, '#e8e2d0')
    # kołczan ze strzałami
    p.put(46, 16, 52, 44, '#7a3a1a'); p.put(46, 16, 48, 44, '#9a5226'); p.put(46, 28, 52, 30, '#e0b850')
    for k, x in enumerate((46, 48, 50, 52)):
        p.line(x, 6 + k, x, 16, '#c8a070'); p.put(x - 1, 4 + k, x + 2, 7 + k, '#f4f0e8'); p.px(x, 5 + k, '#e83a2a')
    # napierśnik
    p.put(58, 12, 74, 34, '#a8b0bc'); p.put(66, 12, 74, 34, '#7a8290'); p.put(58, 12, 74, 14, '#d8dce4')
    p.put(56, 12, 60, 18, '#7a8290'); p.put(72, 12, 76, 18, '#5a6270'); p.put(64, 16, 66, 32, '#5a6270')
    p.put(60, 30, 72, 33, '#8a5626'); p.px(66, 31, '#e0b850')
    # hełm
    p.put(60, 37, 72, 47, '#a8b0bc'); p.put(66, 37, 72, 47, '#7a8290'); p.put(60, 37, 72, 39, '#d8dce4'); p.put(65, 41, 67, 47, '#2a2a30')
    # okrągła tarcza
    for yy in range(-9, 10):
        for xx in range(-9, 10):
            d = xx * xx + yy * yy
            if d <= 81:
                c = '#e0b850' if d > 64 else '#8a1a2a' if (xx * yy) >= 0 else '#1a3a8a'
                if d <= 4:
                    c = '#e0b850'
                p.px(83 + xx, 28 + yy, c)
    return p.done(), (W // 2, H - 1)


def crate_stack(seed):
    """skrzynie: 1–3 drewniane skrzynie (jedna otwarta – jabłka albo słoma), deski z ciemnymi spoinami i okuciami"""
    r = np.random.default_rng(seed)
    g = Iso(70, 74, 30, 52)
    pat = lambda f, a, b: '#5a3418' if f != 't' and (a < 0.9 or a > 15 or b < 0.9 or b > 13 or abs(b - 7) < 0.5) else \
        ('#7a4a20' if f == 't' and (a % 5 < 0.7) else None)
    g.box(0, 16, 0, 16, 0, 14, '#c08a50', '#9a6230', '#6a3e1c', pat)
    if seed % 2 == 0:
        g.box(17, 31, 2, 16, 0, 12, '#b07a40', '#9a6230', '#6a3e1c', pat)
        if seed % 3 == 0:
            g.box(2, 14, 2, 14, 14, 26, '#c89058', '#a06a34', '#6a3e1c', pat)
    else:
        g.box(1, 15, 17, 31, 0, 12, '#b07a40', '#9a6230', '#6a3e1c', pat)
        for k in range(12):                                                   # otwarta – jabłka
            uu, vv = 3 + r.uniform(0, 10), 19 + r.uniform(0, 10)
            g.dot(uu, vv, 12.5, '#c8301a'); g.dot(uu + 0.6, vv, 12.5, '#e85a3a'); g.dot(uu, vv + 0.6, 12.4, '#8a1a10')
    return g.p.done(), g.P(8, 8, 0)


def all_sprites():
    spr = {}
    for k in range(3):
        spr[f'shopshelf{k}'] = shelf_big(k)
    spr['weaponwall'] = iso_face(*big(weapon_wall)(), along='v', depth=3)
    for k in range(4):
        spr[f'crates{k}'] = crate_stack(k)
    return spr
