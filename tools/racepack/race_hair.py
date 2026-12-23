"""Fryzury niziołka (6) i nieumarłego (8) – generatorami postaci autora, jak orc_hair.py; do tego nowa twarz niziołka
(większe oczy, usta jak u człowieka). Wynik w assets/art/hero_races/:
  <rasa>_hair/bald_<klasa>_<m|f>[_shoot|_act].png  łata zdejmująca wrysowaną fryzurę (magenta = piksel do usunięcia)
  <rasa>_hair/<styl>_<m|f>[_shoot|_act].png        nakładka fryzury (odcienie HAIRK – gra podmienia kolor)
  halfling_<klasa>_<m|f>[_shoot|_act].png          arkusz z nową twarzą (zmienione tylko piksele twarzy)
użycie: .venv/bin/python tools/racepack/race_hair.py halfling|undead preview | i/n | pack   (potem tools/manifest_add.py)"""
import math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RACE = sys.argv[1]
GEN = ROOT / 'art_source/rasy_klasy/generators' / ('mino_engine' if RACE == 'halfling' else 'split/und')
TMP, ART = ROOT / f'build_tmp/{RACE}_hair', ROOT / 'assets/art/hero_races'
OUT = ART / f'{RACE}_hair'
HALF = RACE == 'halfling'
sys.path.insert(0, str(GEN)); sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image
import mino as M
from mino import Cap, Ell, Rx, Rz
from hairlib import strands
import undead_actions as UA, chop_mino as CM

M.PAL.setdefault('dust', [(206, 192, 168), (176, 160, 136), (140, 126, 106), (108, 96, 82)])
M.PAL['hairk'] = [(70, 68, 80), (44, 42, 52), (30, 28, 36), (20, 18, 24)]
M.PAL.setdefault('gold', [(250, 214, 120), (222, 172, 74), (172, 126, 50), (122, 88, 36)])
CLASSES = ['wizard', 'healer', 'bard', 'assassin', 'necromancer'] if HALF else ['warrior', 'wizard', 'darkknight', 'shaman', 'assassin', 'necromancer']
STYLES = ['curls', 'tousled', 'bob', 'bun', 'braids', 'loose'] if HALF else ['wisps', 'crest', 'topknot', 'ponytail', 'braids', 'dreads', 'mane', 'loose']
CHOP = [0, 2, 3, 4, 5, 5, 1]
ERASE = (255, 0, 255, 255)
STYLE, FACE, CLS = None, True, None         # STYLE: None – fryzura z paczki, 'bald' – bez włosów, inaczej styl

