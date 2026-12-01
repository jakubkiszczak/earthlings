"""Glastemia - fishing animation (6 s) with a rod for the bald warrior (wojownik_piwo).
Cell 192x144, feet anchor (96,100). The water itself comes from the map; the sheet has the character, rod,
line, bobber, ripples, splash and the fish. Back views draw the gear behind the body."""
import json, math, os, sys
import numpy as np
from PIL import Image

sys.argv = [sys.argv[0], "npc_in", "drinker_tmp"] if len(sys.argv) < 3 else sys.argv
import make_drinker as M

DST = "fishing_out"
os.makedirs(DST, exist_ok=True)
CW, CH = 192, 144
FX_, FY_ = 96, 100                  # feet anchor in the fishing cell
OX, OY = FX_ - 41, FY_ - 82         # where the 82x93 character cell is pasted
DIRS = M.DIRS
FWD = {"S": (0.0, 1.0), "SE": (0.71, 0.71), "E": (1.0, 0.0), "NE": (0.71, -0.71),
       "N": (0.0, -1.0), "NW": (-0.71, -0.71), "W": (-1.0, 0.0), "SW": (-0.71, 0.71)}
# front/back views: rod and cast go diagonally to the side, otherwise the rod points at the camera
FWD["S"] = (0.62, 0.78); FWD["N"] = (0.62, -0.78)
OUT = M.OUT
ROD = [(60, 36, 20), (104, 66, 34), (150, 104, 56)]
LINE = (226, 228, 220)
BOB = [(200, 40, 40), (240, 90, 80), (246, 244, 236)]
RIP = (210, 236, 246)
FISH = [(40, 70, 96), (84, 130, 160), (150, 196, 214), (226, 240, 246), (230, 110, 60)]
ROD_LEN, CAST_D = 40, 66

def put(c, x, y, col, a=255):
    x, y = int(round(x)), int(round(y))
    if 0 <= x < CW and 0 <= y < CH: c[y, x] = (*col, a)

def line(c, a, b, col, a_=255, w=1):
    n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1]))) + 1
    for i in range(n + 1):
        t = i / n; x = a[0] + (b[0] - a[0]) * t; y = a[1] + (b[1] - a[1]) * t
        put(c, x, y, col, a_)
        if w > 1: put(c, x + 1, y, col, a_)

def outline_layer(lay):
    m = lay[..., 3] > 0
    n = np.zeros_like(m)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)): n |= np.roll(np.roll(m, dy, 0), dx, 1)
    lay[n & ~m] = (*OUT, 255)
    return lay

def ground(fx, fy, d):          # ground-plane offset -> screen (y squashed for the top-down view)
    return fx * d, fy * 0.5 * d

def rod_tip(hand, d, elev):
    fx, fy = FWD[d]
    e = math.radians(elev)
    gx, gy = ground(fx, fy, ROD_LEN * math.cos(e))
    return hand[0] + gx, hand[1] + gy - ROD_LEN * math.sin(e)

def draw_rod(lay, hand, tip):
    # butt/handle 2 px, then the blank tapering to the tip
    n = int(max(abs(tip[0] - hand[0]), abs(tip[1] - hand[1]))) + 1
    for i in range(n + 1):
        t = i / n; x = hand[0] + (tip[0] - hand[0]) * t; y = hand[1] + (tip[1] - hand[1]) * t
        col = ROD[0] if t < 0.18 else (ROD[1] if t < 0.7 else ROD[2])
        put(lay, x, y, col)
        if t < 0.35: put(lay, x + 1, y, ROD[0] if t < 0.18 else ROD[1])
    # reel
    rx, ry = hand[0] + (tip[0] - hand[0]) * 0.12, hand[1] + (tip[1] - hand[1]) * 0.12
    for dx, dy in ((0, 1), (1, 1), (0, 2), (1, 2)): put(lay, rx + dx, ry + dy, (150, 156, 170) if dy == 1 else (96, 100, 112))

