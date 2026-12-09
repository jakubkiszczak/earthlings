"""Rowing boats (1-4 seats) for Glastemia - character engine, 8 directions, units = pixels.
The hull is cut at the waterline (z = 0, GROUND_CLIP); back/front layers so the crew sits inside."""
import math
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, Rx, Ry, Rz, nrm
import chop_mino as CM
from catapult import Box
import catapult  # palettes (cwood, cwooddk, iron, rope)

M.GROUND_CLIP = True
M.PAL.update({
    'hull':   [(178, 128, 78), (146, 102, 62), (112, 76, 48), (80, 54, 36)],
    'hulldk': [(132, 92, 58), (104, 72, 46), (80, 54, 36), (58, 40, 28)],
    'deck':   [(204, 160, 104), (176, 134, 86), (140, 104, 66), (104, 76, 50)],
    'paintB': [(86, 140, 196), (62, 110, 168), (46, 84, 134), (34, 60, 100)],
    'paintR': [(204, 72, 58), (166, 50, 44), (124, 36, 34), (88, 26, 26)],
    'sail':   [(244, 234, 206), (222, 208, 176), (190, 172, 140), (150, 134, 108)],
    'ripple': [(170, 214, 232), (146, 196, 220), (120, 176, 206), (98, 156, 190)],
    'foam':   [(236, 248, 252), (206, 230, 240), (170, 206, 224), (136, 178, 204)],
    'brass':  [(240, 206, 120), (206, 168, 84), (160, 124, 58), (116, 88, 42)],
    'glow':   [(255, 240, 170), (255, 214, 110), (240, 170, 70), (200, 120, 40)],
})

SPEC = {  # half length L, half width W, sheer height H, stripe paint, benches (y, role), mast
    1: dict(L=46.0, W=17.0, H=11.0, paint='paintB', benches=[(4.0, 'row')]),
    2: dict(L=64.0, W=21.0, H=13.0, paint='paintB', benches=[(17.0, 'row'), (-15.0, 'row')]),
    3: dict(L=72.0, W=21.0, H=13.0, paint='paintB', benches=[(18.0, 'row'), (-8.0, 'row'), (-38.0, 'helm')],
            mast=dict(y=42.0, h=56.0, sw=17.0, sh=27.0)),
    4: dict(L=90.0, W=24.0, H=14.0, paint='paintB', benches=[(30.0, 'row'), (4.0, 'row'), (-22.0, 'sit'), (-50.0, 'helm')],
            mast=dict(y=54.0, h=76.0, sw=25.0, sh=40.0)),
}


def outline(y, L, w):
    t = min(abs(y) / L, 1.0)
    return w * max(0.0, 1 - t ** 2.4) ** 0.55


def oar_geom(n, P=None):
    """[(lock, dir, handle) for each oar], two oars per rowing bench"""
    P = P or {}
    sp = SPEC[n]; L, W, H = sp['L'], sp['W'], sp['H']
    oa = math.radians(P.get('oar', 28.0)); dip = P.get('dip', 1.0)
    out = []
    for by, role in sp['benches']:
        if role != 'row':
            continue
        oy = by + 6.0
        for sx in (1, -1):
            w = outline(oy, L, W)
            lock = np.array([sx * (w + 0.4), oy, H + 1.2])
            d = nrm(np.array([sx * math.cos(oa) * math.cos(0.32 * dip), -math.sin(oa), -math.sin(0.32 * dip) - 0.04]))
            out.append((lock, d, lock - d * 12.0))
    return out


def helm_geom(n, P=None):
    """steering oar on the starboard quarter: (pivot, dir, tiller handle)"""
    sp = SPEC[n]; L, W, H = sp['L'], sp['W'], sp['H']
    y = -L * 0.80
    piv = np.array([-(outline(y, L, W) + 0.6), y, H + 1.4])
    d = nrm(np.array([-0.25, -0.75, -0.6]))
    return piv, d, piv - d * 9.0 + np.array([2.0, 0, 0])


