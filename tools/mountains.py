"""Góry, na które da się wejść (pierścień komórek wokół Stilden i dalej).

Każda góra to pole poziomów f (globalne współrzędne, bez szwów): f < 1 – podnóże na poziomie gruntu, poziom k = floor(f)
to płaski taras na wysokości BASE + 24·k. Taras ma ok. STEP tekseli szerokości: nachylenie całej góry < 1:2, więc zbocze
widać z każdego z 4 widoków. Kolejne tarasy łączą pochylnie (stopnie po 4 px, siatka chodzenia dopuszcza 8): pochylnia
na poziom k leży w pasie ±RAMP_W wokół promienia o kącie th0 + k·TURN, więc droga na szczyt okrąża górę. Pierwsza
pochylnia patrzy na miasto. Niżej trawa z lasem, wyżej naga skała; wydeptana ścieżka prowadzi od pochylni do pochylni.
Najwyższy teren musi zmieścić się w siatce chodzenia (bajt: wysokość + 1 ≤ 254) – najwyżej 8 poziomów."""
import numpy as np

from pixelkit import vnoise, hsh

BASE = 48
C = 1280
STEP = 64                                # szerokość tarasu (teksele na poziom)
RAMP_W = 27                              # pół-szerokość pochylni
RAMP_F = 0.75                            # długość pochylni w jednostkach poziomu
TURN = 1.15                              # kąt między kolejnymi pochylniami (rad)
# (środek u, v globalnie, liczba poziomów, od którego poziomu naga skała)
PEAKS = [
    (3210, 3220, 8, 4),                  # Highlands – najwyższa, na południowy wschód od miasta
    (4490, 3190, 7, 3),                  # Eagle Peaks
    (4500, 620, 8, 3),                   # Stormhorn
    (3190, 560, 5, 4),                   # Pinewatch – zalesione wzgórze
    (560, 600, 5, 5),                    # Oldwood
    (-680, 600, 7, 4),                   # Broken Ridge
    (590, 3200, 5, 5),                   # Greenhollow
    (4330, 2480, 3, 3),                  # Hills – niskie wzniesienie na południe od drogi
    (4200, 1480, 3, 3),                  # Hills – na północ od drogi
    (4800, -230, 3, 2),                  # Dark Forest
    (2960, -230, 2, 3),                  # Gloomwood
    (700, -230, 3, 4),                   # Overgrown Vale
    (-620, 1480, 3, 4),                  # Forest
    (560, 2360, 2, 3),                   # Westwood
    (-660, 2560, 3, 3),                  # Mournwood
    (2240, 2960, 2, 3),                  # Southfields
]


def _fields(gu, gv):
    """dla każdej góry w zasięgu tablic: (maska obszaru, f, odległość w poprzek i wzdłuż promieni pochylni)"""
    for i, (cu, cv, n, rock) in enumerate(PEAKS):
        R = STEP * (n + 1.6)
        if cu + R < gu.min() or cu - R > gu.max() or cv + R < gv.min() or cv - R > gv.max():
            continue
        m = (np.abs(gu - cu) < R) & (np.abs(gv - cv) < R)
        if not m.any():
            continue
        u, v = gu[m].astype(np.float64), gv[m].astype(np.float64)
        du, dv = u - cu, v - cv
        d, a = np.hypot(du, dv), np.arctan2(dv, du)
        wob = 1 + 0.10 * np.sin(2 * a + i * 1.7) + 0.06 * np.sin(3 * a + i * 2.9)
        warp = (vnoise(u, v, 70, 601 + i) - 0.5) * 34
        f = n + 1.35 - (d / wob + warp) / STEP
        yield i, m, f, du, dv, a, n, rock


def apply(gu, gv, H, MAT, TR):
    """wpisuje góry w teren; zwraca (maska przechodnia, maska pochylni i ścieżki)"""
    walk = np.zeros(gu.shape, bool)
    path = np.zeros(gu.shape, bool)
    for i, m, f, du, dv, a, n, rock in _fields(gu, gv):
        cu, cv = PEAKS[i][:2]
        lev = np.clip(np.floor(f), 0, n)
        h = BASE + 24.0 * lev
        on = f > -0.4                                                     # podnóże wyrównane do poziomu gruntu
        u, v = gu[m], gv[m]
        mat = np.where(lev >= rock, TR.STONE, TR.GRASS)
        # trawa w zagłębieniach skały i rumosz na trawie – poziomy przechodzą w siebie
        pat = vnoise(u, v, 26, 640 + i)
        mat = np.where((lev >= rock) & (lev < rock + 2) & (pat > 0.62), TR.GRASS, mat)
        mat = np.where((lev >= 1) & (lev < rock) & (pat > 0.74), TR.DIRT, mat)
        trail = np.zeros(f.shape, bool)
        th0 = np.arctan2(1.5 * C - cv, 1.5 * C - cu) - TURN              # pochylnia k = 1 od strony miasta
        for k in range(1, n + 1):
            th = th0 + k * TURN
            along, across = du * np.cos(th) + dv * np.sin(th), -du * np.sin(th) + dv * np.cos(th)
            strip = (np.abs(across) < RAMP_W) & (along > 0)
            r = strip & (f >= k - RAMP_F) & (f < k)
            h = np.where(r, BASE + 24 * (k - 1) + 4 * np.round(6 * (f - (k - RAMP_F)) / RAMP_F), h)
            trail |= (np.abs(across) < 17 + 5 * (vnoise(u, v, 9, 650) - 0.5)) & (along > 0) & (f >= k - 1 + 0.02) & (f < k + 0.35)
            if k < n:                                                     # po tarasie do następnej pochylni
                t = (a - th) % (2 * np.pi)
                trail |= (np.abs(f - k - 0.3) < 0.13 + 0.06 * (vnoise(u, v, 9, 651) - 0.5)) & (t < TURN)
        mat = np.where(trail & (f > 0), TR.DIRT, mat)
        Hm, Mm = H[m], MAT[m]
        Hm[on] = h[on].astype(np.int32)
        low = on & (lev == 0) & ~trail
        keep = Mm.copy()
        Mm[on] = mat[on]
        Mm[low] = np.where(np.isin(keep[low], (TR.GRASS, TR.DIRT)), keep[low], TR.GRASS)
        H[m], MAT[m] = Hm, Mm
        w = walk[m]; w[on] = True; walk[m] = w
        p = path[m]; p[on & trail] = True; path[m] = p
    return walk, path


def level(u, v):
    """poziom góry w punkcie (0 – poza górami)"""
    gu, gv = np.array([[float(u)]]), np.array([[float(v)]])
    best = 0
    for _, _, f, *_, n, _ in _fields(gu, gv):
        best = max(best, int(np.clip(np.floor(f[0]), 0, n)))
    return best


def rocky(u, v):
    """punkt na skalnej części góry – bez zwykłych drzew, za to uschłe drzewa, czaszki i głazy"""
    gu, gv = np.array([[float(u)]]), np.array([[float(v)]])
    return any(f[0] >= rock for _, _, f, *_, n, rock in _fields(gu, gv))


def summits():
    """szczyty dla gry (world.json → peaks): globalnie u, v, wysokość"""
    return [[u, v, BASE + 24 * n] for (u, v, n, _) in PEAKS]
