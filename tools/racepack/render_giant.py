"""Półolbrzym: poprawiony chwyt broni i klatki wyrywania drzewa (generator autora: art_source/rasy_klasy/generators/split/giant).
  1. Barbarzyńca i wódz – stanie i chód (klatki 0–5): broń przed sobą i na zewnątrz, nie przechodzi przez ramię ani klatkę
     piersiową. Podmienia te kolumny w halfgiant_<wersja>.png i halfgiant_w_<wersja>.png, reszta klatek bez zmian.
  2. halfgiant_<wersja>_tree.png i halfgiant_w_<wersja>_tree.png – 13 klatek, broń na plecach, ręce puste (drzewo rysuje gra):
     0 chwyt, 1–2 szarpanie, 3 dźwignięcie, 4–5 stanie z drzewem nad głową, 6–9 chód, 10 zamach, 11 rzut, 12 wykończenie.
użycie: .venv/bin/python tools/racepack/render_giant.py [podgląd]   (podgląd – tylko build_tmp/racepack/, bez zmian w assets)"""
import math, multiprocessing as mp, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art_source/rasy_klasy/rasa_klasa'
OUT = ROOT / 'assets/art/hero_races'
TMP = ROOT / 'build_tmp/racepack'
sys.path[:0] = [str(ROOT / 'art_source/rasy_klasy/generators/split/giant'), str(SRC / 'src/tools'), str(Path(__file__).parent)]
import numpy as np
from PIL import Image
import mino as M
import chop_mino as CM
import giant as G
import giant_anim as A
import giant_signs as GS
from layers import fill_holes

DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW']
CW, CH = A.CW, A.CH
GRIP = {'A': ((-20.5, 8.5, 17.0), (-0.34, 0.66, 0.67)), 'C': ((-20.5, 7.0, 17.5), (-0.36, 0.62, 0.70))}


def grips(var):
    """klatki 0–5 z nowym chwytem"""
    g, d = GRIP[var]; out = []
    for k, (_, _, P) in enumerate(A.poses(var)[:6]):
        y = 0 if k < 2 else 2.4 * math.sin((k - 2) * math.pi / 2)
        out.append({**P, 'Rh': (g[0], g[1] + y, g[2] - (0.4 if k == 1 else 0)), 'wd': d})
    return out


def tree_poses():
    hands = lambda y, z, w: dict(Lh=(w, y, z), Rh=(-w, y, z))
    wide = dict(Lf=(7.6, 1.4, 3.6), Rf=(-7.6, -1.0, 3.6))
    F = [dict(pel=(0, 0.6, 12.0), lean=34, head_pitch=0, **wide, **hands(17.0, 11.0, 6.0)),
         dict(pel=(0, -1.6, 12.8), lean=14, head_pitch=-4, **wide, **hands(14.5, 14.0, 5.6)),
         dict(pel=(0, -2.4, 14.2), lean=4, head_pitch=-12, **wide, **hands(13.8, 17.5, 5.6)),
         dict(pel=(0, -0.6, 17.0), lean=-4, head_pitch=-10, **wide, **hands(12.0, 36.0, 6.4)),
         dict(lean=-2, head_pitch=-4, Lf=(7.0, 1.0, 3.6), Rf=(-7.0, -1.0, 3.6), **hands(-0.5, 57.0, 9.0)),
         dict(pel=(0, 0, 17.6), lean=-2, head_pitch=-2, Lf=(7.0, 1.0, 3.6), Rf=(-7.0, -1.0, 3.6), **hands(-0.5, 56.4, 9.0))]
    for k in range(4):
        ph = k * math.pi / 2; z = 18 + 0.7 * abs(math.cos(ph)) - 0.4
        F.append(dict(pel=(0, 0.4, z), lean=2, twist=2 * math.sin(ph), head_pitch=0, **hands(0.0, z + 39.0, 9.0),
                      Lf=(6.6, 0.6 + 4.4 * math.sin(ph), 3.6 + 3.2 * max(0, math.cos(ph))),
                      Rf=(-6.6, 0.6 - 4.4 * math.sin(ph), 3.6 + 3.2 * max(0, -math.cos(ph)))))
    F += [dict(lean=-14, head_pitch=-12, Lf=(6.6, 3.0, 3.6), Rf=(-6.6, -3.0, 3.6), **hands(-7.0, 55.0, 8.0)),
          dict(lean=18, head_pitch=6, Lf=(6.6, 5.0, 3.6), Rf=(-6.6, -3.0, 4.6), **hands(17.0, 46.0, 7.0)),
          dict(lean=26, head_pitch=10, Lf=(6.6, 5.0, 3.6), Rf=(-6.6, -3.0, 5.0), **hands(18.0, 27.0, 5.6))]
    return [{**P, 'stow': True} for P in F]


