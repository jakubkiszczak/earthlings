"""Koń i kucyk (wierzchowce) – ten sam silnik, skala i światło co postacie z paczki (tools/minotaur/mino.py).
Rysowane w dwóch warstwach, żeby jeździec siedział między nimi:
  <kind>_back.png   to, co za jeźdźcem (dalszy bok, w widoku z tyłu szyja i głowa)
  <kind>_front.png  to, co przed jeźdźcem (bliższy bok, szyja w widoku z przodu)
  <kind>_legs.png   nogi jeźdźca w strzemionach – 8 kierunków × rasy LEG[kind], kolory markerowe (spodnie, but) podmienia gra
wiersze – 8 kierunków (S, SE, E, NE, N, NW, W, SW), kolumny – klatki FR; mount.json – komórka, kotwica, siodło i jego ruch w klatkach.
Wynik: assets/art/mounts/. Uruchomienie: .venv/bin/python tools/mount/horse.py [horse|pony]   (bez argumentu – oba i json)"""
import json, math, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/minotaur'))
import numpy as np
from PIL import Image
import mino as M
from mino import Cap, Ell, Rx, Rz

OUT = ROOT / 'assets/art/mounts'
CW, CH, AX, AY = 150, 140, 75, 112


def near(cls, bounds):
    """promienie liczone tylko w prostokącie bryły na ekranie (wynik bez zmian)"""
    full = cls.hit

    def hit(s, O, D):
        c, r = bounds(s)
        i = np.flatnonzero((np.abs(O @ M.R_ - c @ M.R_) < r) & (np.abs(O @ M.U_ - c @ M.U_) < r))
        t, n = np.full(len(O), np.inf), np.zeros((len(O), 3))
        if len(i): t[i], n[i] = full(s, O[i], D[i])
        return t, n
    cls.hit = hit


near(Ell, lambda s: (s.c, s.r.max() + 1))
near(Cap, lambda s: ((s.a + s.b) / 2, np.linalg.norm(s.b - s.a) / 2 + s.r + 1))
M.CW, M.CH, M.AX, M.AY = CW, CH, AX, AY
yy, xx = np.mgrid[0:CH, 0:CW]
sx, su = (xx + 0.5 - AX).ravel(), (AY - yy - 0.5).ravel()
M.O_ = sx[:, None] * M.R_ + su[:, None] * M.U_ - 300 * M.F_
M.D_ = np.repeat(M.F_[None], len(sx), 0)

COAT = {
    'horse': dict(coat=[(158, 96, 56), (124, 70, 42), (90, 48, 32), (60, 32, 26)], hair=[(66, 48, 44), (46, 34, 34), (32, 24, 28), (22, 16, 20)],
                  sock=[(232, 222, 204), (196, 182, 164), (150, 136, 124), (108, 96, 92)], pad=[(166, 48, 46), (128, 34, 38), (92, 24, 32), (64, 18, 26)]),
    'pony': dict(coat=[(206, 172, 122), (172, 136, 90), (130, 98, 66), (92, 68, 50)], hair=[(236, 224, 196), (204, 186, 152), (160, 140, 112), (116, 98, 82)],
                 sock=[(236, 226, 208), (200, 186, 168), (154, 140, 128), (112, 100, 96)], pad=[(66, 112, 84), (46, 84, 66), (32, 60, 52), (24, 42, 40)]),
}
M.PAL['tack'] = [(110, 70, 48), (82, 50, 36), (58, 36, 30), (40, 26, 24)]
M.PAL['breech'] = [(116, 98, 78), (90, 74, 60), (66, 54, 46), (46, 38, 34)]
M.PAL['boot'] = [(86, 60, 46), (64, 44, 36), (46, 32, 28), (32, 24, 22)]
M.PAL['iron'] = [(206, 212, 222), (156, 164, 180), (108, 114, 132), (76, 80, 98)]
# proporcje: długość tułowia, szerokość, wysokość grzbietu, noga, szyja, głowa, grubość nóg, siodło nad ziemią
DIM = {"horse": dict(L=17.4, W=10.2, Z=37.5, neck=1.08, head=1.1, leg=1.0), "pony": dict(L=12.4, W=9.0, Z=24.5, neck=0.8, head=0.9, leg=1.0)}
M.PAL['bone'] = [(232, 224, 200), (196, 184, 156), (148, 134, 114), (104, 92, 82)]
M.PAL['claw'] = [(92, 86, 96), (66, 60, 72), (46, 42, 52), (30, 28, 36)]
# nogi jeźdźca – każda rasa własne (rider_leg): udo, łydka, grubość
LEG = {'horse': dict(human=(7.8, 7.0, 3.0), elf=(8.6, 8.2, 2.5), dwarf=(5.8, 4.8, 3.7), undead=(7.8, 7.2, 2.5), orc=(9.0, 7.4, 4.6), minotaur=(9.6, 6.2, 5.0)), 'pony': dict(halfling=(6.0, 5.0, 2.4))}
LC = 64                                            # komórka nóg, siodło w środku
# klatki: 2 × postój, 6 × kłus (jazda), 6 × galop (umiejętność)
FR = [('idle', 0), ('idle', 1)] + [('trot', k) for k in range(6)] + [('run', k) for k in range(6)]


