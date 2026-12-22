"""Walle – dowódca straży: ork (generator autora, art_source/rasy_klasy/generators/split/orc) w zbroi strażników miasta:
kolczuga, niebieski tabard ze złotym krzyżem, stalowe naramienniki ze złotym obrębem, owalna niebieska tarcza i włócznia
(barwy z arkusza npc_straznik). Bez hełmu – widać orkową twarz, irokeza i kły.
→ assets/art/npc/npc_walle_<DIR>.png (8 klatek: stanie 0–1, chód 2–5, cios 6–7; komórka 120×128, stopy 60,112) + npc_walle.json
użycie: .venv/bin/python tools/orc_guard.py [podgląd.png]"""
import json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'art_source/rasy_klasy/generators/split/orc'))
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, nrm, Rx, Rz
import orc as O
import orc_full as F
import chop_mino as CM

CELL = (120, 128, 60, 112)
OUT = ROOT / 'assets/art/npc'
M.PAL.update({
    'mail':  [(176, 180, 192), (132, 136, 150), (94, 96, 112), (64, 66, 80)],
    'maild': [(104, 104, 118), (78, 78, 92), (56, 56, 70), (40, 40, 52)],
    'blue':  [(92, 136, 224), (58, 96, 190), (42, 68, 144), (30, 48, 104)],
    'trim':  [(250, 214, 104), (222, 174, 62), (168, 124, 42), (120, 86, 32)],
    'boot':  [(158, 78, 48), (124, 58, 36), (90, 42, 28), (62, 30, 22)],
})
# materiały stroju zdejmowane z orka (skórzane szelki, futra, kilt)
DROP = {(1, 'leather'), (1, 'steel'), (1, 'tusk'), (7, 'leather'), (7, 'pants'), (7, 'pelt'), (5, 'pelt'), (5, 'tusk'), (10, 'leather'), (9, None)}


def cross(pr, c, side, up, out, s, grp):
    """złoty krzyż na powierzchni: ramię pionowe i poziome (cienkie walce)"""
    c = c + out * 0.2
    pr.append(Cap(c - up * 2.9 * s, c + up * 2.6 * s, 0.75 * s, 'trim', grp))
    pr.append(Cap(c + up * 0.5 * s - side * 2.1 * s, c + up * 0.5 * s + side * 2.1 * s, 0.75 * s, 'trim', grp))