def boat(n=1, P=None):
    P = P or {}
    sp = SPEC[n]; L, W, H = sp['L'], sp['W'], sp['H']
    hull, inner = [], []
    # ---- strakes (planks) on both sides, clinker style: each strake a bit wider than the one below
    NS = 4
    for k in range(NS):
        z0 = -4.0 + k * (H + 4.0) / NS; z1 = z0 + (H + 4.0) / NS + 0.4
        zc = (z0 + z1) / 2
        w = W * (0.70 + 0.30 * (k + 1) / NS)
        mat = sp['paint'] if k == NS - 1 else ('hull' if k % 2 else 'hulldk')
        ys = np.linspace(-L * 0.985, L * 0.985, 44)
        for sx in (1, -1):
            for i in range(len(ys) - 1):
                ya, yb = ys[i], ys[i + 1]
                xa, xb = sx * outline(ya, L, w), sx * outline(yb, L, w)
                a = np.array([xa, ya, zc]); b = np.array([xb, yb, zc])
                d = b - a; ln = np.linalg.norm(d); d = d / ln
                side = np.cross(d, [0, 0, 1.0]); side /= np.linalg.norm(side)
                tilt = Rx(0)  # planks stand upright, flare comes from the widths
                R = np.stack([side, d, np.array([0, 0, 1.0])], 1)
                hull.append(Box((a + b) / 2 - side * 0.3, (1.1, ln / 2 + 0.5, (z1 - z0) / 2 + 0.3), mat, 1 + k, R))
    # gunwale (top rail) + stems at both ends
    ys = np.linspace(-L * 0.96, L * 0.96, 22)
    for sx in (1, -1):
        for i in range(len(ys) - 1):
            a = np.array([sx * outline(ys[i], L, W), ys[i], H + 0.3]); b = np.array([sx * outline(ys[i + 1], L, W), ys[i + 1], H + 0.3])
            hull.append(Cap(a, b, 0.9, 'hulldk', 6))
    for sy in (1, -1):
        pts = [np.array([0, sy * (L - 1.5), -3.0]), np.array([0, sy * (L + 0.2), 4.0]), np.array([0, sy * (L + 1.0), H + 2.5]),
               np.array([0, sy * (L + 0.8), H + 5.0])]
        hull.append(Ell((0, sy * (L - 2.6), H * 0.45), (2.2, 4.6, H * 0.55 + 3.0), 'hulldk', 7))      # solid end wedge
        hull.append(Box((0, sy * (L - 5.5), H - 0.2), (outline(L - 5.5, L, W) - 0.4, 2.0, 0.5), 'deck', 7))   # small end deck
        for i in range(3):
            hull.append(Cap(pts[i], pts[i + 1], 1.3 - 0.15 * i, 'hulldk', 7))
    # ---- inside: floor boards, ribs, benches
    inner.append(Ell((0, 0, -0.8), (W * 0.82, L * 0.99, 2.4), 'hulldk', 10))          # solid bottom (no see-through)
    for y in np.arange(-L * 0.96, L * 0.961, 2.4):
        w = outline(y, L, W * 0.80)
        if w > 0.8:
            inner.append(Box((0, y, 1.0), (w, 1.3, 0.5), 'deck', 10))
    for y in np.arange(-L * 0.62, L * 0.63, 4.4):
        inner.append(Box((0, y, 1.55), (max(outline(y, L, W * 0.78), 0.5), 0.35, 0.08), 'hulldk', 10))
    for y in np.arange(-L * 0.75, L * 0.76, 7.0):
        w = outline(y, L, W)
        for sx in (1, -1):
            inner.append(Cap((sx * (w - 2.2) * 0.75, y, 1.2), (sx * (w - 1.0), y, H - 0.4), 0.55, 'hulldk', 11))
    for by, role in sp['benches']:
        w = outline(by, L, W)
        inner.append(Box((0, by, H * 0.5), (w - 0.6, 2.4, 0.6), 'deck', 12))
        inner.append(Box((0, by, H * 0.25), (0.7, 1.4, H * 0.25), 'hulldk', 12))
    # ---- oars in oarlocks (resting / rowing via P['oar'] angle)
    for lock, d, handle in oar_geom(n, P):
        blade = lock + d * 34.0 * (1 + 0.1 * (n - 1))
        hull.append(Cap(lock - [0, 0, 1.4], lock + [0, 0, 0.6], 0.5, 'iron', 13))
        hull.append(Cap(handle, blade - d * 6.0, 0.8, 'cwood', 13))
        Fb = M.frame_from(d, (0, 0, 1.0))
        hull.append(Ell(blade - d * 2.8, (2.6, 6.0, 0.55), 'cwood', 13, Fb))
        hull.append(Ell(blade - d * 2.8, (1.2, 5.0, 0.6), sp['paint'], 13, Fb))
        hull.append(Cap(handle, handle - d * 3.0, 1.0, 'leather', 13))
    if any(r == 'helm' for _, r in sp['benches']):
        piv, d, tl = helm_geom(n, P)
        hull.append(Cap(tl, piv + d * 26.0, 0.9, 'cwood', 16))
        hull.append(Ell(piv + d * 22.0, (2.8, 7.0, 0.6), 'cwood', 16, M.frame_from(d, (1.0, 0, 0))))
        hull.append(Cap(piv - [0, 0, 1.6], piv + [0, 0, 1.0], 0.8, 'rope', 16))
        hull.append(Cap(tl, tl + np.array([2.0, 1.0, 0.2]), 1.0, 'leather', 16))
    # ---- mast, yard, square sail with stripes, rigging, pennant
    if 'mast' in sp:
        m = sp['mast']; my = m['y']; top = np.array([0, my, H + m['h']])
        hull.append(Cap((0, my, 0.5), top, 1.5, 'cwooddk', 17))
        hull.append(Ell((0, my, H + 0.6), (2.6, 2.6, 0.8), 'iron', 17))
        zt = top[2] - 3.0; zb = zt - m['sh']
        hull.append(Cap((-m['sw'] - 2, my + 0.8, zt + 0.6), (m['sw'] + 2, my + 0.8, zt + 0.6), 0.9, 'cwooddk', 17))   # yard
        hull.append(Cap((-m['sw'] - 1, my + 3.2, zb), (m['sw'] + 1, my + 3.2, zb), 0.6, 'cwooddk', 17))            # boom
        NSt = 6
        for k in range(NSt):
            x0 = -m['sw'] + k * 2 * m['sw'] / NSt; x1 = x0 + 2 * m['sw'] / NSt
            xc = (x0 + x1) / 2
            bil = 3.2 * (1 - (xc / m['sw']) ** 2)                       # billow forward in the middle
            for j in range(4):
                z0 = zb + j * m['sh'] / 4; z1 = z0 + m['sh'] / 4
                zc = (z0 + z1) / 2
                bz = math.sin(math.pi * (zc - zb) / m['sh'])
                hull.append(Box((xc, my + 1.6 + bil * bz, zc), ((x1 - x0) / 2 + 0.25, 0.45, (z1 - z0) / 2 + 0.25),
                                'paintR' if k % 2 else 'sail', 18))
        for p in ((0, L + 0.8, H + 5.0), (0, -L * 0.95, H + 1.5), (outline(my - 6, L, W), my - 6, H + 0.5), (-outline(my - 6, L, W), my - 6, H + 0.5)):
            hull.append(Cap(top - [0, 0, 1.0], p, 0.32, 'rope', 19))
        hull += catapult.flag(top + np.array([0, 0, 1.0]) + [0, 0, 0], P.get('flag', 0.0) if P else 0.0, 19)
    # ---- small details: coiled rope on the bow, bait bucket, lantern on the stern post
    bow = np.array([0, L * 0.74, 0.4]) if 'mast' not in sp else np.array([W * 0.25, L * 0.74, 0.4])
    for k in range(3):
        inner.append(Ell(bow + [0, 0, 0.7 * k], (3.2 - 0.4 * k, 3.2 - 0.4 * k, 0.6), 'rope', 14))
    inner.append(Cap((-4.5, -L * 0.55, 0), (-4.5, -L * 0.55, 3.6), 2.0, 'cwooddk', 14))
    inner.append(Ell((-4.5, -L * 0.55, 3.6), (1.9, 1.9, 0.4), 'paintB', 14))
    post = np.array([0, -(L + 0.8), H + 5.0])
    hull.append(Cap(post, post + [0, -1.5, 1.6], 0.45, 'iron', 15))
    hull.append(Ell(post + [0, -2.0, -0.4], (1.3, 1.3, 1.8), 'brass', 15))
    hull.append(Ell(post + [0, -2.0, -0.6], (0.8, 0.8, 1.0), 'glow', 15))
    # ---- water: foam along the hull + small bow wave
    foam = []
    for sx in (1, -1):
        for y in np.linspace(-L * 0.95, L * 0.95, 24):
            w = outline(y, L, W * 0.78) + 1.0
            foam.append(Ell((sx * w, y, 0.1), (1.6, 2.4, 0.35), 'foam', 20))
        foam.append(Ell((sx * 2.4, L + 1.6, 0.2), (2.2 + P.get('bowwave', 0.0), 2.8 + P.get('bowwave', 0.0), 0.45), 'foam', 20, Rz(sx * 0.5)))
        wp = P.get('wake', 0.0)
        for k in range(3):
            q = (k + wp) % 3
            foam.append(Ell((sx * (4 + 4 * q), -L - 3 - 3 * q, 0.05), (0.9, 2.4 - 0.4 * q, 0.2), 'ripple', 20, Rz(-sx * 0.5)))
    return hull, inner, foam