def gait(kind, mode, k):
    """stopy (przód L/P, tył L/P): przesunięcie y i uniesienie; ruch tułowia (bob, pochylenie), głowy i ogona"""
    s = 1.0 if kind == 'horse' else 0.72
    if mode == 'idle': return [(0, 0)] * 4, 0.0, 0.0, -0.6 * k, 0.15 * k
    p = k / 6
    off = (0.0, 0.5, 0.5, 0.0) if mode == 'trot' else (0.42, 0.56, 0.0, 0.14)
    amp, lift, duty = (8.0, 6.5, 0.5) if mode == 'trot' else (14.5, 9.0, 0.38)
    feet = []
    for o in off:
        q = (p + o) % 1
        if q < duty: feet.append((amp * (1 - 2 * q / duty) * s, 0.0))
        else:
            r = (q - duty) / (1 - duty); feet.append((-amp * math.cos(math.pi * r) * s, lift * math.sin(math.pi * r) * s))
    if mode == 'trot': return feet, 1.2 * abs(math.sin(2 * math.pi * p)) * s, 0.0, 0.8 * math.sin(4 * math.pi * p), 0.25 + 0.1 * math.sin(2 * math.pi * p)
    return feet, (1.4 + 1.8 * math.sin(2 * math.pi * (p + 0.3))) * s, 0.075 * math.sin(2 * math.pi * (p + 0.05)), 2.0 * math.sin(2 * math.pi * p), 0.85 + 0.12 * math.sin(2 * math.pi * p)


