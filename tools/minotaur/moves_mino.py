"""Minotaur hero - combat moves: bull charge (horns, running) and spinning axe attack (3 turns).
Cell 192x144, feet anchor (96,100), 8 directions. Sheets run in place; the game moves the character."""
import json, math, os
import numpy as np
from PIL import Image
import mino as M
from chop_mino import set_cell, proj

DIRS = M.DIRS
nrm = M.nrm
CW, CH, AX, AY = 192, 144, 96, 100
DUST = [(214, 200, 174), (182, 166, 140), (150, 134, 112)]
STEAM = [(240, 242, 246), (206, 212, 222)]
SPARK = [(255, 236, 140), (255, 190, 70), (255, 255, 230)]
TRAIL = [(250, 252, 255), (210, 226, 240), (160, 184, 206)]
BACK_AXE = dict(grip=(4, -11, 13), d=(-0.5, 0, 0.86), b=(1, 0, 0), back=True)


def back_axe(lean=0.0, pel=(0, 0, 16)):
    Rt = M.Rx(-math.radians(lean))
    g = np.array(pel, float) + Rt @ np.array([4, -11, -3.0])
    return dict(grip=tuple(g), d=tuple(Rt @ np.array([-0.5, 0, 0.86])), b=(1, 0, 0), back=True)


def head_point(P, local):
    pel = np.array(P.get('pel', (0, 0, 16)), float)
    Rt = M.Rz(math.radians(P.get('twist', 0))) @ M.Rx(-math.radians(P.get('lean', 0)))
    Rh = Rt @ M.Rx(-math.radians(P.get('head_pitch', 7)))
    return pel + Rt @ np.array([0, 1.5, 26.5]) + Rh @ np.array(local, float)


def paint(img, bz, p3, yaw, col, big=False, force=False):
    (x, y), z = proj(p3, yaw, AX, AY)
    for dx, dy in ([(0, 0), (1, 0), (0, 1), (1, 1)] if big else [(0, 0)]):
        X, Y = int(x) + dx, int(y) + dy
        if 0 <= X < CW and 0 <= Y < CH and (force or img[Y, X, 3] == 0 or z < bz[Y, X] - 0.5):
            img[Y, X] = (*col, 255)


# ------------------------------------------------------------------ charge
def run_pose(k):
    ph = k * math.pi / 3
    def leg(sx, a):
        return (sx * 5.5, 1 + 11 * math.sin(a), 3 + 7 * max(0.0, math.cos(a)))
    pel = (0, 2, 16.6 + 1.4 * math.cos(2 * ph))
    return dict(pel=pel, lean=30, head_pitch=32, Lf=leg(1, ph), Rf=leg(-1, ph + math.pi),
                Lh=(12.5, 4 - 7 * math.sin(ph), 19 + 2 * math.cos(ph)), Rh=(-12.5, 4 + 7 * math.sin(ph), 19 - 2 * math.cos(ph)),
                axe=back_axe(30, pel), tail=(1.5 * math.sin(ph), -9, -1))


CHARGE = [  # name, s, pose, fx
    ("snort", 0.25, dict(lean=22, head_pitch=30, Lf=(6, 4, 3), Rf=(-6, -3, 3), Lh=(12, 6, 17), Rh=(-12, 6, 17),
                         axe=back_axe(22), tail=(2, -6, -4)), "steam"),
    ("paw", 0.25, dict(lean=24, head_pitch=32, Lf=(6, 4, 3), Rf=(-6, -8, 5), Lh=(12, 6, 17), Rh=(-12, 6, 17),
                       axe=back_axe(22), tail=(-2, -6, -4)), "paw"),
] + [("run_%d" % (k + 1), 0.07, run_pose(k), "run%d" % k) for k in range(6)] + [
    ("ram", 0.18, dict(pel=(0, 4, 15), lean=36, head_pitch=26, Lf=(6, 6, 3), Rf=(-6, -6, 3), Lh=(12, 10, 18),
                       Rh=(-12, 10, 18), axe=back_axe(22), tail=(0, -9, 2)), "impact"),
    ("toss", 0.30, dict(pel=(0, 1, 16), lean=4, head_pitch=-22, Lf=(6, 3, 3), Rf=(-6, -3, 3), Lh=(13, 5, 20),
                        Rh=(-13, 5, 20), axe=back_axe(22), tail=(0, -4, -8)), "steam"),
]


