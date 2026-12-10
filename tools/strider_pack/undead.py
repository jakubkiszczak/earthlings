"""Undead NPC (hooded skeleton with a greatsword) - built on the minotaur engine (mino.py).
Cell 82x93, feet anchor (41,82), same projection/lighting/outline as the minotaur and the NPC sheets."""
import math
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, Rx, Ry, Rz, nrm, ik

M.PAL.update({
    'cloth':   [(204, 178, 118), (168, 138, 86), (126, 100, 64), (90, 70, 48)],
    'clothdk': [(160, 130, 82), (128, 100, 64), (96, 74, 50), (68, 52, 38)],
    'wrap':    [(122, 132, 140), (92, 100, 112), (66, 72, 84), (46, 50, 60)],
    'wrapdk':  [(84, 92, 104), (62, 68, 80), (46, 50, 62), (32, 34, 44)],
    'bone':    [(240, 232, 206), (208, 198, 170), (160, 150, 124), (112, 104, 86)],
    'hooddk':  [(44, 38, 40), (32, 28, 32), (24, 20, 26), (18, 14, 20)],
    'blade':   [(236, 232, 210), (204, 200, 178), (156, 154, 140), (110, 110, 104)],
    'belt':    [(154, 94, 52), (122, 70, 40), (90, 50, 32), (64, 36, 26)],
})

DEFAULT = dict(pel=(0, 0, 15), lean=4, twist=0, head_pitch=4, Lh=(11, 3, 15), Lf=(4.5, 0.5, 3), Rf=(-4.5, -0.5, 3),
               sword=dict(grip=(-9.5, 5, 26), d=(0.86, -0.42, 0.29)), sway=0.0)