def render(var, P, yaw, s, sign=True, weapon=False):
    pr, st = G.build(var, dict(P))
    if sign:
        if var in 'BC':
            pr = [p for p in pr if not (isinstance(p, M.Cap) and p.grp == 1 and p.mat in ('iron', 'leather'))]
        pr = GS.sign(pr, var, P)
    if not weapon:
        pr = [p for p in pr if p.grp != 9]
    pr, st = A.gscale(pr, st, s)
    return G.draw(pr, st, yaw)


def palette(nm):
    """kolory znaku rasy z paczki (najwyżej 12)"""
    c = set()
    for f in (SRC / 'sig').glob(f'halfgiant_halfgiant_{nm}_*.png'):
        a = np.array(Image.open(f).convert('RGBA')); c |= set(map(tuple, a[a[..., 3] > 0][:, :3].tolist()))
    return np.array(sorted(c), float)


def task(a):
    kind, var, row, k = a
    _, s = SCALE[var]
    CM.set_cell(CW, CH, A.AX, A.AY)
    P = (grips(var) if kind == 'grip' else tree_poses())[k]
    yaw = math.radians(45 * M.DIRS.index(DIRS[row]))
    bare = render(var, P, yaw, s, sign=False); body = render(var, P, yaw, s); full = render(var, P, yaw, s, weapon=True)
    # piksele znaku – do palety paczki; dziury po zdjętym pasku – kolor najbliższego piksela znaku
    d = np.any(body != bare, 2); m = d & (body[..., 3] > 0)
    front = np.zeros_like(body); front[m] = body[m]
    holes = d & (body[..., 3] == 0)
    if holes.any(): front = fill_holes(front, holes); m |= holes
    px = front[m][:, :3].astype(float); W = np.array([0.30, 0.59, 0.11]); pal = PAL[var]
    out = body.copy()
    if len(px):
        out[m, :3] = pal[(((px[:, None] - pal[None]) ** 2) * W).sum(-1).argmin(1)].astype(np.uint8); out[m, 3] = 255
    w = np.zeros_like(full); wd = np.any(full != body, 2) & (full[..., 3] > 0); w[wd] = full[wd]
    e = full[..., 3] > 0; ys, xs = np.where(e)
    if ys.min() < 1 or xs.min() < 1 or ys.max() > CH - 2 or xs.max() > CW - 2: print('krawędź', a, flush=True)
    return a, out, w


SCALE = {v: (None, G.fitted(v)[1]) for v in 'ABC'}
PAL = {v: palette(A.NAMES[v]) for v in 'ABC'}

if __name__ == '__main__':
    import build as B
    TMP.mkdir(parents=True, exist_ok=True)
    N = len(tree_poses())
    tasks = [('grip', v, r, k) for v in 'AC' for r in range(8) for k in range(6)] + [('tree', v, r, k) for v in 'ABC' for r in range(8) for k in range(N)]
    sheets = {}
    for v in 'AC':
        for p in ('', 'w_'): sheets['grip', v, p] = np.array(Image.open(OUT / f'halfgiant_{p}{A.NAMES[v]}.png').convert('RGBA'))
    for v in 'ABC':
        for p in ('', 'w_'): sheets['tree', v, p] = np.zeros((CH * 8, CW * N, 4), np.uint8)
    with mp.get_context('spawn').Pool(6) as pool:
        for i, ((kind, v, r, k), body, w) in enumerate(pool.imap_unordered(task, tasks)):
            for p, im in (('', body), ('w_', w)): sheets[kind, v, p][r * CH:(r + 1) * CH, k * CW:(k + 1) * CW] = im
            if i % 50 == 0: print(i, '/', len(tasks), flush=True)
    B.OUT = TMP if len(sys.argv) > 1 else OUT
    for (kind, v, p), a in sheets.items():
        B.save(Image.fromarray(a), f'halfgiant_{p}{A.NAMES[v]}{"_tree" if kind == "tree" else ""}.png')
    print('ok', B.written)
