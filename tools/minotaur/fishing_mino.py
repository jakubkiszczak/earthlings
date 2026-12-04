"""Minotaur hero - fishing animation in the Glastemia fishing format.
Cell 192x144, feet anchor (96,100), 19 frames, same timing/segments as fishing.json of wojownik_piwo.
Body + hands are the 3D minotaur model; rod, line, bobber, fish and water fx are 2D pixel overlays
depth-tested against the body so back views hide the gear correctly."""
import json, math, os
import numpy as np
from PIL import Image
import mino as M

CW, CH, AX, AY = 192, 144, 96, 100
M.CW, M.CH, M.AX, M.AY = CW, CH, AX, AY
px, py = np.meshgrid(np.arange(CW), np.arange(CH))
M.SX = (px + 0.5 - AX).ravel(); M.SU = (AY - (py + 0.5)).ravel()
M.O_ = M.SX[:, None] * M.R_ + M.SU[:, None] * M.U_ - 300 * M.F_
M.D_ = np.tile(M.F_, (M.O_.shape[0], 1))

OUT = (22, 16, 18)
ROD = [(60, 36, 20), (104, 66, 34), (150, 104, 56)]
LINE = (226, 228, 220)
BOB = [(200, 40, 40), (240, 90, 80), (246, 244, 236)]
RIP = (210, 236, 246)
FISH = [(40, 70, 96), (84, 130, 160), (150, 196, 214), (226, 240, 246)]
ROD_LEN, CAST_D = 40.0, 64.0
AZ = math.radians(35)          # cast goes 35 deg to the character's right of straight ahead
H = np.array([-math.sin(AZ), math.cos(AZ), 0.0])
UP = np.array([0, 0, 1.0])
DIRS = M.DIRS

FRAMES = [  # name, s, elev, bobber, fx   (identical to wojownik_piwo fishing.json)
    ("cast_ready", 0.25, 40, ("tip",), {}),
    ("cast_back", 0.20, 115, ("tip",), {}),
    ("cast_swing", 0.12, 60, ("fly", 0.10), {}),
    ("cast_release", 0.10, 25, ("fly", 0.45), {}),
    ("cast_fly", 0.12, 22, ("fly", 0.85), {}),
    ("cast_land", 0.15, 25, ("water", 0), {"splash": 0, "ripple": 2}),
    ("wait_1", 0.40, 28, ("water", 0), {"ripple": 4}),
    ("wait_2", 0.40, 30, ("water", 1), {"ripple": 7}),
    ("wait_3", 0.40, 29, ("water", 0), {"ripple": 10}),
    ("wait_4", 0.40, 27, ("water", 0), {}),
    ("bite_1", 0.12, 24, ("water", 2), {"ripple": 3}),
    ("bite_2", 0.12, 20, ("water", 4), {"ripple": 6, "splash": 0}),
    ("bite_3", 0.10, 22, ("water", 3), {"ripple": 9}),
    ("strike", 0.12, 80, ("water", 2), {"taut": True, "splash": 1}),
    ("reel_1", 0.15, 75, None, {"taut": True, "fish": 0.15, "splash": 2, "ripple": 5}),
    ("reel_2", 0.15, 80, None, {"taut": True, "fish": 0.6, "ripple": 9}),
    ("reel_3", 0.15, 68, None, {"taut": True, "fish": 1.0}),
    ("catch_1", 0.45, 62, None, {"hang": 0}),
    ("catch_2", 0.50, 60, None, {"hang": 1}),
]
TIMELINE = list(range(0, 6)) + [6, 7, 8, 9, 6, 7, 8, 9] + [10, 11, 12] + [13, 14, 15, 16] + [17, 18]

