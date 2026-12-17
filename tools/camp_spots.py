"""Miejsca obozów bandytów: Dark Forest (3,-1), Hills (3,1), Gloomwood (2,-1), Oldwood (0,0), Mournwood (-1,2), Driftwood Coast (2,3). Z siatki chodzenia komórki wybiera płaski ląd na
poziomie gruntu (bez tarasów i wody) z dala od dróg, krawędzi komórki i innych obozów; w kole obozu jak najmniej pól
zajętych przez drzewa i kamienie (gra i tak je ukrywa – World.hideRects). Wypisuje kandydatów; wybrane miejsca wpisane są
ręcznie w src/data/structures.ts (CAMPS). Uruchomić po zmianie terenu tych komórek: .venv/bin/python tools/camp_spots.py"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from worldgen import BASE, road_dist  # noqa: E402

W = Path(__file__).resolve().parent.parent / 'assets' / 'generated' / 'world'
C, R = 1280, 112                          # komórka; promień placu obozu (teksele)
for (cx, cy) in ((3, -1), (3, 1), (2, -1), (0, 0), (-1, 2), (2, 3)):
    cell = f'c{cx}{cy}'
    m = json.loads((W / cell / 'meta.json').read_text())
    walk = np.array(Image.open(W / cell / 'walk.png')).astype(int)
    CE, OFF = m['CELL'], m['OFF']
    out = []
    for u in range(240, C - 239, 16):
        for v in range(240, C - 239, 16):
            gu, gv = cx * C + u, cy * C + v
            rd = float(road_dist(np.array([gu]), np.array([gv]))[0])
            if rd < 230:                  # ponad 7 kafli od drogi: bandyci (zasięg wzroku 8 kafli) nie napadają na trakcie
                continue
            i, j, r = (u + OFF) // CE, (v + OFF) // CE, R // CE
            b = walk[j - r:j + r + 1, i - r:i + r + 1]
            yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
            b = b[xx * xx + yy * yy <= r * r]
            if ((b != 0) & (b != BASE + 1)).any():
                continue
            out.append((float((b == 0).mean()), -rd, gu, gv))
    out.sort()
    print(cell, len(out))
    for q in out[:12]:
        print('  zajęte %.2f  droga %d  (%d, %d)' % (q[0], -q[1], q[2], q[3]))