def rider_leg(race, x, hip, R, th, sh, r):
    """jedna noga w strzemieniu; breech – spodnie (u minotaura futro) i boot – but w kolorach postaci, reszta w stałych barwach"""
    nm = lambda *v: np.array(v, float) / np.linalg.norm(v)
    at = lambda p, *v: p + R @ np.array(v, float)
    kn = hip + R @ nm(x * 0.66, 0.52, -0.54) * th
    P = lambda a, b, t: a * (1 - t) + b * t
    if race == 'minotaur':
        # noga byka: potężne udo, staw skokowy cofnięty, cienka pęcina z kępą futra i rozdwojona racica
        ho = kn + R @ nm(x * 0.16, -0.78, -0.62) * sh; an = ho + R @ nm(x * 0.12, 0.42, -0.90) * sh * 1.05
        return [Cap(hip, kn, r, 'breech', 20), Ell(P(hip, kn, 0.7), (r * 1.08, r * 1.15, r * 1.1), 'breech', 20, R), Cap(kn, ho, r * 0.66, 'breech', 20), Ell(ho, (r * 0.62,) * 3, 'breech', 20),
                Cap(ho, an, r * 0.46, 'breech', 21), Ell(at(an, 0, -0.4, 0.4), (r * 0.72, r * 0.78, r * 0.55), 'breech', 21, R)] + [
                Ell(at(an, s * r * 0.34, r * 0.34, -r * 0.62), (r * 0.36, r * 0.72, r * 0.5), 'claw', 23 + i, R) for i, s in enumerate((-1, 1))]
    an = kn + R @ nm(x * 0.26, -0.30, -0.92) * sh
    foot = (r * 0.9, r * 1.5, r * 0.75)
    G = [Cap(hip, kn, r, 'breech', 20)]
    if race == 'elf':        # smukła, wysoki but z wywinięciem pod kolanem i wydłużonym noskiem
        G += [Cap(kn, P(kn, an, 0.2), r * 0.95, 'breech', 20), Cap(P(kn, an, 0.2), an, r * 0.84, 'boot', 21), Ell(P(kn, an, 0.22), (r * 1.16, r * 1.16, r * 0.5), 'boot', 24, R),
              Ell(at(an, 0, r * 0.8, -r * 0.35), (r * 0.8, r * 1.55, r * 0.66), 'boot', 21, R), Cap(at(an, 0, r * 1.9, -r * 0.35), at(an, 0, r * 2.7, 0), r * 0.32, 'boot', 21)]
    elif race == 'dwarf':    # krótka i gruba, ciężki but z okutym noskiem
        G += [Cap(kn, P(kn, an, 0.4), r * 0.98, 'breech', 20), Cap(P(kn, an, 0.45), an, r * 1.0, 'boot', 21), Ell(P(kn, an, 0.42), (r * 1.14, r * 1.14, r * 0.42), 'boot', 24, R),
              Ell(at(an, 0, r * 0.55, -r * 0.35), (r * 1.05, r * 1.4, r * 0.8), 'boot', 21, R), Ell(at(an, 0, r * 1.45, -r * 0.4), (r * 0.8, r * 0.62, r * 0.6), 'iron', 25, R)]
    elif race == 'undead':   # postrzępiona nogawka do pół łydki, goła kość i but
        G += [Cap(kn, P(kn, an, 0.3), r * 1.02, 'breech', 20), Ell(at(P(kn, an, 0.42), x * 0.5, 0.6, 0), (r * 0.55, r * 0.6, r * 0.9), 'breech', 20, R), Cap(P(kn, an, 0.3), an, r * 0.5, 'bone', 24),
              Ell(P(kn, an, 0.86), (r * 0.66,) * 3, 'bone', 24), Ell(at(an, 0, r * 0.7, -r * 0.4), (r * 0.86, r * 1.4, r * 0.7), 'boot', 21, R)]
    elif race == 'orc':      # masywne udo, but z szerokim futrzanym mankietem i pazury
        G += [Cap(kn, P(kn, an, 0.4), r * 0.9, 'breech', 20), Cap(P(kn, an, 0.4), an, r * 0.86, 'boot', 21), Ell(P(kn, an, 0.4), (r * 1.08, r * 1.08, r * 0.44), 'hoof', 24, R), Ell(at(an, 0, r * 0.6, -r * 0.35), (r * 0.98, r * 1.3, r * 0.72), 'boot', 21, R)]
        G += [Ell(at(an, s * r * 0.5, r * 1.75, -r * 0.5), (r * 0.24, r * 0.34, r * 0.26), 'bone', 25, R) for s in (-1, 0, 1)]
    elif race == 'halfling': # krótka nogawka i niski trzewik
        G += [Cap(kn, P(kn, an, 0.75), r * 0.92, 'breech', 20), Cap(P(kn, an, 0.72), an, r * 0.86, 'boot', 21), Ell(at(an, 0, r * 0.7, -r * 0.35), (r * 0.95, r * 1.45, r * 0.8), 'boot', 21, R)]
    else:                    # człowiek: but do połowy łydki
        G += [Cap(kn, P(kn, an, 0.55), r * 0.92, 'breech', 20), Cap(P(kn, an, 0.4), an, r * 0.94, 'boot', 21), Ell(at(an, 0, r * 0.75, -r * 0.35), foot, 'boot', 21, R)]
    return G + [Cap(at(an, -r, r * 0.6, -r * 1.05), at(an, r, r * 0.6, -r * 1.05), 0.7, 'iron', 22), Cap(at(an, x * r, r * 0.4, -r * 0.9), at(an, x * r, r * 0.2, r * 1.1), 0.5, 'iron', 22)]


