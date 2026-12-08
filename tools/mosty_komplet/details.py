"""Extra detail passes for the workshop and the forge (applied on top of their build())."""
import math
import numpy as np
import engine as E
from engine import *   # noqa: material ids

N, Z = E.N, E.Z


class D:
    def __init__(s, G, seed=1):
        s.G = G; s.r = np.random.default_rng(seed)

    def fill(s, x0, x1, y0, y1, z0, z1, m):
        s.G[max(x0, 0):x1 + 1, max(y0, 0):y1 + 1, max(z0, 0):z1 + 1] = m

    def put(s, x, y, z, m):
        if 0 <= x < N and 0 <= y < N and 0 <= z < Z:
            s.G[x, y, z] = m

    def line(s, p0, p1, m, r=0.5):
        p0, p1 = np.array(p0, float), np.array(p1, float)
        for t in np.linspace(0, 1, int(np.abs(p1 - p0).max() * 3) + 1):
            c = p0 + (p1 - p0) * t
            lo = np.floor(c - r + 0.5).astype(int); hi = np.floor(c + r - 0.5).astype(int)
            s.G[lo[0]:hi[0] + 1, lo[1]:hi[1] + 1, lo[2]:hi[2] + 1] = m

    def ell(s, c, rr, m, only_empty=False):
        c = np.array(c, float); rr = np.array(rr, float)
        lo = np.floor(c - rr).astype(int); hi = np.ceil(c + rr).astype(int)
        for x in range(max(lo[0], 0), min(hi[0], N - 1) + 1):
            for y in range(max(lo[1], 0), min(hi[1], N - 1) + 1):
                for z in range(max(lo[2], 0), min(hi[2], Z - 1) + 1):
                    if ((x + .5 - c[0]) / rr[0]) ** 2 + ((y + .5 - c[1]) / rr[1]) ** 2 + ((z + .5 - c[2]) / rr[2]) ** 2 <= 1:
                        if not only_empty or s.G[x, y, z] == 0:
                            s.G[x, y, z] = m(x, y, z) if callable(m) else m

    # ---- reusable props ----
    def lantern(s, x, y, z, post=False):
        if post:
            s.G[x, y, 8:z] = WOOD
        s.put(x, y, z, IRON); s.put(x, y, z + 1, GLOW); s.put(x, y, z + 2, IRON)

    def wall_lantern(s, x, y, z, dx=0, dy=1):
        s.put(x + dx, y + dy, z + 2, IRON); s.put(x + dx, y + dy, z + 1, GLOW); s.put(x + dx, y + dy, z, IRON)

    def flower_box(s, x0, x1, y, z, axis='x'):
        if axis == 'x':
            s.fill(x0, x1, y, y, z, z, PLANK)
            for x in range(x0, x1 + 1):
                s.put(x, y, z + 1, (FLOWR, BUSH, FLOWY)[(x - x0) % 3])
        else:
            s.fill(y, y, x0, x1, z, z, PLANK)
            for yy in range(x0, x1 + 1):
                s.put(y, yy, z + 1, (FLOWR, BUSH, FLOWY)[(yy - x0) % 3])

    def bush(s, x, y, rad=2.2):
        s.ell((x + .5, y + .5, 8.6), (rad, rad, rad * 0.8), lambda X, Y, Z_: BUSH if (X + Y + Z_) % 4 else GRASS, only_empty=True)
        if s.r.random() < 0.6:
            s.put(x, y, int(8.6 + rad * 0.8), FLOWR if s.r.random() < 0.5 else FLOWY)

    def flowers(s, cx, cy, n=8, rad=3):
        for _ in range(n):
            x = int(cx + s.r.uniform(-rad, rad)); y = int(cy + s.r.uniform(-rad, rad))
            if 0 <= x < N and 0 <= y < N and s.G[x, y, 7] == GRASS and s.G[x, y, 8] == 0:
                s.G[x, y, 8] = FLOWR if s.r.random() < 0.5 else FLOWY

    def fence(s, pts, h=11):
        for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
            n = int(max(abs(x1 - x0), abs(y1 - y0)))
            for i in range(n + 1):
                x = round(x0 + (x1 - x0) * i / max(n, 1)); y = round(y0 + (y1 - y0) * i / max(n, 1))
                if s.G[x, y, 7] == 0:
                    continue
                if i % 3 == 0:
                    s.G[x, y, 8:h] = WOOD
                else:
                    s.put(x, y, h - 2, PLANK); s.put(x, y, h - 4, PLANK)

    def barrel(s, cx, cy, z0, h=4, top=None):
        for z in range(z0, z0 + h):
            bulge = 1.7 + 0.35 * math.sin(math.pi * (z - z0 + .5) / h)
            for x in range(cx - 3, cx + 4):
                for y in range(cy - 3, cy + 4):
                    d = math.hypot(x + .5 - cx, y + .5 - cy)
                    if d <= bulge:
                        s.G[x, y, z] = IRON if (z - z0) in (0, h - 1) else PLANK
                        if top is not None and z == z0 + h - 1 and d < bulge - 1:
                            s.G[x, y, z] = top

    def bucket(s, x, y, top=WATER):
        s.fill(x, x + 1, y, y + 1, 8, 9, PLANK); s.put(x, y, 9, top); s.put(x + 1, y + 1, 9, IRON)

    def sack(s, x, y, top=CANVAS):
        s.ell((x + .5, y + .5, 9.2), (1.5, 1.3, 1.8), CANVAS); s.put(x, y, 11, ROPE if top == CANVAS else top)

    def crate(s, x0, y0, z0, sz=3, label=None):
        s.fill(x0, x0 + sz - 1, y0, y0 + sz - 1, z0, z0 + sz - 1, PLANK)
        for x, y in [(x0, y0), (x0 + sz - 1, y0), (x0, y0 + sz - 1), (x0 + sz - 1, y0 + sz - 1)]:
            s.G[x, y, z0:z0 + sz] = WOOD
        if label:
            s.put(x0 + sz // 2, y0 + sz - 1, z0 + sz // 2, label)

    def roof_moss(s, mat=SLATE, p=0.06, seed=3):
        r = np.random.default_rng(seed)
        top = np.zeros_like(s.G, bool)
        top[:, :, :-1] = (s.G[:, :, :-1] == mat) & (s.G[:, :, 1:] == 0)
        n = E.value_noise(N, 6, seed)[:, :, None]
        s.G[top & (r.random(s.G.shape) < p + 0.12 * (n > 0.75))] = MOSS

    def shield_x(s, x, cy, cz, col, r=2.2):     # round shield on a wall facing +x
        for y in range(int(cy - r - 1), int(cy + r + 2)):
            for z in range(int(cz - r - 1), int(cz + r + 2)):
                d = math.hypot(y + .5 - cy, z + .5 - cz)
                if d <= r:
                    s.put(x, y, z, IRON if d > r - 0.8 else (STEELW if d < 0.8 else col))

    def shield_y(s, y, cx, cz, col, r=2.2):     # on a wall facing +y
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            for z in range(int(cz - r - 1), int(cz + r + 2)):
                d = math.hypot(x + .5 - cx, z + .5 - cz)
                if d <= r:
                    s.put(x, y, z, IRON if d > r - 0.8 else (STEELW if d < 0.8 else col))


def workshop_details(G):
    d = D(G, 11)
    X0, X1, Y0, Y1 = 14, 37, 12, 33
    peak = 23 + int((X1 - X0 + 5) / 2 - 0.5)
    d.roof_moss(SLATE, 0.035, 4)
    d.fill(25, 26, Y0 - 2, Y1 + 2, peak + 1, peak + 1, WOOD)                   # ridge cap
    for y in (16, 24):                                                         # roof dormer vents
        d.fill(30, 32, y, y + 2, peak - 4, peak - 2, PLANK); d.fill(31, 31, y, y + 2, peak - 1, peak - 1, SLATE)
    # lanterns either side of the big door, tools and a blueprint board on the front wall
    d.wall_lantern(17, Y1, 17); d.wall_lantern(34, Y1, 17)
    for x, h in ((15, 3), (16, 2)):
        d.fill(x, x, Y1 + 1, Y1 + 1, 14, 14 + h, STEELW); d.put(x, Y1 + 1, 13, WOOD)      # saws/blades
    d.fill(14, 14, Y1 + 1, Y1 + 1, 18, 18, WOOD); d.put(15, Y1 + 1, 19, STEELW)           # hammer
    d.fill(34, 37, Y1 + 1, Y1 + 1, 11, 15, PAPER)                                         # blueprint of a catapult
    for (x, z) in ((34, 12), (35, 12), (36, 12), (37, 12), (35, 13), (36, 14), (37, 15), (34, 14)):
        d.put(x, Y1 + 1, z, BLUEP)
    # flower boxes under the windows of the right wall
    for y in (16, 27):
        d.flower_box(y, y + 2, X1 + 1, 16, axis='y')
    # ladder against the left wall
    for y in (25, 27):
        d.line((X0 - 1.5, y + .5, 8.5), (X0 - 0.5, y + .5, 22.5), WOOD, 0.5)
    for z in range(10, 22, 2):
        d.fill(X0 - 1, X0 - 1, 25, 27, z, z, PLANK)
    # sawhorse with a log and a saw
    for x in (40, 44):
        d.line((x + .5, 36.5, 8.5), (x + .5, 37.5, 11.5), WOOD, 0.5); d.line((x + .5, 38.5, 8.5), (x + .5, 37.5, 11.5), WOOD, 0.5)
    d.fill(38, 46, 37, 38, 12, 13, WOOD); d.fill(42, 42, 36, 36, 13, 16, STEELW); d.put(42, 36, 17, WOOD)
    # catapult ammo: pyramid of round stones
    for (x, y, z) in [(30, 58, 8), (32, 58, 8), (34, 58, 8), (31, 60, 8), (33, 60, 8), (31, 58, 10), (33, 58, 10), (32, 59, 10), (32, 58, 12)]:
        d.ell((x + .5, y + .5, z + 0.9), (1.2, 1.2, 1.0), PEBBLE)
    # stack of wheels lying flat + plank stack
    for k in range(3):
        for x in range(4, 11):
            for y in range(39, 46):
                dd = math.hypot(x + .5 - 7.5, y + .5 - 42.5)
                if dd <= 3.0:
                    d.put(x, y, 8 + k, IRON if dd > 2.3 else (PLANK if dd > 1.4 or dd < 0.7 else 0))
    for k in range(4):
        d.fill(16 + (k % 2), 25 + (k % 2), 58, 60, 8 + k, 8 + k, PLANK)
    # bundle of ballista bolts
    for y in (56, 57):
        d.fill(37, 43, y, y, 8, 8, WOOD); d.put(44, y, 8, STEELW)
        d.fill(37, 43, y, y, 9, 9, WOOD) if y == 56 else None
    d.put(44, 56, 9, STEELW); d.fill(36, 36, 56, 57, 8, 9, CANVAS)
    # sacks, buckets, toolbox, wheelbarrow, rope coils
    for (x, y) in ((54, 30), (55, 33), (53, 27)):
        d.sack(x, y)
    d.bucket(41, 33); d.bucket(48, 13)
    d.fill(39, 41, 15, 16, 8, 9, WOOD); d.put(40, 15, 10, STEELW); d.put(39, 16, 10, IRON)
    d.fill(7, 10, 48, 50, 9, 10, PLANK); d.fill(8, 9, 49, 49, 10, 10, PEBBLE)
    d.line((6.5, 49.5, 8.5), (6.5, 49.5, 9.5), IRON, 0.6); d.line((10.5, 48.5, 9.5), (12.5, 47.5, 11.5), WOOD, 0.5)
    d.line((10.5, 50.5, 9.5), (12.5, 51.5, 11.5), WOOD, 0.5)
    for k in range(10):
        a = k * 0.65
        d.put(int(57 + 1.6 * math.cos(a)), int(36 + 1.6 * math.sin(a)), 8, ROPE)
    # lantern posts in the yard
    d.lantern(36, 52, 15, post=True); d.lantern(9, 42, 15, post=True) if False else d.lantern(12, 44, 15, post=True)
    # balloon: sandbags, a flag and a belt of rope around the envelope
    for (x, y) in ((57, 21), (62, 22), (60, 19), (59, 24)):
        d.put(x, y, 31, CANVAS); d.put(x, y, 32, ROPE)
    d.fill(61, 61, 23, 23, 34, 39, WOOD); d.fill(62, 64, 23, 23, 37, 39, BALR)
    bc = np.array([60.0, 22.0, 50.0])
    for x in range(48, 72):
        for y in range(10, 34):
            for z in (46, 54):
                if 0 <= x < N and G[x, y, z] in (BALR, BALC):
                    dd = math.hypot(x + .5 - bc[0], y + .5 - bc[1])
                    if dd > 7.2:
                        G[x, y, z] = WOOD
    # fence along the back, bushes and flowers on the grass
    d.fence([(5, 16), (5, 8), (14, 6)])
    d.fence([(52, 8), (62, 10)])
    for (x, y, rr) in ((6, 52, 2.0), (63, 46, 2.2), (60, 56, 1.8), (40, 64, 2.0), (12, 63, 1.8), (66, 34, 1.8)):
        d.bush(x, y, rr)
    for (x, y) in ((8, 56), (45, 62), (64, 40), (20, 64), (58, 60)):
        d.flowers(x, y, 9, 3)
    return G


def forge_details(G):
    d = D(G, 21)
    X0, X1, Y0, Y1 = 16, 41, 13, 29
    peak = 24 + int((Y1 - Y0 + 5) / 2 - 0.5)
    d.roof_moss(SLATE, 0.025, 7)
    d.fill(X0 - 2, X1 + 2, 20, 21, peak + 1, peak + 1, WOOD)                    # ridge cap
    # lanterns: by the door and hanging at the canopy corner
    d.wall_lantern(38, Y1, 13); d.put(26, 38, 16, IRON); d.put(26, 38, 15, GLOW); d.put(26, 38, 14, IRON)
    # horseshoe over the door + tools on the wall
    d.put(34, Y1 + 1, 17, STEELW); d.put(35, Y1 + 1, 17, STEELW); d.put(33, Y1 + 1, 16, STEELW); d.put(36, Y1 + 1, 16, STEELW)
    for k, x in enumerate((28, 29, 30)):
        d.fill(x, x, Y1 + 1, Y1 + 1, 11, 14, WOOD if k != 1 else IRON); d.put(x, Y1 + 1, 15, STEELW)
    # flower box under the right upper window
    d.flower_box(35, 37, Y1 + 1, 18)
    # shields on the right gable wall
    d.shield_x(X1 + 1, 16.0, 13.5, BALR); d.shield_x(X1 + 1, 26.0, 13.5, BLUEP)
    d.fill(X1 + 1, X1 + 1, 20, 22, 11, 15, PLANK); d.fill(X1 + 1, X1 + 1, 21, 21, 11, 15, STEELW)   # crossed blades board
    # ingot pallet + crate of gold
    d.fill(46, 51, 25, 28, 8, 8, PLANK)
    for k, (x0, z) in enumerate(((46, 9), (48, 9), (50, 9), (47, 10), (49, 10))):
        d.fill(x0, x0 + 1, 25, 28, z, z, IRON if k % 2 else STEELW)
    d.crate(52, 24, 8, 3); d.fill(52, 54, 24, 26, 11, 11, GOLDW)
    # barrel of swords, water trough, bench with tools, chain coil, buckets
    d.barrel(24, 44, 8, 4)
    for (x, y, h) in ((23, 43, 5), (25, 44, 4), (24, 45, 6), (23, 45, 3)):
        d.fill(x, x, y, y, 12, 12 + h, STEELW); d.put(x, y, 12 + h, GOLDW)
    d.fill(27, 34, 46, 48, 8, 9, PLANK); d.fill(28, 33, 47, 47, 9, 9, WATER)
    d.fill(13, 19, 47, 48, 10, 10, PLANK)
    for x in (13, 19):
        d.fill(x, x, 47, 48, 8, 9, WOOD)
    d.put(14, 47, 11, STEELW); d.put(16, 48, 11, IRON); d.put(17, 47, 11, IRON); d.put(18, 48, 11, STEELW)
    for k in range(12):
        a = k * 0.55
        d.put(int(26 + 1.4 * math.cos(a)), int(41 + 1.4 * math.sin(a)), 8 + (k > 8), IRON)
    d.bucket(38, 43, WATER); d.bucket(8, 41, COAL)
    # coal sacks
    for (x, y) in ((6, 38), (7, 41), (13, 38)):
        d.sack(x, y, COAL); d.put(x, y, 11, COAL)
    # axe in the chopping block by the firewood
    d.fill(12, 13, 28, 29, 8, 9, WOOD); d.fill(12, 12, 28, 28, 10, 13, WOOD); d.fill(11, 12, 28, 28, 10, 10, STEELW)
    # fence, bushes, flowers
    d.fence([(5, 16), (6, 10), (14, 8)])
    d.fence([(52, 14), (58, 22)])
    for (x, y, rr) in ((56, 37, 2.0), (8, 52, 2.0), (44, 58, 1.8), (58, 30, 1.6), (22, 58, 1.8)):
        d.bush(x, y, rr)
    for (x, y) in ((55, 42), (12, 54), (30, 58), (50, 54)):
        d.flowers(x, y, 9, 3)
    return G