if HALF:
    import halfling_anim as A, halfling_b as B, halfling_hero as H, halfling_weapons as W
    K = {f: A.k_for(f) for f in (False, True)}
    raw0 = B._build_raw
    OLD = {k: H.STAMP[k] for k in ('eye', 'feye', 'mouth', 'smile')}, H.COL['M']
    NEW = {'eye': (['KKK', 'WKK', 'WKK'], ['KK', 'KK']), 'feye': (['LKK', 'WKK', 'WKK'], ['LK', 'KK', 'KK']), 'mouth': (['MM'], ['M']), 'smile': (['MMM'], ['MM'])}, (150, 84, 66)

    def raw(P=None, fem=False, cls=None):
        pr, st = raw0(P, fem, cls)
        if not STYLE: return pr, st
        # włosy z paczki: czapka, grzywka, kucyk z gumką i brwi
        n = max(i for i, p in enumerate(pr) if p.mat not in ('bhair', 'bhairlt', 'bsash'))
        pr = [p for i, p in enumerate(pr) if p.mat not in ('bhair', 'bhairlt') and not (p.mat == 'bsash' and i > n)]
        if STYLE == 'bald': return pr, st
        q = dict(H.DEFAULT); q.update(P or {})
        T, Rt, Hf, Rh = H.frames(q)
        k = 0.845; hc = Hf((0, 0, 0))
        hh = lambda x, y, z: hc + Rh @ (np.array([x, y, z], float) * k)
        bb = lambda x, y, z: T((x * 0.72, y * 0.72, z * 0.6 if z < 14 else 8.4 + (z - 14) * 0.7))
        out = strands(STYLE, hh, bb, Rh, Rt, k, 40)
        out += [Ell(Hf((sx * 2.64, 5.72, 2.95)), (1.45, 0.5, 0.45), 'hairk', 41, Rh @ M.Ry(sx * 0.25)) for sx in (1, -1)]
        return pr + out, st
    B._build_raw = raw
    KW = (0.62, 0.66, 0.64)

    def act_body(name, pose):                 # jak w render_extra.py
        fem = name == 'niziolka'; k = K[fem]; P = {f: pose[f] for f in ('lean', 'twist', 'head_pitch') if f in pose}
        P['pel'] = tuple(np.array(pose['pel'], float) / k)
        for f in ('Lf', 'Rf'):
            x, y, _ = pose[f]; P[f] = (x * 0.6 / k, y * 0.6 / k, 2.0)
        T, Rt, _, _ = H.frames({**H.DEFAULT, **P})
        for f in ('Lh', 'Rh'): P[f] = tuple(Rt.T @ (np.array(pose[f], float) / k - T((0, 0, 0))))
        return B._scale(*raw(P, fem, CLS), k)
    UA.body = act_body
    UA.render = lambda pr, st, yaw: (H.draw(pr, st, yaw), M.render.last_depth)
    UA.scaled = lambda p: (p[0] * KW[0], p[1] * KW[1], p[2] * KW[2])
    UA.SPECS = {n: dict(pz=H.DEFAULT['pel'][2] * K[f]) for n, f in A.NAMES}
    POSES = A.poses()

    def face():
        H.STAMP.update((NEW if FACE else OLD)[0]); H.COL['M'] = (NEW if FACE else OLD)[1]
else:
    import undead as U, undead_extra as X, undead_full as F, undead_signs as S, sig_undead as SU
    face = lambda: None
    NAMES = {n[2]: n for n in SU.NAMES}

    def signed(fem):
        base = NAMES[fem][3]

        def b(P=None):
            P = dict(P or {}); pr, st = base(P)
            pr = [p for p in pr if p.grp != 9]
            if CLS: S.CLASS_SIGN[CLS](pr, fem, P)
            if not STYLE: return pr, st
            pr = [p for p in pr if p.grp != 11]
            if STYLE == 'bald': return pr, st
            q = dict(NAMES[fem][5]); q.update(P)
            Hf, Rh, T = __import__('undead_nohood').head_frame(q['pel'], q['lean'], q['head_pitch'], 24.5 if fem else 25.5, 0.5, 0 if fem else q.get('twist', 0), q.get('sway', 0))
            Rt = np.array([T(e) - T((0, 0, 0)) for e in np.eye(3)]).T
            k = 0.94 if fem else 1.0; o = np.array([0, 1.3, 1.0])
            hh = lambda x, y, z: Hf(np.array([x, y, z], float) * k + o)
            bb = lambda x, y, z: T((x * (0.8 if fem else 0.95), y * 0.95, z))
            return pr + strands(STYLE, hh, bb, Rh, Rt, k, 11), st
        return b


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


def row(kind, fem, d, only=None):
    """wiersz arkusza: main 21 klatek, shoot 4, act 26"""
    face(); yaw = math.radians(45 * d); dn = M.DIRS[d]
    name = ('niziolka' if fem else 'niziolek') if HALF else NAMES[fem][0]
    if kind == 'act':
        if not HALF: UA.SPECS[name]['build'] = signed(fem)
        fish, _ = UA.fishing_frames(name, dn); chop = UA.chop_frames(name, dn)
        return np.concatenate(list(fish)[:19] + [chop[i] for i in CHOP], 1)
    CM.set_cell(82, 93, 41, 82)
    if HALF:
        if kind == 'shoot': return np.concatenate([W.shoot_frame(fem, K[fem], yaw, r, CLS) for r in W.SHOOT], 1)
        return np.concatenate([A.make(P, fem, K[fem], CLS, yaw) for P in (POSES if only is None else [POSES[i] for i in only])], 1)
    _, _, _, _, poses, base, wk, wr = NAMES[fem]; b = signed(fem)
    if only is not None: return np.concatenate([SU.frame(b, poses[i], yaw) for i in only], 1)
    fr = [SU.frame(b, P, yaw) for P in poses[:14]]
    pr0, st0 = b(dict(poses[0]))
    pr0 = [p if p.grp < S.SIGN_GRP else (Ell(p.c, p.r, p.mat, 7, p.R) if isinstance(p, Ell) else Cap(p.a, p.b, p.r, p.mat, 7)) for p in pr0]
    fr.append(U.draw(*X.collapse(pr0, st0, 1.0), yaw))
    return np.concatenate(fr + [SU.frame(b, P, yaw) for P in X.jump_poses(base, wk, wr)], 1)


