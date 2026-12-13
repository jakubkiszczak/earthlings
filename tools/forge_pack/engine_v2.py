import numpy as np
from PIL import Image

N, Z = 76, 72
# materials
GRASS, DIRT, EARTH, TUFT, PEBBLE, BONE = 1, 2, 3, 4, 5, 6
STONE, PLINTH, TRIM, PILLAR, SLATE, MOSS, OCULUS, STAIR, INTER = 10, 11, 12, 13, 14, 15, 16, 17, 18
IRON, GATE_X, GATE_Y, GLOW, FLAME, WAX, POST = 20, 21, 22, 23, 24, 25, 26
WOOD, PLANK, PLASTER, ROPE, CANVAS, BALR, BALC, WICKER, SMOKE, SAWDUST, ROOFW = 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50
WATER, COAL, LEATHER, EMBER, STEELW = 51, 52, 53, 54, 55
FLOWR, FLOWY, BLUEP, GOLDW, BUSH, PAPER = 56, 57, 58, 59, 60, 61
SAND, FOAM, DEEPW, HULL = 62, 63, 64, 65
LEAF, LEAFDK, PINE, BARK = 66, 67, 68, 69
WHEAT, WHEATHD, HORSE, MANE, PUMPK, VINE, THATCH, STRAW = 70, 71, 72, 73, 74, 75, 76, 77
ROCK, ROCKDK, CRYST = 78, 79, 80
THIN = [FLAME, WAX, POST, ROPE]
EMISSIVE = [GLOW, FLAME, 54]

PAL = {
    WOOD:    [(122, 76, 44), (110, 68, 40), (130, 82, 48)],
    PLANK:   [(184, 128, 78), (172, 118, 70), (192, 136, 84)],
    PLASTER: [(236, 224, 198), (228, 216, 190), (240, 230, 206)],
    ROPE:    [(206, 180, 128), (196, 170, 118), (214, 188, 136)],
    CANVAS:  [(232, 220, 182), (222, 208, 170), (238, 228, 192)],
    BALR:    [(196, 62, 54), (186, 56, 50), (204, 70, 60)],
    BALC:    [(240, 226, 186), (232, 216, 176), (244, 232, 196)],
    WICKER:  [(196, 156, 92), (182, 142, 82), (206, 166, 100)],
    SMOKE:   [(206, 208, 214), (192, 194, 202), (218, 220, 226)],
    SAWDUST: [(214, 180, 124), (204, 168, 112), (222, 190, 134)],
    ROOFW:   [(150, 96, 60), (138, 88, 54), (160, 104, 66)],
    WATER:   [(70, 128, 168), (60, 116, 156), (84, 142, 180)],
    COAL:    [(46, 44, 50), (36, 34, 40), (58, 56, 62)],
    LEATHER: [(132, 82, 52), (118, 72, 46), (144, 92, 58)],
    EMBER:   [(255, 120, 40), (255, 160, 60), (240, 90, 30)],
    STEELW:  [(184, 190, 204), (168, 174, 190), (198, 204, 216)],
    FLOWR:   [(214, 70, 84), (196, 58, 74), (230, 96, 104)],
    FLOWY:   [(244, 214, 86), (232, 196, 70), (250, 226, 120)],
    BLUEP:   [(78, 112, 168), (66, 98, 152), (92, 126, 182)],
    GOLDW:   [(236, 196, 86), (216, 170, 62), (246, 212, 112)],
    BUSH:    [(70, 112, 54), (60, 98, 46), (82, 126, 62)],
    PAPER:   [(236, 228, 204), (226, 218, 192), (242, 236, 214)],
    SAND:    [(230, 208, 150), (220, 196, 138), (236, 216, 162)],
    FOAM:    [(232, 244, 246), (220, 236, 240), (240, 248, 250)],
    DEEPW:   [(50, 98, 142), (46, 92, 136), (56, 104, 148)],
    HULL:    [(96, 62, 40), (88, 56, 36), (104, 68, 44)],
    LEAF:    [(98, 152, 66), (88, 140, 60), (110, 164, 74)],
    LEAFDK:  [(66, 112, 52), (58, 102, 46), (74, 122, 58)],
    PINE:    [(54, 100, 70), (48, 90, 64), (62, 110, 78)],
    BARK:    [(104, 74, 52), (94, 66, 46), (112, 80, 56)],
    WHEAT:   [(212, 176, 84), (198, 162, 74), (222, 188, 96)],
    WHEATHD: [(240, 208, 116), (230, 194, 100), (246, 218, 134)],
    HORSE:   [(160, 106, 66), (148, 96, 60), (170, 114, 72)],
    MANE:    [(64, 46, 38), (56, 40, 34), (72, 52, 42)],
    PUMPK:   [(238, 134, 42), (226, 120, 36), (246, 150, 58)],
    VINE:    [(86, 134, 56), (76, 122, 50), (96, 144, 62)],
    THATCH:  [(202, 166, 98), (190, 154, 88), (212, 176, 108)],
    STRAW:   [(228, 202, 130), (218, 190, 118), (236, 212, 142)],
    ROCK:    [(134, 128, 124), (124, 118, 116), (144, 138, 132)],
    ROCKDK:  [(104, 98, 98), (96, 90, 92), (112, 106, 104)],
    CRYST:   [(120, 214, 236), (96, 190, 222), (156, 232, 246)],
    GRASS: [(84, 130, 58), (96, 142, 64), (74, 116, 52)],
    DIRT: [(124, 88, 56), (112, 78, 49), (136, 98, 62)],
    EARTH: [(96, 66, 44), (86, 58, 40), (104, 72, 48)],
    TUFT: [(112, 156, 70), (100, 146, 64), (122, 166, 76)],
    PEBBLE: [(150, 152, 158), (136, 138, 146), (162, 162, 168)],
    BONE: [(230, 224, 204), (218, 212, 190), (236, 232, 214)],
    STONE: [(150, 150, 158), (141, 141, 150), (158, 158, 165)],
    PLINTH: [(118, 118, 130), (110, 110, 122), (124, 124, 136)],
    TRIM: [(180, 180, 184), (170, 170, 176), (188, 188, 190)],
    PILLAR: [(166, 166, 172), (158, 158, 166), (172, 172, 178)],
    SLATE: [(72, 76, 96), (64, 68, 88), (80, 84, 104)],
    MOSS: [(92, 132, 58), (80, 118, 50), (106, 146, 62)],
    OCULUS: [(36, 34, 44)] * 3,
    STAIR: [(120, 120, 130), (112, 112, 124), (126, 126, 136)],
    INTER: [(104, 102, 114), (98, 96, 108), (108, 106, 118)],
    IRON: [(56, 56, 68), (48, 48, 60), (62, 62, 74)],
    GATE_X: [(74, 76, 92)] * 3,
    GATE_Y: [(74, 76, 92)] * 3,
    GLOW: [(255, 200, 84), (255, 214, 110), (250, 186, 70)],
    FLAME: [(255, 226, 130), (255, 240, 170), (255, 210, 100)],
    WAX: [(234, 228, 208), (224, 216, 194), (240, 236, 220)],
    POST: [(50, 50, 62)] * 3,
}
OUTLINE = (30, 26, 36)
GLOWCOL = [255, 190, 90.0]
ROCKY = [78, 79]
CRISP = False      # sharper object separation (inner edges + material boundaries); off = original look


