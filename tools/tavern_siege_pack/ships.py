"""Decked sailing boats for 3 and 4 heroes (walkable deck, stern rudder with tiller) - character engine, units = px.
Layers: back (hull, deck, cargo), mast (mast, sail, rigging), front (bulwark facing the camera)."""
import math, sys
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, Rx, Ry, Rz, nrm
import chop_mino as CM
from catapult import Box
import catapult
import boats as BT          # palettes + style

M.GROUND_CLIP = True

SPEC = {
    3: dict(L=100.0, W=33.0, Hd=13.0, BW=6.5, mast=dict(y=30.0, h=96.0, sw=31.0, sh=50.0), nest=False, bowsprit=0.0,
            crew=[(-6.0, -70.0, 'helm'), (12.0, -42.0, 'deck'), (-12.0, -18.0, 'deck')]),
    4: dict(L=118.0, W=38.0, Hd=15.0, BW=7.0, mast=dict(y=34.0, h=128.0, sw=40.0, sh=66.0), nest=True, bowsprit=30.0,
            crew=[(-8.0, -84.0, 'helm'), (14.0, -58.0, 'deck'), (-14.0, -34.0, 'deck'), (12.0, -8.0, 'deck')]),
}


def outline(y, L, W):
    if y >= 0:
        t = min(y / L, 1.0)
        return W * max(0.0, 1 - t ** 2.2) ** 0.6
    t = min(-y / L, 1.0)
    return W * max(0.0, 1 - t ** 5) ** 0.5


