"""Three assets in the same voxel style: small camp (tent, horse, campfire), windmill with a wheat field, pumpkin field."""
import math, sys
import numpy as np
from PIL import Image
import engine as E
from engine import *          # noqa
from details import D

N, Z = E.N, E.Z


def island(G, cx, cy, rad, seed, grass_noise=0.33):
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    th = np.arctan2(ys - cy, xs - cx)
    r = rad + 1.0 * np.sin(3 * th + seed) + 0.7 * np.sin(5 * th + 2 * seed) + 0.4 * np.sin(8 * th)
    isl = np.hypot(xs - cx, ys - cy) < r
    noise = E.value_noise(N, 7, int(seed * 10))
    G[:, :, 6][isl] = EARTH
    G[:, :, 7][isl] = np.where(noise < grass_noise, DIRT, GRASS)[isl]
    return isl, xs, ys


def scatter(G, isl, rng, p=0.07):
    for x in range(N):
        for y in range(N):
            if isl[x, y] and G[x, y, 7] == GRASS and G[x, y, 8] == 0 and rng.random() < p:
                G[x, y, 8] = TUFT


def campfire(d, FX, FY, small=True):
    rr = 2.4 if small else 3.2
    for a in range(10):
        t = a * 2 * math.pi / 10
        d.ell((FX + .5 + rr * math.cos(t), FY + .5 + rr * math.sin(t), 8.4), (0.9, 0.9, 0.75), STONE if a % 3 else PEBBLE)
    d.fill(FX - 1, FX + 1, FY - 1, FY + 1, 8, 8, COAL); d.put(FX, FY, 8, EMBER)
    d.line((FX - 1.5, FY + .5, 8.8), (FX + 2.5, FY + .5, 9.4), BARK, 0.6)
    d.line((FX + .5, FY - 1.5, 9.4), (FX + .5, FY + 2.5, 8.8), BARK, 0.6)
    for (x, y, z, m) in [(FX, FY, 10, GLOW), (FX, FY, 11, FLAME), (FX + 1, FY, 10, FLAME), (FX, FY + 1, 10, FLAME), (FX, FY, 12, FLAME),
                         (FX + 1, FY - 1, 14, FLAME), (FX - 1, FY, 16, FLAME)]:
        d.put(x, y, z, m)


def horse(d, x0, y0, facing=1):
    """horse standing along x (head at +x when facing=1); x0,y0 = body centre"""
    f = facing
    d.ell((x0 + .5, y0 + .5, 14.0), (5.0, 2.3, 2.6), HORSE)                           # barrel
    d.ell((x0 + .5 + f * 3.6, y0 + .5, 14.6), (2.2, 2.2, 2.6), HORSE)                 # chest
    d.ell((x0 + .5 - f * 3.8, y0 + .5, 14.4), (2.2, 2.3, 2.5), HORSE)                 # hindquarters
    d.line((x0 + .5 + f * 4.5, y0 + .5, 15.5), (x0 + .5 + f * 6.8, y0 + .5, 19.5), HORSE, 1.3)   # neck
    d.ell((x0 + .5 + f * 8.0, y0 + .5, 19.6), (2.4, 1.1, 1.3), HORSE)                 # head
    d.ell((x0 + .5 + f * 9.6, y0 + .5, 19.0), (1.0, 1.0, 1.0), MANE)                  # muzzle
    for dy in (-0.7, 0.7):
        d.put(int(x0 + f * 6.6), int(y0 + .5 + dy), 21, HORSE)                       # ears
        d.put(int(x0 + f * 8.0), int(y0 + .5 + dy * 1.6), 20, COAL)                  # eyes
    d.line((x0 + .5 + f * 3.8, y0 + .5, 18.0), (x0 + .5 + f * 6.6, y0 + .5, 21.2), MANE, 0.8)   # mane
    d.line((x0 + .5 - f * 5.8, y0 + .5, 15.5), (x0 + .5 - f * 7.0, y0 + .5, 10.5), MANE, 0.8)   # tail
    d.put(int(x0 - f * 7), y0, 10, MANE)
    for lx in (x0 + f * 3.4, x0 - f * 3.6):
        for ly in (y0 - 1.0, y0 + 1.0):
            d.line((lx + .5, ly + .5, 12.5), (lx + .5, ly + .5, 8.6), HORSE, 0.6)
            d.put(int(lx), int(ly), 8, MANE)                                           # hooves
    d.ell((x0 + .5 + f * 0.6, y0 + .5, 16.4), (2.2, 2.6, 0.8), LEATHER)               # saddle
    d.fill(int(x0 - 1), int(x0 + 2), y0 - 2, y0 + 2, 15, 15, BLUEP)                    # saddle blanket
    d.put(int(x0 + f * 1.4), y0, 17, LEATHER)                                         # pommel
    d.fill(int(x0 - 2), int(x0 - 1), y0 + 2, y0 + 2, 13, 14, LEATHER)                  # saddlebag
    d.line((x0 + .5 + f * 8.6, y0 + .5, 19.5), (x0 + .5 + f * 5.0, y0 + .5, 17.0), LEATHER, 0.5)  # reins


