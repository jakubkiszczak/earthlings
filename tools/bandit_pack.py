"""Bandyci (assets/art/mobs/bandit): render z brył generatora paczki art_source/mob_bandyci (pozy i stroje bez zmian)
w skali dobranej do bohatera – SCALE razy większe bryły śledzone w tej samej siatce pikseli (nie powiększanie PNG),
więc sylwetka ma wzrost bohatera (ok. 60 px), a piksel grafiki = piksel gry.
Opis animacji w formacie paczek pasków (src/chars/strippack.ts). Dopisuje pliki bandytów i obozu (tools/camp.py)
do assets/art/manifest.json. Uruchomienie: .venv/bin/python tools/bandit_pack.py [manifest]   (manifest – bez renderu)"""
import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art_source' / 'mob_bandyci' / 'mob_bandyci_out'
OUT = ROOT / 'assets' / 'art' / 'mobs' / 'bandit'
SCALE = {'archer': 1.2, 'brute': 1.27}
CELL, FEET = (124, 132), (62, 112)


def render_all():
    sys.path.insert(0, str(SRC / 'generator'))
    import bandit as B
    import bandit_anim as BA
    import chop_mino as CM
    import mino as M
    CM.set_cell(*CELL, *FEET)
    OUT.mkdir(parents=True, exist_ok=True)
    meta = json.loads((SRC / 'mob_bandyci_anim.json').read_text())
    for kind, pl, en, ev, poses in (('brute', 'maczuga', 'club', {'hit': 10}, BA.brute_poses), ('archer', 'lucznik', 'archer', {'release': 11}, BA.archer_poses)):
        k = SCALE[kind]
        q = meta['mobs'][pl]
        F = [BA.build(kind, P) for _, _, P in poses()]
        F = [([M.Ell(p.c * k, p.r * k, p.mat, p.grp, p.R) if isinstance(p, M.Ell) else M.Cap(p.a * k, p.b * k, p.r * k, p.mat, p.grp) for p in pr],
              [(s[0], np.asarray(s[1]) * k, *s[2:]) for s in st]) for pr, st in F]
        for i, d in enumerate(M.DIRS):
            fr = [B.draw(pr, st, math.radians(45 * i)) for pr, st in F]
            for j, f in enumerate(fr):
                ys, xs = np.nonzero(f[..., 3])
                if ys.min() < 1 or xs.min() < 1 or ys.max() > CELL[1] - 2 or xs.max() > CELL[0] - 2:
                    print('ucięta klatka', en, d, j, xs.min(), xs.max(), ys.min(), ys.max())
            Image.fromarray(np.concatenate(fr, 1)).save(OUT / f'bandit_{en}_{d}.png', optimize=True)
        (OUT / f'bandit_{en}.json').write_text(json.dumps(dict(
            cell=list(CELL), feet_anchor=list(FEET), frames=q['frames'], directions=meta['directions'],
            animations=q['animations'], frame_times=q['frame_times'], events=ev), indent=1))


if 'manifest' not in sys.argv:
    render_all()

mp = ROOT / 'assets' / 'art' / 'manifest.json'
man = json.loads(mp.read_text())
camp = ROOT / 'assets' / 'art' / 'props' / 'camp'
own = {str(p.relative_to(ROOT)) for d in (OUT, camp) for p in d.iterdir()}
man['assets'] = [a for a in man['assets'] if a['path'] not in own]
for d, role, kind, tool in ((OUT, 'mob', 'generated', 'tools/bandit_pack.py (bryły generatora paczki mob_bandyci)'),
                            (camp, 'prop', 'generated', 'tools/camp.py')):
    for p in sorted(d.iterdir()):
        e = dict(path=str(p.relative_to(ROOT)), role=role)
        if p.suffix == '.png':
            e['size'] = list(Image.open(p).size)
            e['filter'] = 'nearest'
        e['source'] = dict(kind=kind, tool=tool, post='rendered')
        e['status'] = 'approved'
        e['sha256'] = hashlib.sha256(p.read_bytes()).hexdigest()[:16]
        man['assets'].append(e)
mp.write_text(json.dumps(man, indent=1, ensure_ascii=False) + ('\n' if mp.read_text().endswith('\n') else ''))
print(len(own), 'plików w manifeście')
