"""Orc hero (male) - acceptance render. Same engine/projection/outline as the minotaur and the undead.
Dark green skin, yellow eyes, black mohawk + braid, tusks, fur pauldron, leather harness, jagged cleaver."""
import math
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, Rx, Ry, Rz, nrm, ik

M.GROUND_CLIP = True
M.PAL.update({
    'orc':   [(104, 146, 74), (74, 110, 54), (52, 80, 42), (36, 58, 32)],
    'orcdk': [(70, 102, 52), (52, 78, 40), (38, 58, 32), (28, 42, 24)],
    'hairk': [(70, 68, 80), (44, 42, 52), (30, 28, 36), (20, 18, 24)],
    'pelt':  [(160, 142, 116), (126, 110, 88), (94, 82, 66), (66, 58, 48)],
    'pants': [(100, 76, 54), (76, 56, 42), (56, 42, 32), (40, 30, 26)],
    'tusk':  [(244, 236, 210), (214, 202, 170), (168, 154, 124), (122, 110, 88)],
    'rust':  [(176, 112, 70), (138, 80, 50), (100, 56, 38), (70, 40, 30)],
})

DEFAULT = dict(pel=(0, 0, 15), lean=3, twist=0, head_pitch=4, sway=0,
               Lh=(13.5, 4, 14.5), Lf=(5.6, 0.5, 3), Rf=(-5.6, -0.5, 3),
               cleaver=dict(grip=(-14, 4.5, 15), d=(-0.12, 0.12, 1)))


