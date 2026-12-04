"""Minotaur hero - woodcutting (chopping a tree) in the Glastemia action format.
Character sheet: hero_minotaur_{dir}_chop.png, cell 192x144, feet anchor (96,100), 9 frames.
Tree sheet:      drzewo_{dir}_chop.png, cell 192x176, trunk-base anchor (96,112), 8 frames
                 (falls away from the minotaur, so it has the same 8 directions).
Wood chips are 3D particles projected and depth-tested against the body."""
import json, math, os
import numpy as np
from PIL import Image
import mino as M

DIRS = M.DIRS
M.PAL.update({
    'bark':    [(132, 98, 70), (100, 72, 52), (74, 52, 40), (52, 36, 30)],
    'leaf':    [(120, 170, 76), (86, 138, 58), (60, 104, 46), (40, 74, 38)],
    'leafdk':  [(96, 146, 64), (68, 116, 50), (48, 86, 40), (32, 60, 32)],
    'cutwood': [(236, 206, 150), (212, 176, 118), (176, 140, 90), (140, 106, 70)],
})
CHIP = [(236, 208, 150), (204, 166, 108), (96, 66, 44)]
LEAFP = [(120, 170, 76), (68, 116, 50)]


def set_cell(cw, ch, ax, ay):
    M.CW, M.CH, M.AX, M.AY = cw, ch, ax, ay
    px, py = np.meshgrid(np.arange(cw), np.arange(ch))
    M.SX = (px + 0.5 - ax).ravel(); M.SU = (ay - (py + 0.5)).ravel()
    M.O_ = M.SX[:, None] * M.R_ + M.SU[:, None] * M.U_ - 300 * M.F_
    M.D_ = np.tile(M.F_, (M.O_.shape[0], 1))


def proj(p, yaw, ax, ay):
    q = M.Rz(-yaw) @ np.asarray(p, float)
    return np.array([ax + q @ M.R_, ay - q @ M.U_]), q @ M.F_ + 300


TREE = np.array([6.5, 26.0, 0.0])
TS = 1.7     # trunk base, character-local (in front, slightly to the left of the blade)
nrm = M.nrm

# ---------------- character frames ----------------
# name, seconds, pose, chips phase (None / 0 / 1)
def ax_(grip, d, b):
    return dict(grip=grip, d=d, b=b)


CHAR = [
    ("ready", 0.30, dict(axe=ax_((-8, 6, 18), (0.2, 0.6, 0.8), (1, 0, 0)), two_hand=True, lean=6), None),
    ("raise", 0.15, dict(axe=ax_((-9, 1, 27), (-0.5, -0.2, 0.85), (1, 0, 0)), two_hand=True, twist=-18, lean=0), None),
    ("raise_high", 0.12, dict(axe=ax_((-9, -3, 33), (-0.4, -0.6, 0.7), (1, 0, 0)), two_hand=True, twist=-30, lean=-4,
                              head_pitch=4), None),
    ("swing", 0.08, dict(axe=ax_((-8, 3, 20), (-0.6, 0.8, 0.1), (0.8, 0.6, 0)), two_hand=True, twist=-5, lean=8), None),
    ("impact", 0.12, dict(axe=ax_((-5, 7, 17), (0.3, 1, 0.0), (1, -0.3, 0)), two_hand=True, twist=14, lean=12,
                          head_pitch=10), 0),
    ("recoil", 0.15, dict(axe=ax_((-6, 4, 18), (0.1, 1, 0.1), (1, -0.3, 0)), two_hand=True, twist=8, lean=8), 1),
    ("wipe_brow", 0.60, dict(axe=ax_((-11, 7, 19), (0, 0.2, -1), (0.4, 1, 0)), Lh=(2, 9, 41), head_pitch=-6,
                             eyes_closed=True, lean=0), None),
    ("timber_watch", 0.40, dict(pel=(0, -2, 16), axe=ax_((-8, 5, 18), (0.2, 0.6, 0.8), (1, 0, 0)), two_hand=True,
                                head_pitch=-12, lean=-4, Lf=(6, 1, 3), Rf=(-6, -5, 3)), None),
    ("timber_roar", 0.80, dict(axe=ax_((-9, 0, 46), (-0.2, 0.1, 1), (1, 0, 0)), Lh=(13, 3, 41), head_pitch=-16,
                               lean=-8, Lf=(7, 2, 3), Rf=(-7, -2, 3)), None),
]
STANCE = dict(Lf=(6, 4, 3), Rf=(-6, -3, 3), tail=(1, -3, -9))


def chips(contact, phase, seed=4):
    r = np.random.default_rng(seed)
    pts = []
    for k in range(9):
        v = nrm((r.uniform(-1, 1), r.uniform(-1.2, -0.2), r.uniform(0.2, 1.2)))
        t = (0.35 + 0.25 * r.random()) if phase == 0 else (0.9 + 0.5 * r.random())
        p = contact + v * 14 * t + np.array([0, 0, -9 * t * t])
        if phase == 1 and k % 3 == 0:
            continue
        pts.append((p, CHIP[k % 3], k % 4 == 0))
    return pts