# ======================================================================== small camp
def small_camp():
    G = np.zeros((N, N, Z), np.int16); A = np.ones((N, N, Z), np.float32)
    d = D(G, 3); rng = np.random.default_rng(5)
    cx, cy = 38, 38
    isl, xs, ys = island(G, cx, cy, 17, 1.3, 0.3)
    G[:, :, 7][isl & (np.hypot(xs - 40, ys - 42) < 6)] = DIRT
    # tent (wall tent, ridge along x, open end towards +x)
    TY, TX0, TX1 = 33, 25, 34
    for x in range(TX0, TX1 + 1):
        for y in range(TY - 5, TY + 6):
            dy = abs(y + .5 - (TY + .5)); ztop = int(18 - dy)
            for z in range(8, ztop + 1):
                if z == ztop or x == TX0 or dy >= 4.5:
                    m = CANVAS
                    if z == ztop and (x * 5 + y * 3) % 11 == 0 and 0.5 < dy < 4:
                        m = (PAPER, LEATHER)[(x + y) % 2]
                    d.put(x, y, z, m)
    for y in range(TY - 5, TY + 6):
        dy = abs(y + .5 - (TY + .5))
        if dy > 2.5:
            for z in range(8, int(18 - dy) + 1):
                d.put(TX1, y, z, CANVAS)
    A[TX0 + 1:TX1 + 1, TY - 4:TY + 5, 8:18] = 0.32
    d.fill(TX0 - 1, TX1 + 1, TY, TY, 19, 19, WOOD); G[TX0 - 1, TY, 8:19] = WOOD; G[TX1 + 1, TY, 8:19] = WOOD
    d.fill(TX0 + 2, TX1 - 2, TY - 2, TY + 1, 8, 8, BLUEP)
    # campfire + log seat + pot
    campfire(d, 41, 43)
    d.line((36.5, 46.5, 9.0), (36.5, 41.5, 9.0), BARK, 1.1)
    d.ell((44.5, 46.5, 8.8), (1.0, 1.0, 0.9), IRON); d.put(44, 46, 9, IRON)
    # horse tethered to a post
    horse(d, 44, 28, facing=1)
    G[54, 28, 8:15] = WOOD; d.line((53.5, 28.5, 13.5), (52.6, 28.5, 18.5), ROPE, 0.5)
    d.fill(47, 49, 31, 32, 8, 8, STRAW); d.put(48, 31, 9, STRAW)                       # some hay
    d.bucket(50, 25, WATER)
    # props + a tree
    d.sack(32, 42); d.fill(29, 31, 40, 41, 8, 9, LEATHER)                              # saddle on the ground? no: saddlebags
    for k in range(2):
        d.fill(30 + k, 31 + k, 46, 49, 8 + k, 8 + k, BARK)
    for z in range(8, 19):
        d.ell((26.5, 25.5, z + .5), (1.3, 1.3, 0.55), BARK)
    for (c, rr) in (((26.5, 25.5, 22), 5.0), ((29, 24, 20), 3.8), ((24, 27, 20), 3.6), ((26, 23, 25), 3.2)):
        d.ell(c, (rr, rr, rr * 0.75), lambda X, Y, Z_, c=c: LEAF if Z_ > c[2] - 1 else LEAFDK)
    for (x, y, rr) in ((50, 48, 1.6), (24, 44, 1.6), (52, 36, 1.4)):
        d.bush(x, y, rr)
    d.flowers(30, 50, 6, 3); d.flowers(50, 40, 5, 2)
    scatter(G, isl, rng)
    return G, A


