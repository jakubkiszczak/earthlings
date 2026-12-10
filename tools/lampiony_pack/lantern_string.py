"""Glastemia - festive string of lanterns hung from building to building (pixel art, matches the town tileset).
Styles: A 'festival' paper lanterns in town colours, B small iron oil lanterns, C fair: paper lanterns + pennants.
API: draw_string(canvas_rgba, A, B, sag, style, lit, frame, ground=(hA, hB)) -> list of light points.
Outputs: previews on the town screenshot (day / night), night GIF with sway + flicker, transparent strings for the engine,
lantern sprite sheet, JSON spec."""
import json, math, os, sys
import numpy as np
try:                       # cv2 potrzebny tylko do podglądów nocnych paczki; gra używa samego draw_string
    import cv2
except ImportError:
    cv2 = None
from PIL import Image

DST = 'sznur_lampiony_out'
OUT = (34, 24, 20)
ROPE_D, ROPE_L = (52, 36, 24), (126, 92, 58)
IRON_D, IRON_L = (38, 36, 42), (96, 94, 104)
WARM = np.array((255, 214, 130), float)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0

PAPER = {'red': (198, 50, 42), 'blue': (56, 92, 176), 'green': (58, 140, 70), 'yellow': (236, 186, 56), 'orange': (230, 120, 40),
         'white': (232, 224, 204)}
STYLES = {
    'A_festyn':  dict(kind='paper', seq=['red', 'yellow', 'blue', 'orange', 'green'], step=17),
    'B_latarnie': dict(kind='iron', seq=['iron'], step=26),
    'C_jarmark': dict(kind='mix', seq=['red', 'P_white', 'blue', 'P_red', 'yellow', 'P_blue'], step=11),
}


def mul(c, k):
    return tuple(int(max(0, min(255, v * k))) for v in c)


def mix(c, d, k):
    return tuple(int(c[i] * (1 - k) + d[i] * k) for i in range(3))


def put(im, x, y, c, a=255):
    x, y = int(x), int(y)
    if 0 <= y < im.shape[0] and 0 <= x < im.shape[1]:
        im[y, x, :3] = c[:3]
        if im.shape[2] == 4:
            im[y, x, 3] = a


# ------------------------------------------------------------------ sprites
def paper_lantern(col, lit, flick=1.0):
    """9x13 incl. outline: hook, cap, round paper body with ribs, bottom cap, tassel"""
    widths = [3, 5, 7, 7, 7, 7, 7, 5, 3]                                  # body rows (without outline)
    W, H = 9, 15
    a = np.zeros((H, W, 4), np.uint8)
    put(a, 4, 0, IRON_D); put(a, 4, 1, IRON_D)                             # hook string
    for x in range(3, 6):
        put(a, x, 2, OUT)
    y0 = 3
    for r, w in enumerate(widths):
        x0 = 4 - w // 2
        y = y0 + r
        for x in range(x0 - 1, x0 + w + 1):
            put(a, x, y, mul(col, 0.42) if not lit else mul(col, 0.62))       # outline row
        for i, x in enumerate(range(x0, x0 + w)):
            u = (i + 0.5) / w
            c = col
            if u < 0.28:
                c = mul(col, 1.22)
            elif u > 0.72:
                c = mul(col, 0.74)
            if r in (2, 5):
                c = mul(c, 0.82)                                          # ribs
            if lit:
                d = abs(u - 0.45) * 2 + abs(r - 4) / 5
                c = mix(c, tuple(WARM), max(0, (0.75 - 0.55 * d)) * flick)
                c = mul(c, 1.0 + 0.25 * flick)
            put(a, x, y, c)
    for x in range(3, 6):                                                 # cap above outline row
        put(a, x, y0 - 1, OUT)
    yb = y0 + len(widths)
    for x in range(3, 6):
        put(a, x, yb, OUT)
    put(a, 4, yb + 1, (210, 170, 70)); put(a, 4, yb + 2, (160, 120, 50))  # tassel
    # clean outline: only keep outline pixels adjacent to body
    return a