def tocam_local(yaw):
    return np.linalg.inv(M.Rz(-yaw)) @ (-M.F_)


def layers(n, yaw, P=None):
    """back = everything not between the crew and the camera; front = hull parts facing the camera"""
    hull, inner, foam = boat(n, P)
    tc = tocam_local(yaw)[:2]; tc = tc / np.linalg.norm(tc)
    def c(p):
        return (p.c if isinstance(p, (Ell, Box)) else (p.a + p.b) / 2)[:2]
    front = [p for p in hull if c(p) @ tc > 1.5]
    back = [p for p in hull if c(p) @ tc <= 1.5] + inner + foam
    return back, front


CW, CH, AX, AY = 224, 168, 112, 104

import orc as O


def orc_seated(n, bi, yaw, P=None):
    """orc on bench bi: rowers hold their oar handles, the helmsman the tiller, a passenger rests the hands on the knees;
    the cleaver lies on the boat floor (never sticks out of the boat)"""
    sp = SPEC[n]
    by, role = sp['benches'][bi]
    seat = np.array([0, by, sp['H'] * 0.5 + 0.6])
    _, s = O.fitted()
    loc = lambda p: tuple((np.asarray(p, float) - seat) / s)
    floor = (1.5 - seat[2]) / s
    Lh, Rh = (6.0, 7.0, 1.5), (-6.0, 7.0, 1.5)
    if role == 'row':
        k = [i for i, (_, r) in enumerate(sp['benches']) if r == 'row'].index(bi)
        og = oar_geom(n, P)
        Lh, Rh = loc(og[2 * k][2]), loc(og[2 * k + 1][2])
    elif role == 'helm':
        Rh = loc(helm_geom(n, P)[2]); Lh = (6.0, 6.0, 1.5)
    pose = dict(pel=(0, -1.0, 4.0), lean=8 if role == 'row' else 2, head_pitch=4,
                Lf=(5.2, 9.0, floor + 1.6), Rf=(-5.2, 9.0, floor + 1.6), Lh=Lh, Rh=Rh,
                cleaver=dict(grip=(9.0, -2.0, floor + 1.2), d=(0.08, 1.0, 0.02), back=True))
    pr, st = O.build(pose)
    pr, st = O.scale(pr, st, s)
    pr = [p.xf(np.eye(3), seat) for p in pr]
    st = [(k_, p + seat, nn, sx) for k_, p, nn, sx in st]
    gc = M.GROUND_CLIP; M.GROUND_CLIP = False
    img = O.draw(pr, st, yaw)
    M.GROUND_CLIP = gc
    return img


