"""Karczma – więcej ciepłego światła: świeczniki na stoły (4 klatki płomienia), stojące kandelabry i mała scena
z odsłoniętymi kotarami (podest z desek, czerwone kotary podpięte złotym sznurem, lambrekin z frędzlami, stołek
grajka i lutnia). Bryły w izometrii 2:1 (Iso z props2), kotary jako płaski obraz pochylony wzdłuż ściany (iso_face)."""
import numpy as np

from props2 import Iso, Px, big, iso_face
from tavern2 import vivid

FLAME = [('#fff6c0', '#ffd84a', '#f08a2a'), ('#fff0a0', '#ffc840', '#e8702a'),
         ('#ffffff', '#ffe070', '#f09a3a'), ('#fff6c0', '#ffcc48', '#e07a2a')]
SWAY = [0, 1, 0, -1]


def _flame(p, x, y, f, tall=4):
    """płomyk świecy w klatce f: jądro, środek, brzeg; czubek kołysze się o 1 px"""
    c0, c1, c2 = FLAME[f % 4]
    s = SWAY[f % 4]
    p.px(x, y, c2); p.px(x, y - 1, c1); p.px(x - 1, y - 1, c2); p.px(x + 1, y - 1, c2)
    p.px(x, y - 2, c0); p.px(x + s, y - 3, c1)
    if tall > 4:
        p.px(x + s, y - 4, c2)


