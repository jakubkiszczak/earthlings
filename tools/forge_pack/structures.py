"""Kuźnia i port z molo (paczka budynki_v3: kuznia_v3_out/forge_v3.py, port_v3_out/port_v3.py) do gry: ten sam model wokselowy co w paczce,
bez „wyspy” terenu (ziemia, trawa, woda paczki) – budynek stoi na terenie gry. Skala ×2 (jak krypta: drzwi na wysokość
bohatera 42×63; 1 woksel = 4 teksele = 1 pole siatki chodzenia). 4 widoki: widok k paczki pokazuje model obrócony
o k × 90° (np.rot90); dla obrotu kamery r gra bierze widok (strona − r) % 4.
Budowla pocięta na części z własną głębią (bryły rzutu z góry; podłoga i pomost – część 0 pod postaciami): każdy piksel
należy do części woksela, który trafił (render silnika paczki z mapą wokseli – render_vox).
Wynik: assets/art/props/<nazwa>/<nazwa>_<1..4>.png – arkusz części widoku + <nazwa>.json: kotwica (środek modelu na
poziomie gruntu), części (środek w wokselach względem środka modelu, układ widoku 1) i ich prostokąty w arkuszach
[x, y, w, h, przesunięcie od kotwicy ox, oy],
pola blokujące (woksele, względem środka, układ widoku 1 = świat przy r = 0), pomost (port: deski nad wodą – przechodnie),
punkty paleniska / kowadła (kuźnia).
Detale w skali gry jak w budynkach Stilden i krypcie (tools/crypt.py): wyostrzenie, osobny odcień każdej cegły i dachówki,
1-px fazowanie z lewej-góry, pęknięcia, zacieki pod okapem, mech.
Uruchomienie: .venv/bin/python tools/forge_pack/structures.py forge|port"""
import importlib
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art_source'
PACK = ART / 'budynki_v3'
SRC = {'forge': PACK / 'kuznia_v3_out', 'port': PACK / 'port_v3_out'}
SCALE = 2
GROUND = 8                                   # wierzch gruntu paczki (woksele z = 7 to trawa / bruk)


def load(name):
    sys.path[:0] = [str(SRC[name]), str(PACK)]
    E = importlib.import_module('engine')
    E.CRISP = True
    E.PAL[E.PLINTH] = [(110, 106, 110), (102, 98, 104), (118, 114, 118)]
    M = importlib.import_module('forge_v3' if name == 'forge' else 'port_v3')
    G, A = M.build()
    return E, G, A


def render_vox(E, G2, A2):
    """render silnika paczki + dla każdego piksela trafiony woksel (x, y, z) w siatce G2 (−1 – brak, np. kontur)"""
    if not hasattr(E, '_render_vox'):
        import inspect
        src = inspect.getsource(E.render).replace('def render(', 'def _render_vox(', 1)
        key = '    var = (hash3(vx, vy, vz) * 3).astype(int) % 3'
        assert key in src
        src = src.replace(key, "    globals()['_VOX'] = (hidx, vx, vy, vz, W, H)\n" + key)
        exec(src, E.__dict__)
    img = E._render_vox(G2, A2)
    hidx, vx, vy, vz, W, H = E._VOX
    vox = np.full((H * W, 3), -1, np.int32)
    vox[hidx] = np.stack([vx, vy, vz], 1)
    return img, vox.reshape(H, W, 3)


def parts_of(E, block, C):
    """części budowli z osobną głębią: spójne bryły rzutu z góry (sąsiedztwo 8); długie, cienkie (balustrady, płoty)
    cięte na odcinki po 10 wokseli. Zwraca mapę etykiet (0 – podłoga / pomost) i środki części (woksele względem C)."""
    from scipy import ndimage as ndi
    lab, n = ndi.label(block, structure=np.ones((3, 3)))
    out = np.zeros_like(lab)
    k = 0
    for i in range(1, n + 1):
        m = lab == i
        xs, ys = np.nonzero(m)
        bw, bh = np.ptp(xs) + 1, np.ptp(ys) + 1
        thin = m.sum() / (bw * bh) < 0.4 and max(bw, bh) > 14
        if thin:
            for cx in range(xs.min(), xs.max() + 1, 10):
                for cy in range(ys.min(), ys.max() + 1, 10):
                    sub = m.copy(); sub[:cx] = False; sub[cx + 10:] = False; sub[:, :cy] = False; sub[:, cy + 10:] = False
                    if sub.any():
                        k += 1; out[sub] = k
        else:
            k += 1; out[m] = k
    cen = [None] + [[round(float(np.nonzero(out == j)[0].mean() - C + 0.5), 1), round(float(np.nonzero(out == j)[1].mean() - C + 0.5), 1)]
                    for j in range(1, k + 1)]
    return out, cen


