"""Mapa świata dla okna M: rzut izometryczny całego świata (jak widok gry) w 4 obrotach, pomniejszony: 1 piksel = K tekseli.
Teren z tools/worldgen.py (layout), drzewa z props_in, poza światem przezroczysto (pergamin okna), morze przy SEA_END
rozpływa się w mgle. Bez napisów – nazwy i znaczniki rysuje gra (src/ui/worldmap.ts).
Drugi obraz (south) – Open Sea i pustynia za mgłą.
Trzeci (tornemia) – stolica z okolicami w większej skali (tylko on: argument `tornemia`).
Zapisuje assets/generated/map/{map,south,tornemia}_{0..3}.png i map.json (przesunięcie początku układu dla każdego obrotu).
.venv/bin/python tools/map_image.py"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mountains as MT   # noqa: E402
import north as NO       # noqa: E402
import pixelkit as K_    # noqa: E402
import worldgen as WG    # noqa: E402
import terrain as TR     # noqa: E402

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'generated' / 'map'
C, S, K = WG.C, 10, 20                    # komórka; próbka terenu i piksel mapy (teksele)
MAIN = (WG.G0 * C, WG.G1 * C, (WG.G0 - 2) * C, (WG.G1 + 2) * C)
B = WG.BANK
SOUTH = (B['cx'] * C, (B['cx'] + B['w']) * C, B['cy'] * C, (B['cy'] + B['h']) * C)


def terrain(south=False):
    """kolor (RGBA) i wysokość próbek świata, widok z góry"""
    U0, U1, V0, V1 = SOUTH if south else MAIN
    gu, gv = np.meshgrid(np.arange(U0 + S / 2, U1, S, dtype=np.float32), np.arange(V0 + S / 2, V1, S, dtype=np.float32))
    H, MAT, _ = WG.layout(gu, gv, base_out={})
    fog = np.clip((gv - (WG.SEA_END - 260)) / 260, 0, 1) * (gv < WG.G1 * C + C)      # morze niknie we mgle
    inw = WG.in_world(gu, gv) & ((gv < WG.SEA_END) | (gv >= (WG.G1 + 1) * C))
    if south:
        fog, inw = np.clip((V0 + 260 - gv) / 260, 0, 1), np.ones(gu.shape, bool)
    # paleta: trawa wg krainy, reszta wg materiału
    pal = {0: ((74, 130, 48), (96, 154, 56)), 1: ((88, 102, 54), (106, 120, 64)), 2: ((38, 82, 44), (50, 100, 50))}
    ci, cj = np.floor(gu / C).astype(int), np.floor(gv / C).astype(int)
    pid = np.zeros(H.shape, int)
    for (i, j), (_, b) in WG.CELLS.items():
        pid[(ci == i) & (cj == j)] = WG.BIOMES[b]['pal']
    img = np.zeros(H.shape + (3,), np.float32)
    n = WG.vnoise(gu, gv, 60, 17) > 0.5
    for p, (a, b) in pal.items():
        img[pid == p] = a
        img[(pid == p) & n] = b
    col = {TR.DIRT: (150, 112, 66), TR.PATH: (204, 178, 132), TR.PAVE: (176, 160, 138), TR.WATER: (40, 104, 168),
           TR.WALL: (150, 140, 132), TR.STONE: (126, 118, 114), TR.ROOF: (190, 84, 48), TR.SAND: (216, 170, 104)}
    for k, c in col.items():
        img[MAT == k] = c
    if south:                                                          # piaskowiec gór i wydmy
        img[(MAT == TR.STONE) & (gv > V0 + 3 * C)] = (168, 104, 62)
        img[(MAT == TR.SAND) & (WG.vnoise(gu, gv, 90, 19) > 0.55)] = (204, 156, 92)
    north = NO.in_north(gu, gv)
    img[north & (MAT == TR.GRASS)] = (70, 84, 76)
    for b in WG.town_buildings():
        m = (gu >= b['u0']) & (gu <= b['u1']) & (gv >= b['v0']) & (gv <= b['v1'])
        img[m] = (96, 104, 124) if str(b['tag']).startswith('church') else (190, 84, 48) if b['tag'] else (60, 92, 150)
    # głębia morza: przy brzegu jaśniej
    sea = MAT == TR.WATER
    d = ndi.distance_transform_edt(sea)
    img[sea & (d < 4)] = (90, 168, 200)
    img[sea & (d >= 4) & (d < 9)] = (58, 130, 186)
    # drzewa (kropki koron)
    tree = np.zeros(H.shape, bool)
    for (kind, idx, u, v) in [] if south else WG.props_in(U0 + 8, V0 + 8, U1 - 8, V1 - 8):
        j, i = int((v - V0) // S), int((u - U0) // S)
        if kind == 'tree' and MAT[j, i] == TR.GRASS and H[j, i] >= WG.BASE and not (C < u < 2 * C and C < v < 2 * C) \
                and float(WG.road_dist(np.array([u]), np.array([v]))[0]) > 40 and v < WG.river_v(u) - 94:
            tree[j - 1:j + 2, i - 1:i + 2] = True
    img[tree] = img[tree] * 0.62
    Hm = np.where(sea, WG.SEA_H, H).astype(np.float32)
    Hm[tree] += 34
    # światło z lewej-góry ekranu (−u), cienie za uskokami
    gx = ndi.sobel(Hm, axis=1) / 8
    gy = ndi.sobel(Hm, axis=0) / 8
    img *= np.clip(1 + np.clip(gx * 0.012 - gy * 0.006, -0.32, 0.28), 0.6, 1.35)[..., None]
    img *= np.clip(0.92 + (Hm - 48)[..., None] / 1500, 0.8, 1.25)
    a = np.where(inw, 1 - fog, 0)
    return gu, gv, np.clip(img, 0, 255), Hm, a


# kolory koron ctree0–11 (kolejność jak TREES w tornemia_land_sprites.py)
CROWNS = [(104, 168, 66), (208, 92, 46), (226, 182, 60), (222, 136, 166), (144, 116, 200), (92, 156, 60), (196, 78, 42), (150, 186, 118), (70, 152, 150), (214, 170, 52), (230, 150, 178), (138, 176, 108)]


def capital():
    """Tornemia z okolicami: teren, dachy, pola i korony drzew z tools/tornemia.py i tornemia_land.py; na skraju wszystko niknie we mgle"""
    import tornemia as TO
    LD = TO.LD
    step, SZ = 6, 5 * C
    U0, V0 = 40 * C, -1 * C
    gu, gv = np.meshgrid(np.arange(U0 + step / 2, U0 + SZ, step, dtype=np.float32), np.arange(V0 + step / 2, V0 + SZ, step, dtype=np.float32))
    H, MAT, _ = TO.apply(gu, gv)
    x, y = (gu - TO.OU) / TO.T, (gv - TO.OV) / TO.T
    img = np.zeros(H.shape + (3,), np.float32)
    n = WG.vnoise(gu, gv, 60, 17) > 0.5
    img[:] = (74, 130, 48)
    img[n] = (96, 154, 56)
    for k, c in {TR.DIRT: (150, 112, 66), TR.PATH: (204, 178, 132), TR.PAVE: (186, 170, 146), TR.WATER: (52, 124, 186), TR.WALL: (150, 140, 132), TR.STONE: (126, 118, 114), TR.ROOF: (150, 140, 128), TR.SAND: (216, 180, 116)}.items():
        img[MAT == k] = c
    for q in LD.FIELDS:                                                 # łany pasami
        m = (x >= q[0]) & (x < q[0] + q[2]) & (y >= q[1]) & (y < q[1] + q[3])
        img[m] = (222, 178, 74) if q[4] == 'wheat' else (206, 118, 44)
        img[m & (np.floor(y * 1.0) % 2 == 0)] = (190, 146, 56) if q[4] == 'wheat' else (96, 128, 48)
    img[LD.in_village(x, y) & (MAT == TR.DIRT)] = (74, 78, 88)
    roof = dict(orange=(204, 92, 46), terracotta=(176, 70, 50), blue=(60, 92, 176), teal=(48, 140, 136), purple=(112, 70, 168), slate=(96, 104, 124))
    Hm = np.where(MAT == TR.WATER, 46, H).astype(np.float32)
    for b in TO.buildings():
        m = (gu >= b['u0']) & (gu <= b['u1']) & (gv >= b['v0']) & (gv <= b['v1'])
        img[m] = roof.get(b['pal'], (190, 84, 48))
        Hm[m] = np.maximum(Hm[m], b['eave'])
    sea = MAT == TR.WATER
    d = ndi.distance_transform_edt(sea)
    img[sea & (d < 3)] = (96, 172, 204)
    # korony drzew w kolorach gatunków
    seen = []
    LD.props(lambda k, names, tx, ty, *a, **q: seen.append((names[0], tx, ty)) if k == 'tree' and not callable(names) else None, TO.land_grid(), lambda: 0.0, lambda r, a, b: 0)
    for (name, tx, ty) in seen:
        i, j = int((tx + TO.OU - U0) / step), int((ty + TO.OV - V0) / step)
        s = (slice(max(0, j - 3), j + 4), slice(max(0, i - 3), i + 4))
        o = np.hypot(gu[s] - tx - TO.OU, gv[s] - ty - TO.OV) < 17
        img[s][o] = CROWNS[int(name.split('_')[0][5:])]
        Hm[s] = np.where(o, Hm[s] + 40, Hm[s])
    gx, gy = ndi.sobel(Hm, axis=1) / 8, ndi.sobel(Hm, axis=0) / 8
    img *= np.clip(1 + np.clip(gx * 0.012 - gy * 0.006, -0.32, 0.28), 0.6, 1.35)[..., None]
    edge = np.minimum(np.minimum(gu - U0, U0 + SZ - gu), np.minimum(gv - V0, V0 + SZ - gv))
    return gu, gv, np.clip(img, 0, 255), Hm, np.clip(edge / 150, 0, 1)


def render(r, gu, gv, img, H, a, K=K):
    p, q = [(gu, gv), (gv, -gu), (-gu, -gv), (-gv, gu)][r]
    x = np.floor((p - q) / K).astype(int); base = (p + q) / 2
    X0 = int(x[a > 0].min()) - 2
    Y0 = int(np.floor((base - (H - 48))[a > 0].min() / K)) - 2
    W = int(x[a > 0].max()) - X0 + 3
    HH = int(np.ceil(base[a > 0].max() / K)) - Y0 + 4
    out = np.zeros((HH, W, 4), np.float32)
    order = np.argsort(base, axis=None, kind='stable')
    xs, b, h = (x.ravel() - X0)[order], base.ravel()[order], (H - 44).ravel()[order]
    col, al = img.reshape(-1, 3)[order], a.ravel()[order]
    by = K_.BAYER[:4, :4]
    ok = al > 0
    xs, b, h, col, al = xs[ok], b[ok], h[ok], col[ok], al[ok]
    yb = np.floor(b / K).astype(int) - Y0
    yt = np.floor((b - h) / K).astype(int) - Y0
    solid = al > by[yb % 4, xs % 4] * 0.98 + 0.01                       # zanikanie ditheringiem – bez półprzezroczystości
    # od tyłu do przodu: ściana (ciemniej) od podstawy do wierzchu, potem wierzch
    top = int((yb - yt).max())
    for lo in range(0, len(xs), 20000):
        sl = slice(lo, lo + 20000)
        xx, yy, tt, cc, ss = xs[sl], yb[sl], yt[sl], col[sl], solid[sl]
        for k in range(top, -1, -1):
            m = ss & (yy - k >= tt)
            out[yy[m] - k, xx[m], :3] = cc[m] * np.where(yy[m] - k == tt[m], 1.0, 0.62)[:, None]
            out[yy[m] - k, xx[m], 3] = 255
    # ciemny obrys krawędzi lądu i morza na pergaminie
    s = out[..., 3] > 0
    fade = np.zeros(s.shape, bool)
    fade[yb[al < 0.99], xs[al < 0.99]] = True                           # morze ginące we mgle – bez obrysu
    edge = ndi.binary_dilation(s, iterations=1) & ~s & ~ndi.binary_dilation(fade, iterations=3)
    out[edge] = (70, 48, 30, 255)
    rgb = np.round(out[..., :3] / 12) * 12                              # mniej barw – czystszy pixel art i mniejszy plik
    out[..., :3] = np.clip(rgb, 0, 255)
    return out.astype(np.uint8), [-X0, -Y0]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    metas = {}
    names = sys.argv[1:] or ('map', 'south', 'tornemia')
    for name in names:
        data = capital() if name == 'tornemia' else terrain(name == 'south')
        k = 12 if name == 'tornemia' else K
        meta = dict(k=k, base=48, views=[])
        for r in range(4):
            im, o = render(r, *data, K=k)
            Image.fromarray(im).save(OUT / f'{name}_{r}.png', optimize=True)
            meta['views'].append(dict(size=[im.shape[1], im.shape[0]], origin=o))
            print(name, r, im.shape, o, flush=True)
        metas[name] = meta
    old = json.load(open(OUT / 'map.json')) if (OUT / 'map.json').exists() else {}
    south, city = (metas.get(n) or old.get(n) for n in ('south', 'tornemia'))
    main_ = metas.get('map') or {q: old[q] for q in ('k', 'base', 'views')}
    json.dump({**main_, 'south': south, 'tornemia': city}, open(OUT / 'map.json', 'w'))


if __name__ == '__main__':
    main()