def hash3(x, y, z):
    h = (x.astype(np.int64) * 73856093) ^ (y.astype(np.int64) * 19349663) ^ (z.astype(np.int64) * 83492791)
    h = (h ^ (h >> 13)) * 1274126177
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def value_noise(n, cells, seed):
    r = np.random.default_rng(seed).random((cells + 2, cells + 2))
    c = np.linspace(0, cells, n)
    i = np.floor(c).astype(int)
    f = c - i
    f = f * f * (3 - 2 * f)
    a = r[i][:, i]; b = r[i + 1][:, i]; cc = r[i][:, i + 1]; d = r[i + 1][:, i + 1]
    fx = f[:, None]; fy = f[None, :]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy


def build(closed):
    G = np.zeros((N, N, Z), np.int16)
    AIRL = np.ones((N, N, Z), np.float32)
    rng = np.random.default_rng(11)

    def fill(x0, x1, y0, y1, z0, z1, m):
        G[x0:x1 + 1, y0:y1 + 1, z0:z1 + 1] = m

    # --- island ---
    xs, ys = np.meshgrid(np.arange(N) + 0.5, np.arange(N) + 0.5, indexing="ij")
    th = np.arctan2(ys - 28, xs - 30)
    r = 23.5 + 1.4 * np.sin(3 * th + 0.7) + 0.9 * np.sin(5 * th + 2.1) + 0.6 * np.sin(7 * th + 4)
    r += 4.0 * np.exp(-((np.angle(np.exp(1j * (th + 0.67)))) ** 2) / 0.35)
    d = np.hypot(xs - 30, ys - 28)
    isl = d < r
    patch = value_noise(N, 7, 3)
    G[:, :, 6][isl] = EARTH
    top = np.where(patch < 0.36, DIRT, GRASS)
    # dirt path in front of steps
    path = (np.abs(xs - 26 + 1.2 * np.sin(ys * 0.5)) < 3.6 + 0.8 * np.sin(ys * 1.3)) & (ys > 33)
    top = np.where(path, DIRT, top)
    # dirt ring around building base
    ring = (xs > 12) & (xs < 40) & (ys > 8) & (ys < 36) & (patch < 0.55)
    top = np.where(ring, DIRT, top)
    G[:, :, 7][isl] = top[isl]

    # --- building ---
    fill(21, 30, 12, 30, 0, 7, EARTH)
    fill(14, 37, 10, 33, 8, 9, PLINTH)
    fill(16, 35, 12, 31, 10, 25, STONE)
    for xa, ya in [(15, 11), (34, 11), (15, 30), (34, 30)]:
        fill(xa, xa + 2, ya, ya + 2, 10, 25, PILLAR)
        fill(xa, xa + 2, ya, ya + 2, 10, 10, PLINTH)
    fill(15, 36, 11, 32, 26, 26, TRIM)
    fill(14, 37, 10, 33, 27, 27, TRIM)
    # gable roof, ridge along y
    for x in range(14, 38):
        dx = abs(x + 0.5 - 26)
        h = 28 + int(11.5 - dx)
        for z in range(28, h + 1):
            if z >= h - 1:
                G[x, 9:35, z] = SLATE
                G[x, 34, z] = TRIM
                G[x, 9, z] = TRIM
            else:
                G[x, 11:33, z] = STONE
    # oculus in pediment
    for x in range(20, 33):
        for z in range(28, 40):
            d2 = (x + 0.5 - 26) ** 2 + (z + 0.5 - 33) ** 2
            if d2 <= 4.6 and G[x, 32, z] == STONE:
                G[x, 32, z] = 0
                G[x, 31, z] = OCULUS
            elif d2 <= 8.5 and G[x, 32, z] == STONE:
                G[x, 32, z] = TRIM
    # cross on the gable apex
    fill(25, 26, 33, 34, 40, 48, TRIM)
    fill(23, 28, 33, 34, 45, 46, TRIM)

    # interior hollow
    fill(18, 33, 14, 29, 10, 24, 0)
    # door opening (arched)
    for x in range(20, 32):
        for z in range(10, 26):
            d2 = (x + 0.5 - 26) ** 2 + (z + 0.5 - 20) ** 2
            if 22 <= x <= 29 and (z + 0.5 <= 20 or d2 <= 16.3):
                G[x, 30:32, z] = 0
    # portal frame
    fill(20, 21, 32, 32, 10, 20, TRIM)
    fill(30, 31, 32, 32, 10, 20, TRIM)
    for x in range(18, 34):
        for z in range(20, 27):
            d2 = (x + 0.5 - 26) ** 2 + (z + 0.5 - 20) ** 2
            if 16.3 < d2 <= 36.5:
                G[x, 32, z] = TRIM

    # stairwell down into the crypt
    for k in range(0, 16):
        y = 29 - k
        ft = max(10 - k, 1)
        if ft < 10:
            G[22:30, y, ft:10] = 0
            G[22:30, y, ft - 1] = STAIR
    # mark interior air darkness, and interior surfaces
    for x in range(17, 35):
        for y in range(13, 31):
            for z in range(0, 25):
                if G[x, y, z] == 0:
                    dd = (31 - y) + max(0, 10 - z) * 0.6 + abs(x + 0.5 - 26) * 0.25
                    AIRL[x, y, z] = 0.62 if dd < 2.5 else 0.44 if dd < 5 else 0.28 if dd < 8.5 else 0.14 if dd < 12 else 0.06
    hollow = (AIRL < 1)
    nb = np.zeros_like(hollow)
    for ax in range(3):
        for s in (-1, 1):
            nb |= np.roll(hollow, s, axis=ax)
    inner = nb & (G != 0) & (G != STAIR)
    inner[:, 30:, :] = False
    G[inner & (np.isin(G, [EARTH, PLINTH]))] = INTER

    # front steps
    fill(21, 30, 34, 35, 8, 8, PLINTH)

    # gate
    if closed:
        for x in range(22, 30):
            for z in range(10, 25):
                if G[x, 31, z] == 0:
                    G[x, 31, z] = GATE_X
    else:
        G[22, 32:36, 10:20] = GATE_Y
        G[29, 32:36, 10:20] = GATE_Y

    # lamp posts
    for px in (16, 35):
        py = 37
        G[px, py, 8:18] = POST
        fill(px - 1, px + 1, py - 1, py + 1, 18, 18, IRON)
        fill(px - 1, px + 1, py - 1, py + 1, 19, 20, GLOW)
        for cx_ in (px - 1, px + 1):
            for cy_ in (py - 1, py + 1):
                G[cx_, cy_, 19:21] = IRON
        fill(px - 1, px + 1, py - 1, py + 1, 21, 21, IRON)
        G[px, py, 22] = IRON

    # candles
    for x, y, z0, h in [(22, 38, 8, 2), (23, 39, 8, 1), (21, 40, 8, 1), (30, 38, 8, 3), (29, 40, 8, 1),
                        (22, 35, 9, 1), (29, 34, 9, 2), (24, 41, 8, 2)]:
        G[x, y, z0:z0 + h] = WAX
        G[x, y, z0 + h] = FLAME

    # ---------- ruined tower with wrap-around stairs ----------
    tn = value_noise(N, 9, 17)
    tr = np.random.default_rng(33)
    TX0, TX1, TY0, TY1, TOP = 40, 47, 15, 22, 44
    fill(TX0 - 1, TX1 + 1, TY0 - 1, TY1 + 1, 8, 8, PLINTH)          # footing
    fill(TX0, TX1, TY0, TY1, 9, TOP, STONE)
    fill(TX0 + 2, TX1 - 2, TY0 + 2, TY1 - 2, 9, TOP - 1, 0)         # hollow shaft
    AIRL[TX0 + 2:TX1 - 1, TY0 + 2:TY1 - 1, 9:TOP] = 0.12
    fill(TX0, TX1, TY0, TY1, TOP, TOP, PLINTH)                     # top floor
    # corner buttress stones
    for cx_, cy_ in [(TX0, TY0), (TX1, TY0), (TX0, TY1), (TX1, TY1)]:
        G[cx_, cy_, 9:TOP - 2] = PILLAR
    # string course
    fill(TX0, TX1, TY0, TY1, 22, 22, TRIM)
    # crenellated, broken parapet
    for x in range(TX0, TX1 + 1):
        for y in range(TY0, TY1 + 1):
            if x in (TX0, TX1) or y in (TY0, TY1):
                hgt = 2 + int(tn[x, y] * 4) + (1 if (x + y) % 3 == 0 else 0)
                if x == TX0 and y >= TY1 - 3:
                    hgt = 0                                       # stair exit gap
                G[x, y, TOP + 1:TOP + 1 + hgt] = TRIM if hgt <= 3 else STONE
    # big collapse at the front-right corner
    for x in range(TX0, TX1 + 1):
        for y in range(TY0, TY1 + 1):
            dd = (TX1 - x) + (y - TY0)
            cut = TOP + 6 - int((6 - dd) * 2.2) if dd < 6 else 99
            if dd < 6:
                G[x, y, max(cut, 9):] = 0 if cut < TOP + 6 else G[x, y, max(cut, 9):]
    # re-floor what stays above the shaft so the top stays walkable
    # random missing stones (outer layer)
    for x in range(TX0, TX1 + 1):
        for y in range(TY0, TY1 + 1):
            for z in range(10, TOP):
                if G[x, y, z] in (STONE, PILLAR) and (x in (TX0, TX1) or y in (TY0, TY1)) and tr.random() < 0.05 * (z - 8) / 27:
                    G[x, y, z] = 0
    # arrow slits (front and right faces)
    for z in list(range(25, 30)) + list(range(35, 40)):
        G[43:45, TY1 - 1:TY1 + 1, z] = 0
    for z in list(range(31, 36)) + list(range(13, 17)):
        G[TX1 - 1:TX1 + 1, 18:20, z] = 0
    # stairs wrapping the tower: front(+y) -> right(+x) -> back(-y) -> left(-x) -> top
    def step(xa, xb, ya, yb, top):
        G[xa:xb + 1, ya:yb + 1, 8:top] = PLINTH if top < 12 else STONE
        G[xa:xb + 1, ya:yb + 1, top] = TRIM
    h = 9
    for k in range(10):                      # run 1: x 38..47 along front
        step(TX0 - 2 + k, TX0 - 2 + k, TY1 + 1, TY1 + 2, h); h += 1
    step(TX1 + 1, TX1 + 2, TY1 + 1, TY1 + 2, h); h += 1
    for k in range(8):                       # run 2: y 22..15 along right
        step(TX1 + 1, TX1 + 2, TY1 - k, TY1 - k, h); h += 1
    step(TX1 + 1, TX1 + 2, TY0 - 2, TY0 - 1, h); h += 1
    for k in range(8):                       # run 3: x 47..40 along back
        step(TX1 - k, TX1 - k, TY0 - 2, TY0 - 1, h); h += 1
    step(TX0 - 2, TX0 - 1, TY0 - 2, TY0 - 1, h); h += 1
    for k in range(TOP - h + 1):             # run 4: along left up to the top
        step(TX0 - 2, TX0 - 1, TY0 + k, TY0 + k, h); h += 1
    # open arches under the high runs
    for y in range(TY0 + 1, TY1):
        for z in range(9, 19):
            dy = y + 0.5 - (TY0 + TY1 + 1) / 2
            if dy * dy / 9 + (z - 8) ** 2 / 64 < 1:
                G[TX1 + 1:TX1 + 3, y, z] = 0
    for x in range(TX0 + 1, TX1):
        for z in range(9, 26):
            dx = x + 0.5 - (TX0 + TX1 + 1) / 2
            if dx * dx / 9 + (z - 8) ** 2 / 256 < 1:
                G[x, TY0 - 2:TY0, z] = 0
    for y in range(TY0 - 1, TY1 - 1):
        for z in range(9, 34):
            dy = y + 0.5 - (TY0 + TY1 - 2) / 2
            if dy * dy / 9 + (z - 8) ** 2 / 600 < 1:
                G[TX0 - 2:TX0, y, z] = 0
    # brazier on top
    G[42:44, 17:19, TOP + 1] = IRON
    G[42:44, 17:19, TOP + 2] = GLOW
    G[42, 17, TOP + 3] = FLAME; G[43, 18, TOP + 3] = FLAME
    # rubble from the collapse
    for _ in range(26):
        x = int(tr.integers(TX1 - 2, TX1 + 7)); y = int(tr.integers(TY1 + 3, TY1 + 10))
        if G[x, y, 8] == 0 and G[x, y, 7] != 0:
            G[x, y, 8] = tr.choice([STONE, PILLAR, TRIM])
            if tr.random() < 0.3 and G[x, y, 9] == 0:
                G[x, y, 9] = STONE

    # ground scatter
    occupied = np.zeros((N, N), bool)
    occupied[12:40, 8:37] = True
    occupied[14:38, 33:43] = True
    occupied[37:52, 11:34] = True
    for x in range(N):
        for y in range(N):
            if G[x, y, 7] in (GRASS, DIRT) and G[x, y, 8] == 0 and not occupied[x, y]:
                rr = rng.random()
                if G[x, y, 7] == GRASS and rr < 0.07:
                    G[x, y, 8] = TUFT
                elif rr < 0.09:
                    G[x, y, 8] = PEBBLE
                elif rr < 0.097:
                    G[x, y, 8] = BONE

    # moss / ivy on exposed stone
    empty = (G == 0)
    exp = np.zeros_like(empty)
    for ax in range(3):
        for s in (-1, 1):
            exp |= np.roll(empty, s, axis=ax)
    X, Y, Zz = np.meshgrid(np.arange(N), np.arange(N), np.arange(Z), indexing="ij")
    mn = value_noise(N, 6, 9)[:, :, None] * 0.6 + 0.4 * np.random.default_rng(5).random((N, N, Z))
    rnd = np.random.default_rng(21).random((N, N, Z))
    stoneish = np.isin(G, [STONE, PILLAR, PLINTH, TRIM]) & exp & (Zz < 52)
    p = np.clip(0.55 - (Zz - 8) * 0.07, 0, 1) * (mn > 0.45)
    p = np.maximum(p, 0.22 * ((Zz == 27) & (mn > 0.55)))
    # ivy climbing left-front pillar and wall
    ivy = (X >= 15) & (X <= 19) & (Y >= 30) & (Zz <= 10 + (19 - X) * 3 + (mn * 6).astype(int))
    ivy |= (X >= 47) & (Y >= 15) & (Y <= 19) & (Zz <= 14 + (mn * 14).astype(int))
    ivy |= (Y == 22) & (X >= 40) & (X <= 42) & (Zz <= 38)
    p = np.maximum(p, 0.6 * ivy)
    G[stoneish & (rnd < p)] = MOSS
    slate = (G == SLATE) & exp
    G[slate & (rnd < 0.12 * (mn > 0.5) + 0.03)] = MOSS
    return G, AIRL