# ======================================================================== windmill + wheat
def windmill():
    G = np.zeros((N, N, Z), np.int16); A = np.ones((N, N, Z), np.float32)
    d = D(G, 7); rng = np.random.default_rng(9)
    cx, cy = 38, 38
    isl, xs, ys = island(G, cx, cy, 33, 0.7, 0.25)
    # wheat field: everything in front/right of the mill, in strips separated by dirt furrows
    field = isl & (xs + ys > 60) & (np.hypot(xs - 22, ys - 20) > 14)
    path = (np.abs(ys - 30) < 1.6) | (np.abs(xs - 34) < 1.6)
    hv = E.hash3(np.floor(xs).astype(int), np.floor(ys).astype(int), np.zeros_like(xs, int))
    for x in range(N):
        for y in range(N):
            if not field[x, y] or path[x, y]:
                continue
            G[x, y, 7] = DIRT
            if (y % 5) == 0 or (x % 10) == 0:
                continue                                                         # furrows between strips
            if np.hypot(x - 38, y - 38) > 30 or rng.random() < 0.22:
                continue                                                         # gaps between stalks
            h = 2 + int(hv[x, y] * 1.8)
            for z in range(8, 8 + h):
                G[x, y, z] = WHEAT
            G[x, y, 8 + h] = WHEATHD if hv[x, y] > 0.2 else WHEAT
    G[:, :, 7][isl & path] = DIRT
    # stone tower windmill
    MX, MY = 21, 19
    for z in range(8, 32):
        rad = 6.2 - (z - 8) * 0.07
        for x in range(MX - 8, MX + 9):
            for y in range(MY - 8, MY + 9):
                dd = math.hypot(x + .5 - MX, y + .5 - MY)
                if dd <= rad:
                    G[x, y, z] = (STONE if z < 18 else PLASTER) if dd > rad - 1.2 else 0
    for z in range(32, 41):                                                       # conical thatched cap
        rad = 6.8 - (z - 32) * 0.8
        d.ell((MX + .5, MY + .5, z + .5), (max(rad, 0.6), max(rad, 0.6), 0.55), THATCH)
    d.put(MX, MY, 41, WOOD); d.put(MX, MY, 42, WOOD)
    for z in (18, 31):                                                            # wooden rings
        for a in range(48):
            t = a * 2 * math.pi / 48
            rad = 6.2 - (z - 8) * 0.07 + 0.2
            d.put(int(MX + .5 + rad * math.cos(t)), int(MY + .5 + rad * math.sin(t)), z, WOOD)
    d.fill(MX - 1, MX + 1, MY + 5, MY + 6, 8, 13, 0); d.fill(MX - 2, MX + 2, MY + 6, MY + 6, 14, 14, WOOD)   # door
    d.fill(MX - 2, MX - 2, MY + 6, MY + 6, 8, 13, WOOD); d.fill(MX + 2, MX + 2, MY + 6, MY + 6, 8, 13, WOOD)
    for (dx, z) in ((-3, 22), (3, 26)):
        d.fill(MX + dx, MX + dx + 1, MY + 5, MY + 6, z, z + 1, OCULUS)
    d.fill(MX + 5, MX + 6, MY - 1, MY, 22, 23, OCULUS)
    d.fill(MX - 3, MX + 3, MY + 7, MY + 9, 8, 8, PLINTH)                         # step
    # sails on the +y side, X-shaped, lattice + canvas
    hub = np.array([MX + .5, MY + 8.0, 31.0])
    d.fill(MX, MX + 1, MY + 5, MY + 8, 30, 31, WOOD)
    d.ell(hub, (1.3, 1.0, 1.3), WOOD)
    for k in range(4):
        a = math.radians(45 + 90 * k)
        u = np.array([math.cos(a), 0, math.sin(a)]); v = np.array([-math.sin(a), 0, math.cos(a)])
        d.line(hub, hub + u * 17, WOOD, 0.6)
        for t in np.arange(3.0, 17.0, 0.5):
            for w in np.arange(0.5, 3.6, 0.5):
                p = hub + u * t + v * w + np.array([0, 0.4, 0])
                lattice = (int(t * 2) % 4 == 0) or w > 3.2
                d.put(int(p[0]), int(p[1]), int(p[2]), WOOD if lattice else CANVAS)
    # sacks of flour, a cart, a haystack, a scarecrow, a well-bucket and fences
    for (x, y) in ((27, 27), (28, 25), (26, 29)):
        d.sack(x, y)
    for (x, y) in ((13, 27), (15, 28)):
        d.sack(x, y)
    d.fill(10, 17, 30, 34, 10, 10, PLANK); d.fill(10, 17, 30, 30, 11, 12, PLANK); d.fill(10, 17, 34, 34, 11, 12, PLANK)
    d.fill(10, 10, 30, 34, 11, 12, PLANK); d.fill(17, 17, 30, 34, 11, 12, PLANK)
    for (x, y) in ((11, 29), (16, 29), (11, 35), (16, 35)):
        for xx in range(x - 3, x + 4):
            for zz in range(6, 13):
                dd = math.hypot(xx + .5 - (x + .5), zz + .5 - 9.6)
                if dd <= 2.2:
                    G[xx, y, zz] = IRON if dd > 1.5 else (PLANK if dd < 0.8 or abs(xx - x) < 1 or abs(zz + .5 - 9.6) < 0.6 else 0)
    for (x, y) in ((12, 32), (14, 31), (15, 33)):
        d.ell((x + .5, y + .5, 12.0), (1.3, 1.2, 1.3), CANVAS)
    d.line((17.5, 32.5, 10.5), (22.5, 32.5, 9.5), WOOD, 0.5)
    d.ell((8.5, 18.5, 11.0), (3.6, 3.6, 4.0), STRAW); d.ell((8.5, 18.5, 15.0), (2.4, 2.4, 1.8), STRAW)   # haystack
    d.put(8, 18, 17, WOOD)
    # scarecrow in the field
    SX, SY = 54, 50
    G[SX, SY, 8:20] = WOOD; d.fill(SX - 4, SX + 4, SY, SY, 17, 17, WOOD)
    d.fill(SX - 1, SX + 1, SY, SY, 13, 17, LEATHER); d.fill(SX - 3, SX + 3, SY, SY, 16, 16, BLUEP)
    d.ell((SX + .5, SY + .5, 19.5), (1.3, 1.3, 1.3), STRAW); d.fill(SX - 2, SX + 2, SY - 1, SY + 1, 21, 21, WICKER)
    d.put(SX, SY, 22, WICKER); d.put(SX - 4, SY, 16, STRAW); d.put(SX + 4, SY, 16, STRAW)
    d.fence([(6, 40), (6, 54), (16, 66)])
    d.fence([(40, 6), (56, 10), (66, 20)])
    for (x, y, rr) in ((32, 8, 2.0), (8, 44, 1.8), (26, 66, 1.8)):
        d.bush(x, y, rr)
    for (x, y) in ((10, 40), (30, 6), (14, 10)):
        d.flowers(x, y, 8, 3)
    # crows
    for (x, y, z) in ((50, 56, 26), (58, 44, 30)):
        d.put(x, y, z, COAL); d.put(x - 1, y, z + 1, COAL); d.put(x + 1, y, z + 1, COAL)
    d.put(SX + 4, SY, 18, COAL)
    scatter(G, isl, rng, 0.06)
    return G, A