def build(P):
    pr0, st = O.build(P)
    D = dict(O.DEFAULT); D.update(P)
    pel = np.array(D['pel'], float); Rt = Rz(math.radians(D['twist'])) @ Rx(-math.radians(D['lean']))
    T = lambda p: pel + Rt @ np.asarray(p, float)
    pr = []
    for p in pr0:
        if (p.grp, p.mat) in DROP or p.grp == 9: continue
        if p.grp in (5, 10): p.mat = {'orc': 'mail', 'leather': 'boot'}.get(p.mat, p.mat)       # rękawy kolczugi, dłonie zielone
        elif p.grp == 1: p.mat = 'mail'
        elif p.grp in (6, 8): p.mat = {'pants': 'maild', 'leather': 'boot', 'pelt': 'boot'}.get(p.mat, p.mat)
        pr.append(p)
    # tabard: przód i tył, złote obszycie u dołu i na ramionach, krzyż na piersi, pas
    pr.append(Ell(T((0, 0.7, 10.4)), (10.0, 8.6, 9.6), 'blue', 1, Rt))
    for sx in (1, -1):
        pr += M.chain([T((sx * 6.6, 5.6, 17.2)), T((sx * 7.2, 7.0, 11.0)), T((sx * 6.8, 6.8, 4.0))], [0.75, 0.75], 'trim', 1)
        pr += M.chain([T((sx * 6.6, -5.0, 17.2)), T((sx * 7.2, -6.0, 11.0)), T((sx * 6.8, -5.8, 4.0))], [0.75, 0.75], 'trim', 1)
    cross(pr, T((0, 9.0, 11.8)), Rt[:, 0], Rt[:, 2], Rt[:, 1], 1.15, 1)
    pr.append(Ell(T((0, 0.4, 1.8)), (9.8, 7.8, 1.7), 'boot', 1, Rt))
    pr.append(Ell(T((0, 8.2, 1.9)), (1.7, 0.8, 1.6), 'trim', 1, Rt))
    pr.append(Ell(T((0, 0.2, -2.6)), (9.4, 7.0, 4.4), 'maild', 7, Rt))                          # spódnica kolczugi
    for y, r in ((6.6, 1), (-6.2, -1)):
        pr.append(Ell(T((0, y, -3.0)), (4.6, 1.2, 5.0), 'blue', 7, Rt @ Rx(0.12 * r)))
        pr.append(Cap(T((-3.4, y + 0.7 * r, -7.0)), T((3.4, y + 0.7 * r, -7.0)), 0.7, 'trim', 7))
    # naramienniki
    for sx, g in ((1, 5), (-1, 10)):
        sh = T((sx * 11.4, 0, 14.4))
        pr.append(Ell(sh + Rt @ np.array([sx * 0.4, 0, 1.6]), (5.2, 5.4, 4.0), 'steel', g, Rt))
        pr.append(Ell(sh + Rt @ np.array([sx * 0.5, 0, 0.0]), (5.5, 5.7, 1.1), 'trim', g, Rt))
    # włócznia w prawej dłoni
    c = D['cleaver']; gr = np.array(c['grip'], float); d = nrm(c['d']); lo, hi = D.get('span', (13.5, 33.0))
    pr.append(Cap(gr - lo * d, gr + hi * d, 1.0, 'wood', 9))
    pr.append(Cap(gr + (hi - 0.6) * d, gr + (hi + 1.4) * d, 1.5, 'trim', 9))
    B = M.frame_from(d, (1, 0.2, 0))
    pr.append(Ell(gr + (hi + 5.4) * d, (2.3, 5.0, 1.0), 'steel', 9, B)); pr.append(Ell(gr + (hi + 5.8) * d, (0.8, 4.6, 1.2), 'edge', 9, B))
    # tarcza na lewym przedramieniu: owal ze złotym obrębem i krzyżem
    lh = np.array(D['Lh'], float); n = nrm(D.get('sn', (0.42, 0.9, 0.06))); up = nrm(np.array([0, 0, 1.0]) - n * n[2]); sd = np.cross(up, n)
    R = np.stack([sd, n, up], 1); cc = lh + n * 3.6
    pr.append(Ell(cc - n * 0.5, (7.9, 1.2, 10.0), 'trim', 11, R)); pr.append(Ell(cc, (6.9, 1.5, 9.0), 'blue', 11, R))
    pr.append(Ell(cc - n * 1.0, (7.2, 1.2, 9.3), 'wood', 11, R))
    cross(pr, cc + n * 1.5, sd, up, n, 1.75, 11)
    return pr, st


def poses():
    sp = lambda g, d=(-0.02, 0.05, 1): dict(grip=g, d=d)
    out = []
    for i, P in enumerate(F.MALE[:8]):
        P = dict(P); y, z = {0: (4, 15), 1: (4, 14.6), 2: (6.5, 15), 3: (4.2, 15.6), 4: (2, 15), 5: (4.2, 15.6)}.get(i, (0, 0))
        P['Lh'] = (12.5, 6.0 + (P.get('Lh', (0, 4, 0))[1] - 4) * 0.4, P.get('Lh', (0, 0, 14.5))[2] + 0.5)
        if i < 6: P['cleaver'] = sp((-14.5, y, z)); P['span'] = (z - 1.0, 33.0)
        out.append(P)
    out[6].update(Lh=(11, 8, 17), cleaver=sp((-13, -5, 21), (0.12, 0.96, 0.05)), span=(15, 17))    # zamach: włócznia cofnięta
    out[7].update(Lh=(13, 3, 16), cleaver=sp((-8, 13, 19), (0.14, 0.97, -0.10)), span=(15, 17))    # pchnięcie
    return out


def main():
    CM.set_cell(*CELL)
    pv = sys.argv[1] if len(sys.argv) > 1 else None
    rows = []
    for i, dn in enumerate(F.DIRS):
        fr = []
        for P in poses():
            pr, st = build(P); pr, st = O.scale(pr, st, F.S_M); fr.append(O.draw(pr, st, math.radians(45 * i)))
        rows.append(np.concatenate(fr, 1))
    if pv:
        im = Image.fromarray(np.concatenate(rows, 0)); bg = Image.new('RGBA', im.size, (92, 130, 84, 255)); bg.alpha_composite(im)
        bg.save(pv); return
    for dn, r in zip(F.DIRS, rows): Image.fromarray(r).save(OUT / f'npc_walle_{dn}.png', optimize=True)
    json.dump({'cell': CELL[:2], 'feet_anchor': CELL[2:], 'animations': {'idle': [0, 1], 'walk': [2, 3, 4, 5], 'attack': [6, 7]}}, open(OUT / 'npc_walle.json', 'w'))


if __name__ == '__main__':
    main()
