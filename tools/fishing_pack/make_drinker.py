"""Glastemia - bald dark-skinned armoured warrior drinking beer, derived from the guard (npc_straznik).
Outputs npc_wojownik_piwo_{dir}.png (standard 15 frames) and npc_wojownik_piwo_{dir}_drink.png (8 frames)."""
import json, math, os, sys
import numpy as np
from PIL import Image

sys.argv += [] if len(sys.argv) > 2 else ["npc_in", "drinker_out"]
SRC, DST = sys.argv[1], sys.argv[2]
os.makedirs(DST, exist_ok=True)
W, H = 82, 93
DIRS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]
MIRROR = {"S": "S", "N": "N", "E": "W", "W": "E", "SE": "SW", "SW": "SE", "NE": "NW", "NW": "NE"}
OUT = (22, 16, 18)
FRONT = {"S", "SE", "SW", "E", "W"}
FACE = {"S": 0, "SE": 1, "E": 2, "NE": 1, "N": 0, "NW": -1, "W": -2, "SW": -1}

# ---------- guard palette
SPEAR = [(150, 160, 176), (236, 240, 246), (206, 214, 226), (150, 100, 56), (104, 66, 38), (170, 40, 44)]
HELM = [(186, 194, 208), (146, 154, 172), (108, 114, 132), (222, 228, 238)]
VISOR = [(18, 16, 22), (34, 30, 40), (40, 38, 48)]
BAND = [(176, 136, 58), (200, 160, 70), (150, 112, 50)]
BLUE = [(24, 36, 86), (34, 52, 120), (46, 72, 156), (62, 96, 186), (84, 124, 210)]
SHIELD_BLUE = [(52, 58, 82), (96, 110, 140), (150, 164, 190), (214, 222, 238)]
SKIN_LIGHT = [(238, 183, 121), (218, 148, 92)]
BODY_MARK = BLUE + [(116, 122, 138), (150, 156, 170), (186, 192, 204)]

# ---------- new palette
SKIN = [(34, 20, 16), (52, 32, 22), (74, 46, 30), (96, 62, 40), (120, 80, 52), (150, 104, 70), (182, 134, 98)]
CRIMSON = [(58, 12, 20), (90, 20, 30), (124, 30, 40), (156, 44, 52), (190, 66, 70)]
BEARD = (26, 18, 16)
EYE_W = (226, 222, 214); PUPIL = (20, 12, 10); BROW = (24, 14, 10); LIP = (150, 88, 80); MOUTH = (46, 20, 18)
FOAM = [(250, 246, 232), (226, 218, 196)]
BEER = [(214, 150, 46), (240, 190, 70)]
WOOD = [(70, 42, 22), (110, 70, 36), (146, 98, 54), (176, 128, 74)]
METAL = [(96, 100, 112), (150, 156, 170)]

def is_col(fr, c): return (fr[..., 3] > 0) & (fr[..., 0] == c[0]) & (fr[..., 1] == c[1]) & (fr[..., 2] == c[2])
def mask_of(fr, cols):
    m = np.zeros(fr.shape[:2], bool)
    for c in cols: m |= is_col(fr, c)
    return m
def opaque(fr): return fr[..., 3] > 0
def put(fr, x, y, c, a=255):
    x, y = int(round(x)), int(round(y))
    if 0 <= x < W and 0 <= y < H: fr[y, x] = (*c, a)
def lum(c): return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
def shade_fill(fr, m, ramp, lo, hi):
    a = fr[..., :3].astype(float); L = 0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]
    idx = np.clip(((L - lo) / (hi - lo) * (len(ramp) - 1)).round().astype(int), 0, len(ramp) - 1)
    for y, x in zip(*np.nonzero(m)): fr[y, x, :3] = ramp[idx[y, x]]
def nb4(m):
    n = np.zeros_like(m)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)): n |= np.roll(np.roll(m, dy, 0), dx, 1)
    return n
def clean_and_outline(fr):
    for _ in range(2):
        ol = is_col(fr, OUT); body = opaque(fr) & ~ol
        n8 = np.zeros_like(body)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): n8 |= np.roll(np.roll(body, dy, 0), dx, 1)
        fr[ol & ~n8] = 0
    body = opaque(fr) & ~is_col(fr, OUT)
    fr[nb4(body) & ~opaque(fr)] = (*OUT, 255)
    return fr
