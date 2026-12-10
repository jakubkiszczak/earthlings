"""Siege catapult (mangonel) unit - same character engine and cell as the spider (216x156, anchor 108,104)."""
import math, os, sys
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, Rx, Ry, Rz, nrm
import chop_mino as CM

M.GROUND_CLIP = True
M.PAL.update({
    'cwood':  [(184, 132, 80), (148, 102, 60), (112, 74, 44), (80, 52, 34)],
    'cwooddk': [(132, 90, 56), (104, 70, 44), (78, 52, 34), (56, 38, 28)],
    'iron':   [(150, 152, 164), (108, 110, 124), (76, 78, 92), (52, 54, 66)],
    'rope':   [(222, 196, 140), (190, 162, 108), (150, 124, 80), (110, 90, 60)],
    'stone':  [(176, 172, 166), (140, 136, 132), (106, 102, 100), (76, 74, 74)],
    'banner': [(214, 64, 54), (172, 42, 40), (126, 30, 32), (88, 22, 26)],
    'straw':  [(236, 206, 128), (206, 174, 96), (164, 134, 70), (122, 98, 52)],
})


class Box:
    def __init__(s, c, h, mat, grp, Rm=np.eye(3)):
        s.c, s.h, s.mat, s.grp, s.R = np.asarray(c, float), np.asarray(h, float), mat, grp, np.asarray(Rm, float)

    def xf(s, Mx, t):
        return Box(Mx @ s.c + t, s.h, s.mat, s.grp, Mx @ s.R)

    def hit(s, O, D):
        o = (O - s.c) @ s.R
        d = D @ s.R
        d = np.where(np.abs(d) < 1e-9, 1e-9, d)
        t1 = (-s.h - o) / d; t2 = (s.h - o) / d
        tn = np.minimum(t1, t2); tf = np.maximum(t1, t2)
        tmin = tn.max(1); tmax = tf.min(1)
        ok = tmax >= np.maximum(tmin, 0)
        t = np.where(ok, tmin, np.inf)
        ax = tn.argmax(1)
        nl = np.zeros_like(o)
        nl[np.arange(len(o)), ax] = -np.sign(d[np.arange(len(o)), ax])
        return t, nl @ s.R.T


def beam(a, b, w, h, mat, grp, side=None):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = nrm(b - a)
    if side is None:
        side = np.cross(d, [0, 0, 1.0])
        if np.linalg.norm(side) < 1e-6:
            side = np.array([1.0, 0, 0])
    R = M.frame_from(d, side)                       # axis0=side, axis1=d, axis2=up-ish
    return Box((a + b) / 2, (w / 2, np.linalg.norm(b - a) / 2, h / 2), mat, grp, R)


def flag(fl, ph, grp):
    w = math.sin(ph)
    return [Ell(fl + [0.6 * w, -3.6, -1.0], (0.5, 3.6, 2.2), 'banner', grp, Rx(-0.25) @ Rz(0.12 * w)),
            Ell(fl + [-0.9 * w, -7.2, -2.2 + 0.5 * math.cos(ph)], (0.5, 1.8, 1.4), 'banner', grp, Rx(-0.35) @ Rz(-0.25 * w))]


def wheel(c, r, grp, spin=0.0):
    c = np.asarray(c, float); pr = []
    sx = 1 if c[0] > 0 else -1
    pr.append(Ell(c, (1.3, r, r), 'iron', grp))                                   # iron tyre
    pr.append(Ell(c + np.array([sx * 0.4, 0, 0]), (1.6, r - 1.3, r - 1.3), 'cwooddk', grp))
    for k in range(4):                                                            # spokes (cross)
        a = spin + k * math.pi / 4
        e = np.array([0, math.cos(a), math.sin(a)]) * (r - 1.6)
        pr.append(beam(c - e + [sx * 1.1, 0, 0], c + e + [sx * 1.1, 0, 0], 1.0, 1.4, 'cwood', grp,
                       side=np.array([1.0, 0, 0])))
    pr.append(Ell(c + np.array([sx * 1.6, 0, 0]), (1.4, 2.2, 2.2), 'iron', grp))  # hub
    return pr


PUSH_X = (-11.0, 11.0)
SLOTS = [(x, -53.0) for x in PUSH_X]          # crew feet positions (units, local; +y = forward)


