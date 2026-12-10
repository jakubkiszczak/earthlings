"""Wyposażenie sklepu (wersja 2): duże, wyraźne regały z towarem (mikstury, zwoje, księgi, skrzynki, kryształy),
ściana za sprzedawcą z wystawą broni (miecze, łuki, kołczan ze strzałami, zbroja, hełm, tarcza), skrzynie i stosy skrzyń.
Bryły w izometrii 2:1 (Iso z props2), wystawa jako płaski obraz pochylony wzdłuż ściany (iso_face)."""
import numpy as np

from props2 import Iso, Px, big, iso_face
from tavern2 import vivid

POTIONS = ['#e83a4a', '#3a7ae8', '#4ac04a', '#e8c040', '#b05ae8']


INK_SH = (22, 12, 6)


def outline(sprite_anchor):
    """ciemny kontur 1 px wokół całej bryły – regał odcina się od tynku i belek muru pruskiego"""
    a, anc = sprite_anchor
    a = a.copy()
    al = a[..., 3] > 0
    o = np.zeros_like(al)
    o[1:, :] |= al[:-1, :]; o[:-1, :] |= al[1:, :]; o[:, 1:] |= al[:, :-1]; o[:, :-1] |= al[:, 1:]
    o &= ~al
    a[o] = (*INK_SH, 255)
    return a, anc


def _goods(g, r, kind, u, W, D, z):
    """towar na jednej półce od u do W − 9; zwraca nic (rysuje w g)"""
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
                g.box(u, u + 2.4, 3, D - 2, z, z + hgt, c, c, '#1a1414', lambda f, a, b, hgt=hgt: '#e8c050' if f == 'v' and abs(b - hgt * 0.7) < 0.6 else None)
                u += 2.6
            u += 3
        elif kind == 'scrolls':
            for zz in (z, z + 3.2):
                g.box(u, u + 9, D / 2 - 1.5, D / 2 + 1.5, zz, zz + 3, '#f0e4c0', '#e0d0a0', '#a89060',
                      lambda f, a, b: '#b03020' if f == 'u' and 1 < b < 2 else None)
            u += 11
        elif kind == 'boots':                                            # para butów: cholewki i przody, podeszwa
            c, cd = [('#7a4a26', '#5a3418'), ('#3a3434', '#262222'), ('#8a6a3a', '#6a4e26')][int(r.integers(0, 3))]
            for du in (0, 3.4):
                g.box(u + du, u + du + 2.8, 4, 7, z, z + 9, c, c, cd, lambda f, a, b: '#e8c050' if b > 7.6 else None)   # cholewka z okuciem
                g.box(u + du, u + du + 2.8, 7, D - 2, z, z + 3, c, c, cd)                                                 # przód buta
                g.box(u + du, u + du + 2.8, 4, D - 2, z, z + 0.8, '#1a1210', '#1a1210', '#100a08')                       # podeszwa
            u += 9
        elif kind == 'helmets':                                          # hełm: dzwon, kopułka, złoty otok, pióropusz albo nosal
            steel = [('#d0d4e0', '#a0a6b6', '#6a7080'), ('#e0b860', '#b88e40', '#7a5a20'), ('#9a9ea8', '#767a84', '#4a4e58')][int(r.integers(0, 3))]
            cx, cv = u + 4, D / 2 + 1
            g.box(cx - 3.5, cx + 3.5, cv - 3.5, cv + 3.5, z, z + 5, steel[0], steel[1], steel[2],
                  lambda f, a, b: '#f0c850' if f != 't' and 1 < b < 2 else ('#ffffff' if f != 't' and a < 0.8 and b > 3 else None))
            g.box(cx - 2.2, cx + 2.2, cv - 2.2, cv + 2.2, z + 5, z + 7, steel[0], steel[1], steel[2])
            if r.random() < 0.5:
                g.box(cx - 0.6, cx + 0.6, cv - 2.5, cv + 2.5, z + 7, z + 10, '#d83a3a', '#b02a2a', '#7a1a1a')
            else:
                g.box(cx - 0.6, cx + 0.6, cv + 3.5, cv + 4.2, z + 0.5, z + 4, steel[1], steel[1], steel[2])
            u += 11
        elif kind == 'rings':                                            # pierścienie na aksamitnych poduszkach
            g.box(u, u + 8, 3, D - 2, z, z + 2, '#8a1a3a', '#6a1430', '#4a0e22')
            for k in range(3):
                gc = ['#f0c850', '#d8dce8', '#f0c850'][k]
                g.box(u + 1 + k * 2.4, u + 2.6 + k * 2.4, D / 2 - 1, D / 2 + 1, z + 2, z + 3.4, gc, gc, '#8a7030')
                g.dot(u + 1.8 + k * 2.4, D / 2, z + 3.8, ['#e83a4a', '#3a9ae8', '#4ac04a'][int(r.integers(0, 3))])
            u += 10
        else:                                                            # drewniane skrzynki z wiekiem i złotem
            g.box(u, u + 10, 3, D - 1, z, z + 9, '#b07a40', '#9a6230', '#5a3418',
                  lambda f, a, b: '#5a3418' if (f != 't' and (b < 0.8 or b > 8.2)) else None)
            g.box(u + 2, u + 8, 5, D - 3, z + 9, z + 11, '#e8c050', '#c8a040', '#8a6a20')
            u += 13


