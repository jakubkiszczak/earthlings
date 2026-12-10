"""Mailo (kupiec-minotaur z paczki npc_kupiec_minotaur): arkusze do gry → assets/art/npc/npc_mailo_<DIR>.png.
Generator paczki (kopie w tools/mailo_pack/) + 4 klatki chodu (pozy nóg z mino.poses() 2–5, ręce dalej założone).
Klatki w rzędzie: idle0, idle1 (z paczki), walk0–3; komórka 82×93, stopy (41, 82).
Uruchom: .venv/bin/python tools/mailo_walk.py"""
import math, os, sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools' / 'mailo_pack'))
import mino as M                     # noqa: E402
import merchant_minotaur as MM       # noqa: E402

OUT = ROOT / 'assets' / 'art' / 'npc'
WALK_KEYS = ('pel', 'Lf', 'Rf')


def frame(P, yaw):
    pr, dc, st = MM.build(P)
    old = M.STAMPC['I']; M.STAMPC['I'] = (236, 186, 60)
    f = M.render(pr, dc, yaw, (0, 0, 0), st)
    M.STAMPC['I'] = old
    return f


def main():
    # drobny krok pod długą szatą: stopy i biodra 40% drogi od pozy stania (pełny krok wysuwa nogę spod szaty)
    def mix(a, b, t=0.4):
        return tuple(x + (y - x) * t for x, y in zip(a, b))
    base = dict(MM.BASE, pel=M.DEFAULT['pel'])
    walk = [{k: mix(base[k], p[k]) for k in WALK_KEYS} for p in M.poses()[2:6]]
    for i, dn in enumerate(M.DIRS):
        yaw = math.radians(45 * i)
        fr = [frame(P, yaw) for P in MM.POSES] + [frame(P, yaw) for P in walk]
        Image.fromarray(np.concatenate(fr, 1)).save(OUT / f'npc_mailo_{dn}.png')
        print(dn, end=' ', flush=True)
    print('→', OUT)


if __name__ == '__main__':
    main()
