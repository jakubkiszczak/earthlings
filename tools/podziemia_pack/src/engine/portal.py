"""Round stone portal on a rubble mound with stairs (after the user's reference). Variants: dormant / active."""
import math, sys
import numpy as np
from PIL import Image
import engine as E
from engine import *          # noqa
from details import D

N, Z = E.N, E.Z
SANDST, SANDDK, SANDLT, RUNE, RIMR, RIMDK, PORT1, PORT2, PORT3, AUTUMN, AUTDK, BOUL, BOULLT, BOULDK = range(81, 95)
E.PAL.update({
    SANDST: [(214, 192, 142), (204, 182, 134), (222, 200, 150)],
    SANDLT: [(232, 214, 166), (226, 206, 158), (238, 220, 174)],
    SANDDK: [(176, 154, 112), (168, 146, 106), (184, 162, 118)],
    RUNE:   [(132, 112, 82), (124, 104, 76), (140, 120, 88)],
    RIMR:   [(156, 86, 56), (146, 78, 52), (164, 94, 60)],
    RIMDK:  [(118, 62, 42), (110, 58, 40), (126, 68, 46)],
    PORT1:  [(110, 220, 255), (130, 230, 255), (96, 206, 250)],
    PORT2:  [(70, 150, 240), (80, 160, 246), (62, 140, 232)],
    PORT3:  [(150, 110, 240), (160, 122, 246), (140, 100, 232)],
    AUTUMN: [(232, 176, 70), (222, 164, 60), (240, 190, 90)],
    AUTDK:  [(196, 128, 50), (184, 118, 44), (206, 140, 58)],
})
E.PAL.update({BOUL: E.PAL[SANDST], BOULLT: E.PAL[SANDLT], BOULDK: [(160, 136, 98), (150, 128, 92), (168, 144, 104)]})
E.ROCKY += [BOUL, BOULLT, BOULDK]