CELLS = {1: (224, 168, 112, 104), 2: (272, 208, 136, 128), 3: (304, 272, 152, 188), 4: (368, 320, 184, 220)}


def compose(n, yaw, crew=True, P=None):
    b, f = layers(n, yaw, P)
    img = Image.new('RGBA', (M.CW, M.CH), (0, 0, 0, 0))
    full = Image.fromarray(M.render(b + f, [], yaw))
    img.alpha_composite(Image.fromarray(M.render(b, [], yaw)))
    if crew:
        tc = tocam_local(yaw)[:2]
        order = sorted(range(len(SPEC[n]['benches'])), key=lambda i: SPEC[n]['benches'][i][0] * tc[1])
        for i in order:
            img.alpha_composite(Image.fromarray(orc_seated(n, i, yaw, P)))
    img.alpha_composite(Image.fromarray(M.render(f, [], yaw)))
    return full, img


if __name__ == "__main__":
    import sys
    BG = (66, 120, 150, 255)
    for n in [int(a) for a in sys.argv[1:]] or [1, 2, 3, 4]:
        CW, CH, AX, AY = CELLS[n]
        CM.set_cell(CW, CH, AX, AY)
        views = []
        for i, dn in enumerate(M.DIRS):
            full, img = compose(n, math.radians(45 * i))
            views.append((full, img))
            for im in (full, img):
                a = np.array(im)[..., 3] > 0; ys, xs = np.where(a)
                if ys.min() < 1 or xs.min() < 1 or ys.max() > CH - 2 or xs.max() > CW - 2:
                    print('edge', n, dn)
        bb = np.array([np.where(np.array(views[1][1])[..., 3] > 0) for _ in [0]][0])
        y0, y1, x0, x1 = bb[0].min() - 4, bb[0].max() + 4, bb[1].min() - 4, bb[1].max() + 4
        zm = 3 if n <= 2 else 2
        bw, bh = (x1 - x0) * zm, (y1 - y0) * zm
        sheet = Image.new('RGBA', (max(CW * 4, bw * 2 + 20), bh + 20 + CH * 4 + 20), BG)
        sheet.alpha_composite(views[1][0].crop((x0, y0, x1, y1)).resize((bw, bh), Image.NEAREST), (0, 0))
        sheet.alpha_composite(views[1][1].crop((x0, y0, x1, y1)).resize((bw, bh), Image.NEAREST), (sheet.width - bw, 0))
        for i in range(8):
            sheet.alpha_composite(views[i][0], ((i % 4) * CW, bh + 20 + (i // 4) * CH))
            sheet.alpha_composite(views[i][1], ((i % 4) * CW, bh + 40 + CH * 2 + (i // 4) * CH))
        sheet.save(f'lodz_{n}_akcept.png')
        print(n, 'ok', flush=True)