def draw_line(lay, tip, end, sag):
    n = 40
    for i in range(n + 1):
        t = i / n
        x = tip[0] + (end[0] - tip[0]) * t
        y = tip[1] + (end[1] - tip[1]) * t + sag * 4 * t * (1 - t)
        put(lay, x, y, LINE, 220)

def bobber(lay, p, sink=0):
    x, y = int(round(p[0])), int(round(p[1]))
    pts = [(0, -2, BOB[1]), (-1, -1, BOB[0]), (0, -1, BOB[1]), (1, -1, BOB[0]), (-1, 0, BOB[2]), (0, 0, BOB[2]),
           (1, 0, BOB[2]), (0, 1, BOB[2]), (0, -3, (40, 30, 30))]
    for dx, dy, c in pts:
        if dy + sink <= 1: put(lay, x + dx, y + dy + sink, c)

def ripple(lay, p, r, a=200):
    for i in range(int(2 * math.pi * r * 1.5) + 8):
        t = 2 * math.pi * i / (int(2 * math.pi * r * 1.5) + 8)
        if r > 4 and int(t * 4) % 3 == 0: continue
        put(lay, p[0] + r * math.cos(t), p[1] + 2 + r * 0.38 * math.sin(t), RIP, a)

def splash(lay, p, k):
    for i, (dx, h) in enumerate([(-3, 3), (-1, 5), (1, 6), (3, 4), (0, 7), (-4, 2), (4, 2)]):
        if i > 2 + k: break
        put(lay, p[0] + dx * (1 + 0.3 * k), p[1] - h * (0.6 + 0.4 * k) + k, RIP)
        put(lay, p[0] + dx * (1 + 0.3 * k), p[1] - h * (0.6 + 0.4 * k) + k + 1, (160, 210, 230))

FISH_H = ["..ooo...",
          ".ohhbbo.o",
          "obbbbbboo",
          ".obbbdo.o",
          "..ooo..."]
def fish(lay, p, flip=False, vertical=False, wig=0):
    rows = FISH_H
    cmap = {"o": FISH[0], "h": FISH[3], "b": FISH[1], "d": FISH[2]}
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch == ".": continue
            c = cmap[ch]
            if vertical:   # hanging head-down from the line
                x = p[0] - 2 + j + (wig if i > 5 else 0); y = p[1] + (len(r) - 1 - i if flip else i)
            else:
                x = p[0] + ((len(r) - 1 - i) if flip else i) - 4; y = p[1] + j - 2
            put(lay, x, y, c)
    if vertical: put(lay, p[0], p[1] + 1, (20, 20, 20))     # eye
    else: put(lay, p[0] + (-2 if flip else 2) - 0, p[1] - 1, (20, 20, 20))

# ---------------------------------------------------------------- frames
# (name, seconds, rod elevation, bobber: None|('tip')|('fly',t)|('water',sink), fx dict)
FRAMES = [
    ("cast_ready",   0.25,  40, ("tip",), {}),
    ("cast_back",    0.20, 115, ("tip",), {}),
    ("cast_swing",   0.12,  60, ("fly", 0.10), {}),
    ("cast_release", 0.10,  25, ("fly", 0.45), {}),
    ("cast_fly",     0.12,  22, ("fly", 0.85), {}),
    ("cast_land",    0.15,  25, ("water", 0), {"splash": 0, "ripple": 2}),
    ("wait_1",       0.40,  28, ("water", 0), {"ripple": 4}),
    ("wait_2",       0.40,  30, ("water", 1), {"ripple": 7}),
    ("wait_3",       0.40,  29, ("water", 0), {"ripple": 10}),
    ("wait_4",       0.40,  27, ("water", 0), {}),
    ("bite_1",       0.12,  24, ("water", 2), {"ripple": 3}),
    ("bite_2",       0.12,  20, ("water", 4), {"ripple": 6, "splash": 0}),
    ("bite_3",       0.10,  22, ("water", 3), {"ripple": 9}),
    ("strike",       0.12,  80, ("water", 2), {"taut": True, "splash": 1}),
    ("reel_1",       0.15,  75, None, {"taut": True, "fish": 0.15, "splash": 2, "ripple": 5}),
    ("reel_2",       0.15,  80, None, {"taut": True, "fish": 0.6, "ripple": 9}),
    ("reel_3",       0.15,  68, None, {"taut": True, "fish": 1.0}),
    ("catch_1",      0.45,  62, None, {"hang": 0}),
    ("catch_2",      0.50,  60, None, {"hang": 1}),
]
TIMELINE = (list(range(0, 6)) + [6, 7, 8, 9, 6, 7, 8, 9] + [10, 11, 12] + [13, 14, 15, 16] + [17, 18])