def iron_lantern(lit, flick=1.0):
    """9x15: ring, roof, glass box in an iron frame, bottom finial"""
    W, H = 9, 15
    a = np.zeros((H, W, 4), np.uint8)
    put(a, 4, 0, IRON_D); put(a, 3, 1, IRON_D); put(a, 5, 1, IRON_D); put(a, 4, 2, IRON_D)       # ring
    for x in range(2, 7):
        put(a, x, 3, IRON_D)
    for x in range(1, 8):
        put(a, x, 4, IRON_D)
    put(a, 2, 4, IRON_L); put(a, 3, 4, IRON_L)
    glass = (255, 222, 120) if lit else (156, 146, 112)
    gl2 = (255, 246, 190) if lit else (196, 190, 160)
    for y in range(5, 11):
        put(a, 1, y, IRON_D); put(a, 7, y, IRON_D)
        for x in (2, 3, 4, 5, 6):
            c = glass
            if lit:
                c = mul(mix(glass, gl2, 0.7 if 6 <= y <= 9 and 3 <= x <= 5 else 0.1), 0.9 + 0.15 * flick)
            elif x == 2:
                c = gl2
            put(a, x, y, c)
    if lit:
        put(a, 4, 7, (255, 255, 235)); put(a, 4, 8, (255, 236, 160)); put(a, 4, 9, (255, 170, 60))   # flame
    for x in range(1, 8):
        put(a, x, 11, IRON_D)
    for x in range(2, 7):
        put(a, x, 12, IRON_D)
    put(a, 4, 13, IRON_D)
    put(a, 1, 11, IRON_L)
    return a


# ------------------------------------------------------------------ rope geometry
def rope_pts(A, B, sag, sway=0.0):
    A, B = np.array(A, float), np.array(B, float)
    n = int(max(abs(B[0] - A[0]), abs(B[1] - A[1])) * 3) + 2
    t = np.linspace(0, 1, n)
    P = A[None] + (B - A)[None] * t[:, None]
    P[:, 1] += (sag + sway) * 4 * t * (1 - t)
    P[:, 0] += sway * 0.4 * np.sin(np.pi * t)
    return t, P