def build(pose=None):
    P = dict(DEFAULT); P.update(pose or {})
    pr, st = [], []
    pel = np.array(P['pel'], float)
    Rt = Rz(math.radians(P['twist'])) @ Rx(-math.radians(P['lean']))
    T = lambda p: pel + Rt @ np.asarray(p, float)
    Rh = Rt @ Rz(math.radians(P['sway'])) @ Rx(-math.radians(P['head_pitch']))
    hc = T((0, 1.6, 26.0))
    Hf = lambda p: hc + Rh @ np.asarray(p, float)

    # ---- torso: broad, muscular, bare skin with a leather harness
    pr.append(Ell(T((0, 0, 11.0)), (11.6, 7.6, 8.6), 'orc', 1, Rt))
    pr.append(Ell(T((0, 1.0, 3.6)), (9.0, 6.8, 5.6), 'orc', 1, Rt))
    for sx in (1, -1):
        pr.append(Ell(T((sx * 4.6, 4.7, 13.2)), (5.0, 3.2, 3.6), 'orc', 1, Rt))                 # pecs
    for z in (6.0, 8.6):
        for sx in (1, -1):
            pr.append(Ell(T((sx * 2.1, 6.6, z)), (1.8, 1.0, 1.1), 'orc', 1, Rt))                 # abs
    pr.append(Cap(T((0, 0.5, 14.5)), T((0, 1.2, 20.5)), 5.8, 'orc', 1))                        # neck
    pr.append(Ell(T((0, -2.5, 17.5)), (10, 6, 5), 'orc', 1, Rt))                              # traps
    for sgn in (1, -1):                                                                        # X harness
        pr += M.chain([T((sgn * 8.5, 6.0, 17)), T((0, 8.1, 9.5)), T((-sgn * 8.5, 6.2, 3))], [1.3, 1.3], 'leather', 1)
        pr += M.chain([T((sgn * 8.5, -6.0, 17)), T((0, -7.6, 9.5)), T((-sgn * 8.5, -6.2, 3))], [1.3, 1.3], 'leather', 1)
    pr.append(Ell(T((0, 8.8, 9.5)), (1.6, 0.8, 1.6), 'steel', 1, Rt))                          # harness ring
    # belt + leather kilt with fur
    pr.append(Ell(T((0, 0.4, 1.6)), (10.0, 7.6, 2.2), 'leather', 1, Rt))
    pr.append(Ell(T((0, 8.0, 1.8)), (2.2, 0.9, 2.0), 'tusk', 1, Rt))                            # bone buckle
    for k in range(10):
        a = k * 2 * math.pi / 10 + 0.3
        dv = np.array([math.sin(a), math.cos(a), 0])
        c = T(dv * 8.0 + np.array([0, 0, -3.2]))
        pr.append(Ell(c, (2.4, 0.9, 4.6), 'leather' if k % 2 else 'pants', 7, Rt @ Rz(-a) @ Rx(0.18)))
    pr.append(Ell(T((0, 0, -0.4)), (9.4, 7.2, 1.8), 'pelt', 7, Rt))                            # fur under the belt

    # ---- head
    pr.append(Ell(Hf((0, 0, 0.6)), (8.4, 8.0, 8.2), 'orc', 2, Rh))                            # cranium
    pr.append(Ell(Hf((0, 4.0, -4.8)), (7.4, 5.4, 4.4), 'orc', 2, Rh))                         # heavy jaw
    for sx in (1, -1):
        pr.append(Ell(Hf((sx * 3.3, 7.0, 3.0)), (3.4, 1.7, 1.4), 'orcdk', 2, Rh @ Ry(-sx * 0.45)))   # angry brows
    pr.append(Ell(Hf((0, 8.4, -0.8)), (2.0, 1.6, 2.2), 'orc', 2, Rh))                         # nose
    pr.append(Ell(Hf((0, 8.8, -1.9)), (2.3, 1.0, 1.0), 'orcdk', 2, Rh))                       # nostrils
    for sx in (1, -1):
        pr += M.chain([Hf((sx * 7.6, 0.2, 1.0)), Hf((sx * 10.6, -0.8, 2.6)), Hf((sx * 13.0, -1.8, 4.4))], [1.9, 1.0], 'orc', 2)
        pr.append(Ell(Hf((sx * 10.2, -0.4, 0.8)), (0.9, 0.9, 0.9), 'gold', 2))                 # earring
        pr += M.chain([Hf((sx * 3.1, 7.6, -6.0)), Hf((sx * 3.6, 8.6, -3.8)), Hf((sx * 3.3, 8.6, -2.2))], [1.05, 0.7], 'tusk', 3)
        st.append(('eye', Hf((sx * 3.4, 8.0, 0.9)), Rh @ nrm((sx * 0.35, 0.9, 0.1)), sx))
    st.append(('mouth', Hf((0, 9.0, -4.0)), Rh @ nrm((0, 0.9, -0.3)), 0))
    # hair: black mohawk from the forehead to the nape + long braid down the back
    for i, t in enumerate(np.linspace(0, 1, 7)):
        y = 4.6 - 11.6 * t; z = 7.2 - 4.0 * t * t
        pr.append(Ell(Hf((0, y, z + 1.2)), (2.1, 2.2, 2.8 + 0.6 * math.sin(t * math.pi)), 'hairk', 4, Rh @ Rx(-0.5 * t)))
    for sx in (1, -1):                                                                         # shaved, stubbly sides
        pr.append(Ell(Hf((sx * 4.2, -0.5, 4.2)), (4.4, 6.6, 3.4), 'orcdk', 2, Rh @ Ry(sx * 0.5)))
    b0 = Hf((0, -7.4, 0.0))
    pts = [b0, T((0.4, -8.6, 18.0)), T((1.0, -8.8, 12.0)), T((1.4, -8.6, 7.0))]
    seg = []
    for i in range(len(pts) - 1):
        for t in np.linspace(0, 1, 3, endpoint=False):
            seg.append(pts[i] + (pts[i + 1] - pts[i]) * t)
    for i, p in enumerate(seg):
        pr.append(Ell(p, (1.7, 1.6, 1.5), 'hairk', 4, Ry(0.5 if i % 2 else -0.5)))
    pr.append(Ell(pts[-1] + np.array([0, 0, -0.6]), (1.4, 1.4, 0.9), 'gold', 4))
    pr.append(Ell(pts[-1] + np.array([0, 0, -2.2]), (1.3, 1.3, 1.6), 'hairk', 4))

    # ---- legs: leather trousers, fur-trimmed boots
    for side, sx in (('L', 1), ('R', -1)):
        hip = T((sx * 5.2, 0, -0.5)); foot = np.array(P[side + 'f'], float)
        knee, foot = ik(hip, foot, 7.0, 6.6, (0, 1, 0.1))
        g = 6 if sx > 0 else 8
        pr.append(Cap(hip, knee, 4.4, 'pants', g))
        pr.append(Cap(knee, foot, 3.7, 'pants', g))
        pr.append(Ell(knee + (foot - knee) * 0.45, (4.3, 4.3, 2.0), 'pelt', g))                 # fur boot top
        pr.append(Cap(knee + (foot - knee) * 0.55, foot, 3.9, 'leather', g))
        pr.append(Ell(foot + np.array([0, 1.6, -1.2]), (3.6, 4.8, 2.2), 'leather', g))

    # ---- cleaver
    cl = P['cleaver']; g = np.array(cl['grip'], float); d = nrm(cl['d'])
    side = M.frame_from(d, (-1, 0.3, 0))
    bb = side[:, 0]
    pr.append(Cap(g - 4.5 * d, g + 4.5 * d, 1.25, 'wood', 9))
    pr.append(Ell(g - 5.2 * d, (1.6, 1.6, 1.6), 'steel', 9))
    pr.append(Cap(g + 4.6 * d - 2.4 * bb, g + 4.6 * d + 5.0 * bb, 1.0, 'steel', 9))             # guard
    pr.append(Ell(g + 14.0 * d + 2.6 * bb, (4.6, 9.8, 0.75), 'steel', 9, side))                # broad blade
    pr.append(Ell(g + 14.0 * d + 6.2 * bb, (1.3, 9.4, 0.85), 'edge', 9, side))                 # edge
    pr.append(Ell(g + 23.4 * d + 3.0 * bb, (3.4, 1.8, 0.75), 'steel', 9, side))                # squared tip
    for t in (7.5, 11.0, 15.0, 19.0):                                                          # jagged back
        pr.append(Ell(g + t * d - 1.6 * bb, (1.2, 1.0, 0.7), 'steel', 9, side @ Rz(0.6)))
    pr.append(Ell(g + 16.5 * d + 2.0 * bb + side[:, 2] * 0.4, (1.4, 1.8, 0.4), 'rust', 9, side))
    pr.append(Ell(g + 9.5 * d + 4.0 * bb + side[:, 2] * 0.4, (1.0, 1.3, 0.4), 'rust', 9, side))

    # ---- arms: thick, bare, leather bracers, fur pauldron on the left, strap on the right
    rhand = np.array(P['Rh'], float) if cl.get('back') else g
    for sx, hand in ((1, np.array(P['Lh'], float)), (-1, rhand)):
        sh = T((sx * 11.4, 0, 14.4))
        elb, hand = ik(sh, hand, 8.4, 8.0, (sx * 1.0, -0.7, -0.2))
        gg = 5 if sx > 0 else 10
        pr.append(Cap(sh, elb, 4.1, 'orc', gg))
        pr.append(Ell((sh + elb) / 2 + Rt @ np.array([0, 1.2, 0]), (3.6, 3.4, 3.8), 'orc', gg))  # biceps
        pr.append(Cap(elb, hand, 3.5, 'orc', gg))
        pr.append(Cap(elb + (hand - elb) * 0.4, elb + (hand - elb) * 0.85, 3.85, 'leather', gg))
        pr.append(Ell(hand, (3.1, 3.1, 3.1), 'orcdk', gg))
        if sx > 0:
            pr.append(Ell(sh + Rt @ np.array([0.6, 0, 2.2]), (6.0, 6.2, 4.2), 'pelt', gg, Rt))
            pr.append(Ell(sh + Rt @ np.array([0.6, 0, 4.4]), (3.8, 4.0, 2.0), 'pelt', gg, Rt))
            pr.append(Ell(sh + Rt @ np.array([-1.6, 3.8, 3.4]), (1.3, 1.0, 1.3), 'tusk', gg, Rt))   # trophy tooth
        else:
            pr.append(Ell(sh + Rt @ np.array([-0.4, 0, 2.6]), (4.6, 4.8, 2.0), 'leather', gg, Rt))
    return pr, st