def hand_pos(d, side, shoulder):
    fx, fy = FWD[d]
    cx = 41 + fx * 7
    return (cx + OX, shoulder[1] + OY + 5 + (1 if fy > 0 else 0))

def frame_for(body82, d, side, shoulder, back):
    out = []
    fx, fy = FWD[d]
    feet = (FX_, FY_)
    hand = hand_pos(d, side, shoulder)
    gx, gy = ground(fx, fy, CAST_D)
    water = (feet[0] + gx, feet[1] + gy)
    for name, dur, elev, bob, fxs in FRAMES:
        c = np.zeros((CH, CW, 4), np.uint8)
        c[OY:OY + 93, OX:OX + 82] = body82
        gear = np.zeros_like(c)
        lines = np.zeros_like(c)
        tip = rod_tip(hand, d, elev)
        if "fish" in fxs or "hang" in fxs: tip = rod_tip(hand, d, elev)
        # water fx first (on the water surface)
        wfx = np.zeros_like(c)
        if "ripple" in fxs: ripple(wfx, water, fxs["ripple"], 200 if fxs["ripple"] < 8 else 130)
        if "splash" in fxs: splash(wfx, water, fxs["splash"])
        # line + bobber
        if bob is not None:
            if bob[0] == "tip":
                end = (tip[0], tip[1] + 6); draw_line(lines, tip, end, 0); bobber(gear, end)
            elif bob[0] == "fly":
                t = bob[1]
                end = (tip[0] + (water[0] - tip[0]) * t, tip[1] + (water[1] - tip[1]) * t - 22 * 4 * t * (1 - t))
                draw_line(lines, tip, end, 4); bobber(gear, end)
            else:
                taut = fxs.get("taut", False)
                draw_line(lines, tip, water, 0 if taut else 6); bobber(wfx, water, sink=bob[1])
        if "fish" in fxs:
            t = fxs["fish"]
            p = (water[0] + (tip[0] - water[0]) * t, water[1] + (tip[1] + 4 - water[1]) * t - 16 * 4 * t * (1 - t))
            draw_line(lines, tip, p, 0)
            if t >= 1.0: fish(gear, (p[0], p[1] + 1), vertical=True, wig=0)
            else: fish(gear, p, flip=(water[0] > tip[0]))
        if "hang" in fxs:
            p = (tip[0], tip[1] + 6)
            draw_line(lines, tip, p, 0)
            fish(gear, (p[0], p[1] + 1), vertical=True, flip=bool(fxs["hang"]), wig=1 if fxs["hang"] else -1)
        draw_rod(gear, hand, tip)
        # fist on the handle
        for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)): put(gear, hand[0] + dx - 1, hand[1] + dy - 1, M.SKIN[4] if dy == 0 else M.SKIN[3])
        gear = outline_layer(gear)
        lm = (lines[..., 3] > 0) & (gear[..., 3] == 0); gear[lm] = lines[lm]
        wfx_m = wfx[..., 3] > 0
        if back:
            # everything is in front of the character (away from the camera) -> behind the body
            m = (gear[..., 3] > 0) & (c[..., 3] == 0); c[m] = gear[m]
            m = wfx_m & (c[..., 3] == 0); c[m] = wfx[m]
        else:
            m = wfx_m & (c[..., 3] == 0); c[m] = wfx[m]
            m = gear[..., 3] > 0; c[m] = gear[m]
        out.append(c)
    return out, water

