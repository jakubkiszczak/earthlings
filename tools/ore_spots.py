"""Miejsca złóż rudy żelaza wokół Stilden (górnictwo): z siatek chodzenia komórek wokół miasta i górskich wybiera
płaskie, przechodnie pola lądu (nie woda), z dala od miasta, blisko gór (tarasy wzgórz, klif Meadows), poza drogami,
z dala od obiektów (drzewa, kamienie) i od siebie. Wynik:
src/data/orespots.ts (globalne u, v, kształt 0–2, strona 0–3). Uruchomić po zmianie terenu tych komórek:
.venv/bin/python tools/ore_spots.py"""
import json
from pathlib import Path

import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
from worldgen import BASE, G0, road_dist  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
W = ROOT / 'assets' / 'generated' / 'world'
C = 1280
TOWN = (C * 1.5, C * 1.5)
info = json.loads((W / 'world.json').read_text())
SEA, STREAM = info['seaH'] + 1, info['streamH'] + 1
rng = np.random.default_rng(7)
cands = []
CELLS = ((2, 1), (1, 0), (0, 1), (1, 2), (2, 2), (2, 0), (0, 0), (0, 2), (3, 1), (3, 0), (3, 2), (-1, 0), (1, -1))
for (cx, cy) in CELLS:
    cell = f'c{cx}{cy}'
    m = json.loads((W / cell / 'meta.json').read_text())
    walk = np.array(Image.open(W / cell / 'walk.png'))
    NC, CE, OFF = m['NC'], m['CELL'], m['OFF']
    ents = []
    for e in m['ents']:
        a = e['x'] - m['X0']
        ents.append(((e['z'] + a) / 2, (e['z'] - a) / 2))
    ents = np.array(ents) if ents else np.zeros((0, 2))
    # góry: tarasy wzgórz (1–2 poziomy nad ziemią) i klif na północy Meadows; odległość do nich w tekselach
    jj = (np.arange(walk.shape[0]) * CE + CE / 2 - OFF)[:, None]
    hills = ((walk > BASE + 1 + 12) & (walk < 254)) | ((walk == 0) & (cy * C + jj < G0 * C + 120))
    to_hill = ndi.distance_transform_edt(~hills) * CE
    for _ in range(3000):
        u, v = rng.uniform(60, C - 60, 2)
        gu, gv = cx * C + u, cy * C + v
        d = max(abs(gu - TOWN[0]), abs(gv - TOWN[1]))
        if d < C / 2 + 300:                                           # daleko od muru
            continue
        if float(road_dist(np.array([gu]), np.array([gv]))[0]) < 45:   # nie na drodze
            continue
        i, j = int((u + OFF) // CE), int((v + OFF) // CE)
        if to_hill[j, i] > 220:                                       # blisko gór
            continue
        blk = walk[j - 4:j + 5, i - 4:i + 5]
        if blk.size < 81 or blk.min() == 0 or blk.max() != blk.min() or blk[0, 0] in (SEA, STREAM):
            continue
        if len(ents) and np.min(np.hypot(ents[:, 0] - u, ents[:, 1] - v)) < 40:
            continue
        cands.append((gu, gv))
picked = []
cands = [cands[k] for k in rng.permutation(len(cands))]           # wymieszane – nie tylko z pierwszej komórki
for (gu, gv) in cands:
    if all(np.hypot(gu - a, gv - b) > 110 for a, b, *_ in picked):
        picked.append((round(gu), round(gv), int(rng.integers(3)), int(rng.integers(4))))
    if len(picked) >= 64:                                             # 5 na komórkę (dawniej 34 na 4 komórki)
        break
out = ROOT / 'src' / 'data' / 'orespots.ts'
out.write_text('// Miejsca złóż rudy żelaza wokół Stilden – z tools/ore_spots.py (nie edytować ręcznie): [u, v, kształt, strona]\n'
               'export const ORE_SPOTS: [number, number, number, number][] = [\n'
               + ''.join(f'  [{a}, {b}, {c}, {d}],\n' for a, b, c, d in picked) + '];\n')
print(len(cands), len(picked))
