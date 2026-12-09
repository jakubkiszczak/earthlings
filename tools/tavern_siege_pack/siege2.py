"""War balloon + covered battering ram - same engine, scale and style as the catapult."""
import math
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, Rx, Ry, Rz, nrm
import chop_mino as CM
import catapult as K
from catapult import Box, beam, wheel

M.PAL.update({
    'hide':    [(196, 150, 104), (164, 120, 80), (128, 90, 60), (94, 64, 44)],
    'hidedk':  [(150, 106, 72), (120, 82, 56), (92, 62, 44), (68, 46, 34)],
    'envR':    [(222, 76, 62), (184, 52, 46), (138, 36, 36), (96, 26, 28)],
    'envC':    [(242, 228, 196), (214, 196, 160), (174, 154, 122), (130, 114, 92)],
    'fire':    [(255, 244, 170), (255, 200, 90), (246, 140, 50), (200, 90, 30)],
    'ramhd':   [(124, 128, 142), (88, 90, 104), (62, 64, 78), (42, 44, 56)],
    'sand':    [(214, 196, 150), (184, 164, 120), (146, 128, 92), (108, 94, 68)],
})


# ============================================================ battering ram
RAM_PUSH_X = (-33.0, -11.0, 11.0, 33.0)
RAM_SLOTS = [(x, -53.0) for x in RAM_PUSH_X]