def table_candles(f):
    """świecznik na stół: mosiężna podstawka i trzy świece różnej wysokości ze spływającym woskiem (widok z przodu)"""
    W, H = 15, 22
    p = Px(W, H)
    p.put(1, H - 3, W - 1, H - 1, '#a87820'); p.put(2, H - 3, W - 2, H - 2, '#e0b850'); p.put(3, H - 2, W - 3, H - 1, '#8a6018')
    for (x, h) in ((3, 9), (7, 13), (11, 7)):
        p.put(x, H - 3 - h, x + 2, H - 3, '#f4ecd8'); p.put(x + 1, H - 3 - h, x + 2, H - 3, '#d8ccb0')
        p.px(x, H - 3 - h + 2, '#ffffff'); p.px(x + 1, H - 3 - h, '#3a2a20')              # wosk, knot
        _flame(p, x + 1, H - 4 - h, f + x)
    return p.done(), (W // 2, H - 1)


def candelabrum(f):
    """stojący żelazny kandelabr (~1,3 wysokości postaci): trójnóg, kolumna, trzy ramiona ze świecami"""
    W, H = 25, 84
    p = Px(W, H)
    cx = W // 2
    for (x0, x1) in ((cx - 7, cx - 1), (cx + 1, cx + 7)):                 # trójnóg
        p.line(x0, H - 1, cx, H - 10, '#2a2428')
    p.put(cx - 1, H - 14, cx + 1, H - 2, '#3a3438')
    p.put(cx - 1, 22, cx + 1, H - 12, '#4a4448'); p.px(cx - 1, 40, '#6a6468'); p.px(cx - 1, 58, '#6a6468')
    p.put(cx - 2, 44, cx + 2, 46, '#6a5a3a')                               # pierścień
    p.line(cx - 9, 16, cx, 24, '#4a4448'); p.line(cx + 9, 16, cx, 24, '#4a4448')
    for (x, y, h) in ((cx - 10, 13, 7), (cx - 1, 6, 9), (cx + 8, 13, 7)):
        p.put(x - 1, y + 2, x + 3, y + 4, '#a87820')                       # miseczki
        p.put(x, y + 2 - h, x + 2, y + 2, '#f4ecd8'); p.px(x + 1, y + 2 - h, '#3a2a20')
        _flame(p, x + 1, y + 1 - h, f + x, tall=5)
    return p.done(), (cx, H - 1)


def stage():
    """podest sceny 86×94 (u × v), 12 wysokości: deski z ciemnymi spoinami, listwa, front obity czerwonym suknem
    ze złotą lamówką, dwa stopnie od strony sali (+u)"""
    L, D, Hh = 86, 94, 12
    g = Iso(L + D + 12, (L + D) // 2 + Hh + 30, D + 6, Hh + 14)
    cloth = lambda f, a, b: '#5a1418' if f != 't' and b < 2 else None
    g.box(0, L, 0, D, 0, Hh - 1, '#8a5626', '#8a2a28', '#6a1a1c', cloth)
    for k, u0 in enumerate(range(0, L, 9)):                                              # deski podłogi sceny
        g.box(u0, min(L, u0 + 8.4), 0, D, Hh - 1.2, Hh, ('#b98244', '#a8743a', '#c08a4a')[k % 3], '#8a2a28', '#6a1a1c')
    g.box(L - 0.4, L + 0.6, 0, D + 0.6, Hh - 1.6, Hh, '#d0a060', '#e0b850', '#a87820')    # listwa / złota lamówka
    for k, (u0, z1) in enumerate(((L, 8), (L + 6, 4))):                                  # stopnie
        g.box(u0, u0 + 6, D / 2 - 14, D / 2 + 14, 0, z1, '#b07a40', '#8a5626', '#5a3418')
    for v in (8, D / 2 - 22, D / 2 + 22, D - 8):                                         # kinkiety rampy (świeczki)
        g.box(L - 3, L - 1.5, v - 0.7, v + 0.7, Hh, Hh + 3, '#f4ecd8', '#e0d4b8', '#b0a488')
        g.dot(L - 2.3, v, Hh + 4, '#ffd84a'); g.dot(L - 2.3, v, Hh + 5, '#fff6c0')
    return vivid((g.p.done(), g.P(L / 2, D / 2, 0)), 1.1, 1.15)


def curtains():
    """tło sceny (widok z przodu, 50×58 → ×2): ciemna kulisa, lambrekin z falbaną i złotymi frędzlami, dwie czerwone
    kotary rozsunięte na boki i podpięte złotym sznurem z chwostem; pośrodku herb karczmy (złoty kufel)"""
    W, H = 50, 58
    p = Px(W, H)
    p.put(0, 0, W, H, '#2a1418')                                                          # kulisa
    for x in range(2, W - 2, 4):
        p.put(x, 8, x + 1, H, '#3a1c20')
    p.put(0, 0, W, 2, '#4a2a14')                                                          # karnisz
    p.put(0, 2, W, 8, '#9a1a22')
    for x in range(0, W, 5):                                                              # falbana lambrekinu
        p.put(x, 8, x + 4, 10, '#9a1a22'); p.put(x + 1, 10, x + 3, 11, '#7a1018')
        p.px(x + 2, 11, '#e0b850'); p.px(x + 2, 12, '#a87820')
    p.put(0, 6, W, 7, '#e0b850')
    # herb: złoty kufel na ciemnym tle
    p.put(21, 22, 29, 33, '#e0b850'); p.put(22, 23, 28, 32, '#f0c860'); p.put(29, 25, 31, 30, '#a87820')
    p.put(21, 20, 29, 23, '#f4f0e8'); p.put(22, 19, 27, 20, '#ffffff')
    for side in (0, 1):
        for y in range(11, H):
            t = (y - 11) / (H - 11)
            tie = 34
            # szerokość kotary: wąska przy sznurze, szersza u góry i u dołu (rozsunięta)
            wdt = int(13 - 7 * np.exp(-((y - tie) / 7.0) ** 2) + (3 if y > tie else 0) * t)
            for k in range(wdt):
                x = k if side == 0 else W - 1 - k
                fold = (k + (y // 6)) % 4
                c = ['#b8222c', '#8a1a22', '#d83a44', '#9a1a24'][fold] if k < wdt - 1 else '#5a0e14'
                p.px(x, y, c)
        for k in range(7):                                                                # sznur z chwostem
            x = (5 + k) if side == 0 else (W - 6 - k)
            p.px(x, 34, '#f0c850'); p.px(x, 35, '#a87820')
        xt = 11 if side == 0 else W - 12
        p.put(xt, 35, xt + 2, 41, '#e0b850'); p.px(xt, 41, '#a87820'); p.px(xt + 1, 42, '#a87820')
    return p.done(), (W // 2, H - 1)


def lute():
    """lutnia oparta o stołek (widok z przodu, mała)"""
    W, H = 12, 22
    p = Px(W, H)
    for y in range(9, 21):
        r = 5 - abs(y - 15) * 0.6
        p.put(int(6 - r), y, int(6 + r) + 1, y + 1, '#c88a40' if y < 15 else '#a06a30')
    p.put(5, 13, 8, 16, '#3a2414')
    p.put(5, 1, 7, 10, '#6a3e1c'); p.put(4, 0, 8, 2, '#4a2c14')
    p.line(6, 2, 6, 19, '#f4ecd8')
    return p.done(), (W // 2, H - 1)


def all_sprites():
    spr = {}
    for f in range(4):
        spr[f'tcandle_{f}'] = table_candles(f)
        spr[f'candelab_{f}'] = candelabrum(f)
    spr['stage'] = stage()
    spr['curtains_v'] = iso_face(*vivid(big(curtains)(), 1.1, 1.15), along='v', depth=3)
    spr['lute'] = lute()
    return spr