def detail(f, k):
    """obraz widoku w pikselach paczki → ×2 z detalami w skali gry (funkcje krypty)"""
    sys.path.insert(0, str(ROOT / 'tools'))
    import crypt as CR
    a = CR._sharpen(f)
    a = CR._bricks(a, 11 + k)
    a = np.repeat(np.repeat(a, SCALE, 0), SCALE, 1)
    a = CR._bevel(a)
    a = CR._weather(a, 11 + k, n_cracks=14, n_moss=24)
    return np.ascontiguousarray(a)


def strip_island(E, G):
    """usuwa wyspę paczki: wszystko poniżej gruntu, a na poziomie gruntu – trawę, ziemię, piasek i wodę"""
    G = G.copy()
    G[:, :, :7] = 0
    nat = [E.GRASS, E.DIRT, E.EARTH, E.SAND, E.WATER, E.DEEPW, E.FOAM, E.MOSS, E.PEBBLE]
    lay = G[:, :, 7]
    lay[np.isin(lay, nat)] = 0
    # pozostałości przy ziemi bez nic nad sobą (kępki, piana) – zostają tylko, gdy coś na nich stoi
    for m in (E.TUFT, E.FOAM):
        G[:, :, 8][(G[:, :, 8] == m) & (G[:, :, 7] == 0)] = 0
    return G


def footprint(E, G):
    """pola blokujące: kolumny z czymś wyższym niż 1 woksel nad gruntem (bez roślin, dymu, cienkich lin)"""
    soft = [0, E.TUFT, E.BUSH, E.FLOWR, E.FLOWY, E.SMOKE, E.ROPE, E.GLOW, E.FLAME, E.LEAF, E.LEAFDK, E.PAPER]
    tall = ~np.isin(G[:, :, GROUND + 1:], soft)
    block = tall.any(2)
    # pomost: deski (i kamienny podjazd) tuż nad gruntem – molo nad wodą, przechodnie
    deck = (np.isin(G[:, :, 7], [E.PLANK, E.WOOD]) | np.isin(G[:, :, 8], [E.PLANK, E.WOOD, E.PLINTH])) & ~block
    return block, deck


def centroid(G, mats):
    xs, ys, zs = np.nonzero(np.isin(G, mats))
    return [round(float(xs.mean()), 1), round(float(ys.mean()), 1)] if len(xs) else None


