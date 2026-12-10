"""Glastemia: arkusze minotaura do gry (assets/art/hero_minotaur/<m|f>/).

Uruchomienie (osobno dla każdej płci – mino.py czyta MINO_FEMALE przy imporcie):
  MINO_FEMALE=0 .venv/bin/python tools/minotaur/build_game.py
  MINO_FEMALE=1 .venv/bin/python tools/minotaur/build_game.py

Pliki (8 kierunków w wierszach, kolejność DIRS: S, SE, E, NE, N, NW, W, SW; klatki obok siebie):
  <kind>.png               – postać bez rogów (sierść z łatami jako osobny materiał 'furspot')
  horns_<wariant>_<kind>.png – nakładka rogów: tylko piksele różniące się od <kind>.png (gra kładzie ją na wierzch)
  scars_<rodzaj>_<kind>.png  – nakładka blizn (mino.SCARS; piksele zapisane przez render w SCAR_LOG podczas renderu <kind>.png)
Opcja --no-horns: tylko <kind>.png i blizny (nakładki rogów bez zmian, gdy nie zmienia się bryła).
Rodzaje: base, fishing, chop, charge, spin (topór), base_bow, shoot, fishing_bow (łuk).
Minotaur jest 1,2× większy niż w paczce (mino.BIG); komórka podstawowa 100×112, stopy (50, 100)."""
import json, math, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mino as M                      # noqa: E402
import chop_mino as CM                # noqa: E402
import moves_mino as MV               # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
DST = os.path.join(ROOT, 'assets', 'art', 'hero_minotaur', 'f' if M.FEMALE else 'm')
BASE_CELL = (100, 112, 50, 100)
ACT_CELL = (192, 144, 96, 100)


def scaled_proj(orig):
    """efekty 2D (wióry, kurz, smuga, wędka) w układzie postaci – w tej samej skali co postać"""
    def f(p, *a):
        return orig(np.asarray(p, float) * M.SC, *a)
    return f


CM.proj = scaled_proj(CM.proj)
MV.proj = scaled_proj(MV.proj)
import fishing_mino as FM             # noqa: E402  (ustawia komórkę 192×144 przy imporcie)
FM.proj = scaled_proj(FM.proj)


# ------------------------------------------------------------------ łucznik: 4 klatki strzału
def shoot_poses():
    base = dict(pel=(0, 0, 16), lean=4, twist=-28, head_pitch=4, Lf=(6.5, 4, 3), Rf=(-6, -4, 3), tail=(2, -3, -9))
    fwd = np.array([0.0, 1.0, 0.0])
    out = []
    for name, lh, rh, draw, arrow, d in [
        ('nock', (6.5, 13.5, 27.5), (1.0, 10.5, 27.0), 0.2, True, (0.1, 0.05, 1)),
        ('draw', (6.0, 15.0, 30.0), (-3.5, 2.5, 33.0), 1.0, True, (0.12, 0.05, 1)),
        ('release', (6.0, 15.0, 30.0), (-8.5, -3.0, 32.0), 0.0, False, (0.12, 0.05, 1)),
        ('recover', (9.0, 11.5, 22.0), (-12.0, 2.0, 18.0), 0.0, False, (0.25, 0.3, 1)),
    ]:
        P = dict(base); P.update(Lh=lh, Rh=rh)
        P['bow'] = dict(grip=lh, d=d, b=tuple(fwd), draw=draw, hand=rh if draw > 0 else None, arrow=arrow)
        out.append((name, P))
    return out


def render_set(poses, cell, post_last=None):
    CM.set_cell(*cell)
    built = [M.build_char(p) for p in poses]
    rows = []
    for i, dn in enumerate(M.DIRS):
        yaw = math.radians(45 * i)
        fr = []
        for k, (pr, dc, st) in enumerate(built):
            post = (0, -14 * M.SC, 0) if post_last is not None and k == post_last else (0, 0, 0)
            fr.append(M.render(pr, dc, yaw, post, st))
        rows.append(np.concatenate(fr, 1))
    return np.concatenate(rows, 0)


