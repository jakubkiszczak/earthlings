"""4 bridges for Glastemia (voxel iso engine, 4 views): A wooden footbridge (short), B ornate wooden bridge (medium),
C simple stone arch bridge (medium), D ornate multi-arch stone bridge (long).
Each in two variants: 'most' (bridge + abutments only, everything below the water level removed) and 'rzeka' (scene with banks and river).
Usage: python3 bridges.py [A B C D]"""
import math, os, sys
import numpy as np
from PIL import Image
import engine as E
import details as DT
from engine import (GRASS, DIRT, EARTH, TUFT, PEBBLE, STONE, PLINTH, TRIM, PILLAR, MOSS, IRON, GLOW, POST, WOOD, PLANK,
                    ROPE, BALR, GOLDW, WATER, SAND, FOAM, DEEPW, VINE, FLOWR, FLOWY, BUSH, ROCK, ROCKDK, LEAF, LEAFDK, BARK)

WL = 5                      # water surface level (z)
SIZES = {'A': 64, 'B': 88, 'C': 80, 'D': 128}
# rozpiętość koryta (xa, xb) – Glastemia: dłuższe A, B, C pod 2× szerszy strumień (patrz long_bridges.py)
SPAN = {'A': (22, 42), 'B': (24, 64), 'C': (25, 55), 'D': (22, 106)}
WIDE = 1                                  # mnożnik szerokości pomostu (gra: 2 – mosty 2× szersze)


def setN(n):
    E.N = n; DT.N = n


def terrain(G, d, N, xa, xb, cy, seed):
    """grass island with a river channel running along y between x = xa..xb"""
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    c = N / 2
    th = np.arctan2(ys - c, xs - c)
    r = (N / 2 - 3) + 1.3 * np.sin(3 * th + .4) + 0.9 * np.sin(5 * th + 1.7) + 0.5 * np.sin(9 * th)
    isl = np.hypot((xs - c) * 0.92, ys - c) < r
    bank = 1.2 * np.sin(ys * 0.21 + seed) + 0.8 * np.sin(ys * 0.47 + 2 * seed)
    left, right = xs < xa + bank, xs > xb - bank
    land = isl & (left | right)
    river = isl & ~land
    edge = land & ((xs > xa + bank - 2.2) & left | (xs < xb - bank + 2.2) & right)
    noise = E.value_noise(N, 7, 30 + seed)
    G[:, :, 2][isl] = EARTH
    G[:, :, 3][isl] = np.where(river, SAND, EARTH)[isl]
    G[:, :, 4][isl] = np.where(river, SAND, EARTH)[isl]
    G[:, :, 5][land] = EARTH; G[:, :, 6][land] = EARTH
    G[:, :, 7][land] = np.where(noise < 0.28, DIRT, GRASS)[land]
    G[:, :, 7][edge] = np.where(noise < 0.5, SAND, ROCK)[edge]
    G[:, :, 6][edge] = SAND
    mid = (xa + xb) / 2; half = (xb - xa) / 2
    deep = river & (np.abs(xs - mid) < half * 0.45)
    G[:, :, 5][river] = np.where(deep, DEEPW, WATER)[river]
    rng = np.random.default_rng(seed)
    foam = river & ((np.abs(xs - (xa + bank)) < 1.6) | (np.abs(xs - (xb - bank)) < 1.6)) & (rng.random(xs.shape) < 0.55)
    G[:, :, 5][foam] = FOAM
    # path along the bridge axis on both banks
    path = land & (np.abs(ys - cy - 0.8 * np.sin(xs * 0.3)) < 3.2)
    G[:, :, 7][path & (noise < 0.8)] = np.where(rng.random(xs.shape) < 0.12, PEBBLE, DIRT)[path & (noise < 0.8)]
    # grass tufts, bushes, reeds, stones in the water
    for x in range(N):
        for y in range(N):
            if land[x, y] and G[x, y, 7] == GRASS and G[x, y, 8] == 0 and rng.random() < 0.07:
                G[x, y, 8] = TUFT
            if edge[x, y] and rng.random() < 0.10:
                G[x, y, 8:10 + int(rng.random() * 2)] = VINE           # reeds
    for k in range(4):
        x = int(rng.uniform(xa + 2, xb - 2)); y = int(rng.choice([rng.uniform(4, cy - 10), rng.uniform(cy + 10, N - 5)]))
        if isl[x, y]:
            d.ell((x + .5, y + .5, 5.8), (1.7, 1.5, 1.5), lambda X, Y, Z_: MOSS if Z_ >= 7 else (ROCKDK if (X + Y) % 3 == 0 else ROCK))
    trees = [(int(xa * 0.35), int(N * 0.2)), (int(xb + (N - xb) * 0.6), int(N * 0.78)), (int(xa * 0.4), int(N * 0.8))]
    for (x, y) in trees:
        if land[min(x, N - 1), min(y, N - 1)]:
            G[x, y, 8:14] = BARK
            d.ell((x + .5, y + .5, 16), (3.6, 3.6, 3.4), lambda X, Y, Z_: LEAF if Z_ > 16 else LEAFDK, only_empty=True)
    for (x, y) in ((int(xa * 0.6), int(cy - 9)), (int(xb + (N - xb) * 0.4), int(cy + 9))):
        if land[x, y]:
            d.bush(x, y, 1.8)
    return land, river