def char_frames(dname):
    yaw = math.radians(45 * DIRS.index(dname))
    set_cell(192, 144, 96, 100)
    out = []
    for name, s, pose, ph in CHAR:
        P = dict(STANCE); P.update(pose)
        pr, dc, st = M.build_char(P)
        img = M.render(pr, dc, yaw, (0, 0, 0), st)
        bz = M.render.last_depth
        if ph is not None:
            ax = pose['axe']; g = np.array(ax['grip'], float); d = nrm(ax['d'])
            b = M.frame_from(d, ax['b'])[:, 0]
            contact = g + 17 * d + 5.6 * b
            for p, col, big in chips(contact, ph):
                (x, y), z = proj(p, yaw, 96, 100)
                for dx, dy in ([(0, 0), (1, 0)] if big else [(0, 0)]):
                    X, Y = int(x) + dx, int(y) + dy
                    if 0 <= X < 192 and 0 <= Y < 144 and (img[Y, X, 3] == 0 or z < bz[Y, X]):
                        img[Y, X] = (*col, 255)
        out.append(img)
    return out


# ---------------- tree ----------------
def tree_prims(lean=0.0, cut=False, fall=None):
    base = []
    trunk = [M.Cap((0, 0, 0), (0, 0, 31), 4.4, 'bark', 1), M.Ell((0, 0, 1.5), (6.6, 6.6, 3), 'bark', 1)]
    for a in range(5):
        t = a * 2 * math.pi / 5 + 0.4
        trunk.append(M.Cap((0, 0, 1.5), (7.5 * math.cos(t), 7.5 * math.sin(t), 0), 1.8, 'bark', 1))
    branches = [M.Cap((0, 0, 24), (8, 2, 33), 1.6, 'bark', 1), M.Cap((0, 0, 27), (-7, -3, 35), 1.5, 'bark', 1)]
    leaves = []
    for c, r, m in [((0, 0, 40), (14, 14, 10), 'leaf'), ((8, 3, 36), (9, 9, 7), 'leafdk'), ((-8, -2, 37), (9, 9, 7), 'leafdk'),
                    ((2, -7, 44), (9, 9, 7), 'leaf'), ((-3, 6, 46), (9, 9, 7), 'leaf'), ((0, 0, 51), (8, 8, 6), 'leaf'),
                    ((5, 6, 41), (8, 8, 6), 'leafdk'), ((-6, 5, 40), (7, 7, 6), 'leaf')]:
        leaves.append(M.Ell(c, r, m, 2))
    upper = trunk[:1] + branches + leaves
    lower = trunk[1:]
    if cut:
        stump = [M.Cap((0, 0, 0), (0, 0, 4.5), 4.4, 'bark', 1), M.Ell((0, 0, 5.4), (4.2, 4.2, 0.7), 'cutwood', 1)] + lower
        if fall is None:
            return scale(stump)
        R = M.Rx(-math.radians(fall)); piv = np.array([0, 0, 5.0])
        up = [M.Cap((0, 0, 5.5), (0, 0, 31), 4.4, 'bark', 1)] + branches + leaves
        up = [p.xf(R, piv - R @ piv) for p in up]
        return scale(stump + up)
    R = M.Rx(-math.radians(lean)); piv = np.array([0, 0, 2.0])
    return scale([p.xf(R, piv - R @ piv) for p in upper] + lower)


def scale(ps):
    out = []
    for p in ps:
        if isinstance(p, M.Ell):
            out.append(M.Ell(p.c * TS, p.r * TS, p.mat, p.grp, p.R))
        else:
            out.append(M.Cap(p.a * TS, p.b * TS, p.r * TS, p.mat, p.grp))
    return out


TREE_FRAMES = [  # name, s, kwargs, fx
    ("idle", 0.3, dict(), None),
    ("hit_a", 0.12, dict(lean=3.5), "leaves0"),
    ("hit_b", 0.15, dict(lean=-2.0), "leaves1"),
    ("crack", 0.15, dict(cut=True, fall=8), "leaves0"),
    ("fall_1", 0.12, dict(cut=True, fall=30), "leaves1"),
    ("fall_2", 0.10, dict(cut=True, fall=60), None),
    ("fall_3", 0.40, dict(cut=True, fall=86), "dust"),
    ("stump", 0.60, dict(cut=True), None),
]


def leaf_tex(img, seed):
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    hv = ((xx * 73856093) ^ (yy * 19349663) ^ seed) % 97
    for m in ('leaf', 'leafdk'):
        pal = M.PAL[m]
        for k in range(3):
            sel = np.all(img[..., :3] == pal[k], -1) & (hv < 14)
            img[sel, :3] = pal[k + 1]
            sel2 = np.all(img[..., :3] == pal[k + 1], -1) & (hv > 90)
            img[sel2, :3] = pal[k]
    return img


