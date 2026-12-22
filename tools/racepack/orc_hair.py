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
    out = []
    E = lambda c, r, R=np.eye(3), mat='hairk': out.append(Ell(c, tuple(np.array(r) * k), mat, G, R))
    C = lambda pts, rad, mat='hairk': out.extend(M.chain(pts, [q * k for q in rad], mat, G))

    def cap(full=True):
        E(H(0, -0.9, 1.9), (8.15, 7.9, 6.9), Rh @ Rx(0.3))
        if full: E(H(0, 3.0, 5.6), (7.2, 4.2, 2.0), Rh @ Rx(-0.45))

    def strip(h, w=2.1, n=8):                # pas od czoła do karku
        for i, t in enumerate(np.linspace(0, 1, n)):
            a = math.radians(38 + 150 * t)       # kąt w płaszczyźnie głowy: czoło → kark
            E(H(0, 7.4 * math.cos(a), 0.6 + 7.4 * math.sin(a)), (w, 2.2, h), Rh @ Rx(a - math.pi / 2))

    def braid(pts, r, bead=True, step=1.5):
        seg = []
        for a, b in zip(pts, pts[1:]):
            n = max(1, int(np.linalg.norm(b - a) / step)); seg += [a + (b - a) * i / n for i in range(n)]
        for i, p in enumerate(seg): E(p, (r, r, r * 0.95), Ry(0.5 if i % 2 else -0.5))
        if bead: E(pts[-1], (r * 0.95, r * 0.95, 0.8), mat='gold')
        E(pts[-1] + np.array([0, 0, -1.6]), (r * 0.8, r * 0.8, 1.4))

    if style == 'crest':                     # wysoki, postrzępiony irokez
        strip(2.6, 1.7)
        for t in np.linspace(0, 1, 7):
            a = math.radians(48 + 125 * t); n = np.array([0, math.cos(a), math.sin(a)])
            b = np.array([0, 0, 0.6]) + n * 7.6; L = 5.6 - 2.2 * abs(t - 0.4)
            out.extend([Cap(H(*b), H(*(b + n * L * 0.6)), 1.6 * k, 'hairk', G), Cap(H(*(b + n * L * 0.6)), H(*(b + n * L)), 0.8 * k, 'hairk', G)])
    elif style == 'topknot':                 # kok na czubku
        cap(False)
        E(H(0, -1.2, 9.0), (2.3, 2.3, 1.0), Rh, 'gold')
        E(H(0, -1.4, 11.4), (3.3, 3.3, 2.7), Rh)
        E(H(0.6, -2.4, 13.6), (1.6, 1.6, 1.2), Rh)
    elif style == 'ponytail':                # wysoki koński ogon z czubka, wygolone boki
        strip(1.6, 3.2)
        E(H(0, -3.6, 9.2), (2.2, 2.2, 1.2), Rh @ Rx(0.4), 'gold')
        C([H(0, -4.2, 11.0), H(0, -8.6, 10.6), H(0.3, -11.0, 5.0), B(0.6, -10.6, 18.5), B(1.0, -10.2, 11.5)], [2.3, 2.6, 2.4, 1.8])
        E(B(1.1, -10.0, 9.8), (1.2, 1.2, 1.8))
    elif style == 'braids':                  # dwa grube warkocze na piersi
        cap()
        for sx in (1, -1):
            braid([H(sx * 6.9, 1.8, -1.6), H(sx * 7.2, 4.0, -7.0), B(sx * 6.6, 8.0, 14.0), B(sx * 6.2, 8.6, 8.0)], 1.5)
    elif style == 'dreads':                  # dredy do ramion
        cap()
        for i in range(11):
            a = math.radians(68 + 224 * i / 10); x, y = math.sin(a), math.cos(a); L = 13.0 + (i % 3) * 1.8
            C([H(7.0 * x, 7.0 * y, 2.0), H(8.7 * x, 8.6 * y - 0.4, -4.0), H(9.3 * x, 9.2 * y - 0.8, -L * 0.75), H(9.2 * x, 9.2 * y - 1.0, -L)], [1.35, 1.25, 1.05])
            if i % 3 == 1: E(H(9.3 * x, 9.2 * y - 0.8, -L * 0.78), (1.35, 1.35, 0.8), Rh, 'gold')
    elif style == 'mane':                    # dzika grzywa
        cap()
        E(H(0, -3.4, 1.0), (9.0, 7.0, 8.0), Rh)
        for i in range(13):
            a = math.radians(62 + 236 * i / 12); x, y = math.sin(a), math.cos(a)
            for z, r, L in ((4.0, 1.7, 3.0), (-2.5, 1.9, 4.2)):
                p = np.array([7.6 * x, 7.0 * y - 1.6, z]); q = p + np.array([x * 0.75, y * 0.75, -0.75 if z < 0 else 0.35]) * L
                out.append(Cap(H(*p), H(*q), r * k, 'hairk', G)); E(H(*(q + (q - p) * 0.25)), (0.95, 0.95, 0.95), Rh)
        E(B(0, -7.6, 17.5), (6.0, 2.6, 5.0), Rt)
    elif style == 'crop':                    # krótko przy skórze
        E(H(0, -0.7, 1.5), (7.95, 7.75, 6.9), Rh @ Rx(0.26))
        E(H(0, 3.4, 5.4), (6.0, 3.6, 1.8), Rh @ Rx(-0.45))
    elif style == 'loose':                   # długie, rozpuszczone
        cap()
        for i in range(9):
            a = math.radians(84 + 192 * i / 8); x, y = math.sin(a), math.cos(a); side = abs(x) > 0.8
            C([H(7.1 * x, 7.0 * y - 0.4, 1.0), H(8.1 * x, 7.9 * y - 0.8, -6.0), B(7.6 * x, min(-6.2, 9.2 * y), 15.5), B(6.6 * x, min(-7.2, 9.4 * y), 8.0 if side else 4.5)], [2.0, 2.1, 1.7])
    elif style == 'knots':                   # trzy węzły w rzędzie
        cap(False)
        for a, r in ((62, 2.5), (100, 2.8), (140, 2.5)):
            n = np.array([0, math.cos(math.radians(a)), math.sin(math.radians(a))]); p = np.array([0, -0.6, 0.8]) + n * 8.4
            E(H(*p), (r * 0.8, r * 0.8, 0.9), Rh @ Rx(math.radians(a) - math.pi / 2), 'gold'); E(H(*(p + n * 2.0)), (r, r, r * 0.9), Rh)
    elif style == 'spikes':                  # kolce na całej głowie
        cap()
        for el, n, L in ((90, 1, 4.4), (58, 6, 4.4), (24, 9, 3.6)):
            for i in range(n):
                a = 2 * math.pi * (i + 0.5 * (n == 6)) / n; ce = math.cos(math.radians(el))
                v = np.array([math.sin(a) * ce, math.cos(a) * ce, math.sin(math.radians(el))])
                if el == 24 and v[1] > 0.45: continue              # nie na twarzy
                p = np.array([0, -0.8, 1.6]) + v * 7.2; q = p + v * L
                out.append(Cap(H(*p), H(*((p + q) / 2)), 1.7 * k, 'hairk', G)); out.append(Cap(H(*((p + q) / 2)), H(*q), 0.85 * k, 'hairk', G))
    return out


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
