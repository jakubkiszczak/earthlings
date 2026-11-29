"""Otwarta brama cmentarza: z grafiki zamkniętej bramy (paczka cmentarz_dodatki) usuwa skrzydła między słupkami
i dorysowuje dwa skrzydła otwarte do środka (prostopadle do linii bramy). Wynik: tablica RGBA."""
import numpy as np
from PIL import Image

METAL = [(26, 26, 32), (44, 45, 56), (64, 66, 80)]   # cień, kolor, blik prętów


def open_gate(path, k):
    a = np.array(Image.open(path).convert('RGBA')).astype(np.int32)
    h, w = a.shape[:2]
    rgb = a[..., :3]
    br, sat = rgb.mean(-1), rgb.max(-1) - rgb.min(-1)
    vis = a[..., 3] > 0
    stone = vis & (br > 110) & (sat < 40)
    cols = np.where(stone.sum(0) > 12)[0]
    gaps = [(cols[i - 1], cols[i]) for i in range(1, len(cols)) if cols[i] - cols[i - 1] > 1]
    xl, xr = max(gaps, key=lambda g: g[1] - g[0])          # wewnętrzne krawędzie słupków
    ground = vis & (sat > 38)
    out = a.copy()
    for x in range(xl + 1, xr):
        g = ground[:, x]
        gy = np.where(g)[0]
        top = gy.min() if len(gy) else h                           # pierwszy kolorowy piksel (ziemia albo kłódka)
        run = g[:-4] & g[1:-3] & g[2:-2] & g[3:-1] & g[4:]
        ry = np.where(run)[0]
        top_run = ry.min() if len(ry) else h                       # ziemia: co najmniej 5 kolorowych pikseli pod rząd
        yy = np.arange(h)
        m = vis[:, x] & (br[:, x] < 95) & (sat[:, x] < 30) & (yy < top)
        mid = xl + (xr - xl) * 0.2 < x < xr - (xr - xl) * 0.2
        if mid:                                                    # kłódka: brązowe piksele nad ziemią, środek bramy
            lock = vis[:, x] & (yy < top_run - 8) & (rgb[:, x, 0] > rgb[:, x, 2] + 20)
            m |= lock
            if lock.any():                                         # i ciemne piksele wokół kłódki (kontur)
                ys = np.where(lock)[0]
                m |= vis[:, x] & (br[:, x] < 95) & (sat[:, x] < 30) & (yy >= ys.min() - 2) & (yy <= ys.max() + 2) & (yy < top_run - 6)
        out[m, x, 3] = 0
    # linia bramy: „\” (wersje 1 i 3) albo „/” (2 i 4); skrzydła otwarte w drugim kierunku, ku tyłowi (w górę ekranu)
    back = (1, -0.5) if k in (1, 3) else (-1, -0.5)
    for px in (xl + 1, xr - 1):
        col = np.where(stone[:, px - 1 if px == xl + 1 else px + 1] if False else stone[:, xl if px == xl + 1 else xr])[0]
        base = int(col.max()) if len(col) else h - 12
        L, H = 14, 24
        for s in range(L):
            x = int(round(px + back[0] * s)); y0 = int(round(base - 4 + back[1] * s))
            if not (0 <= x < w):
                continue
            for y in range(y0 - H, y0 + 1):
                if not (0 <= y < h):
                    continue
                rail = y in (y0 - H, y0 - H + 1, y0 - 1, y0) or y == y0 - H // 2
                bar = s % 2 == 0
                if rail or bar:
                    c = METAL[2] if (rail and y == y0 - H) else METAL[1] if bar else METAL[0]
                    out[y, x] = (*c, 255)
        # kontur
    alpha = out[..., 3] > 0
    edge = np.zeros_like(alpha)
    edge[1:-1, 1:-1] = ~alpha[1:-1, 1:-1] & (alpha[:-2, 1:-1] | alpha[2:, 1:-1] | alpha[1:-1, :-2] | alpha[1:-1, 2:])
    new = edge & (a[..., 3] == 0)
    out[new] = (16, 14, 20, 255)
    return out.astype(np.uint8)


if __name__ == '__main__':
    import sys
    tiles = [open_gate(f'assets/art/props/cemetery/brama_{k}.png', k) for k in range(1, 5)]
    W = sum(t.shape[1] for t in tiles) + 30
    c = Image.new('RGBA', (W, 80), (80, 90, 100, 255)); x = 0
    for t in tiles:
        im = Image.fromarray(t); c.paste(im, (x, 0), im); x += t.shape[1] + 10
    c.resize((c.width * 5, c.height * 5), Image.NEAREST).save(sys.argv[1])
