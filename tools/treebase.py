"""Drzewa z paczki drzewa.zip: usunięcie „wyspy” ziemi pod drzewem (trawa, ziemia i ciemny kontur) – drzewo stoi wtedy
bezpośrednio na terenie gry, cień rysuje generator świata. Zostaje korona (ciągły obszar od góry w każdej kolumnie)
i pień (brązowe piksele w środkowych kolumnach do poziomu stóp)."""
import numpy as np


def strip_island(a, anchor):
    a = a.copy()
    h, w = a.shape[:2]
    ax, ay = anchor
    vis = a[..., 3] > 0
    rgb = a[..., :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    island_top = ay - w // 4 - 4                     # górny róg rombu podstawy
    keep = np.zeros_like(vis)
    for x in range(w):
        col = vis[:, x]
        ys = np.where(col)[0]
        if not len(ys):
            continue
        y = ys[0]
        # korona: ciągły odcinek od góry; kończy się na przerwie albo na wysokości wyspy
        while y < h and col[y] and (y < island_top or not (np.abs(x - ax) <= 8)):
            if y >= island_top and (y - island_top) > 2 and not _leafy(r[y, x], g[y, x], b[y, x]):
                break
            keep[y, x] = True
            y += 1
            if y >= island_top + 8 and abs(x - ax) > 8:
                break
    # pień: brązowe / ciemne piksele blisko osi do poziomu kotwicy
    trunk = vis & (np.abs(np.arange(w)[None, :] - ax) <= 8) & (np.arange(h)[:, None] <= ay + 1) & (np.arange(h)[:, None] >= island_top - 30)
    brown = (r > g) & (r - b > 10) & (g < 150)
    dark = (r + g + b) < 150
    keep |= trunk & (brown | dark)
    # korona nad wyspą (wszystko powyżej górnego rogu podstawy)
    keep[:max(0, island_top), :] |= vis[:max(0, island_top), :]
    a[~keep] = 0
    # pojedyncze, odcięte piksele (resztki konturu) – usunięte
    al = a[..., 3] > 0
    n = np.zeros_like(al, dtype=int)
    n[1:, :] += al[:-1, :]; n[:-1, :] += al[1:, :]; n[:, 1:] += al[:, :-1]; n[:, :-1] += al[:, 1:]
    a[al & (n == 0)] = 0
    return a


def _leafy(r, g, b):
    return g > r and g > b - 10


ISLAND_ONLY = {(140, 188, 60), (96, 156, 44), (34, 86, 34), (170, 132, 82), (20, 56, 30)}


def strip_island_conifer(a, anchor):
    """sosna: korona schodzi prawie do ziemi – cięcie poziome tuż nad stopami, kolory występujące tylko na wyspie usunięte"""
    a = a.copy()
    h, w = a.shape[:2]
    ax, ay = anchor
    top = ay - w // 4
    rgb = a[..., :3]
    vis = a[..., 3] > 0
    yy, xx = np.mgrid[0:h, 0:w]
    isl = np.zeros_like(vis)
    for c in ISLAND_ONLY:
        isl |= (rgb == np.array(c, np.uint8)).all(-1)
    remove = vis & (yy >= top) & isl
    # kontur wyspy: ciemne piksele pod koroną sąsiadujące z usuniętą trawą albo z pustką poniżej
    dark = (rgb.astype(int).sum(-1) < 80)
    for _ in range(2):
        gone = ~vis | remove
        nb = np.zeros_like(gone)
        nb[:-1] |= gone[1:]; nb[1:] |= gone[:-1]
        remove |= vis & dark & nb & (yy >= ay - 2)
    a[remove] = 0
    al = a[..., 3] > 0
    n = np.zeros_like(al, dtype=int)
    n[1:, :] += al[:-1, :]; n[:-1, :] += al[1:, :]; n[:, 1:] += al[:, :-1]; n[:, :-1] += al[:, 1:]
    a[al & (n <= 1) & (yy >= top)] = 0
    return a
