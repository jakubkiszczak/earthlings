"""Siege workshop minigame mock-ups (Glastemia, pixel art, English UI): choose a machine (ladder, catapult, ram, balloon),
pay the materials, then a 3-stage ~60 s minigame; the score sets durability (and a performance bonus)."""
import math, os
import numpy as np
from PIL import Image
import mino as M
import chop_mino as CM
import pixui as U
import minigame as MG
import catapult as K
import siege2 as S2
import siege_ladder as SL
from mino import Ell, Cap, Rx, Rz, nrm
from catapult import Box

SW, SH, SC = MG.SW, MG.SH, MG.SC
DST = 'warsztat_minigra_out'
paste, canvas = MG.paste, MG.canvas


# ------------------------------------------------------------------ renders
def fit_render(prims, maxw, maxh, yaw=math.radians(45), clip=True):
    """render real model prims auto-scaled to fit maxw x maxh, cropped"""
    def rend(s):
        CM.set_cell(520, 460, 260, 380)
        gc = M.GROUND_CLIP; M.GROUND_CLIP = clip
        im = M.render(MG.sc_prims(prims, s), [], yaw)
        M.GROUND_CLIP = gc
        ys, xs = np.where(im[..., 3] > 0)
        return im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    a = rend(1.0)
    s = min(maxw / a.shape[1], maxh / a.shape[0]) * 0.98
    return rend(s)


def model(kind, P=None):
    if kind == 'ladder':
        return SL.ladder(P)
    if kind == 'catapult':
        return K.catapult(P)
    if kind == 'ram':
        return S2.ram(P)
    return S2.balloon(dict(P or {}, bob=-S2.B0 + 2), part='all')          # balloon resting just above the ground


