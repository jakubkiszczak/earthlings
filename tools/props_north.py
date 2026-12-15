"""Obiekty gór północy (Spider Hollows, Shadow Pass, płaskowyż nad klifem Meadows), rysowane kodem w stylu props.py:
uschłe drzewa, czaszki i kości zwierząt, pajęczyny. Światło z lewej-góry, kontur ciemny, dithering Bayera.
Tymczasowe do czasu fazy 2 paczki Cowork (sosny górskie, kokony, kości) – wtedy można je podmienić."""
import numpy as np
from scipy import ndimage as ndi

import pixelkit as S

hexs, ramp = S.hexs, S.ramp

# kora martwego drzewa: wyblakła, szarobrązowa
DT = hexs(['#16120f', '#251f1b', '#382f29', '#4d423a', '#655850', '#7e7066', '#988a7e', '#b1a497'])
# kość: ciepła biel z szarym cieniem
BONE = hexs(['#2a2520', '#4f473d', '#7a6f60', '#a39784', '#c8bca6', '#e2d8c3', '#f3ecdc'])
# nić pajęczyny
WEB = hexs(['#8f979e', '#b8c0c6', '#dfe5e9', '#f6f9fb'])


def _shade(col, al, lx, ly, pal, seed, base=3.0):
    """cieniowanie wg położenia piksela względem osi gałęzi (lx: −1 lewa krawędź … 1 prawa)"""
    h, w = al.shape
    yy, xx = np.mgrid[0:h, 0:w]
    f = base - 2.0 * lx - 0.6 * ly + 0.9 * (S.hsh(xx // 2, yy // 3, seed) - 0.5) - 1.2 * ((xx + yy // 5) % 5 == 0)
    col[al] = ramp(pal, f[al], True, xx[al], yy[al])


def deadtree(k):
    """uschłe drzewo bez liści: pochylony pień, rozwidlone konary (rekurencyjnie), złamany wierzchołek"""
    r = np.random.default_rng(700 + k)
    th = (64, 82, 52, 96)[k % 4]                      # wysokość pnia z koroną
    w, h = 96, th + 26
    al = np.zeros((h, w), bool)
    lx = np.zeros((h, w), np.float32)
    best = np.full((h, w), 1e9, np.float32)
    cx, by = w // 2, h - 4

    def seg(x0, y0, x1, y1, r0, r1):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 2
        for t in np.linspace(0, 1, n):
            px, py, rr = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r0 + (r1 - r0) * t
            ya, yb = int(max(0, py - rr - 1)), int(min(h, py + rr + 2))
            xa, xb = int(max(0, px - rr - 1)), int(min(w, px + rr + 2))
            if ya >= yb or xa >= xb:
                continue
            sy, sx = np.mgrid[ya:yb, xa:xb]
            d = np.hypot(sx - px, (sy - py) * 0.8)
            m = d <= rr + 0.15
            upd = m & (d / max(rr, 0.5) < best[ya:yb, xa:xb])
            best[ya:yb, xa:xb][upd] = (d / max(rr, 0.5))[upd]
            lx[ya:yb, xa:xb][upd] = ((sx - px) / max(rr, 0.5))[upd]
            al[ya:yb, xa:xb] |= m

    def branch(x, y, ang, L, rad, depth):
        x1, y1 = x + np.sin(ang) * L, y - np.cos(ang) * L
        seg(x, y, x1, y1, rad, max(0.5, rad * 0.62))
        if depth == 0 or L < 5:
            return
        nb = 2 if r.random() < 0.75 else 3
        for i in range(nb):
            da = (i - (nb - 1) / 2) * (0.55 + 0.35 * r.random()) + 0.25 * (r.random() - 0.5)
            branch(x1, y1, ang + da, L * (0.58 + 0.18 * r.random()), max(0.5, rad * 0.62), depth - 1)

    lean = (r.random() - 0.5) * 0.35
    trunk = th * 0.48
    # pień: dwa odcinki z lekkim skrętem
    mx, my = cx + np.sin(lean) * trunk * 0.5, by - trunk * 0.5
    seg(cx, by, mx, my, 4.2 + k % 2, 3.4)
    tx, ty = mx + np.sin(lean * 1.6) * trunk * 0.5, my - trunk * 0.5
    seg(mx, my, tx, ty, 3.4, 2.6)
    # korzenie
    for s in (-1, 1):
        seg(cx, by - 2, cx + s * (7 + 3 * r.random()), by + 1, 2.2, 0.8)
    # konary
    branch(tx, ty, lean * 1.6 - 0.15, th * 0.26, 2.4, 3)
    branch(mx - 1, my + 4, -0.9 - 0.3 * r.random(), th * 0.24, 1.8, 2)
    branch(mx + 1, my - 2, 0.85 + 0.3 * r.random(), th * 0.22, 1.7, 2)
    if k % 2:                                           # złamany konar w dół
        seg(mx + 2, my + 6, mx + 14, my + 12, 1.5, 0.8)
    col = np.zeros((h, w, 3), np.float32)
    _shade(col, al, lx, 0, DT, 710 + k)
    out = ndi.binary_dilation(al) & ~al
    col[out] = DT[0]
    al |= out
    ys, xs = np.nonzero(al)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, max(0, xs.min() - 1), min(w, xs.max() + 2)
    return col[y0:y1, x0:x1], al[y0:y1, x0:x1], (cx - x0, by - y0)


def skull(k):
    """czaszka i kości zwierzęcia na ziemi: 0 – koza górska z rogami, 1 – jeleń z porożem, 2 – kupka kości"""
    w, h = 30, 22
    al = np.zeros((h, w), bool)
    f = np.full((h, w), 3.0, np.float32)
    yy, xx = np.mgrid[0:h, 0:w]
    cx, cy = w // 2, 13

    def blob(px, py, rx, ry, lvl=0.0):
        d = ((xx - px) / rx) ** 2 + ((yy - py) / ry) ** 2
        m = d <= 1
        al[m] = True
        nz = np.sqrt(np.clip(1 - d, 0, 1))
        f[m] = (3.4 + 2.2 * (-(xx - px) / rx * 0.6 - (yy - py) / ry * 0.8 + nz * 0.6) + lvl)[m]
        return m

    def line(x0, y0, x1, y1, lvl=3.5):
        for t in np.linspace(0, 1, 40):
            px, py = int(round(x0 + (x1 - x0) * t)), int(round(y0 + (y1 - y0) * t))
            if 0 <= px < w and 0 <= py < h:
                al[py, px] = True
                f[py, px] = lvl - 1.5 * t

    if k in (0, 1):
        blob(cx, cy - 2, 5.2, 4.0)                   # mózgoczaszka
        blob(cx + 4, cy + 2, 4.2, 2.4, -0.3)         # pysk (w prawo-dół)
        for ex in (cx - 2, cx + 2):                  # oczodoły
            al[cy - 2, ex] = True; f[cy - 2, ex] = -2
            al[cy - 1, ex] = True; f[cy - 1, ex] = -1
        f[cy + 2, cx + 7] = -1                       # nozdrza
        if k == 0:                                   # rogi kozy – zakrzywione łuki
            for s in (-1, 1):
                a = np.linspace(0, 2.2, 30)
                for t in a:
                    px = cx + s * (3 + 5 * np.sin(t * 0.8))
                    py = cy - 5 - 5 * np.sin(t) + 2 * t
                    X, Y = int(round(px)), int(round(py))
                    if 0 <= X < w and 0 <= Y < h:
                        al[Y, X] = True; f[Y, X] = 2.6 - s * 0.8
        else:                                        # poroże jelenia
            for s in (-1, 1):
                line(cx + s * 3, cy - 5, cx + s * 9, cy - 12, 3.2 - s)
                line(cx + s * 6, cy - 8, cx + s * 5, cy - 14, 3.0 - s)
                line(cx + s * 8, cy - 11, cx + s * 12, cy - 13, 2.8 - s)
        # żebro i kość obok
        line(cx - 11, cy + 5, cx - 4, cy + 7, 3.2)
        line(cx - 11, cy + 7, cx - 5, cy + 8, 2.6)
    else:
        for (x0, y0, x1, y1) in ((4, 15, 18, 11), (8, 18, 24, 17), (12, 9, 20, 16), (3, 11, 10, 19)):
            line(x0, y0, x1, y1, 3.6)
            for (ex, ey) in ((x0, y0), (x1, y1)):    # nasady kości
                blob(ex, ey, 1.6, 1.3, 0.4)
        blob(22, 9, 4.0, 3.0)                        # mała czaszka
        al[9, 21] = True; f[9, 21] = -2
    col = np.zeros((h, w, 3), np.float32)
    col[al] = ramp(BONE, f[al], True, xx[al], yy[al])
    out = ndi.binary_dilation(al) & ~al
    col[out] = BONE[0]
    al |= out
    ys, xs = np.nonzero(al)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return col[y0:y1, x0:x1], al[y0:y1, x0:x1], ((x1 - x0) // 2, int((y1 - y0) * 0.7))


def web(k):
    """pajęczyna: nici promieniste i spirala, rozpięta między ziemią a skałą (od frontu, czytelna w każdym widoku);
    0 – duża, 1 – mała, 2 – rozdarta"""
    R = (24, 16, 21)[k]
    w, h = 2 * R + 6, int(2 * R * 0.95) + 6
    al = np.zeros((h, w), bool)
    lvl = np.zeros((h, w), np.float32)
    cx, cy = w / 2, h * 0.46
    rng = np.random.default_rng(900 + k)
    nrad = 9 + k
    angs = np.sort(rng.random(nrad) * 2 * np.pi)
    ends = []
    for a in angs:
        L = R * (0.85 + 0.15 * rng.random())
        ends.append(L)
        for t in np.linspace(0, 1, int(L * 2)):
            X, Y = int(round(cx + np.cos(a) * L * t)), int(round(cy + np.sin(a) * L * t * 0.95))
            if 0 <= X < w and 0 <= Y < h:
                al[Y, X] = True; lvl[Y, X] = 2.2 + 1.2 * (1 - t)
    torn = (angs > 0.6) & (angs < 2.0) if k == 2 else np.zeros(nrad, bool)
    for ring in np.arange(4, R, 3.6):
        for i in range(nrad):
            if torn[i]:
                continue
            a0, a1 = angs[i], angs[(i + 1) % nrad] + (2 * np.pi if i == nrad - 1 else 0)
            if ring > min(ends[i], ends[(i + 1) % nrad]):
                continue
            for t in np.linspace(0, 1, 14):
                a = a0 + (a1 - a0) * t
                rr = ring * (1 - 0.12 * np.sin(np.pi * t))    # nić lekko zwisa między promieniami
                X, Y = int(round(cx + np.cos(a) * rr)), int(round(cy + np.sin(a) * rr * 0.95))
                if 0 <= X < w and 0 <= Y < h:
                    al[Y, X] = True; lvl[Y, X] = max(lvl[Y, X], 1.4 + 0.08 * (R - ring))
    al[int(cy), int(cx)] = True; lvl[int(cy), int(cx)] = 3.8
    # przerzedzenie dalekich nici (półprzezroczystość w pixel arcie)
    yy, xx = np.mgrid[0:h, 0:w]
    far = np.hypot(xx - cx, yy - cy) > R * 0.7
    al &= ~(far & ((xx + yy) % 3 == 0))
    col = np.zeros((h, w, 3), np.float32)
    col[al] = ramp(WEB, lvl[al], True, xx[al], yy[al])
    return col, al, (int(cx), h - 3)


def all_sprites(rgba):
    spr = {}
    for k in range(4):
        c, a, anc = deadtree(k)
        spr[f'deadtree{k}'] = (rgba(c, a), anc)
    for k in range(3):
        c, a, anc = skull(k)
        spr[f'skull{k}'] = (rgba(c, a), anc)
        c, a, anc = web(k)
        spr[f'web{k}'] = (rgba(c, a), anc)
    return spr