def ram(P=None):
    P = P or {}
    swing = P.get('swing', 0.0)                       # ram log offset along y (+ forward)
    pr = []
    W = 11.0
    for sx in (1, -1):
        pr.append(beam((sx * W, -34, 11), (sx * W, 30, 11), 3.2, 3.6, 'cwood', 1))
        for y in (-24, 0, 22):
            pr.append(beam((sx * (W + 0.2), y - 0.9, 11), (sx * (W + 0.2), y + 0.9, 11), 3.8, 4.2, 'iron', 2))
    for y in (-31, -10, 10, 27):
        pr.append(beam((-W, y, 11.2), (W, y, 11.2), 2.8, 3.0, 'cwooddk', 1))
    for sx in (1, -1):
        for y in (-20, 18):
            pr += wheel((sx * (W + 3.2), y, 9.0), 9.0, 4, spin=P.get('spin', 0.0) + (0.4 if y > 0 else 0))
            pr.append(Cap((sx * (W - 1), y, 9), (sx * (W + 4.5), y, 9), 1.0, 'iron', 4))
    # posts and a gabled roof covered with hides
    RIDGE = 40.0; EAVE = 27.0
    for sx in (1, -1):
        for y in (-28, -8, 12, 26):
            pr.append(beam((sx * (W - 0.5), y, 12.5), (sx * (W - 0.5), y, EAVE), 2.6, 2.6, 'cwood', 5, side=np.array([1.0, 0, 0])))
        pr.append(beam((sx * (W - 0.5), -30, EAVE), (sx * (W - 0.5), 28, EAVE), 2.8, 2.6, 'cwooddk', 5))
    for y in (-28, -8, 12, 26):                                              # rafters
        for sx in (1, -1):
            pr.append(beam((sx * (W + 2.5), y, EAVE - 1.4), (0, y, RIDGE), 2.0, 2.0, 'cwooddk', 6))
    slope = math.atan2(RIDGE - EAVE + 1.4, W + 2.5)
    for sx in (1, -1):                                                       # roof slabs (planks + hides)
        c = np.array([sx * (W + 2.5) / 2, -1.0, (RIDGE + EAVE - 1.4) / 2 + 1.0])
        Rr = np.stack([np.array([-math.cos(slope) * sx, 0, math.sin(slope)]), np.array([0, 1.0, 0]),
                       np.array([math.sin(slope) * sx, 0, math.cos(slope)])], 1)
        half = math.hypot(W + 2.5, RIDGE - EAVE + 1.4) / 2 + 1.2
        pr.append(Box(c, (half, 31.5, 0.8), 'cwood', 7, Rr))
        rng = np.random.default_rng(5 + sx)
        for k in range(9):                                                   # irregular stitched hides
            y = -27 + k * 6.6 + rng.uniform(-1, 1); u = rng.uniform(-0.25, 0.25) * half
            pr.append(Box(c + Rr[:, 2] * (0.9 + 0.05 * k) + Rr[:, 0] * u + np.array([0, y, 0]),
                          (half * rng.uniform(0.55, 0.8), rng.uniform(3.4, 4.4), 0.5), 'hide' if k % 3 else 'hidedk', 7,
                          Rr @ Rz(0) @ np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1.0]])))
        for f in (-0.6, 0.0, 0.6):                                           # tie ropes
            pr.append(Box(c + Rr[:, 0] * half * f + Rr[:, 2] * 1.5, (0.5, 31.0, 0.4), 'rope', 7, Rr))
    pr.append(Cap((0, -32, RIDGE + 0.6), (0, 30, RIDGE + 0.6), 1.4, 'cwooddk', 7))      # ridge pole
    # front shield wall (wet hides) above the ram's opening
    pr.append(Box((0, 29.5, EAVE + 5.5), (W + 1.5, 0.8, 5.0), 'hidedk', 8))
    for x in (-8, 0, 8):
        pr.append(Ell((x, 30.4, EAVE + 8), (0.9, 0.5, 0.9), 'iron', 8))
    # the ram: log on chains, iron ram-head with curled horns
    L0, L1, Z0 = -31.0 + swing, 40.0 + swing, 19.0
    pr.append(Cap((0, L0, Z0), (0, L1, Z0), 3.4, 'cwood', 9))
    for y in (-20, 2, 22):
        pr.append(Ell((0, y + swing, Z0), (3.9, 1.0, 3.9), 'iron', 9))
        top = np.array([0, y, RIDGE - 2.5])
        pr.append(Cap(top, (0, y + swing, Z0 + 3.5), 0.55, 'iron', 10))
    H = np.array([0, L1 + 3.0, Z0])
    pr.append(Ell(H, (4.8, 5.4, 4.8), 'ramhd', 11))
    pr.append(Ell(H + [0, 4.6, -1.2], (3.0, 4.6, 2.8), 'ramhd', 11))
    pr.append(Ell(H + [0, 8.4, -1.8], (1.8, 1.2, 1.6), 'iron', 11))
    pr.append(Cap(H + [0, -4.0, 0], H + [0, -6.5, 0], 4.2, 'iron', 11))
    for sx in (1, -1):                                                       # curled horns
        pts = [H + [sx * 3.2, -1.0, 2.6], H + [sx * 5.6, -3.0, 1.8], H + [sx * 6.4, -2.0, -1.2], H + [sx * 5.0, 0.6, -2.4], H + [sx * 3.8, 1.2, -0.8]]
        for i in range(len(pts) - 1):
            pr.append(Cap(pts[i], pts[i + 1], 1.7 - i * 0.2, 'iron', 11))
        pr.append(Ell(H + [sx * 2.6, 2.4, 1.6], (0.9, 0.9, 0.8), 'banner', 12))   # glowing red eyes
    # push yoke at the back: 4 crew slots
    for sx in (1, -1):
        pr.append(beam((sx * W, -32, 12.5), (sx * W, -45, 17.5), 2.8, 2.8, 'cwood', 14, side=np.array([1.0, 0, 0])))
        pr.append(beam((sx * W, -34, 13.0), (sx * 27, -45, 17.5), 2.2, 2.2, 'cwooddk', 14))
    pr.append(beam((-38, -45.5, 17.5), (38, -45.5, 17.5), 2.8, 2.8, 'cwood', 14))
    for x in RAM_PUSH_X:
        pr.append(Cap((x - 2.4, -45.5, 17.5), (x + 2.4, -45.5, 17.5), 1.85, 'leather', 14))
    for x in (-38.6, -22, 0, 22, 38.6):
        pr.append(Ell((x, -45.5, 17.5), (0.9, 1.8, 1.8), 'iron', 14))
    # handles for the crew at the back + pennant
    pr.append(Cap((0, 26, RIDGE + 1), (0, 26, RIDGE + 13), 0.55, 'cwooddk', 13))
    fl = np.array([0, 26, RIDGE + 11])
    pr += K.flag(fl, P.get('flag', 0.0), 13)
    return pr


# ============================================================ war balloon (basket for 4 heroes)
BAL_SLOTS = [(-11.0, 11.0), (11.0, 11.0), (-11.0, -11.0), (11.0, -11.0)]
BH = 23.0                                             # basket half size (inner)
B0 = 24.0                                             # basket floor height (flying)


