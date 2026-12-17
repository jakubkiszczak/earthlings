"""Podgląd całego świata z góry (bez renderowania komórek) i test dojść: build_tmp/world_map.png + lista miejsc, do których
nie da się dojść pieszo z rynku. Szybki test po zmianie terenu: .venv/bin/python tools/world_map.py"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mountains as MT   # noqa: E402
import north as NO       # noqa: E402
import worldgen as WG    # noqa: E402
import terrain as TR     # noqa: E402

C, S = WG.C, 8
u0, u1, v0, v1 = WG.G0 * C, WG.G1 * C, (WG.G0 - 2) * C, (WG.G1 + 1) * C
gu, gv = np.meshgrid(np.arange(u0 + S / 2, u1, S, dtype=np.float32), np.arange(v0 + S / 2, v1, S, dtype=np.float32))
bo = {}
H, MAT, _ = WG.layout(gu, gv, base_out=bo)
walk = np.isin(MAT, TR.WALKABLE) & (H < WG.BASE + 60)
walk |= bo['mwalk'] & np.isin(MAT, TR.WALKABLE + [TR.STONE])
walk &= (gv > WG.north_cliff_v(gu) + 4) | NO.walk_ok(gu, gv)
walk |= (MAT == TR.WATER)
walk &= WG.in_world(gu, gv)
hh = np.where(walk, H, -999)
# zalewanie z rynku: krok ≤ 8 (woda ≤ 16)
swim = MAT == TR.WATER
from collections import deque  # noqa: E402
seen = np.zeros(walk.shape, bool)
s = (int((1.5 * C + 150 - v0) // S), int((1.5 * C - u0) // S))
q = deque([s]); seen[s] = True
while q:
    j, i = q.popleft()
    for dj, di in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        a, b = j + dj, i + di
        if 0 <= a < walk.shape[0] and 0 <= b < walk.shape[1] and walk[a, b] and not seen[a, b]:
            if abs(int(hh[a, b]) - int(hh[j, i])) <= (16 if swim[a, b] or swim[j, i] else 8):
                seen[a, b] = True; q.append((a, b))
col = {TR.GRASS: (96, 140, 70), TR.DIRT: (150, 120, 80), TR.PATH: (190, 180, 160), TR.PAVE: (170, 165, 160), TR.WATER: (50, 90, 150),
       TR.WALL: (90, 85, 90), TR.STONE: (135, 130, 135)}
img = np.zeros(H.shape + (3,), np.float32) + 70
for k, c in col.items():
    img[MAT == k] = c
img *= np.clip(0.62 + (H - 48)[..., None] / 330, 0.4, 1.6)
img[ndi.morphological_gradient(H, size=3) > 8] *= 0.6
img[walk & ~seen] = img[walk & ~seen] * 0.5 + np.array([200, 30, 30]) * 0.5
for a in range(WG.G0, WG.G1 + 1):
    img[:, min(img.shape[1] - 1, (a * C - u0) // S)] = 255
for b in range(WG.G0 - 2, WG.G1 + 2):
    img[min(img.shape[0] - 1, (b * C - v0) // S)] = 255
Path('build_tmp').mkdir(exist_ok=True)
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save('build_tmp/world_map.png')
for (u, v, h) in MT.summits():
    j, i = int((v - v0) // S), int((u - u0) // S)
    print('szczyt', WG.CELLS[(int(u // C), int(v // C))][0], (u, v), 'H', int(H[j, i]), 'oczekiwane', h, 'dojście:', bool(seen[j, i]))
for (i, j), (name, _) in sorted(WG.CELLS.items()):
    m = (gu // C == i) & (gv // C == j) & walk
    print(f'{name:16s} {i},{j} przechodnie {m.sum() / (C / S) ** 2:.2f} osiągalne {(m & seen).sum() / max(1, m.sum()):.2f}')
