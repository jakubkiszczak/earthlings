"""Karczma „The Gilded Swan” w Tornemii: sala z jasnego kamienia – bar pośrodku (lada z trzech stron, z czwartej ściana zaplecza
z drzwiami i beczkami), z lewej salonik z kominkiem i duża scena, stoły wokół, szerokie schody na piętro – oraz piętro z 6 pokojami
przy galerii. Wspólny potok wnętrza room() służy też sklepom (tools/tornemia_shops.py)."""
import json

import numpy as np
from PIL import Image

import pixelkit as K
import terrain as TR

BASE, CELLW, MI = 48, 4, 32
HU_, HV_ = 704, 544                      # sala
WALL, HI = 228, 250
CU = HU_ // 2                            # oś sali: bar, kolumny i pochodnie symetrycznie po obu stronach
HEARTH = 122
BACK = (CU - 84, CU + 84, 0, 66)         # zaplecze baru: niska zabudowa przy tylnej ścianie, drzwi pośrodku lica
BACK_H, BAR_H, ARM = 116, 34, 24         # wysokość zaplecza i lady, szerokość lady
BAR = (CU - 84, CU + 84, 66, 212)        # obrys lady (U otwarte ku zapleczu)
STAGE = (0, 114, 344, 536)               # scena ×2,7 dawnej (86×94), wysokość STAGE_H
STAGE_H = 14
STOOLS = [(BAR[0] - 14, 88 + 26 * k, (1, 0)) for k in range(5)] + [(BAR[1] + 14, 88 + 26 * k, (-1, 0)) for k in range(5)] + [(CU - 65 + 26 * k, BAR[3] + 14, (0, -1)) for k in range(6)]
TABLES = [(612, 112), (612, 216), (612, 396), (612, 492), (276, 330), (428, 330), (276, 448), (428, 448), (92, 212), (92, 296)]
COLS = [(CU - 172, 150), (CU + 172, 150), (CU - 172, 400), (CU + 172, 400)]          # cztery, w narożnikach prostokąta wokół baru
CANDEL = [(214, 26), (490, 26), (352, 390), (688, 140)]
PLANTS = [(24, 30, 0), (686, 528, 2), (352, 526, 3), (520, 526, 1)]
SOFAS = [(186, 74), (186, 122)]
S_RUN, S_RISE, S_N, S_LAND = 6, 8, 14, 26
S_U0 = HU_ - (S_N * S_RUN + S_LAND) - 29
S_V = (4, 24)
UP_DOOR = (float(S_U0 + 100), 12.0)
TORCH_H = 132                            # wszystkie pochodnie na jednej wysokości, w równych odstępach
TORCHES = [(CU + s * d, 0) for s in (-1, 1) for d in (138, 330)] + [(0, v) for v in (60, 180, 300)]
SPAWN, EXIT = [630.0, 304.0], [676.0, 304.0]