# ------------------------------------------------------------------ backgrounds
def workshop(im):
    MG.shipyard(im)
    wx0, wy0, wx1, wy1 = 262, 34, 372, 104                                  # window: fields and a castle instead of the sea
    for y in range(wy0, wy1):
        t = (y - wy0) / (wy1 - wy0)
        U.rect(im, wx0, y, wx1, y + 1, (150, 200, 232) if t < 0.55 else ((110, 160, 96) if t < 0.75 else (96, 146, 80)))
    cx = 318
    U.rect(im, cx - 22, wy0 + 26, cx + 22, wy0 + 40, (120, 120, 132))         # castle silhouette
    for x in (cx - 22, cx - 8, cx + 8):
        U.rect(im, x, wy0 + 18, x + 14, wy0 + 26, (120, 120, 132))
    for x in range(cx - 22, cx + 22, 4):
        U.rect(im, x, wy0 + 24, x + 2, wy0 + 26, (150, 200, 232))
    U.rect(im, cx - 3, wy0 + 32, cx + 3, wy0 + 40, (70, 60, 60))
    U.rect(im, cx + 2, wy0 + 8, cx + 3, wy0 + 18, (60, 50, 50)); U.rect(im, cx + 3, wy0 + 8, cx + 9, wy0 + 12, U.RED)
    U.rect(im, (wx0 + wx1) // 2 - 1, wy0, (wx0 + wx1) // 2 + 1, wy1, (70, 44, 28)); U.rect(im, wx0, (wy0 + wy1) // 2 - 1, wx1, (wy0 + wy1) // 2 + 1, (70, 44, 28))


def field(im):
    for y in range(0, 120):
        t = y / 120
        U.rect(im, 0, y, SW, y + 1, (130 + int(40 * t), 186 + int(26 * t), 228))
    for (cx, cy, w) in ((70, 24, 44), (250, 16, 60), (350, 36, 30)):
        U.rect(im, cx - w // 2, cy, cx + w // 2, cy + 6, (250, 250, 250)); U.rect(im, cx - w // 3, cy - 4, cx + w // 4, cy, (250, 250, 250))
    for x in range(0, SW, 3):                                                # hills
        h = int(10 + 6 * math.sin(x * 0.03) + 4 * math.sin(x * 0.11))
        U.rect(im, x, 112 - h, x + 3, 120, (104, 150, 96))
    cx = 300                                                                 # distant castle
    U.rect(im, cx - 30, 84, cx + 30, 104, (128, 128, 140))
    for x in (cx - 34, cx - 6, cx + 22):
        U.rect(im, x, 70, x + 12, 104, (128, 128, 140))
        for xx in range(x, x + 12, 4):
            U.rect(im, xx, 68, xx + 2, 70, (128, 128, 140))
    U.rect(im, cx - 4, 94, cx + 4, 104, (70, 64, 64))
    rng = np.random.default_rng(3)
    for y in range(120, SH):
        U.rect(im, 0, y, SW, y + 1, (102, 156, 70) if (y // 5) % 2 else (96, 148, 66))
    for _ in range(260):
        x = int(rng.integers(0, SW)); y = int(rng.integers(122, SH)); im[y, x] = (*((130, 186, 90) if rng.random() < 0.6 else (80, 126, 56)), 255)


def hud(im, title, n, stage_i, time_left, acc, hint):
    U.panel(im, 4, 4, 214, 26)
    U.text(im, 12, 12, title, U.INK)
    U.panel(im, 300, 4, 396, 40)
    U.icon(im, 308, 12, 'clock'); U.text(im, 322, 13, time_left, U.INK); U.text(im, 352, 13, f'{acc}%', (40, 120, 40))
    U.bar(im, 308, 27, 80, 6, acc / 100)
    for k in range(n):
        x = 220 + k * 20
        U.rect(im, x, 10, x + 14, 22, (40, 24, 16))
        U.rect(im, x + 1, 11, x + 13, 21, U.GOLD if k < stage_i else ((236, 214, 166) if k == stage_i else (90, 70, 56)))
        U.text_c(im, x + 7, 13, str(k + 1), U.INK if k <= stage_i else (40, 30, 24))
    U.panel(im, 4, 199, 396, 221, 'dark')
    U.text_c(im, 200, 207, hint, U.WHITE)


# ------------------------------------------------------------------ data
MACHINES = [  # key, name, crew/role, level, materials [(icon, label, need)]
    ('ladder', 'SIEGE LADDER', 'CLIMB WALLS', 1,
     [('coin', 'GOLD (FEE)', 80), ('beam', 'WOOD BEAMS', 30), ('rope', 'ROPE', 20), ('ingot', 'IRON INGOTS', 4)]),
    ('catapult', 'CATAPULT', 'CREW 2  RANGED', 8,
     [('coin', 'GOLD (FEE)', 400), ('beam', 'WOOD BEAMS', 80), ('rope', 'ROPE', 40), ('ingot', 'IRON INGOTS', 20), ('leather', 'LEATHER', 6)]),
    ('ram', 'BATTERING RAM', 'CREW 4  GATES', 12,
     [('coin', 'GOLD (FEE)', 600), ('beam', 'WOOD BEAMS', 100), ('ingot', 'IRON INGOTS', 40), ('hide', 'ANIMAL HIDES', 20), ('rope', 'ROPE', 15)]),
    ('balloon', 'WAR BALLOON', 'CREW 4  FLYING', 25,
     [('coin', 'GOLD (FEE)', 1200), ('cloth', 'CLOTH BOLTS', 60), ('wicker', 'WICKER', 30), ('rope', 'ROPE', 50), ('oil', 'LAMP OIL', 20)]),
]
HAVE = {'coin': 1240, 'beam': 120, 'rope': 70, 'ingot': 26, 'leather': 10, 'hide': 8, 'cloth': 12, 'wicker': 40, 'oil': 25}
PLAYER_LV = 14

STAGES = {   # name, (stage title, line1, line2, icon, seconds, weight)
    'ladder': [('SAWING', 'SAW THE', 'RUNGS', 'beam', 18, 30), ('LASHING', 'TIE THE', 'KNOTS', 'rope', 24, 45),
               ('RAISING', 'BALANCE', 'TEST', 'up', 18, 25)],
    'catapult': [('FRAME', 'ASSEMBLE', 'THE FRAME', 'beam', 20, 30), ('TORSION', 'WIND THE', 'ROPE', 'rope', 20, 40),
                 ('TEST SHOT', 'AIM AND', 'FIRE', 'star', 20, 30)],
    'ram': [('LOG', 'HEW THE', 'TRUNK', 'beam', 18, 25), ('FORGE', 'FORGE THE', 'RAM HEAD', 'ingot', 24, 45),
            ('ROOF', 'STRETCH', 'THE HIDES', 'hide', 18, 30)],
    'balloon': [('SEWING', 'SEW THE', 'ENVELOPE', 'cloth', 22, 35), ('BASKET', 'WEAVE THE', 'BASKET', 'wicker', 18, 25),
                ('INFLATE', 'HEAT THE', 'AIR', 'oil', 20, 40)],
}


# ------------------------------------------------------------------ screens
def screen_select(selected='catapult'):
    im = canvas(); workshop(im)
    U.panel(im, 4, 4, 396, 24)
    U.text_c(im, 200, 11, 'SIEGE WORKSHOP - CHOOSE A MACHINE', U.INK)
    U.text(im, 316, 11, 'SKILL LV ' + str(PLAYER_LV), (40, 110, 40))
    for k, (key, name, role, lv, mats) in enumerate(MACHINES):
        x0 = 6 + (k % 2) * 102; y0 = 28 + (k // 2) * 84
        locked = PLAYER_LV < lv
        missing = not locked and any(HAVE[ic] < q for ic, _, q in mats)
        U.panel(im, x0, y0, x0 + 98, y0 + 80, 'parch')
        if key == selected:
            for d in (0, 1):
                U.rect(im, x0 + d, y0 + d, x0 + 98 - d, y0 + 1 + d, U.GOLD); U.rect(im, x0 + d, y0 + 79 - d, x0 + 98 - d, y0 + 80 - d, U.GOLD)
                U.rect(im, x0 + d, y0 + d, x0 + 1 + d, y0 + 80 - d, U.GOLD); U.rect(im, x0 + 97 - d, y0 + d, x0 + 98 - d, y0 + 80 - d, U.GOLD)
        th = fit_render(model(key), 82, 42)
        if locked:
            th = th.copy(); th[..., :3] = (th[..., :3] * 0.3 + np.array([40, 30, 26]) * 0.2).astype(np.uint8)
        h, w = th.shape[:2]
        paste(im, th, x0 + 49 - w // 2, y0 + 48 - h)
        U.text_c(im, x0 + 49, y0 + 50, name, U.INK)
        U.text_c(im, x0 + 49, y0 + 59, role, (110, 84, 60))
        if locked:
            U.icon(im, x0 + 45, y0 + 18, 'lock')
            U.text_c(im, x0 + 49, y0 + 68, 'REQUIRES LV ' + str(lv), U.RED)
        elif missing:
            U.text_c(im, x0 + 49, y0 + 68, 'NEED MATERIALS', U.RED)
        else:
            U.text_c(im, x0 + 49, y0 + 68, 'AVAILABLE', U.GREEN_D)
    key, name, role, lv, mats = [m for m in MACHINES if m[0] == selected][0]
    U.panel(im, 210, 28, 396, 196)
    th = fit_render(model(key), 150, 50)
    h, w = th.shape[:2]
    paste(im, th, 303 - w // 2, 88 - h)
    tw = U.text_w(name); U.rect(im, 303 - tw // 2 - 3, 33, 303 + tw // 2 + 4, 43, U.PARCH)
    U.text_c(im, 303, 35, name, U.INK)
    U.text(im, 220, 92, role + '   SKILL LV ' + str(lv), U.INK)
    U.rect(im, 218, 101, 388, 102, U.PARCH_D)
    U.text(im, 220, 105, 'REQUIRED', U.INK); U.text(im, 314, 105, 'NEED', U.INK); U.text(im, 344, 105, 'HAVE', U.INK)
    allok = PLAYER_LV >= lv
    for k, (ic, label, q) in enumerate(mats):
        y = 115 + k * 11
        U.icon(im, 220, y - 1, ic)
        U.text(im, 234, y + 1, label, U.INK)
        hv = HAVE[ic]; ok = hv >= q; allok &= ok
        U.text(im, 314, y + 1, f'{q}', U.INK)
        U.text(im, 344, y + 1, f'{hv:,}'.replace(',', ' '), U.GREEN_D if ok else U.RED)
        U.icon(im, 381, y, 'check' if ok else 'cross')
    col, cold = (U.GREEN, U.GREEN_D) if allok else ((150, 130, 110), (110, 94, 80))
    U.rect(im, 238, 178, 368, 192, (40, 24, 16)); U.rect(im, 239, 179, 367, 191, cold); U.rect(im, 239, 179, 367, 190, col)
    U.rect(im, 239, 179, 367, 181, tuple(min(255, v + 50) for v in col))
    U.text_c(im, 303, 182, 'PAY AND BUILD', U.WHITE)
    U.panel(im, 4, 199, 396, 221, 'dark')
    U.text_c(im, 200, 207, 'PICK A MACHINE, PAY THE FEE AND MATERIALS, THEN BUILD IT', U.WHITE)
    return im


def screen_overview(key):
    im = canvas(); workshop(im)
    name = [m[1] for m in MACHINES if m[0] == key][0]
    U.panel(im, 18, 8, 382, 216)
    U.text_c(im, 200, 18, name, U.GOLD, 2)
    U.text_c(im, 200, 36, 'THREE STAGES, ABOUT 60 SECONDS.', U.INK)
    U.text_c(im, 200, 45, 'A BETTER SCORE GIVES A TOUGHER MACHINE AND A BONUS.', U.INK)
    th = fit_render(model(key), 70, 70)
    h, w = th.shape[:2]
    paste(im, th, 352 - w // 2 - 10, 128 - h) if False else None
    st = STAGES[key]
    for k, (t, l1, l2, ic, sec, wgt) in enumerate(st):
        x = 36 + k * 112
        U.panel(im, x, 56, x + 104, 140, 'dark')
        U.text_c(im, x + 52, 64, f'{k + 1}. {t}', U.GOLD)
        U.icon(im, x + 44, 76, ic, 2) if ic not in ('ingot', 'cloth', 'beam') else U.icon(im, x + 41, 78, ic, 2)
        U.text_c(im, x + 52, 100, l1, U.WHITE); U.text_c(im, x + 52, 109, l2, U.WHITE)
        U.text_c(im, x + 52, 120, f'TIME {sec} S', (200, 190, 170)); U.text_c(im, x + 52, 129, f'WEIGHT {wgt}%', (200, 190, 170))
    U.text_c(im, 200, 147, 'SCORE  >  CLASS  >  DURABILITY + BONUS', U.INK)
    bonus = {'ladder': 'CLIMB SPEED', 'catapult': 'ACCURACY', 'ram': 'GATE DAMAGE', 'balloon': 'FLIGHT TIME'}[key]
    tiers = [('0-49%', 'FLIMSY', '60%', '-', (150, 120, 96)), ('50-74%', 'SOLID', '100%', '+0%', (120, 160, 90)),
             ('75-89%', 'STURDY', '120%', '+10%', (80, 140, 200)), ('90-100%', 'MASTERWORK', '140%', '+20%', U.GOLD)]
    for k, (r, n, d, b, c) in enumerate(tiers):
        x = 30 + k * 88
        U.rect(im, x, 157, x + 82, 189, (40, 24, 16)); U.rect(im, x + 1, 158, x + 81, 188, c)
        U.rect(im, x + 1, 158, x + 81, 160, tuple(min(255, v + 40) for v in c))
        U.text_c(im, x + 41, 162, r + ' ' + n if False else r, U.INK)
        U.text_c(im, x + 41, 171, n, (30, 20, 14))
        U.text_c(im, x + 41, 180, d + '  ' + b, U.INK)
    U.text(im, 30, 193, 'BONUS: ' + bonus, U.INK)
    U.rect(im, 236, 192, 370, 206, (40, 24, 16)); U.rect(im, 237, 193, 369, 205, U.GREEN_D); U.rect(im, 237, 193, 369, 204, U.GREEN)
    U.rect(im, 237, 193, 369, 195, (150, 220, 120))
    U.text_c(im, 303, 196, 'START BUILDING', U.WHITE)
    return im


def screen_ladder():
    """stage 2: lashing the rungs - arrow-key knot sequence"""
    im = canvas(); workshop(im)
    th = fit_render(SL.ladder_flat(), 230, 70, yaw=math.radians(90 + 14), clip=False)
    MG.trestles(im, 160, 150)
    h, w = th.shape[:2]
    paste(im, th, 160 - w // 2, 156 - h)
    hud(im, 'STAGE 2: LASHING THE RUNGS', 3, 1, '0:31', 88, 'PRESS THE ARROWS IN ORDER TO TIE EACH KNOT')
    U.panel(im, 70, 160, 330, 196, 'dark')
    seq = ['up', 'right', 'down', 'left', 'up', 'up']
    for k, a in enumerate(seq):
        x = 120 + k * 26; y = 170
        U.icon(im, x, y, a, 2) if False else U.icon(im, x, y, a)
        if k < 3:
            U.rect(im, x, y + 11, x + 11, y + 13, U.GREEN)
        elif k == 3:
            for t in np.linspace(0, 2 * math.pi, 24):
                im[int(y + 4 + 9 * math.sin(t)), int(x + 5 + 9 * math.cos(t))] = (*U.GOLD, 255)
    U.text(im, 80, 186, 'KNOT 5/10', U.WHITE); U.text(im, 266, 186, 'COMBO x3', U.GOLD)
    U.panel(im, 4, 30, 124, 60)
    U.text(im, 12, 38, 'RUNGS TIED', U.INK)
    for k in range(10):
        U.rect(im, 12 + k * 10, 48, 20 + k * 10, 54, (40, 24, 16)); U.rect(im, 13 + k * 10, 49, 19 + k * 10, 53, U.GREEN if k < 4 else (110, 90, 70))
    return im


def screen_catapult():
    """stage 2: winding the torsion rope - keep tension in the green"""
    im = canvas(); workshop(im)
    th = fit_render(K.catapult(dict(arm=12, crank=1.2)), 190, 110, yaw=math.radians(45 + 90))
    h, w = th.shape[:2]
    paste(im, th, 150 - w // 2, 190 - h)
    hud(im, 'STAGE 2: WINDING THE TORSION', 3, 1, '0:27', 82, 'TAP [SPACE] IN RHYTHM - KEEP THE TENSION IN THE GREEN')
    U.panel(im, 300, 48, 392, 194)
    U.text_c(im, 346, 56, 'TENSION', U.INK)
    gx0, gy0, gy1 = 338, 68, 170                                            # vertical tension gauge
    U.rect(im, gx0 - 1, gy0 - 1, gx0 + 17, gy1 + 1, (40, 24, 16))
    for y in range(gy0, gy1):
        t = (gy1 - y) / (gy1 - gy0)
        col = (150, 70, 52) if t > 0.86 else (U.GREEN if 0.62 < t <= 0.86 else ((220, 190, 70) if t > 0.45 else (90, 70, 56)))
        U.rect(im, gx0, y, gx0 + 16, y + 1, col)
    fill = 0.74
    yy = int(gy1 - fill * (gy1 - gy0))
    U.rect(im, gx0 - 5, yy - 1, gx0 + 21, yy + 2, U.WHITE); U.rect(im, gx0 - 5, yy, gx0 + 21, yy + 1, (40, 24, 16))
    U.text(im, 306, 176, 'ROPE SNAPS', (170, 60, 50)) if False else None
    U.text_c(im, 346, 178, 'IN THE GREEN!', U.GREEN_D)
    U.text(im, 312, 66, 'SNAP', (170, 60, 50))
    U.panel(im, 4, 30, 124, 60)
    U.text(im, 12, 38, 'TURNS 7/12', U.INK)
    U.bar(im, 12, 48, 104, 6, 7 / 12, U.GOLD, U.GOLD_D)
    return im


def screen_ram():
    """stage 2: forging the iron ram head on the anvil before it cools"""
    im = canvas(); workshop(im)
    # forge glow on the right, anvil in the middle
    for y in range(110, 196):
        for x in range(250, 330):
            d = math.hypot(x - 300, (y - 150) * 1.2)
            if d < 44 and (x + y) % 2 == 0:
                px = im[y, x, :3].astype(int); im[y, x, :3] = np.minimum(255, px + np.array([int(60 * (1 - d / 44)), int(24 * (1 - d / 44)), 0]))
    U.rect(im, 276, 128, 332, 180, (90, 80, 84)); U.rect(im, 280, 132, 328, 150, (40, 30, 30)); U.rect(im, 284, 136, 324, 150, (255, 140, 40))
    for x in range(286, 324, 5):
        U.rect(im, x, 140 + (x % 3), x + 3, 150, (255, 210, 90))
    U.text_c(im, 304, 166, 'FORGE', (230, 220, 210))
    U.rect(im, 100, 150, 210, 160, (70, 70, 80)); U.rect(im, 96, 140, 214, 150, (110, 112, 126)); U.rect(im, 96, 140, 214, 142, (150, 152, 166))
    U.rect(im, 86, 140, 96, 146, (110, 112, 126)); U.rect(im, 130, 160, 180, 176, (60, 60, 70)); U.rect(im, 120, 176, 190, 182, (70, 70, 80))
    # the iron ram head being forged: skull, snout, curled horns, collar - glowing hot at the front
    M.PAL['hotiron'] = [(255, 214, 110), (246, 140, 48), (196, 78, 32), (128, 44, 22)]
    M.PAL['warmiron'] = [(200, 150, 130), (150, 104, 92), (104, 72, 70), (70, 48, 50)]
    head = [Ell((0, 0, 6), (5.0, 6.0, 5.4), 'warmiron', 1), Ell((0, 7, 4.0), (3.4, 5.2, 3.4), 'hotiron', 1),
            Ell((0, 11.6, 3.0), (2.6, 1.8, 2.6), 'hotiron', 1), Cap((0, -6, 5.5), (0, -9.5, 5.5), 5.6, 'ramhd', 2),
            Ell((0, 4.0, 8.4), (3.6, 3.0, 1.6), 'warmiron', 1)]
    for sx in (1, -1):
        pts = []
        for t in np.linspace(0, 1.7 * math.pi, 14):
            r = 5.2 - 2.6 * t / (1.7 * math.pi)
            pts.append(np.array([sx * (4.4 + 0.9 * t), -1.5 + r * math.sin(t + 0.6), 7.5 + r * math.cos(t + 0.6)]))
        for i in range(len(pts) - 1):
            head.append(Cap(pts[i], pts[i + 1], 2.0 - 1.1 * i / len(pts), 'ramhd', 3))
        head.append(Ell((sx * 3.6, 6.0, 6.4), (0.7, 0.8, 0.7), 'banner', 4))
    th = fit_render(head, 100, 60, yaw=math.radians(90 + 20))
    h, w = th.shape[:2]
    paste(im, th, 155 - w // 2, 143 - h)
    for (x, y, big) in ((132, 112, 1), (160, 104, 0), (182, 118, 0)):                # glowing hot spots to strike
        for t in np.linspace(0, 2 * math.pi, 22):
            im[int(y + (6 if big else 4) * math.sin(t)), int(x + (6 if big else 4) * math.cos(t))] = (*(U.GOLD if big else (255, 236, 170)), 255)
        U.rect(im, x - 1, y - 1, x + 2, y + 2, (255, 250, 220))
    U.icon(im, 124, 82, 'hammer', 2)
    for dx, dy in ((-10, 4), (10, -6), (-6, -10), (12, 8), (2, 12)):
        U.rect(im, 132 + dx, 112 + dy, 134 + dx, 114 + dy, (255, 200, 80))
    hud(im, 'STAGE 2: FORGING THE RAM HEAD', 3, 1, '0:22', 79, 'STRIKE THE GLOWING SPOTS BEFORE THE IRON COOLS')
    U.panel(im, 4, 30, 140, 72)
    U.text(im, 12, 38, 'HEAT', U.INK); U.bar(im, 44, 37, 88, 7, 0.58, (255, 140, 40), (200, 90, 30))
    U.text(im, 12, 50, 'SHAPE', U.INK); U.bar(im, 44, 49, 88, 7, 0.66, U.GREEN, U.GREEN_D)
    U.text(im, 12, 61, 'HITS 11/18', U.INK)
    return im


def screen_balloon():
    """stage 3: inflating the envelope - keep the burner in the green"""
    im = canvas(); field(im)
    th = fit_render(S2.balloon(dict(bob=-S2.B0 + 1, env_s=0.86, env_sq=0.72, flame=1.8), part='all'), 150, 160)
    h, w = th.shape[:2]
    paste(im, th, 160 - w // 2, 194 - h)
    hud(im, 'STAGE 3: HEATING THE AIR', 3, 2, '0:11', 90, 'HOLD [SPACE] TO FIRE THE BURNER - KEEP THE HEAT IN THE GREEN')
    U.panel(im, 300, 48, 392, 194)
    U.text_c(im, 346, 56, 'HEAT', U.INK)
    gx0, gy0, gy1 = 316, 68, 170
    U.rect(im, gx0 - 1, gy0 - 1, gx0 + 17, gy1 + 1, (40, 24, 16))
    for y in range(gy0, gy1):
        t = (gy1 - y) / (gy1 - gy0)
        col = (190, 60, 40) if t > 0.8 else (U.GREEN if 0.55 < t <= 0.8 else ((220, 190, 70) if t > 0.35 else (80, 120, 170)))
        U.rect(im, gx0, y, gx0 + 16, y + 1, col)
    yy = int(gy1 - 0.67 * (gy1 - gy0))
    U.rect(im, gx0 - 5, yy - 1, gx0 + 21, yy + 2, U.WHITE); U.rect(im, gx0 - 5, yy, gx0 + 21, yy + 1, (40, 24, 16))
    U.icon(im, 348, 70, 'oil', 2)
    U.text(im, 340, 96, 'FUEL', U.INK); U.bar(im, 340, 106, 44, 6, 0.55, (236, 170, 60), (190, 120, 40))
    U.text(im, 340, 120, 'FILL', U.INK); U.bar(im, 340, 130, 44, 6, 0.72, U.BLUE, (50, 96, 150))
    U.text(im, 336, 150, 'BURN!', (190, 60, 40)) if False else None
    U.text_c(im, 346, 178, 'STEADY...', U.GREEN_D)
    return im


def screen_result():
    im = canvas(); field(im)
    th = fit_render(K.catapult(), 150, 110, yaw=math.radians(45))
    h, w = th.shape[:2]
    paste(im, th, 312 - w // 2, 196 - h)
    for (x, y) in ((262, 110), (330, 96), (360, 140), (284, 140)):
        U.rect(im, x, y - 3, x + 1, y + 4, U.GOLD); U.rect(im, x - 3, y, x + 4, y + 1, U.GOLD); im[y, x] = (255, 255, 255, 255)
    U.panel(im, 12, 10, 236, 214)
    U.text_c(im, 124, 20, 'CATAPULT BUILT!', U.GOLD, 2)
    for k in range(4):
        U.icon(im, 88 + k * 13, 40, 'star' if k < 3 else 'star0')
    U.text_c(im, 124, 54, 'SCORE 84%', U.INK, 2)
    for k, (n, v) in enumerate((('FRAME', 90), ('TORSION', 82), ('TEST SHOT', 80))):
        y = 76 + k * 14
        U.text(im, 24, y, n, U.INK)
        U.bar(im, 100, y - 1, 90, 7, v / 100, U.GOLD if v >= 90 else U.GREEN, U.GOLD_D if v >= 90 else U.GREEN_D)
        U.text(im, 196, y, f'{v}%', U.INK)
    U.rect(im, 22, 122, 226, 148, (40, 24, 16)); U.rect(im, 23, 123, 225, 147, (80, 140, 200)); U.rect(im, 23, 123, 225, 125, (130, 180, 230))
    U.text_c(im, 124, 128, 'CLASS: STURDY', (20, 30, 50))
    U.text_c(im, 124, 138, 'DURABILITY 120 / 100', (20, 30, 50))
    U.text(im, 24, 158, '+ ACCURACY +10%', U.INK)
    U.text(im, 24, 170, '+ 40 SIEGECRAFT XP', U.INK)
    U.text(im, 24, 182, 'NEXT CLASS AT 90%: MASTERWORK', (110, 84, 60))
    U.text_c(im, 124, 200, '[DEPLOY THE CATAPULT]', U.WOODF_D)
    return im


if __name__ == "__main__":
    os.makedirs(DST, exist_ok=True)
    screens = [('0_wybor_maszyny', lambda: screen_select('catapult')), ('0b_wybor_taran_brak', lambda: screen_select('ram')),
               ('1a_drabina_przeglad', lambda: screen_overview('ladder')), ('1b_drabina_wiazanie', screen_ladder),
               ('2a_katapulta_przeglad', lambda: screen_overview('catapult')), ('2b_katapulta_nawijanie', screen_catapult),
               ('3a_taran_przeglad', lambda: screen_overview('ram')), ('3b_taran_kucie', screen_ram),
               ('4a_balon_przeglad', lambda: screen_overview('balloon')), ('4b_balon_napelnianie', screen_balloon),
               ('5_wynik_katapulta', screen_result)]
    imgs = []
    for name, fn in screens:
        im = fn()
        Image.fromarray(im).save(f'{DST}/warsztat_{name}.png')
        Image.fromarray(im).resize((SW * SC, SH * SC), Image.NEAREST).save(f'{DST}/warsztat_{name}_x3.png')
        imgs.append(im); print(name, flush=True)
    rows = (len(imgs) + 1) // 2
    sheet = Image.new('RGBA', (SW * 2 + 6, SH * rows + 6 * (rows - 1)), (30, 20, 14, 255))
    for k, im in enumerate(imgs):
        sheet.alpha_composite(Image.fromarray(im), ((k % 2) * (SW + 6), (k // 2) * (SH + 6)))
    sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(f'{DST}/warsztat_wszystkie_ekrany_x2.png')
