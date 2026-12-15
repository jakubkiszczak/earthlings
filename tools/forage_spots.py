"""Miejsca zbieractwa do questu „Kamienna twarz”: fioletowe muchomory na cmentarzysku i wokół niego (komórka 0,2)
oraz krzaki z czerwonymi jagodami w lesie na zachód od Stilden (komórka 0,1). Z siatek chodzenia: płaskie, przechodnie
pola lądu poza drogami, z dala od obiektów i od siebie. Wynik: src/data/foragespots.ts (globalne u, v, wariant grafiki).
Uruchomić po zmianie terenu tych komórek: .venv/bin/python tools/forage_spots.py"""
import json
from pathlib import Path

import sys

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from worldgen import road_dist  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
W = ROOT / 'assets' / 'generated' / 'world'
C = 1280
info = json.loads((W / 'world.json').read_text())
SEA, STREAM = info['seaH'] + 1, info['streamH'] + 1
CEM = info['cemetery']
rng = np.random.default_rng(11)


def spots(cell, want, gap, inside, variants, clear=34):
    cx, cy = int(cell[1]), int(cell[2])
    m = json.loads((W / cell / 'meta.json').read_text())
    walk = np.array(Image.open(W / cell / 'walk.png'))
    CE, OFF = m['CELL'], m['OFF']
    ents = []
    for e in m['ents']:
        a = e['x'] - m['X0']
        ents.append(((e['z'] + a) / 2, (e['z'] - a) / 2))
    ents = np.array(ents) if ents else np.zeros((0, 2))
    picked = []
    for _ in range(20000):
        u, v = rng.uniform(70, C - 70, 2)
        gu, gv = cx * C + u, cy * C + v
        if not inside(gu, gv):
            continue
        if float(road_dist(np.array([gu]), np.array([gv]))[0]) < 40:   # nie na drodze
            continue
        i, j = int((u + OFF) // CE), int((v + OFF) // CE)
        blk = walk[j - 3:j + 4, i - 3:i + 4]
        if blk.size < 49 or blk.min() == 0 or blk.max() != blk.min() or blk[0, 0] in (SEA, STREAM):
            continue
        if len(ents) and np.min(np.hypot(ents[:, 0] - u, ents[:, 1] - v)) < clear:
            continue
        if all(np.hypot(gu - a, gv - b) > gap for a, b, _ in picked):
            picked.append((round(gu), round(gv), int(rng.integers(variants))))
        if len(picked) >= want:
            break
    return picked


# muchomory: na cmentarzysku i w pasie 250 tekseli wokół (ta sama komórka)
pad = 250
toad = spots('c02', 14, 90, lambda u, v: CEM['u0'] - pad < u < CEM['u1'] + pad and CEM['v0'] - pad < v < CEM['v1'] + pad, 3)
# jagody: las na zachód od Stilden, bliżej miasta (wschodnia połowa komórki 0,1)
berry = spots('c01', 10, 140, lambda u, v: u > 0.35 * C, 2, clear=50)   # dalej od drzew – F nie łapie ścinania
out = ROOT / 'src' / 'data' / 'foragespots.ts'
fmt = lambda xs: ''.join(f'  [{a}, {b}, {c}],\n' for a, b, c in xs)
out.write_text('// Miejsca zbieractwa (quest „Kamienna twarz”) – z tools/forage_spots.py (nie edytować ręcznie): [u, v, wariant]\n'
               '/** fioletowe muchomory: cmentarzysko i okolica (komórka 0,2) */\n'
               'export const TOAD_SPOTS: [number, number, number][] = [\n' + fmt(toad) + '];\n'
               '/** krzaki z czerwonymi jagodami: las na zachód od Stilden (komórka 0,1) */\n'
               'export const BERRY_SPOTS: [number, number, number][] = [\n' + fmt(berry) + '];\n')
print('muchomory', len(toad), 'jagody', len(berry))