def setup(cls, style, new=True):
    global CLS, STYLE, FACE
    CLS, STYLE, FACE = cls, style, new


def diff(a, b):
    """łata a → b"""
    m = np.any(a != b, 2); out = np.zeros_like(a); out[m] = b[m]; out[m & (b[..., 3] == 0)] = ERASE
    return out


JOBS = [(kind, fem, d) for kind in ('act', 'main') + (('shoot',) if HALF else ()) for fem in (False, True) for d in range(8)]
suffix = lambda kind: '' if kind == 'main' else f'_{kind}'
if __name__ == '__main__':
    arg = sys.argv[2] if len(sys.argv) > 2 else 'preview'
    TMP.mkdir(parents=True, exist_ok=True)
    if arg == 'preview':
        S_ = []
        for fem in (False, True):
            for st in [None, 'bald'] + STYLES:
                setup(CLASSES[0], st); S_.append(np.concatenate([row('main', fem, d, [0]) for d in range(8)], 1)[22:86])
        a = Image.fromarray(np.concatenate(S_, 0)); bg = Image.new('RGBA', a.size, (90, 120, 80, 255)); bg.alpha_composite(a)
        n = a.height // 2; two = Image.new('RGBA', (a.width * 2, n)); two.paste(bg.crop((0, 0, a.width, n)), (0, 0)); two.paste(bg.crop((0, n, a.width, 2 * n)), (a.width, 0))
        two.save(ROOT / f'scratch/{RACE}_hair.png')
    elif arg == 'pack':
        import build
        from build import save
        build.OUT = OUT
        for g in 'mf':
            for kind in ('main', 'shoot', 'act'):
                if kind == 'shoot' and not HALF: continue
                cl = [c for c in CLASSES if kind != 'shoot' or c == 'bard']
                got = lambda nm: np.concatenate([np.load(TMP / f'{nm}_{g}_{kind}_{d}.npy') for d in range(8)], 0)
                for nm in [f'bald_{c}' for c in cl] + STYLES: save(Image.fromarray(got(nm)), f'{nm}_{g}{suffix(kind)}.png')
                if HALF:
                    build.OUT = ART
                    for c in cl:
                        f = f'halfling_{c}_{g}{suffix(kind)}.png'; a = np.array(Image.open(ART / f).convert('RGBA')); p = got(f'face_{c}'); m = p[..., 3] > 0
                        a[m] = p[m]; save(Image.fromarray(a), f)
                    build.OUT = OUT
        print(len(build.written), 'plików', round(sum(f.stat().st_size for f in OUT.glob('*.png')) / 1e6, 2), 'MB')
    else:
        i, n = map(int, arg.split('/'))
        for kind, fem, d in JOBS[i::n]:
            g = 'f' if fem else 'm'; put = lambda nm, a: np.save(TMP / f'{nm}_{g}_{kind}_{d}.npy', a)
            for c in CLASSES:
                if kind == 'shoot' and c != 'bard': continue
                setup(c, None); a = row(kind, fem, d)
                if HALF: setup(c, None, False); put(f'face_{c}', diff(row(kind, fem, d), a))
                setup(c, 'bald'); put(f'bald_{c}', diff(a, row(kind, fem, d)))
            base = 'bard' if kind == 'shoot' else None
            setup(base, 'bald'); b = row(kind, fem, d)
            for st in STYLES:
                setup(base, st); a = row(kind, fem, d); m = np.any(a != b, 2) & (a[..., 3] > 0); o = np.zeros_like(a); o[m] = a[m]; put(st, o)
            print(kind, g, d, flush=True)