def catapult(P=None):
    P = P or {}
    arm_ang = math.radians(P.get('arm', 12))         # 12 = cocked (arm down at the back), 85 = hit the stop bar
    load = P.get('load', True)
    pr = []
    W = 11.0                                         # half-width between the rails
    # ---------------- chassis ----------------
    for sx in (1, -1):
        pr.append(beam((sx * W, -34, 11), (sx * W, 34, 11), 3.2, 3.6, 'cwood', 1))               # side rails
        for y in (-26, -6, 20):
            pr.append(beam((sx * (W + 0.2), y - 0.9, 11), (sx * (W + 0.2), y + 0.9, 11), 3.8, 4.2, 'iron', 2))  # iron bands
    for y in (-31, -14, 6, 29):
        pr.append(beam((-W, y, 11.2), (W, y, 11.2), 2.8, 3.0, 'cwooddk', 1))                     # cross beams
    pr.append(beam((-W + 2, 6, 13), (W - 2, -14, 13), 1.8, 1.6, 'cwooddk', 1))                  # diagonal brace
    # deck planks at the front for the crew
    for k in range(5):
        y = 22 + k * 2.2
        pr.append(beam((-W + 1.5, y, 13.1), (W - 1.5, y, 13.1), 1.9, 0.9, 'cwood' if k % 2 else 'cwooddk', 3))
    # wheels
    for sx in (1, -1):
        for y in (-22, 22):
            pr += wheel((sx * (W + 3.2), y, 9.0), 9.0, 4, spin=P.get('spin', 0.0) + (0.4 if y > 0 else 0))
        pr.append(Cap((sx * (W - 1), -22, 9), (sx * (W + 4.5), -22, 9), 1.0, 'iron', 4))
        pr.append(Cap((sx * (W - 1), 22, 9), (sx * (W + 4.5), 22, 9), 1.0, 'iron', 4))
    # ---------------- push bar at the back: 2 crew slots ----------------
    for sx in (1, -1):
        pr.append(beam((sx * W, -33, 12.5), (sx * W, -45, 17.5), 2.6, 2.6, 'cwood', 14, side=np.array([1.0, 0, 0])))
        pr.append(beam((sx * W, -40, 12.0), (sx * W, -36, 9.0), 1.6, 1.6, 'cwooddk', 14, side=np.array([1.0, 0, 0])))
    pr.append(beam((-20, -45.5, 17.5), (20, -45.5, 17.5), 2.6, 2.6, 'cwood', 14))
    for x in PUSH_X:
        pr.append(Cap((x - 2.4, -45.5, 17.5), (x + 2.4, -45.5, 17.5), 1.75, 'leather', 14))
    for sx in (1, -1):
        pr.append(Ell((sx * 20.4, -45.5, 17.5), (1.0, 1.7, 1.7), 'iron', 14))
    # ---------------- A-frame with the stop bar ----------------
    TOP = np.array([0, 13.0, 38.0])
    for sx in (1, -1):
        top = TOP + [sx * W, 0, 0]
        pr.append(beam((sx * W, 2, 12.5), top, 3.0, 3.0, 'cwood', 5, side=np.array([1.0, 0, 0])))
        pr.append(beam((sx * W, 26, 12.5), top, 3.0, 3.0, 'cwood', 5, side=np.array([1.0, 0, 0])))
        pr.append(beam((sx * W, 9, 24.5), (sx * W, 18.5, 24.5), 2.2, 2.2, 'cwooddk', 5))
        pr.append(Ell(top + [sx * 1.6, 0, 0], (0.9, 1.3, 1.3), 'iron', 5))
    pr.append(beam(TOP + [-W - 1.5, 0, 0], TOP + [W + 1.5, 0, 0], 3.4, 3.6, 'cwood', 5))      # stop bar
    pr.append(Cap(TOP + [-5, -1.6, 0], TOP + [5, -1.6, 0], 2.4, 'straw', 5))                    # padding
    for x in (-3.5, 0, 3.5):
        pr.append(Ell(TOP + [x, -1.8, 0], (0.6, 2.4, 2.6), 'rope', 5))
    # pennant on top
    pr.append(Cap(TOP + [W + 1.2, 0, 1.5], TOP + [W + 1.2, 0, 15], 0.55, 'cwooddk', 6))
    fl = TOP + [W + 1.2, 0, 13.0]
    pr += flag(fl, P.get('flag', 0.0), 6)
    # ---------------- torsion skein + throwing arm ----------------
    PIV = np.array([0, 4.0, 15.0])
    pr.append(Cap(PIV + [-W + 1.5, 0, 0], PIV + [W - 1.5, 0, 0], 3.0, 'rope', 7))
    for x in (-7, -3, 3, 7):
        pr.append(Ell(PIV + [x, 0, 0], (0.6, 3.5, 3.5), 'cwooddk', 7))
    for sx in (1, -1):
        pr.append(Ell(PIV + [sx * (W + 1.6), 0, 0], (1.0, 3.2, 3.2), 'iron', 7))          # winding ratchets
        pr.append(beam(PIV + [sx * (W + 2.4), -4, 0], PIV + [sx * (W + 2.4), 4, 0], 1.0, 1.2, 'iron', 7))
    d = np.array([0, -math.cos(arm_ang), math.sin(arm_ang)])
    tip = PIV + d * 38
    pr.append(beam(PIV - d * 3, tip, 3.0, 3.2, 'cwood', 8, side=np.array([1.0, 0, 0])))
    for f in (0.35, 0.65):
        q = PIV + d * 38 * f
        pr.append(beam(q - d * 0.9, q + d * 0.9, 3.8, 4.0, 'iron', 8, side=np.array([1.0, 0, 0])))
    # cup (bucket) at the tip, opening "up" relative to the arm
    up = np.array([0, math.sin(arm_ang), math.cos(arm_ang)])
    cup = tip + up * 1.8
    pr.append(Ell(cup, (4.6, 4.6, 2.4), 'cwooddk', 9, M.frame_from(d, [1.0, 0, 0])[:, [0, 1, 2]] if False else
                  np.stack([np.array([1.0, 0, 0]), d, up], 1)))
    pr.append(Ell(cup + up * 0.9, (4.0, 4.0, 1.4), 'iron', 9, np.stack([np.array([1.0, 0, 0]), d, up], 1)))
    if load:
        pr.append(Ell(cup + up * 3.0, (3.2, 3.0, 2.8), 'stone', 10))
    # ---------------- winch at the back + rope to the arm ----------------
    WIN = np.array([0, -30.0, 15.0])
    pr.append(Cap(WIN + [-W + 1.5, 0, 0], WIN + [W - 1.5, 0, 0], 2.4, 'cwood', 11))
    pr.append(Cap(WIN + [-4, 0, 0], WIN + [4, 0, 0], 2.8, 'rope', 11))
    for sx in (1, -1):
        h = WIN + [sx * (W + 1.8), 0, 0]
        for k in range(2):
            a = P.get('crank', 0.0) + k * math.pi / 2
            e = np.array([0, math.cos(a), math.sin(a)]) * 5.0
            pr.append(Cap(h - e, h + e, 0.7, 'cwooddk', 11))
        pr.append(Ell(h, (1.0, 1.4, 1.4), 'iron', 11))
    if P.get('rope', P.get('arm', 12) < 30):
        pr.append(Cap(WIN + [0, 0, 2.6], tip - d * 4 + [0, 0, -1.2], 0.55, 'rope', 12))
    return pr