def build(kind, mode, k, legs=None):
    """bryły konia (y – do przodu) i nogi jeźdźca; siodło (0, 0, seat)"""
    D = DIM[kind]; L, W, Z, nk, hd = D['L'], D['W'], D['Z'], D['neck'], D['head']; q = W / 9.4 if kind == 'horse' else 0.86
    feet, bob, tilt, nod, tail = gait(kind, mode, k)
    R = Rx(tilt); c0 = np.array([0, 0, Z + bob])
    T = lambda x, y, z: c0 + R @ np.array([x, y, z], float)
    H, G = [], []
    E = lambda c, r, m='coat', g=1, Rm=R: H.append(Ell(c, r, m, g, Rm))
    # tułów: beczka, zad, pierś, kłąb
    E(T(0, 0, 0), (W, L * 0.98, W * 0.98)); E(T(0, -L * 0.72, 1.0), (W * 0.98, L * 0.52, W * 0.98)); E(T(0, L * 0.70, 0.6), (W * 0.88, L * 0.46, W * 1.02))
    E(T(0, L * 0.45, W * 0.62), (W * 0.5, L * 0.36, W * 0.52))
    # szyja, głowa, uszy
    a, b = T(0, L * 0.86, W * 0.40), T(0, L * 1.32 + 2 * nk, W * 0.6 + 14.5 * nk + nod * 0.5)
    if mode == 'run': b = b + np.array([0, 3.2 * nk, -3.6 * nk])
    for t in np.linspace(0, 1, 7): H.append(Ell(a + (b - a) * t, ((6.4 - 2.4 * t) * q, (7.6 - 2.9 * t) * q, (7.6 - 2.9 * t) * q), 'coat', 2))
    Rh = R @ Rx(-0.86 + (0.22 if mode == 'run' else 0) + nod * 0.03)
    h = b + np.array([0, 1.6, 1.6]) * hd; Hf = lambda x, y, z: h + Rh @ (np.array([x, y, z], float) * hd)
    E(h, np.array((3.9, 4.9, 4.4)) * hd, 'coat', 3, Rh); E(Hf(0, 5.6, -0.6), np.array((3.0, 5.8, 3.1)) * hd, 'coat', 3, Rh); E(Hf(0, 10.4, -0.9), np.array((2.7, 2.7, 2.7)) * hd, 'sock' if kind == 'horse' else 'hoof', 3, Rh)
    E(Hf(0, 5.4, 1.5), np.array((1.3, 6.2, 1.4)) * hd, 'sock', 3, Rh)                      # łysina
    for x in (1, -1): H.append(Cap(Hf(x * 2.2, -2.2, 3.4), Hf(x * 2.7, -3.2, 7.6), 1.25 * hd, 'coat', 3)); E(Hf(x * 3.3, 2.5, 1.0), np.array((0.95, 1.1, 1.1)) * hd, 'hoof', 3, Rh)
    # grzywa i grzywka
    up = np.cross((b - a) / np.linalg.norm(b - a), [1, 0, 0]); up = up if up[2] > 0 else -up
    for t in np.linspace(0.02, 1.0, 8): H.append(Ell(a + (b - a) * t + up * (6.6 - 2.7 * t) * q + np.array([0, 0, -0.6]), (2.2 * q, 3.1 * q, 3.3 * q), 'hair', 4))
    E(Hf(0, 0.6, 4.2), np.array((2.1, 3.2, 1.6)) * hd, 'hair', 4, Rh)
    # ogon
    t0 = T(0, -L * 1.2, W * 0.55); sw = tail
    H += M.chain([t0, t0 + np.array([0, -4.2 - 3 * sw, 0.8 + 2 * sw]) * q, t0 + np.array([0.4, -6.2 - 7 * sw, -8 + 7 * sw]) * q, t0 + np.array([0.8, -6 - 11 * sw, -17 + 11 * sw]) * q], [1.9 * q, 2.7 * q, 2.3 * q], 'hair', 5)
    # nogi: bark/biodro – staw – pęcina – kopyto
    for i, (fy, fz) in enumerate(feet):
        s, fr = (1, -1)[i % 2], i < 2
        top = T(s * W * 0.56, L * (0.72 if fr else -0.80), -W * 0.35)
        ft = np.array([s * W * 0.52, L * (0.74 if fr else -0.92) + fy, 3.4 * q + fz])
        l = (top[2] - 3.4 * q) * 0.53
        kn, ft = M.ik(top, ft, l, l, (0, 1, 0) if fr else (0, -1, 0))
        g = 6 + i
        E(top + np.array([0, 0, -0.5]), (3.8 * q, 5.0 * q if fr else 6.2 * q, 6.2 * q), 'coat', 1)
        H += [Cap(top, kn, (3.0 if fr else 3.5) * q, 'coat', g), Cap(kn, ft + np.array([0, 0, 1.5 * q]), 2.15 * q, 'coat', g), Cap(kn * 0.35 + ft * 0.65, ft, 2.25 * q, 'sock', g)]
        H.append(Ell(ft + np.array([0, 0.9, -1.4 * q]), (2.6 * q, 3.2 * q, 2.1 * q), 'hoof', g))
    # czaprak, siodło, popręg, ogłowie
    E(T(0, -0.4, 0.5), (W * 1.05, 7.6 * q, W * 1.0), 'pad', 10)
    E(T(0, 0, W * 0.95), (4.8 * q, 6.4 * q, 2.0 * q), 'tack', 11); E(T(0, -5.4 * q, W * 1.05), (4.2 * q, 1.7 * q, 2.6 * q), 'tack', 11); E(T(0, 5.2 * q, W * 1.05), (2.0 * q, 1.5 * q, 2.6 * q), 'tack', 11)
    for x in (1, -1):
        H.append(Cap(Hf(x * 3.4, 6.6, 1.2), Hf(x * 3.6, -0.8, -1.0), 0.6, 'tack', 3))
        H.append(Cap(Hf(x * 3.0, 8.0, -1.6), T(x * 3.4, 6.5 * q, W * 1.3), 0.55, 'tack', 12))       # wodze
    E(Hf(0, 6.8, -0.4), np.array((3.35, 0.9, 3.5)) * hd, 'tack', 3, Rh)
    # nogi jeźdźca: krótkie jak u samych postaci – udo leży na siodle, łydka przy boku konia, stopa w strzemieniu (minotaur – kopyta luzem)
    if legs:
        th, sh, r = LEG[kind][legs]
        for x in (1, -1):
            G += rider_leg(legs, x, T(x * W * 0.46, -0.6, W * 1.08), R, th, sh, r)
    return H, G, T(0, 0, W * 1.14)