def arc_positions(P, step, margin=8):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    L = d[-1]
    k = max(1, int((L - 2 * margin) // step))
    offs = margin + (L - 2 * margin - (k - 1) * step) / 2 if k > 1 else L / 2
    out = []
    for j in range(k):
        s = offs + j * step
        i = int(np.searchsorted(d, s)); i = min(i, len(P) - 1)
        out.append((i, P[i], s / L))
    return out


def bracket(im, x, y, side):
    """iron wall plate + arm; side=+1 means the string leaves to the right"""
    for yy in range(y - 4, y + 4):
        put(im, x, yy, IRON_D); put(im, x - side, yy, IRON_D if yy in (y - 4, y + 3) else IRON_L)
    for k in range(1, 5):
        put(im, x + side * k, y, IRON_D)
    put(im, x + side * 2, y + 1, IRON_D); put(im, x + side * 3, y - 1, IRON_D)
    put(im, x + side * 5, y - 1, IRON_D); put(im, x + side * 5, y + 1, IRON_D); put(im, x + side * 6, y, IRON_D)
    return (x + side * 5, y)


def blit(im, spr, x, y):
    h, w = spr.shape[:2]
    for j in range(h):
        for i in range(w):
            if spr[j, i, 3]:
                put(im, x + i, y + j, tuple(int(v) for v in spr[j, i, :3]))


def pennant(im, Pfun, xc, col, h=10, w=8):
    """triangle flag hanging from the rope; top edge follows the rope"""
    for i in range(-w // 2, w // 2 + 1):
        x = xc + i
        ytop = Pfun(x)
        ln = int(round(h * (1 - abs(i) / (w / 2 + 0.6))))
        for j in range(1, ln + 1):
            c = col
            if i <= -w // 2 + 1:
                c = mul(col, 1.15)
            if i >= w // 2 - 1:
                c = mul(col, 0.72)
            if j == ln:
                c = mul(col, 0.5)
            put(im, x, ytop + j, c)
    put(im, xc, Pfun(xc) + h + 1, mul(col, 0.5))


def draw_string(im, A, B, sag, style, lit=False, frame=0, nframes=8, ground=None, brackets=True, shadows=True, seed=0):
    """draws on an RGBA/RGB uint8 array; returns light points [(x, y, strength)] for night glow and ground points"""
    st = STYLES[style]
    ph = 2 * math.pi * frame / nframes
    sway = 0.8 * math.sin(ph)
    side = 1 if B[0] > A[0] else -1
    A2 = bracket(im, A[0], A[1], side) if brackets else A
    B2 = bracket(im, B[0], B[1], -side) if brackets else B
    t, P = rope_pts(A2, B2, sag, sway)
    xs = np.round(P[:, 0]).astype(int); ys = np.round(P[:, 1]).astype(int)
    def Pfun(x):
        i = int(np.argmin(np.abs(P[:, 0] - x)))
        return int(round(P[i, 1]))
    # rope: dark core + light twist pixels above every other px
    seen = set()
    for x, y in zip(xs, ys):
        if (x, y) in seen:
            continue
        seen.add((x, y))
        put(im, x, y, ROPE_D if not lit else (84, 66, 58))
        if (x + y) % 3 == 0:
            put(im, x, y - 1, ROPE_L if not lit else mul(ROPE_L, 0.9))
    lights, grounds = [], []
    rng = np.random.default_rng(seed)
    items = arc_positions(P, st['step'])
    for k, (i, p, tt) in enumerate(items):
        name = st['seq'][k % len(st['seq'])]
        x, y = int(round(p[0])), int(round(p[1]))
        swing = int(round(1.0 * math.sin(ph + k * 0.9))) if st['kind'] != 'mix' or not name.startswith('P_') else 0
        flick = 0.85 + 0.15 * math.sin(ph * 2 + k * 2.1) + rng.uniform(-0.04, 0.04)
        if name.startswith('P_'):
            pennant(im, Pfun, x, PAPER[name[2:]])
            continue
        drop = 3 + (k % 2) * 3 if st['kind'] != 'iron' else 3
        for j in range(1, drop + 1):                                       # hanging cord
            put(im, x + (swing if j > drop // 2 else 0), y + j, ROPE_D)
        spr = iron_lantern(lit, flick) if st['kind'] == 'iron' else paper_lantern(PAPER[name], lit, flick)
        sx, sy = x - 4 + swing, y + drop - 1
        if shadows and ground is not None and not lit:
            g = ground[0] + (ground[1] - ground[0]) * tt
            gy = int(sy + g)
            for dx in range(-3, 4):
                yy = gy + (1 if abs(dx) == 3 else 0)
                if 0 <= yy < im.shape[0] and 0 <= x + dx < im.shape[1]:
                    im[yy, x + dx, :3] = (im[yy, x + dx, :3] * 0.72).astype(np.uint8)
        blit(im, spr, sx, sy)
        cy = sy + 8
        lights.append((x + swing, cy, flick, PAPER.get(name, (255, 200, 110))))
        if ground is not None:
            grounds.append((x + swing, cy + int(ground[0] + (ground[1] - ground[0]) * tt) - 8, flick))
    return lights, grounds


# ------------------------------------------------------------------ night grading
def to_night(img):
    """img RGB uint8 -> night version + automatic light sources (lamps, windows, portals)"""
    f = img.astype(np.int16)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    warm = (r > 205) & (g > 150) & (b < 150) & (r - b > 80)
    cyan = (b > 200) & (g > 170) & (r < 170)
    lut = np.zeros((256, 1, 3), np.uint8)
    for v in range(256):
        lut[v, 0] = (int(v * 0.30), int(v * 0.34), int(min(255, v * 0.52 + 6)))
    night = cv2.LUT(cv2.merge([img[..., 0], img[..., 1], img[..., 2]]), lut) if False else np.dstack(
        [cv2.LUT(img[..., c], np.array([min(255, int(v * k + o)) for v in range(256)], np.uint8)) for c, k, o in ((0, 0.30, 0), (1, 0.34, 0), (2, 0.52, 6))])
    k = np.ones((3, 3), np.uint8)
    warm = cv2.morphologyEx(warm.astype(np.uint8), cv2.MORPH_OPEN, k).astype(bool)
    cyan = cv2.morphologyEx(cyan.astype(np.uint8), cv2.MORPH_OPEN, k).astype(bool)
    night[warm] = img[warm]; night[cyan] = img[cyan]
    return night, warm, cyan


def add_glow(night, sources, col, radius, strength):
    """sources: uint8 mask (full size). glow computed at quarter size, dithered back on the pixel grid"""
    h, w = night.shape[:2]
    small = cv2.resize(sources.astype(np.float32), (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    small = cv2.GaussianBlur(small, (0, 0), radius / 4)
    gl = cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR)
    gl = np.clip(gl * strength, 0, 1.4)
    yy, xx = np.mgrid[0:h, 0:w]
    q = np.floor(gl * 6 + BAYER[yy % 4, xx % 4]) / 6                      # dithered steps (pixel art)
    add = (q[..., None] * np.array(col, np.float32)[None, None] * 0.55)
    out = night.astype(np.float32) * (1 + q[..., None] * 0.9) + add
    return np.clip(out, 0, 255).astype(np.uint8)


def light_mask(shape, pts, r=2):
    m = np.zeros(shape[:2], np.float32)
    for (x, y, s, *_ ) in pts:
        cv2.circle(m, (int(x), int(y)), r, float(s), -1)
    return m


def ground_mask(shape, pts):
    m = np.zeros(shape[:2], np.float32)
    for (x, y, s) in pts:
        cv2.ellipse(m, (int(x), int(y)), (9, 4), 0, 0, 360, float(s) * 0.7, -1)
    return m


# ------------------------------------------------------------------ scene setup (user screenshot)
SCENE = '/mnt/user-data/uploads/a7e83ec5-image.png'
STRINGS = [   # anchors on walls (screen px), sag, height of anchor above the ground (px) for shadows/glow pools
    dict(A=(436, 150), B=(664, 398), sag=26, ground=(94, 146)),
    dict(A=(436, 176), B=(546, 112), sag=12, ground=(68, 30)),
]


def render_scene(base, style, lit, frame=0, nframes=8):
    im = base.copy()
    allL, allG = [], []
    for k, s in enumerate(STRINGS):
        L, G = draw_string(im, s['A'], s['B'], s['sag'], style, lit, frame, nframes, ground=s['ground'], seed=k)
        allL += L; allG += G
    return im, allL, allG


def night_scene(base_rgb, style, frame=0, nframes=8):
    night, warm, cyan = to_night(base_rgb)
    img, L, G = render_scene(night, style, True, frame, nframes)
    # strings drawn on the dark image are too dark for rope: draw rope again with night colours is fine; add glows
    img = add_glow(img, warm.astype(np.float32), (255, 190, 90), 22, 1.6)
    img = add_glow(img, cyan.astype(np.float32), (90, 200, 255), 16, 1.2)
    img = add_glow(img, light_mask(img.shape, L, 4), (255, 190, 100), 22, 5.5)
    img = add_glow(img, ground_mask(img.shape, G), (255, 180, 90), 12, 3.0)
    return img, L


if __name__ == "__main__":
    os.makedirs(DST, exist_ok=True)
    base = np.array(Image.open(SCENE).convert('RGB'))
    # 1. previews on the screenshot, every style, day + night
    for style in STYLES:
        day, _, _ = render_scene(base, style, False)
        Image.fromarray(day).save(f'{DST}/podglad_{style}_dzien.png')
        nt, _ = night_scene(base, style)
        Image.fromarray(nt).save(f'{DST}/podglad_{style}_noc.png')
        print(style, flush=True)
    # 2. close-up comparison sheet: 3 styles x (day, night), crop x2
    crop = (380, 90, 720, 430)
    cw, ch = crop[2] - crop[0], crop[3] - crop[1]
    sheet = Image.new('RGB', (cw * 2 * 2 + 12, ch * 2 * 3 + 24), (20, 14, 10))
    for r, style in enumerate(STYLES):
        for c, tag in enumerate(('dzien', 'noc')):
            im = Image.open(f'{DST}/podglad_{style}_{tag}.png').crop(crop).resize((cw * 2, ch * 2), Image.NEAREST)
            sheet.paste(im, (c * (cw * 2 + 12), r * (ch * 2 + 12)))
    sheet.save(f'{DST}/porownanie_stylow.png')
    # 3. night GIF + MP4-ready frames of style A (sway + flicker)
    frames = []
    for f in range(8):
        nt, _ = night_scene(base, 'A_festyn', f, 8)
        frames.append(Image.fromarray(nt).crop(crop).resize((cw * 2, ch * 2), Image.NEAREST))
    frames[0].save(f'{DST}/noc_A_festyn_kolysanie.gif', save_all=True, append_images=frames[1:], duration=140, loop=0)
    # 4. transparent strings for the engine: 2 iso directions x 3 spans x 3 styles x day/night, 4 frames each
    eng = f'{DST}/silnik'
    os.makedirs(eng, exist_ok=True)
    spec = {'note': 'anchor points are the wall-bracket plate centres; sprite origin = top-left of the PNG, anchor offsets given',
            'iso_ratio': '2:1', 'frames': 4, 'frame_ms': 160, 'strings': []}
    for style in STYLES:
        for dname, sgn in (('SE', 1), ('NE', -1)):
            for span in (96, 160, 224):
                for lit in (False, True):
                    strip = []
                    for f in range(4):
                        W, H = span + 24, span // 2 + 70
                        a = np.zeros((H, W, 4), np.uint8)
                        A = (12, 14 if sgn > 0 else 14 + span // 2)
                        B = (12 + span, A[1] + sgn * span // 2)
                        draw_string(a, A, B, max(8, span // 9), style, lit, f * 2, 8, ground=None, seed=span)
                        strip.append(a)
                    sh = np.concatenate(strip, 1)
                    fn = f'sznur_{style}_{dname}_{span}px_{"noc" if lit else "dzien"}.png'
                    Image.fromarray(sh).save(f'{eng}/{fn}')
                    spec['strings'].append({'file': fn, 'style': style, 'dir': dname, 'span_px': span, 'lit': lit,
                                            'frame_w': span + 24, 'frame_h': span // 2 + 70, 'anchor_a': A, 'anchor_b': B})
    # 5. lantern sprite sheet (x1): rows = lantern types, cols = day + 4 night flicker frames
    types = [('paper', c) for c in ('red', 'yellow', 'blue', 'orange', 'green', 'white')] + [('iron', None)]
    ss = np.zeros((len(types) * 16, 5 * 10, 4), np.uint8)
    for r, (kind, c) in enumerate(types):
        for col in range(5):
            lit = col > 0
            fl = 0.85 + 0.15 * math.sin(col * 1.6)
            spr = iron_lantern(lit, fl) if kind == 'iron' else paper_lantern(PAPER[c], lit, fl)
            ss[r * 16:r * 16 + 15, col * 10:col * 10 + 9] = spr
    Image.fromarray(ss).save(f'{DST}/lampiony_sprite_sheet.png')
    Image.fromarray(ss).resize((ss.shape[1] * 6, ss.shape[0] * 6), Image.NEAREST).save(f'{DST}/lampiony_sprite_sheet_x6.png')
    spec['lantern_sheet'] = {'file': 'lampiony_sprite_sheet.png', 'cell': [10, 16], 'sprite': [9, 15],
                             'rows': [f'{k}_{c}' if c else k for k, c in types], 'cols': ['day', 'night_f0', 'night_f1', 'night_f2', 'night_f3'],
                             'hang_point': [4, 0]}
    spec['styles'] = {k: {kk: vv for kk, vv in v.items()} for k, v in STYLES.items()}
    json.dump(spec, open(f'{DST}/sznur_lampiony.json', 'w'), indent=1)
    print('ok')
