"""Sea harbour with a pier - isometric voxel pixel art, same engine/style as the workshop and the forge."""
import math
import numpy as np
from PIL import Image
import engine as E
from engine import *          # noqa: material ids
from details import D

N, Z = E.N, E.Z


def build():
    G = np.zeros((N, N, Z), np.int16)
    A = np.ones((N, N, Z), np.float32)
    d = D(G, 31)
    rng = np.random.default_rng(9)

    # ---------------- terrain: land (back) / beach / sea (front) ----------------
    xs, ys = np.meshgrid(np.arange(N) + .5, np.arange(N) + .5, indexing='ij')
    cx0, cy0 = 38.0, 38.0
    th = np.arctan2(ys - cy0, xs - cx0)
    r = 34 + 1.2 * np.sin(3 * th + .4) + 0.8 * np.sin(5 * th + 2.0) + 0.5 * np.sin(9 * th)
    isl = np.hypot(xs - cx0, ys - cy0) < r
    sh = xs + ys - 66 - 4 * np.sin(xs * 0.16) - 2.5 * np.sin(ys * 0.23 + 1)
    noise = E.value_noise(N, 8, 21)
    land, beach, sea = isl & (sh < -5), isl & (sh >= -5) & (sh < 2), isl & (sh >= 2)
    G[:, :, 3][isl] = EARTH; G[:, :, 4][isl] = EARTH
    G[:, :, 5][land | beach] = EARTH
    G[:, :, 6][land] = EARTH
    G[:, :, 7][land] = np.where(noise < 0.3, DIRT, GRASS)[land]
    hi_beach = beach & (sh < -1.5)
    G[:, :, 6][hi_beach] = SAND
    G[:, :, 5][beach & ~hi_beach] = SAND
    G[:, :, 4][sea] = SAND
    G[:, :, 5][sea] = np.where(sh > 13, DEEPW, WATER)[sea]
    foam = sea & (sh < 4.2) & (np.random.default_rng(2).random(sh.shape) < 0.75)
    G[:, :, 5][foam] = FOAM
    for (x, y, rr) in ((70, 46, 2.2), (60, 66, 1.8), (68, 54, 1.4), (30, 70, 1.6)):         # rocks in the sea
        if isl[x, y]:
            d.ell((x + .5, y + .5, 5.5), (rr, rr * 0.9, rr * 0.9), lambda X, Y, Z_: MOSS if Z_ > 6 and (X + Y) % 3 == 0 else STONE)

    # ---------------- stone quay ----------------
    d.fill(33, 49, 26, 35, 5, 7, STONE)
    d.fill(33, 49, 35, 35, 5, 7, PLINTH); d.fill(49, 49, 26, 35, 5, 7, PLINTH)
    for x in (34, 41, 48):                                                         # mooring bollards
        d.fill(x, x, 35, 35, 8, 9, IRON)
    d.fill(30, 33, 28, 33, 5, 6, STONE); d.fill(29, 30, 29, 32, 5, 5, STONE)       # steps down to the beach

    # ---------------- wooden pier on piles + T-head ----------------
    PX0, PX1, PY0, PY1 = 39, 43, 36, 64
    d.fill(PX0, PX1, PY0, PY1, 8, 8, PLANK)
    for y in range(PY0, PY1 + 1, 4):
        for x in (PX0, PX1):
            d.fill(x, x, y, y, 3, 7, WOOD)
        d.fill(PX0, PX1, y, y, 7, 7, WOOD)
    for x in (PX0, PX1):                                                           # railing on the left side only
        pass
    for y in range(PY0, PY1, 2):
        d.put(PX0, y, 9, WOOD if y % 4 == 0 else 0)
    d.fill(PX0, PX0, PY0, PY1 - 1, 10, 10, WOOD)
    for y in range(PY0, PY1, 4):
        d.fill(PX0, PX0, y, y, 9, 10, WOOD)
    TX0, TX1, TY0, TY1 = 31, 51, 64, 69
    d.fill(TX0, TX1, TY0, TY1, 8, 8, PLANK)
    for x in range(TX0, TX1 + 1, 4):
        for y in (TY0, TY1):
            d.fill(x, x, y, y, 3, 7, WOOD)
        d.fill(x, x, TY0, TY1, 7, 7, WOOD)
    for x in (TX0 + 2, TX1 - 1):
        d.fill(x, x, TY1, TY1, 9, 10, IRON)
    # beacon tower at the end of the pier
    BX = 47
    d.fill(BX, BX + 3, 65, 68, 9, 18, STONE)
    d.fill(BX, BX + 3, 65, 68, 19, 19, TRIM)
    d.fill(BX + 1, BX + 2, 66, 67, 20, 21, GLOW); d.put(BX + 1, 66, 22, FLAME); d.put(BX + 2, 67, 22, FLAME)
    for (x, y) in ((BX, 65), (BX + 3, 65), (BX, 68), (BX + 3, 68)):
        d.fill(x, x, y, y, 20, 22, IRON)
    d.fill(BX, BX + 3, 65, 68, 23, 23, IRON); d.fill(BX + 1, BX + 2, 66, 67, 24, 24, IRON)
    d.fill(BX, BX + 3, 68, 68, 12, 14, OCULUS)
    # treadwheel-less wooden crane on the T-head, swinging a crate over the ship
    d.fill(35, 36, 65, 66, 9, 27, WOOD)
    d.line((35.5, 65.5, 26.5), (30.5, 57.5, 30.5), WOOD, 0.7)                      # jib over the ship
    d.line((35.5, 66.5, 14.5), (35.5, 66.5, 25.5), WOOD, 0.5)
    d.line((30.5, 57.5, 30.5), (30.5, 57.5, 22.5), ROPE, 0.6)
    d.crate(29, 56, 19, 3)
    d.fill(37, 38, 67, 68, 9, 10, WOOD); d.line((37.5, 67.5, 10.5), (35.5, 65.5, 24.5), ROPE, 0.5)    # winch
    # lamp posts and cargo on the pier
    for y in (44, 56):
        d.lantern(PX1, y, 13, post=False); d.fill(PX1, PX1, y, y, 9, 12, WOOD)
    d.barrel(41, 48, 9, 3); d.crate(40, 52, 9, 2); d.crate(42, 66, 9, 3); d.crate(43, 66, 12, 2)
    d.sack(32, 67); d.sack(33, 65)

    # ---------------- moored cog (built in its own grid, then shifted left of the pier) ----------------
    Gs = np.zeros_like(G); ds = D(Gs, 5)
    SX, SY0, SY1 = 50.5, 40, 62
    L = SY1 - SY0
    for y in range(SY0, SY1 + 1):
        t = (y - SY0) / L
        w = 4.6 * math.sin(math.pi * min(1, max(0, 0.08 + t * 0.92))) ** 0.6
        keel = 5 + 2.5 * (abs(t - 0.5) * 2) ** 3
        top = 12 + (2 if t < 0.15 else 0) + (3 if t > 0.82 else 0)
        for x in range(int(SX - w - 1), int(SX + w + 2)):
            dx = abs(x + .5 - SX)
            if dx <= w:
                zbot = int(keel + (dx / max(w, 0.1)) ** 2 * 3)
                for z in range(max(zbot, 4), top + 1):
                    shell = dx > w - 1.1 or z == top
                    ds.put(x, y, z, HULL if shell else 0)
                if dx < w - 1:
                    ds.put(x, y, 10, PLANK)                                     # deck
    for z in (9, 11):                                                          # wale strakes
        for y in range(SY0 + 2, SY1 - 1):
            for x in range(int(SX - 6), int(SX + 7)):
                if Gs[x, y, z] == HULL and (Gs[x - 1, y, z] == 0 or Gs[x + 1, y, z] == 0):
                    Gs[x, y, z] = WOOD
    ds.fill(48, 53, SY1 - 4, SY1 - 1, 14, 15, HULL); ds.fill(48, 53, SY1 - 4, SY1 - 1, 16, 16, PLANK)   # stern castle
    ds.fill(49, 52, SY1 - 3, SY1 - 3, 14, 15, OCULUS)
    ds.fill(50, 51, 49, 50, 11, 34, WOOD)                                       # mast
    ds.fill(44, 57, 49, 49, 31, 31, WOOD)                                       # yard
    for x in range(44, 58):                                                    # furled sail on the yard
        bump = 1 if x % 3 == 0 else 0
        ds.put(x, 49, 30, CANVAS); ds.put(x, 48, 30 - bump, CANVAS); ds.put(x, 50, 30, CANVAS)
        if x in (46, 50, 55):
            ds.put(x, 48, 30, ROPE)
    ds.fill(50, 51, 49, 50, 35, 36, BALR); ds.fill(52, 55, 50, 50, 35, 36, BALR)  # pennant
    ds.fill(50, 51, 48, 51, 33, 33, WOOD)                                       # crow's nest
    ds.fill(49, 52, 48, 51, 32, 32, PLANK)
    ds.line((50.5, 49.5, 33.5), (50.5, SY0 + 1.5, 13.5), ROPE, 0.5)             # stays
    ds.line((50.5, 49.5, 33.5), (50.5, SY1 - 1.5, 16.5), ROPE, 0.5)
    ds.line((44.5, 49.5, 31.5), (47.5, SY0 + 6.5, 12.5), ROPE, 0.5); ds.line((57.5, 49.5, 31.5), (54.5, SY0 + 6.5, 12.5), ROPE, 0.5)
    ds.barrel(51, 44, 11, 3)
    SHIFT = -18
    sel = np.argwhere(Gs > 0)
    for x, y, z in sel:
        if 0 <= x + SHIFT < N:
            G[x + SHIFT, y, z] = Gs[x, y, z]
    d.line((38.5, 44.5, 9.5), (35.5, 44.5, 12.5), ROPE, 0.5)                   # mooring lines to the pier
    d.line((38.5, 58.5, 9.5), (35.5, 58.5, 12.5), ROPE, 0.5)
    # rowboat tied under the quay (right of the pier)
    for y in range(38, 46):
        t = (y - 38) / 8
        w = 1.9 * math.sin(math.pi * (0.1 + 0.8 * t))
        for x in range(51, 58):
            dx = abs(x + .5 - 54.5)
            if dx <= w:
                d.put(x, y, 5, HULL)
                d.put(x, y, 6, HULL if dx > w - 1 else PLANK)
    d.fill(53, 56, 41, 41, 6, 6, WOOD); d.line((54.5, 38.5, 6.5), (48.5, 34.5, 8.5), ROPE, 0.5)
    d.line((52.5, 43.5, 6.5), (49.5, 47.5, 6.5), WOOD, 0.5)                    # oar
    # ---------------- harbour warehouse ----------------
    X0, X1, Y0, Y1 = 8, 29, 7, 23
    d.fill(X0 - 1, X1 + 1, Y0 - 1, Y1 + 1, 8, 9, PLINTH)
    d.fill(X0, X1, Y0, Y1, 10, 21, PLASTER); d.fill(X0 + 1, X1 - 1, Y0 + 1, Y1 - 1, 10, 20, 0)
    A[X0 + 1:X1, Y0 + 1:Y1, 10:21] = 0.3
    for z in (10, 15, 21):
        d.fill(X0, X1, Y0, Y0, z, z, WOOD); d.fill(X0, X1, Y1, Y1, z, z, WOOD)
        d.fill(X0, X0, Y0, Y1, z, z, WOOD); d.fill(X1, X1, Y0, Y1, z, z, WOOD)
    for x in range(X0, X1 + 1, 5):
        for y in (Y0, Y1):
            G[x, y, 10:22] = WOOD
            if x + 4 <= X1:
                d.line((x + .5, y + .5, 15.5), (x + 3.5, y + .5, 20.5), WOOD)
    G[X1, Y0, 10:22] = WOOD; G[X1, Y1, 10:22] = WOOD
    for y in range(Y0, Y1 + 1, 4):
        G[X1, y, 10:22] = WOOD
    d.fill(14, 18, Y1, Y1, 10, 14, 0); d.fill(13, 19, Y1, Y1, 15, 15, WOOD)    # door (front)
    d.fill(X1, X1, 13, 17, 16, 20, 0); d.fill(X1, X1, 12, 18, 21, 21, WOOD)    # loading door (side, upper)
    d.fill(X1 + 1, X1 + 5, 15, 15, 23, 23, WOOD)                               # hoist beam
    d.line((X1 + 4.5, 15.5, 22.5), (X1 + 4.5, 15.5, 14.5), ROPE, 0.6); d.crate(X1 + 3, 14, 11, 3)
    for x in (10, 22):
        d.fill(x, x + 2, Y1, Y1, 17, 19, OCULUS); d.flower_box(x, x + 2, Y1 + 1, 16)
    for y in range(Y0 - 2, Y1 + 3):                                            # roof, ridge along x
        dy = abs(y + .5 - (Y0 + Y1 + 1) / 2)
        h = 22 + int((Y1 - Y0 + 5) / 2 - dy)
        for z in range(22, h + 1):
            if z >= h - 1:
                G[X0 - 2:X1 + 3, y, z] = SLATE
                G[X1 + 2, y, z] = WOOD; G[X0 - 2, y, z] = WOOD
            else:
                G[X0:X1 + 1, y, z] = PLASTER
    peak = 22 + int((Y1 - Y0 + 5) / 2 - 0.5)
    d.fill(X0 - 2, X1 + 2, 15, 15, peak + 1, peak + 1, WOOD)
    d.fill(12, 14, 10, 12, 24, peak + 4, STONE)
    d.ell((13.5, 11.5, peak + 6), (1.6, 1.6, 1.2), SMOKE); d.ell((12.5, 10.5, peak + 8.5), (2.0, 2.0, 1.3), SMOKE)
    d.fill(X1, X1, 19, 21, 25, 27, OCULUS)
    d.shield_x(X1 + 1, 9.5, 13.0, BLUEP, 1.8)                                  # harbour sign: an anchor-blue disc
    d.fill(X1 + 1, X1 + 1, 9, 10, 12, 14, IRON)
    d.roof_moss(SLATE, 0.03, 5)

    # ---------------- fish stall with a striped awning ----------------
    for (x, y) in ((24, 30), (31, 30), (24, 35), (31, 35)):
        d.fill(x, x, y, y, 7, 15, WOOD)
    for x in range(23, 33):
        for y in range(29, 37):
            z = 16 - int((y - 29) * 2 / 8)
            d.put(x, y, z, BALR if (x // 2) % 2 == 0 else BALC)
    d.fill(25, 30, 34, 35, 10, 10, PLANK); d.fill(25, 30, 34, 35, 7, 9, WOOD)
    for (x, y) in ((25, 34), (27, 35), (29, 34), (26, 35), (30, 35)):
        d.put(x, y, 11, STEELW if (x + y) % 2 else BLUEP)
    d.barrel(22, 37, 7, 3, top=STEELW)

    # ---------------- beach and quay props ----------------
    for xx in (29, 36):                                                        # net-drying rack
        d.fill(xx, xx, 18, 18, 8, 15, WOOD)
    d.fill(29, 36, 18, 18, 15, 15, WOOD)
    for x in range(30, 36):
        for z in range(9, 15):
            if (x + z) % 2 == 0:
                d.put(x, 18, z, ROPE)
    for (x, y) in ((44, 28), (46, 31), (36, 29)):
        d.barrel(x, y, 8, 3)
    d.crate(37, 31, 8, 3); d.crate(38, 31, 11, 2); d.crate(45, 27, 11, 2) if False else None
    d.sack(34, 30); d.sack(35, 33)
    for k in range(10):
        a = k * 0.62
        d.put(int(40 + 1.5 * math.cos(a)), int(32 + 1.5 * math.sin(a)), 8, ROPE)
    d.fill(18, 19, 38, 39, 7, 8, WICKER); d.put(18, 38, 9, STEELW); d.put(19, 39, 9, BLUEP)        # fish baskets
    d.fill(15, 16, 40, 41, 7, 7, WICKER)
    d.fill(9, 13, 30, 31, 7, 7, WOOD)                                          # driftwood
    # anchor resting on the beach
    d.fill(13, 13, 44, 44, 6, 10, IRON); d.fill(11, 15, 44, 44, 10, 10, IRON); d.put(11, 44, 6, IRON); d.put(15, 44, 6, IRON)
    d.fill(12, 14, 44, 44, 5, 5, IRON)
    # seagulls: on a pile, on the beacon, and flying
    for (x, y, z) in ((PX1, 60, 9), (51, 64, 9), (48, 66, 25)):
        d.put(x, y, z, PAPER)
    for (x, y, z) in ((58, 30, 34), (64, 40, 30), (46, 72, 26)):
        d.put(x, y, z, PAPER); d.put(x - 1, y, z + 1, PAPER); d.put(x + 1, y, z + 1, PAPER)
    # greenery
    d.fence([(4, 30), (4, 24), (6, 14)])
    for (x, y, rr) in ((6, 36, 2.0), (34, 8, 2.0), (40, 12, 1.8), (20, 30, 1.6)):
        d.bush(x, y, rr)
    for (x, y) in ((10, 32), (38, 16), (30, 4)):
        d.flowers(x, y, 8, 3)
    for x in range(N):
        for y in range(N):
            if G[x, y, 7] == GRASS and G[x, y, 8] == 0 and rng.random() < 0.05:
                G[x, y, 8] = TUFT
            elif G[x, y, 6] == SAND and G[x, y, 7] == 0 and rng.random() < 0.015:
                G[x, y, 7] = PEBBLE if rng.random() < 0.6 else PAPER   # pebbles and shells
    return G, A


if __name__ == "__main__":
    BG = (75, 85, 102, 255)
    G, A = build()
    imgs = [E.render(*E.rotate(G, A, k)) for k in range(4)]
    Fr = np.stack(imgs); a = Fr[..., 3].max(0) > 0
    ys, xs = np.where(a); Fr = Fr[:, ys.min() - 2:ys.max() + 3, xs.min() - 2:xs.max() + 3]
    np.save('port_views.npy', Fr)
    h, w = Fr.shape[1:3]
    big = Image.new('RGBA', (w, h), BG); big.alpha_composite(Image.fromarray(Fr[0]))
    big.resize((w * 3, h * 3), Image.NEAREST).save('port_akcept_x3.png')
    row = Image.new('RGBA', (w * 4, h), BG)
    for k in range(4):
        row.alpha_composite(Image.fromarray(Fr[k]), (k * w, 0))
    row.save('port_4_widoki.png')
    print('size', w, h)