def build(active):
    G = np.zeros((N, N, Z), np.int16); A = np.ones((N, N, Z), np.float32)
    d = D(G, 7); rng = np.random.default_rng(11)
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    cx, cy = 38.0, 37.0
    th = np.arctan2(ys - cy, xs - cx)
    r = 32 + 1.3 * np.sin(3 * th + .5) + 0.8 * np.sin(5 * th + 1.3) + 0.5 * np.sin(8 * th)
    isl = np.hypot(xs - cx, ys - cy) < r
    noise = E.value_noise(N, 7, 31)
    G[:, :, 6][isl] = EARTH
    G[:, :, 7][isl] = np.where(noise < 0.22, DIRT, GRASS)[isl]

    # ---------------- the ring (stands in the x-z plane, front towards +y) ----------------
    RX, RY0, RY1, RZ, RO, RI = 38.0, 30, 36, 26.0, 18.5, 11.0
    for x in range(N):
        for z in range(8, Z):
            dx, dz = x + .5 - RX, z + .5 - RZ
            rr = math.hypot(dx, dz)
            if not (RI <= rr <= RO):
                continue
            ang = math.degrees(math.atan2(dz, dx)) % 360
            # the break at the upper left (with jagged ends) + a crack
            jag = 4 * math.sin(rr * 1.7) + 2 * math.sin(rr * 3.1)
            if 104 + jag < ang < 132 + jag * 0.8:
                continue
            band = (RI + 2.4 <= rr <= RO - 1.6)
            seam = (ang % 30) < 2.2 or (ang % 30) > 28.8
            for y in range(RY0, RY1 + 1):
                face = y in (RY0, RY1)
                if rr < RI + 1.4:
                    m = RIMDK if face else RIMR                    # terracotta inner lining
                elif face and band:
                    m = None                                       # recessed carved band
                elif rr > RO - 1.0 and face:
                    m = SANDLT
                else:
                    m = SANDST
                if m is None:
                    continue
                if seam and rr >= RI + 1.4 and m != None:
                    m = SANDDK
                G[x, y, z] = m
            # carved band: one voxel deeper, with diamond runes in the middle of every block
            if band:
                local = (ang % 30) - 15                            # -15..15 deg inside the block
                arc = local * math.pi / 180 * ((RI + RO) / 2)
                rad = rr - (RI + RO) / 2
                diamond = abs(arc) / 2.6 + abs(rad) / 1.7 < 1.0
                inner = abs(arc) / 1.2 + abs(rad) / 0.75 < 1.0
                for y in (RY0, RY1):
                    if diamond and not inner:
                        G[x, y, z] = RUNE
                    elif inner:
                        G[x, y, z] = SANDST
                yy = RY0 + 1, RY1 - 1
                for y in yy:
                    G[x, y, z] = SANDDK if not seam else RUNE
    # a broken-off piece lying beside the mound + small chips
    for (x, y, z, rx, ry, rz) in ((16, 44, 9.5, 3.4, 2.2, 1.6), (58, 46, 9.0, 2.4, 1.8, 1.2), (20, 50, 8.6, 1.4, 1.2, 0.9)):
        d.ell((x + .5, y + .5, z), (rx, ry, rz), lambda X, Y, Z_: SANDDK if Z_ < 8.6 else (RUNE if (X + Z_) % 4 == 0 else SANDST))

    # ---------------- rubble mound around the base ----------------
    stones = []
    for k in range(95):
        a = rng.uniform(0, 2 * math.pi); rad = rng.uniform(0, 1) ** 0.6
        x = RX + math.cos(a) * rad * 22; y = 34 + math.sin(a) * rad * 11
        if abs(x - RX) < 6.5 and y > 36.5:                           # keep the stairway clear
            continue
        top = 8.5 + (1 - rad) ** 0.8 * 9
        rs = rng.uniform(2.6, 4.2)
        stones.append((x, y, top, rs))
    stones.sort(key=lambda s: s[2])
    SID = np.zeros(G.shape, np.int32)
    for k, (x, y, top, rs) in enumerate(stones, 1):
        zc = top - rs * 0.4
        rx, ry, rz = rs, rs * 0.85, rs * 0.75
        for X in range(int(x - rx) - 1, int(x + rx) + 2):
            for Y in range(int(y - ry) - 1, int(y + ry) + 2):
                for Zz in range(max(8, int(zc - rz) - 1), min(22, int(zc + rz) + 2)):
                    if 0 <= X < N and 0 <= Y < N and G[X, Y, Zz] == 0 and SID[X, Y, Zz] == 0:
                        if ((X + .5 - x) / rx) ** 2 + ((Y + .5 - y) / ry) ** 2 + ((Zz + .5 - zc) / rz) ** 2 < 1:
                            SID[X, Y, Zz] = k
    lite = {k: (BOULLT if rng.random() < 0.45 else BOUL) for k in range(1, len(stones) + 1)}
    for X, Y, Zz in np.argwhere(SID > 0):
        k = SID[X, Y, Zz]; zc = stones[k - 1][2] - stones[k - 1][3] * 0.4
        crev = False
        for dx_, dy_, dz_ in ((1, 0, 0), (0, 1, 0), (0, 0, 1)):
            q = (min(X + dx_, N - 1), min(Y + dy_, N - 1), min(Zz + dz_, Z - 1))
            if SID[q] and SID[q] != k:
                crev = True
        G[X, Y, Zz] = BOULDK if crev or Zz < zc - 0.8 else lite[k]
    # fill under the mound so nothing hangs
    for x in range(N):
        for y in range(N):
            col = G[x, y, 8:16]
            nz = np.nonzero(col)[0]
            if len(nz):
                for z in range(8, 8 + nz.max()):
                    if G[x, y, z] == 0 and z < 8 + nz.max() - 1:
                        G[x, y, z] = BOULDK
    # ---------------- stairs up to the ring ----------------
    for i in range(5):
        y0 = 44 - i * 2
        d.fill(32, 44, 37, y0 + 2, 8, 8 + i, SANDST)
        d.fill(32, 44, y0 + 2, y0 + 2, 8 + i, 8 + i, SANDLT)               # lit step nose
    d.fill(32, 44, 31, 37, 8, 14, SANDST)                          # landing in the ring
    for x in (31, 45):                                             # cheek stones
        for i in range(5):
            d.fill(x, x, 37, 46 - i * 2, 8, 8 + i + 1, SANDDK)
    # moss and grass in the cracks
    for x in range(N):
        for y in range(N):
            for z in range(9, 26):
                if G[x, y, z] in (BOUL, BOULLT) and G[x, y, z + 1] == 0 and rng.random() < 0.05:
                    G[x, y, z] = MOSS
                    if rng.random() < 0.3:
                        G[x, y, z + 1] = TUFT
    for (x, z) in ((25, 18), (24, 20), (52, 15), (53, 17), (51, 31)):   # ivy on the ring
        for y in (RY1 + 1,):
            for k in range(3):
                if G[x, y - 1, z - k] and G[x, y, z - k] == 0:
                    G[x, y, z - k] = VINE

    # ---------------- inside the ring ----------------
    if active:
        for x in range(N):
            for z in range(8, Z):
                dx, dz = x + .5 - RX, z + .5 - RZ
                rr = math.hypot(dx, dz)
                if rr < RI - 0.2 and G[x, 33, z] == 0 and G[x, 34, z] == 0 and z > 14:
                    sw = (math.atan2(dz, dx) * 3 + rr * 0.75) % (2 * math.pi)
                    m = PORT1 if rr < 2.5 or sw < 1.2 else (PORT2 if sw < 3.8 else PORT3)
                    G[x, 33, z] = m; G[x, 34, z] = m
        for (x, y, z) in ((30, 39, 20), (46, 38, 27), (36, 40, 33), (43, 40, 16)):   # floating sparks
            d.put(x, y, z, PORT1)
    else:
        d.put(39, 33, 26, GLOW); d.put(39, 33, 27, GLOW)            # the small floating orb from the reference

    # ---------------- surroundings ----------------
    for (x, y, rad) in ((10, 26, 2.6), (64, 30, 2.2), (14, 58, 2.0), (62, 56, 2.4)):
        d.bush(x, y, rad)
    # small autumn tree at the back left
    tx, ty = 12, 18
    G[tx, ty, 8:16] = BARK
    for (zz, rad) in ((15, 4.6), (19, 4.0), (22.5, 2.8), (25, 1.6)):
        d.ell((tx + .5, ty + .5, zz), (rad, rad, 2.4), lambda X, Y, Z_, zz=zz: AUTUMN if Z_ >= zz - 0.5 else AUTDK)
    for (x, y) in ((54, 62), (24, 64), (60, 20), (8, 44)):
        d.flowers(x, y, 6, 3)
    for (x, y) in ((50, 54), (26, 56)):                             # dead twigs
        d.line((x + .5, y + .5, 8), (x + 1.5, y + .5, 12), BARK, 0.4)
        d.line((x + 1.2, y + .5, 10.5), (x + 2.6, y + .5, 12.5), BARK, 0.4)
    for y in range(47, 62):                                         # trodden path to the stairs
        w = 4.0 + 0.6 * math.sin(y * 0.6)
        for x in range(int(RX - w), int(RX + w) + 1):
            if isl[x, y] and G[x, y, 8] == 0:
                G[x, y, 7] = PEBBLE if rng.random() < 0.1 else DIRT
    for x in range(N):
        for y in range(N):
            if isl[x, y] and G[x, y, 7] == GRASS and G[x, y, 8] == 0 and rng.random() < 0.07:
                G[x, y, 8] = TUFT
    return G, A


if __name__ == "__main__":
    BG = (96, 140, 70, 255)
    out = {}
    for active in (False, True):
        E.GLOWCOL = [120, 200, 255] if active else [255, 200, 110]
        G, A = build(active)
        out[active] = [E.render(*E.rotate(G, A, k)) for k in range(4)]
    Fr = np.stack(out[False] + out[True]); a = Fr[..., 3].max(0) > 0
    ys, xs = np.where(a); Fr = Fr[:, ys.min() - 2:ys.max() + 3, xs.min() - 2:xs.max() + 3]
    np.save('portal_views.npy', Fr)
    h, w = Fr.shape[1:3]
    big = Image.new('RGBA', (w * 2, h), BG)
    big.alpha_composite(Image.fromarray(Fr[0])); big.alpha_composite(Image.fromarray(Fr[4]), (w, 0))
    big.resize((w * 6, h * 3), Image.NEAREST).save('portal_akcept_x3.png')
    grid = Image.new('RGBA', (w * 4, h * 2), BG)
    for k in range(8):
        grid.alpha_composite(Image.fromarray(Fr[k]), ((k % 4) * w, (k // 4) * h))
    grid.save('portal_4_widoki.png')
    print('size', w, h)