# body pose per frame: grip (right hand on the butt), lean, twist, head pitch, pelvis z, reel crank offset
BODY = [
    dict(grip=(-6, 8, 22), lean=3),
    dict(grip=(-6, 0, 35), lean=-8, twist=-10, head_pitch=-2),
    dict(grip=(-6, 7, 30), lean=6),
    dict(grip=(-6, 11, 24), lean=12, head_pitch=6),
    dict(grip=(-6, 11, 23), lean=10, head_pitch=6),
    dict(grip=(-6, 10, 22), lean=7),
    dict(grip=(-6, 9, 21), lean=4, pz=16.0),
    dict(grip=(-6, 9, 20.6), lean=4, pz=15.6, head_pitch=8),
    dict(grip=(-6, 9, 20.4), lean=4, pz=15.4, head_pitch=9),
    dict(grip=(-6, 9, 20.8), lean=4, pz=15.8, head_pitch=8),
    dict(grip=(-6, 10, 21), lean=9, head_pitch=12),
    dict(grip=(-6, 11, 20), lean=11, head_pitch=13),
    dict(grip=(-6, 10, 21), lean=9, head_pitch=12),
    dict(grip=(-6, 4, 30), lean=-10, head_pitch=-4),
    dict(grip=(-6, 5, 28), lean=-6, crank=0),
    dict(grip=(-6, 5, 28), lean=-6, crank=1),
    dict(grip=(-6, 5, 28), lean=-5, crank=2),
    dict(grip=(-6, 6, 27), lean=-2, head_pitch=-6),
    dict(grip=(-6, 6, 27), lean=-2, head_pitch=-4, pz=15.6),
]


def rod_dir(elev):
    e = math.radians(elev)
    return math.cos(e) * H + math.sin(e) * UP


def pose_for(i):
    b = BODY[i]
    g = np.array(b['grip'], float); d = rod_dir(FRAMES[i][2])
    lh = g + 7 * d
    if 'crank' in b:   # left hand turning the reel
        a = b['crank'] * 2 * math.pi / 3
        lh = g + 3 * d + np.array([2.5 + 1.5 * math.cos(a), 0, 1.5 * math.sin(a)])
    return dict(pel=(0, 0, b.get('pz', 16)), lean=b.get('lean', 0), twist=b.get('twist', 0),
                head_pitch=b.get('head_pitch', 7), Lf=(6, 3, 3), Rf=(-6, -2, 3),
                Rh=tuple(g), Lh=tuple(lh),
                axe=dict(grip=(4, -11, 13), d=(-0.5, 0, 0.86), b=(1, 0, 0), back=True),
                tail=(1, -3, -9)), g, d


# ---------------- 2D overlay layer with depth ----------------
class Layer:
    def __init__(s):
        s.c = np.zeros((CH, CW, 4), np.uint8); s.z = np.full((CH, CW), np.inf)

    def put(s, x, y, col, z, a=255):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < CW and 0 <= y < CH:
            s.c[y, x] = (*col, a); s.z[y, x] = min(s.z[y, x], z)

    def outline(s):
        m = s.c[..., 3] > 0
        n = np.zeros_like(m); zn = np.full_like(s.z, np.inf)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            r = np.roll(np.roll(m, dy, 0), dx, 1); rz = np.roll(np.roll(s.z, dy, 0), dx, 1)
            n |= r; zn = np.minimum(zn, rz)
        o = n & ~m
        s.c[o] = (*OUT, 255); s.z[o] = zn[o]


def proj(p, yaw):
    q = M.Rz(-yaw) @ p
    sx, su = q @ M.R_, q @ M.U_
    return np.array([AX + sx, AY - su]), q @ M.F_ + 300


def seg(L, a, b, za, zb, colf, sag=0, n=None, alpha=255):
    n = n or int(max(abs(b[0] - a[0]), abs(b[1] - a[1]))) + 1
    for i in range(n + 1):
        t = i / n
        L.put(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t), colf(t), za + (zb - za) * t, alpha)


