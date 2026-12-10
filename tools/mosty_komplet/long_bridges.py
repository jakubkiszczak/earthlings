"""Mosty z paczki mosty_komplet w długości pod strumień Glastemii (koryto 112 tekseli = 56 wokseli).
Kładka (A), drewniany zdobiony (B) i kamienny łukowy (C) renderowane z dłuższą rozpiętością (pomost ~88 wokseli = 176 tekseli,
więcej pali / łuków), kamienny zdobiony (D) – jak w paczce. Zapis: assets/art/props/bridges/<nazwa>_most_1..4.png + mosty.json
(kotwica = rzut środka pomostu na poziomie wody; 1 woksel = 2 teksele). Wszystkie 4 mosty 3× szersze (`BR.WIDE`). Uruchom: .venv/bin/python tools/mosty_komplet/long_bridges.py"""
import json, sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import bridges as BR   # noqa: E402
import engine as E     # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'art' / 'props' / 'bridges'
LONG = {'A': ((16, 89), 104), 'B': ((17, 88), 104), 'C': ((18, 89), 104)}    # (xa, xb), N


BR.WIDE = 3                                                                   # mosty w grze 3× szersze niż w paczce (2× i jeszcze +50%)


def setup(kind):
    if kind in LONG:
        BR.SPAN[kind], BR.SIZES[kind] = LONG[kind]


def view(args):
    kind, k = args
    setup(kind)
    G, A = BR.build(kind, False)
    return E.render(*E.rotate(G, A, k))


def main():
    meta = {}
    with Pool(4) as pool:
        for kind in 'ABCD':
            frames = pool.map(view, [(kind, k) for k in range(4)])
            setup(kind)
            G, _ = BR.build(kind, False)
            N, Z = BR.SIZES[kind], E.Z
            F = np.stack(frames); a = F[..., 3].max(0) > 0
            ys, xs = np.where(a); oy, ox = ys.min() - 2, xs.min() - 2
            F = F[:, oy:ys.max() + 3, ox:xs.max() + 3]
            sol = np.argwhere(G[:, :, BR.WL + 1:] > 0)
            x0, x1 = sol[:, 0].min(), sol[:, 0].max() + 1
            y0, y1 = sol[:, 1].min(), sol[:, 1].max() + 1
            name = BR.NAMES[kind]
            views = {}
            for k in range(4):
                x, y = (x0 + x1) / 2, (y0 + y1) / 2
                for _ in range(k):
                    x, y = N - y, x                              # np.rot90(k=1): (x, y) → (N − y, x)
                sx, sy = 2 * (x - y), x + y - 2 * (BR.WL + 1)
                anc = [int(round(sx + 2 * N - 0.5 - ox)), int(round(sy + 2 * Z - 0.5 - oy))]
                fn = f'{name}_most_{k + 1}.png'
                Image.fromarray(F[k]).save(OUT / fn)
                views[str(k + 1)] = dict(file=fn, size=[int(F.shape[2]), int(F.shape[1])], anchor=anc)
            meta[name] = dict(len_texels=int(x1 - x0) * 2, width_texels=int(y1 - y0) * 2, views=views)
            print(name, meta[name]['len_texels'], F.shape, flush=True)
    json.dump(meta, open(OUT / 'mosty.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