def main(name):
    E, G, A = load(name)
    N, Z = E.N, E.Z
    C = N // 2
    G = strip_island(E, G)
    if name == 'forge':                          # kuźnia stoi w mieście na bruku – bez krzaków i kwiatów z wyspy paczki
        G[np.isin(G, [E.BUSH, E.FLOWR, E.FLOWY, E.TUFT, E.LEAF, E.LEAFDK])] = 0
    block, deck = footprint(E, G)
    lab, cen = parts_of(E, block, C)
    R = [E.rotate(G, A, k) for k in range(4)]
    RV = [render_vox(E, *r) for r in R]
    fr = [f for f, _ in RV]
    a = np.stack(fr)[..., 3].max(0) > 0
    ys, xs = np.nonzero(a)
    y0, y1, x0, x1 = ys.min() - 1, ys.max() + 2, xs.min() - 1, xs.max() + 2
    # rzut punktu (x, y, z): px = 2N + 2(x − y), py = 2Z + x + y − 2z (render w silniku paczki)
    ax, ay = 2 * N - x0, 2 * Z + 2 * C - 2 * GROUND - y0
    out = ROOT / 'assets' / 'art' / 'props' / name
    out.mkdir(parents=True, exist_ok=True)
    from scipy import ndimage as ndi
    views = []
    for k, (f, vox) in enumerate(RV):
        img = detail(np.ascontiguousarray(f[y0:y1, x0:x1]), k)
        vx = vox[y0:y1, x0:x1]
        lk = np.rot90(lab, k)                                   # etykiety w siatce obróconej jak G
        pid = np.where(vx[..., 0] >= 0, lk[np.clip(vx[..., 0], 0, N - 1), np.clip(vx[..., 1], 0, N - 1)], -1)
        # piksele bez woksela (kontur) – część najbliższego trafionego piksela
        miss = pid < 0
        if miss.any():
            _, (iy, ix) = ndi.distance_transform_edt(miss, return_indices=True)
            pid = pid[iy, ix]
        pid = np.repeat(np.repeat(pid, SCALE, 0), SCALE, 1)
        vis = img[..., 3] > 0
        # arkusz widoku: części jedna pod drugą (wiersze półkami), prostokąty i przesunięcia od kotwicy
        rects, tiles = [], []
        for j in range(len(cen)):
            m = vis & (pid == j)
            if not m.any():
                rects.append(None); continue
            yy, xx = np.nonzero(m)
            ty0, ty1, tx0, tx1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
            t = img[ty0:ty1, tx0:tx1].copy()
            t[~m[ty0:ty1, tx0:tx1]] = 0
            tiles.append((j, t, int(tx0 - ax * SCALE), int(ty0 - ay * SCALE)))
        # pakowanie półkowe
        SW = 1024
        x = y = sh = 0
        place = {}
        for j, t, ox, oy in sorted(tiles, key=lambda q: -q[1].shape[0]):
            h, w = t.shape[:2]
            if x + w > SW:
                x, y, sh = 0, y + sh + 1, 0
            place[j] = (x, y, w, h, ox, oy)
            x += w + 1; sh = max(sh, h)
        sheet = np.zeros((y + sh, SW, 4), np.uint8)
        for j, t, ox, oy in tiles:
            px_, py_, w, h, _, _ = place[j]
            sheet[py_:py_ + h, px_:px_ + w] = t
        Image.fromarray(sheet).save(out / f'{name}_{k + 1}.png', optimize=True)
        Image.fromarray(img).save(Path('/private/tmp/claude-501/s/554430320396/scratchpad') / f'{name}_full_{k + 1}.png')
        views.append([list(place[j]) if j in place else None for j in range(len(cen))])
    block, deck = footprint(E, G)
    rel = lambda m: [[int(x - C), int(y - C)] for x, y in zip(*np.nonzero(m))]
    meta = dict(anchor=[int(ax * SCALE), int(ay * SCALE)], scale=SCALE, texelsPerVoxel=2 * SCALE, block=rel(block), deck=rel(deck),
                parts=cen, views=views)
    if name == 'forge':
        meta['hearth'] = [47.5, 29.0]          # przed paleniskiem pieca (FX, FY + 8 w forge_v3.py)
        meta['anvil'] = [40.5, 42.0]           # przed kowadłem (AX_, AY_)
    meta['center'] = C
    (out / f'{name}.json').write_text(json.dumps(meta, separators=(',', ':')))
    # podgląd rzutu z góry: blok – czerwony, pomost – brązowy
    top = np.zeros((N, N, 3), np.uint8) + 40
    top[block] = (200, 60, 50)
    top[deck] = (150, 110, 60)
    Image.fromarray(top.transpose(1, 0, 2)).resize((N * 4, N * 4), Image.NEAREST).save(
        Path('/private/tmp/claude-501/s/554430320396/scratchpad') / f'{name}_top.png')
    print(name, 'anchor', meta['anchor'], 'size', (x1 - x0) * SCALE, (y1 - y0) * SCALE, 'block', len(meta['block']), 'deck', len(meta['deck']),
          meta.get('hearth'), meta.get('steel'))


if __name__ == '__main__':
    main(sys.argv[1])