def remove_and_heal(fr, m):
    src = fr.copy(); fr[m] = 0
    ol = is_col(src, OUT); body = opaque(src) & ~ol & ~m
    for y in range(H):
        x = 0
        while x < W:
            if not m[y, x]: x += 1; continue
            l = x
            while x < W and m[y, x]: x += 1
            r = x - 1; L = l - 1
            if L >= 0 and ol[y, L]: L -= 1
            R = r + 1
            if R < W and ol[y, R]: R += 1
            if L >= 0 and R < W and body[y, L] and body[y, R] and R - L <= 7:
                mid = (L + R) / 2
                for xx in range(L + 1, R): fr[y, xx] = src[y, L] if xx <= mid else src[y, R]
    return fr

# ---------- landmarks
def landmarks(fr):
    sp = mask_of(fr, SPEAR[3:5]); sp2 = sp.copy(); sp2[:54] = False; sp2[70:] = False
    ys, xs = np.nonzero(sp2)
    grip = (float(xs.mean()), float(ys.mean())) if len(xs) else None
    body = mask_of(fr, BODY_MARK)
    br = np.nonzero(body.sum(1) >= 3)[0]
    body_top = int(br.min()) if len(br) else 53
    head = mask_of(fr, HELM + VISOR + BAND); head[body_top - 1:] = False
    hy, hx = np.nonzero(head)
    hb = (int(hx.min()), int(hy.min()), int(hx.max()), int(hy.max())) if len(hx) else None
    vis = mask_of(fr, VISOR); vis[body_top - 1:] = False
    vy, vx = np.nonzero(vis)
    slit = None
    if len(vx):
        # slit = the widest visor row
        rows = {}
        for y, x in zip(vy, vx): rows.setdefault(y, []).append(x)
        sy = max(rows, key=lambda r: len(rows[r]))
        slit = (sy, min(rows[sy]), max(rows[sy]))
    return dict(grip=grip, body_top=body_top, head=hb, headmask=head, slit=slit)