def ship(n, P=None):
    P = P or {}
    sp = SPEC[n]; L, W, Hd, BW = sp['L'], sp['W'], sp['Hd'], sp['BW']
    yS = -0.93 * L                                    # transom
    back, mast, bulw = [], [], []
    # ---------------- hull strakes (waterline z = 0 cuts the hull)
    NS = 5
    ys = np.linspace(yS, L * 0.985, 60)
    for k in range(NS):
        z0 = -6.0 + k * (Hd + 6.0) / NS; z1 = z0 + (Hd + 6.0) / NS + 0.5; zc = (z0 + z1) / 2
        w = W * (0.74 + 0.26 * (k + 1) / NS)
        mat = 'paintB' if k == NS - 1 else ('hull' if k % 2 else 'hulldk')
        for sx in (1, -1):
            for i in range(len(ys) - 1):
                a = np.array([sx * outline(ys[i], L, w), ys[i], zc]); b = np.array([sx * outline(ys[i + 1], L, w), ys[i + 1], zc])
                d = b - a; ln = np.linalg.norm(d); d /= ln
                side = np.cross(d, [0, 0, 1.0]); side /= np.linalg.norm(side)
                back.append(Box((a + b) / 2 - side * 0.4, (1.2, ln / 2 + 0.6, (z1 - z0) / 2 + 0.3), mat, 1 + k, np.stack([side, d, [0, 0, 1.0]], 1)))
    wT = outline(yS, L, W)
    back.append(Box((0, yS, (Hd - 6) / 2), (wT, 1.2, (Hd + 6) / 2 + 0.5), 'hulldk', 6))                  # transom
    back.append(Box((0, yS - 0.6, Hd - 2.0), (wT - 1.0, 0.4, 1.6), 'paintB', 6))
    # stem
    for a, b, r in (((0, L - 2, -5), (0, L + 1.5, 6), 1.8), ((0, L + 1.5, 6), (0, L + 3.0, Hd + 8), 1.6)):
        back.append(Cap(a, b, r, 'hulldk', 7))
    back.append(Ell((0, L - 4.0, Hd * 0.5), (2.6, 6.0, Hd * 0.6 + 3), 'hulldk', 7))
    # ---------------- deck: planks running fore-aft with seams
    for y in np.arange(yS + 1.5, L * 0.93, 3.0):
        w = outline(y, L, W) - 0.8
        if w > 1:
            back.append(Box((0, y, Hd), (w, 1.7, 0.7), 'deck', 8))
    for x in np.arange(-W + 4, W - 3, 4.2):
        y0 = yS + 2; y1 = L * 0.9
        ys2 = [y for y in np.arange(y0, y1, 3.0) if outline(y, L, W) - 1.5 > abs(x)]
        if ys2:
            back.append(Box((x, (ys2[0] + ys2[-1]) / 2, Hd + 0.72), (0.18, (ys2[-1] - ys2[0]) / 2, 0.05), 'hulldk', 8))
    # ---------------- bulwark + rail (split later: the camera-facing side goes to the front layer)
    ys = np.linspace(yS, L * 0.97, 46)
    for sx in (1, -1):
        for i in range(len(ys) - 1):
            a = np.array([sx * outline(ys[i], L, W), ys[i], Hd + BW / 2]); b = np.array([sx * outline(ys[i + 1], L, W), ys[i + 1], Hd + BW / 2])
            d = b - a; ln = np.linalg.norm(d); d /= ln
            side = np.cross(d, [0, 0, 1.0]); side /= np.linalg.norm(side)
            bulw.append(Box((a + b) / 2 - side * 0.4, (0.9, ln / 2 + 0.5, BW / 2), 'hull', 9, np.stack([side, d, [0, 0, 1.0]], 1)))
            bulw.append(Cap(a + [0, 0, BW / 2 + 0.4], b + [0, 0, BW / 2 + 0.4], 1.1, 'hulldk', 9))
        for y in np.arange(yS + 6, L * 0.85, 14.0):                                     # stanchions inside
            bulw.append(Cap((sx * (outline(y, L, W) - 1.4), y, Hd + 0.5), (sx * (outline(y, L, W) - 1.4), y, Hd + BW + 0.6), 0.7, 'hulldk', 9))
    bulw.append(Box((0, yS, Hd + BW / 2), (wT, 0.9, BW / 2), 'hull', 9))
    bulw.append(Cap((-wT, yS, Hd + BW + 0.4), (wT, yS, Hd + BW + 0.4), 1.1, 'hulldk', 9))
    # ---------------- rudder on the transom + tiller over the deck
    rud = P.get('rudder', 0.0)
    Rr = Rz(math.radians(rud))
    piv = np.array([0, yS - 1.6, 0.0])
    blade = Box(piv + Rr @ np.array([0, -5.4, (Hd - 6) / 2]), (1.3, 5.4, (Hd + 6) / 2 + 1.0), 'hulldk', 10, Rr)
    back.append(blade)
    back.append(Box(piv + Rr @ np.array([0, -5.6, 3.0]), (1.45, 5.6, 0.7), 'iron', 10, Rr))
    back.append(Box(piv + Rr @ np.array([0, -5.6, Hd - 2.0]), (1.45, 5.6, 0.7), 'iron', 10, Rr))
    back.append(Box(piv + Rr @ np.array([0, -10.6, (Hd - 6) / 2]), (1.45, 0.6, (Hd + 6) / 2 + 1.0), 'paintR', 10, Rr))
    for z in (2.0, Hd - 3.0):
        back.append(Cap((-1.6, yS - 0.8, z), (1.6, yS - 0.8, z), 0.7, 'iron', 10))
    head = piv + np.array([0, 0, Hd + BW + 1.5])
    back.append(Cap(piv + [0, 0, Hd - 2.0], head, 1.8, 'hulldk', 10))
    tiller_end = head + Rz(math.radians(-rud)) @ np.array([0, 22.0, 1.5])
    back.append(Cap(head, tiller_end, 1.5, 'cwood', 10))
    back.append(Ell(head, (2.2, 2.2, 1.6), 'iron', 10))
    back.append(Cap(tiller_end, tiller_end + np.array([0, 2.5, 0.2]), 1.3, 'leather', 10))
    # ---------------- deck furniture
    hy = -0.30 * L
    back.append(Box((0, hy, Hd + 1.4), (8.5, 7.0, 1.2), 'hulldk', 11))                         # cargo hatch
    back.append(Box((0, hy, Hd + 2.2), (7.0, 5.6, 0.5), 'deck', 11))
    for x in (-3.5, 0.0, 3.5):
        back.append(Box((x, hy, Hd + 2.75), (0.2, 5.4, 0.05), 'hulldk', 11))
    back.append(Cap((-8.5, hy - 7.0, Hd + 2.6), (-8.5, hy + 7.0, Hd + 2.6), 0.5, 'iron', 11))
    mx = sp['mast']['y']
    for (x, y) in ((-W * 0.50, mx - 12), (-W * 0.50 + 7.6, mx - 16)):                        # barrels
        back.append(Cap((x, y, Hd + 0.6), (x, y, Hd + 10.5), 3.6, 'cwood', 12))
        for z in (Hd + 2.6, Hd + 8.6):
            back.append(Cap((x, y, z - 0.4), (x, y, z + 0.4), 3.9, 'iron', 12))
        back.append(Ell((x, y, Hd + 10.6), (3.2, 3.2, 0.5), 'cwooddk', 12))
    back.append(Box((W * 0.5, mx - 14, Hd + 4.6), (4.6, 4.6, 4.0), 'cwood', 12, Rz(0.3)))          # crate
    back.append(Box((W * 0.5, mx - 14, Hd + 4.6), (4.8, 0.6, 4.1), 'cwooddk', 12, Rz(0.3)))
    back.append(Box((W * 0.5, mx - 14, Hd + 4.6), (0.6, 4.8, 4.1), 'cwooddk', 12, Rz(0.3)))
    for k in range(3):                                                                         # rope coil at the bow
        back.append(Ell((W * 0.22, L * 0.70, Hd + 1.0 + 0.6 * k), (3.6 - 0.5 * k, 3.6 - 0.5 * k, 0.55), 'rope', 12))
    ap = np.array([-(outline(L * 0.62, L, W) + 1.6), L * 0.62, Hd - 1.0])                     # anchor on the bow side
    back.append(Cap(ap + [0, 0, 4.0], ap + [0, 0, -5.0], 0.8, 'iron', 12))
    back.append(Cap(ap + [0, -3.2, -3.4], ap + [0, 3.2, -3.4], 0.75, 'iron', 12))
    back.append(Cap(ap + [0, -3.2, -3.4], ap + [0, -4.0, -1.6], 0.7, 'iron', 12))
    back.append(Cap(ap + [0, 3.2, -3.4], ap + [0, 4.0, -1.6], 0.7, 'iron', 12))
    for sx in (1, -1):                                                                         # stowed sweeps along the rail
        x = sx * (outline(-10, L, W) - 3.0)
        back.append(Cap((x, -0.42 * L, Hd + 1.2), (x * 0.92, 0.35 * L, Hd + 1.2), 0.75, 'cwood', 12))
        back.append(Ell((x * 0.92, 0.38 * L, Hd + 1.2), (1.6, 4.6, 0.45), 'cwood', 12))
    post = np.array([0, yS + 2.5, Hd + BW + 1.0])                                             # stern lantern post
    back.append(Cap(post, post + [0, 0, 12.0], 0.8, 'hulldk', 13))
    back.append(Cap(post + [0, 0, 12.0], post + [0, -3.0, 13.0], 0.5, 'iron', 13))
    back.append(Ell(post + [0, -3.6, 10.6], (1.8, 1.8, 2.4), 'brass', 13))
    back.append(Ell(post + [0, -3.6, 10.4], (1.1, 1.1, 1.4), 'glow', 13))
    # ---------------- mast, yard, sail, rigging, crow's nest, bowsprit
    m = sp['mast']; top = np.array([0, m['y'], Hd + m['h']])
    mast.append(Cap((0, m['y'], Hd), top, 2.1, 'cwooddk', 20))
    mast.append(Ell((0, m['y'], Hd + 0.8), (3.6, 3.6, 1.1), 'iron', 20))
    zt = top[2] - 6.0 - (14.0 if sp['nest'] else 0.0); zb = zt - m['sh']
    mast.append(Cap((-m['sw'] - 3, m['y'] + 1.0, zt + 0.8), (m['sw'] + 3, m['y'] + 1.0, zt + 0.8), 1.2, 'cwooddk', 20))
    mast.append(Cap((-m['sw'] - 2, m['y'] + 3.8, zb), (m['sw'] + 2, m['y'] + 3.8, zb), 0.9, 'cwooddk', 20))
    NSt, NZ = 8, 6
    for k in range(NSt):
        x0 = -m['sw'] + k * 2 * m['sw'] / NSt; x1 = x0 + 2 * m['sw'] / NSt; xc = (x0 + x1) / 2
        bil = 5.5 * P.get('billow', 1.0) * (1 - (xc / m['sw']) ** 2)
        for j in range(NZ):
            z0 = zb + j * m['sh'] / NZ; z1 = z0 + m['sh'] / NZ; zc = (z0 + z1) / 2
            bz = math.sin(math.pi * (zc - zb) / m['sh'])
            mast.append(Box((xc, m['y'] + 2.0 + bil * bz, zc), ((x1 - x0) / 2 + 0.3, 0.5, (z1 - z0) / 2 + 0.3),
                            'paintR' if k % 2 else 'sail', 21))
    if sp['nest']:
        nz = top[2] - 12.0
        mast.append(Cap((0, m['y'], nz - 2.4), (0, m['y'], nz + 2.4), 5.0, 'cwood', 22))
        mast.append(Cap((0, m['y'], nz + 2.0), (0, m['y'], nz + 2.8), 5.4, 'iron', 22))
    bow_pt = np.array([0, L + 3.0, Hd + 8])
    if sp['bowsprit']:
        bs = bow_pt + np.array([0, sp['bowsprit'], 7.0])
        back.append(Cap(bow_pt - [0, 6, 1.5], bs, 1.4, 'cwooddk', 7))
        bow_pt = bs
    for p in (bow_pt, (0, yS + 1.0, Hd + BW + 1.0), (outline(m['y'] - 10, L, W), m['y'] - 10, Hd + BW),
              (-outline(m['y'] - 10, L, W), m['y'] - 10, Hd + BW), (outline(m['y'] - 22, L, W), m['y'] - 22, Hd + BW),
              (-outline(m['y'] - 22, L, W), m['y'] - 22, Hd + BW)):
        mast.append(Cap(top - [0, 0, 1.5], np.asarray(p, float), 0.38, 'rope', 23))
    for sx in (1, -1):                                                                         # sheets to the boom ends
        mast.append(Cap((sx * m['sw'], m['y'] + 3.8, zb), (sx * outline(m['y'] - 28, L, W), m['y'] - 28, Hd + BW), 0.32, 'rope', 23))
    mast += catapult.flag(top + np.array([0, 0, 1.5]), P.get('flag', 0.0), 24)
    # ---------------- water
    foam = []
    for sx in (1, -1):
        for y in np.linspace(yS, L * 0.95, 40):
            foam.append(Ell((sx * (outline(y, L, W * 0.80) + 1.4), y, 0.1), (2.0, 3.0, 0.35), 'foam', 30))
        foam.append(Ell((sx * 3.4, L + 2.6, 0.2), (3.0 + P.get('bowwave', 0.0), 4.0 + P.get('bowwave', 0.0), 0.45), 'foam', 30, Rz(sx * 0.5)))
        wp = P.get('wake', 0.0)
        for k in range(4):
            q = (k + wp) % 4
            foam.append(Ell((sx * (5 + 6 * q), yS - 4 - 4 * q, 0.05), (1.1, 3.2 - 0.4 * q, 0.2), 'ripple', 30, Rz(-sx * 0.45)))
    return back, mast, bulw, foam