def build():
    LM = M.all_landmarks()
    _nc = {}
    bodies = {}
    for d in ["N", "S", "SE", "E", "NE"]:
        sh = np.array(Image.open(f"npc_in/npc_straznik_{d}.png").convert("RGBA"))
        frs = [sh[:, i * 82:(i + 1) * 82].copy() for i in range(sh.shape[1] // 82)]
        convs = [M.convert(f.copy(), d, LM[d][i]) for i, f in enumerate(frs)]
        if d == "N": convs = M.symmetrize(convs, LM[d], d); _nc["N"] = convs
        if d == "S": convs = M.build_front(convs, LM["S"], _nc["N"])
        L0 = LM[d][0]
        g = L0["grip"] or (30, 62); side = -1 if g[0] < 41 else 1
        bt = L0["body_top"]
        base = M.clean_and_outline(convs[0].copy())
        xs = np.nonzero(M.opaque(base)[bt + 2] & ~M.is_col(base, OUT)[bt + 2])[0]
        shoulder = ((xs.min() + 1) if side < 0 else (xs.max() - 1), bt + 3)
        body = M.clean_and_outline(M.erase_hanging_arm(base.copy(), L0, side))
        # arm reaching forward to the rod handle (drawn into the body so it is part of the character)
        bodies[d] = (body, side, shoulder)
    sheets, waters = {}, {}
    for d in ["S", "SE", "E", "NE", "N"]:
        body, side, shoulder = bodies[d]
        back = d in ("N", "NE")
        frames, water = frame_for(body, d, side, shoulder, back)
        # the arm: shoulder -> hand
        fx, fy = FWD[d]
        hand = hand_pos(d, side, shoulder)
        arm = M.arm_layer(shoulder[0], shoulder[1], hand[0] - OX, hand[1] - OY)
        for f in frames:
            a = np.zeros_like(f); a[OY:OY + 93, OX:OX + 82] = arm
            m = a[..., 3] > 0
            if back: m &= f[..., 3] == 0
            f[m] = a[m]
        sheets[d] = frames; waters[d] = water
    def flip(frs):
        return [np.roll(f[:, ::-1], 1, axis=1) for f in frs]
    for d, m_ in {"SW": "SE", "W": "E", "NW": "NE"}.items():
        sheets[d] = flip(sheets[m_]); w = waters[m_]; waters[d] = (CW - w[0], w[1])
    for d in DIRS:
        Image.fromarray(np.concatenate(sheets[d], 1)).save(f"{DST}/npc_wojownik_piwo_{d}_fishing.png")
    meta = {
        "files": "npc_wojownik_piwo_{dir}_fishing.png - frames side by side",
        "cell": [CW, CH], "feet_anchor": [FX_, FY_],
        "note_cell": "bigger cell than the walk sheet (82x93) because of the rod, line and bobber; "
                     "place it so the feet anchor matches the character's ground position",
        "frames": [{"i": i, "name": f[0], "s": f[1]} for i, f in enumerate(FRAMES)],
        "segments": {"cast": [0, 5], "wait_loop": [6, 9], "bite": [10, 12], "reel": [13, 16], "catch": [17, 18]},
        "default_timeline": TIMELINE,
        "default_length_s": round(sum(FRAMES[i][1] for i in TIMELINE), 3),
        "bobber_on_water": {d: [round(waters[d][0], 1), round(waters[d][1], 1)] for d in DIRS},
        "water_rule": "cast only when bobber_on_water (relative to the feet anchor) lands on a water tile",
        "back_views": "N, NE, NW draw the rod, line and fish behind the body (they are further from the camera)",
    }
    json.dump(meta, open(f"{DST}/fishing.json", "w"), indent=1)
    print("ok", meta["default_length_s"])

if __name__ == "__main__":
    build()
