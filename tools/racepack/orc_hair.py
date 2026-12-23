"""Fryzury orka (10 stylów + dotychczasowa klasowa) renderowane generatorem postaci autora – ten sam silnik, skala i światło co ciało.
Wynik w assets/art/hero_races/orc_hair/:
  bald_<klasa>_<m|f>[_shoot|_act].png  łata zdejmująca wrysowaną fryzurę: tylko zmienione piksele; magenta = piksel do usunięcia
  <styl>_<m|f>[_shoot|_act].png        nakładka fryzury (tylko jej piksele, włosy w 4 odcieniach HAIRK – gra podmienia kolor)
Układ jak arkusze orka z build.py. Potem: tools/manifest_add.py.
użycie: .venv/bin/python tools/racepack/orc_hair.py [preview|część i/n]   (np. „0/6” … „5/6” równolegle, na końcu „pack”)"""
import math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GEN = ROOT / 'art_source/rasy_klasy/generators/split/orc'
TMP = ROOT / 'build_tmp/orc_hair'
OUT = ROOT / 'assets/art/hero_races/orc_hair'
sys.path.insert(0, str(GEN)); sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image
import mino as M
from mino import Cap, Ell, nrm, Rx, Ry, Rz
import orc as O, orc_f as OF, orc_full as F, orc_actions as OA, orc_signs as S, shoot_orc as SH
from hairlib import strands
UA = OA.UA


def near(cls, bounds):
    """przyspieszenie renderu (wynik bez zmian): promienie liczone tylko w prostokącie bryły na ekranie"""
    full = cls.hit

    def hit(s, O_, D_):
        g_ = near.grid
        if g_[0] is not O_: g_ = near.grid = (O_, O_ @ M.R_, O_ @ M.U_)
        c, r = bounds(s)
        i = np.flatnonzero((np.abs(g_[1] - c @ M.R_) < r) & (np.abs(g_[2] - c @ M.U_) < r))
        t, n = np.full(len(O_), np.inf), np.zeros((len(O_), 3))
        if len(i): t[i], n[i] = full(s, O_[i], D_[i])
        return t, n
    cls.hit = hit


near.grid = (None, None, None)
near(Ell, lambda s: (s.c, s.r.max() + 1))
near(Cap, lambda s: ((s.a + s.b) / 2, np.linalg.norm(s.b - s.a) / 2 + s.r + 1))
M.PAL.setdefault('dust', [(206, 192, 168), (176, 160, 136), (140, 126, 106), (108, 96, 82)])
CLASSES = ['warrior', 'hunter', 'shaman', 'champion', 'assassin', 'druid']
STYLES = ['crest', 'topknot', 'ponytail', 'braids', 'dreads', 'mane', 'crop', 'loose', 'knots', 'spikes']
CHOP = [0, 2, 3, 4, 5, 5, 1]
G = 40                                    # grupa nowych włosów (dawne: 4)
ERASE = (255, 0, 255, 255)
STYLE, SIGN = None, None                  # None – fryzura z paczki, 'bald' – bez włosów, inaczej styl
BUILD = {False: O.build, True: OF.build}


def hair(P, fem, style):
    """włosy w układzie głowy (Hf) i tułowia (T) – te same wzory co orc.py / orc_f.py; wymiary głowy orczycy, ork 1,08×"""
    D = dict((OF if fem else O).DEFAULT); D.update(P or {}); P = D
    pel = np.array(P['pel'], float)
    Rt = (Rx(-math.radians(P['lean'])) if fem else Rz(math.radians(P['twist'])) @ Rx(-math.radians(P['lean'])))
    T = lambda p: pel + Rt @ np.asarray(p, float)
    Rh = Rt @ Rz(math.radians(P['sway'])) @ Rx(-math.radians(P['head_pitch']))
    hc = T((0, 1.4, 25.0) if fem else (0, 1.6, 26.0)); k = 1.0 if fem else 1.08
    H = lambda x, y, z: hc + Rh @ (np.array([x, y, z], float) * k)
    wide = 0.86 if fem else 1.0             # ramiona i plecy orczycy są węższe
    B = lambda x, y, z: T((x * wide, y * (0.95 if fem else 1.0), z))
    return strands(style, H, B, Rh, Rt, k, G)


def builder(fem):
    def f(P=None):
        pr, st = BUILD[fem](dict(P or {}))
        if STYLE and STYLE != 'bald': pr = pr + hair(P, fem, STYLE)
        if SIGN: SIGN(pr, fem, P or {})
        return pr, st
    return f


scale0 = O.scale


def scale(pr, st, s):
    """dawne włosy znikają dopiero tutaj – układ klatki śmierci liczy się z nimi, więc ciało stoi jak w arkuszu"""
    return scale0([p for p in pr if p.grp != 9 and not (STYLE and p.grp == 4)], st, s)


O.scale = scale; O.build, OF.build = builder(False), builder(True)
OA.ORC['ork']['build'], OA.ORC['orczyca']['build'] = O.build, OF.build