def frame(kind, yaw, mode, k):
    H, G, seat = build(kind, mode, k)
    img = M.render(H, [], yaw); dep = M.render.last_depth.copy()
    w = Rz(-yaw) @ seat
    # przed jeźdźcem: bliżej kamery niż pionowa płaszczyzna przez siodło (jeździec to płaski sprite zwrócony do kamery)
    n = np.array([0, 1.0, 0]); O = M.O_.reshape(CH, CW, 3)
    plane = ((w - O) @ n) / (M.F_ @ n)
    fr = dep < plane - 0.2
    # kontur (piksele bez głębi) – do warstwy sąsiada
    ol = (img[..., 3] > 0) & ~np.isfinite(dep)
    ad = np.zeros_like(fr)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)): ad |= np.roll(fr, (dy, dx), (0, 1))
    fr |= ol & ad
    f, b = img.copy(), img.copy(); f[~fr] = 0; b[fr] = 0
    return b, f, (round(float(w @ M.R_), 1), round(float(-(w @ M.U_)), 1))


def legs(kind, size, yaw):
    """widoczne nogi jeźdźca (różnica między koniem z nogami i bez); siodło w środku komórki LC × LC"""
    H, _, _ = build(kind, 'idle', 0); H2, G, seat = build(kind, 'idle', 0, size)
    a = M.render(H, [], yaw); b = M.render(H2 + G, [], yaw)
    b[(a == b).all(-1)] = 0
    w = Rz(-yaw) @ seat; x, y = AX + round(float(w @ M.R_)), AY + round(float(-(w @ M.U_)))
    return b[y - LC // 2:y + LC // 2, x - LC // 2:x + LC // 2]


def main(kinds):
    OUT.mkdir(parents=True, exist_ok=True)
    only = 'legs' in kinds                            # same nogi (koń bez zmian)
    kinds = [k for k in kinds if k != 'legs'] or ['horse', 'pony']
    for kind in kinds:
        for m, c in COAT[kind].items(): M.PAL[m] = c
        meta = dict(cell=[CW, CH], anchor=[AX, AY], frames=[f'{a}{b}' for a, b in FR], seat=[])
        B, F = np.zeros((CH * 8, CW * len(FR), 4), np.uint8), np.zeros((CH * 8, CW * len(FR), 4), np.uint8)
        for d in range(0 if only else 8):
            row = []
            for i, (mode, k) in enumerate(FR):
                b, f, s = frame(kind, math.radians(45 * d), mode, k); row.append(s)
                B[d * CH:d * CH + CH, i * CW:i * CW + CW] = b; F[d * CH:d * CH + CH, i * CW:i * CW + CW] = f
            meta['seat'].append(row)
        G = np.zeros((LC * len(LEG[kind]), LC * 8, 4), np.uint8)
        for i, z in enumerate(LEG[kind]):
            for d in range(8): G[i * LC:i * LC + LC, d * LC:d * LC + LC] = legs(kind, z, math.radians(45 * d))
        meta['legs'] = dict(cell=LC, sizes=list(LEG[kind]), pants=M.PAL['breech'], boot=M.PAL['boot'])
        if only: meta['seat'] = json.load(open(OUT / f'{kind}.json'))['seat']
        for n, a in (('legs', G),) if only else (('legs', G), ('back', B), ('front', F)): Image.fromarray(a).save(OUT / f'{kind}_{n}.png', optimize=True)
        json.dump(meta, open(OUT / f'{kind}.json', 'w'))
        print(kind, meta['seat'][0][:3], flush=True)


if __name__ == '__main__': main(sys.argv[1:] or ['horse', 'pony'])
