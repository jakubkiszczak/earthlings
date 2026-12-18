"""Travelling smith's camp in a forest clearing, with a campfire - same engine/style as the other buildings."""
import math
import numpy as np
from PIL import Image
import engine as E
from engine import *          # noqa
from details import D

N, Z = E.N, E.Z


def build():
    G = np.zeros((N, N, Z), np.int16)
    A = np.ones((N, N, Z), np.float32)
    d = D(G, 41)
    rng = np.random.default_rng(13)

    def tree(x, y, h=14, r=7.0, seed=0):
        rr = np.random.default_rng(seed)
        for z in range(8, 8 + h):
            rad = 1.6 if z > 9 else 2.4
            d.ell((x + .5, y + .5, z + .5), (rad, rad, 0.55), BARK)
        for a in range(4):
            t = a * math.pi / 2 + seed
            d.line((x + .5, y + .5, 8.5), (x + .5 + 3 * math.cos(t), y + .5 + 3 * math.sin(t), 7.8), BARK, 0.6)
        top = 8 + h
        d.line((x + .5, y + .5, top - 4.5), (x + 4.5, y + 2.5, top - 0.5), BARK, 0.6)
        for k in range(6):
            c = (x + .5 + rr.uniform(-r * .5, r * .5), y + .5 + rr.uniform(-r * .5, r * .5), top + rr.uniform(-1, 4))
            rad = r * rr.uniform(0.55, 0.85)
            d.ell(c, (rad, rad, rad * 0.75), lambda X, Y, Z_: LEAF if (Z_ > c[2] - 1 and (X * 7 + Y * 3 + Z_) % 5) else LEAFDK)

    def pine(x, y, h=20, seed=0):
        d.ell((x + .5, y + .5, 9), (1.4, 1.4, 1.5), BARK)
        G[x, y, 8:8 + h // 2] = BARK
        for k, (zz, rad) in enumerate([(11, 6.0), (15, 5.0), (19, 4.0), (23, 2.8), (26, 1.6)]):
            zz = 8 + int((zz - 8) * h / 20)
            d.ell((x + .5, y + .5, zz), (rad, rad, 2.4), lambda X, Y, Z_, zz=zz: PINE if Z_ >= zz - 1 else LEAFDK)
        d.put(x, y, 8 + h, PINE)

    # ---------------- island: forest floor with a clearing ----------------
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    cx0, cy0 = 38.0, 39.0
    th = np.arctan2(ys - cy0, xs - cx0)
    r = 32 + 1.4 * np.sin(3 * th + .2) + 1.0 * np.sin(5 * th + 1.4) + 0.6 * np.sin(8 * th)
    dist = np.hypot(xs - cx0, ys - cy0)
    isl = dist < r
    noise = E.value_noise(N, 8, 33)
    G[:, :, 6][isl] = EARTH
    top = np.where(noise < 0.36, DIRT, GRASS)
    trampled = (np.hypot(xs - 38, ys - 42) < 13) & (noise < 0.7)
    top = np.where(trampled, DIRT, top)
    G[:, :, 7][isl] = top[isl]

    # ---------------- campfire ----------------
    FX, FY = 38, 44
    for a in range(12):
        t = a * 2 * math.pi / 12
        d.ell((FX + .5 + 3.2 * math.cos(t), FY + .5 + 3.2 * math.sin(t), 8.4), (0.95, 0.95, 0.8), STONE if a % 3 else PEBBLE)
    d.fill(FX - 2, FX + 2, FY - 2, FY + 2, 8, 8, COAL)
    d.fill(FX - 1, FX + 1, FY - 1, FY + 1, 8, 8, EMBER)
    for (p0, p1) in (((FX - 2.5, FY + .5, 8.6), (FX + 3.5, FY + .5, 9.4)), ((FX + .5, FY - 2.5, 9.4), (FX + .5, FY + 3.5, 8.6)),
                     ((FX - 1.5, FY - 1.5, 9.0), (FX + 2.5, FY + 2.5, 10.0))):
        d.line(p0, p1, BARK, 0.6)
    for (x, y, z) in [(FX, FY, 10), (FX, FY, 11), (FX + 1, FY, 10), (FX, FY + 1, 10), (FX - 1, FY, 10), (FX, FY, 12),
                      (FX + 1, FY + 1, 11), (FX, FY - 1, 11), (FX, FY, 13)]:
        d.put(x, y, z, FLAME if z > 10 else GLOW)
    for (x, y, z) in [(FX + 1, FY - 1, 15), (FX - 1, FY + 1, 17), (FX + 2, FY, 18), (FX, FY - 2, 20)]:
        d.put(x, y, z, FLAME)                                                       # sparks
    for (x, y) in ((FX - 3.5, FY - 2.5), (FX + 3.5, FY - 2.5), (FX, FY + 3.8)):    # tripod + cauldron
        d.line((x + .5, y + .5, 8.5), (FX + .5, FY + .5, 19.5), WOOD, 0.5)
    d.line((FX + .5, FY + .5, 19.5), (FX + .5, FY + .5, 16.5), IRON, 0.5)
    d.ell((FX + .5, FY + .5, 14.8), (2.0, 2.0, 1.7), IRON)
    d.fill(FX - 1, FX + 1, FY - 1, FY + 1, 16, 16, IRON); d.fill(FX, FX, FY, FY, 16, 16, PLANK)  # stew
    # log seats around the fire
    d.line((30.5, 40.5, 9.0), (30.5, 48.5, 9.0), BARK, 1.2); d.fill(30, 30, 40, 40, 8, 9, SAWDUST)
    d.line((34.5, 51.5, 9.0), (43.5, 51.5, 9.0), BARK, 1.2)
    d.fill(45, 46, 38, 39, 8, 10, BARK); d.fill(45, 46, 38, 39, 11, 11, SAWDUST)  # stump stool

    # ---------------- covered wagon of the travelling smith ----------------
    WX0, WX1, WY0, WY1 = 46, 59, 21, 28
    d.fill(WX0, WX1, WY0, WY1, 11, 11, PLANK)
    d.fill(WX0, WX1, WY0, WY1, 12, 18, PLANK); d.fill(WX0 + 1, WX1 - 1, WY0 + 1, WY1 - 1, 12, 17, 0)
    A[WX0 + 1:WX1, WY0 + 1:WY1, 12:18] = 0.3
    for x in (WX0, WX0 + 4, WX0 + 9, WX1):
        G[x, WY0, 11:19] = WOOD; G[x, WY1, 11:19] = WOOD
    d.fill(WX0, WX1, WY1, WY1, 11, 11, WOOD); d.fill(WX0, WX1, WY1, WY1, 18, 18, WOOD)
    for y in range(WY0 - 1, WY1 + 2):                                            # plank roof
        dy = abs(y + .5 - (WY0 + WY1 + 1) / 2)
        hz = 21 - int(dy / 2.2)
        d.fill(WX0 - 1, WX1 + 1, y, y, hz, hz, ROOFW)
        d.fill(WX0, WX1, y, y, 19, hz - 1, PLANK)
    d.fill(51, 53, WY1, WY1, 12, 16, PLANK); d.fill(51, 53, WY1, WY1, 12, 12, WOOD)  # door with a little window
    d.fill(52, 52, WY1, WY1, 14, 15, OCULUS); d.put(53, WY1 + 1, 13, IRON)
    d.shield_y(WY1 + 1, 56.5, 15.0, BALR, 1.9); d.put(56, WY1 + 2, 15, GOLDW); d.put(57, WY1 + 2, 14, GOLDW)
    for k in range(8):                                                           # rope coil + horseshoes on the wall
        a = k * 0.8
        d.put(int(48 + 1.2 * math.cos(a)), WY1 + 1, int(15 + 1.2 * math.sin(a)), ROPE)
    d.put(49, WY1 + 1, 13, STEELW); d.put(50, WY1 + 1, 13, STEELW)
    for (x, y) in ((48, WY0 - 1), (57, WY0 - 1), (48, WY1 + 1), (57, WY1 + 1)):
        d.G  # wheels (axle along y)
        for xx in range(x - 4, x + 5):
            for zz in range(5, 15):
                dd = math.hypot(xx + .5 - (x + .5), zz + .5 - 10.2)
                if dd <= 3.2:
                    spoke = abs(xx - x) < 1 or abs(zz + .5 - 10.2) < 0.6
                    G[xx, y, zz] = IRON if dd > 2.4 else (PLANK if dd > 1.6 or spoke or dd < 0.9 else 0)
    d.line((WX0 - 0.5, 24.5, 11.0), (WX0 - 7.5, 24.5, 9.0), WOOD, 0.6)            # tongue
    d.barrel(61, 25, 11, 5); d.fill(60, 62, 25, 25, 13, 13, IRON)                # barrel strapped at the back
    d.ell((52.5, 24.5, 22.2), (5.5, 1.6, 1.3), CANVAS); d.fill(50, 50, 23, 26, 22, 23, LEATHER)   # rolled canvas on the roof
    d.fill(55, 55, 23, 26, 22, 23, LEATHER)

    # iron stove with a chimney pipe
    d.ell((42.5, 27.5, 10.5), (1.9, 1.9, 2.4), IRON); d.fill(41, 43, 27, 27, 9, 10, OCULUS); d.put(42, 28, 9, EMBER)
    d.fill(42, 42, 27, 27, 13, 20, STEELW); d.put(42, 27, 21, IRON); d.put(41, 27, 21, IRON); d.put(43, 27, 21, IRON)
    d.ell((41.5, 26.5, 23.5), (1.4, 1.4, 1.0), SMOKE); d.ell((40.5, 25.5, 25.5), (1.8, 1.8, 1.2), SMOKE)

    # ---------------- patched canvas tent ----------------
    TY, TX0, TX1 = 29, 16, 30                    # ridge along x, open end facing +x
    for x in range(TX0, TX1 + 1):
        for y in range(TY - 6, TY + 7):
            dy = abs(y + .5 - (TY + .5))
            ztop = int(20 - dy)
            if ztop < 8:
                continue
            for z in range(8, ztop + 1):
                if not (z == ztop or x == TX0 or dy >= 5.5):
                    continue
                m = CANVAS
                if z == ztop and (x * 5 + y * 3) % 13 == 0 and 1 < dy < 5 and TX0 + 1 < x < TX1 - 1:
                    m = (PAPER, BUSH, LEATHER)[(x + y) % 3]
                d.put(x, y, z, m)
    for y in range(TY - 6, TY + 7):                                              # flaps tied back at the open end
        dy = abs(y + .5 - (TY + .5))
        if dy > 3:
            for z in range(8, int(20 - dy) + 1):
                d.put(TX1, y, z, CANVAS)
    A[TX0 + 1:TX1 + 1, TY - 5:TY + 6, 8:20] = 0.32
    d.fill(TX0 - 1, TX1 + 1, TY, TY, 21, 21, WOOD)
    for x in (TX0 - 1, TX1 + 1):
        G[x, TY, 8:21] = WOOD
    d.put(TX1 + 1, TY - 4, 12, ROPE); d.put(TX1 + 1, TY + 4, 12, ROPE)
    d.fill(TX0 + 3, TX1 - 3, TY - 2, TY + 1, 8, 8, BLUEP); d.fill(TX0 + 3, TX0 + 4, TY - 2, TY + 1, 9, 9, CANVAS)   # bedroll
    for (x, y) in ((TX0, TY - 7), (TX0, TY + 7), (TX1, TY - 7), (TX1, TY + 7)):
        d.put(x, y, 8, WOOD)

    # ---------------- workbench under a canvas awning + grindstone + anvil ----------------
    for (x, y) in ((11, 41), (20, 41), (11, 48), (20, 48)):
        d.fill(x, x, y, y, 8, 17, WOOD)
    for x in range(10, 22):
        for y in range(40, 50):
            z = 18 - int((y - 40) * 3 / 10)
            m = CANVAS if not ((x - 12) // 3 == 1 and (y - 42) // 3 == 0) else BUSH
            d.put(x, y, z, m)
    d.fill(12, 19, 43, 46, 11, 11, PLANK)
    for (x, y) in ((12, 43), (19, 43), (12, 46), (19, 46)):
        d.fill(x, x, y, y, 8, 10, WOOD)
    d.put(14, 44, 12, STEELW); d.put(15, 44, 12, STEELW); d.put(16, 44, 12, STEELW); d.put(17, 45, 12, IRON)
    d.fill(13, 18, 45, 45, 12, 12, STEELW) if False else None
    d.put(18, 44, 12, WOOD); d.put(13, 46, 12, IRON)
    for z in range(9, 15):                                                       # grindstone
        for x in range(7, 13):
            if math.hypot(x + .5 - 9.5, z + .5 - 12) <= 2.6:
                G[x, 53, z] = STONE if math.hypot(x + .5 - 9.5, z + .5 - 12) > 1 else WOOD
    d.fill(8, 11, 52, 54, 8, 9, WOOD); d.line((12.5, 53.5, 12.5), (14.5, 53.5, 13.5), WOOD, 0.5)
    for z in (8, 9, 10):                                                         # anvil on a stump
        for x in range(23, 28):
            for y in range(53, 58):
                if math.hypot(x + .5 - 25.5, y + .5 - 55.5) <= 2.0:
                    G[x, y, z] = BARK
    d.fill(24, 27, 55, 56, 11, 11, IRON); d.fill(25, 26, 55, 56, 12, 12, IRON); d.fill(23, 28, 55, 56, 13, 13, IRON)
    d.put(29, 55, 13, IRON); d.put(23, 57, 8, STEELW); d.put(22, 57, 8, WOOD)

    # ---------------- props ----------------
    d.barrel(60, 33, 8, 4)                                                       # barrel full of swords
    for (x, y, hh) in ((59, 32, 5), (61, 33, 4), (60, 34, 6), (59, 34, 3)):
        d.fill(x, x, y, y, 12, 12 + hh, STEELW); d.put(x, y, 12 + hh, WOOD)
    d.crate(54, 32, 8, 3); d.crate(55, 32, 11, 2); d.sack(52, 35); d.sack(50, 34)
    d.barrel(8, 38, 8, 4)
    for k in range(3):                                                           # firewood stack
        for j in range(3 - k):
            d.fill(33 + j * 2 + k, 34 + j * 2 + k, 32, 36, 8 + k * 2, 9 + k * 2, BARK)
    d.fill(29, 30, 34, 35, 8, 9, BARK); d.fill(29, 29, 34, 34, 10, 13, WOOD); d.fill(28, 29, 34, 34, 10, 10, STEELW)   # axe in a block
    d.lantern(31, 52, 14, post=True) if False else None
    d.fill(44, 44, 49, 49, 8, 15, WOOD); d.fill(44, 46, 49, 49, 15, 15, WOOD); d.wall_lantern(46, 48, 12)   # lantern on a crooked pole
    d.bucket(41, 50, WATER); d.fill(47, 48, 46, 46, 8, 8, IRON); d.put(48, 46, 9, IRON)                  # bucket, pan
    # forest: a ring of trees and pines inside the island edge, denser at the back
    spots = [(192, 28, 'p', 17), (214, 27, 't', 14), (236, 28, 'p', 21), (258, 27, 't', 15), (280, 28, 'p', 20),
             (300, 28, 't', 13), (322, 29, 'p', 16), (125, 28, 'p', 9)]
    for i, (ang, rad, kind, h) in enumerate(spots):
        x = int(cx0 + rad * math.cos(math.radians(ang))); y = int(cy0 + rad * math.sin(math.radians(ang)))
        if kind == 't':
            tree(x, y, h, 4.2 + h * 0.1, seed=i)
        else:
            pine(x, y, h, seed=i)
    # fallen log, stumps, mushrooms, bushes, flowers, grass
    d.line((60.5, 54.5, 9.0), (68.5, 50.5, 9.0), BARK, 1.3); d.ell((61, 55, 10.3), (1.0, 1.0, 0.6), MOSS)
    for (x, y) in ((16, 60), (64, 40), (28, 14)):
        d.fill(x, x + 1, y, y + 1, 8, 9, BARK); d.fill(x, x + 1, y, y + 1, 10, 10, SAWDUST)
    for (x, y) in ((62, 53), (15, 30), (50, 60), (8, 34), (34, 62), (66, 44)):
        d.put(x, y, 8, PAPER); d.put(x, y, 9, FLOWR)
    for (x, y, rr) in ((4, 36, 2.2), (70, 38, 2.0), (12, 62, 2.0), (46, 68, 2.0), (66, 58, 1.8), (28, 70, 1.6)):
        d.bush(x, y, rr)
    for (x, y, rr) in ((58, 58, 1.8), (50, 64, 1.6)):
        d.bush(x, y, rr)
    for (x, y) in ((10, 56), (62, 44), (46, 62), (20, 18), (54, 16)):
        d.flowers(x, y, 8, 3)
    for x in range(N):
        for y in range(N):
            if G[x, y, 7] == GRASS and G[x, y, 8] == 0 and rng.random() < 0.08:
                G[x, y, 8] = TUFT
            elif G[x, y, 7] == DIRT and G[x, y, 8] == 0 and rng.random() < 0.01:
                G[x, y, 8] = PEBBLE
    return G, A


if __name__ == "__main__":
    BG = (75, 85, 102, 255)
    G, A = build()
    imgs = [E.render(*E.rotate(G, A, k)) for k in range(4)]
    Fr = np.stack(imgs); a = Fr[..., 3].max(0) > 0
    ys, xs = np.where(a); Fr = Fr[:, ys.min() - 2:ys.max() + 3, xs.min() - 2:xs.max() + 3]
    np.save('oboz_views.npy', Fr)
    h, w = Fr.shape[1:3]
    big = Image.new('RGBA', (w, h), BG); big.alpha_composite(Image.fromarray(Fr[0]))
    big.resize((w * 3, h * 3), Image.NEAREST).save('oboz_akcept_x3.png')
    row = Image.new('RGBA', (w * 4, h), BG)
    for k in range(4):
        row.alpha_composite(Image.fromarray(Fr[k]), (k * w, 0))
    row.save('oboz_4_widoki.png')
    print('size', w, h)