def scale(pr, st, s):
    out = []
    for p in pr:
        if isinstance(p, Ell):
            out.append(Ell(p.c * s, p.r * s, p.mat, p.grp, p.R))
        else:
            out.append(Cap(p.a * s, p.b * s, p.r * s, p.mat, p.grp))
    return out, [(k, p * s, n, sx) for k, p, n, sx in st]


COL = {'K': (22, 16, 18), 'Y': (250, 206, 40), 'O': (214, 150, 30), 'D': (34, 18, 10), 'W': (240, 236, 222), 'T': (244, 236, 210)}
STAMP = {'eye': (["KKKK.", "WYDWK", "WYYW.", ".KKK."], ["KKK.", "WYDK", "WYY.", ".KK."], ["KK", "YK", "YK", "K."]),
         'mouth': (["KKKKK"], ["KKK"])}


def draw(pr, st, yaw):
    img = M.render(pr, [], yaw, (0, 0, 0), [])
    depth = M.render.last_depth
    Mz = Rz(-yaw)
    for kind, p, n, sx in st:
        q = Mz @ p; nn = nrm(Mz @ n)
        X = int(math.floor(q @ M.R_ + M.AX)); Y = int(math.floor(M.AY - q @ M.U_))
        dp = q @ M.F_ + 300; c = nn @ (-M.F_)
        if c < 0.05 or not (0 <= X < M.CW and 0 <= Y < M.CH) or not np.isfinite(depth[Y, X]) or dp > depth[Y, X] + 3.5:
            continue
        pats = STAMP[kind]
        pat = pats[0] if c > 0.55 else pats[min(1, len(pats) - 1)] if c > 0.2 else pats[-1]
        if kind == 'eye' and (Mz @ np.array([-sx, 0, 0]) @ M.R_) < 0:
            pat = [row[::-1] for row in pat]
        ox, oy = X - len(pat[0]) // 2, Y - 1
        for yy, row in enumerate(pat):
            for xx, ch in enumerate(row):
                if ch != '.' and 0 <= ox + xx < M.CW and 0 <= oy + yy < M.CH and img[oy + yy, ox + xx, 3]:
                    img[oy + yy, ox + xx, :3] = COL[ch]
    return img