def tree_frames(dname):
    yaw = math.radians(45 * DIRS.index(dname))
    set_cell(240, 208, 120, 140)
    out = []
    for name, s, kw, fx in TREE_FRAMES:
        img = M.render(tree_prims(**kw), [], yaw, (0, 0, 0), [])
        bz = M.render.last_depth
        img = leaf_tex(img, 5)
        r = np.random.default_rng(len(name))
        if fx and fx.startswith("leaves"):
            ph = int(fx[-1])
            for k in range(7):
                p = np.array([r.uniform(-14, 14), r.uniform(-14, 14), 34 - ph * 9 - r.uniform(0, 8)])
                (x, y), z = proj(p * TS, yaw, 120, 140)
                X, Y = int(x), int(y)
                if 0 <= X < 239 and 0 <= Y < 208:
                    img[Y, X] = (*LEAFP[k % 2], 255); img[Y, X + 1] = (*LEAFP[(k + 1) % 2], 255)
        if fx == "dust":
            for k in range(14):
                t = r.uniform(8, 58)
                p = np.array([r.uniform(-9, 9), t, r.uniform(0.5, 3)])
                (x, y), z = proj(p * TS, yaw, 120, 140)
                X, Y = int(x), int(y)
                for dx, dy in ((0, 0), (1, 0), (0, 1)):
                    if 0 <= X + dx < 240 and 0 <= Y + dy < 208 and (img[Y + dy, X + dx, 3] == 0 or z < bz[Y + dy, X + dx]):
                        img[Y + dy, X + dx] = (206, 192, 168, 255) if dy == 0 else (176, 160, 136, 255)
        out.append(img)
    return out


# ---------------- timeline ----------------
HITS = 4
def timeline():
    seq = [0]
    for h in range(HITS):
        seq += [1, 2, 3, 4, 5]
        if h == 1:
            seq.append(6)
    seq += [7, 8]
    return seq


def tree_timeline(seq):
    """tree frame + duration for each character frame; the last hit starts the fall"""
    out = []
    last_imp = max(i for i, f in enumerate(seq) if f == 4)
    for i, f in enumerate(seq):
        s = CHAR[f][1]
        if i > last_imp:
            continue
        out.append([{4: 1, 5: 2}.get(f, 0), s])
    out[-1] = [2, out[-1][1]]
    for k in (3, 4, 5, 6):
        out.append([k, TREE_FRAMES[k][1]])
    rest = sum(CHAR[f][1] for f in seq) - sum(x[1] for x in out)
    out.append([7, round(max(rest, 0.2), 3)])
    return out


if __name__ == "__main__":
    DST = "chop_out"; os.makedirs(DST, exist_ok=True)
    bases = {}
    for dn in DIRS:
        frs = char_frames(dn)
        Image.fromarray(np.concatenate(frs, 1)).save(f"{DST}/hero_minotaur_{dn}_chop.png")
        tfs = tree_frames(dn)
        Image.fromarray(np.concatenate(tfs, 1)).save(f"{DST}/drzewo_{dn}_chop.png")
        (x, y), _ = proj(TREE, math.radians(45 * DIRS.index(dn)), 96, 100)
        bases[dn] = [round(float(x), 1), round(float(y), 1)]
        print(dn, flush=True)
    seq = timeline()
    meta = {
        "files": "hero_minotaur_{dir}_chop.png - frames side by side (character + wood chips)",
        "cell": [192, 144], "feet_anchor": [96, 100],
        "frames": [{"i": i, "name": c[0], "s": c[1]} for i, c in enumerate(CHAR)],
        "segments": {"ready": [0, 0], "chop_loop": [1, 5], "impact_frame": 4, "rest": [6, 6], "timber": [7, 8]},
        "default_timeline": seq,
        "default_length_s": round(sum(CHAR[f][1] for f in seq), 3),
        "tree": {
            "files": "drzewo_{dir}_chop.png - 8 frames side by side; {dir} = the minotaur's facing (the tree falls away from him)",
            "cell": [240, 208], "trunk_anchor": [120, 140],
            "frames": [{"i": i, "name": t[0], "s": t[1]} for i, t in enumerate(TREE_FRAMES)],
            "segments": {"idle": [0, 0], "hit": [1, 2], "fall": [3, 6], "stump": [7, 7]},
            "base_in_character_cell": bases,
            "default_timeline": tree_timeline(seq),
        },
        "tree_rule": "chop only when a tree's trunk base lands on tree.base_in_character_cell (relative to the feet anchor); "
                     "on every impact frame (4) play tree hit_a/hit_b; after the last hit play fall then keep the stump",
        "draw_order": "y-sort the tree with the character by their ground points; in N/NE/NW the tree is behind the minotaur",
    }
    json.dump(meta, open(f"{DST}/chop.json", "w"), indent=1)
    print("ok", meta["default_length_s"])