def balloon(P=None, part='all', tocam=None):
    """part: 'all' | 'back' | 'front' (front = basket walls/posts/ropes facing the camera, drawn over the crew)"""
    P = P or {}
    bob = P.get('bob', 0.0); fl = P.get('flame', 1.0)
    pr = []
    b0 = B0 + bob
    es = P.get('env_s', 1.0); sq = P.get('env_sq', 1.0)
    ER, EH = 34.0 * es, 40.0 * es * sq
    EC = np.array([0, 0, b0 + 46.0 + EH])
    piv = np.array([0, 0, b0 + 30.0])
    Rt = Rx(-math.radians(P.get('env_tilt', 0.0))) @ Rz(0)
    off = np.asarray(P.get('env_off', (0, 0, 0)), float)
    T = lambda p: Rt @ (np.asarray(p, float) - piv) + piv + off
    env = []
    collapsed = P.get('collapsed', False)
    if not collapsed:
        for k in range(12):
            a = k * math.pi / 12
            env.append(Ell(EC, (ER, ER * 0.72, EH), 'envR' if k % 2 else 'envC', 1 + k % 2, Rz(a)))
        env.append(Ell(EC + [0, 0, EH - 4.0 * es], (10.0 * es, 10.0 * es, 5.0 * es * sq), 'leather', 3))
        env.append(Ell(EC + [0, 0, EH + 0.6], (3.6, 3.6, 2.0), 'iron', 3))
        zb = EC[2] - EH * 0.55
        env.append(Ell((0, 0, zb), (ER * 0.84, ER * 0.84, 2.6), 'leather', 4))
        env.append(Cap((0, 0, EC[2] - EH * 0.7), (0, 0, EC[2] - EH - 4.5), 12.0, 'envC', 6))
        env.append(Ell((0, 0, EC[2] - EH - 4.5), (12.4, 12.4, 1.6), 'leather', 6))
        BRN = np.array([0, 0, b0 + 43.0])
        env.append(Ell(BRN, (3.2, 3.2, 2.0), 'iron', 7))
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            env.append(Cap(BRN + [2.6 * math.cos(a), 2.6 * math.sin(a), 0], (11 * math.cos(a), 11 * math.sin(a), EC[2] - EH - 4.5), 0.45, 'iron', 7))
        if fl > 0:
            env.append(Ell(BRN + [0, 0, 3.6 * fl], (2.4, 2.4, 4.0 * fl), 'fire', 8))
            env.append(Ell(BRN + [0, 0, 7.4 * fl], (1.3, 1.3, 2.6 * fl), 'fire', 8))
        pr += [p.xf(Rt, piv - Rt @ piv + off) for p in env]
    else:                                             # deflated envelope lying on the ground behind the basket
        for k in range(7):
            x = -BH - 5 - k * 3.6
            tp = 1.0 - abs(k - 2.5) / 5.5
            c = np.array([x, 3.0 * math.sin(k * 1.3), 2.2 + 1.2 * tp + 0.4 * (k % 2)])
            pr.append(Ell(c, (3.4, 17 * tp + 5, 2.6 + 1.6 * tp), 'envR' if k % 2 else 'envC', 1 + k % 2, Rz(0.12 * math.sin(k * 1.7))))
        pr.append(Ell((-BH - 30, 2, 2.0), (3.0, 4.5, 1.8), 'leather', 3))
    front = []
    # load ropes from the band to the basket corners
    for sx in (1, -1):
        for sy in (1, -1):
            cor = np.array([sx * (BH + 1.2), sy * (BH + 1.2), b0 + 13.5])
            for k in (-1, 1):
                a = math.atan2(sy, sx) + k * 0.3
                if collapsed:
                    p0 = np.array([-BH - 8, sy * 10 + k * 3, 3.0])
                else:
                    p0 = T(np.array([ER * 0.84 * math.cos(a), ER * 0.84 * math.sin(a), zb]))
                    pr.append(Ell(p0, (1.3, 1.3, 1.3), 'iron', 4))
                front.append(Cap(p0, cor, 0.5, 'rope', 5))
    # basket: floor + 4 wicker walls (stacked bands) + rim + corner posts
    pr.append(Box((0, 0, b0 - 0.6), (BH + 1.2, BH + 1.2, 0.9), 'cwooddk', 9))
    for (nx, ny) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        for k in range(6):
            c = np.array([nx * (BH + 0.6), ny * (BH + 0.6), b0 + 1.1 + k * 2.1])
            h = (0.75, BH + 0.6, 1.05) if nx else (BH + 0.6, 0.75, 1.05)
            front.append(Box(c, h, 'straw' if k % 2 else 'cwood', 9))
        c = np.array([nx * (BH + 0.6), ny * (BH + 0.6), b0 + 13.4])
        front.append(Box(c, (1.3, BH + 1.6, 0.8) if nx else (BH + 1.6, 1.3, 0.8), 'leather', 10))
        for t in (-0.5, 0.5):                                                    # sandbags outside
            q = np.array([nx * (BH + 2.6), ny * (BH + 2.6), b0 + 7.0]) + (np.array([0, t * BH, 0]) if nx else np.array([t * BH, 0, 0]))
            front.append(Ell(q, (1.8, 1.8, 2.4), 'sand', 11))
            front.append(Cap(q + [0, 0, 2.2], q + [-nx * 1.0, -ny * 1.0, 6.4], 0.35, 'rope', 11))
    for sx in (1, -1):
        for sy in (1, -1):
            front.append(Cap((sx * (BH + 1.2), sy * (BH + 1.2), b0 - 0.5), (sx * (BH + 1.2), sy * (BH + 1.2), b0 + 14.2), 1.1, 'cwooddk', 12))
    # anchor rope with a grappling hook + pennant under the basket
    pr.append(Cap((BH - 3, -BH + 1, b0 - 1), (BH - 1, -BH - 3, b0 - 20), 0.5, 'rope', 13))
    hk = np.array([BH - 1, -BH - 3, b0 - 21])
    for k in range(3):
        a = k * 2 * math.pi / 3
        pr.append(Cap(hk, hk + [2.8 * math.cos(a), 2.8 * math.sin(a), 2.0], 0.6, 'iron', 13))
    pr.append(Cap((0, -BH - 1.4, b0 + 1), (0, -BH - 1.4, b0 - 11), 0.45, 'cwooddk', 14))
    pr.append(Ell((0, -BH - 4.2, b0 - 5.0), (0.5, 3.0, 3.4), 'banner', 14))
    tb = P.get('bask_tilt', 0.0)
    if tb:                                            # basket tipped over its front edge (crash)
        Rb = Rx(math.radians(tb)); pv = np.array([0, BH + 1.2, 0.0]); sh = np.array([0, -16.0, 0])
        front = [p.xf(Rb, pv - Rb @ pv + sh) for p in front]
        pr = [p.xf(Rb, pv - Rb @ pv + sh) if p.grp in (9, 13, 14) else p for p in pr]
        if collapsed:
            pr = [p for p in pr if p.grp not in (13, 14)]
    pr += P.get('extra', [])
    if part == 'all':
        return pr + front
    def centre(p):
        c = p.c if isinstance(p, (Ell, Box)) else (p.a + p.b) / 2
        return c[:2]
    tc = np.asarray(tocam[:2], float); tc = tc / np.linalg.norm(tc)
    isf = [centre(p) @ tc > 2.0 for p in front]
    if part == 'front':
        return [p for p, f in zip(front, isf) if f]
    return pr + [p for p, f in zip(front, isf) if not f]