def all_landmarks():
    L = {}
    for d in DIRS:
        sh = np.array(Image.open(f"{SRC}/npc_straznik_{d}.png").convert("RGBA"))
        L[d] = [landmarks(sh[:, i * W:(i + 1) * W]) for i in range(sh.shape[1] // W)]
    # grip fallback from the mirrored direction (spear hidden behind the body)
    for d in DIRS:
        for i, l in enumerate(L[d]):
            if l["grip"] is None:
                m = L[MIRROR[d]][i]["grip"] or L[d][0]["grip"] or L[MIRROR[d]][0]["grip"]
                if m is not None:
                    l["grip"] = (W - 1 - m[0], m[1]) if MIRROR[d] != d else m
    return L

# ---------- face
def face(fr, d, L, foam=False, eyes_closed=False):
    hb, slit = L["head"], L["slit"]
    if hb is None: return
    x0, y0, x1, y1 = hb
    hcx = (x0 + x1) / 2
    sy = slit[0] if slit else y0 + int((y1 - y0) * 0.68)
    f = FACE[d]
    # ears
    def ear(x, y, side):
        put(fr, x, y, SKIN[3]); put(fr, x, y + 1, SKIN[2]); put(fr, x, y + 2, SKIN[2])
    if d in ("S", "N"):
        ear(x0 - 1, sy - 1, -1); ear(x1 + 1, sy - 1, 1)
    elif d in ("SE", "NE"):
        ear(x0 - 1, sy - 1, -1)
    elif d in ("SW", "NW"):
        ear(x1 + 1, sy - 1, 1)
    elif d in ("E", "W"):
        ex = int(round(hcx - f * 2.5))
        for k in range(3): put(fr, ex, sy - 1 + k, SKIN[2])
        put(fr, ex - (1 if f > 0 else -1), sy, SKIN[1]); put(fr, ex + (1 if f > 0 else -1), sy, SKIN[4])
    if d not in FRONT or not slit: return
    _, sx0, sx1 = slit
    # lift the face area (below the brows) so it reads as a face, not a helmet shadow
    fm = np.zeros((H, W), bool); fm[sy - 3:y1 + 1, x0:x1 + 1] = True
    fm &= mask_of(fr, SKIN) & opaque(fr)
    shade_fill(fr, fm, SKIN[2:6], 30, 125)
    if d == "S":
        ex = [int(round(hcx - 4)), int(round(hcx + 4))]; mx = int(round(hcx))
    elif d in ("SE", "SW"):
        c = (sx0 + sx1) / 2
        ex = [int(round(c - 3.5)), int(round(c + 3.5))]; mx = int(round(c + (1 if d == "SE" else -1)))
    else:
        s = 1 if d == "E" else -1
        ex = [sx1 - 2 if s > 0 else sx0 + 2]; mx = (sx1 - 1) if s > 0 else (sx0 + 1)
    look = 1 if f > 0 else (-1 if f < 0 else 0)
    for x in ex:
        if eyes_closed:
            put(fr, x - 1, sy, BROW); put(fr, x, sy - 1 if False else sy, BROW); put(fr, x + 1, sy, BROW)
        else:
            put(fr, x - 1, sy, EYE_W); put(fr, x, sy, EYE_W); put(fr, x + 1, sy, EYE_W)
            put(fr, x + look if look else x, sy, PUPIL)
            put(fr, x - 1, sy + 1, SKIN[2]); put(fr, x + 1, sy + 1, SKIN[2])
        for k in (-1, 0, 1): put(fr, x + k, sy - 2, BROW)
    # nose
    nx = mx
    put(fr, nx, sy + 1, SKIN[4]); put(fr, nx, sy + 2, SKIN[2])
    put(fr, nx - 1, sy + 3, SKIN[1]); put(fr, nx + 1, sy + 3, SKIN[1]); put(fr, nx, sy + 3, SKIN[3])
    # mouth + lip
    for k in (-1, 0, 1): put(fr, mx + k, sy + 5, MOUTH)
    put(fr, mx, sy + 6, LIP)
    # short black beard / goatee around the mouth and chin
    for k in (-2, 2): put(fr, mx + k, sy + 5, BEARD)
    for k in range(-2, 3): put(fr, mx + k, sy + 7, BEARD)
    for k in range(-1, 2): put(fr, mx + k, sy + 8, BEARD)
    put(fr, mx - 1, sy + 6, BEARD); put(fr, mx + 1, sy + 6, BEARD)
    if foam:
        for k in (-2, -1, 0, 1, 2): put(fr, mx + k, sy + 4, FOAM[0] if k % 2 == 0 else FOAM[1])

SHIELD_SEED = [(24, 36, 86), (52, 58, 82), (96, 110, 140), (150, 164, 190), (214, 222, 238), (250, 252, 255),
               (232, 190, 74), (186, 140, 44)]
SHIELD_ALL = SHIELD_SEED + [(46, 72, 156), (84, 124, 210), (118, 78, 46), (150, 104, 62), OUT]

def remove_shield(fr, d, L):
    """remove the shield and rebuild what it covered by mirroring the visible half of the body."""
    bt = L["body_top"]
    g = L["grip"]
    arm_side = -1 if (g and g[0] < 41) else 1
    sh_side = -arm_side
    if d in ("E", "W"):
        # side views: the shield hangs on the back edge -> drop everything beyond the torso on that side
        back = -1 if d == "E" else 1
        br = mask_of(fr, [(118, 78, 46), (150, 104, 62)]); br[:bt] = False; br[bt + 16:] = False
        for y, x in zip(*np.nonzero(br)):
            fr[y, x, :3] = (150, 156, 170) if (x + y) % 2 else (116, 122, 138)
        for y in range(bt + 2, bt + 20):
            xs = np.nonzero(mask_of(fr, BODY_MARK)[y])[0]
            if not len(xs): continue
            if back < 0: fr[y, :max(0, xs.min() - 1)] = 0
            else: fr[y, xs.max() + 2:] = 0
        return fr, back
    cols = np.arange(W)[None, :]
    if d in ("N", "NE", "NW"):
        seed = np.zeros((H, W), bool)
    else:
        seed = mask_of(fr, SHIELD_SEED); seed[:bt] = False
        seed &= (cols - 41) * sh_side > -4
    BACKWOOD = [(70, 36, 22), (120, 68, 36), (92, 56, 32), (158, 96, 50), (118, 78, 46), (150, 104, 62)]
    if seed.sum() < 15:
        # back views: the shield shows its wooden back
        seed = mask_of(fr, BACKWOOD); seed[:bt] = False
        seed &= (cols - 41) * sh_side > 2
    if seed.sum() < 10: return fr, arm_side
    ys, xs = np.nonzero(seed)
    cx, cy = xs.mean(), ys.mean()
    rx = max(4, (xs.max() - xs.min()) / 2 + 2); ry = max(4, (ys.max() - ys.min()) / 2 + 2)
    yy, xx = np.mgrid[0:H, 0:W]
    inside = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1.0
    extra = [(110, 104, 112), (88, 82, 92), (50, 46, 58)] + BACKWOOD
    if d in ("N", "NE", "NW"): extra += [(138, 66, 38), (116, 56, 34), (186, 137, 91), (79, 34, 25)]
    sm = inside & mask_of(fr, SHIELD_ALL + extra)
    sm[:bt] = False
    src = fr.copy()
    fr[sm] = 0
    mx = 41 if d in ("S", "N") else int(round(np.nonzero(mask_of(src, BODY_MARK)[bt + 4])[0].mean())) \
        if mask_of(src, BODY_MARK)[bt + 4].any() else 41
    for y, x in zip(*np.nonzero(sm)):
        sx = 2 * mx - x
        if 0 <= sx < W and src[y, sx, 3] and not sm[y, sx] \
                and tuple(src[y, sx, :3]) not in ((118, 78, 46), (150, 104, 62)):
            fr[y, x] = src[y, sx]
    return fr, arm_side

def ellipse_head(fr, d, L):
    hm = L["headmask"]
    if not hm.any(): return
    ys, xs = np.nonzero(hm)
    y0, y1 = ys.min(), ys.max()
    ym = (y0 + y1) // 2
    row = np.nonzero(hm[ym])[0]
    cx = (row.min() + row.max()) / 2; rx = (row.max() - row.min()) / 2 + 0.6
    colx = int(round(cx)); col = np.nonzero(hm[:, colx])[0]
    top = col.min() if len(col) else y0
    ry = (y1 - top) / 2 + 0.6; cy = (top + y1) / 2
    # wipe the old helmet (and its bumps) above the neck
    xa, xb = max(0, xs.min() - 3), min(W, xs.max() + 4)
    fr[:L["body_top"] - 1, xa:xb] = 0
    lx, ly, lz = -0.45, -0.6, 0.66
    n = math.sqrt(lx * lx + ly * ly + lz * lz); lx, ly, lz = lx / n, ly / n, lz / n
    for y in range(int(top) - 1, int(y1) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            nx, ny = (x - cx) / rx, (y - cy) / ry
            if nx * nx + ny * ny > 1.0 or y >= L["body_top"] - 1: continue
            nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
            dd = nx * lx + ny * ly + nz * lz
            i = int(np.clip((dd + 0.25) / 1.25 * 6, 0, 5))
            c = SKIN[i]
            if (nx + 0.36) ** 2 + (ny + 0.5) ** 2 < 0.02: c = SKIN[6]
            put(fr, x, y, c)
    L["head"] = (int(round(cx - rx)), int(top), int(round(cx + rx)), int(y1))

def keep_main(fr, min_px=40):
    from scipy.ndimage import label
    lab, n = label(opaque(fr), structure=np.ones((3, 3)))
    for i in range(1, n + 1):
        m = lab == i
        if m.sum() < min_px: fr[m] = 0
    return fr

PANTS = [(36, 32, 44), (50, 46, 58), (68, 62, 74), (88, 82, 92)]

def fill_hips(fr, d, L):
    """close holes in the hips/skirt band left by the shield removal; clip stray hooks to the body width."""
    bt = L["body_top"]
    torso = mask_of(fr, BODY_MARK)
    sr = np.nonzero(torso[bt + 2])[0]
    if len(sr) and d not in ("N", "NE", "NW"):
        lo, hi = sr.min() - 3, sr.max() + 3
        fr[bt + 6:, :max(0, lo)] = 0; fr[bt + 6:, hi + 1:] = 0
    tr = np.nonzero(mask_of(fr, BLUE + CRIMSON).sum(1) >= 2)[0]
    waist = int(tr.max()) + 1 if len(tr) else bt + 10
    boots = mask_of(fr, [(138, 66, 38), (116, 56, 34), (186, 137, 91), (79, 34, 25)])
    br = [y for y in range(waist, H) if boots[y].sum() >= 3]
    btop = min(H - 1, br[0] if br else waist + 8)
    # shield side of the 3/4 views: nothing should stick out past the boots
    if d in ("SE", "NE"):
        bx = np.nonzero(boots[btop:btop + 3].any(0))[0]
        if len(bx):
            fr[waist:btop + 3, bx.max() + 2:] = 0
    body = opaque(fr) & ~is_col(fr, OUT)
    for y in range(waist, btop):
        xs = np.nonzero(body[y])[0]
        if len(xs) < 2: continue
        x0, x1 = xs.min(), xs.max()
        crotch = y >= btop - 3
        cx = (x0 + x1) // 2
        for x in range(x0, x1 + 1):
            if fr[y, x, 3] == 0 or is_col(fr, OUT)[y, x]:
                if crotch and abs(x - cx) == 0: fr[y, x] = (*OUT, 255); continue
                # chainmail skirt on top, dark trousers below
                c = ((150, 156, 170) if (x + y) % 2 else (116, 122, 138)) if y < waist + 3 else PANTS[1 + (x + y) % 2]
                fr[y, x] = (*c, 255)
    return fr

def convert(fr, d, L):
    fr = remove_and_heal(fr, mask_of(fr, SPEAR))
    if d not in ("S", "N"):
        fr, _ = remove_shield(fr, d, L)
    if d in ("NE", "NW"):
        rim = mask_of(fr, [(150, 164, 190), (52, 58, 82), (96, 110, 140)]); rim[:L["body_top"] + 6] = False
        fr[rim] = 0
        # trim thin leftovers of the shield rim that stick out of the silhouette
        torso = mask_of(fr, BODY_MARK)
        sr = np.nonzero(torso[L["body_top"] + 2])[0]
        if len(sr):    # hard clip to the shoulder width below the chest
            lo, hi = sr.min() - 2, sr.max() + 2
            fr[L["body_top"] + 6:, :max(0, lo)] = 0; fr[L["body_top"] + 6:, hi + 1:] = 0
        boots = mask_of(fr, [(138, 66, 38), (116, 56, 34), (186, 137, 91), (79, 34, 25)])
        last = None
        for y in range(L["body_top"] + 2, H):
            xs = np.nonzero(torso[y])[0] if torso[y].sum() >= 3 else np.nonzero(boots[y])[0]
            if len(xs) < 2:
                if last is None: continue
                xs = last
            last = xs
            for x in np.nonzero(opaque(fr)[y])[0]:
                if x < xs.min() - 2 or x > xs.max() + 2: fr[y, x] = 0
    if d not in ("S", "N"):
        fr = fill_hips(fr, d, L)
    fr = keep_main(clean_and_outline(fr))
    # prune 1-px spurs (hooks left by the shield strap) below the chest
    for _ in range(4):
        op = opaque(fr)
        cnt = sum(np.roll(np.roll(op, dy, 0), dx, 1).astype(int) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        spur = op & (cnt <= 1); spur[:L["body_top"] + 4] = False
        if not spur.any(): break
        fr[spur] = 0
    # thin horizontal lines: pixels with no vertical neighbours outside the torso core
    op = opaque(fr)
    vert = np.roll(op, 1, 0) | np.roll(op, -1, 0)
    thin = op & ~vert; thin[:L["body_top"] + 4] = False
    fr[thin] = 0
    fr = clean_and_outline(fr)
    ellipse_head(fr, d, L)
    # other skin
    shade_fill(fr, mask_of(fr, SKIN_LIGHT), SKIN[3:6], 150, 200)
    # tabard blue -> crimson
    shade_fill(fr, mask_of(fr, BLUE), CRIMSON, 40, 120)
    fr = clean_and_outline(fr)
    face(fr, d, L)
    return fr

# ---------- tankard sprite (any tilt) + arm
def mug_layer(cx, cy, tilt, handle_side, foam=True):
    """tankard centred at (cx,cy); tilt in radians (0 = upright), handle_side +1/-1."""
    lay = np.zeros((H, W, 4), np.uint8)
    ca, sa = math.cos(tilt), math.sin(tilt)
    m = np.zeros((H, W), bool)
    for y in range(int(cy) - 9, int(cy) + 10):
        for x in range(int(cx) - 9, int(cx) + 10):
            if not (0 <= x < W and 0 <= y < H): continue
            dx, dy = x - cx, y - cy
            u = dx * ca + dy * sa          # across
            v = -dx * sa + dy * ca         # along (down = +)
            col = None
            if -3.1 <= u <= 3.1 and -4.2 <= v <= 4.2:
                if v < -3.0 and foam: col = FOAM[0] if (int(u + 3) % 2) else FOAM[1]
                elif abs(v + 1.0) < 0.5 or abs(v - 2.6) < 0.5: col = METAL[1] if u < 0 else METAL[0]
                else: col = WOOD[3] if u < -1.5 else (WOOD[1] if u > 1.5 else WOOD[2])
            elif foam and -3.6 <= u <= 2.0 and -5.2 <= v < -4.2 and int(u + 4) % 3 != 0:
                col = FOAM[0]
            else:
                hu = u - handle_side * 4.1
                if abs(hu) <= 1.2 and -2.6 <= v <= 2.6 and not (abs(hu) < 0.5 and -1.0 < v < 1.0):
                    col = WOOD[0]
            if col: lay[y, x] = (*col, 255); m[y, x] = True
    ring = nb4(m) & ~m
    lay[ring] = (*OUT, 255)
    return lay

def arm_layer(sx, sy, hx, hy):
    """chainmail forearm from (sx,sy) to the hand at (hx,hy), with a dark-skinned fist."""
    lay = np.zeros((H, W, 4), np.uint8); m = np.zeros((H, W), bool)
    n = int(max(abs(hx - sx), abs(hy - sy)) * 2) + 1
    for i in range(n + 1):
        t = i / n; x = sx + (hx - sx) * t; y = sy + (hy - sy) * t
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                xx, yy = int(round(x + dx)), int(round(y + dy))
                if 0 <= xx < W and 0 <= yy < H:
                    m[yy, xx] = True
                    lay[yy, xx] = (*((150, 156, 170) if (xx + yy) % 2 else (116, 122, 138)), 255)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            xx, yy = int(round(hx + dx)), int(round(hy + dy))
            if 0 <= xx < W and 0 <= yy < H:
                m[yy, xx] = True; lay[yy, xx] = (*(SKIN[4] if dy < 0 else SKIN[3]), 255)
    ring = nb4(m) & ~m; lay[ring] = (*OUT, 255)
    return lay

def comp(fr, lay):
    m = lay[..., 3] > 0; out = fr.copy(); out[m] = lay[m]; return out

def comp_under(fr, lay):
    m = (lay[..., 3] > 0) & ~opaque(fr); out = fr.copy(); out[m] = lay[m]; return out

def erase_hanging_arm(fr, L, side):
    """remove the hanging arm + hand on the arm side; legs and hips are left untouched."""
    bt = L["body_top"]
    boots = mask_of(fr, [(138, 66, 38), (116, 56, 34), (186, 137, 91), (79, 34, 25)])
    br = [y for y in range(bt + 6, H) if boots[y].sum() >= 3]
    btop = br[0] if br else bt + 18
    lx = np.nonzero(boots[btop:btop + 3].any(0))[0]
    legs = (lx.min(), lx.max()) if len(lx) else (35, 47)
    tor = mask_of(fr, BLUE + CRIMSON)
    for y in range(bt + 3, btop):
        body = opaque(fr)[y] & ~is_col(fr, OUT)[y]
        xs = np.nonzero(body)[0]
        if not len(xs): continue
        tx = np.nonzero(tor[y])[0]
        if len(tx) >= 2:                     # chest rows: the arm is outside the tabard (+1 px chainmail)
            lim_l, lim_r = tx.min() - 2, tx.max() + 2
        else:                                # hip rows: keep the legs' width
            lim_l, lim_r = legs[0] - 1, legs[1] + 1
        if side < 0: fr[y, :max(0, lim_l)] = 0
        else: fr[y, lim_r + 1:] = 0
    return fr

# drink keyframes: (lift 0..1, tilt deg, foam_on_lips, eyes_closed)
DRINK = [(0.0, 0, False, False), (0.45, 0, False, False), (0.9, 25, False, False), (1.0, 70, False, True),
         (1.05, 80, False, True), (1.0, 70, False, True), (0.5, 10, True, False), (0.0, 0, True, False)]

def mouth_point(d, L):
    hb, slit = L["head"], L["slit"]
    x0, y0, x1, y1 = hb
    sy = slit[0] if slit else y0 + int((y1 - y0) * 0.68)
    hcx = (x0 + x1) / 2
    if d == "S": return hcx, sy + 5
    if d in ("SE", "SW"): return (slit[1] + slit[2]) / 2 + (1 if d == "SE" else -1), sy + 5
    if d == "E": return x1 + 1, sy + 5
    if d == "W": return x0 - 1, sy + 5
    # back views: mug beside the head on the arm side
    return None, sy + 4

def drink_frames(base, d, L):
    """all 8 frames share one arm-less body: only the arm, the tankard and the face change."""
    g = L["grip"] or (30, 62)
    side = -1 if g[0] < 41 else 1
    bt = L["body_top"]
    xs = np.nonzero(opaque(base)[bt + 2] & ~is_col(base, OUT)[bt + 2])[0]
    shoulder = ((xs.min() + 1) if side < 0 else (xs.max() - 1), bt + 3)
    body = clean_and_outline(erase_hanging_arm(base.copy(), L, side))
    mx, my = mouth_point(d, L)
    if mx is None:
        hb = L["head"]; mx = (hb[0] - 2) if side < 0 else (hb[2] + 2)
    # resting hand: just outside the body at hip height on the arm side
    hip_y = bt + 10
    row = np.nonzero(opaque(body)[hip_y] & ~is_col(body, OUT)[hip_y])[0]
    rest_x = (row.min() - 3) if (len(row) and side < 0) else ((row.max() + 3) if len(row) else g[0])
    rest = (rest_x, hip_y)
    back = d in ("N", "NE", "NW")
    toward = 1 if (mx - shoulder[0]) > 0 else -1
    if back: toward = -side
    out = []
    for (lift, tilt, foam_lips, closed) in DRINK:
        fr = body.copy()
        face(fr, d, L, foam=foam_lips, eyes_closed=closed)
        hx = rest[0] + (mx - rest[0]) * min(1, lift)
        hy = rest[1] + (my + 2 - rest[1]) * min(1, lift) - max(0, lift - 1) * 20
        hx, hy = round(hx), round(hy)
        tilt_r = math.radians(tilt) * toward
        mugx = hx + toward * (1.5 if lift > 0.5 else 0) if lift > 0.05 else hx + side * 1
        mugy = hy - 4 + (2 if tilt > 40 else 0)
        mug = mug_layer(mugx, mugy, tilt_r, -toward if lift > 0.05 else -side, foam=tilt < 60)
        arm = arm_layer(shoulder[0], shoulder[1], hx, hy)
        if back and lift <= 0.05:
            fr = comp_under(fr, arm); fr = comp_under(fr, mug)
        else:
            fr = comp(fr, arm)
            fr = comp_under(fr, mug) if (back and lift > 0.7) else comp(fr, mug)
        for dx in (-1, 0):                      # fist over the handle
            put(fr, hx + dx, hy, SKIN[4]); put(fr, hx + dx, hy + 1, SKIN[3])
        out.append(clean_and_outline(fr))
    return out

def drink_frames_blink(base, d, L):
    global DRINK
    keep = DRINK
    DRINK = [(0.0, 0, False, True)]
    try:
        return drink_frames(base, d, L)[0]
    finally:
        DRINK = keep

def add_mug(fr, d, L):
    g = L["grip"]
    if d in ("E", "W") and g is not None:
        bt = L["body_top"]; xs = np.nonzero(opaque(fr)[bt + 8] & ~is_col(fr, OUT)[bt + 8])[0]
        if len(xs): g = ((xs.min() + 1) if d == "E" else (xs.max() - 1), g[1]); L["grip"] = g
    fr = clean_and_outline(fr)
    if g is None: return fr
    mug = mug_layer(g[0], g[1] - 2, 0, -1 if g[0] < 41 else 1)
    if d in ("N", "NE", "NW"):
        fr = comp_under(fr, mug)
    else:
        fr = comp(fr, mug)
        put(fr, g[0], g[1] + 1, SKIN[4]); put(fr, g[0] + 1, g[1] + 1, SKIN[3])
    return clean_and_outline(fr)

def build_front(convs, Ls, nconvs):
    """front view without the shield: head from the frame, torso from the clean idle (follows the head bob),
    legs from the mirrored back view of the same frame."""
    sym = symmetrize(convs, Ls, "S")
    s0, L0 = sym[0], Ls[0]
    gold = mask_of(s0, [(226, 180, 70), (244, 210, 110)]); gr = np.nonzero(gold.sum(1) >= 2)[0]
    waist0 = int(gr.max()) + 1 if len(gr) else L0["body_top"] + 8
    tb = (s0[waist0 - 1, :, 3] > 0)
    txs = np.nonzero(tb)[0]
    tx0, tx1 = (txs.min(), txs.max()) if len(txs) else (0, W - 1)
    out = []
    for i, fr in enumerate(convs):
        L = Ls[i]
        dy = L["body_top"] - L0["body_top"]
        o = np.zeros_like(fr)
        hb = L["body_top"] - 1
        o[:hb] = fr[:hb]                                   # head
        for y in range(hb, min(H, waist0 + dy)):          # torso (from idle)
            sy = y - dy
            if 0 <= sy < H: o[y] = np.where(s0[sy, :, 3:4] > 0, s0[sy], o[y])
        n = nconvs[i][:, ::-1]; n = np.roll(n, 1, axis=1)  # mirrored back view, feet anchored
        bootm = mask_of(n, [(138, 66, 38), (116, 56, 34), (186, 137, 91), (79, 34, 25), (56, 31, 30), (142, 127, 122)])
        brs = [y for y in range(waist0 + dy, H) if bootm[y].sum() >= 3]
        btop = brs[0] if brs else H
        for y in range(waist0 + dy, H):
            row = n[y].copy()
            if y < btop:
                row[:max(0, tx0 - 1)] = 0; row[tx1 + 2:] = 0      # repaint hips + trousers, keep only the leg silhouette of the back view
                body = (row[:, 3] > 0) & ~((row[:, 0] == OUT[0]) & (row[:, 1] == OUT[1]) & (row[:, 2] == OUT[2]))
                xs = np.nonzero(body)[0]
                if len(xs):
                    x0, x1 = xs.min(), xs.max()
                    for x in xs:
                        if y < waist0 + dy + 3:
                            c = (150, 156, 170) if (x + y) % 2 else (116, 122, 138)
                        else:
                            k = (x - x0) / max(1, x1 - x0)
                            c = PANTS[2] if k < 0.3 else (PANTS[1] if k < 0.75 else PANTS[0])
                        row[x] = (*c, 255)
            o[y] = np.where(row[:, 3:4] > 0, row, o[y])
        out.append(clean_and_outline(keep_main(o)))
    return out

WALK = [2, 3, 4, 5]
def opposite_phase(i):
    return WALK[(WALK.index(i) + 2) % 4] if i in WALK else i

def symmetrize(convs, Ls, d):
    """front/back views: rebuild the side the shield covered from the mirrored other half
    (walk frames take the other half from the opposite phase so the legs still alternate)."""
    src_side = -1 if d == "S" else 1           # S: copy the left half to the right; N: right -> left
    out = []
    for i, fr in enumerate(convs):
        L = Ls[i]
        if not L["head"]: out.append(fr); continue
        axis2 = L["head"][0] + L["head"][2]          # 2 * axis (handles half-pixel axes)
        src = convs[opposite_phase(i)]
        o = fr.copy()
        y0 = L["body_top"] - 1
        for y in range(y0, H):
            for x in range(W):
                if (x * 2 - axis2) * src_side >= 0: continue    # source half (and the axis) stay as is
                sx = axis2 - x
                if (sx * 2 - axis2) * src_side > 0 and 0 <= sx < W:
                    o[y, x] = src[y, sx]
                elif sx * 2 == axis2:
                    pass
        out.append(clean_and_outline(o))
    return out

if __name__ == "__main__":
    LM = all_landmarks()
    NATIVE = ["N", "S", "SE", "E", "NE"]
    _nc = {}
    def N_CONVS_FOR_S():
        return _nc["N"]
    MIR = {"SW": "SE", "W": "E", "NW": "NE"}
    def flip_strip(a):
        out = a.copy()
        for i in range(a.shape[1] // W):
            c = a[:, i * W:(i + 1) * W][:, ::-1]
            out[:, i * W:(i + 1) * W] = np.roll(c, 1, axis=1)
        return out
    std_s, drk_s = {}, {}
    for d in NATIVE:
        sh = np.array(Image.open(f"{SRC}/npc_straznik_{d}.png").convert("RGBA"))
        frs = [sh[:, i * W:(i + 1) * W].copy() for i in range(sh.shape[1] // W)]
        convs = [convert(f.copy(), d, LM[d][i]) for i, f in enumerate(frs)]
        if d == "N":
            convs = symmetrize(convs, LM[d], d)
            _nc["N"] = convs
        if d == "S":
            convs = build_front(convs, LM["S"], N_CONVS_FOR_S())
        std_s[d] = np.concatenate([add_mug(c.copy(), d, LM[d][i]) for i, c in enumerate(convs)], 1)
        L0 = LM[d][0]
        base = clean_and_outline(convs[0].copy())
        dfr = drink_frames(base, d, L0)
        drk_s[d] = np.concatenate(dfr, 1)
        st = std_s[d]
        st[:, 0:W] = dfr[0]
        blink = drink_frames_blink(base, d, L0)
        st[:, W:2 * W] = blink
    for d, m in MIR.items():
        std_s[d] = flip_strip(std_s[m]); drk_s[d] = flip_strip(drk_s[m])
    for d in DIRS:
        Image.fromarray(std_s[d]).save(f"{DST}/npc_wojownik_piwo_{d}.png")
        Image.fromarray(drk_s[d]).save(f"{DST}/npc_wojownik_piwo_{d}_drink.png")
    json.dump({
        "character": "wojownik_piwo: bald dark-skinned warrior in chainmail with a crimson tabard and shield, short black goatee, drinks beer",
        "standard_sheet": "npc_wojownik_piwo_{dir}.png - 15 frames, same order as the other NPC sheets (tankard instead of the spear)",
        "drink_sheet": "npc_wojownik_piwo_{dir}_drink.png - 8 frames 82x93, feet anchor (41,82)",
        "drink_frames": {"rest": 0, "lift": 1, "to_mouth": 2, "gulp": [3, 4, 5], "lower": 6, "rest_foam": 7},
        "drink_timing_ms": [150, 110, 110, 160, 160, 160, 120, 600],
        "drink_every_s": 5.0,
        "note": "stand in the normal idle (frames 0-1 of the standard sheet); every 5 s play the drink frames 0-7 once "
                "with drink_timing_ms, then return to idle. see wojownik_piwo.js",
    }, open(f"{DST}/wojownik_piwo.json", "w"), indent=1)
    print("ok")