def draw_rod(L, butt, tip, zb, zt):
    n = int(max(abs(tip[0] - butt[0]), abs(tip[1] - butt[1]))) + 1
    for i in range(n + 1):
        t = i / n; x = butt[0] + (tip[0] - butt[0]) * t; y = butt[1] + (tip[1] - butt[1]) * t; z = zb + (zt - zb) * t
        L.put(x, y, ROD[0] if t < 0.18 else ROD[1] if t < 0.7 else ROD[2], z)
        if t < 0.35:
            L.put(x + 1, y, ROD[0] if t < 0.18 else ROD[1], z)
    rx, ry = butt + (tip - butt) * 0.2
    for dx, dy in ((0, 1), (1, 1), (0, 2), (1, 2)):
        L.put(rx + dx, ry + dy, (150, 156, 170) if dy == 1 else (96, 100, 112), zb + (zt - zb) * 0.2)


def bobber(L, p, z, sink=0):
    x, y = int(round(p[0])), int(round(p[1]))
    for dx, dy, c in [(0, -2, BOB[1]), (-1, -1, BOB[0]), (0, -1, BOB[1]), (1, -1, BOB[0]), (-1, 0, BOB[2]), (0, 0, BOB[2]),
                      (1, 0, BOB[2]), (0, 1, BOB[2]), (0, -3, (40, 30, 30))]:
        if dy + sink <= 1:
            L.put(x + dx, y + dy + sink, c, z)


def ripple(L, p, r, z, a=200):
    k = int(2 * math.pi * r * 1.5) + 8
    for i in range(k):
        t = 2 * math.pi * i / k
        if r > 4 and int(t * 4) % 3 == 0:
            continue
        L.put(p[0] + r * math.cos(t), p[1] + 2 + r * 0.38 * math.sin(t), RIP, z, a)


def splash(L, p, k, z):
    for i, (dx, h) in enumerate([(-3, 3), (-1, 5), (1, 6), (3, 4), (0, 7), (-4, 2), (4, 2)]):
        if i > 2 + k:
            break
        L.put(p[0] + dx * (1 + 0.3 * k), p[1] - h * (0.6 + 0.4 * k) + k, RIP, z)
        L.put(p[0] + dx * (1 + 0.3 * k), p[1] - h * (0.6 + 0.4 * k) + k + 1, (160, 210, 230), z)


FISH_H = ["..ooo...", ".ohhbbo.o", "obbbbbboo", ".obbbdo.o", "..ooo..."]


def fish(L, p, z, flip=False, vertical=False, wig=0):
    cmap = {"o": FISH[0], "h": FISH[3], "b": FISH[1], "d": FISH[2]}
    for j, r in enumerate(FISH_H):
        for i, ch in enumerate(r):
            if ch == ".":
                continue
            if vertical:
                x = p[0] - 2 + j + (wig if i > 5 else 0); y = p[1] + (len(r) - 1 - i if flip else i)
            else:
                x = p[0] + ((len(r) - 1 - i) if flip else i) - 4; y = p[1] + j - 2
            L.put(x, y, cmap[ch], z)
    if vertical:
        L.put(p[0], p[1] + 1, (20, 20, 20), z)
    else:
        L.put(p[0] + (-2 if flip else 2), p[1] - 1, (20, 20, 20), z)


def comp(img, bodyz, L):
    m = (L.c[..., 3] > 0) & ((img[..., 3] == 0) | (L.z < bodyz))
    a = L.c[..., 3:4].astype(float) / 255
    img[m, :3] = (L.c[m, :3] * a[m] + img[m, :3] * (1 - a[m])).astype(np.uint8)
    img[m, 3] = 255


