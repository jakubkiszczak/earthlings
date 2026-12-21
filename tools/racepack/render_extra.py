"""Klatki ras, których nie ma w paczce autora – renderowane jego generatorami (art_source/rasy_klasy/generators):
  laska nieumarłego czarodzieja i łuk trzymany przez orka-łowcę (nakładki broni, jak pliki *_weapon_*),
  łowienie (19 klatek) i ścinanie (9 klatek, komórka 192×144, stopy 96,100) w stroju klasy, z pustymi plecami.
Wynik: build_tmp/racepack/*.png (paski klatek, po pliku na kierunek); składa je build.py.
użycie: .venv/bin/python tools/racepack/render_extra.py undead|orc|halfling [liczba procesów] [klasy po przecinku]"""
import math, multiprocessing as mp, os, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GEN = ROOT / 'art_source/rasy_klasy/generators'
OUT = ROOT / 'build_tmp/racepack'
RACE = sys.argv[1]
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None     # tylko te klasy (np. nowo odblokowane)
sys.path.insert(0, str(GEN / {'undead': 'split/und', 'orc': 'split/orc', 'halfling': 'mino_engine'}[RACE]))
import numpy as np
from PIL import Image
import mino as M
from mino import Cap, Ell, nrm
import chop_mino as CM

M.PAL.setdefault('dust', [(206, 192, 168), (176, 160, 136), (140, 126, 106), (108, 96, 82)])
DIRS = M.DIRS
yaw_of = lambda dn: math.radians(45 * DIRS.index(dn))
save = lambda frames, name: Image.fromarray(np.concatenate(frames, 1) if isinstance(frames, list) else frames).save(OUT / name)


def layer(full, base):
    """nakładka broni: piksele, które zmienia"""
    d = np.any(full != base, 2); out = np.zeros_like(full); out[d] = full[d]
    return out


def actions(UA, name, race, cls, g, dn):
    fr, _ = UA.fishing_frames(name, dn)
    save(fr, f'{race}_{cls}_{g}_{dn}_fishing.png')
    save(UA.chop_frames(name, dn), f'{race}_{cls}_{g}_{dn}_chop.png')


if RACE == 'undead':
    import undead_actions as UA
    import sig_undead as SU
    import undead_signs as S
    M.PAL.update({'ustaff': [(112, 96, 84), (84, 70, 62), (60, 50, 46), (42, 34, 32)], 'uorb': [(214, 255, 226), (140, 236, 176), (72, 176, 124), (36, 110, 84)]})
    NAMES = {n[1]: n for n in SU.NAMES}

    def staff(g, d, idle):
        g = np.array(g, float)
        d = nrm((-0.06, 0.1, 1)) if idle else nrm(d)
        lo, hi = (max(2.0, (g[2] - 0.8) / d[2]), max(14.0, 46 - g[2])) if idle else (12.0, 22.0)
        G = S.SIGN_GRP + 5
        e = g + d * hi
        side = nrm(np.cross(d, [0, 1.0, 0.2]))
        w = [Cap(g - d * lo, e, 0.95, 'ustaff', G), Ell(e + d * 3.0, (2.3, 2.3, 2.5), 'uorb', G)]
        for sg in (1, -1):                                        # kościany pazur trzymający kulę
            w += M.chain([e, e + side * sg * 2.6 + d * 1.6, e + side * sg * 2.4 + d * 4.6], [0.8, 0.55], 'bone', G)
        return w

    def task(a):
        cls, g, dn = a
        nm, _, fem, base_build, poses, base, wk, wr = NAMES[g]
        yaw = yaw_of(dn)
        signed = SU.builder(base_build, fem, cls)
        UA.SPECS[nm]['build'] = signed
        actions(UA, nm, 'undead', cls, g, dn)
        if cls != 'wizard':
            return a
        CM.set_cell(82, 93, 41, 82)

        def armed(P=None):
            P = dict(P or {}); pr, st = signed(P)
            w = P.get(wk) or dict(grip=wr[0], d=wr[1])
            d = np.array(w['d'], float)
            # stanie, chód i skok: laska pionowo; cios, cios z góry i siad: wzdłuż broni z paczki
            idle = P.get('Lh') is None or np.allclose(d, wr[1])
            return pr + staff(w['grip'], d, idle), st
        sg = SU.sheet(signed, poses, base, wk, wr, yaw)
        save(layer(SU.sheet(armed, poses, base, wk, wr, yaw), sg), f'undead_staff_{g}_{dn}.png')
        return a
    TASKS = [(c, g, d) for c in ('warrior', 'wizard', 'darkknight') for g in ('male', 'female') for d in DIRS]

