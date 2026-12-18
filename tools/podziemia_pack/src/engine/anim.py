import numpy as np, math, os
from PIL import Image
import voxel_iso as V

FPS, DUR = 20, 10.0
NF = int(FPS * DUR)
N, Z = V.N, V.Z

G, A = V.build(False)
base = V.render(G, A)
depth = V.render.last_depth
H, W = depth.shape

# ---------- sprites ----------
C = {
    'K': (22, 18, 28, 255),     # outline / darkest
    'B': (44, 40, 58, 255),     # raven body
    'H': (82, 86, 112, 255),    # raven sheen
    'E': (214, 214, 224, 255),  # eye
    'M': (64, 48, 72, 255),     # bat membrane
    'R': (226, 70, 70, 255),    # bat eyes
}


def spr(rows):
    h = len(rows); w = max(len(r) for r in rows)
    a = np.zeros((h, w, 4), np.uint8)
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in C:
                a[y, x] = C[ch]
    return a


BAT = [
    spr(["K.....K", "KMK.KMK", ".KKRKK.", "...K..."]),
    spr([".......", "KMMKMMK", "K.KRK.K", "...K..."]),
    spr(["..KKK..", ".KMKMK.", "KK.R.KK", "K.....K"]),
    spr([".......", "KMMKMMK", "K.KRK.K", "...K..."]),
]
# anchor: centre of sprite
PERCH = spr([
    "......KKK..",
    ".....KBBEKK",
    ".....KBBBK.",
    "....KBHBBK.",
    "...KBHHBBK.",
    "..KBHHBBBK.",
    ".KBBHBBBK..",
    "KBBBBBBK...",
    "KK..K.K....",
    "....K.K....",
])
CAW = spr([
    "......KKK.K",
    ".....KBBEK.",
    ".....KBBBKK",
    "....KBHBBK.",
    "...KBHHBBK.",
    "..KBHHBBBK.",
    ".KBBHBBBK..",
    "KBBBBBBK...",
    "KK..K.K....",
    "....K.K....",
])
RUFFLE = spr([
    "...........",
    "......KKK..",
    ".....KBBEKK",
    "...KKKBBBK.",
    "..KHHBHBBK.",
    ".KBHHHHBBK.",
    "KBBBHBBBK..",
    "KBBBBBBK...",
    "KK..K.K....",
    "....K.K....",
])
CROUCH = spr([
    "...........",
    "...........",
    "......KKK..",
    ".....KBBEKK",
    "....KBHBBK.",
    "..KKBHHBBK.",
    ".KBBHHBBBK.",
    "KBBBBBBBK..",
    "KK..KK.K...",
    "....K.K....",
])
FLY = [
    spr([".K.........K...", ".KBK.....KBK...", "..KBK...KBK....", "...KBBBBBK.KK..",
         "..KBBBHHBBBEBKK", ".KK..KKKKKK....", "..............."]),
    spr(["...............", "...............", ".KKKK....KKKK..", "KBBBBKBBKBBBBK.",
         "...KBBHHBBBEBKK", "..KK.KKKKK.....", "..............."]),
    spr(["...............", "...............", "...KBBBBBKK....", "..KBBHHBBBEBKK.",
         ".KK.KBKKBK.....", "...KBK..KBK....", "...KK....KK...."]),
    spr(["...............", "...............", ".KKKK....KKKK..", "KBBBBKBBKBBBBK.",
         "...KBBHHBBBEBKK", "..KK.KKKKK.....", "..............."]),
]
LAND = spr([".K.........K...", ".KBK.....KBK...", "..KBK...KBK....", "...KBBBBBK.KK..",
            "..KBBBHHBBBEBKK", ".KK..KKKKKK....", "......K.K......", "......K.K......"])


def proj(p):
    x, y, z = p
    sx = 2 * (x - y); sy = x + y - 2 * z
    return sx + 2 * N, sy + 2 * Z  # canvas coords


def blit(img, s, cx, cy, pz, anchor='center', mirror=False):
    if mirror:
        s = s[:, ::-1]
    h, w = s.shape[:2]
    if anchor == 'center':
        x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    else:  # bottom-centre (feet)
        x0, y0 = int(round(cx - w / 2)), int(round(cy - h))
    for yy in range(h):
        for xx in range(w):
            if s[yy, xx, 3] == 0:
                continue
            X, Y = x0 + xx, y0 + yy
            if 0 <= X < W and 0 <= Y < H and pz + 0.6 > depth[Y, X]:
                img[Y, X] = s[yy, xx]


# ---------- bats: looping orbits ----------
TW = 2 * math.pi / DUR
bats = [  # centre, radius, height, k(laps/loop), phase, wobble
    ((43.5, 18.5, 52), 11, 4, 2, 0.0, 1),
    ((43.5, 18.5, 47), 14, 5, -2, 2.0, 3),
    ((30.0, 22.0, 44), 17, 6, 1, 1.0, 2),
    ((30.0, 22.0, 40), 15, 5, -1, 4.0, 4),
    ((43.5, 18.5, 56), 8, 3, 3, 3.3, 2),
    ((26.0, 26.0, 50), 12, 6, 2, 5.1, 5),
]