def marble(img, kind, H, pu, pv, pl, ql, area, tile=32):
    """posadzka z jasnych płyt w szachownicę: kremowe i szare, fuga, żyłkowanie"""
    fl = (kind >= 0) & (H[ql, pl] == BASE) & (pu >= area[0]) & (pu < area[1]) & (pv >= area[2]) & (pv < area[3])
    ys, xs = np.nonzero(fl)
    u, v = pu[ys, xs].astype(np.int64), pv[ys, xs].astype(np.int64)
    chk = ((u // tile + v // tile) % 2).astype(bool)
    n = K.vnoise(u.astype(np.float32), v.astype(np.float32), 13, 5) + 0.5 * K.vnoise(u.astype(np.float32), v.astype(np.float32), 5, 6)
    a = K.hexs(['#a89a84', '#c2b49a', '#d6cab0', '#e6dcc4', '#f2ead6'])
    b = K.hexs(['#7c7a80', '#94929a', '#a8a6ac', '#bcbabe', '#cecccc'])
    i = np.clip(np.floor(1.2 + 1.9 * n + K.BAYER[ys % 4, xs % 4]), 0, 4).astype(int)
    c = np.where(chk[:, None], a[i], b[i])
    vein = np.abs(K.vnoise(u.astype(np.float32), v.astype(np.float32), 21, 9) - 0.5) < 0.012
    c = np.where(vein[:, None], c * 0.86, c)
    g = (u % tile == 0) | (v % tile == 0)
    c = np.where(g[:, None], np.array([96, 88, 80.]), c)
    hl = (u % tile == 1) | (v % tile == 1)
    c = np.where((hl & ~g)[:, None], np.clip(c * 1.08, 0, 255), c)
    img[ys, xs] = c


def rugs(img, kind, H, pu, pv, pl, ql, lst):
    fl = (kind >= 0) & (H[ql, pl] == BASE)
    by = K.BAYER[np.arange(img.shape[0])[:, None] % 4, np.arange(img.shape[1])[None, :] % 4]
    pu, pv = pu.astype(np.float32), pv.astype(np.float32)
    for (a0, a1, b0, b1, c_) in lst:
        rug = fl & (pu > a0) & (pu < a1) & (pv > b0) & (pv < b1)
        edge = np.minimum(np.minimum(pu - a0, a1 - pu), np.minimum(pv - b0, b1 - pv))
        dia = (np.abs(pu - (a0 + a1) / 2) / 9 + np.abs(pv - (b0 + b1) / 2) / 9) % 3
        col = np.where((edge < 2)[..., None], np.array([40, 26, 30.]), np.where((edge < 6)[..., None], np.array([226, 180, 78.]),
              np.where((edge < 8)[..., None], np.array(c_, np.float64) * 0.7, np.where((dia < 0.5)[..., None], np.array([232, 198, 120.]), np.array(c_, np.float64)))))
        col = col * (0.94 + 0.14 * by[..., None])
        img[rug] = col[rug]


def room(name, title, U, V, wall_h, hi, walls, low, setup, srcs, rug, seed, blocks=(), paint=None, floor=marble, wall_tint=(1.03, 0.98, 0.88), wall_paint=None):
    """wspólny potok wnętrza: teren, posadzka, światło, warstwy, siatka chodzenia; setup(put, block, uc, vc) wstawia obiekty.
    blocks – bryły mebli w terenie (u0, u1, v0, v1, wysokość nad podłogą): lady, podesty, zaplecze; maluje je paint(img, k), k – dict
    z położeniem pikseli: u, v, z (nad podłogą), top (wierzch), fu (lico +u), by (raster);
    wall_paint(img, k) – własne lica ścian (pałac), k jak wyżej, h – wysokość ściany"""
    import worldgen as WG
    d = WG.OUT / name
    d.mkdir(parents=True, exist_ok=True)
    N = max(U, V) + 2 * MI
    iv, iu = np.mgrid[0:N, 0:N]
    u, v = (iu - MI).astype(np.int64), (iv - MI).astype(np.int64)
    H = np.full((N, N), BASE, np.int32)
    MAT = np.full((N, N), TR.PAVE, np.int8)
    W = lambda u0, u1, v0, v1, top, st='stone': dict(u0=u0, u1=u1, v0=v0, v1=v1, base=BASE, eave=BASE + top, top=BASE + top, roof='flat', walls=st, door=None, wins_u=0, wins_v=0, winz=60)
    ws = [W(-10, -1, -10, V + 5, wall_h), W(-10, U + 5, -10, -1, wall_h)] + [W(*w) for w in walls]
    for b in ws:
        m = (u >= b['u0']) & (u <= b['u1']) & (v >= b['v0']) & (v <= b['v1'])
        H[m] = b['top']; MAT[m] = TR.WALL
    front = ((u >= U) & (u < U + 6) & (v >= -10) & (v < V + 6)) | ((v >= V) & (v < V + 6) & (u >= -10) & (u < U + 6))
    H[front] = BASE + 8; MAT[front] = TR.WALL
    furn = np.zeros((N, N), bool)
    for (u0, u1, v0, v1, h) in blocks:
        m = (u >= u0) & (u < u1) & (v >= v0) & (v < v1)
        H[m], MAT[m] = BASE + h, TR.WALL
        furn |= m
    W_, HS_ = 2 * N, N + hi + 8
    R = TR.render(u, v, H, MAT, ws, WG.PALS, W_, HS_, N, hi, seed=seed, dry=True)
    img, dep, kind = R['img'], R['dep'], R['kind']
    pl, ql = np.clip(R['pu'] + MI, 0, N - 1), np.clip(R['pv'] + MI, 0, N - 1)
    inside = (R['pu'] >= -10) & (R['pu'] < U + 6) & (R['pv'] >= -10) & (R['pv'] < V + 6)
    kind[~inside] = -1
    pu, pv = R['pu'], R['pv']
    # ściany: rozjaśniony, ciepły kamień
    wl = inside & (H[ql, pl] > BASE + 8) & ~furn[ql, pl]
    c = img[wl]
    img[wl] = np.clip(c.mean(1, keepdims=True) * 1.12 + 34, 0, 255) * np.array(wall_tint)
    floor(img, kind, H, pu, pv, pl, ql, (0, U, 0, V))
    for paint, area in ((paint, furn[ql, pl]), (wall_paint, (H[ql, pl] > BASE + 8) & ~furn[ql, pl])):
        if paint is None:
            continue
        ys, xs = np.nonzero(inside & area & (kind >= 0))
        a, b = pl[ys, xs], ql[ys, xs]
        top = kind[ys, xs] != TR.CLIFF_KIND
        fu = H[b, np.minimum(a + 1, N - 1)] < H[b, a]
        fv = H[np.minimum(b + 1, N - 1), a] < H[b, a]
        z = np.where(top, H[b, a] - BASE, (a + b) // 2 + hi - ys - BASE)
        px = img[ys, xs]
        paint(px, dict(u=pu[ys, xs].astype(np.float64), v=pv[ys, xs].astype(np.float64), z=z.astype(np.float64), h=H[b, a] - BASE, top=top, fu=fu & ~fv | (fu & (z % 2 == 0) & fv), by=K.BAYER[ys % 4, xs % 4]))
        img[ys, xs] = px
    rugs(img, kind, H, pu, pv, pl, ql, rug)
    light = 0.86 - (pu + pv) / (U + V) * 0.06
    for (su, sv, a, r) in srcs:
        light = light + a * np.exp(-(((pu - su) ** 2 + (pv - sv) ** 2) / (r * r)))
    img *= np.clip(light, 0.74, 1.34)[..., None] * np.array([1.0, 0.92, 0.78])
    WG.save_water(d, R, kind, pl, ql)
    if low:
        bands, _, _ = WG.save_layers(d, R, img, kind, dep, H, pl, ql, MI, no_occ=(u < 0) | (v < 0) | (furn & (H <= BASE + 16)))       # niskie podesty leżą w podłodze: nie ucinają posągów i tronów na nich
    else:
        bands, _, _ = WG.save_layers(d, R, img, kind, dep, H, pl, ql, MI)
        for b in bands:
            b['z'] -= 160
    NC = N // CELLW
    cut = lambda a: a[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    Hc, uc, vc = cut(H), cut(u), cut(v)
    st = dict(walk=(Hc == BASE) & (uc >= 4) & (uc < U - 4) & (vc >= 4) & (vc < V - 4), lane=None, H=Hc)
    ents = []

    def put(nm, cu, cv, h=BASE, k='prop', z=None, block=None, **kw):
        ents.append(dict(k=k, s=[nm], x=int(cu - cv + N), y=int((cu + cv + 2 * MI) // 2 - h + hi), z=int(cu + cv) if z is None else int(z), **kw))
        if block:
            st['walk'] &= ~((np.abs(uc - cu) < block[0]) & (np.abs(vc - cv) < block[1]))
    setup(put, st, uc, vc)
    wh = np.where(st['walk'], Hc + 1, 0)
    if st['lane'] is not None:
        wh = np.where(st['lane'][0], st['lane'][1] + 1, wh)
    Image.fromarray(wh.astype(np.uint8)).save(d / 'walk.png')
    json.dump(dict(cx=-1, cy=-1, name=title, biome='interior', W=W_, H=HS_, X0=N, Y0=hi + MI, OFF=MI, N=N, CELL=CELLW, NC=NC, size=max(U, V), bands=bands, ents=ents),
              open(d / 'meta.json', 'w'), separators=(',', ':'))
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(WG.ROOT / 'build_tmp' / f'preview_{name}.png')
    print('wnętrze zapisane:', name, flush=True)


MAHO = K.hexs(['#24100a', '#3e1c10', '#5c2c18', '#7e4222', '#a05c30', '#c07c46', '#dca06a'])     # mahoń lady
OAK = K.hexs(['#2c1a0e', '#4a2c14', '#6a4220', '#8a5a2c', '#aa763e', '#c89456', '#e0b478'])
BRASS = K.hexs(['#5a3a10', '#8a5a18', '#c08a28', '#e8b440', '#ffe28a'])
CLOTH = K.hexs(['#3a0c14', '#5c1420', '#82202c', '#a83038', '#cc4a48'])


def tone(pal, i):
    return pal[np.clip(np.floor(i), 0, len(pal) - 1).astype(int)]


def panels(a, z, h, by, fu, pal, trim=BRASS, w=28):
    """lico lady: ramy i płyciny z frezem, cokół, mosiężna listwa u góry i na nogi"""
    x = a % w
    fr = (x < 4) | (x > w - 2) | (z < 6) | (z > h - 7)
    edge = ~fr & ((x < 5.4) | (z > h - 8.4))
    lo = ~fr & ((x > w - 3.4) | (z < 7.4))
    i = np.where(fr, 3.4, 2.6) + 0.9 * K.hsh(np.floor(a / 3), np.floor(z / 9), 5) - 0.5 + by - 0.8 * fu + 1.2 * lo - 1.4 * edge - 1.2 * (z < 1.5)
    c = tone(pal, i)
    br = (np.abs(z - (h - 4)) < 1.2) | (np.abs(z - 5) < 1)
    return np.where(br[:, None], tone(trim, 2.2 + by + 0.8 * (z % 2 > 1) - 0.7 * fu), c)


def counter_top(u, v, by, pal, d_edge):
    """polerowany blat: słoje wzdłuż, jaśniejsza krawędź"""
    g = K.vnoise((u / 9).astype(np.float32), v.astype(np.float32), 3, 7) + 0.5 * K.vnoise(u.astype(np.float32), v.astype(np.float32), 17, 8)
    i = 3.6 + 1.5 * (g - 0.7) + by * 0.8
    i = np.where(d_edge < 1.5, 5.6, np.where(d_edge < 3, 2.0, i))
    return tone(pal, i)


def _edge(u, v, box):
    return np.minimum(np.minimum(u - box[0], box[1] - 1 - u), np.minimum(v - box[2], box[3] - 1 - v))


def _paint_hall(img, k):
    u, v, z, by, fu, top = k['u'], k['v'], k['z'], k['by'], k['fu'], k['top']
    a = np.where(fu, v, u)
    back = v < BACK[3]
    stage = (u < STAGE[1]) & (v >= STAGE[2])
    bar = ~back & ~stage
    # lada
    inn_ = _edge(u, v, BAR)
    arm = np.minimum(inn_, np.where(v < BAR[3] - ARM, np.abs(np.minimum(u - BAR[0], BAR[1] - 1 - u) - ARM + 1), np.where((u > BAR[0] + ARM) & (u < BAR[1] - ARM), np.abs(v - BAR[3] + ARM), 99)))
    c = np.where(top[:, None], counter_top(np.where(v < BAR[3] - ARM, v, u), np.where(v < BAR[3] - ARM, u, v), by, MAHO, arm), panels(a - np.where(fu, BAR[2], BAR[0]), z, BAR_H, by, fu, MAHO))
    img[bar] = c[bar]
    # zaplecze: ściana z dębowych paneli, drzwi pośrodku, półka z butelkami po bokach, gzyms; wierzch z desek
    f = back & ~top
    c = panels(a - np.where(fu, BACK[2], BACK[0]), z, BACK_H, by, fu, OAK, w=42)
    bt = ~fu & (np.abs(np.abs(u - CU) - 54) < 22) & (z > 46) & (z < 104)                # przeszklone półki z butelkami
    row = np.floor((z - 46) / 19.4)
    zz = (z - 46) % 19.4
    col = np.floor((u - BACK[0]) / 5)
    bw = (u - BACK[0]) % 5
    hb = 9 + 5 * K.hsh(col, row, 31)
    glass = K.hexs(['#2a7a44', '#8a3a1a', '#c8862a', '#3a5a9a', '#8a1a3a', '#d8d0b0'])[np.floor(K.hsh(col, row, 32) * 5.99).astype(int)]
    cb = np.where(((zz > 2) & (zz < hb) & (bw > 0.6) & (bw < 4.4))[:, None], glass * np.where(bw < 1.8, 1.35, 1.0)[:, None], np.array([44, 24, 16.]))
    cb = np.where(((zz >= hb) & (zz < hb + 3.5) & (np.abs(bw - 2.5) < 0.9))[:, None], glass * 0.8, cb)
    cb = np.where((zz <= 2)[:, None], tone(OAK, 4.4 + by), cb)
    c = np.where(bt[:, None], np.clip(cb, 0, 255), c)
    rim = ~fu & ~bt & (np.abs(np.abs(u - CU) - 54) < 24.5) & (z > 43.5) & (z < 106.5)
    c = np.where(rim[:, None], tone(OAK, 5 + by), c)
    d = np.abs(u - CU)
    ar = np.where(z < 62, d < 17, d ** 2 + (z - 62) ** 2 < 17 ** 2)
    ar2 = np.where(z < 62, d < 21, d ** 2 + (z - 62) ** 2 < 21 ** 2)
    c = np.where((~fu & ar2)[:, None], tone(MAHO, 4.4 + by - 1.2 * (d % 5 < 0.8)), c)
    dr = tone(MAHO, 2.2 + 0.9 * K.hsh(np.floor((u - CU) / 6), np.zeros(len(u)), 3) + by * 0.8 - 1.5 * ((u - CU) % 6 < 1))
    dr = np.where(((np.abs(z - 18) < 1.6) | (np.abs(z - 56) < 1.6))[:, None], np.array([54, 52, 62.]), dr)
    dr = np.where(((u - CU - 11) ** 2 + (z - 36) ** 2 < 5)[:, None], BRASS[3], dr)
    c = np.where((~fu & ar)[:, None], dr, c)
    c = np.where((z > BACK_H - 5)[:, None], tone(OAK, 5.0 + by - 0.8 * fu), c)
    img[f] = c[f]
    t = back & top
    img[t] = tone(OAK, 2.2 + 1.2 * K.hsh(np.floor(u / 12), np.zeros(len(u)), 9) + by - 1.6 * (u % 12 < 1) + 2 * (_edge(u, v, BACK) < 2.5))[t]
    # scena: deski, listwa ze złotą lamówką, czerwone sukno na licu
    c = tone(OAK, 3.4 + 1.1 * K.hsh(np.floor(u / 11), np.floor(v / 60), 4) + by - 1.7 * (u % 11 < 1) - 0.8 * ((v + 20 * np.floor(u / 11)) % 60 < 1))
    c = np.where((_edge(u, v, (-20, STAGE[1], STAGE[2], 999)) < 3)[:, None], tone(BRASS, 2.4 + by), c)
    fc = tone(CLOTH, 2.2 + 1.2 * np.sin(a * 0.8) + by - 0.8 * fu)
    fc = np.where((z > STAGE_H - 3)[:, None], tone(BRASS, 2.6 + by), np.where(((z < 3) | (z > STAGE_H - 5))[:, None], CLOTH[0], fc))
    img[stage] = np.where(top[:, None], c, fc)[stage]


def _hall(put, st, uc, vc):
    import worldgen as WG
    import tavern2
    for i, (a, b) in enumerate(TABLES):
        put(f'ttable2_{i % 3}', a, b, block=(46, 37))
        put(f'tcandle_{i % 4}', a, b, BASE + tavern2.TABLE_H, k='anim', z=a + b + 1, big=1)
        for (du, dv, f) in WG.TAV_CHAIRS:
            put(f'chair_{f}', a + du, b + dv)
    for (a, b, _) in STOOLS:
        put('stool', a, b, block=(6, 6))
    st['walk'] &= ~((uc > BAR[0] - 4) & (uc < BAR[1] + 4) & (vc < BAR[3] + 4))            # za ladę wchodzi tylko karczmarz
    # beczki po obu stronach drzwi zaplecza i na jego dachu, kufle i butelki na ladzie
    for (a, b) in ((CU - 46, 78), (CU - 32, 78), (CU + 32, 78), (CU + 46, 78), (CU + 46, 92)):
        put('barrel', a, b)
    for a in (CU - 64, CU - 48, CU + 50, CU + 66):
        put('barrel', a, 34, BASE + BACK_H, z=BACK[3] + a)
    r = np.random.default_rng(8)
    for (a, b) in [(BAR[0] + 12, v) for v in (84, 124, 164)] + [(BAR[1] - 12, v) for v in (96, 136, 176)] + [(u, BAR[3] - 12) for u in (CU - 58, CU - 20, CU + 18, CU + 56)]:
        put(f'barmug_{int(r.integers(0, 3))}', a, b, BASE + BAR_H, z=a + b + ARM + 2)
    put('fire2_0', HEARTH, 2, k='fire', ph=0.0)
    st['walk'] &= ~((np.abs(uc - HEARTH) < 66) & (vc < 34))
    put('logpile', 34, 60, block=(20, 16))
    for (a, b) in SOFAS:
        put('bench_r1', a, b, block=(8, 22))
    for (a, b) in COLS:
        put('column', a, b, block=(11, 11))
    for i, (a, b) in enumerate(CANDEL):
        put(f'candelab_{i % 4}', a, b, k='anim', big=1, block=(9, 9))
    for (a, b, k) in PLANTS:
        put(f'planter{k}', a, b, block=(16, 16))
    put('stairs', S_U0 + (S_N * S_RUN + S_LAND) / 2, 13, zd=S_U0 - 20)
    st['walk'] &= ~((uc > S_U0 - 2) & (vc < 34))
    end = S_U0 + S_N * S_RUN
    st['lane'] = ((uc >= S_U0 - 22) & (uc < end + S_LAND - 2) & (vc >= S_V[0]) & (vc < S_V[1]),
                  np.where(uc < S_U0, BASE, np.where(uc < end, BASE + (np.floor((uc - S_U0) / S_RUN) + 1) * S_RISE, BASE + S_N * S_RISE)))
    put('painting0_u', CU + 180, 0, BASE + 122); put('painting2_v', 0, 240, BASE + 122); put('shieldsw0_v', 0, 120, BASE + 120)
    for (a, b) in TORCHES:
        put('torch0', a, b, BASE + TORCH_H, k='torch', big=1)
    for b in (STAGE[2] + 49, STAGE[3] - 47):
        put('curtains_v', 0, b, BASE + STAGE_H, z=b - 60)
    for (a, b) in ((40, STAGE[2] + 16), (40, STAGE[3] - 16)):
        put('candelab_1', a, b, BASE + STAGE_H, k='anim', big=1)
    st['walk'] &= ~((uc < STAGE[1] + 6) & (vc > STAGE[2] - 6))


def seats():
    import worldgen as WG
    import tavern2
    out = [dict(u=float(a + du), v=float(b + dv), face=list(WG.CHAIR_FACE[f]), h=tavern2.SEAT_H) for (a, b) in TABLES for (du, dv, f) in WG.TAV_CHAIRS]
    return out + [dict(u=float(a), v=float(b), face=list(f), h=tavern2.STOOL_H, front=True) for (a, b, f) in STOOLS]


def hall_info():
    sv = (STAGE[2] + STAGE[3]) / 2
    a, b, c, d = BAR[0] - 38, BAR[1] + 38, BAR[3] + 40, 390
    pts = [(b, 100, 2.0), (b, 200, 1.0), (b, c, 0), (CU, c, 2.0), (a, c, 0), (a, 100, 2.0), (a, c, 1.0), (CU, c, 0), (CU, 350, 2.0), (CU, c, 0), (b, c, 0)]
    return dict(dir='swan', name='The Gilded Swan', spawn=SPAWN, exit=EXIT, npc=[float(CU), 128.0], npcPack='karczmarz', floor=BASE, role='inn', npcName='Aldous the Innkeeper', seats=seats(),
                npcRoute=dict(pts=[[float(CU), 128.0, 5.0], [float(CU + 38), 150.0, 4.0], [float(CU), 128.0, 3.0], [float(CU - 38), 150.0, 4.0]], speed=12.0),
                staff=[dict(name='Rosalind the Barmaid', pack='karczmarka', u=float(b), v=100.0, h=BASE, role='talk', route=dict(pts=[[float(x), float(y), w] for (x, y, w) in pts], speed=44.0),
                            lines=['Welcome to the Gilded Swan! Wipe your boots, that is marble.', 'The barges bring our wine from the south, twice a week.', 'Rooms are up the stairs. Fresh linen every day.']),
                       dict(name='Florian the Lutist', pack='bard', u=66.0, v=float(sv), h=BASE + STAGE_H, role='talk', anim='play', face=[1.0, 0.4],
                            lines=['In Tornemia even the pigeons walk in step.', 'I have a song about the river. It is long, wide and mostly wet.'])],
                lines=['Welcome to the Gilded Swan, the finest inn of the capital.', 'The old king himself once dined here. He left no tip.',
                       'Looking for Loftus? The elf stands by the palace bridge, counting other people\'s gold.', 'Sit by the fire. Your wounds will thank you.'])


# ------------------------------------------------------------------ piętro
UU, UV = 480, 336
GAL = (UV - 72, UV)                      # galeria wzdłuż przedniej krawędzi (v)
RW, SPLIT = 160, 132                     # szerokość pokoju, ścianka między rzędami pokoi (v)
UDOOR = (100, 132)
PH = 34


def _up_walls():
    """dwa duże apartamenty z tyłu łączą się korytarzykiem z galerią; trzy pokoje od frontu"""
    w = []
    for (v0, v1) in ((GAL[0] - 6, GAL[0] - 1),):
        x = 0
        for k in range(3):
            w.append((x, k * RW + UDOOR[0] - 1, v0, v1, PH)); x = k * RW + UDOOR[1]
        w.append((x, UU - 1, v0, v1, PH))
    for k in (1, 2):
        w.append((k * RW - 3, k * RW + 2, 0, GAL[0] - 7, PH))
    for k in range(3):                                                # przepierzenie sypialni od saloniku
        w.append((k * RW + 3, k * RW + 92, SPLIT - 3, SPLIT + 2, PH))
    return w


def _upper(put, st, uc, vc):
    for k in range(3):
        x = k * RW
        put(f'bed_{k}', x + 26, 26, block=(17, 27)); put(f'bed_{(k + 1) % 4}', x + 80, 26, block=(17, 27))
        put(f'nstand_{k % 2}', x + 53, 12, block=(10, 10))
        put('wardrobe', x + 140, 40, block=(11, 19))
        put(f'nstand_{(k + 1) % 2}', x + 50, 186, block=(10, 10))
        put('chair_vp', x + 50, 169, block=(7, 7)); put('chair_vm', x + 50, 204, block=(7, 7))
        put(f'planter{k}', x + 138, 160, block=(16, 16))
        put(f'candelab_{k}', x + 18, 150, k='anim', big=1, block=(9, 9))
        put('torch0', x + 110, 0, BASE + 96, k='torch', big=1)
    put('painting0_u', 64, 0, BASE + 82); put('painting2_v', 0, 190, BASE + 86)
    put('torch0', 0, 300, BASE + 96, k='torch', big=1); put('torch0', 0, 110, BASE + 96, k='torch', big=1)
    for a in (UU // 3, 2 * UU // 3):                                  # dwie kolumny w równych odstępach
        put('column', a, UV - 14, block=(11, 11))


def upper_info():
    import tavern2
    s = [dict(u=float(k * RW + 50), v=float(b), face=[0, f], h=tavern2.SEAT_H) for k in range(3) for (b, f) in ((169, 1), (204, -1))]
    mid = (GAL[0] + GAL[1]) / 2
    return dict(dir='swan_up', name='The Gilded Swan – Rooms', spawn=[50.0, mid], exit=[18.0, mid], floor=BASE, seats=s, parent='swan',
                door=dict(cx=-1, cy=-1, u=UP_DOOR[0], v=UP_DOOR[1]), back=[-16.0, 4.0])


def gen():
    import tornemia_shops as SH
    SH.gen()
    arms = [(BAR[0], BAR[0] + ARM, BAR[2], BAR[3], BAR_H), (BAR[1] - ARM, BAR[1], BAR[2], BAR[3], BAR_H), (BAR[0], BAR[1], BAR[3] - ARM, BAR[3], BAR_H)]
    room('swan', 'The Gilded Swan', HU_, HV_, WALL, HI, [], True, _hall,
         [(HEARTH, 12, 0.42, 120)] + [(max(a, 12), max(b, 12), 0.2, 84) for (a, b) in TORCHES] + [(a, b, 0.2, 64) for (a, b) in CANDEL] + [(a, b, 0.12, 46) for (a, b) in TABLES] + [(CU, 130, 0.16, 90), (60, 440, 0.2, 90)],
         [(56, 172, 44, 128, (34, 58, 128)), (BAR[1] + 60, 696, 272, 336, (128, 30, 44))], 201,
         blocks=[(BACK[0], BACK[1], BACK[2], BACK[3], BACK_H)] + arms + [(STAGE[0], STAGE[1], STAGE[2], STAGE[3], STAGE_H)], paint=_paint_hall)
    room('swan_up', 'The Gilded Swan – Rooms', UU, UV, 150, 200, _up_walls(), True, _upper,
         [(k * RW + 110, 10, 0.26, 70) for k in range(3)] + [(k * RW + 18, 150, 0.2, 60) for k in range(3)] + [(10, 300, 0.24, 80), (10, 110, 0.2, 70)],
         [(8, UU - 8, GAL[0] + 16, GAL[1] - 24, (128, 30, 44))] + [(k * RW + 20, k * RW + 88, 60, 118, c) for k, c in enumerate(((34, 58, 128), (40, 96, 66), (112, 40, 120)))], 202)


if __name__ == '__main__':
    gen()