def charge_frames(dname):
    yaw = math.radians(45 * DIRS.index(dname))
    r = np.random.default_rng(3)
    out = []
    for name, s, P, fx in CHARGE:
        pr, dc, st = M.build_char(P)
        img = M.render(pr, dc, yaw, (0, 0, 0), st); bz = M.render.last_depth
        if fx == "steam":
            for sx in (1, -1):
                n0 = head_point(P, (sx * 2.2, 13.5, -3.5))
                for j in range(3):
                    paint(img, bz, n0 + np.array([sx * (1 + j), 2 + 2.5 * j, -1 - 0.8 * j]), yaw, STEAM[j % 2], big=j > 0)
        if fx == "paw":
            for j in range(6):
                paint(img, bz, np.array([-6 + r.uniform(-3, 3), -10 - r.uniform(0, 6), r.uniform(0.5, 4)]), yaw, DUST[j % 3], big=j % 2 == 0)
        if fx and fx.startswith("run"):
            k = int(fx[3:])
            # dust puffs kicked up behind the feet + speed streaks behind the body
            for sx, a in ((1, k * math.pi / 3), (-1, k * math.pi / 3 + math.pi)):
                if math.cos(a) < -0.3:     # foot pushing off
                    for j in range(4):
                        paint(img, bz, np.array([sx * 5.5 + r.uniform(-2, 2), -6 - 3 * j - r.uniform(0, 2), 1.5 + j * 0.8]),
                              yaw, DUST[min(j, 2)], big=j < 2)
            for j, (sx, z) in enumerate([(9, 30), (-9, 26), (2, 38)]):
                for t in range(5 + j):
                    paint(img, bz, np.array([sx, -12 - t * 2 - (k % 2) * 2, z]), yaw, TRAIL[min(t // 2, 2)])
        if fx == "impact":
            for sx in (1, -1):
                tip = head_point(P, (sx * 14.6, 3.4, 18.4))
                for v in [(0, 3, 0), (2, 2, 2), (-2, 2, 2), (0, 2, 3), (3, 2, -1), (-3, 2, -1)]:
                    for t in (1.0, 2.0):
                        paint(img, bz, tip + np.array(v) * t, yaw, SPARK[int(t) % 3], force=True)
            for j in range(10):
                paint(img, bz, np.array([r.uniform(-10, 10), 22 + r.uniform(-3, 6), r.uniform(0.5, 5)]), yaw, DUST[j % 3], big=True)
        out.append(img)
    return out


# ------------------------------------------------------------------ spin
SPIN_STEPS = 8
SPIN_POSE = dict(lean=12, head_pitch=12, Lf=(8, 2, 3), Rf=(-8, -2, 3), two_hand=True,
                 axe=dict(grip=(-16, 5, 25), d=(-1, 0.2, 0.04), b=(0, 0, 1)), tail=(4, -6, -5))
SPIN = [("windup", 0.25, dict(lean=4, twist=-45, head_pitch=6, Lf=(8, 2, 3), Rf=(-8, -3, 3), two_hand=True,
                              axe=dict(grip=(-12, -4, 27), d=(-0.6, -0.8, 0.1), b=(0, 0, 1)), tail=(-3, -4, -7)), 0)] + \
       [("spin_%d" % (k + 1), 0.05, SPIN_POSE, k) for k in range(SPIN_STEPS)] + \
       [("recover", 0.35, dict(lean=14, head_pitch=14, Lf=(8, 3, 3), Rf=(-8, -3, 3), two_hand=True,
                               axe=dict(grip=(-6, 12, 16), d=(0.3, 0.9, -0.3), b=(1, 0, 0)), tail=(-4, -5, -6)), 0)]


def spin_frames(dname):
    base = math.radians(45 * DIRS.index(dname))
    out = []
    for i, (name, s, P, k) in enumerate(SPIN):
        yaw = base + (math.radians(45 * k) if name.startswith("spin") else 0)
        pr, dc, st = M.build_char(P)
        img = M.render(pr, dc, yaw, (0, 0, 0), st); bz = M.render.last_depth
        if name.startswith("spin"):
            ax = P['axe']; g = np.array(ax['grip'], float); d = nrm(ax['d'])
            # smear of the blade over the last ~60 degrees, outer edge brightest
            for j, back in enumerate(np.linspace(8, 80, 48)):
                Rb = M.Rz(math.radians(back))       # earlier in the turn = rotated the other way in body space
                age = j / 47
                for rr in np.arange(12.0, 25.5, 1.0):
                    outer = (rr - 12) / 13.5
                    if outer < age * 0.9:           # the smear thins towards its tail
                        continue
                    for dz in (-2.5, -1.25, 0, 1.25, 2.5):
                        if age > 0.55 and (j + int(dz * 2)) % 2:
                            continue
                        col = TRAIL[0] if outer > 0.75 and age < 0.5 else TRAIL[1] if age < 0.7 else TRAIL[2]
                        paint(img, bz, Rb @ (g + rr * d) + np.array([0, 0, dz]), yaw, col)
            # dust ring around the feet
            for a in range(0, 360, 30):
                t = math.radians(a + 15 * k)
                paint(img, bz, np.array([11 * math.cos(t), 11 * math.sin(t), 0.8]), yaw, DUST[(a // 30) % 3])
        out.append(img)
    return out


def timelines():
    run = list(range(2, 8))
    charge_tl = [0, 1] + run * 5 + [8, 9]          # 5 strides x 0.42 s = 2.1 s of running
    spin_tl = [0] + list(range(1, 9)) * 3 + [9]    # exactly 3 full turns
    return charge_tl, spin_tl


if __name__ == "__main__":
    set_cell(CW, CH, AX, AY)
    DST = "moves_out"; os.makedirs(DST, exist_ok=True)
    for dn in DIRS:
        Image.fromarray(np.concatenate(charge_frames(dn), 1)).save(f"{DST}/hero_minotaur_{dn}_charge.png")
        Image.fromarray(np.concatenate(spin_frames(dn), 1)).save(f"{DST}/hero_minotaur_{dn}_spin.png")
        print(dn, flush=True)
    ctl, stl = timelines()
    meta = {
        "cell": [CW, CH], "feet_anchor": [AX, AY], "directions": DIRS,
        "charge": {
            "files": "hero_minotaur_{dir}_charge.png - frames side by side",
            "frames": [{"i": i, "name": c[0], "s": c[1]} for i, c in enumerate(CHARGE)],
            "segments": {"windup": [0, 1], "run_loop": [2, 7], "ram": [8, 8], "toss": [9, 9]},
            "default_timeline": ctl,
            "default_length_s": round(sum(CHARGE[i][1] for i in ctl), 3),
            "default_run_s": round(sum(CHARGE[i][1] for i in ctl if 2 <= i <= 7), 3),
            "movement": "the sheet runs in place: during run_loop move the character along its facing "
                        "(about 150 px/s suggested); ram (8) is the horn hit - apply damage/knockback there",
        },
        "spin": {
            "files": "hero_minotaur_{dir}_spin.png - frames side by side",
            "frames": [{"i": i, "name": c[0], "s": c[1]} for i, c in enumerate(SPIN)],
            "segments": {"windup": [0, 0], "turn": [1, 8], "recover": [9, 9]},
            "turn_steps": SPIN_STEPS,
            "default_turns": 3,
            "default_timeline": stl,
            "default_length_s": round(sum(SPIN[i][1] for i in stl), 3),
            "note": "each turn = frames 1-8 (45 degrees each, axe leading, blade smear + dust ring); "
                    "{dir} is the facing at the start and the end of the attack. Hit everything within reach on every frame of a turn.",
        },
    }
    json.dump(meta, open(f"{DST}/combat_moves.json", "w"), indent=1)
    print("ok", meta["charge"]["default_length_s"], meta["spin"]["default_length_s"])
