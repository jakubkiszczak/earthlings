"""NPC w skali 1,2 (o 20% więksi niż postacie paczek) – render silnikiem postaci z paczek (mino / undead / hero_human):
geometria postaci (elipsoidy, kapsuły, pociągnięcia) mnożona przez K przed rysowaniem, piksele natywne (bez skalowania
obrazu), komórka i kotwica stóp powiększone:
- Golin (paczka npc_golin, golin_anim.py): idle 0–7, gesty broda 8–17, drapanie 18–27, chód 28–31 (krótki krok krasnoluda,
  fartuch i broda się kołyszą) – przechadza się między kowadłem a piecem;
- Captain Borro (paczka npc_kapitan_wedkarz, npc_harbor.py): idle 0–7 + chód 8–11 (stopy na przemian, płaszcz i tułów
  kołyszą się) – przechadza się po molo;
- Stephen (npc_wedkarz): łowienie – fish_wait 0–5 (pętla), fish_catch 6–15, fish_cast 16–19.
Wynik: assets/art/npc/npc_<golin|kapitan|wedkarz>_<DIR>.png + json.
Uruchomienie: .venv/bin/python tools/npc_harbor_pack.py"""
import json
import math
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'art_source'
GEN = ART / 'npc_kapitan_wedkarz' / 'npc_kapitan_out'
GOL = ART / 'npc_golin' / 'npc_golin_out'
sys.path[:0] = [str(GEN), str(GOL), str(ART / 'mob_nieumarly_pirat' / 'mob_pirat_out' / 'generator'),
                str(ART / 'npc_tropiciel' / 'npc_tropiciel_out' / 'generator')]
os.chdir(GEN)
import npc_harbor as NH          # noqa: E402
import dwarf_golin as DG         # noqa: E402
import golin_anim as GA          # noqa: E402
from mino import Ell, Cap        # noqa: E402

M, H, CM = NH.M, NH.H, NH.CM
OUT = ROOT / 'assets' / 'art' / 'npc'
DIRS = M.DIRS
K = 1.2


def big(pr, st, k=K):
    """postać K razy większa: geometria wokół stóp (początek układu) przed rzutem"""
    pr = [Ell(p.c * k, p.r * k, p.mat, p.grp, p.R) if isinstance(p, Ell) else Cap(p.a * k, p.b * k, p.r * k, p.mat, p.grp) for p in pr]
    st = [(kd, p * k, n, s) for kd, p, n, s in st]
    return pr, st


def cell_of(w, h, ax, ay, k=K):
    """komórka powiększona ×k, kotwica stóp przesunięta proporcjonalnie"""
    cw = int(math.ceil(w * k / 2)) * 2
    return cw, int(math.ceil(h * k)), cw // 2, int(round(ay * k))


def render(name, build, draw, poses, cell):
    cw, ch, ax, ay = cell
    CM.set_cell(cw, ch, ax, ay)
    try:
        for i, d in enumerate(DIRS):
            fr = []
            for nm, _, P in poses:
                pr, st = big(*build(P))
                img = draw(pr, st, math.radians(45 * i))
                ys, xs = np.where(img[..., 3] > 0)
                if ys.min() < 1 or xs.min() < 1 or xs.max() > cw - 2 or ys.max() > ch - 2:
                    print('krawędź', name, d, nm)
                fr.append(img)
            Image.fromarray(np.concatenate(fr, 1)).save(OUT / f'npc_{name}_{d}.png', optimize=True)
    finally:
        CM.set_cell(82, 93, 41, 82)


def walk_poses():
    """4 klatki chodu (spokojny krok starego kapitana)"""
    F = []
    for k in range(4):
        ph = k / 4 * 2 * math.pi
        a, c = math.sin(ph), math.cos(ph)
        F.append(('walk', 0.2, dict(Lf=(4.0, 3.4 * a, 3.0 + 1.4 * max(0.0, c)), Rf=(-4.0, -3.4 * a, 3.0 + 1.4 * max(0.0, -c)),
                                    pel=(0, 0, 14.0 - 0.35 * abs(a)), twist=4 * a, lean=2, sail=k * 1.6 + 0.8,
                                    head_yaw=0, head_pitch=-7, breath=0.3 * c)))
    return F


def golin_walk():
    """4 klatki chodu Golina (krótkie nogi – mniejszy krok, kołysanie brody)"""
    F = []
    for k in range(4):
        ph = k / 4 * 2 * math.pi
        a, c = math.sin(ph), math.cos(ph)
        F.append(('walk', 0.18, dict(Lf=(4.2, 3.6 * a, 3.0 + 2.0 * max(0.0, c)), Rf=(-4.2, -3.6 * a, 3.0 + 2.0 * max(0.0, -c)),
                                     pel=(0, 0, 11.0 - 0.3 * abs(a)), twist=5 * a, lean=5, beard=0.7 * a, flame=k * 1.9,
                                     head_pitch=4, breath=0.3 * c)))
    return F


def meta(name, cell, poses, animations, note, **extra):
    m = dict(npc=name, cell=[cell[0], cell[1]], feet_anchor=[cell[2], cell[3]], frames=len(poses), directions=DIRS,
             frame_names=[n for n, _, _ in poses], frame_ms=[int(t * 1000) for _, t, _ in poses], animations=animations,
             scale=K, note=note, **extra)
    (OUT / f'npc_{name}.json').write_text(json.dumps(m, indent=1, ensure_ascii=False))


def golin():
    poses = GA.poses() + golin_walk()
    cell = cell_of(82, 93, 41, 82)
    render('golin', DG.build, DG.draw, poses, cell)
    meta('golin', cell, poses, dict(idle=list(range(8)), walk=[28, 29, 30, 31], death=[0]), 'Golin (paczka npc_golin) w skali 1,2 – tools/npc_harbor_pack.py',
         fidgets=dict(beard=list(range(8, 18)), scratch=list(range(18, 28))))


def captain():
    poses = NH.captain_frames() + walk_poses()
    cell = cell_of(82, 93, 41, 82)
    render('kapitan', NH.captain, H.draw, poses, cell)
    meta('kapitan', cell, poses, dict(idle=list(range(8)), walk=[8, 9, 10, 11], death=[0]),
         'Captain Borro (paczka npc_kapitan_wedkarz) w skali 1,2: idle 0–7, walk 8–11 – tools/npc_harbor_pack.py')


def fisher():
    poses = NH.fishing_frames()
    cell = cell_of(136, 128, 68, 82)
    render('wedkarz', NH.fisherman, H.draw, poses, cell)
    meta('wedkarz', cell, poses, dict(idle=list(range(6)), death=[0]),
         'Stephen (paczka npc_kapitan_wedkarz) w skali 1,2: idle = fish_wait (pętla), gest catch = fish_catch + fish_cast',
         fidgets=dict(catch=list(range(6, 20))))


if __name__ == '__main__':
    which = sys.argv[1:] or ['golin', 'captain', 'fisher']
    for w in which:
        globals()[w]()
    print('ok')
