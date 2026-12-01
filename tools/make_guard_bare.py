"""Strażnik bez hełmu (na murze): arkusze npc_straznik_{kier}.png z paczki NPC → npc_straznik_bez_helmu_{kier}.png.
Hełm zastąpiony głową z krótkimi włosami i twarzą – funkcje paczki glastemia_lowienie_ryb (tools/fishing_pack/make_drinker.py:
ellipse_head, face), skóra w jasnych tonach; włócznia, tarcza i niebieski płaszcz zostają. Pliki paczki bez zmian.
Użycie: .venv/bin/python tools/make_guard_bare.py"""
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NPC = os.path.join(ROOT, 'assets', 'art', 'npc')
sys.argv = [sys.argv[0], NPC, os.path.join(ROOT, 'build_tmp', 'drinker_unused')]
sys.path.insert(0, os.path.join(ROOT, 'tools', 'fishing_pack'))
import make_drinker as M                                       # noqa: E402

# jasna skóra (tony skóry postaci z paczki: 238,183,121 / 218,148,92) zamiast ciemnej
M.SKIN = [(92, 52, 34), (130, 78, 48), (172, 112, 70), (204, 140, 88), (222, 160, 104), (238, 183, 121), (250, 214, 168)]
M.BEARD = (70, 44, 28)
HAIR = [(46, 30, 22), (70, 46, 30), (98, 66, 42)]


def short_hair(fr, L, back=False):
    """krótkie ciemne włosy na górze głowy (elipsa z ellipse_head: L['head'])"""
    x0, y0, x1, y1 = L['head']
    cx, rx = (x0 + x1) / 2, (x1 - x0) / 2 + 0.6
    cy, ry = (y0 + y1) / 2, (y1 - y0) / 2 + 0.6
    for y in range(y0 - 1, y1 + 1):
        for x in range(x0 - 1, x1 + 2):
            nx, ny = (x - cx) / rx, (y - cy) / ry
            lim = 0.55 if back else -0.25 + 0.15 * abs(nx)          # od tyłu włosy prawie do karku
            if nx * nx + ny * ny > 1.0 or ny > lim:
                continue
            if fr[y, x, 3] == 0:
                continue
            M.put(fr, x, y, HAIR[0] if ny < -0.85 or nx * nx + ny * ny > 0.8 else HAIR[1 if nx > -0.2 else 2])


def convert(fr, d, L):
    spear = M.mask_of(fr, M.SPEAR)
    keep = fr.copy()
    M.ellipse_head(fr, d, L)                                   # łysa głowa w miejscu hełmu (czyści nad szyją)
    short_hair(fr, L, d.startswith('N'))
    # włócznia nad szyją wraca tam, gdzie nie zasłania jej głowa
    back = spear & (fr[..., 3] == 0)
    fr[back] = keep[back]
    fr = M.clean_and_outline(fr)
    M.face(fr, d, L)
    # bez bródki z paczki: piksele brody → skóra
    fr[M.is_col(fr, M.BEARD)] = (*M.SKIN[3], 255)
    return fr


def main():
    LM = M.all_landmarks()
    for d in M.DIRS:
        sh = np.array(Image.open(os.path.join(NPC, f'npc_straznik_{d}.png')).convert('RGBA'))
        frs = [sh[:, i * M.W:(i + 1) * M.W].copy() for i in range(sh.shape[1] // M.W)]
        out = [convert(f, d, dict(LM[d][i])) if LM[d][i]['head'] else f for i, f in enumerate(frs)]
        Image.fromarray(np.concatenate(out, 1)).save(os.path.join(NPC, f'npc_straznik_bez_helmu_{d}.png'))
    print('ok')


if __name__ == '__main__':
    main()
