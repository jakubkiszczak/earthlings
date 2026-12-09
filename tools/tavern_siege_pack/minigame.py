"""Boat-building minigame mock-ups (Glastemia, pixel art). Screens 400x225, saved x3.
0 overview, 1 bending ribs, 2 nailing planks (rhythm), 3 caulking seams (trace), 4 launch: plug the leaks, 5 result."""
import math, os
import numpy as np
from PIL import Image
import mino as M
import chop_mino as CM
import boats as B
import pixui as U
import ships as SHIPS
from catapult import Box
from mino import Ell, Cap

SW, SH, SC = 400, 225, 3
DST = 'minigra_out'
YAW = math.radians(90 + 12)            # almost side-on view of the boat on the trestles


def canvas():
    im = np.zeros((SH, SW, 4), np.uint8); im[..., 3] = 255
    return im


# ------------------------------------------------------------------ backgrounds
def shipyard(im):
    """inside the shipyard: plank wall, window to the sea, floor, tool rack, lantern"""
    rng = np.random.default_rng(4)
    for x in range(0, SW, 14):                                   # wall boards
        c = (118, 80, 50) if (x // 14) % 2 else (110, 74, 46)
        U.rect(im, x, 0, x + 14, 150, c)
        U.rect(im, x + 13, 0, x + 14, 150, (70, 44, 28))
        for k in range(3):
            y = int(rng.integers(5, 140)); U.rect(im, x + 4, y, x + 9, y + 1, (96, 62, 38))
    U.rect(im, 0, 22, SW, 26, (86, 56, 34)); U.rect(im, 0, 22, SW, 23, (140, 98, 60))      # beam
    # window with the sea
    wx0, wy0, wx1, wy1 = 262, 34, 372, 104
    U.rect(im, wx0 - 4, wy0 - 4, wx1 + 4, wy1 + 4, (70, 44, 28))
    for y in range(wy0, wy1):
        t = (y - wy0) / (wy1 - wy0)
        col = (150, 200, 232) if t < 0.45 else ((130, 186, 224) if t < 0.58 else ((64, 128, 176) if t < 0.8 else (50, 108, 156)))
        U.rect(im, wx0, y, wx1, y + 1, col)
    for k in range(10):
        x = int(rng.integers(wx0, wx1 - 8)); y = int(rng.integers(wy0 + 44, wy1 - 2)); U.rect(im, x, y, x + 6, y + 1, (170, 214, 238))
    U.rect(im, wx0 + 14, wy0 + 12, wx0 + 30, wy0 + 15, (250, 250, 250)); U.rect(im, wx0 + 18, wy0 + 9, wx0 + 26, wy0 + 12, (250, 250, 250))
    U.rect(im, (wx0 + wx1) // 2 - 1, wy0, (wx0 + wx1) // 2 + 1, wy1, (70, 44, 28)); U.rect(im, wx0, (wy0 + wy1) // 2 - 1, wx1, (wy0 + wy1) // 2 + 1, (70, 44, 28))
    # tool rack
    U.rect(im, 20, 44, 120, 48, (84, 54, 32))
    for k, x in enumerate((28, 46, 64, 84, 104)):
        U.rect(im, x, 48, x + 2, 52, (40, 26, 18))
    U.icon(im, 24, 50, 'hammer'); U.icon(im, 42, 52, 'brush'); U.icon(im, 60, 50, 'anchor')
    U.rect(im, 80, 50, 98, 54, (176, 182, 198)); U.rect(im, 80, 54, 98, 55, (120, 126, 144))   # saw blade
    for x in range(80, 98, 2):
        im[55, x] = (120, 126, 144, 255)
    U.rect(im, 98, 49, 104, 56, (150, 104, 62))
    # rope coil + lantern
    U.rect(im, 147, 44, 149, 50, (40, 26, 18))
    for r in range(8, 1, -1):
        for t in np.linspace(0, 2 * math.pi, 60):
            im[int(58 + r * 0.9 * math.sin(t)), int(148 + r * math.cos(t))] = (*((196, 170, 118) if r % 2 else (150, 122, 78)), 255)
    U.rect(im, 222, 30, 223, 44, (40, 26, 18)); U.rect(im, 218, 44, 227, 54, (60, 40, 26)); U.rect(im, 219, 45, 226, 53, (255, 214, 110))
    for y in range(40, 70):                                      # lantern glow on the wall
        for x in range(196, 250):
            d = math.hypot(x - 222, (y - 49) * 1.3)
            if d < 26 and (x + y) % 2 == 0 and d > 9:
                px = im[y, x, :3].astype(int); im[y, x, :3] = np.minimum(255, px + int(26 * (1 - d / 26)))
    # floor
    for y in range(150, SH):
        c = (150, 104, 62) if ((y - 150) // 6) % 2 else (138, 94, 56)
        U.rect(im, 0, y, SW, y + 1, c)
    for y in range(150, SH, 6):
        U.rect(im, 0, y, SW, y + 1, (96, 62, 38))
        off = (y // 6) * 37 % 60
        for x in range(off, SW, 60):
            U.rect(im, x, y, x + 1, y + 6, (96, 62, 38))
    for k in range(40):                                          # sawdust
        x = int(rng.integers(0, SW)); y = int(rng.integers(152, SH)); im[y, x] = (214, 184, 130, 255)


def seaside(im):
    """outside: sky, sea, slipway"""
    for y in range(0, 110):
        t = y / 110
        col = (126 + int(40 * t), 182 + int(30 * t), 226)
        U.rect(im, 0, y, SW, y + 1, col)
    rng = np.random.default_rng(6)
    for (cx, cy, w) in ((60, 26, 40), (230, 18, 56), (330, 40, 34)):
        U.rect(im, cx - w // 2, cy, cx + w // 2, cy + 6, (250, 250, 250)); U.rect(im, cx - w // 3, cy - 4, cx + w // 4, cy, (250, 250, 250))
    U.rect(im, 0, 96, SW, 110, (110, 150, 120))                   # far coast
    for x in range(0, SW, 3):
        h = int(6 + 5 * math.sin(x * 0.05) + 3 * math.sin(x * 0.13))
        U.rect(im, x, 96 - h, x + 3, 100, (96, 136, 106))
    for y in range(110, SH):
        t = (y - 110) / (SH - 110)
        col = (70 - int(16 * t), 138 - int(30 * t), 186 - int(30 * t))
        U.rect(im, 0, y, SW, y + 1, col)
    for k in range(90):
        x = int(rng.integers(0, SW - 10)); y = int(rng.integers(112, SH)); U.rect(im, x, y, x + int(rng.integers(4, 12)), y + 1, (120, 180, 220))
    # wooden slipway on the left
    for k in range(6):
        U.rect(im, 0, 150 + k * 6, 60 - k * 6, 156 + k * 6, (138, 94, 56) if k % 2 else (150, 104, 62))
        U.rect(im, 0, 155 + k * 6, 60 - k * 6, 156 + k * 6, (96, 62, 38))


# ------------------------------------------------------------------ boat renders (2-seat boat, real model)
def boat_img(stage, cell=(240, 120, 120, 84), yaw=YAW, P=None):
    """stage: 'frame' (keel + ribs), 'plank' (half planked), 'hull' (all planks), 'full' (finished, in water)"""
    CW, CH, AX, AY = cell
    CM.set_cell(CW, CH, AX, AY)
    hull, inner, foam = B.boat(2, P or {})
    sp = B.SPEC[2]
    keep = []
    if stage == 'frame':
        keep = [p for p in hull if p.grp == 7] + [p for p in inner if p.grp in (10, 11)]
        keep.append(Cap((0, -sp['L'] * 0.95, -1.5), (0, sp['L'] * 0.95, -1.5), 1.6, 'hulldk', 7))
    elif stage == 'plank':
        for p in hull:
            if p.grp in (1, 2) or p.grp == 7:
                keep.append(p)
            elif p.grp == 3 and ((p.c if hasattr(p, 'c') else p.a)[1] < 8):
                keep.append(p)
        keep += [p for p in inner if p.grp in (10, 11)]
    elif stage == 'hull':
        keep = [p for p in hull if p.grp in (1, 2, 3, 4, 6, 7)] + [p for p in inner if p.grp in (10, 11, 12)]
    else:
        keep = hull + inner + foam
    gc = M.GROUND_CLIP
    M.GROUND_CLIP = stage == 'full'
    lift = np.array([0, 0, 0.0 if stage == 'full' else 6.0])
    keep = [p.xf(np.eye(3), lift) for p in keep]
    img = M.render(keep, [], yaw)
    M.GROUND_CLIP = gc
    return img, (CW, CH, AX, AY)


def paste(im, sprite, x, y):
    s = Image.fromarray(im); s.alpha_composite(Image.fromarray(sprite), (int(x), int(y))); im[:] = np.array(s)


def trestles(im, cx, y):
    for dx in (-60, 56):
        x = cx + dx
        U.rect(im, x - 10, y, x + 14, y + 4, (120, 80, 48)); U.rect(im, x - 10, y, x + 14, y + 1, (168, 118, 72))
        for lx in (x - 8, x + 10):
            U.rect(im, lx, y + 4, lx + 3, y + 22, (100, 66, 40))
        U.rect(im, x - 7, y + 14, x + 12, y + 16, (90, 58, 36))


def hud(im, title, stage_i, time_left, acc, hint):
    U.panel(im, 4, 4, 210, 26)
    U.text(im, 12, 12, title, U.INK)
    U.panel(im, 300, 4, 396, 40)
    U.icon(im, 308, 12, 'clock')
    U.text(im, 322, 13, time_left, U.INK)
    U.text(im, 352, 13, f'{acc}%', (40, 120, 40))
    U.bar(im, 308, 27, 80, 6, acc / 100)
    for k in range(4):                                           # stage dots
        x = 216 + k * 20
        U.rect(im, x, 10, x + 14, 22, (40, 24, 16))
        U.rect(im, x + 1, 11, x + 13, 21, U.GOLD if k < stage_i else ((236, 214, 166) if k == stage_i else (90, 70, 56)))
        U.text_c(im, x + 7, 13, str(k + 1), U.INK if k <= stage_i else (40, 30, 24))
    U.panel(im, 4, 199, 396, 221, 'dark')
    U.text_c(im, 200, 207, hint, U.WHITE)


# ------------------------------------------------------------------ screens
# ------------------------------------------------------------------ boat selection (before the minigame)
def sc_prims(prims, s):
    out = []
    for p in prims:
        if isinstance(p, Ell):
            out.append(Ell(p.c * s, np.asarray(p.r) * s, p.mat, p.grp, p.R))
        elif isinstance(p, Box):
            out.append(Box(p.c * s, p.h * s, p.mat, p.grp, p.R))
        else:
            out.append(Cap(p.a * s, p.b * s, p.r * s, p.mat, p.grp))
    return out


def boat_thumb(n, s, yaw=math.radians(45)):
    """the real boat models (1-2 row boats, 3-4 decked sailboats) rendered at a reduced scale, cropped"""
    if n <= 2:
        hull, inner, foam = B.boat(n, dict(oar=28))
        prims = hull + inner + foam
    else:
        back, mast, bulw, foam = SHIPS.ship(n)
        prims = back + mast + bulw + foam
    CM.set_cell(360, 320, 180, 230)
    gc = M.GROUND_CLIP; M.GROUND_CLIP = True
    img = M.render(sc_prims(prims, s), [], yaw)
    M.GROUND_CLIP = gc
    ys, xs = np.where(img[..., 3] > 0)
    return img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


BOATS = [  # n, name, crew, type, scale (card), need (gold, planks, nails, tar), level
    (1, 'ROWBOAT', 1, 'OARS', 0.62, (50, 20, 60, 2), 1),
    (2, 'LARGE ROWBOAT', 2, 'OARS', 0.50, (150, 40, 120, 4), 5),
    (3, 'SAILBOAT', 3, 'SAIL + RUDDER', 0.30, (600, 90, 250, 10), 10),
    (4, 'LARGE SAILBOAT', 4, 'SAIL + RUDDER', 0.26, (1500, 160, 400, 18), 20),
]
HAVE = (1240, 64, 210, 7)
PLAYER_LV = 12
MATS = [('coin', 'GOLD (FEE)'), ('plank', 'WOOD PLANKS'), ('nail', 'NAILS'), ('tar', 'TAR')]


def screen_select(selected=2):
    im = canvas(); shipyard(im)
    U.panel(im, 4, 4, 396, 24)
    U.text_c(im, 200, 11, 'SHIPYARD - CHOOSE YOUR BOAT', U.INK)
    U.text(im, 322, 11, 'SKILL LV ' + str(PLAYER_LV), (40, 110, 40))
    for k, (n, name, crew, kind, s, need, lv) in enumerate(BOATS):
        x0 = 6 + (k % 2) * 102; y0 = 28 + (k // 2) * 84
        locked = PLAYER_LV < lv
        missing = not locked and any(h < q for h, q in zip(HAVE, need))
        sel = n == selected
        U.panel(im, x0, y0, x0 + 98, y0 + 80, 'parch')
        if sel:                                                  # golden selection frame
            for d in (0, 1):
                U.rect(im, x0 + d, y0 + d, x0 + 98 - d, y0 + 1 + d, U.GOLD); U.rect(im, x0 + d, y0 + 79 - d, x0 + 98 - d, y0 + 80 - d, U.GOLD)
                U.rect(im, x0 + d, y0 + d, x0 + 1 + d, y0 + 80 - d, U.GOLD); U.rect(im, x0 + 97 - d, y0 + d, x0 + 98 - d, y0 + 80 - d, U.GOLD)
        th = boat_thumb(n, s)
        if locked:
            th = th.copy(); th[..., :3] = (th[..., :3] * 0.3 + np.array([40, 30, 26]) * 0.2).astype(np.uint8)
        h, w = th.shape[:2]
        paste(im, th, x0 + 49 - w // 2, y0 + 46 - h)
        U.text_c(im, x0 + 49, y0 + 50, name, U.INK)
        for c in range(crew):
            U.icon(im, x0 + 49 - crew * 5 + c * 10, y0 + 58, 'person')
        if locked:
            U.icon(im, x0 + 45, y0 + 18, 'lock', 1)
            U.text_c(im, x0 + 49, y0 + 68, 'REQUIRES LV ' + str(lv), U.RED)
        elif missing:
            U.text_c(im, x0 + 49, y0 + 68, 'NEED MATERIALS', U.RED)
        else:
            U.text_c(im, x0 + 49, y0 + 68, 'AVAILABLE', U.GREEN_D)
    # detail panel for the selected boat
    n, name, crew, kind, s, need, lv = BOATS[selected - 1]
    U.panel(im, 210, 28, 396, 196)
    th = boat_thumb(n, s * (1.5 if n <= 2 else 1.15))
    h, w = th.shape[:2]
    paste(im, th, 303 - w // 2, 94 - h)
    tw = U.text_w(name); U.rect(im, 303 - tw // 2 - 3, 33, 303 + tw // 2 + 4, 43, U.PARCH)
    U.text_c(im, 303, 35, name, U.INK, 1)
    U.text(im, 220, 98, 'CREW ' + str(crew) + '   ' + kind, U.INK)
    U.text(im, 220, 107, 'BASE DURABILITY 100', U.INK)
    U.rect(im, 218, 116, 388, 117, U.PARCH_D)
    U.text(im, 220, 120, 'REQUIRED', U.INK); U.text(im, 314, 120, 'NEED', U.INK); U.text(im, 344, 120, 'HAVE', U.INK)
    for k, ((ic, label), q, h_) in enumerate(zip(MATS, need, HAVE)):
        y = 130 + k * 11
        U.icon(im, 220, y - 1, ic) if ic != 'tar' else U.icon(im, 219, y - 1, ic)
        U.text(im, 234, y + 1, label, U.INK)
        ok = h_ >= q
        U.text(im, 314, y + 1, f'{q}', U.INK)
        U.text(im, 344, y + 1, f'{h_:,}'.replace(',', ' '), U.GREEN_D if ok else U.RED)
        U.icon(im, 381, y, 'check' if ok else 'cross')
    allok = all(h_ >= q for h_, q in zip(HAVE, need)) and PLAYER_LV >= lv
    col, cold = (U.GREEN, U.GREEN_D) if allok else ((150, 130, 110), (110, 94, 80))
    U.rect(im, 238, 176, 368, 190, (40, 24, 16)); U.rect(im, 239, 177, 367, 189, cold); U.rect(im, 239, 177, 367, 188, col)
    U.rect(im, 239, 177, 367, 179, tuple(min(255, v + 50) for v in col))
    U.text_c(im, 303, 180, 'PAY AND BUILD', U.WHITE)
    U.panel(im, 4, 199, 396, 221, 'dark')
    U.text_c(im, 200, 207, 'PICK A BOAT, PAY THE FEE AND MATERIALS, THEN BUILD IT IN THE MINIGAME', U.WHITE)
    return im


def screen_overview():
    im = canvas(); shipyard(im)
    U.panel(im, 18, 8, 382, 216)
    U.text_c(im, 200, 18, 'SHIPYARD - BOAT BUILDING', U.GOLD, 2)
    U.text_c(im, 200, 36, 'FOUR STAGES, ABOUT 60 SECONDS.', U.INK)
    U.text_c(im, 200, 45, 'THE BETTER YOUR SCORE, THE STURDIER THE BOAT.', U.INK)
    stages = [('1. RIBS', ('STEAM', 'BENDING'), '12 S', '20%'), ('2. PLANKING', ('NAILING', 'PLANKS'), '20 S', '35%'),
              ('3. SEAMS', ('TARRING', 'SEAMS'), '15 S', '25%'), ('4. LAUNCH', ('PLUGGING', 'LEAKS'), '12 S', '20%')]
    for k, (a_, (b1, b2), t, w) in enumerate(stages):
        x = 30 + k * 88
        U.panel(im, x, 56, x + 82, 140, 'dark')
        U.text_c(im, x + 41, 64, a_, U.GOLD)
        cx = x + 41
        if k == 0:
            U.icon(im, cx - 9, 74, 'steam', 2); U.icon(im, cx - 6, 88, 'plank')
        elif k == 1:
            U.icon(im, cx - 12, 74, 'hammer', 2)
        elif k == 2:
            U.icon(im, cx - 12, 76, 'tar', 2)
        else:
            U.icon(im, cx - 7, 76, 'drop', 2)
        U.text_c(im, cx, 100, b1, U.WHITE); U.text_c(im, cx, 109, b2, U.WHITE)
        U.text_c(im, cx, 120, 'TIME ' + t, (200, 190, 170))
        U.text_c(im, cx, 129, 'WEIGHT ' + w, (200, 190, 170))
    U.text_c(im, 200, 147, 'SCORE  >  BOAT CLASS  >  DURABILITY', U.INK)
    tiers = [('0-49%', 'FLIMSY', '60%', (150, 120, 96)), ('50-74%', 'SOLID', '100%', (120, 160, 90)),
             ('75-89%', 'STURDY', '120%', (80, 140, 200)), ('90-100%', 'MASTERWORK', '140% + MARK', U.GOLD)]
    for k, (r, n, d, c) in enumerate(tiers):
        x = 30 + k * 88
        U.rect(im, x, 157, x + 82, 189, (40, 24, 16)); U.rect(im, x + 1, 158, x + 81, 188, c)
        U.rect(im, x + 1, 158, x + 81, 160, tuple(min(255, v + 40) for v in c))
        U.text_c(im, x + 41, 162, r, U.INK)
        U.text_c(im, x + 41, 171, n, (30, 20, 14))
        U.text_c(im, x + 41, 180, d, U.INK)
    U.rect(im, 146, 194, 254, 208, (40, 24, 16)); U.rect(im, 147, 195, 253, 207, U.GREEN_D); U.rect(im, 147, 195, 253, 206, U.GREEN)
    U.rect(im, 147, 195, 253, 197, (150, 220, 120))
    U.text_c(im, 200, 198, 'START BUILDING', U.WHITE)
    return im


def screen_bend():
    im = canvas(); shipyard(im)
    b, (CW, CH, AX, AY) = boat_img('frame')
    trestles(im, 150, 150)
    paste(im, b, 150 - AX, 152 - AY)
    hud(im, 'STAGE 1: RIBS - STEAM BENDING', 0, '0:51', 86, 'HOLD [SPACE], RELEASE WHEN THE NEEDLE IS IN THE GREEN')
    # steam box + plank on a bending form (right side)
    U.panel(im, 262, 48, 392, 194)
    U.text_c(im, 327, 56, 'RIB 4/6', U.INK)
    U.rect(im, 276, 70, 378, 98, (90, 60, 38)); U.rect(im, 278, 72, 376, 96, (120, 82, 52))
    U.text_c(im, 327, 80, 'STEAM BOX', (236, 214, 166))
    for k in range(5):
        U.icon(im, 280 + k * 20, 60 - (k % 2) * 3, 'steam')
    # bending form + bent plank (arc)
    cx, cy, R = 327, 160, 38
    for t in np.linspace(math.pi * 1.08, math.pi * 1.92, 120):
        for dr in range(0, 4):
            x = int(cx + (R + dr) * math.cos(t)); y = int(cy + (R + dr) * math.sin(t) * 0.55)
            im[y, x] = (*((196, 146, 92) if dr < 2 else (150, 104, 62)), 255)
    for t in np.linspace(math.pi * 1.08, math.pi * 1.92, 6):
        x = int(cx + (R + 5) * math.cos(t)); y = int(cy + (R + 5) * math.sin(t) * 0.55)
        U.rect(im, x - 1, y - 1, x + 2, y + 2, (176, 182, 198))
    # gauge (semicircle) with green target and needle
    gx, gy, GR = 327, 186, 30
    for t in np.linspace(math.pi, 2 * math.pi, 200):
        for dr in range(0, 6):
            x = int(gx + (GR - dr) * math.cos(t)); y = int(gy + (GR - dr) * math.sin(t))
            zone = U.GREEN if 1.62 * math.pi < t < 1.74 * math.pi else ((220, 190, 70) if 1.52 * math.pi < t < 1.84 * math.pi else (150, 70, 52))
            im[y, x] = (*(zone if dr < 5 else (40, 24, 16)), 255)
    a = 1.67 * math.pi
    for r in np.arange(0, GR - 2, 0.5):
        im[int(gy + r * math.sin(a)), int(gx + r * math.cos(a))] = (40, 24, 16, 255)
    U.rect(im, gx - 2, gy - 2, gx + 3, gy + 1, (40, 24, 16))
    U.text(im, 270, 120, 'PERFECT!', U.GREEN_D)
    # finished ribs counter
    for k in range(6):
        U.icon(im, 12 + k * 14, 32, 'check' if k < 3 else 'nail') if False else None
    U.panel(im, 4, 30, 120, 60)
    U.text(im, 12, 38, 'RIBS', U.INK)
    for k in range(6):
        U.rect(im, 12 + k * 17, 48, 26 + k * 17, 54, (40, 24, 16))
        U.rect(im, 13 + k * 17, 49, 25 + k * 17, 53, U.GREEN if k < 3 else ((220, 190, 70) if k == 3 else (110, 90, 70)))
    return im


def screen_nail():
    im = canvas(); shipyard(im)
    b, (CW, CH, AX, AY) = boat_img('plank')
    trestles(im, 170, 150)
    paste(im, b, 170 - AX, 152 - AY)
    hud(im, 'STAGE 2: PLANKING - NAILING', 1, '0:34', 91, 'STRIKE [LMB] WHEN THE HAMMER IS ON GOLD')
    # nail heads along the top edge of the plank being fitted (projected from the real hull)
    sp = B.SPEC[2]; ox, oy = 170 - AX, 152 - AY
    CM.set_cell(CW, CH, AX, AY)
    tc = B.tocam_local(YAW)[:2]
    zz = -4 + 3 * (sp['H'] + 4) / 4 + 6.0 - 0.6
    sx = 1 if tc[0] > 0 else -1
    nails = []
    for y in (-40, -30, -20, -10, 0, 7):
        w = B.outline(y, sp['L'], sp['W'] * (0.70 + 0.30 * 3 / 4)) + 0.8
        (x, yy), _ = CM.proj(np.array([sx * w, y, zz]), YAW, AX, AY)
        nails.append((int(x + ox), int(yy + oy)))
    for k, (x, y) in enumerate(nails):
        if k < 4:
            U.rect(im, x, y, x + 2, y + 2, (176, 182, 198)); im[y, x] = (240, 240, 250, 255)
        else:
            for t in np.linspace(0, 2 * math.pi, 18):
                im[int(y + 1 + 3.5 * math.sin(t)), int(x + 1 + 3.5 * math.cos(t))] = (*(U.GOLD if k == 4 else (236, 214, 166)), 255)
    hx, hy = nails[4]
    U.icon(im, hx - 6, hy - 26, 'hammer', 2)
    for dx, dy in ((-7, -2), (7, -3), (-5, -7), (6, 4)):                      # impact sparks
        U.rect(im, hx + dx, hy + dy, hx + dx + 2, hy + dy + 2, U.GOLD)
    # rhythm track
    U.panel(im, 60, 160, 340, 194, 'dark')
    tx0, tx1, ty = 70, 330, 172
    U.rect(im, tx0, ty, tx1, ty + 12, (30, 18, 12)); U.rect(im, tx0 + 1, ty + 1, tx1 - 1, ty + 11, (88, 70, 58))
    for zx in (110, 190, 270):
        U.rect(im, zx - 9, ty + 1, zx + 9, ty + 11, (220, 190, 70)); U.rect(im, zx - 4, ty + 1, zx + 4, ty + 11, U.GOLD)
        U.rect(im, zx - 4, ty + 1, zx + 4, ty + 3, (255, 240, 160))
    U.icon(im, 184, ty - 5, 'hammer')
    U.rect(im, 189, ty - 2, 191, ty + 14, U.WHITE)
    U.text(im, 70, 184, 'PLANK 5/8', U.WHITE)
    U.text(im, 250, 184, 'COMBO x6', U.GOLD)
    U.panel(im, 4, 30, 120, 60)
    U.text(im, 12, 38, 'NAILS', U.INK)
    for k in range(8):
        U.icon(im, 12 + k * 13, 46, 'nail')
    return im


def seam_points(stage_img_info):
    pass


def screen_tar():
    im = canvas(); shipyard(im)
    b, (CW, CH, AX, AY) = boat_img('hull')
    trestles(im, 170, 150)
    ox, oy = 170 - AX, 152 - AY
    paste(im, b, ox, oy)
    hud(im, 'STAGE 3: TARRING THE SEAMS', 2, '0:19', 89, 'DRAG THE BRUSH [LMB] ALONG THE GLOWING SEAM')
    # glowing seam along the lower strake (projected from the real hull outline)
    sp = B.SPEC[2]
    pts = []
    for y in np.linspace(-sp['L'] * 0.9, sp['L'] * 0.9, 90):
        w = B.outline(y, sp['L'], sp['W'] * (0.70 + 0.30 * 2 / 4)) + 1.2
        (x, yy), dep = CM.proj(np.array([w, y, -4 + 2 * (sp['H'] + 4) / 4 + 6.0]), YAW, AX, AY)
        (x2, yy2), dep2 = CM.proj(np.array([-w, y, -4 + 2 * (sp['H'] + 4) / 4 + 6.0]), YAW, AX, AY)
        pts.append((x2 + ox, yy2 + oy) if dep2 < dep else (x + ox, yy + oy))
    n = len(pts); done = int(n * 0.55)
    for i, (x, y) in enumerate(pts):
        X, Y = int(x), int(y)
        if i < done:
            U.rect(im, X, Y - 1, X + 2, Y + 1, (26, 22, 26))
            if i % 4 == 0:
                im[Y - 1, X] = (80, 74, 80, 255)
        else:
            im[Y, X] = (*(U.GOLD if (i // 3) % 2 == 0 else (255, 240, 170)), 255)
            if i % 2 == 0:
                im[Y - 1, X] = (255, 236, 150, 255)
    x, y = pts[done]
    U.icon(im, int(x) - 1, int(y) - 15, 'brush', 2)
    for k in range(3):                                                         # drips
        U.rect(im, int(pts[done - 8 - k * 9][0]), int(pts[done - 8 - k * 9][1]) + 1, int(pts[done - 8 - k * 9][0]) + 1, int(pts[done - 8 - k * 9][1]) + 3 + k, (26, 22, 26))
    U.icon(im, 300, 150, 'tar', 2)
    U.panel(im, 4, 30, 140, 72)
    U.text(im, 12, 38, 'SEAM 3/4', U.INK)
    U.text(im, 12, 48, 'OFF THE LINE: 2', (170, 60, 50))
    U.text(im, 12, 58, 'TAR', U.INK); U.bar(im, 50, 57, 80, 7, 0.62, (60, 56, 64), (30, 28, 32))
    return im


def screen_leaks():
    im = canvas(); seaside(im)
    b, (CW, CH, AX, AY) = boat_img('full', cell=(260, 130, 130, 92), P=dict(oar=28))
    paste(im, b, 210 - AX, 150 - AY)
    hud(im, 'STAGE 4: LAUNCH - LEAKS', 3, '0:07', 92, 'CLICK THE LEAKS BEFORE THE BOAT FILLS UP!')
    for k, (x, y, live) in enumerate(((168, 140, 1), (205, 146, 1), (246, 141, 0), (226, 132, 1))):
        if live:
            for j in range(6):                                                 # water spouts
                U.rect(im, x + j * 2 - 5, y - 6 - (6 - abs(j - 3)) * 2, x + j * 2 - 3, y - 4, (180, 220, 240))
            U.rect(im, x - 1, y - 3, x + 2, y, (240, 250, 255))
            for t in np.linspace(0, 2 * math.pi, 18):
                im[int(y - 8 + 9 * math.sin(t) * 0.6), int(x + 9 * math.cos(t))] = (*U.GOLD, 255)
        else:
            U.icon(im, x - 5, y - 5, 'patch')
    cxl, cyl = 205, 146                                                         # cursor holding an oakum patch
    U.icon(im, cxl + 6, cyl - 20, 'patch')
    for j, row in enumerate(["K.....", "KK....", "KWK...", "KWWK..", "KWWWK.", "KWWKKK", "KKWK..", "...KK."]):
        for i, ch in enumerate(row):
            if ch != '.':
                im[cyl - 12 + j, cxl + 2 + i] = ((30, 20, 14, 255) if ch == 'K' else (250, 246, 232, 255))
    U.panel(im, 4, 30, 132, 72)
    U.text(im, 12, 38, 'PLUGGED 7/10', U.INK)
    U.text(im, 12, 50, 'WATER IN BOAT', U.INK)
    U.bar(im, 12, 60, 110, 7, 0.22, U.BLUE, (50, 96, 150))
    return im


def screen_result():
    im = canvas(); seaside(im)
    b, (CW, CH, AX, AY) = boat_img('full', cell=(260, 130, 130, 92), yaw=math.radians(45 + 90), P=dict(oar=28))
    paste(im, b, 300 - AX, 168 - AY)
    for (x, y) in ((262, 104), (318, 112), (344, 130), (286, 126)):              # golden glints
        U.rect(im, x, y - 3, x + 1, y + 4, U.GOLD); U.rect(im, x - 3, y, x + 4, y + 1, U.GOLD); im[y, x] = (255, 255, 255, 255)
    U.panel(im, 12, 10, 236, 214)
    U.text_c(im, 124, 20, 'BOAT COMPLETE!', U.GOLD, 2)
    for k in range(4):
        U.icon(im, 88 + k * 13, 40, 'star')
    U.text_c(im, 124, 54, 'SCORE 92%', U.INK, 2)
    rows = [('RIBS', 88), ('PLANKING', 95), ('TARRING', 89), ('LAUNCH', 94)]
    for k, (n, v) in enumerate(rows):
        y = 76 + k * 14
        U.text(im, 24, y, n, U.INK)
        U.bar(im, 100, y - 1, 90, 7, v / 100, U.GOLD if v >= 90 else U.GREEN, U.GOLD_D if v >= 90 else U.GREEN_D)
        U.text(im, 196, y, f'{v}%', U.INK)
    U.rect(im, 22, 134, 226, 160, (40, 24, 16)); U.rect(im, 23, 135, 225, 159, U.GOLD); U.rect(im, 23, 135, 225, 137, (255, 236, 150))
    U.text_c(im, 124, 140, 'CLASS: MASTERWORK', (60, 36, 16))
    U.text_c(im, 124, 150, 'DURABILITY 140 / 100', (60, 36, 16))
    U.text(im, 24, 170, '+ GOLDEN SHIPYARD MARK ON THE BOW', U.INK)
    U.text(im, 24, 182, '+ 35 CRAFTING XP', U.INK)
    U.text_c(im, 124, 200, '[LAUNCH THE BOAT]', U.WOODF_D)
    return im


if __name__ == "__main__":
    os.makedirs(DST, exist_ok=True)
    screens = [('0_wybor_lodzi', screen_select), ('0b_wybor_brak_materialow', lambda: screen_select(3)), ('1_przeglad', screen_overview), ('2_wregi_giecie', screen_bend), ('3_poszycie_rytm', screen_nail),
               ('4_smolowanie_szwow', screen_tar), ('5_wodowanie_przecieki', screen_leaks), ('6_wynik', screen_result)]
    imgs = []
    for name, fn in screens:
        im = fn()
        Image.fromarray(im).save(f'{DST}/minigra_{name}.png')
        Image.fromarray(im).resize((SW * SC, SH * SC), Image.NEAREST).save(f'{DST}/minigra_{name}_x3.png')
        imgs.append(im)
        print(name, flush=True)
    sheet = Image.new('RGBA', (SW * 2 + 6, SH * 4 + 18), (30, 20, 14, 255))  # 8 screens
    for k, im in enumerate(imgs):
        sheet.alpha_composite(Image.fromarray(im), ((k % 2) * (SW + 6), (k // 2) * (SH + 6)))
    sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(f'{DST}/minigra_wszystkie_ekrany_x2.png')