def tocam_local(yaw):
    return np.linalg.inv(M.Rz(-yaw)) @ (-M.F_)


def layers(n, yaw, P=None):
    back, mast, bulw, foam = ship(n, P)
    tc = tocam_local(yaw)[:2]; tc = tc / np.linalg.norm(tc)
    c = lambda p: (p.c if isinstance(p, (Ell, Box)) else (p.a + p.b) / 2)[:2]
    front = [p for p in bulw if c(p) @ tc > 2.0]
    back = back + [p for p in bulw if c(p) @ tc <= 2.0] + foam
    return back, mast, front


HEROES = {
    'ork': ('orc_out/hero_ork_{d}.png', 96, 110, 48, 94),
    'minotaur': ('out/hero_minotaur_{d}.png', 82, 93, 41, 82),
    'szkielet': ('undead_out/npc_nieumarly_{d}.png', 82, 93, 41, 82),
    'orczyca': ('orc_out/hero_orczyca_{d}.png', 96, 110, 48, 94),
}
CREW = {3: ['ork', 'minotaur', 'szkielet'], 4: ['ork', 'minotaur', 'szkielet', 'orczyca']}
CELLS = {3: (400, 400, 200, 268), 4: (480, 480, 240, 316)}


def compose(n, yaw, crew=True, P=None):
    CW, CH, AX, AY = CELLS[n]
    back, mast, front = layers(n, yaw, P)
    full = M.render(back + mast + front, [], yaw)
    img = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    img.alpha_composite(Image.fromarray(M.render(back, [], yaw)))
    items = [(CM.proj(np.array([0, SPEC[n]['mast']['y'], SPEC[n]['Hd']]), yaw, AX, AY)[1], 'mast', None)]
    if crew:
        d = M.DIRS[int(round(math.degrees(yaw) / 45)) % 8]
        for (x, y, role), name in zip(SPEC[n]['crew'], CREW[n]):
            (sx, sy), dep = CM.proj(np.array([x, y, SPEC[n]['Hd'] + 0.7]), yaw, AX, AY)
            f, cw, ch, hx, hy = HEROES[name]
            items.append((dep, 'hero', (Image.open(f.format(d=d)).crop((0, 0, cw, ch)), int(round(sx)) - hx, int(round(sy)) - hy)))
    mimg = Image.fromarray(M.render(mast, [], yaw))
    for dep, kind, data in sorted(items, key=lambda t: -t[0]):
        if kind == 'mast':
            img.alpha_composite(mimg)
        else:
            img.alpha_composite(data[0], (data[1], data[2]))
    img.alpha_composite(Image.fromarray(M.render(front, [], yaw)))
    return Image.fromarray(full), img