# =========================================================== A: wooden footbridge
def bridge_A(G, d, N, cy):
    xa, xb = SPAN['A']
    x0, x1 = xa - 6, xb + 6
    rng = np.random.default_rng(3)
    STR = [s * WIDE for s in (-2, 2)] + ([0] if WIDE > 1 else [])
    for sy in STR:                                                        # log stringers
        d.line((x0, cy + sy + .5, 7.3), (x1 + 1, cy + sy + .5, 7.3), WOOD, 0.75)
    for x in range(x0, x1 + 1):                                           # planks
        if x == xa + 7:
            continue                                                      # one plank missing
        a = -3 * WIDE - (1 if rng.random() < 0.3 else 0); b = 3 * WIDE + (1 if rng.random() < 0.3 else 0)
        d.fill(x, x, cy + a, cy + b, 8, 8, WOOD if x % 4 == 0 else PLANK)
    npile = max(1, round((xb - xa) / 20))                                 # pile bents spread over the river (1 for the original span)
    for i in range(npile):
        mid = int(xa + (xb - xa) * (i + 1) / (npile + 1))
        for sy in STR:
            d.fill(mid, mid, cy + sy, cy + sy, 3, 7, WOOD)
        d.line((mid + .5, cy - 2 * WIDE + .5, 4.5), (mid + .5, cy + 2 * WIDE + .5, 6.5), WOOD, 0.5)
    posts = list(range(x0, x1 + 1, 6))
    PW = 3 * WIDE + 1                                                     # słupki poręczy za krawędzią desek
    for x in posts:
        for sy in (-PW, PW):
            d.fill(x, x, cy + sy, cy + sy, 5 if xa <= x <= xb else 6, 12, POST)
    for sy in (-PW, PW):                                                  # sagging rope railing
        for a, b in zip(posts[:-1], posts[1:]):
            for t in np.linspace(0, 1, (b - a) * 3):
                x = a + (b - a) * t; z = 12 - 1.4 * math.sin(math.pi * t)
                d.put(int(round(x)), cy + sy, int(round(z)), ROPE)
    d.put(x0, cy - PW, 13, IRON); d.put(x1 - (x1 - x0) % 6, cy + PW, 13, IRON)
    return x0, x1, 8


