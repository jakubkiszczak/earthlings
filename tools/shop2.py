"""Wyposażenie sklepu (wersja 2): duże, wyraźne regały z towarem (mikstury, zwoje, księgi, skrzynki, kryształy),
okna za sprzedawcą (od regału do regału), przedmioty na ladzie (topór, miecz, hełm, kwiatek), skrzynie i stosy skrzyń.
Bryły w izometrii 2:1 (Iso z props2), okna jako płaski obraz pochylony wzdłuż ściany (iso_face)."""
import numpy as np

from props2 import Iso, Px, iso_face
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


def window_wall(W=154, H=96):
    """okna za ladą (widok z przodu): dębowa rama na całą szerokość ściany między regałami, 5 łukowych kwater
    z ołowianą kratką w romby; za szybą niebo z chmurami i korony drzew, kamienny parapet"""
    p = Px(W, H)
    n = 5
    bw = (W - 8) / n
    # rama: deski z jasną górną krawędzią
    p.put(0, 0, W, H - 8, '#8a5626')
    for y in range(0, H - 8, 5):
        p.put(0, y, W, y + 1, '#7a4a20')
    p.put(0, 0, W, 2, '#c08a52'); p.put(0, 0, 2, H - 8, '#a87238'); p.put(W - 2, 0, W, H - 8, '#5a3418')
    sky_t, sky_b = np.array([110, 172, 228.]), np.array([206, 232, 246.])
    for k in range(n):
        x0, x1 = int(round(4 + k * bw)) + 2, int(round(4 + (k + 1) * bw)) - 2
        cx, r_ = (x0 + x1 - 1) / 2, (x1 - x0) / 2
        top = 6 + r_
        for y in range(5, H - 10):
            for x in range(x0 - 1, x1 + 1):
                ins = y >= top or ((x - cx) / r_) ** 2 + ((y - top) / r_) ** 2 <= 1
                ins2 = (y >= top - 1 and x0 - 1 <= x <= x1) or ((x - cx) / (r_ + 1.2)) ** 2 + ((y - top) / (r_ + 1.2)) ** 2 <= 1
                if not ins:
                    if ins2:
                        p.px(x, y, '#d8a868' if x < cx else '#5a3418')              # profil wnęki
                    continue
                if x < x0 or x >= x1:
                    p.px(x, y, '#d8a868' if x < cx else '#5a3418')
                    continue
                t = (y - 6) / (H - 16)
                c = sky_t * (1 - t) + sky_b * t
                for (ccx, ccy, rw) in ((cx - 4 + k * 3 % 7, 22 + k % 2 * 6, 7), (cx + 6 - k % 3 * 2, 34 - k % 2 * 4, 5)):
                    if ((x - ccx) / rw) ** 2 + ((y - ccy) / (rw * 0.45)) ** 2 < 1:
                        c = np.array([246, 249, 252.])                              # chmurki
                tree = H - 28 + np.sin(x * 0.55 + k * 2) * 3 + np.sin(x * 0.19) * 2  # korony drzew za oknem
                if y > tree:
                    c = np.array([70, 124, 62.]) if (x * 3 + y) % 7 else np.array([104, 160, 80.])
                if (x - x0 + y) % 10 == 0 or (x - x0 - y) % 10 == 0:
                    c = c * 0.55 + np.array([60, 66, 74.]) * 0.45                    # ołowiana kratka w romby
                elif (x - x0) - (y - top) * 0.5 in (3, 4) and y < H - 30:
                    c = c * 0.7 + 76                                                 # odblask na szybie
                p.px(x, y, '#%02x%02x%02x' % tuple(int(min(255, v)) for v in c))
    p.put(0, H - 10, W, H - 3, '#b8b0a0'); p.put(0, H - 10, W, H - 8, '#e8e0d0'); p.put(0, H - 3, W, H, '#6a6258')   # parapet
    return p.done(), (W // 2, H - 1)


def counter_item(kind):
    """przedmiot na ladzie (bryła, kotwica = środek w poziomie blatu): axe, sword, helmet, flowers"""
    g = Iso(64, 64, 32, 40) if kind != 'sword' else Iso(64, 96, 32, 72)
    if kind == 'sword':                                                  # miecz pionowo na stojaku (odcina się od lady)
        g.box(-6, 6, -6, 6, 0, 3, '#3a2418', '#2a1a10', '#180e08',
              lambda f, a, b: '#f0c850' if (f == 't' and (a < 0.8 or a > 11.2 or b < 0.8 or b > 11.2)) or (f != 't' and b > 2.2) else None)
        g.box(-2, 2, -2, 2, 3, 4.5, '#9a2a3a', '#7a1e2c', '#4a1018')    # bordowa poduszka w gnieździe
        g.box(-1.4, 1.4, -1.4, 1.4, 4.5, 6.5, '#f0c850', '#d0a838', '#8a6a20')          # głowica
        g.box(-0.9, 0.9, -0.9, 0.9, 6.5, 12, '#2a1a14', '#20140e', '#140c08',
              lambda f, a, b: '#c8a040' if int(b * 1.5) % 2 == 0 else None)              # owijka ze złotym oplotem
        g.box(-1.2, 1.2, -6, 6, 12, 14, '#f0c850', '#d0a838', '#8a6a20')                # jelec
        g.box(-0.6, 0.6, -1.8, 1.8, 14, 38, '#f4f8fc', '#c8d0dc', '#8a94a4',
              lambda f, a, b: '#ffffff' if f != 't' and a < 0.5 else ('#6a7484' if f != 't' and abs(a - 1.8) < 0.35 else None))  # głownia ze zbroczem
        g.box(-0.4, 0.4, -1.0, 1.0, 38, 40, '#f4f8fc', '#c8d0dc', '#8a94a4')            # sztych
    elif kind == 'axe':                                                  # topór: trzonek wzdłuż lady, ostrze ku sali
        g.box(-1, 1, -10, 14, 0, 1.6, '#b07840', '#8a5626', '#5a3418',
              lambda f, a, b: '#c89058' if f == 't' and a < 0.6 else None)
        g.box(-2, 7, -12, -6, 0, 1.6, '#c8d0dc', '#a0a8b6', '#6a7282',
              lambda f, a, b: '#ffffff' if f == 't' and a > 7.6 else None)
        g.box(-3, -1, -11, -7, 0, 1.6, '#8a94a4', '#6a7282', '#4a505c')   # obuch
        g.box(-1.2, 1.2, 14, 15.5, 0, 2, '#4a2c14', '#3a2010', '#2a160a')
    elif kind == 'helmet':                                               # hełm z otokiem, nosalem i pióropuszem
        steel = ('#d8dce6', '#a8aebc', '#6a7080')
        g.box(-5, 5, -5, 5, 0, 7, *steel,
              lambda f, a, b: '#f0c850' if f != 't' and 1 < b < 2.4 else ('#ffffff' if f != 't' and a < 1 and b > 4 else None))
        g.box(-3.5, 3.5, -3.5, 3.5, 7, 10, *steel)
        g.box(-2, 2, -2, 2, 10, 11, *steel)
        g.box(4.5, 5.5, -0.8, 0.8, 0.5, 6, steel[1], steel[1], steel[2])     # nosal od strony sali
        g.box(-0.8, 0.8, -4, 4, 11, 15, '#d83a3a', '#b02a2a', '#7a1a1a',
              lambda f, a, b: '#f05a5a' if f == 't' else None)
    else:                                                                # kwiatek w doniczce
        g.box(-3.5, 3.5, -3.5, 3.5, 0, 6, '#c8643a', '#b05230', '#7a3418',
              lambda f, a, b: '#e07a48' if f != 't' and b > 4.8 else None)
        g.box(-3, 3, -3, 3, 6, 6.6, '#4a2c18', '#4a2c18', '#2a180a')
        for (du, dv, hh) in ((0, 0, 14), (-1.5, 1, 11), (1.5, -1, 12), (1, 1.5, 10)):
            g.box(du - 0.4, du + 0.4, dv - 0.4, dv + 0.4, 6, hh, '#4a9a3a', '#3a7a2a', '#2a5a1e')
            g.dot(du - 0.8, dv, hh - 3, '#5ab84a'); g.dot(du + 0.8, dv, hh - 4, '#5ab84a')    # listki
        for (du, dv, hh, c) in ((0, 0, 14, '#e83a6a'), (-1.5, 1, 11, '#f0d040'), (1.5, -1, 12, '#e83a6a'), (1, 1.5, 10, '#f4f0f8')):
            for (a_, b_) in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                g.dot(du + a_, dv + b_, hh + 0.5, c)
            g.dot(du, dv, hh + 1, '#f0c850')
    return outline((g.p.done(), g.P(0, 0, 0)))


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
    spr['shopwindows'] = iso_face(*window_wall(), along='v', depth=3)
    for k in ('axe', 'sword', 'helmet', 'flowers'):
        spr[f'counter_{k}'] = counter_item(k)
    for k in range(4):
        spr[f'crates{k}'] = crate_stack(k)
    return spr
