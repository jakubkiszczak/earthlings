"""Miejsca złóż rudy żelaza wokół Stilden (górnictwo): z siatek chodzenia komórek sąsiadujących z miastem wybiera
płaskie, przechodnie pola lądu (nie woda), z dala od obiektów (drzewa, kamienie) i od siebie. Wynik:
src/data/orespots.ts (globalne u, v, kształt 0–2, strona 0–3). Uruchomić po zmianie terenu tych komórek:
.venv/bin/python tools/ore_spots.py"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
W = ROOT / 'assets' / 'generated' / 'world'
C = 1280
TOWN = (C * 1.5, C * 1.5)
info = json.loads((W / 'world.json').read_text())
SEA, STREAM = info['seaH'] + 1, info['streamH'] + 1
rng = np.random.default_rng(7)
cands = []
for cell in ('c21', 'c10', 'c01', 'c12'):
    cx, cy = int(cell[1]), int(cell[2])
    m = json.loads((W / cell / 'meta.json').read_text())
    walk = np.array(Image.open(W / cell / 'walk.png'))
    NC, CE, OFF = m['NC'], m['CELL'], m['OFF']
    ents = []
    for e in m['ents']:
        a = e['x'] - m['X0']
        ents.append(((e['z'] + a) / 2, (e['z'] - a) / 2))
    ents = np.array(ents) if ents else np.zeros((0, 2))
    for _ in range(4000):
        u, v = rng.uniform(60, C - 60, 2)
        gu, gv = cx * C + u, cy * C + v
        d = max(abs(gu - TOWN[0]), abs(gv - TOWN[1]))
        if not (C / 2 + 120 < d < C / 2 + 620):                       # pas wokół miasta, poza murem
            continue
        i, j = int((u + OFF) // CE), int((v + OFF) // CE)
        blk = walk[j - 4:j + 5, i - 4:i + 5]
        if blk.size < 81 or blk.min() == 0 or blk.max() != blk.min() or blk[0, 0] in (SEA, STREAM):
            continue
        if len(ents) and np.min(np.hypot(ents[:, 0] - u, ents[:, 1] - v)) < 40:
            continue
        cands.append((gu, gv))
picked = []
for (gu, gv) in cands:
    if all(np.hypot(gu - a, gv - b) > 110 for a, b, *_ in picked):
        picked.append((round(gu), round(gv), int(rng.integers(3)), int(rng.integers(4))))
    if len(picked) >= 48:
        break
out = ROOT / 'src' / 'data' / 'orespots.ts'
out.write_text('// Miejsca złóż rudy żelaza wokół Stilden – z tools/ore_spots.py (nie edytować ręcznie): [u, v, kształt, strona]\n'
               'export const ORE_SPOTS: [number, number, number, number][] = [\n'
               + ''.join(f'  [{a}, {b}, {c}, {d}],\n' for a, b, c, d in picked) + '];\n')
print(len(cands), len(picked))