def bat_pos(b, t):
    (cx, cy, cz), R, hz, k, ph, wb = b
    a = ph + k * TW * t
    r = R + 2.0 * math.sin(wb * TW * t + ph)
    return (cx + r * math.cos(a), cy + r * math.sin(a),
            cz + hz * math.sin(2 * k * TW * t + ph) * 0.6 + 1.5 * math.sin(7 * TW * t + ph))


# ---------- raven ----------
P = np.array([26.0, 34.0, 49.0])          # top of the cross
A_ = P + np.array([-44.0, 10.0, 30.0])    # enters from upper-left
B_ = P + np.array([26.0, -26.0, 34.0])    # leaves to upper-right


def bez(p0, p1, p2, u):
    return (1 - u) ** 2 * p0 + 2 * (1 - u) * u * p1 + u * u * p2


def raven(t, f):
    """returns (sprite, world pos, anchor, mirror) or None"""
    if 1.0 <= t < 3.0:
        u = (t - 1.0) / 2.0
        u = 1 - (1 - u) ** 2                   # ease-out: slows down for landing
        pos = bez(A_, P + np.array([-12, 2, 14.0]), P + np.array([0, 0, 1.5]), u)
        fr = FLY[(f // 2) % 4] if u < 0.45 or u > 0.8 else FLY[1]   # flap / glide / flap
        return fr, pos, 'center', False
    if 3.0 <= t < 3.4:
        return LAND, P + np.array([0, 0, 1.0 - (t - 3.0) * 2.5]), 'feet', False
    if 3.4 <= t < 7.0:
        tt = t - 3.4
        if tt < 0.9:
            s, m = PERCH, False
        elif tt < 1.6:
            s, m = (CAW if (int(tt * 10) % 3) != 2 else PERCH), False
        elif tt < 2.6:
            s, m = PERCH, True
        elif tt < 3.1:
            s, m = (RUFFLE if int(tt * 8) % 2 else PERCH), False
        else:
            s, m = CROUCH, False
        return s, P, 'feet', m
    if 7.0 <= t < 7.3:
        return LAND, P + np.array([0, 0, (t - 7.0) * 4]), 'feet', False
    if 7.3 <= t < 9.6:
        u = (t - 7.3) / 2.3
        u = u * u * (1.4 - 0.4 * u)            # ease-in: accelerates away
        pos = bez(P + np.array([0, 0, 1.5]), P + np.array([10, -4, 6.0]), B_, min(u, 1))
        return FLY[(f // 2) % 4], pos, 'center', False
    return None


# ---------- crop window from the static scene ----------
al = base[..., 3] > 0
ys, xs = np.where(al)
x0, x1 = xs.min() - 22, xs.max() + 23
y0, y1 = ys.min() - 30, ys.max() + 6
x0, y0 = max(x0, 0), max(y0, 0)

os.makedirs('anim/frames', exist_ok=True)
os.makedirs('anim/overlay', exist_ok=True)
full, over = [], []
for f in range(NF):
    t = f / FPS
    img = base.copy()
    ov = np.zeros_like(base)
    items = []
    for i, b in enumerate(bats):
        p = bat_pos(b, t)
        items.append((BAT[(f + i * 3) % 4], p, 'center', False))
    r = raven(t, f)
    if r:
        items.append(r)
    items.sort(key=lambda it: it[1][2] + it[1][0] + it[1][1])   # far to near
    for s, p, anc, m in items:
        cx, cy = proj(p)
        blit(img, s, cx, cy, p[2], anc, m)
        blit(ov, s, cx, cy, p[2], anc, m)
    fr = img[y0:y1, x0:x1]; ovc = ov[y0:y1, x0:x1]
    full.append(fr); over.append(ovc)
    Image.fromarray(fr).save(f'anim/frames/krypta_anim_{f:03d}.png')
    Image.fromarray(ovc).save(f'anim/overlay/stworzenia_{f:03d}.png')

fh, fw = full[0].shape[:2]
print('frame', fw, fh)
BG = (75, 85, 102, 255)
# GIF preview x3 on background
gif = []
for fr in full:
    im = Image.new('RGBA', (fw, fh), BG); im.alpha_composite(Image.fromarray(fr))
    gif.append(im.convert('RGB').resize((fw * 3, fh * 3), Image.NEAREST))
gif[0].save('anim/krypta_animacja_x3.gif', save_all=True, append_images=gif[1:], duration=50, loop=0, optimize=True)
# transparent APNG 1:1
ims = [Image.fromarray(fr) for fr in full]
ims[0].save('anim/krypta_animacja.png', save_all=True, append_images=ims[1:], duration=50, loop=0, disposal=1)
# overlay sheet (creatures only) 20 cols x 10 rows
cols = 20
sheet = Image.new('RGBA', (fw * cols, fh * (NF // cols)), (0, 0, 0, 0))
for i, o in enumerate(over):
    sheet.paste(Image.fromarray(o), ((i % cols) * fw, (i // cols) * fh))
sheet.save('anim/stworzenia_overlay_sheet.png')
Image.fromarray(base[y0:y1, x0:x1]).save('anim/krypta_tlo_statyczne.png')