def scale(pr, s):
    out = []
    for p in pr:
        if isinstance(p, Ell):
            out.append(Ell(p.c * s, p.r * s, p.mat, p.grp, p.R))
        elif isinstance(p, Box):
            out.append(Box(p.c * s, p.h * s, p.mat, p.grp, p.R))
        else:
            out.append(Cap(p.a * s, p.b * s, p.r * s, p.mat, p.grp))
    return out


CW, CH, AX, AY = 240, 184, 120, 128
SCALE = 2.1

if __name__ == "__main__":
    CM.set_cell(CW, CH, AX, AY)
    BG = (66, 98, 62, 255)
    v = {dn: M.render(scale(catapult(), SCALE), [], math.radians(45 * i)) for i, dn in enumerate(M.DIRS)}
    for dn, im in v.items():
        a = im[..., 3] > 0; ys, xs = np.where(a)
        if ys.min() < 1 or xs.min() < 1 or ys.max() > CH - 2 or xs.max() > CW - 2:
            print('edge', dn)
    sp = Image.open('spider_out/mob_pajak_jaskiniowy_SE.png').crop((0, 0, 216, 156))
    sheet = Image.new('RGBA', (CW * 4, CH * 3 + CH * 2 + 20), BG)
    sheet.alpha_composite(Image.fromarray(v['SE']).resize((CW * 3, CH * 3), Image.NEAREST), (CW // 2, 0))
    for j, dn in enumerate(M.DIRS):
        sheet.alpha_composite(Image.fromarray(v[dn]), ((j % 4) * CW, CH * 3 + 20 + (j // 4) * CH))
    sheet.save('katapulta_akcept.png')
    cmp_ = Image.new('RGBA', (CW + 216, CH), BG)
    cmp_.alpha_composite(Image.fromarray(v['SE'])); cmp_.alpha_composite(sp, (CW, CH - 156 - (CH - AY) + (156 - 104)))
    cmp_.resize((cmp_.width * 2, CH * 2), Image.NEAREST).save('katapulta_vs_pajak_x2.png')
    Image.fromarray(v['SE']).save('katapulta_SE_1x.png')
    print('ok')