elif RACE == 'orc':
    import orc_actions as OA
    import orc_full as F
    import orc_signs as S
    import sig_orc as SO
    import shoot_orc as SH
    UA = OA.UA
    BASE = {n: o['build'] for n, o in OA.ORC.items()}

    def task(a):
        cls, g, dn = a
        name = 'ork' if g == 'male' else 'orczyca'; fem = g == 'female'; o = OA.ORC[name]; kk = o['k']; fn = S.CLASS_SIGN['shamanA' if cls == 'shaman' else cls]   # szaman z paczki: długa szata (shamanA)

        def signed(P=None):
            pr, st = BASE[name](dict(P or {}))
            pr = [p for p in pr if p.grp != 9]
            fn(pr, fem, P or {})
            return pr, st
        o['build'] = signed
        UA.scaled = lambda p: (p[0] * kk, p[1] * kk, p[2] * kk)
        actions(UA, name, 'orc', cls, g, dn)
        if cls != 'hunter':
            return a
        F.set_cell()
        _, build, s, poses = next(x for x in F.SETS if x[0] == name)
        sign = lambda pr, P: fn(pr, fem, P)

        def armed(pr, P):
            fn(pr, fem, P)
            lh = P.get('Lh') if name == 'ork' or 'axesL' not in P else P['axesL'][0]
            lh = np.array(lh if lh is not None else (13.5, 4, 14.5), float)
            low = lh[2] < 11                                       # siad i uderzenie w ziemię: łuk na ukos
            w = SH.bow(lh + np.array([0, 0, 1.5]), lh, 0.0, False, 1.6 if low else 0.35, fem)
            for p in w:
                p.grp = S.SIGN_GRP + 5
            pr.extend(w)
        yaw = yaw_of(dn)
        sg = np.concatenate([SO.make(build, s, P, yaw, sign) for P in poses], 1)
        full = np.concatenate([SO.make(build, s, P, yaw, armed) for P in poses], 1)
        save(layer(full, sg), f'orc_bow_{g}_{dn}.png')
        return a
    TASKS = [(c, g, d) for c in ('warrior', 'hunter') for g in ('male', 'female') for d in DIRS]

else:
    import undead_actions as UA
    import halfling_anim as A
    import halfling_b as B
    import halfling_hero as H
    CLS = [None]
    KW = (0.62, 0.66, 0.64)

    def body(name, pose):
        """poza w układzie świata → halfling (dłonie generatora są względem miednicy)"""
        fem = name == 'niziolka'; k = K[fem]; P = {}
        for f in ('lean', 'twist', 'head_pitch'):
            if f in pose: P[f] = pose[f]
        P['pel'] = tuple(np.array(pose['pel'], float) / k)
        for f in ('Lf', 'Rf'):
            x, y, _ = pose[f]; P[f] = (x * 0.6 / k, y * 0.6 / k, 2.0)
        T, Rt, _, _ = H.frames({**H.DEFAULT, **P})
        for f in ('Lh', 'Rh'):
            P[f] = tuple(Rt.T @ (np.array(pose[f], float) / k - T((0, 0, 0))))
        pr, st = B._build_raw(P, fem, CLS[0])
        return B._scale(pr, st, k)

    def render(pr, st, yaw):
        return H.draw(pr, st, yaw), M.render.last_depth
    CM.set_cell(82, 93, 41, 82)
    K = {f: A.k_for(f) for f in (False, True)}
    UA.body = body; UA.render = render
    UA.scaled = lambda p: (p[0] * KW[0], p[1] * KW[1], p[2] * KW[2])
    UA.SPECS = {n: dict(pz=H.DEFAULT['pel'][2] * K[f]) for n, f in A.NAMES}

    def task(a):
        cls, g, dn = a
        CLS[0] = cls
        actions(UA, 'niziolka' if g == 'female' else 'niziolek', 'halfling', cls, g, dn)
        return a
    TASKS = [(c, g, d) for c in ('wizard', 'healer') for g in ('male', 'female') for d in DIRS]

if ONLY:
    TASKS = [(c, g, d) for c in ONLY for g in ('male', 'female') for d in DIRS]
GENDER = sys.argv[4] if len(sys.argv) > 4 else None    # tylko jedna płeć (male / female)
if GENDER:
    TASKS = [t for t in TASKS if t[1] == GENDER]

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    if (int(sys.argv[2]) if len(sys.argv) > 2 else 3) == 0:   # 0 – bez puli procesów (ork: pula przy fork zawiesza się na starcie)
        for i, a in enumerate(map(task, TASKS)):
            print(RACE, i + 1, '/', len(TASKS), a, flush=True)
        sys.exit(0)
    with mp.get_context('fork').Pool(int(sys.argv[2]) if len(sys.argv) > 2 else 3) as pool:
        for i, a in enumerate(pool.imap_unordered(task, TASKS)):
            print(RACE, i + 1, '/', len(TASKS), a, flush=True)