def shelf_big(seed, W=72, rot=0, kinds=None):
    """regał z towarem, plecy przy v = 0 (rot=1 – przy ścianie u, front ku +u): 5 półek; ciemnozielone plecy
    z deskami, jasna dębowa rama z pilastrami i złotym wieńcem, cokół, ciemny kontur – mocno odcina się od ściany"""
    D, Hh = 16, 118
    if rot == 1:
        g = Iso(W + D + 8, (W + D) // 2 + Hh + 16, 3, W // 2 + Hh + 10, rot=1)
    else:
        g = Iso(W + D + 14, (W + D) // 2 + Hh + 16, D + 6, Hh + 10)
    r = np.random.default_rng(seed)
    # plecy: butelkowa zieleń z pionowymi deskami i ciemniejszymi fugami
    g.box(1, W - 1, 0, 1.5, 0, Hh, '#1e3a2a', '#1e3a2a', '#12261a',
          lambda f, a, b: '#142a1e' if f == 'v' and (a % 6) < 0.6 else ('#2a4e38' if f == 'v' and (a % 6) < 1.4 else None))
    # pilastry boczne: dąb z jasną krawędzią i rzeźbionym żłobkiem
    for u0 in (0, W - 4):
        g.box(u0, u0 + 4, 0, D + 1, 0, Hh + 4, '#c08a52', '#a87238', '#6a4220',
              lambda f, a, b: '#e0b070' if f == 'v' and a < 0.6 else ('#7a4a22' if f == 'v' and 1.6 < a < 2.4 and 8 < b < Hh - 8 else None))
    g.box(-1, W + 1, -0.5, D + 2, 0, 5, '#7a4a24', '#5e3818', '#3a2210')                                  # cokół
    g.box(-2, W + 2, -0.5, D + 2.5, Hh, Hh + 6, '#c08a52', '#a87238', '#6a4220',
          lambda f, a, b: '#f0c850' if f == 'v' and 2 < b < 3 else None)                                    # wieniec ze złotą listwą
    g.box(-2.5, W + 2.5, -0.5, D + 3, Hh + 6, Hh + 8, '#8a5a2c', '#6a4220', '#4a2c14')
    shelves = [6, 29, 52, 75, 98]
    for z in shelves:
        g.box(4, W - 4, 1.5, D + 0.5, z - 3, z, '#d8a868', '#b88448', '#6a4220',
              lambda f, a, b: '#f0c888' if f == 'v' and b > 2.2 else None)                                  # półka z jasną krawędzią
    kinds = kinds or ['crates', 'potions', 'books', 'potions', 'scrolls']
    for si, z in enumerate(shelves):
        _goods(g, r, kinds[(si + seed) % len(kinds)], 6.0, W, D, z)
    return outline(vivid((g.p.done(), g.P(W / 2, D / 2, 0)), 1.12, 1.15))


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
        spr[f'shopshelf{k}'] = shelf_big(k) if k != 1 else shelf_big(1, kinds=['boots', 'helmets', 'rings', 'helmets', 'boots'])
    # regały przy ścianie u (za ladą) – ta sama bryła obrócona, front ku sali
    spr['shopshelf_u0'] = shelf_big(5, W=44, rot=1, kinds=['potions', 'rings', 'scrolls', 'potions', 'books'])
    spr['shopshelf_u1'] = shelf_big(6, W=44, rot=1, kinds=['books', 'potions', 'crates', 'rings', 'potions'])
    spr['weaponwall'] = iso_face(*big(weapon_wall)(), along='v', depth=3)
    for k in range(4):
        spr[f'crates{k}'] = crate_stack(k)
    return spr