# =========================================================== B: ornate wooden bridge
def bridge_B(G, d, N, cy):
    xa, xb = SPAN['B']
    x0, x1 = xa - 7, xb + 7
    W2 = 4 * WIDE
    dz = lambda x: 9 + int(round(3.2 * math.sin(math.pi * min(max((x - x0) / (x1 - x0), 0), 1))))
    for x in range(x0, x1 + 1):
        z = dz(x)
        d.fill(x, x, cy - W2, cy + W2, z, z, WOOD if x % 5 == 0 else PLANK)
        d.fill(x, x, cy - W2 - 1, cy - W2 - 1, z - 1, z, BALR)            # painted fascia beams
        d.fill(x, x, cy + W2 + 1, cy + W2 + 1, z - 1, z, BALR)
        d.fill(x, x, cy - 2, cy - 2, z - 1, z - 1, WOOD); d.fill(x, x, cy + 2, cy + 2, z - 1, z - 1, WOOD)
    for x in range(xa + 4, xb - 2, 8):                                    # pile bents with cross braces
        z = dz(x)
        for y in (cy - W2, cy, cy + W2):
            d.fill(x, x, y, y, 2, z - 1, WOOD)
        d.fill(x, x, cy - W2 - 1, cy + W2 + 1, z - 2, z - 2, WOOD)
        d.line((x + .5, cy - W2 + .5, 4.5), (x + .5, cy + W2 + .5, z - 2.5), WOOD, 0.5)
        d.line((x + .5, cy + W2 + .5, 4.5), (x + .5, cy - W2 + .5, z - 2.5), WOOD, 0.5)
    for sy in (-(W2 + 1), W2 + 1):                                        # carved railing
        for x in range(x0, x1 + 1):
            z = dz(x)
            if (x - x0) % 4 == 0:
                d.fill(x, x, cy + sy, cy + sy, z + 1, z + 4, WOOD)
                d.put(x, cy + sy, z + 5, BALR)
            else:
                d.put(x, cy + sy, z + 1, POST); d.put(x, cy + sy, z + 2, POST)
            d.put(x, cy + sy, z + 3, WOOD)
    for x in (x0, x1):                                                    # entrance posts with lanterns and banners
        for sy in (-(W2 + 1), W2 + 1):
            z = dz(x)
            d.fill(x, x, cy + sy, cy + sy, 6, z + 9, WOOD)
            d.put(x, cy + sy, z + 10, BALR)
            d.put(x + (1 if x == x0 else -1), cy + sy, z + 8, IRON)
            d.put(x + (1 if x == x0 else -1), cy + sy, z + 7, GLOW)
            d.put(x + (1 if x == x0 else -1), cy + sy, z + 6, IRON)
        z = dz(x)
        d.fill(x, x, cy - W2 - 1, cy + W2 + 1, z + 9, z + 9, WOOD)        # cross beam over the entrance
        d.fill(x, x, cy - 2, cy + 2, z + 6, z + 8, BALR)                   # hanging sign / banner
        d.fill(x, x, cy - 1, cy + 1, z + 7, z + 7, GOLDW)
    mid = (x0 + x1) // 2
    for sy in (-(W2 + 1), W2 + 1):                                        # lanterns in the middle
        z = dz(mid)
        d.fill(mid, mid, cy + sy, cy + sy, z + 1, z + 6, WOOD)
        d.put(mid, cy + sy, z + 7, IRON); d.put(mid, cy + sy, z + 8, GLOW); d.put(mid, cy + sy, z + 9, IRON)
    for xx in (mid - 9, mid + 6):                                         # flower boxes on the railing
        for sy in (-(W2 + 2), W2 + 2):
            z = dz(xx)
            for x in range(xx, xx + 4):
                d.put(x, cy + sy, z + 2, PLANK); d.put(x, cy + sy, z + 3, (FLOWR, BUSH, FLOWY)[(x - xx) % 3])
    return x0, x1, dz(x0)


