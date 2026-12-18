"""Wylot jaskini Ironroot u stóp Stormhornu – skała z tunelem obudowanym belkami i latarnią. Renderer brył: tools/camp.py.
Układ modelu jak w obozie (teksele względem środka, z w pikselach); otwór w stronę +v (w widoku startowym – lewy dół ekranu).
Skała pocięta na plastry wzdłuż u, każdy z własną głębią. Wynik: assets/art/props/cavemouth/cavemouth_<1..4>.png + cavemouth.json
(format src/game/structures.ts). Uruchomienie: .venv/bin/python tools/cavemouth.py [--podglad plik.png]"""
import sys

import numpy as np

import camp as C
import pixelkit as K
from camp import Obj, Q, V, ball, box, cone, minus, smin

C.PAL['stone'] = K.hexs(['#1d1b24', '#2c2a35', '#403d49', '#57535e', '#716c74', '#8d878b', '#aba49f'])
C.FIRE = (30, 34)                                                           # ciepły blask latarni i wydeptane wejście


def rock():
    """kilka głazów zlanych w jedną bryłę, z poszarpaną powierzchnią; dodatnia wartość – na zewnątrz"""
    bs = [ball(V(0, -8, 8), [62, 40, 78]), ball(V(-36, -4, 4), [38, 40, 52]), ball(V(38, -6, 4), [36, 38, 58]), ball(V(-14, -22, 30), [40, 32, 62]),
          ball(V(20, -20, 24), [36, 30, 64]), ball(V(-54, 6, 0), [22, 22, 26]), ball(V(55, 4, 0), [20, 22, 24])]
    def f(p):
        d = bs[0](p)
        for b in bs[1:]:
            d = smin(d, b(p), 9)
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        n = K.vnoise(x + y * .6 + 300, z + y * .5 + 300, 17, 5) + .5 * K.vnoise(x - y * .7 + 300, z * 1.2 + 300, 8, 9)
        return (d + 7 * (n - .75)) * .8
    return f


def tex_rock(p, n):
    a = K.vnoise(p[:, 0] * .8 + p[:, 1] * .8 + 200, p[:, 2] + 200, 9, 21)
    crack = np.abs(K.vnoise(p[:, 0] + p[:, 1] * .7 + 150, p[:, 2] * 1.3 + 150, 13, 33) - .5) < .025
    return 2.2 * (a - .5) - 1.8 * crack


def scene():
    objs = []
    tunnel = cone(V(0, -2, 20), V(0, 60, 20), 25, 25)
    hole = lambda p: np.maximum(tunnel(p), -p[:, 2] - 1)
    body = minus(rock(), hole)
    w = 20
    for i, u in enumerate(range(-80, 81, w)):
        s = lambda p, u=u: np.maximum(body(p), np.abs(p[:, 0] / Q - u) - w / 2)
        objs.append(Obj(s, 'stone', f'rock_{"ab"[i % 2]}{"01234"[i // 2]}', V(u, -6, 34), 74, tex=tex_rock))
    objs.append(Obj(box(V(0, 15, 22), [25, 2, 26]), 'dark', 'frameD', V(0, 15, 22), 40, solid=False))
    wood = C.tex_wood(2)
    for x in (-18, 18):                                                     # obudowa: dwa słupy, belka, zastrzały
        objs.append(Obj(box(V(x, 27, 24), [3.6, 3.6, 25], 1), 'wood', 'frameL' if x < 0 else 'frameR', V(x, 27, 24), 28, tex=wood))
    objs.append(Obj(box(V(0, 27, 51), [33, 4, 4], 1), 'wood', 'frameT', V(0, 27, 51), 36, solid=False, tex=C.tex_wood(0)))
    for x in (-12, 12):
        objs.append(Obj(cone(V(x * 1.5, 27, 38), V(x * .75, 27, 49), 2, 2), 'wood', 'frameT', V(x, 27, 44), 14, solid=False))
    objs.append(Obj(cone(V(18, 30, 42), V(18, 34, 42), 1, 1), 'iron', 'frameR', V(18, 32, 42), 6, solid=False))
    objs.append(Obj(box(V(18, 34, 34), [3, 3, 4.5], 1), 'ember', 'frameR', V(18, 34, 34), 8, solid=False))
    objs.append(Obj(box(V(18, 34, 39.5), [3.8, 3.8, 1.2], .5), 'iron', 'frameR', V(18, 34, 39), 8, solid=False))
    for u, v, r in ((-40, 34, 8), (-52, 28, 6), (44, 33, 9), (-30, 40, 4), (36, 42, 4)):     # odłamki skał przy wejściu
        objs.append(Obj(ball(V(u, v, r * .4), [r * 1.2, r, r * .9]), 'stone', f'stone{"abcde"[(u + 60) % 5]}{u + 60}', V(u, v, r * .4), r * 1.6, tex=tex_rock))
    return objs


if __name__ == '__main__':
    C.scene = scene
    C.OUT = C.ROOT / 'assets' / 'art' / 'props' / 'cavemouth'
    C.NAME = 'cavemouth'
    prev = sys.argv[sys.argv.index('--podglad') + 1] if '--podglad' in sys.argv else None
    C.main(prev=prev, fire=False, note='własny model: tools/cavemouth.py (pola, części i punkty w jednostkach 4 teksele)')
