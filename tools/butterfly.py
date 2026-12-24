"""Motyle łąk pod Tornemią: paczka „pasek klatek na kierunek” (assets/art/mobs/butterfly) – trzy barwy, 8 kierunków, 11 klatek
(4 lotu w miejscu, 4 lotu, 3 śmierci). Skrzydła to płaskie kształty obracane w przestrzeni, więc każdy kierunek jest rysowany osobno (bez odbić)."""
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/art/mobs/butterfly'
CELL, FEET = (48, 64), (24, 56)
DIRS = {'S': (0, 1), 'SE': (1, 1), 'E': (1, 0), 'NE': (1, -1), 'N': (0, -1), 'NW': (-1, -1), 'W': (-1, 0), 'SW': (-1, 1)}
# obrys, brzeg skrzydła, ciemniejszy, główny, jasny, plamka
PALS = {'orange': ('#2a1410', '#4a2016', '#c4521c', '#f08a2c', '#ffc05a', '#fff2cc'), 'blue': ('#101a34', '#1c2c58', '#2a62b8', '#4a9ae8', '#9cdcf8', '#f0fcff'), 'pink': ('#2c1230', '#4e1e52', '#b04a9c', '#e884c4', '#ffc0e0', '#fff6d8')}
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


def wing(t, s):
    """kształt skrzydła: t – wzdłuż ciała (przód +), s – od ciała; None poza skrzydłem, inaczej numer barwy"""
    fore = ((t - 3.6 - s * 0.32) / 5.0) ** 2 + ((s - 6.4) / 6.8) ** 2
    hind = ((t + 4.0 + s * 0.12) / 4.6) ** 2 + ((s - 4.8) / 5.2) ** 2
    q = min(fore, hind)
    if s < 0 or q > 1:
        return None
    if q > 0.70:
        return 1
    if fore < hind and (t - 6.2) ** 2 + (s - 9) ** 2 < 2.4 or hind <= fore and (t + 4.6) ** 2 + (s - 6.4) ** 2 < 2.0:
        return 5
    return 4 if q < 0.16 else 3 if t > -1 else 2 if q > 0.42 else 3


def frame(pal, d, flap, up, lean=0.0, shadow=0.42):
    a = np.zeros((CELL[1], CELL[0], 4), np.uint8)
    col = [rgb(h) for h in PALS[pal]]
    dx, dy = d
    n = math.hypot(dx, dy)
    fx, fy = dx / n, dy / n                                   # przód na ekranie (grunt spłaszczony 2:1)
    sx, sy = -fy, fx                                          # w prawo od lotu
    if shadow:
        for y in range(-3, 4):
            for x in range(-8, 9):
                if (x / 7.5) ** 2 + (y / 2.8) ** 2 < 1:
                    a[FEET[1] + y, FEET[0] + x] = (18, 26, 20, int(255 * shadow))
    dep = np.full(a.shape[:2], -1e9)
    cx, cy = FEET[0], FEET[1] - up

    def put(x, y, z, c, k):
        """x, y – po gruncie, z – w górę; k – pierwszeństwo rysowania (bliżej widza)"""
        X, Y = int(round(cx + x)), int(round(cy + y * 0.55 - z))
        if 0 <= X < CELL[0] and 0 <= Y < CELL[1] and k >= dep[Y, X]:
            dep[Y, X] = k
            a[Y, X] = c
    for side in (-1, 1):
        ang = flap if side > 0 else flap + lean
        ca, sa = math.cos(ang), math.sin(ang)
        for t in np.arange(-9, 11, 0.3):
            for s in np.arange(0, 14, 0.3):
                c = wing(t, s)
                if c is None:
                    continue
                gx, gy = fx * t + sx * side * s * ca, fy * t + sy * side * s * ca
                lit = c + (1 if side * sx * ca < -0.3 and c in (2, 3) else 0) - (1 if sa < -0.2 and c in (3, 4) else 0)       # światło z lewej-góry
                put(gx, gy, s * sa + t * 0.12, col[lit], gy + s * sa * 0.1)
    for t in np.arange(-5, 6, 0.4):
        for q in (-0.5, 0.5):
            put(fx * t + sx * q, fy * t + sy * q, 0.6 + t * 0.12, col[0] if t < 4 else (70, 52, 44, 255), fy * t + 0.9)
    for side in (-1, 1):                                      # czułki
        for k in np.arange(0, 4.5, 0.6):
            put(fx * (6 + k) + sx * side * k * 0.5, fy * (6 + k) + sy * side * k * 0.5, 1 + k * 0.7, col[0], fy * 6 + 1)
    # obrys: przezroczyste piksele stykające się z motylem
    solid = dep > -1e8
    e = np.zeros_like(solid)
    e[1:] |= solid[:-1]; e[:-1] |= solid[1:]; e[:, 1:] |= solid[:, :-1]; e[:, :-1] |= solid[:, 1:]
    a[e & ~solid] = col[0]
    return a


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    fly = [(1.05, 27), (0.35, 28), (-0.35, 30), (0.35, 28)]
    files = []
    for pal in PALS:
        for name, d in DIRS.items():
            fr = [frame(pal, d, f, u) for f, u in fly] + [frame(pal, d, f * 1.1, u + 1) for f, u in fly]
            fr += [frame(pal, d, 0.9, 20, 0.4), frame(pal, d, 1.2, 10, -0.3), frame(pal, d, 0.12, 1, 0.2, 0)]
            f = OUT / f'butterfly_{pal}_{name}.png'
            Image.fromarray(np.concatenate(fr, 1)).save(f, optimize=True)
            files.append(f)
    meta = dict(cell=list(CELL), feet_anchor=list(FEET), frames=11, directions=list(DIRS), animations=dict(idle=[0, 1, 2, 3], walk=[4, 5, 6, 7], attack=[0, 1, 2, 3], death=[8, 9, 10]),
                frame_times={**{f'{a}_{i}': t for a, t in (('idle', 0.11), ('walk', 0.07), ('attack', 0.1)) for i in range(1, 5)}, **{f'death_{i}': 0.12 for i in range(1, 4)}})
    j = OUT / 'butterfly.json'
    j.write_text(json.dumps(meta, indent=1))
    # wpisy w spisie grafik (tylko własne – reszta bez zmian)
    mp = ROOT / 'assets/art/manifest.json'
    raw = mp.read_text()
    man = json.loads(raw)
    lst = man if isinstance(man, list) else next(v for v in man.values() if isinstance(v, list) and v and isinstance(v[0], dict) and 'path' in v[0])
    lst[:] = [e for e in lst if '/mobs/butterfly/' not in e['path']]
    for f in [j, *files]:
        e = dict(path=str(f.relative_to(ROOT)), role='mob')
        if f.suffix == '.png':
            e.update(size=[CELL[0] * 11, CELL[1]], filter='nearest')
        e.update(source=dict(kind='code', tool='tools/butterfly.py', post='none'), status='approved', sha256=hashlib.sha256(f.read_bytes()).hexdigest()[:16])
        lst.append(e)
    mp.write_text(json.dumps(man, indent=1, ensure_ascii=False) + ('\n' if raw.endswith('\n') else ''))


if __name__ == '__main__':
    main()