# ======================================================================== pumpkin field
def pumpkins():
    G = np.zeros((N, N, Z), np.int16); A = np.ones((N, N, Z), np.float32)
    d = D(G, 17); rng = np.random.default_rng(19)
    cx, cy = 38, 38
    isl, xs, ys = island(G, cx, cy, 20, 2.1, 0.2)
    bed = isl & (np.hypot(xs - 38, ys - 39) < 15)
    for x in range(N):
        for y in range(N):
            if bed[x, y]:
                G[x, y, 7] = DIRT if (y % 5) else EARTH                              # furrows
    # vines along the beds
    for y in range(26, 52):
        if y % 5 in (1, 2, 3):
            for x in range(25, 52):
                if bed[x, y] and rng.random() < 0.75:
                    d.put(x, y, 8, VINE if rng.random() < 0.6 else BUSH)
                    if rng.random() < 0.25:
                        d.put(x, y, 9, BUSH)
    for (x, y) in [(x, y) for y in range(27, 52, 5) for x in range(26, 52, 3)]:
        if bed[x, y] and rng.random() < 0.6:
            d.ell((x + .5, y + .5, 9.0), (1.8, 1.6, 0.8), lambda X, Y, Z_: BUSH if (X + Y) % 3 else VINE, only_empty=True)
    # pumpkins
    placed = 0
    for y in range(28, 52, 5):
        for x in range(26, 52, 4):
            if not bed[x, y] or rng.random() < 0.3:
                continue
            if rng.random() < 0.35:
                continue
            ox = x + int(rng.integers(-1, 2)); s = rng.uniform(1.05, 1.8)
            d.ell((ox + .5, y + .5, 8.0 + s * 0.8), (s * 1.15, s, s * 0.85), PUMPK)
            d.put(ox, y, int(8.0 + s * 1.65) + 1, WOOD)
            placed += 1
    d.ell((44.5, 44.5, 10.2), (3.0, 2.7, 2.4), PUMPK); d.fill(44, 44, 44, 44, 12, 13, WOOD)   # a prize-winning giant
    # fence, wheelbarrow with pumpkins, straw bales, sign, scarecrow with a pumpkin head
    d.fence([(22, 24), (22, 54), (36, 56)], 11)
    d.fence([(28, 22), (52, 22), (56, 30)], 11)
    d.fill(52, 57, 50, 53, 9, 10, PLANK); d.fill(52, 57, 50, 50, 11, 11, PLANK); d.fill(52, 57, 53, 53, 11, 11, PLANK)
    d.line((51.5, 51.5, 9.5), (51.5, 51.5, 8.5), IRON, 0.6); d.line((57.5, 50.5, 10.5), (60.5, 49.5, 12.5), WOOD, 0.5)
    d.line((57.5, 53.5, 10.5), (60.5, 54.5, 12.5), WOOD, 0.5)
    for (x, y, s) in ((53.5, 51.5, 1.4), (55.8, 52.0, 1.5), (54.8, 51.0, 1.1)):
        d.ell((x, y, 11.6 + s * 0.6), (s, s, s * 0.8), PUMPK)
    for (x, y, z) in ((18, 36, 8), (18, 39, 8), (18, 37, 10)):
        d.fill(x, x + 3, y, y + 1, z, z + 1, STRAW); d.put(x + 1, y, z, ROPE)
    d.fill(22, 22, 56, 56, 8, 13, WOOD); d.fill(21, 24, 57, 57, 11, 13, PLANK); d.put(22, 58, 12, PUMPK); d.put(23, 58, 12, PUMPK)
    SX, SY = 50, 30
    G[SX, SY, 8:19] = WOOD; d.fill(SX - 4, SX + 4, SY, SY, 16, 16, WOOD)
    d.fill(SX - 1, SX + 1, SY, SY, 12, 16, LEATHER); d.fill(SX - 3, SX + 3, SY, SY, 15, 15, CANVAS)
    d.ell((SX + .5, SY + .5, 19.5), (1.6, 1.6, 1.4), PUMPK); d.put(SX, SY + 1, 20, COAL); d.put(SX, SY + 1, 19, COAL)   # jack-o-head
    d.put(SX, SY, 21, WOOD); d.put(SX + 1, SY + 1, 19, GLOW)
    for (x, y, rr) in ((26, 58, 1.8), (58, 36, 1.8), (30, 20, 1.6)):
        d.bush(x, y, rr)
    d.flowers(56, 44, 6, 2); d.flowers(24, 30, 5, 2)
    scatter(G, isl, rng, 0.08)
    return G, A


def render(name, fn):
    BG = (75, 85, 102, 255)
    G, A = fn()
    imgs = [E.render(*E.rotate(G, A, k)) for k in range(4)]
    Fr = np.stack(imgs); a = Fr[..., 3].max(0) > 0
    ys, xs = np.where(a); Fr = Fr[:, ys.min() - 2:ys.max() + 3, xs.min() - 2:xs.max() + 3]
    np.save(f'{name}_views.npy', Fr)
    h, w = Fr.shape[1:3]
    big = Image.new('RGBA', (w, h), BG); big.alpha_composite(Image.fromarray(Fr[0]))
    big.resize((w * 3, h * 3), Image.NEAREST).save(f'{name}_akcept_x3.png')
    row = Image.new('RGBA', (w * 4, h), BG)
    for k in range(4):
        row.alpha_composite(Image.fromarray(Fr[k]), (k * w, 0))
    row.save(f'{name}_4_widoki.png')
    print(name, w, h, flush=True)


if __name__ == "__main__":
    which = sys.argv[1:] or ['maly_oboz', 'mlyn', 'pole_dyn']
    fns = {'maly_oboz': small_camp, 'mlyn': windmill, 'pole_dyn': pumpkins}
    for n in which:
        render(n, fns[n])