def frames_for(dname):
    yaw = math.radians(45 * DIRS.index(dname))
    water3 = H * CAST_D
    water, zw = proj(water3, yaw)
    out = []
    for i, (name, dur, elev, bob, fx) in enumerate(FRAMES):
        pose, g, d = pose_for(i)
        pr, dc, st = M.build_char(pose)
        img = M.render(pr, dc, yaw, (0, 0, 0), st)
        bz = M.render.last_depth
        butt, zb = proj(g - 5 * d, yaw)
        tip3 = g + ROD_LEN * d
        tip, zt = proj(tip3, yaw)
        wl, gl, ll = Layer(), Layer(), Layer()
        if "ripple" in fx:
            ripple(wl, water, fx["ripple"], zw, 200 if fx["ripple"] < 8 else 130)
        if "splash" in fx:
            splash(wl, water, fx["splash"], zw)
        if bob is not None:
            if bob[0] == "tip":
                end = tip + np.array([0, 6]); seg(ll, tip, end, zt, zt, lambda t: LINE, alpha=220); bobber(gl, end, zt)
            elif bob[0] == "fly":
                t = bob[1]
                end = tip + (water - tip) * t - np.array([0, 22 * 4 * t * (1 - t)])
                ze = zt + (zw - zt) * t
                seg(ll, tip, end, zt, ze, lambda t: LINE, sag=4, n=40, alpha=220); bobber(gl, end, ze)
            else:
                seg(ll, tip, water, zt, zw, lambda t: LINE, sag=0 if fx.get("taut") else 6, n=40, alpha=220)
                bobber(wl, water, zw, sink=bob[1])
        if "fish" in fx:
            t = fx["fish"]
            p = water + (tip + np.array([0, 4]) - water) * t - np.array([0, 16 * 4 * t * (1 - t)])
            zf = zw + (zt - zw) * t
            seg(ll, tip, p, zt, zf, lambda t: LINE, n=40, alpha=220)
            if t >= 1.0:
                fish(gl, (p[0], p[1] + 1), zf, vertical=True)
            else:
                fish(gl, p, zf, flip=bool(water[0] > tip[0]))
        if "hang" in fx:
            p = tip + np.array([0, 6]); seg(ll, tip, p, zt, zt, lambda t: LINE, alpha=220)
            fish(gl, (p[0], p[1] + 1), zt, vertical=True, flip=bool(fx["hang"]), wig=1 if fx["hang"] else -1)
        draw_rod(gl, butt, tip, zb, zt)
        gl.outline()
        lm = (ll.c[..., 3] > 0) & (gl.c[..., 3] == 0)
        gl.c[lm] = ll.c[lm]; gl.z[lm] = ll.z[lm]
        comp(img, bz, wl)
        comp(img, bz, gl)
        out.append(img)
    return out, (float(water[0]), float(water[1]))


if __name__ == "__main__":
    DST = "fishing_out"; os.makedirs(DST, exist_ok=True)
    waters = {}
    for dn in DIRS:
        frs, w = frames_for(dn)
        waters[dn] = w
        Image.fromarray(np.concatenate(frs, 1)).save(f"{DST}/hero_minotaur_{dn}_fishing.png")
        print(dn, flush=True)
    meta = {
        "files": "hero_minotaur_{dir}_fishing.png - frames side by side",
        "cell": [CW, CH], "feet_anchor": [AX, AY],
        "note_cell": "bigger cell than the walk sheet (82x93) because of the rod, line and bobber; "
                     "place it so the feet anchor matches the character's ground position",
        "frames": [{"i": i, "name": f[0], "s": f[1]} for i, f in enumerate(FRAMES)],
        "segments": {"cast": [0, 5], "wait_loop": [6, 9], "bite": [10, 12], "reel": [13, 16], "catch": [17, 18]},
        "default_timeline": TIMELINE,
        "default_length_s": round(sum(FRAMES[i][1] for i in TIMELINE), 3),
        "bobber_on_water": {d: [round(waters[d][0], 1), round(waters[d][1], 1)] for d in DIRS},
        "water_rule": "cast only when bobber_on_water (relative to the feet anchor) lands on a water tile",
        "back_views": "rod, line, bobber and fish are depth-tested against the body, so whatever is behind the minotaur is hidden in every direction",
        "gear": "two hands on the rod, the battle axe is slung across the back while fishing",
    }
    json.dump(meta, open(f"{DST}/fishing.json", "w"), indent=1)
    print("ok", meta["default_length_s"])
