"""Siege-engine workshop (catapults, rams, balloons) - isometric voxel pixel art, same engine as the crypt."""
import math
import numpy as np
from PIL import Image
import engine as E
from engine import (GRASS, DIRT, EARTH, TUFT, PEBBLE, STONE, PLINTH, SLATE, MOSS, IRON, GLOW, FLAME,
                    WOOD, PLANK, PLASTER, ROPE, CANVAS, BALR, BALC, WICKER, SMOKE, SAWDUST, ROOFW, TRIM, OCULUS)

N, Z = E.N, E.Z


def build():
    G = np.zeros((N, N, Z), np.int16)
    A = np.ones((N, N, Z), np.float32)
    rng = np.random.default_rng(4)

    def fill(x0, x1, y0, y1, z0, z1, m):
        G[max(x0, 0):x1 + 1, max(y0, 0):y1 + 1, max(z0, 0):z1 + 1] = m

    def line(p0, p1, m, r=0.5):
        p0, p1 = np.array(p0, float), np.array(p1, float)
        n = int(np.abs(p1 - p0).max() * 3) + 1
        for t in np.linspace(0, 1, n):
            c = p0 + (p1 - p0) * t
            lo = np.floor(c - r + 0.5).astype(int); hi = np.floor(c + r - 0.5).astype(int)
            G[lo[0]:hi[0] + 1, lo[1]:hi[1] + 1, lo[2]:hi[2] + 1] = m

    def ellipsoid(c, r, m, cond=None):
        c = np.array(c, float); r = np.array(r, float)
        lo = np.floor(c - r).astype(int); hi = np.ceil(c + r).astype(int)
        for x in range(max(lo[0], 0), min(hi[0], N - 1) + 1):
            for y in range(max(lo[1], 0), min(hi[1], N - 1) + 1):
                for z in range(max(lo[2], 0), min(hi[2], Z - 1) + 1):
                    d = ((x + .5 - c[0]) / r[0]) ** 2 + ((y + .5 - c[1]) / r[1]) ** 2 + ((z + .5 - c[2]) / r[2]) ** 2
                    if d <= 1 and (cond is None or cond(x, y, z)):
                        G[x, y, z] = m if not callable(m) else m(x, y, z)

    def wheel_y(cx, cy, cz, r=3.2):     # wheel in the x-z plane (axle along y): iron tyre, plank rim, spokes, hub
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            for z in range(int(cz - r - 1), int(cz + r + 2)):
                d = math.hypot(x + .5 - cx, z + .5 - cz)
                if d <= r:
                    spoke = abs(x + .5 - cx) < 0.6 or abs(z + .5 - cz) < 0.6
                    G[x, cy, z] = IRON if d > r - 0.8 else (PLANK if d > r - 1.7 or spoke or d < 1.0 else 0)

    def barrel(cx, cy, z0, h=4):
        for z in range(z0, z0 + h):
            bulge = 1.6 + 0.35 * math.sin(math.pi * (z - z0 + .5) / h)
            for x in range(cx - 3, cx + 4):
                for y in range(cy - 3, cy + 4):
                    if math.hypot(x + .5 - cx, y + .5 - cy) <= bulge:
                        G[x, y, z] = IRON if (z - z0) in (0, h - 1) else PLANK

    def crate(x0, y0, z0, s=3):
        fill(x0, x0 + s - 1, y0, y0 + s - 1, z0, z0 + s - 1, PLANK)
        for x, y in [(x0, y0), (x0 + s - 1, y0), (x0, y0 + s - 1), (x0 + s - 1, y0 + s - 1)]:
            G[x, y, z0:z0 + s] = WOOD
        G[x0:x0 + s, y0, z0 + s - 1] = WOOD; G[x0:x0 + s, y0 + s - 1, z0 + s - 1] = WOOD
        G[x0, y0:y0 + s, z0 + s - 1] = WOOD; G[x0 + s - 1, y0:y0 + s, z0 + s - 1] = WOOD

    # ---------------- island ----------------
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    cx0, cy0 = 35.0, 37.0
    th = np.arctan2(ys - cy0, xs - cx0)
    r = 31 + 1.3 * np.sin(3 * th + .5) + 0.9 * np.sin(5 * th + 1.9) + 0.6 * np.sin(8 * th)
    isl = np.hypot(xs - cx0, ys - cy0) < r
    noise = E.value_noise(N, 8, 6)
    G[:, :, 6][isl] = EARTH
    top = np.where(noise < 0.33, DIRT, GRASS)
    yard = (ys > 33) & (xs > 9) & (xs < 62) & (noise < 0.78)
    top = np.where(yard, PLINTH, top)
    saw = yard & (E.value_noise(N, 14, 9) > 0.66)
    top = np.where(saw, SAWDUST, top)
    path = (np.abs(xs - 26) < 5) & (ys > 33) & (noise >= 0.78)
    top = np.where(path, PLINTH, top)
    G[:, :, 7][isl] = top[isl]

    # ---------------- main hall (timber frame) ----------------
    X0, X1, Y0, Y1 = 14, 37, 12, 33
    fill(X0 - 1, X1 + 1, Y0 - 1, Y1 + 1, 8, 9, PLINTH)
    fill(X0, X1, Y0, Y1, 10, 22, PLASTER)
    fill(X0 + 1, X1 - 1, Y0 + 1, Y1 - 1, 10, 21, 0)
    A[X0 + 1:X1, Y0 + 1:Y1, 10:22] = 0.3
    for z in (10, 16, 22):                              # sill, rail, top plate
        fill(X0, X1, Y0, Y0, z, z, WOOD); fill(X0, X1, Y1, Y1, z, z, WOOD)
        fill(X0, X0, Y0, Y1, z, z, WOOD); fill(X1, X1, Y0, Y1, z, z, WOOD)
    for x in range(X0, X1 + 1, 6):                      # posts + braces on the long walls
        for y in (Y0, Y1):
            G[x, y, 10:23] = WOOD
            if x + 5 <= X1:
                line((x + .5, y + .5, 16.5), (x + 4.5, y + .5, 21.5), WOOD)
    G[X1, Y0, 10:23] = WOOD; G[X1, Y1, 10:23] = WOOD
    for y in range(Y0, Y1 + 1, 6):
        for x in (X0, X1):
            G[x, y, 10:23] = WOOD
            if y + 5 <= Y1:
                line((x + .5, y + .5, 16.5), (x + .5, y + 4.5, 21.5), WOOD)
    # windows on the right wall
    for y in (16, 27):
        fill(X1, X1, y, y + 2, 17, 19, OCULUS); fill(X1, X1, y + 1, y + 1, 17, 19, WOOD)
    # big double door on the front gable (open), leaves swung outwards
    fill(19, 32, Y1, Y1, 10, 20, 0)
    fill(18, 33, Y1, Y1, 21, 21, WOOD); G[18, Y1, 10:21] = WOOD; G[33, Y1, 10:21] = WOOD
    for xd, sgn in ((18, -1), (33, 1)):
        fill(xd, xd, Y1 + 1, Y1 + 5, 10, 20, PLANK)
        G[xd, Y1 + 1:Y1 + 6, 12] = IRON; G[xd, Y1 + 1:Y1 + 6, 18] = IRON
    # forge glow at the back inside + anvil
    fill(28, 32, Y0 + 1, Y0 + 3, 10, 12, STONE); fill(29, 31, Y0 + 2, Y0 + 2, 12, 13, GLOW)
    fill(22, 24, Y0 + 6, Y0 + 7, 10, 11, IRON)
    # roof: gable, ridge along y, slate, front overhang + timbered gable
    for x in range(X0 - 2, X1 + 3):
        dx = abs(x + .5 - (X0 + X1 + 1) / 2)
        h = 23 + int((X1 - X0 + 5) / 2 - dx)
        for z in range(23, h + 1):
            if z >= h - 1:
                G[x, Y0 - 2:Y1 + 3, z] = SLATE
                G[x, Y1 + 2, z] = WOOD; G[x, Y0 - 2, z] = WOOD
            else:
                G[x, Y0:Y1 + 1, z] = PLASTER
                if z < h - 1 and x in (X0 + 11, X0 + 12):
                    G[x, Y1, z] = WOOD; G[x, Y0, z] = WOOD
    peak = 23 + int((X1 - X0 + 5) / 2 - 0.5)
    fill(X0, X1, Y1, Y1, 23, 23, WOOD)
    fill(24, 27, Y1, Y1, 27, 29, OCULUS); fill(23, 28, Y1, Y1, 26, 26, WOOD); fill(23, 28, Y1, Y1, 30, 30, WOOD)
    # hoist beam out of the gable with a bundle of logs on a rope
    fill(25, 26, Y1, Y1 + 7, peak - 4, peak - 4, WOOD)
    line((25.5, Y1 + 6.5, peak - 4.5), (25.5, Y1 + 6.5, 25.5), ROPE, 0.6)
    for k, x0 in enumerate((22, 23, 22)):
        fill(x0, x0 + 7, Y1 + 6 + (k % 2), Y1 + 6 + (k % 2), 23 + (k > 1), 23 + (k > 1), WOOD)
    # chimney
    fill(30, 32, 15, 17, 24, peak + 4, STONE)
    for k, (dx, dy, dz) in enumerate([(0, 0, 2), (1, -1, 4), (0, -2, 6), (2, -2, 8)]):
        ellipsoid((31.5 + dx, 16.5 + dy, peak + 5 + dz), (1.6 + k * 0.3, 1.6 + k * 0.3, 1.2), SMOKE)

    # ---------------- lean-to shed on the right ----------------
    for y in (14, 23, 32):
        G[51, y, 8:18] = WOOD; G[51, y, 8] = STONE
    for x in range(38, 53):
        hz = 21 - int((x - 38) * 5 / 14)
        G[x, 13:34, hz] = ROOFW
        G[x, 34, hz] = WOOD
    fill(38, 52, 13, 33, 7, 7, PLANK)                   # wooden floor under the shed
    fill(44, 49, 16, 19, 10, 10, PLANK)                 # workbench
    for x, y in ((44, 16), (49, 16), (44, 19), (49, 19)):
        G[x, y, 8:10] = WOOD
    fill(45, 47, 17, 17, 11, 11, IRON)                  # tools on the bench
    for k in range(3):                                  # lumber stack
        for j in range(3 - k):
            fill(40 + j * 2 + k, 41 + j * 2 + k, 22, 31, 8 + k * 2, 9 + k * 2, WOOD)
    for z in range(9, 14):                              # grindstone
        for x in range(45, 51):
            if math.hypot(x + .5 - 47.5, z + .5 - 11.5) <= 2.4:
                G[x, 28, z] = STONE
    fill(46, 49, 27, 29, 8, 9, WOOD)

    # ---------------- catapult under construction (front left) ----------------
    MW = PLANK
    cy1, cy2 = 47, 54
    for y in (cy1, cy2):
        fill(13, 29, y, y, 11, 11, MW)
    for x in (14, 21, 28):
        fill(x, x, cy1, cy2, 11, 11, MW)
    for x, y in ((15, cy1 - 1), (27, cy1 - 1), (15, cy2 + 1), (27, cy2 + 1)):
        wheel_y(x + .5, y, 11.0)
    for y in (cy1, cy2):
        line((17.5, y + .5, 11.5), (20.5, y + .5, 21.5), WOOD, 0.7); line((24.5, y + .5, 11.5), (21.5, y + .5, 21.5), WOOD, 0.7)
    fill(20, 21, cy1, cy2, 21, 22, WOOD)                # axle beam
    for yy in (50.5, 51.5):                             # throwing arm, raised
        line((12.5, yy, 26.5), (29.5, yy, 15.5), MW, 0.75)
    fill(29, 33, 49, 53, 14, 14, WOOD)                  # the cup
    fill(29, 33, 49, 49, 15, 15, WOOD); fill(29, 33, 53, 53, 15, 15, WOOD)
    fill(29, 29, 49, 53, 15, 15, WOOD); fill(33, 33, 49, 53, 15, 15, WOOD)
    G[30:33, 50:53, 15] = STONE
    line((12.5, 51.0, 26.5), (14.5, 51.0, 11.5), ROPE, 0.6)        # winch rope
    for k in range(12):
        a = k * 0.6
        G[int(9 + 1.6 * math.cos(a)), int(52 + 1.6 * math.sin(a)), 8] = ROPE
    fill(8, 12, 57, 57, 8, 8, MW); fill(9, 14, 59, 59, 8, 8, MW)    # loose beams

    # ---------------- battering ram (front right) ----------------
    ry1, ry2 = 44, 52
    for y in (ry1, ry2):
        fill(42, 58, y, y, 11, 11, MW)
    for x in (43, 50, 57):
        fill(x, x, ry1, ry2, 11, 11, MW)
    for x, y in ((44, ry1 - 1), (56, ry1 - 1), (44, ry2 + 1), (56, ry2 + 1)):
        wheel_y(x + .5, y, 11.0)
    for x in (46, 54):
        for y in (ry1, ry2):
            line((x + .5, y + .5, 11.5), (x + .5, 48.5, 22.5), WOOD, 0.7)
    fill(45, 55, 48, 48, 22, 23, WOOD)
    for x in range(39, 60):                              # the log with an iron ram head
        for y in range(45, 52):
            for z in range(13, 19):
                if math.hypot(y + .5 - 48.5, z + .5 - 15.5) <= 2.1:
                    G[x, y, z] = IRON if x < 42 or x in (48, 52) else WOOD
    G[38, 47:50, 14:17] = IRON
    for x in (48, 52):
        line((x + .5, 48.5, 21.5), (x + .5, 48.5, 17.5), ROPE, 0.6)
    fill(46, 54, 47, 49, 24, 24, CANVAS)                 # canvas thrown over the top beam

    # ---------------- hot-air balloon on a tether (back right) ----------------
    bc = np.array([60.0, 22.0, 50.0])
    def balmat(x, y, z):
        a = math.atan2(y + .5 - bc[1], x + .5 - bc[0])
        return BALR if int((a + math.pi) / (2 * math.pi) * 12) % 2 == 0 else BALC
    ellipsoid(bc, (9.0, 9.0, 10.5), balmat)
    ellipsoid(bc - np.array([0, 0, 9.0]), (5.5, 5.5, 4.0), balmat, cond=lambda x, y, z: z < bc[2] - 9)
    ellipsoid(bc, (7.6, 7.6, 9.2), 0)                    # hollow inside
    fill(58, 61, 20, 23, 30, 30, WICKER)                 # basket
    for x in (58, 61):
        G[x, 20:24, 31:34] = WICKER
    for y in (20, 23):
        G[58:62, y, 31:34] = WICKER
    G[58:62, 20:24, 34] = WOOD
    for cx_, cy_ in ((58.5, 20.5), (61.5, 20.5), (58.5, 23.5), (61.5, 23.5)):
        line((cx_, cy_, 34.5), (bc[0] + (cx_ - 60) * 2.4, bc[1] + (cy_ - 22) * 2.4, bc[2] - 12), ROPE, 0.6)
    G[59:61, 21:23, 37] = GLOW; G[59, 21, 38] = FLAME   # burner
    for (sx, sy) in ((53, 17), (63, 29)):                # tether lines + stakes
        line((59.5, 21.5, 30.5), (sx + .5, sy + .5, 8.5), ROPE, 0.6)
        G[sx, sy, 8:10] = WOOD

    # ---------------- props ----------------
    for (bx, by) in ((10, 33), (10, 37), (13, 35)):
        barrel(bx, by, 8)
    barrel(36, 37, 8, 4)
    crate(37, 34, 8); crate(38, 30, 8, 2) if False else None
    crate(60, 40, 8); crate(61, 40, 11, 2)
    for k in range(3):                                   # log pile on the left
        for j in range(3 - k):
            fill(5 + j * 2 + k, 6 + j * 2 + k, 18, 29, 8 + k * 2, 9 + k * 2, WOOD)
    for z in range(8, 14):                               # spare wheel leaning on the wall
        for y in range(17, 23):
            if math.hypot(y + .5 - 20, z + .5 - 11) <= 2.6:
                G[13, y, z] = IRON if math.hypot(y + .5 - 20, z + .5 - 11) > 1.8 else PLANK
    # sign over the door: hammer + gear
    fill(22, 29, Y1 + 1, Y1 + 1, 23, 25, PLANK); fill(24, 25, Y1 + 2, Y1 + 2, 24, 24, IRON); fill(27, 27, Y1 + 2, Y1 + 2, 23, 25, IRON)

    # ground scatter + moss on the plinth
    for x in range(N):
        for y in range(N):
            if G[x, y, 7] == GRASS and G[x, y, 8] == 0 and rng.random() < 0.06:
                G[x, y, 8] = TUFT
            elif G[x, y, 7] in (DIRT, SAWDUST) and G[x, y, 8] == 0 and rng.random() < 0.012:
                G[x, y, 8] = PLANK if rng.random() < 0.5 else PEBBLE
    pl = (G == PLINTH) & (np.random.default_rng(2).random(G.shape) < 0.12)
    G[pl] = MOSS
    return G, A


if __name__ == "__main__":
    import time
    G, A = build()
    BG = (75, 85, 102, 255)
    imgs = []
    for k in range(4):
        t = time.time()
        G2, A2 = E.rotate(G, A, k)
        imgs.append(E.render(G2, A2)); print('view', k, round(time.time() - t, 1), flush=True)
    F = np.stack(imgs)
    a = F[..., 3].max(0) > 0
    ys, xs = np.where(a); y0, y1, x0, x1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
    F = F[:, y0:y1, x0:x1]
    np.save('views.npy', F)
    h, w = F.shape[1:3]
    big = Image.new('RGBA', (w, h), BG); big.alpha_composite(Image.fromarray(F[0]))
    big.resize((w * 3, h * 3), Image.NEAREST).save('warsztat_akcept_x3.png')
    row = Image.new('RGBA', (w * 4, h), BG)
    for k in range(4):
        row.alpha_composite(Image.fromarray(F[k]), (k * w, 0))
    row.save('warsztat_4_widoki.png')
    Image.fromarray(F[0]).save('warsztat_1x.png')
    print('size', w, h)