def kind_sheet(kind):
    M.BOW_HELD = kind == 'base_bow'                   # łuk w ręce tylko w klatkach podstawowych łowcy
    if kind in ('base', 'base_bow'):
        M.WEAPON = 'axe' if kind == 'base' else 'bow'
        return render_set(M.poses(), BASE_CELL, post_last=14)
    if kind == 'shoot':
        M.WEAPON = 'bow'
        return render_set([p for _, p in shoot_poses()], BASE_CELL)
    if kind in ('fishing', 'fishing_bow'):
        M.WEAPON = 'axe' if kind == 'fishing' else 'bow'
        CM.set_cell(*ACT_CELL)
        return np.concatenate([np.concatenate(FM.frames_for(dn)[0], 1) for dn in M.DIRS], 0)
    M.WEAPON = 'axe'
    CM.set_cell(*ACT_CELL)
    if kind == 'chop':
        return np.concatenate([np.concatenate(CM.char_frames(dn), 1) for dn in M.DIRS], 0)
    if kind == 'charge':
        return np.concatenate([np.concatenate(MV.charge_frames(dn), 1) for dn in M.DIRS], 0)
    if kind == 'spin':
        return np.concatenate([np.concatenate(MV.spin_frames(dn), 1) for dn in M.DIRS], 0)
    raise ValueError(kind)


KINDS = ['base', 'fishing', 'chop', 'charge', 'spin', 'base_bow', 'shoot', 'fishing_bow']

if __name__ == '__main__':
    os.makedirs(DST, exist_ok=True)
    no_horns = '--no-horns' in sys.argv
    kinds = [a for a in sys.argv[1:] if not a.startswith('--')] or KINDS
    for kind in kinds:
        M.HORN = 'none'
        M.SCAR_LOG = []
        bare = kind_sheet(kind)
        log, M.SCAR_LOG = M.SCAR_LOG, None
        Image.fromarray(bare).save(os.path.join(DST, f'{kind}.png'), optimize=True)
        # nakładki blizn: wywołania renderu idą wierszami (kierunki), w wierszu klatki po kolei
        cw = bare.shape[1] // (len(log) // len(M.DIRS))
        ch = bare.shape[0] // len(M.DIRS)
        assert len(log) % len(M.DIRS) == 0, (kind, len(log))
        nf = len(log) // len(M.DIRS)
        for v in M.SCARS:
            ov = np.zeros_like(bare)
            for i, fr in enumerate(log):
                r_, c_ = divmod(i, nf)
                for (y, x, col) in fr.get(v, []):
                    ov[r_ * ch + y, c_ * cw + x] = (*col, 255)
            Image.fromarray(ov).save(os.path.join(DST, f'scars_{v}_{kind}.png'), optimize=True)
        if no_horns:
            print(kind, bare.shape, 'bez rogów', flush=True)
            continue
        for h in M.HORNS:
            M.HORN = h
            full = kind_sheet(kind)
            diff = np.any(full != bare, axis=2)
            ov = np.zeros_like(full)
            ov[diff] = full[diff]
            ov[diff, 3] = 255
            Image.fromarray(ov).save(os.path.join(DST, f'horns_{h}_{kind}.png'), optimize=True)
        print(kind, bare.shape, flush=True)
    meta = {
        'directions': M.DIRS, 'scale': M.BIG, 'horns': M.HORNS,
        'cells': {'base': [*BASE_CELL], 'base_bow': [*BASE_CELL], 'shoot': [*BASE_CELL],
                  'fishing': [*ACT_CELL], 'fishing_bow': [*ACT_CELL], 'chop': [*ACT_CELL], 'charge': [*ACT_CELL], 'spin': [*ACT_CELL]},
        'shoot': [n for n, _ in shoot_poses()],
        'scars': M.SCARS,
    }
    json.dump(meta, open(os.path.join(DST, '..', 'minotaur.json'), 'w'), indent=1)
    print('ok')