# =========================================================== C: simple stone arch bridge
def bridge_C(G, d, N, cy):
    xa, xb = SPAN['C']
    x0, x1 = xa - 7, xb + 7
    W2 = 4 * WIDE
    mid = (x0 + x1) / 2
    dz = lambda x: 8 + int(round(7.0 * math.sin(math.pi * min(max((x - x0) / (x1 - x0), 0), 1)) ** 0.8))
    rng = np.random.default_rng(5)
    for x in range(x0, x1 + 1):
        z = dz(x)
        w = W2 + (1 if x in (x0, x0 + 1, x1, x1 - 1) else 0)
        d.fill(x, x, cy - w, cy + w, 3, z, STONE)
        d.fill(x, x, cy - W2 + 1, cy + W2 - 1, z, z, PLINTH if (x // 2) % 2 else STONE)    # cobbled road
        for sy in (-w, w):                                                                # parapet
            d.fill(x, x, cy + sy, cy + sy, z + 1, z + 2, STONE)
            d.put(x, cy + sy, z + 3, TRIM if x % 6 else STONE)
    R, Hh = 11.0, 7.6                                                     # arch opening + voussoir ring
    narch = max(1, round((xb - xa) / 26))                                 # more arches on a longer span (1 for the original)
    acs = [mid + (i - (narch - 1) / 2) * (xb - xa) / narch for i in range(narch)]
    for ac in acs:
        for x in range(x0, x1 + 1):
            for z in range(2, 20):
                e = ((x + .5 - ac) / R) ** 2 + ((z + .5 - 3.5) / Hh) ** 2
                if e < 1:
                    G[x, cy - W2 - 1:cy + W2 + 2, z] = 0
                elif e < 1.32 and z >= 4:
                    for y in (cy - W2, cy + W2):
                        if G[x, y, z] == STONE:
                            G[x, y, z] = TRIM
        for (x, z) in ((int(ac - R) - 1, 5), (int(ac + R) + 1, 5)):      # springer stones + moss & ivy
            for y in (cy - W2, cy + W2):
                d.put(x, y, z, TRIM)
    for _ in range(40 * narch):
        x = int(rng.uniform(x0, x1)); y = cy + (W2 if rng.random() < 0.5 else -W2); z = int(rng.uniform(4, dz(x)))
        if G[x, y, z] == STONE:
            G[x, y, z] = MOSS
    for x in [int(c + s) for c in acs for s in (-R + 2, R - 3)]:
        for k in range(5):
            if G[x, cy + W2, 9 - k] in (STONE, TRIM):
                G[x, cy + W2 + 1, 9 - k] = VINE
    return x0, x1, dz(x0)


# =========================================================== D: ornate multi-arch stone bridge
def bridge_D(G, d, N, cy):
    xa, xb = SPAN['D']
    x0, x1 = xa - 8, xb + 8
    W2 = 5 * WIDE
    dz = lambda x: 8 + int(round(8.0 * min(1.0, 2.6 * math.sin(math.pi * min(max((x - x0) / (x1 - x0), 0), 1)))))
    rng = np.random.default_rng(8)
    for x in range(x0, x1 + 1):
        z = dz(x)
        d.fill(x, x, cy - W2, cy + W2, 3, z, STONE)
        for y in range(cy - W2 + 1, cy + W2):                              # paving with a centre band
            d.put(x, y, z, TRIM if abs(y - cy) <= 1 and x % 3 else (PLINTH if (x + y) % 3 else STONE))
        d.fill(x, x, cy - W2 - 1, cy - W2 - 1, z - 1, z - 1, TRIM)            # cornice
        d.fill(x, x, cy + W2 + 1, cy + W2 + 1, z - 1, z - 1, TRIM)
    arches = [(xa + 14, 10.0), ((xa + xb) / 2, 12.0), (xb - 14, 10.0)]
    for (ax, R) in arches:
        Hh = R * 0.72
        for x in range(x0, x1 + 1):
            for z in range(2, 26):
                e = ((x + .5 - ax) / R) ** 2 + ((z + .5 - 3.5) / Hh) ** 2
                if e < 1:
                    G[x, cy - W2 - 1:cy + W2 + 2, z] = 0
                elif e < 1.28 and z >= 4:
                    for y in (cy - W2, cy + W2):
                        if G[x, y, z] == STONE:
                            G[x, y, z] = TRIM
                if abs(x + .5 - ax) < 1.0 and abs(z + .5 - (3.5 + Hh * 1.06)) < 1.0:      # keystone
                    for y in (cy - W2, cy + W2):
                        G[x, y, z] = GOLDW
    piers = [int((arches[0][0] + arches[1][0]) / 2), int((arches[1][0] + arches[2][0]) / 2)]
    for px in piers:                                                       # cutwaters (pointed) on both sides
        for k in range(5):
            w = 3 - k * 0.6
            for sy in (-1, 1):
                y = cy + sy * (W2 + 1 + k)
                d.fill(int(px - w), int(px + w), y, y, 3, 9 - k, STONE)
                d.fill(int(px - w), int(px + w), y, y, 10 - k, 10 - k, TRIM)
    for sy in (-(W2 + 1), W2 + 1):                                         # balustrade with pedestals
        for x in range(x0, x1 + 1):
            z = dz(x)
            d.put(x, cy + sy, z, TRIM)
            if (x - x0) % 8 == 0:
                d.fill(x, x, cy + sy, cy + sy, z + 1, z + 4, STONE); d.put(x, cy + sy, z + 5, TRIM)
            else:
                d.put(x, cy + sy, z + 1, PILLAR if x % 2 else 0)
                d.put(x, cy + sy, z + 2, PILLAR if x % 2 else 0)
                d.put(x, cy + sy, z + 3, TRIM)
    for px in piers:                                                       # lamp posts with banners over the piers
        for sy in (-(W2 + 1), W2 + 1):
            z = dz(px)
            d.fill(px, px, cy + sy, cy + sy, z + 1, z + 5, STONE)
            d.fill(px, px, cy + sy, cy + sy, z + 6, z + 13, IRON)
            d.put(px, cy + sy, z + 14, GLOW); d.put(px, cy + sy, z + 15, IRON)
            for k in range(1, 3):
                d.put(px + k, cy + sy, z + 14, IRON); d.put(px - k, cy + sy, z + 14, IRON)
            d.put(px + 2, cy + sy, z + 13, GLOW); d.put(px - 2, cy + sy, z + 13, GLOW)
            d.fill(px + 1, px + 1, cy + sy, cy + sy, z + 7, z + 12, BALR)           # banner
            d.put(px + 1, cy + sy, z + 9, GOLDW)
    for x in (x0, x1):                                                     # entrance columns with golden orbs
        for sy in (-(W2 + 1), W2 + 1):
            z = dz(x)
            d.fill(x - 1, x + 1, cy + sy - 1 if sy < 0 else cy + sy, cy + sy if sy < 0 else cy + sy + 1, 6, z + 2, STONE)
            d.fill(x - 1, x + 1, cy + sy - 1 if sy < 0 else cy + sy, cy + sy if sy < 0 else cy + sy + 1, z + 3, z + 3, TRIM)
            d.fill(x, x, cy + sy, cy + sy, z + 4, z + 10, PILLAR)
            d.put(x, cy + sy, z + 11, TRIM)
            d.ell((x + .5, cy + sy + .5, z + 12.6), (1.3, 1.3, 1.3), GOLDW)
    for x in (x0, x1):                                                     # wing walls flaring onto the banks
        for k in range(1, 6):
            xx = x - k if x == x0 else x + k
            for sy in (-1, 1):
                y = cy + sy * (W2 + 1 + k // 2)
                d.fill(xx, xx, y, y, 6, 7 + max(0, 3 - k // 2), STONE)
                d.put(xx, y, 8 + max(0, 3 - k // 2), TRIM)
    for _ in range(80):                                                    # moss & ivy
        x = int(rng.uniform(x0, x1)); y = cy + (W2 if rng.random() < 0.5 else -W2); z = int(rng.uniform(4, dz(x) - 1))
        if G[x, y, z] == STONE:
            G[x, y, z] = MOSS
    for px in piers:
        for k in range(6):
            if G[px, cy + W2, 10 - k]:
                G[px, cy + W2 + 1, 10 - k] = VINE
    return x0, x1, dz(x0)


BUILD = {'A': bridge_A, 'B': bridge_B, 'C': bridge_C, 'D': bridge_D}


def build(kind, scene):
    N = SIZES[kind]; setN(N)
    G = np.zeros((N, N, E.Z), np.int16); A = np.ones((N, N, E.Z), np.float32)
    d = DT.D(G, 7)
    cy = N // 2
    fn, (xa, xb) = BUILD[kind], SPAN[kind]
    if scene:
        terrain(G, d, N, xa, xb, cy, seed=ord(kind) % 7)
    B = np.zeros_like(G)
    db = DT.D(B, 7)
    x0, x1, zend = fn(B, db, N, cy)
    if scene:
        G[B > 0] = B[B > 0]
        # foam around piles / piers at the water line
        for x in range(N):
            for y in range(N):
                if G[x, y, WL] in (WATER, DEEPW) and any(B[x + dx, y + dy, WL] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                                                         if 0 <= x + dx < N and 0 <= y + dy < N):
                    G[x, y, WL] = FOAM
        return G, A
    # bridge only: abutment blocks under the ends, nothing below the water surface
    W = ((6 if kind in ('C', 'D') else 4) - 1) * WIDE + 1
    m = STONE if kind in ('C', 'D') else WOOD
    for xx in ([x0 - 1, x0, x0 + 1, x0 + 2], [x1 - 2, x1 - 1, x1, x1 + 1]):
        for x in xx:
            for y in range(cy - W, cy + W + 1):
                if B[x, y, 6:zend + 1].sum() == 0 or True:
                    for z in range(6, 8):
                        if B[x, y, z] == 0 and abs(y - cy) <= W - (0 if kind in ('C', 'D') else 1):
                            B[x, y, z] = m if kind in ('C', 'D') else (WOOD if (x + z) % 2 else PLANK)
    B[:, :, :WL + 1] = 0
    return B, A


def crop_all(frames):
    F = np.stack(frames); a = F[..., 3].max(0) > 0
    ys, xs = np.where(a)
    return F[:, ys.min() - 2:ys.max() + 3, xs.min() - 2:xs.max() + 3]


NAMES = {'A': 'kladka_drewniana', 'B': 'most_drewniany_zdobiony', 'C': 'most_kamienny_lukowy', 'D': 'most_kamienny_zdobiony'}

if __name__ == "__main__":
    os.makedirs('bridge_out', exist_ok=True)
    BG = (96, 140, 70, 255)
    for kind in sys.argv[1:] or ['A', 'B', 'C', 'D']:
        res = {}
        for scene in (False, True):
            G, A = build(kind, scene)
            res[scene] = crop_all([E.render(*E.rotate(G, A, k)) for k in range(4)])
            print(kind, 'scene' if scene else 'bridge', res[scene].shape, flush=True)
        nm = NAMES[kind]
        for scene in (False, True):
            for k, f in enumerate(res[scene]):
                Image.fromarray(f).save(f'bridge_out/{nm}_{"rzeka" if scene else "most"}_{k + 1}.png')
        F = res[True]; h, w = F.shape[1:3]
        grid = Image.new('RGBA', (w * 2, h * 2), BG)
        for k in range(4):
            grid.alpha_composite(Image.fromarray(F[k]), ((k % 2) * w, (k // 2) * h))
        grid.save(f'bridge_out/{nm}_podglad_4_widoki.png')
        Image.fromarray(F[0]).resize((w * 3, h * 3), Image.NEAREST).save(f'bridge_out/{nm}_podglad_x3.png')
