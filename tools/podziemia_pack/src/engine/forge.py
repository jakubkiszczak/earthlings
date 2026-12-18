"""Smithy / forge - isometric voxel pixel art, same engine and style as the siege workshop."""
import math
import numpy as np
from PIL import Image
import engine as E
from engine import (GRASS, DIRT, EARTH, TUFT, PEBBLE, STONE, PLINTH, SLATE, MOSS, IRON, GLOW, FLAME, TRIM, OCULUS,
                    WOOD, PLANK, PLASTER, ROPE, SMOKE, ROOFW, WATER, COAL, LEATHER, EMBER, STEELW)

N, Z = E.N, E.Z


def build():
    G = np.zeros((N, N, Z), np.int16)
    A = np.ones((N, N, Z), np.float32)
    rng = np.random.default_rng(8)

    def fill(x0, x1, y0, y1, z0, z1, m):
        G[max(x0, 0):x1 + 1, max(y0, 0):y1 + 1, max(z0, 0):z1 + 1] = m

    def line(p0, p1, m, r=0.5):
        p0, p1 = np.array(p0, float), np.array(p1, float)
        for t in np.linspace(0, 1, int(np.abs(p1 - p0).max() * 3) + 1):
            c = p0 + (p1 - p0) * t
            lo = np.floor(c - r + 0.5).astype(int); hi = np.floor(c + r - 0.5).astype(int)
            G[lo[0]:hi[0] + 1, lo[1]:hi[1] + 1, lo[2]:hi[2] + 1] = m

    def ellipsoid(c, r, m):
        c = np.array(c, float); r = np.array(r, float)
        lo = np.floor(c - r).astype(int); hi = np.ceil(c + r).astype(int)
        for x in range(max(lo[0], 0), min(hi[0], N - 1) + 1):
            for y in range(max(lo[1], 0), min(hi[1], N - 1) + 1):
                for z in range(max(lo[2], 0), min(hi[2], Z - 1) + 1):
                    if ((x + .5 - c[0]) / r[0]) ** 2 + ((y + .5 - c[1]) / r[1]) ** 2 + ((z + .5 - c[2]) / r[2]) ** 2 <= 1:
                        G[x, y, z] = m

    def barrel(cx, cy, z0, h=4, top=None):
        for z in range(z0, z0 + h):
            bulge = 1.7 + 0.35 * math.sin(math.pi * (z - z0 + .5) / h)
            for x in range(cx - 3, cx + 4):
                for y in range(cy - 3, cy + 4):
                    d = math.hypot(x + .5 - cx, y + .5 - cy)
                    if d <= bulge:
                        G[x, y, z] = IRON if (z - z0) in (0, h - 1) else PLANK
                        if top is not None and z == z0 + h - 1 and d < bulge - 1:
                            G[x, y, z] = top

    def wheel_y(cx, cy, cz, r=2.6):
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            for z in range(int(cz - r - 1), int(cz + r + 2)):
                d = math.hypot(x + .5 - cx, z + .5 - cz)
                if d <= r:
                    spoke = abs(x + .5 - cx) < 0.6 or abs(z + .5 - cz) < 0.6
                    G[x, cy, z] = IRON if d > r - 0.8 else (PLANK if d > r - 1.6 or spoke else 0)

    # ---------------- island + paved yard ----------------
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    cx0, cy0 = 34.0, 35.0
    th = np.arctan2(ys - cy0, xs - cx0)
    r = 27.5 + 1.3 * np.sin(3 * th + .9) + 0.9 * np.sin(5 * th + 2.4) + 0.6 * np.sin(7 * th)
    isl = np.hypot(xs - cx0, ys - cy0) < r
    noise = E.value_noise(N, 8, 13)
    G[:, :, 6][isl] = EARTH
    top = np.where(noise < 0.3, DIRT, GRASS)
    yard = (ys > 29) & (xs > 9) & (xs < 58) & (noise < 0.8)
    top = np.where(yard, PLINTH, top)
    soot = yard & (np.hypot(xs - 22, ys - 36) < 6) & (E.value_noise(N, 16, 3) > 0.45)
    top = np.where(soot, COAL, top)
    G[:, :, 7][isl] = top[isl]

    # ---------------- house: stone ground floor, timber upper floor, ridge along x ----------------
    X0, X1, Y0, Y1 = 16, 41, 13, 29
    fill(X0 - 1, X1 + 1, Y0 - 1, Y1 + 1, 8, 9, PLINTH)
    fill(X0, X1, Y0, Y1, 10, 16, STONE)
    fill(X0, X1, Y0, Y1, 17, 23, PLASTER)
    fill(X0 + 1, X1 - 1, Y0 + 1, Y1 - 1, 10, 22, 0)
    A[X0 + 1:X1, Y0 + 1:Y1, 10:23] = 0.28
    for z in (17, 23):
        fill(X0, X1, Y0, Y0, z, z, WOOD); fill(X0, X1, Y1, Y1, z, z, WOOD)
        fill(X0, X0, Y0, Y1, z, z, WOOD); fill(X1, X1, Y0, Y1, z, z, WOOD)
    for x in range(X0, X1 + 1, 5):
        for y in (Y0, Y1):
            G[x, y, 17:24] = WOOD
            if x + 4 <= X1:
                line((x + .5, y + .5, 17.5), (x + 3.5, y + .5, 22.5), WOOD)
    G[X1, Y0, 17:24] = WOOD; G[X1, Y1, 17:24] = WOOD
    for y in range(Y0, Y1 + 1, 4):
        for x in (X0, X1):
            G[x, y, 17:24] = WOOD
    # windows (upper floor) with shutters, door on the front wall
    for x in (19, 35):
        fill(x, x + 2, Y1, Y1, 19, 21, OCULUS); fill(x - 1, x - 1, Y1 + 1, Y1 + 1, 19, 21, PLANK); fill(x + 3, x + 3, Y1 + 1, Y1 + 1, 19, 21, PLANK)
    fill(X1, X1, 19, 22, 19, 21, OCULUS); fill(X1 + 1, X1 + 1, 18, 18, 19, 21, PLANK); fill(X1 + 1, X1 + 1, 23, 23, 19, 21, PLANK)
    fill(33, 36, Y1, Y1, 10, 15, 0); fill(32, 37, Y1, Y1, 16, 16, WOOD); G[32, Y1, 10:16] = WOOD; G[37, Y1, 10:16] = WOOD
    fill(37, 37, Y1 + 1, Y1 + 4, 10, 15, PLANK)                        # open door leaf
    G[37, Y1 + 1:Y1 + 5, 11] = IRON; G[37, Y1 + 1:Y1 + 5, 14] = IRON
    # roof: ridge along x, gables facing +-x, slate
    for y in range(Y0 - 2, Y1 + 3):
        dy = abs(y + .5 - (Y0 + Y1 + 1) / 2)
        h = 24 + int((Y1 - Y0 + 5) / 2 - dy)
        for z in range(24, h + 1):
            if z >= h - 1:
                G[X0 - 2:X1 + 3, y, z] = SLATE
                G[X1 + 2, y, z] = WOOD; G[X0 - 2, y, z] = WOOD
            else:
                G[X0:X1 + 1, y, z] = PLASTER
                if y in (20, 21):
                    G[X1, y, z] = WOOD; G[X0, y, z] = WOOD
    fill(X1, X1, 19, 22, 27, 28, OCULUS)
    # ---------------- small open canopy over the hearth only ----------------
    CY = 38
    for x in (11, 26):
        G[x, CY, 8:18] = WOOD; G[x, CY, 8] = STONE
    for y in range(Y1 + 1, CY + 2):
        hz = 20 - int((y - Y1 - 1) * 3 / (CY - Y1))
        G[10:28, y, hz] = SLATE
        if y == CY + 1:
            G[10:28, y, hz] = WOOD
    fill(11, 26, CY, CY, 17, 17, WOOD)
    # hearth with glowing coals + hood into a big chimney
    fill(16, 24, Y1 + 1, Y1 + 5, 8, 12, STONE)
    fill(17, 23, Y1 + 2, Y1 + 4, 12, 12, COAL)
    fill(18, 22, Y1 + 2, Y1 + 4, 13, 13, EMBER); fill(19, 21, Y1 + 3, Y1 + 3, 14, 14, GLOW)
    for z in range(13, 18):
        w = max(1, 4 - (z - 13) // 2)
        fill(20 - w, 20 + w, Y1 + 1, Y1 + 1 + max(1, 4 - (z - 13)), z, z, STONE)
    fill(18, 22, Y0 + 12, Y1 + 2, 17, 38, STONE)                        # chimney up through the roof
    for k, (dx, dy, dz) in enumerate([(0, 0, 2), (-1, -1, 4), (0, -2, 6), (-2, -3, 8), (-1, -4, 10)]):
        ellipsoid((20.5 + dx, 27.5 + dy, 39 + dz), (1.7 + k * 0.35, 1.7 + k * 0.35, 1.3), SMOKE)
    # bellows (leather) beside the hearth
    fill(12, 15, Y1 + 2, Y1 + 4, 10, 11, LEATHER); fill(12, 14, Y1 + 2, Y1 + 4, 12, 12, LEATHER)
    fill(11, 11, Y1 + 3, Y1 + 3, 9, 13, WOOD); fill(12, 16, Y1 + 3, Y1 + 3, 13, 13, WOOD)
    # anvil on a stump, sparks, tongs and a sword on it
    for z in (8, 9, 10):
        for x in range(28, 33):
            for y in range(36, 41):
                if math.hypot(x + .5 - 30.5, y + .5 - 38.5) <= 2.0:
                    G[x, y, z] = WOOD if z < 10 else PLANK
    fill(29, 32, 38, 39, 11, 11, IRON); fill(30, 31, 38, 39, 12, 12, IRON); fill(28, 33, 38, 39, 13, 13, STEELW)
    G[33, 38:40, 13] = STEELW; G[34, 38, 13] = STEELW                     # horn
    fill(28, 32, 37, 37, 14, 14, EMBER)                                   # glowing blade being forged
    for (x, y, z) in [(31, 36, 16), (33, 35, 17), (29, 35, 18), (32, 34, 19), (28, 37, 17), (34, 37, 16), (30, 34, 20)]:
        G[x, y, z] = FLAME
    fill(27, 27, 40, 40, 8, 9, STEELW); fill(26, 27, 41, 41, 8, 8, WOOD)  # hammer on the ground
    # quench barrel with water + hammer rack
    barrel(36, 40, 8, 4, top=WATER)
    fill(39, 39, 31, 35, 8, 13, WOOD) if False else None
    # horseshoes hanging from the canopy beam
    for x in (14, 23):
        G[x, CY, 16] = STEELW; G[x - 1, CY, 15] = STEELW; G[x + 1, CY, 15] = STEELW
    # ---------------- yard ----------------
    # weapon rack: swords + axes
    fill(44, 44, 32, 40, 8, 13, WOOD); fill(44, 44, 32, 40, 13, 13, WOOD); fill(44, 44, 32, 40, 10, 10, WOOD)
    for k, y in enumerate(range(33, 40, 2)):
        if k % 2 == 0:
            fill(45, 45, y, y, 9, 15, STEELW); fill(45, 45, y - 1, y + 1, 9, 9, WOOD); G[45, y, 8] = LEATHER
        else:
            fill(45, 45, y, y, 8, 15, WOOD); fill(45, 46, y - 1, y, 13, 15, STEELW)
    # armour mannequin
    G[50, 36, 8:16] = WOOD
    ellipsoid((50.5, 36.5, 15.5), (2.6, 1.9, 2.4), STEELW)
    ellipsoid((50.5, 36.5, 19.2), (1.6, 1.6, 1.6), STEELW)
    fill(48, 53, 36, 36, 16, 16, STEELW); fill(49, 52, 37, 37, 13, 13, LEATHER)
    G[50, 37, 19] = OCULUS
    # coal heap + firewood
    ellipsoid((10.5, 34.5, 7.5), (4.2, 3.6, 3.4), COAL)
    for k in range(3):
        for j in range(3 - k):
            fill(6 + j * 2 + k, 7 + j * 2 + k, 18, 27, 8 + k * 2, 9 + k * 2, WOOD)
    # ore cart
    fill(47, 54, 44, 48, 10, 10, PLANK); fill(47, 54, 44, 44, 11, 12, PLANK); fill(47, 54, 48, 48, 11, 12, PLANK)
    fill(47, 47, 44, 48, 11, 12, PLANK); fill(54, 54, 44, 48, 11, 12, PLANK)
    for x, y in ((48, 43), (53, 43), (48, 49), (53, 49)):
        wheel_y(x + .5, y, 9.6, 2.0)
    for x in range(48, 54):
        for y in range(45, 48):
            if rng.random() < 0.8:
                G[x, y, 11] = PEBBLE if rng.random() < 0.6 else IRON
                if rng.random() < 0.4:
                    G[x, y, 12] = PEBBLE
    line((46.5, 46.5, 10.5), (42.5, 46.5, 9.5), WOOD, 0.6)
    # sign: anvil on a board hanging from a post at the yard
    G[40, 36, 8:20] = WOOD; fill(40, 40, 36, 41, 19, 19, WOOD)
    fill(40, 40, 38, 41, 14, 17, PLANK); G[41, 39:41, 16] = IRON; G[41, 39, 15] = IRON; G[41, 38:42, 16] = IRON
    line((40.5, 38.5, 18.5), (40.5, 38.5, 17.5), ROPE, 0.6); line((40.5, 41.5, 18.5), (40.5, 41.5, 17.5), ROPE, 0.6)
    # extra props: barrels, crates, grindstone
    barrel(11, 42, 8); barrel(14, 44, 8)
    fill(52, 54, 28, 30, 8, 10, PLANK); fill(52, 53, 28, 29, 11, 12, PLANK)
    for z in range(9, 14):
        for x in range(33, 39):
            if math.hypot(x + .5 - 35.5, z + .5 - 11.5) <= 2.4:
                G[x, 47, z] = STONE
    fill(34, 37, 46, 48, 8, 9, WOOD)
    # scatter + moss
    for x in range(N):
        for y in range(N):
            if G[x, y, 7] == GRASS and G[x, y, 8] == 0 and rng.random() < 0.06:
                G[x, y, 8] = TUFT
            elif G[x, y, 7] == PLINTH and G[x, y, 8] == 0 and rng.random() < 0.01:
                G[x, y, 8] = PEBBLE
    pl = (G == PLINTH) & (np.random.default_rng(5).random(G.shape) < 0.1)
    pl[:, :, 7] = False
    G[pl] = MOSS
    st = (G == STONE) & (np.random.default_rng(6).random(G.shape) < 0.05)
    st[:, :, 25:] = False
    G[st] = MOSS
    return G, A


if __name__ == "__main__":
    G, A = build()
    BG = (75, 85, 102, 255)
    imgs = [E.render(*E.rotate(G, A, k)) for k in range(4)]
    F = np.stack(imgs)
    a = F[..., 3].max(0) > 0
    ys, xs = np.where(a); y0, y1, x0, x1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
    F = F[:, y0:y1, x0:x1]
    np.save('forge_views.npy', F)
    h, w = F.shape[1:3]
    big = Image.new('RGBA', (w, h), BG); big.alpha_composite(Image.fromarray(F[0]))
    big.resize((w * 3, h * 3), Image.NEAREST).save('kuznia_akcept_x3.png')
    row = Image.new('RGBA', (w * 4, h), BG)
    for k in range(4):
        row.alpha_composite(Image.fromarray(F[k]), (k * w, 0))
    row.save('kuznia_4_widoki.png')
    print('size', w, h)