def main_frame(fem, P, yaw):
    s = F.S_F if fem else F.S_M; P = dict(P); death = P.pop('death', False); extra = P.pop('extra', None)
    pr, st = builder(fem)(P)
    if extra == 'dust': pr = pr + [Ell(d.c / s, d.r / s, d.mat, d.grp) for d in F.DUST]
    if death:                                  # jak sig_orc.make: położenie bez broni, znaku i nowych włosów
        R = Rx(math.radians(90)); pr = [p.xf(R, np.zeros(3)) for p in pr]; st = [(k, R @ p, R @ n, sx) for k, p, n, sx in st]
        pb = [p for p in pr if p.grp < S.SIGN_GRP]
        pts = np.array([q for p in pb for q in ([p.c] if isinstance(p, Ell) else [p.a, p.b])])
        lo = min((p.c[2] - max(p.r)) if isinstance(p, Ell) else (min(p.a[2], p.b[2]) - p.r) for p in pb)
        t = np.array([-(pts[:, 0].min() + pts[:, 0].max()) / 2, -(pts[:, 1].min() + pts[:, 1].max()) / 2, -lo + 0.2]) + Rz(yaw) @ np.array([0, -9.0 / s, 0])
        pr = [p.xf(np.eye(3), t) for p in pr]; st = [(k, p + t, n, sx) for k, p, n, sx in st]
    return O.draw(*O.scale(pr, st, s), yaw)


def row(kind, fem, d, frames=None):
    """wiersz arkusza: main 21 klatek, shoot 4, act 26"""
    name = 'orczyca' if fem else 'ork'; yaw = math.radians(45 * d)
    if kind == 'act':
        kk = OA.ORC[name]['k']; UA.scaled = lambda p: (p[0] * kk, p[1] * kk, p[2] * kk)
        fish, _ = UA.fishing_frames(name, M.DIRS[d]); chop = UA.chop_frames(name, M.DIRS[d])
        return np.concatenate(list(fish)[:19] + [chop[i] for i in CHOP], 1)
    F.set_cell()
    if kind == 'shoot': return np.concatenate([SH.frame(name, yaw, r) for r in SH.FRAMES], 1)
    poses = next(x for x in F.SETS if x[0] == name)[3]
    return np.concatenate([main_frame(fem, P, yaw) for P in (poses if frames is None else [poses[i] for i in frames])], 1)


def bald(cls, kind, fem, d):
    global STYLE, SIGN
    SIGN = S.CLASS_SIGN['shamanA' if cls == 'shaman' else cls]
    STYLE = None; a = row(kind, fem, d); STYLE = 'bald'; b = row(kind, fem, d); SIGN = None
    m = np.any(a != b, 2); out = np.zeros_like(a); out[m] = b[m]; out[m & (b[..., 3] == 0)] = ERASE
    return out


BARE = {}


def style(st, kind, fem, d):
    global STYLE
    if (kind, fem, d) not in BARE: STYLE = 'bald'; BARE[kind, fem, d] = row(kind, fem, d)
    b = BARE[kind, fem, d]; STYLE = st; a = row(kind, fem, d)
    m = np.any(a != b, 2) & (a[..., 3] > 0); out = np.zeros_like(a); out[m] = a[m]
    return out


JOBS = [(kind, fem, d) for kind in ('act', 'main', 'shoot') for fem in (False, True) for d in range(8)]
suffix = lambda kind: '' if kind == 'main' else f'_{kind}'
if __name__ == '__main__':
    arg = sys.argv[1] if len(sys.argv) > 1 else 'preview'
    TMP.mkdir(parents=True, exist_ok=True)
    if arg == 'preview':
        S_ = []
        for fem in (False, True):
            for st in STYLES:
                STYLE = st; S_.append(np.concatenate([row('main', fem, d, [0]) for d in range(8)], 1))
        a = Image.fromarray(np.concatenate(S_, 0)); bg = Image.new('RGBA', a.size, (90, 120, 80, 255)); bg.alpha_composite(a)
        n = len(STYLES) * 110; two = Image.new('RGBA', (a.width * 2, n)); two.paste(bg.crop((0, 0, a.width, n)), (0, 0)); two.paste(bg.crop((0, n, a.width, 2 * n)), (a.width, 0))
        two.save(ROOT / 'scratch/orc_hair.png')
    elif arg == 'pack':
        from build import save
        import build
        build.OUT = OUT
        for g, fem in (('m', False), ('f', True)):
            for kind in ('main', 'shoot', 'act'):
                for nm in [f'bald_{c}' for c in CLASSES if kind != 'shoot' or c == 'hunter'] + STYLES:
                    save(Image.fromarray(np.concatenate([np.load(TMP / f'{nm}_{g}_{kind}_{d}.npy') for d in range(8)], 0)), f'{nm}_{g}{suffix(kind)}.png')
        print(len(build.written), round(sum((OUT / n).stat().st_size for n in build.written) / 1e6, 2), 'MB')
    else:
        i, n = map(int, arg.split('/'))
        for kind, fem, d in JOBS[i::n]:
            g = 'f' if fem else 'm'
            if (TMP / f'bald_{CLASSES[1]}_{g}_{kind}_{d}.npy').exists() and (kind == 'shoot' or (TMP / f'bald_{CLASSES[-1]}_{g}_{kind}_{d}.npy').exists()): continue      # już policzone
            for st in STYLES: np.save(TMP / f'{st}_{g}_{kind}_{d}.npy', style(st, kind, fem, d))
            for c in CLASSES:
                if kind != 'shoot' or c == 'hunter': np.save(TMP / f'bald_{c}_{g}_{kind}_{d}.npy', bald(c, kind, fem, d))
            print(kind, g, d, flush=True)
