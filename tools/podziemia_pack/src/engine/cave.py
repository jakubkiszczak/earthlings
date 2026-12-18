"""Cave entrance in a rocky, grassy hill - same voxel engine/style as the other map objects."""
import math
import numpy as np
from PIL import Image
import engine as E
from engine import *          # noqa
from details import D

N, Z = E.N, E.Z


def build():
    G = np.zeros((N, N, Z), np.int16); A = np.ones((N, N, Z), np.float32)
    d = D(G, 51); rng = np.random.default_rng(23)
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    cx, cy = 38.0, 38.0
    th = np.arctan2(ys - cy, xs - cx)
    r = 31 + 1.2 * np.sin(3 * th + .8) + 0.8 * np.sin(5 * th + .3) + 0.5 * np.sin(9 * th)
    isl = np.hypot(xs - cx, ys - cy) < r
    noise = E.value_noise(N, 7, 61)
    G[:, :, 6][isl] = EARTH
    G[:, :, 7][isl] = np.where(noise < 0.3, DIRT, GRASS)[isl]

    # ---------------- rocky hill (height field of blobs), mostly at the back ----------------
    hmap = np.zeros((N, N))
    for (bx, by, rad, hh) in ((30, 24, 17, 26), (44, 22, 13, 19), (20, 34, 10, 14), (42, 33, 9, 12), (24, 16, 10, 22)):
        hmap = np.maximum(hmap, hh * np.clip(1 - ((xs - bx) ** 2 + (ys - by) ** 2) / rad ** 2, 0, 1) ** 0.7)
    rough = E.value_noise(N, 12, 62) * 3.5
    hmap = np.where(hmap > 1.5, hmap + rough, 0)
    for x in range(N):
        for y in range(N):
            if not isl[x, y] or hmap[x, y] < 1.5:
                continue
            top = 8 + int(hmap[x, y])
            for z in range(8, top + 1):
                G[x, y, z] = ROCKDK if (z + x * 3 + y) % 7 == 0 else ROCK
            # grassy / mossy cap where the hill is not too steep
            gx = abs(hmap[min(x + 1, N - 1), y] - hmap[max(x - 1, 0), y]); gy = abs(hmap[x, min(y + 1, N - 1)] - hmap[x, max(y - 1, 0)])
            if gx + gy < 4.5:
                G[x, y, top] = GRASS if noise[x, y] > 0.35 else MOSS
                if rng.random() < 0.08:
                    G[x, y, top + 1] = TUFT
    # ---------------- the cave mouth: an arched tunnel into the hill (towards -y) ----------------
    CX, MW, MH = 30, 6.0, 12.0
    mouth_y = None
    for y in range(8, 50):
        for x in range(int(CX - MW - 1), int(CX + MW + 2)):
            for z in range(8, int(8 + MH) + 2):
                w = MW * (1 - 0.15 * max(0, (40 - y)) / 30)              # tunnel narrows a little inside
                if ((x + .5 - CX) / w) ** 2 + ((z - 7.5) / MH) ** 2 < 1:
                    if G[x, y, z] in (ROCK, ROCKDK, GRASS, MOSS, TUFT):
                        G[x, y, z] = 0
                        mouth_y = max(mouth_y or 0, y)
                        depth = 44 - y
                        A[x, y, z] = 0.6 if depth < 3 else 0.42 if depth < 7 else 0.26 if depth < 12 else 0.12 if depth < 18 else 0.05
    my = mouth_y or 40
    # tunnel floor: rubble, a few puddles
    for y in range(12, my + 1):
        for x in range(int(CX - MW), int(CX + MW) + 1):
            if G[x, y, 8] == 0 and G[x, y, 7] != 0:
                G[x, y, 7] = DIRT if rng.random() < 0.7 else PEBBLE
    # stalactites hanging from the arch + vines over the mouth
    for x in range(int(CX - MW) + 1, int(CX + MW)):
        for y in range(my - 3, my + 1):
            ztop = None
            for z in range(8, Z - 1):
                if G[x, y, z] == 0 and G[x, y, z + 1] in (ROCK, ROCKDK):
                    ztop = z
            if ztop and ztop > 12 and rng.random() < 0.35:
                for k in range(int(rng.integers(1, 3))):
                    G[x, y, ztop - k] = ROCKDK
    for x in range(int(CX - MW) - 1, int(CX + MW) + 2):
        y = my + 1
        for z in range(Z - 2, 8, -1):
            if G[x, y - 1, z] in (ROCK, ROCKDK, GRASS, MOSS) and G[x, y, z] == 0:
                if rng.random() < 0.45:
                    for k in range(int(rng.integers(2, 6))):
                        if G[x, y, z - k] == 0 and z - k > 9:
                            G[x, y, z - k] = VINE if k % 2 == 0 else BUSH
                break
    # glowing eyes deep inside
    d.put(29, 18, 12, GLOW); d.put(31, 18, 12, GLOW)
    # crystals growing on the walls at the entrance
    for (x, y, z, h) in ((23, my - 2, 9, 3), (24, my - 1, 9, 2), (36, my - 3, 9, 4), (37, my - 1, 9, 2), (35, my - 6, 10, 2)):
        for k in range(h):
            d.put(x, y, z + k, CRYST)
    # ---------------- outside the mouth ----------------
    for (tx, ty) in ((CX - 8, my + 3), (CX + 8, my + 3)):                    # torches on posts
        G[tx, ty, 8:16] = WOOD
        d.put(tx, ty, 16, IRON); d.put(tx, ty, 17, FLAME); d.put(tx, ty, 18, FLAME); d.put(tx, ty, 17, GLOW)
        d.put(tx, ty + 1, 16, IRON)
    for y in range(my + 1, my + 22):                                        # trodden path of flat stones
        w = 3.2 + 0.6 * math.sin(y * 0.7)
        for x in range(int(CX - w), int(CX + w) + 1):
            if isl[x, y] and G[x, y, 8] == 0:
                G[x, y, 7] = PEBBLE if rng.random() < 0.12 else DIRT
    for (x, y) in ((CX + 4, my + 6), (CX - 5, my + 9)):                     # skull and bones
        d.put(x, y, 8, PAPER); d.put(x + 1, y, 8, PAPER); d.put(x, y, 9, PAPER); d.put(x, y + 1, 8, COAL)
        d.line((x - 2.5, y + 2.5, 8.5), (x + .5, y + 3.5, 8.5), PAPER, 0.5)
    d.fill(CX + 10, CX + 10, my + 6, my + 6, 8, 14, WOOD)                    # warning sign
    d.fill(CX + 9, CX + 11, my + 6, my + 6, 12, 14, PLANK); d.put(CX + 10, my + 7, 13, BALR); d.put(CX + 10, my + 7, 12, BALR)
    d.fill(CX - 13, CX - 11, my + 2, my + 4, 8, 10, PLANK); d.put(CX - 12, my + 3, 11, ROPE)    # adventurer's crate + rope
    d.barrel(CX + 14, my + 1, 8, 3)
    d.fill(CX - 10, CX - 10, my + 7, my + 8, 8, 8, WOOD); d.put(CX - 10, my + 9, 8, IRON)       # abandoned pickaxe
    d.line((CX - 11.5, my + 6.5, 8.5), (CX - 9.5, my + 6.5, 9.5), STEELW, 0.5)
    # boulders, mushrooms, bushes, a couple of trees on the hill
    for (x, y, rr) in ((52, 44, 2.6), (12, 46, 2.2), (46, 54, 1.8), (16, 58, 1.6), (56, 32, 2.4)):
        d.ell((x + .5, y + .5, 8.4), (rr, rr * 0.9, rr * 0.8), lambda X, Y, Z_: MOSS if Z_ > 9 and (X + Y) % 3 == 0 else ROCK)
    for (x, y) in ((22, 44), (40, 46), (18, 50), (44, 41)):
        d.put(x, y, 8, PAPER); d.put(x, y, 9, FLOWR)
    for (x, y, rr) in ((8, 36, 2.0), (60, 48, 2.0), (36, 64, 1.8), (24, 64, 1.6), (62, 38, 1.8)):
        d.bush(x, y, rr)
    for (x, y) in ((50, 60, ), (14, 40), (58, 52), (30, 66)):
        d.flowers(x, y, 7, 3)
    for (tx, ty, h) in ((44, 20, 12), (24, 18, 10)):                        # pines on the hilltop
        base = 8 + int(hmap[tx, ty]) + 1
        G[tx, ty, base:base + h // 2] = BARK
        for (zz, rad) in ((base + 3, 4.2), (base + 6, 3.4), (base + 9, 2.4), (base + 11, 1.4)):
            d.ell((tx + .5, ty + .5, zz), (rad, rad, 2.0), lambda X, Y, Z_, zz=zz: PINE if Z_ >= zz - 1 else LEAFDK)
    for x in range(N):
        for y in range(N):
            if isl[x, y] and G[x, y, 7] == GRASS and G[x, y, 8] == 0 and rng.random() < 0.07:
                G[x, y, 8] = TUFT
    return G, A


if __name__ == "__main__":
    BG = (75, 85, 102, 255)
    G, A = build()
    imgs = [E.render(*E.rotate(G, A, k)) for k in range(4)]
    Fr = np.stack(imgs); a = Fr[..., 3].max(0) > 0
    ys, xs = np.where(a); Fr = Fr[:, ys.min() - 2:ys.max() + 3, xs.min() - 2:xs.max() + 3]
    np.save('jaskinia_views.npy', Fr)
    h, w = Fr.shape[1:3]
    big = Image.new('RGBA', (w, h), BG); big.alpha_composite(Image.fromarray(Fr[0]))
    big.resize((w * 3, h * 3), Image.NEAREST).save('jaskinia_akcept_x3.png')
    row = Image.new('RGBA', (w * 4, h), BG)
    for k in range(4):
        row.alpha_composite(Image.fromarray(Fr[k]), (k * w, 0))
    row.save('jaskinia_4_widoki.png')
    print('size', w, h)