def preview(build, cell, name, scale):
    CW, CH, AX, AY = cell
    CM.set_cell(CW, CH, AX, AY)
    BG = (66, 98, 62, 255)
    v = {dn: M.render(K.scale(build(), scale), [], math.radians(45 * i)) for i, dn in enumerate(M.DIRS)}
    for dn, im in v.items():
        a = im[..., 3] > 0; ys, xs = np.where(a)
        if ys.min() < 1 or xs.min() < 1 or ys.max() > CH - 2 or xs.max() > CW - 2:
            print('edge', name, dn)
    sheet = Image.new('RGBA', (CW * 4, CH * 3 + CH * 2 + 20), BG)
    sheet.alpha_composite(Image.fromarray(v['SE']).resize((CW * 3, CH * 3), Image.NEAREST), (CW // 2, 0))
    for j, dn in enumerate(M.DIRS):
        sheet.alpha_composite(Image.fromarray(v[dn]), ((j % 4) * CW, CH * 3 + 20 + (j // 4) * CH))
    sheet.save(f'{name}_akcept.png')
    return v['SE']


if __name__ == "__main__":
    t = preview(ram, (240, 184, 120, 128), 'taran', K.SCALE)
    b = preview(balloon, (240, 264, 120, 244), 'balon', K.SCALE)
    CM.set_cell(*(240, 184, 120, 128))
    c = M.render(K.scale(K.catapult(), K.SCALE), [], math.radians(45))
    BG = (66, 98, 62, 255)
    cmp_ = Image.new('RGBA', (240 * 3, 264), BG)
    cmp_.alpha_composite(Image.fromarray(c), (0, 244 - 128)); cmp_.alpha_composite(Image.fromarray(t), (240, 244 - 128))
    cmp_.alpha_composite(Image.fromarray(b), (480, 0))
    cmp_.resize((cmp_.width * 2, cmp_.height * 2), Image.NEAREST).save('oblezenie_porownanie_x2.png')
    print('ok')