LIGHT = np.array([-0.55, 0.75, 1.0]); LIGHT = LIGHT / np.linalg.norm(LIGHT)


def solid_at(G, x, y, z):
    ix = np.clip(np.floor(x).astype(int), 0, N - 1)
    iy = np.clip(np.floor(y).astype(int), 0, N - 1)
    iz = np.clip(np.floor(z).astype(int), 0, Z - 1)
    m = G[ix, iy, iz]
    s = m != 0
    fx, fy, fz = x - np.floor(x), y - np.floor(y), z - np.floor(z)
    thin = np.isin(m, THIN)
    s &= ~thin | ((fx >= 0.25) & (fx < 0.75) & (fy >= 0.25) & (fy < 0.75))
    gx = m == GATE_X
    barx = ((x % 2) < 0.5) | ((z % 4) < 0.5)
    s &= ~gx | (barx & (fy >= 0.25) & (fy < 0.75))
    gy = m == GATE_Y
    bary = ((y % 2) < 0.5) | ((z % 4) < 0.5)
    s &= ~gy | (bary & (fx >= 0.25) & (fx < 0.75))
    return s, m, ix, iy, iz


def render(G, AIRL):
    W, H = 4 * N, 2 * Z + 2 * N
    px, py = np.meshgrid(np.arange(W), np.arange(H))
    sx = (px - 2 * N + 0.5).ravel().astype(np.float64)
    sy = (py - 2 * Z + 0.5).ravel().astype(np.float64)
    a = (sy + sx / 2) / 2
    b = (sy - sx / 2) / 2
    tmax = np.minimum(np.minimum(N - a, N - b), Z) - 1e-4
    tmin = np.maximum(np.maximum(-a, -b), 0)
    npx = sx.size
    hit = np.zeros(npx, bool)
    T = np.full(npx, -1e9)
    HM = np.zeros(npx, int); FACE = np.zeros(npx, int)
    HX = np.zeros(npx); HY = np.zeros(npx); HZ = np.zeros(npx)
    PI = np.zeros((npx, 3), int)
    act = np.where(tmax > tmin)[0]
    t = tmax[act].copy()
    prev = np.stack([np.floor(a[act] + t + 0.01), np.floor(b[act] + t + 0.01), np.floor(t + 0.01)], 1).astype(int)
    prevf = np.stack([a[act] + t + 0.01, b[act] + t + 0.01, t + 0.01], 1)
    dt = 1 / 16
    while act.size:
        x = a[act] + t; y = b[act] + t; z = t
        s, m, ix, iy, iz = solid_at(G, x, y, z)
        if s.any():
            idx = np.where(s)[0]
            gi = act[idx]
            cur = np.stack([ix[idx], iy[idx], iz[idx]], 1)
            pv = prev[idx]
            ch = cur != pv
            fr = np.stack([x[idx] - ix[idx], y[idx] - iy[idx], z[idx] - iz[idx]], 1)
            score = np.where(ch, fr, -1)
            ax = np.argmax(score, 1)
            same = ~ch.any(1)
            # sub-voxel hits (thin / gate): use previous fractional position
            pf = prevf[idx] - np.floor(prevf[idx])
            sub = np.where(pf[:, 0] >= 0.75, 0, np.where(pf[:, 1] >= 0.75, 1, 2))
            ax = np.where(same, sub, ax)
            face = np.array([1, 2, 0])[ax]  # x->1 (+x right), y->2 (+y left), z->0 top
            # snap to boundary
            hx, hy, hz = x[idx], y[idx], z[idx]
            off = np.where(~same, 1 - fr[np.arange(len(idx)), ax], 0)
            off = np.clip(off, 0, dt)
            HX[gi] = hx + off; HY[gi] = hy + off; HZ[gi] = hz + off
            HM[gi] = m[idx]; FACE[gi] = face; T[gi] = t[idx]; hit[gi] = True
            PI[gi] = pv
        prev = np.stack([ix, iy, iz], 1)
        prevf = np.stack([x, y, z], 1)
        t = t - dt
        keep = (~s) & (t > tmin[act])
        act = act[keep]; t = t[keep]; prev = prev[keep]; prevf = prevf[keep]

    # ---- shading ----
    hidx = np.where(hit)[0]
    m = HM[hidx]; face = FACE[hidx]
    x, y, z = HX[hidx], HY[hidx], HZ[hidx]
    vx = np.clip(np.floor(x - 1e-3 * (face == 1)).astype(int), 0, N - 1)
    vy = np.clip(np.floor(y - 1e-3 * (face == 2)).astype(int), 0, N - 1)
    vz = np.clip(np.floor(z - 1e-3 * (face == 0)).astype(int), 0, Z - 1)
    var = (hash3(vx, vy, vz) * 3).astype(int) % 3
    col = np.zeros((hidx.size, 3))
    for mat, pal in PAL.items():
        sel = m == mat
        if sel.any():
            col[sel] = np.array(pal, float)[var[sel]]
    # ground sides use earth
    side = face != 0
    gs = side & np.isin(m, [GRASS, DIRT])
    col[gs] = np.array(PAL[EARTH], float)[var[gs]] * 0.9
    # grass rim: top pixel row of grass side stays greenish
    rim = gs & (m == GRASS) & ((z % 1) > 0.5)
    col[rim] = np.array(PAL[GRASS], float)[var[rim]] * 0.8

    # textures
    u = np.where(face == 1, y, x)
    brick = np.isin(m, [STONE, PLINTH, INTER]) & side
    row = np.floor(z / 2)
    mort = ((z % 2) < 0.5) | ((((u + (row % 2) * 1.5) % 3) < 0.5))
    col[brick & mort] *= 0.78
    pil = (m == PILLAR) & side
    col[pil & ((z % 3) < 0.5)] *= 0.8
    trimside = (m == TRIM) & side
    col[trimside & ((z % 2) < 0.5) & (z < 26)] *= 0.86
    sl = m == SLATE
    sltop = sl & (face == 0)
    col[sltop & (((x % 1) < 0.5) | (((y + (np.floor(x) % 2)) % 2) < 0.5))] *= 0.85
    col[(m == STAIR) & (face != 0)] *= 0.7
    # timber textures: board seams on planks (every 2 units), grain lines on beams, wicker weave, roof shingles
    pl = (m == PLANK)
    col[pl & side & ((z % 2) < 0.5)] *= 0.8
    col[pl & (face == 0) & (((x if True else y) % 2) < 0.5)] *= 0.86
    wd = (m == WOOD)
    col[wd & (((u * 3.0 + z * 0.7) % 3) < 0.5)] *= 0.9
    wk = (m == WICKER)
    col[wk & ((((u + z) % 1.5) < 0.5) | (((u - z) % 1.5) < 0.4))] *= 0.82
    rw = (m == ROOFW)
    col[rw & (((x % 1) < 0.5) | (((y + (np.floor(x) % 2)) % 2) < 0.5))] *= 0.85
    wt = np.isin(m, [WATER, DEEPW]) & (face == 0)
    col[wt & (((x * 0.55 + y * 0.3) % 5) < 0.55)] *= 1.16
    col[wt & ((((x - y) * 0.4) % 7) < 0.4)] *= 1.08
    rk = np.isin(m, ROCKY)
    hr = hash3(np.floor(x * 1.0).astype(int), np.floor(y * 1.0).astype(int), np.floor(z * 1.0).astype(int))
    col[rk & (hr < 0.2)] *= 0.86
    col[rk & (hr > 0.88)] *= 1.1
    col[(m == CRYST) & (face == 0)] = (200, 248, 255)
    lf = np.isin(m, [LEAF, LEAFDK, PINE])
    hv = hash3(np.floor(x * 2).astype(int), np.floor(y * 2).astype(int), np.floor(z * 2).astype(int))
    col[lf & (hv < 0.18)] *= 0.8
    col[lf & (hv > 0.9)] *= 1.15
    bk = (m == BARK) & side
    col[bk & ((u * 2.3 % 2) < 0.5)] *= 0.85
    wh = np.isin(m, [WHEAT, WHEATHD, STRAW]) & side
    col[wh & ((u * 2 % 1) < 0.5)] *= 0.88
    pk = (m == PUMPK) & side
    col[pk & ((u * 1.5 % 1) < 0.35)] *= 0.86
    tc = (m == THATCH)
    col[tc & (((u * 2 + z) % 2) < 0.5)] *= 0.9
    hl = (m == HULL)
    col[hl & side & ((z % 1.5) < 0.4)] *= 0.82
    bl = np.isin(m, [BALR, BALC])
    col[bl & ((z % 3) < 0.5)] *= 0.9
    # gate highlights
    g = np.isin(m, [GATE_X, GATE_Y])
    col[g & ((z % 4) < 0.5)] = (118, 120, 138)
    # face shading
    fac = np.array([1.0, 0.64, 0.84])[face]
    em = np.isin(m, EMISSIVE)
    fac[em] = 1.0
    # lantern glass a bit lighter in the middle
    col[(m == GLOW) & (face == 1)] *= 0.93

    # shadows (skip right faces & emissive)
    need = (face != 1) & ~em & (AIRL[np.clip(PI[hidx, 0], 0, N - 1), np.clip(PI[hidx, 1], 0, N - 1), np.clip(PI[hidx, 2], 0, Z - 1)] >= 1)
    sh = np.zeros(hidx.size, bool)
    ni = np.where(need)[0]
    nrm = np.array([[0, 0, 1.0], [1, 0, 0], [0, 1, 0]])[face[ni]]
    p0 = np.stack([x[ni], y[ni], z[ni]], 1) + nrm * 0.06
    alive = np.ones(ni.size, bool)
    for k in range(1, 160):
        q = p0 + LIGHT * (k * 0.25)
        inb = (q[:, 0] >= 0) & (q[:, 0] < N) & (q[:, 1] >= 0) & (q[:, 1] < N) & (q[:, 2] >= 0) & (q[:, 2] < Z)
        s, mm, *_ = solid_at(G, q[:, 0], q[:, 1], q[:, 2])
        s &= inb & ~np.isin(mm, EMISSIVE + [GATE_X, GATE_Y, POST])
        sh[ni[s & alive]] = True
        alive &= ~s & inb
        if not alive.any():
            break
    fac = fac * np.where(sh, 0.72, 1.0)

    # interior darkness from the air cell the ray came through
    pi = PI[hidx]
    inb = (pi[:, 0] >= 0) & (pi[:, 0] < N) & (pi[:, 1] >= 0) & (pi[:, 1] < N) & (pi[:, 2] >= 0) & (pi[:, 2] < Z)
    al = np.ones(hidx.size)
    al[inb] = AIRL[pi[inb, 0], pi[inb, 1], pi[inb, 2]]
    fac = fac * al
    col = col * fac[:, None]

    # warm glow from lanterns & candles
    L = np.argwhere(np.isin(G, EMISSIVE)) + 0.5
    if len(L):
        pts = np.stack([x, y, z], 1)
        dmin = np.full(hidx.size, 1e9)
        for c in L:
            dmin = np.minimum(dmin, np.linalg.norm(pts - c, axis=1))
        amt = np.where(dmin < 2.6, 0.32, np.where(dmin < 4.2, 0.2, np.where(dmin < 6.0, 0.1, 0)))
        amt[em] = 0
        warm = np.array(GLOWCOL, float)
        col = col * (1 - amt[:, None]) + warm * amt[:, None] * (0.55 + 0.45 * fac[:, None])

    img = np.zeros((npx, 4))
    img[hidx, :3] = np.clip(col, 0, 255)
    img[hidx, 3] = 255
    img = img.reshape(H, W, 4)
    depth = T.reshape(H, W)
    alpha = img[:, :, 3] > 0
    # inner edge lines: pixel behind a nearer neighbour
    edge = np.zeros_like(alpha)
    for dy_, dx_ in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        nd = np.roll(np.roll(depth, dy_, 0), dx_, 1)
        na = np.roll(np.roll(alpha, dy_, 0), dx_, 1)
        edge |= alpha & na & (nd > depth + 3.0)
    img[edge, :3] *= 0.55
    if CRISP:
        MM = np.full(npx, -1); MM[hidx] = m; MM = MM.reshape(H, W)
        e2 = np.zeros_like(alpha); e3 = np.zeros_like(alpha)
        for dy_, dx_ in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nd = np.roll(np.roll(depth, dy_, 0), dx_, 1)
            na = np.roll(np.roll(alpha, dy_, 0), dx_, 1)
            nm = np.roll(np.roll(MM, dy_, 0), dx_, 1)
            e2 |= alpha & na & (nd > depth + 1.2) & ~edge
            e3 |= alpha & na & (nm != MM) & (nd > depth + 0.3) & ~np.isin(MM, EMISSIVE) & ~np.isin(nm, [TUFT, MOSS, PEBBLE, SMOKE]) & ~np.isin(MM, [MOSS, TUFT])
        img[e2, :3] *= 0.68
        img[e3 & ~e2 & ~edge, :3] *= 0.84
    # silhouette outline
    out = np.zeros_like(alpha)
    for dy_, dx_ in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        out |= np.roll(np.roll(alpha, dy_, 0), dx_, 1)
    out &= ~alpha
    img[out, :3] = OUTLINE
    img[out, 3] = 255
    render.last_depth = depth
    return img.astype(np.uint8)


def rotate(G, A, k):
    G2 = np.rot90(G, k, axes=(0, 1)).copy()
    A2 = np.rot90(A, k, axes=(0, 1)).copy()
    if k % 2:
        gx, gy = G2 == GATE_X, G2 == GATE_Y
        G2[gx] = GATE_Y; G2[gy] = GATE_X
    return G2, A2


if __name__ == "__main__":
    import sys
    frames = {}
    for closed in (False, True):
        G, A = build(closed)
        for k in range(4):
            G2, A2 = rotate(G, A, k)
            frames[(closed, k)] = render(G2, A2)
            print("rendered", closed, k, flush=True)
    np.save("frames.npy", np.stack([frames[(c, k)] for c in (False, True) for k in range(4)]))