TARGET_H = round(54 * 1.15)       # skeleton is 54 px tall in the NPC sheets


def fitted(pose=None):
    pr, st = build(pose)
    img = draw(pr, st, 0)
    ys = np.where(img[..., 3].any(1))[0]
    s = TARGET_H / (ys.max() - ys.min() + 1)
    return scale(pr, st, s), s


if __name__ == "__main__":
    (pr, st), s = fitted()
    BG = (66, 98, 62, 255)
    row = np.zeros((93, 82 * 8, 4), np.uint8)
    for i in range(8):
        row[:, i * 82:(i + 1) * 82] = draw(pr, st, math.radians(45 * i))
    ys, xs = np.where(row[:, :82, 3] > 0)
    print('scale', round(s, 3), 'height', ys.max() - ys.min() + 1, 'width', xs.max() - xs.min() + 1)
    ref = Image.open('/mnt/user-data/uploads/1a3cfe30-image.png').convert('RGBA')
    skel = ref.crop((20, 570, 184, 756)).resize((82, 93), Image.NEAREST)
    sa = np.array(skel); bgc = sa[2, 2, :3].astype(int)
    sa[(np.abs(sa[..., :3].astype(int) - bgc).sum(-1) < 30)] = 0; skel = Image.fromarray(sa)
    guard = Image.open('/mnt/user-data/uploads/05eb782f-image.png').crop((0, 0, 82, 93))
    mino = Image.open('out/hero_minotaur_S.png').crop((0, 0, 82, 93))
    big = Image.new('RGBA', (82, 93), BG); big.alpha_composite(Image.fromarray(row[:, :82]))
    sc = Image.new('RGBA', (82 * 4, 93), BG)
    for k, im in enumerate([skel, guard, Image.fromarray(row[:, :82]), mino]):
        sc.alpha_composite(im, (k * 82, 0))
    dirs = Image.new('RGBA', (82 * 8, 93), BG); dirs.alpha_composite(Image.fromarray(row))
    W = 82 * 8 * 2
    sheet = Image.new('RGBA', (W, 93 * 6 + 93 * 2 + 20), BG)
    sheet.paste(big.resize((82 * 6, 93 * 6), Image.NEAREST), (10, 0))
    sheet.paste(sc.resize((82 * 4 * 2, 93 * 2), Image.NEAREST), (82 * 6 + 20, 93 * 2))
    sheet.paste(dirs.resize((W, 93 * 2), Image.NEAREST), (0, 93 * 6 + 20))
    sheet.save('ork_akcept.png')
