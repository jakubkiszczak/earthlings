"""Złoże rudy żelaza (Glastemia, górnictwo): głaz z rdzawymi żyłami rudy w tym samym silniku wokselowym co paczki
(kuźnia, port – tools/forge_pack/engine_v2.py, tryb CRISP). Wersje: pełne (3 kształty) i wykopane (gruz, odłamki).
4 widoki (obroty o 90°) – jak budynki z paczek. Bez „wyspy” terenu: głaz stoi na terenie gry.
Wynik: assets/art/props/ore/ore_<kształt>_<full|mined>_<1..4>.png + ore.json (kotwica – środek podstawy).
Uruchomienie: .venv/bin/python tools/forge_pack/ore.py"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import engine_v2 as E  # noqa: E402

E.CRISP = True
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'art' / 'props' / 'ore'
N, Z = E.N, E.Z
ORE, ORELT = 81, 82
E.PAL[ORE] = [(150, 74, 44), (136, 64, 38), (164, 86, 52)]           # rdzawa ruda (hematyt)
E.PAL[ORELT] = [(204, 120, 70), (190, 108, 60), (216, 134, 82)]      # jasne błyski żył
C = 38                                                                 # środek siatki


def blob(G, rng, cx, cy, rx, ry, h, z0=8):
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    d = ((xs - cx) / rx) ** 2 + ((ys - cy) / ry) ** 2
    hm = np.where(d < 1, h * np.clip(1 - d, 0, 1) ** 0.55, 0) + E.value_noise(N, 5, int(rng.integers(1000))) * 1.6 * (d < 1)
    for x, y in zip(*np.nonzero(hm > 0.8)):
        for z in range(z0, z0 + int(hm[x, y]) + 1):
            G[x, y, z] = E.ROCKDK if (z * 5 + x * 3 + y * 7) % 9 == 0 else E.ROCK
    return hm


def veins(G, rng, n):
    """rdzawe żyły po powierzchni głazu: krótkie łamane linie na widocznych wokselach"""
    surf = [(x, y, z) for x, y, z in zip(*np.nonzero(np.isin(G, (E.ROCK, E.ROCKDK))))
            if z + 1 >= Z or G[x, y, z + 1] == 0 or x + 1 >= N or G[x + 1, y, z] == 0 or y + 1 >= N or G[x, y + 1, z] == 0]
    for _ in range(n):
        x, y, z = surf[int(rng.integers(len(surf)))]
        dx, dy, dz = rng.choice([-1, 0, 1]), rng.choice([-1, 0, 1]), rng.choice([-1, 0, 1])
        for k in range(int(rng.integers(3, 7))):
            if 0 <= x < N and 0 <= y < N and 0 <= z < Z and G[x, y, z] in (E.ROCK, E.ROCKDK):
                G[x, y, z] = ORELT if k % 3 == 1 else ORE
            x, y, z = x + dx, y + dy, z + dz
            if rng.random() < 0.4:
                dx, dy = rng.choice([-1, 0, 1]), rng.choice([-1, 0, 1])


def build(shape, mined):
    G = np.zeros((N, N, Z), np.int16); A = np.ones((N, N, Z), np.float32)
    rng = np.random.default_rng(100 + shape * 7 + (50 if mined else 0))
    if not mined:
        main = [(C, C, 8, 6.5, 11), (C - 1, C + 1, 7, 7.5, 9), (C + 1, C, 7.5, 6, 12)][shape]
        blob(G, rng, *main)
        for (ox, oy, r, h) in [((4, -4, 3.2, 5), (-5, 3, 2.6, 4)), ((-5, -3, 3.4, 6), (5, 4, 2.4, 3)), ((5, 2, 3, 5), (-3, -5, 2.8, 4))][shape]:
            blob(G, rng, C + ox, C + oy, r, r * 0.85, h)
        veins(G, rng, 16)
    else:
        # wykopane: niski gruz, kilka odłamków z resztką rudy, wgłębienie po głazie
        for _ in range(9):
            ox, oy = rng.uniform(-6, 6, 2)
            blob(G, rng, C + ox, C + oy, rng.uniform(1.2, 2.4), rng.uniform(1.2, 2.2), rng.uniform(1, 2.6))
        veins(G, rng, 3)
        xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
        G[:, :, 7][(np.hypot(xs - C, ys - C) < 6.5) & (G[:, :, 8] == 0)] = E.PEBBLE
    return G, A


def crop_all(frames):
    """wspólne przycięcie: kotwica = rzut środka podstawy (C, C, z=8) – tak samo w każdym widoku i wersji"""
    a = np.stack(frames)[..., 3].max(0) > 0
    ys, xs = np.nonzero(a)
    y0, y1, x0, x1 = ys.min() - 1, ys.max() + 2, xs.min() - 1, xs.max() + 2
    # rzut punktu (C, C, 8) w render(): sx = 2(a − b)… a = b = C → sx = 0 → px = 2N; sy = a + b − 2z → py = 2Z + 2C − 16
    ax, ay = 2 * N - x0, 2 * Z + 2 * C - 16 - y0
    return [f[y0:y1, x0:x1] for f in frames], (int(ax), int(ay))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {'anchors': {}, 'shapes': 3, 'views': 4}
    for shape in range(3):
        fr = []
        for mined in (False, True):
            G, A = build(shape, mined)
            for k in range(4):
                fr.append(E.render(*E.rotate(G, A, k)))
        fr, anc = crop_all(fr)
        meta['anchors'][str(shape)] = anc
        for i, f in enumerate(fr):
            kind = 'mined' if i >= 4 else 'full'
            Image.fromarray(f).save(OUT / f'ore_{shape}_{kind}_{i % 4 + 1}.png', optimize=True)
        print('ore', shape, fr[0].shape, anc, flush=True)
    (OUT / 'ore.json').write_text(json.dumps(meta, indent=1))


if __name__ == '__main__':
    main()