def wrapped(a, b, r0, r1, grp, n=None):
    """limb as a stack of bandage rings alternating two greys"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a); n = n or max(3, int(L / 1.6))
    out = [Cap(a, b, min(r0, r1) * 0.92, 'wrapdk', grp)]
    d = (b - a) / L
    R = M.frame_from(d, np.cross(d, [0.3, 0.2, 1.0]) if abs(d[2]) < 0.95 else [1, 0, 0])
    for i in range(n):
        t = (i + 0.5) / n
        r = r0 + (r1 - r0) * t
        tilt = Rx(0.25 if i % 2 else -0.2)
        out.append(Ell(a + (b - a) * t, (r, L / n * 0.62, r), 'wrap' if i % 2 == 0 else 'wrapdk', grp, R @ tilt))
    return out


def build(pose=None):
    P = dict(DEFAULT); P.update(pose or {})
    prims, stamps = [], []
    pel = np.array(P['pel'], float)
    Rt = Rz(math.radians(P['twist'])) @ Rx(-math.radians(P['lean']))
    T = lambda p: pel + Rt @ np.asarray(p, float)
    Rh = Rt @ Rz(math.radians(P['sway'])) @ Rx(-math.radians(P['head_pitch']))
    hc = T((0, 0.5, 25.5))
    Hf = lambda p: hc + Rh @ np.asarray(p, float)

    # ---- torso: bandaged chest, belt, pouch
    prims.append(Ell(T((0, 0, 9.5)), (7.4, 5.4, 7.2), 'wrap', 1, Rt))
    for z in (5.5, 8.5, 11.5, 14.5):
        prims.append(Ell(T((0, 0.2, z)), (7.7 - abs(z - 10) * 0.12, 5.6, 1.1), 'wrapdk', 1, Rt @ Rx(0.12)))
    prims.append(Ell(T((0, 0, 3.2)), (7.0, 5.2, 1.7), 'belt', 1, Rt))
    prims.append(Ell(T((-3.5, 4.6, 1.6)), (2.6, 1.6, 2.2), 'belt', 1, Rt))           # pouch
    prims.append(Ell(T((3.0, 4.8, 2.6)), (1.0, 0.6, 1.0), 'bone', 1, Rt))            # buckle-bone
    # ---- tattered robe: hanging strips around the waist, open at the front
    r = np.random.default_rng(7)
    for k in range(22):
        a = k * 2 * math.pi / 22 + 0.07
        if abs(math.sin(a / 2)) < 0.2:           # front opening (a ~ 0 means +y front)
            continue
        dirv = np.array([math.sin(a), math.cos(a), 0])
        front = math.cos(a)
        L = 5.0 + r.uniform(0, 6.5) + (2.0 if front < -0.3 else 0)
        c = T(dirv * (6.3 + 0.4 * (k % 2)) + np.array([0, 0, 2.5 - L / 2]))
        Rk = Rt @ Rz(-a) @ Rx(0.14 + 0.12 * r.random()) @ Ry(r.uniform(-0.15, 0.15))
        prims.append(Ell(c, (1.55, 0.8, L / 2 + 1.5), ('cloth', 'clothdk', 'cloth')[k % 3], 7, Rk))
        if r.random() < 0.6:
            prims.append(Ell(c + Rt @ np.array([0, 0, -L / 2 - 1.2]) + dirv * 0.3, (0.8, 0.6, 1.3), 'clothdk', 7, Rk))
    # ---- cowl / scarf over the shoulders
    prims.append(Ell(T((0, 0.4, 16.5)), (9.0, 7.0, 3.6), 'cloth', 1, Rt))
    prims.append(Ell(T((0, 3.6, 14.2)), (6.0, 3.0, 3.2), 'cloth', 1, Rt @ Rx(-0.3)))
    prims.append(Ell(T((2.5, 5.2, 11.2)), (3.0, 1.4, 3.0), 'clothdk', 1, Rt @ Rz(0.4)))      # scarf end
    prims.append(Ell(T((0, -4.6, 12)), (7.4, 1.6, 6.5), 'cloth', 1, Rt))                     # back drape
    # ---- head: skull inside a hood
    prims.append(Ell(Hf((0, -1.0, 0.0)), (9.8, 9.4, 9.2), 'cloth', 2, Rh))                   # hood
    prims.append(Ell(Hf((0, -6.0, 4.0)), (3.6, 3.2, 2.6), 'cloth', 2, Rh @ Rx(0.9)))         # hood tip
    prims.append(Ell(Hf((0, 4.2, 0.0)), (7.4, 6.0, 8.2), 'hooddk', 2, Rh))                   # shadow inside the hood
    prims.append(Ell(Hf((0, 6.2, -0.6)), (5.8, 5.0, 6.4), 'bone', 3, Rh))                    # skull
    prims.append(Ell(Hf((0, 8.2, -5.4)), (3.8, 2.8, 2.0), 'bone', 3, Rh))                    # jaw
    prims.append(Ell(Hf((0, 9.8, -2.2)), (3.6, 1.6, 1.6), 'bone', 3, Rh))                    # cheekbones
    prims.append(Ell(Hf((0, 4.8, 7.6)), (8.4, 3.0, 2.0), 'cloth', 2, Rh @ Rx(-0.35)))        # hood brim
    for sx in (1, -1):
        prims.append(Ell(Hf((sx * 8.4, 3.6, -1.5)), (2.0, 3.6, 7.5), 'cloth', 2, Rh))        # hood sides
        stamps.append(('eye', Hf((sx * 2.4, 10.6, 0.6)), Rh @ nrm((sx * 0.3, 0.9, 0.1)), sx))
    stamps.append(('nose', Hf((0, 11.2, -2.2)), Rh @ np.array([0, 1.0, 0]), 0))
    stamps.append(('teeth', Hf((0, 10.4, -4.6)), Rh @ nrm((0, 0.9, -0.3)), 0))
    # ---- legs (bandaged) + wrapped feet
    for side, sx in (('L', 1), ('R', -1)):
        hip = T((sx * 3.6, 0, -0.5)); foot = np.array(P[side + 'f'], float)
        knee, foot = ik(hip, foot, 6.6, 6.2, (0, 1, 0.1))
        g = 6 if sx > 0 else 8
        prims += wrapped(hip, knee, 2.7, 2.4, g)
        prims += wrapped(knee, foot, 2.4, 2.1, g)
        prims.append(Ell(foot + np.array([0, 1.2, -1.1]), (2.5, 3.6, 1.9), 'wrapdk', g))
    # ---- sword (greatsword over the right shoulder)
    sw = P['sword']
    g = np.array(sw['grip'], float); d = nrm(sw['d'])
    side = M.frame_from(d, np.cross(d, [0, 0, 1.0]) if abs(d[2]) < 0.97 else [1, 0, 0])
    prims.append(Cap(g - 4.5 * d, g + 3.0 * d, 1.1, 'belt', 9))                               # wrapped hilt
    prims.append(Ell(g - 5.2 * d, (1.6, 1.6, 1.6), 'blade', 9))                                # pommel
    prims.append(Cap(g + 3.2 * d - 4.2 * side[:, 0], g + 3.2 * d + 4.2 * side[:, 0], 0.95, 'blade', 9))   # crossguard
    prims.append(Cap(g + 4 * d, g + 36 * d, 1.25, 'blade', 9))                                # blade
    prims.append(Ell(g + 37 * d, (1.1, 2.2, 1.1), 'blade', 9, side))                           # tip
    prims.append(Cap(g + 5 * d + side[:, 2] * 0.9, g + 33 * d + side[:, 2] * 0.9, 0.45, 'steel', 9))   # fuller
    # ---- arms (bandaged, bony hands)
    rhand = np.array(P['Rh'], float) if sw.get('back') else g
    for sidech, sx, hand in (('L', 1, np.array(P['Lh'], float)), ('R', -1, rhand)):
        sh = T((sx * 7.8, 0, 14))
        elb, hand = ik(sh, hand, 6.4, 6.2, (sx * 1.0, -0.6, -0.3))
        gg = 4 if sx > 0 else 5
        prims += wrapped(sh, elb, 2.3, 2.1, gg)
        prims += wrapped(elb, hand, 2.1, 1.8, gg)
        prims.append(Ell(hand, (2.0, 2.0, 2.0), 'bone', gg))
        prims.append(Ell(sh + Rt @ np.array([0, 0, 1.2]), (3.4, 3.4, 2.6), 'cloth', gg, Rt))   # cloth over shoulder
    return prims, stamps


EYEGLOW = (196, 255, 214)
STAMP = {
    'eye': (["KKK", "KGK", "KKK"], ["KK", "GK", "KK"]),
    'nose': (["K", "K"], ["K"]),
    'teeth': (["KWKWK", ".KKK."], ["KWK"]),
}
COL = {'K': (18, 14, 20), 'G': EYEGLOW, 'W': (240, 232, 206)}


def draw(prims, stamps, yaw):
    img = M.render(prims, [], yaw, (0, 0, 0), [])
    depth = M.render.last_depth
    Mz = Rz(-yaw)
    for kind, p, n, sx in stamps:
        q = Mz @ p; nn = nrm(Mz @ n)
        X = int(math.floor(q @ M.R_ + M.AX)); Y = int(math.floor(M.AY - q @ M.U_))
        dp = q @ M.F_ + 300
        c = nn @ (-M.F_)
        if c < 0.05 or not (0 <= X < M.CW and 0 <= Y < M.CH) or not np.isfinite(depth[Y, X]) or dp > depth[Y, X] + 3.5:
            continue
        pat = STAMP[kind][0 if c > 0.5 else 1]
        if kind == 'eye' and c <= 0.5 and (Mz @ np.array([sx, 0, 0]) @ M.R_) < 0:
            pat = [row[::-1] for row in pat]
        ox, oy = X - len(pat[0]) // 2, Y - len(pat) // 2
        for yy, row in enumerate(pat):
            for xx, ch in enumerate(row):
                if ch != '.' and 0 <= ox + xx < M.CW and 0 <= oy + yy < M.CH and img[oy + yy, ox + xx, 3]:
                    img[oy + yy, ox + xx, :3] = COL[ch]
    return img


if __name__ == "__main__":
    pr, st = build()
    BG = (66, 98, 62, 255)
    row = np.zeros((93, 82 * 8, 4), np.uint8)
    for i in range(8):
        row[:, i * 82:(i + 1) * 82] = draw(pr, st, math.radians(45 * i))
    Image.fromarray(row).save('/tmp/undead_row.png')
    # acceptance sheet: big S view + 8 directions + scale vs the guard NPC
    g = Image.open('/mnt/user-data/uploads/05eb782f-image.png').crop((0, 0, 82, 93))
    big = Image.new('RGBA', (82, 93), BG); big.alpha_composite(Image.fromarray(row[:, :82]))
    sc = Image.new('RGBA', (82 * 3, 93), BG)
    sc.alpha_composite(g, (0, 0)); sc.alpha_composite(Image.fromarray(row[:, :82]), (82, 0))
    m = Image.open('out/hero_minotaur_S.png').crop((0, 0, 82, 93)); sc.alpha_composite(m, (164, 0))
    dirs = Image.new('RGBA', (82 * 8, 93), BG); dirs.alpha_composite(Image.fromarray(row))
    W = 82 * 8 * 2
    sheet = Image.new('RGBA', (W, 93 * 6 + 93 * 2 + 20), BG)
    sheet.paste(big.resize((82 * 6, 93 * 6), Image.NEAREST), (10, 0))
    sheet.paste(sc.resize((82 * 3 * 2, 93 * 2), Image.NEAREST), (82 * 6 + 60, 93 * 2))
    sheet.paste(dirs.resize((W, 93 * 2), Image.NEAREST), (0, 93 * 6 + 20))
    sheet.save('undead_akcept.png')
    print('ok')