if __name__ == "__main__":
    BG = (66, 120, 150, 255)
    for n in [int(a) for a in sys.argv[1:]] or [3, 4]:
        CW, CH, AX, AY = CELLS[n]
        CM.set_cell(CW, CH, AX, AY)
        views = []
        for i, dn in enumerate(M.DIRS):
            full, img = compose(n, math.radians(45 * i))
            views.append((full, img))
            for im in (full, img):
                a = np.array(im)[..., 3] > 0; ys, xs = np.where(a)
                if ys.min() < 1 or xs.min() < 1 or ys.max() > CH - 2 or xs.max() > CW - 2:
                    print('edge', n, dn, ys.min(), ys.max(), xs.min(), xs.max())
        a = np.array(views[1][1])[..., 3] > 0; ys, xs = np.where(a)
        x0, x1, y0, y1 = xs.min() - 4, xs.max() + 4, ys.min() - 4, ys.max() + 4
        zm = 2; bw, bh = (x1 - x0) * zm, (y1 - y0) * zm
        sw = max(CW * 4, bw * 2 + 20)
        sheet = Image.new('RGBA', (sw, bh + 20 + CH * 4 + 20), BG)
        sheet.alpha_composite(views[1][0].crop((x0, y0, x1, y1)).resize((bw, bh), Image.NEAREST), (0, 0))
        sheet.alpha_composite(views[1][1].crop((x0, y0, x1, y1)).resize((bw, bh), Image.NEAREST), (sw - bw, 0))
        for i in range(8):
            sheet.alpha_composite(views[i][0], ((i % 4) * CW, bh + 20 + (i // 4) * CH))
            sheet.alpha_composite(views[i][1], ((i % 4) * CW, bh + 40 + CH * 2 + (i // 4) * CH))
        sheet.save(f'lodz_{n}_akcept.png')
        print(n, 'ok', flush=True)
