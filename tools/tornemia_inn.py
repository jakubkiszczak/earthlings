"""Karczma „The Gilded Swan” w Tornemii: sala z jasnego kamienia (bar pośrodku, za nim przepierzenie, z lewej salonik z kominkiem
i sceną, z prawej stoły między kolumnami, szerokie schody na piętro) i piętro z 6 pokojami przy galerii."""
import json

import numpy as np
from PIL import Image

import pixelkit as K
import terrain as TR

BASE, CELLW, MI = 48, 4, 32
HU_, HV_ = 640, 448                      # sala
WALL, HI = 228, 250
HEARTH = 122
BAR = (300, 328, 40, 270)
BARZ = BAR[1] + BAR[2] - 4
STEP = (286, 152)
PART = (234, 240, 34, 282)               # przepierzenie za barem (u0, u1, v0, v1), wysokość 40
TABLES = [(404, 116), (404, 226), (404, 336), (516, 172), (516, 282), (516, 392), (60, 130), (60, 240), (166, 240)]
STOOLS = [(338, 50 + 32 * k) for k in range(7)]
COLS = [(460, 60), (460, 282), (590, 226), (590, 400), (200, 330)]
CANDEL = [(352, 24), (612, 150), (110, 330), (352, 430)]
STAGE = (0, 86, 350, 444)
PLANTS = [(24, 30, 0), (214, 30, 1), (616, 432, 2), (346, 300, 3)]
SOFAS = [(222, 90), (222, 150), (222, 210)]
S_RUN, S_RISE, S_N, S_LAND = 6, 8, 14, 26
S_U0 = HU_ - (S_N * S_RUN + S_LAND) - 29
S_V = (4, 24)
UP_DOOR = (float(S_U0 + 100), 12.0)
TORCHES = [(30, 0, 100), (250, 0, 100), (290, 0, 100), (420, 0, 100), (0, 60, 100), (0, 190, 100), (0, 310, 100), (S_U0 + 26, 0, 150)]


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


def room(name, title, U, V, wall_h, hi, walls, low, setup, srcs, rug, seed):
    """wspólny potok wnętrza: teren, posadzka, światło, warstwy, siatka chodzenia; setup(put, block, uc, vc) wstawia obiekty"""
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
    W_, HS_ = 2 * N, N + hi + 8
    R = TR.render(u, v, H, MAT, ws, WG.PALS, W_, HS_, N, hi, seed=seed, dry=True)
    img, dep, kind = R['img'], R['dep'], R['kind']
    pl, ql = np.clip(R['pu'] + MI, 0, N - 1), np.clip(R['pv'] + MI, 0, N - 1)
    inside = (R['pu'] >= -10) & (R['pu'] < U + 6) & (R['pv'] >= -10) & (R['pv'] < V + 6)
    kind[~inside] = -1
    pu, pv = R['pu'], R['pv']
    # ściany: rozjaśniony, ciepły kamień
    wl = inside & (H[ql, pl] > BASE + 8)
    c = img[wl]
    img[wl] = np.clip(c.mean(1, keepdims=True) * 1.12 + 34, 0, 255) * np.array([1.03, 0.98, 0.88])
    marble(img, kind, H, pu, pv, pl, ql, (0, U, 0, V))
    rugs(img, kind, H, pu, pv, pl, ql, rug)
    light = 0.86 - (pu + pv) / (U + V) * 0.06
    for (su, sv, a, r) in srcs:
        light = light + a * np.exp(-(((pu - su) ** 2 + (pv - sv) ** 2) / (r * r)))
    img *= np.clip(light, 0.74, 1.34)[..., None] * np.array([1.0, 0.92, 0.78])
    WG.save_water(d, R, kind, pl, ql)
    if low:
        bands, _, _ = WG.save_layers(d, R, img, kind, dep, H, pl, ql, MI, no_occ=(u < 0) | (v < 0))
    else:
        bands, _, _ = WG.save_layers(d, R, img, kind, dep, H, pl, ql, MI)
        for b in bands:
            b['z'] -= 160
    NC = N // CELLW
    cut = lambda a: a[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    Hc, uc, vc = cut(H), cut(u), cut(v)
    st = dict(walk=(Hc == BASE) & (uc >= 4) & (uc < U - 4) & (vc >= 4) & (vc < V - 4), lane=None)
    ents = []

    def put(nm, cu, cv, h=BASE, k='prop', z=None, block=None, **kw):
        ents.append(dict(k=k, s=[nm], x=int(cu - cv + N), y=int((cu + cv + 2 * MI) // 2 - h + hi), z=int(cu + cv) if z is None else int(z), **kw))
        if block:
            st['walk'] &= ~((np.abs(uc - cu) < block[0]) & (np.abs(vc - cv) < block[1]))
    setup(put, st, uc, vc)
    wh = np.where(st['walk'], BASE + 1, 0)
    if st['lane'] is not None:
        wh = np.where(st['lane'][0], st['lane'][1] + 1, wh)
    Image.fromarray(wh.astype(np.uint8)).save(d / 'walk.png')
    json.dump(dict(cx=-1, cy=-1, name=title, biome='interior', W=W_, H=HS_, X0=N, Y0=hi + MI, OFF=MI, N=N, CELL=CELLW, NC=NC, size=max(U, V), bands=bands, ents=ents),
              open(d / 'meta.json', 'w'), separators=(',', ':'))
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(WG.ROOT / 'build_tmp' / f'preview_{name}.png')
    print('wnętrze zapisane:', name, flush=True)


def _hall(put, st, uc, vc):
    import worldgen as WG
    import tavern2
    for i, (a, b) in enumerate(TABLES):
        put(f'ttable2_{i % 3}', a, b, block=(46, 37))
        put(f'tcandle_{i % 4}', a, b, BASE + tavern2.TABLE_H, k='anim', z=a + b + 1, big=1)
        for (du, dv, f) in WG.TAV_CHAIRS:
            put(f'chair_{f}', a + du, b + dv)
    for (a, b) in STOOLS:
        put('stool', a, b, block=(6, 6))
    st['walk'] &= ~((uc > PART[0] - 4) & (uc < BAR[1] + 8) & (vc > 26) & (vc < 284))
    put('barrels3', 254, 74, z=74, zd=BARZ - 12); put('barrels3b', 254, 234, z=234, zd=BARZ - 11)
    put('barstep', *STEP, z=sum(STEP) - 40, zd=BARZ - 6)
    put('bar2', (BAR[0] + BAR[1]) / 2, (BAR[2] + BAR[3]) / 2, zd=BARZ)
    put('fire2_0', HEARTH, 2, k='fire', ph=0.0)
    st['walk'] &= ~((np.abs(uc - HEARTH) < 66) & (vc < 34))
    put('logpile', 196, 40, block=(20, 16))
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
    put('painting0_u', 350, 0, BASE + 132); put('painting2_v', 0, 250, BASE + 122); put('shieldsw0_v', 0, 125, BASE + 120)
    for (a, b, h) in TORCHES:
        put('torch0', a, b, BASE + h, k='torch', big=1)
    su, sv = (STAGE[0] + STAGE[1]) / 2, (STAGE[2] + STAGE[3]) / 2
    put('curtains_v', 0, sv, BASE + 12, z=sv); put('stage', su, sv)
    st['walk'] &= ~((uc < STAGE[1] + 16) & (vc > STAGE[2] - 6))


def seats():
    import worldgen as WG
    import tavern2
    out = [dict(u=float(a + du), v=float(b + dv), face=list(WG.CHAIR_FACE[f]), h=tavern2.SEAT_H) for (a, b) in TABLES for (du, dv, f) in WG.TAV_CHAIRS]
    return out + [dict(u=float(a), v=float(b), face=[-1, 0], h=tavern2.STOOL_H, front=True) for (a, b) in STOOLS]


def hall_info():
    sv = (STAGE[2] + STAGE[3]) / 2
    pts = [(362, 60, 2.0), (362, 172, 1.5), (460, 172, 2.0), (460, 224, 0), (362, 282, 2.0), (362, 390, 1.0), (460, 390, 2.0), (362, 390, 0), (362, 172, 0)]
    return dict(dir='swan', name='The Gilded Swan', spawn=[566.0, 336.0], exit=[612.0, 336.0], npc=[float(STEP[0]), float(STEP[1])], npcH=BASE + 10,
                npcBehind=dict(u=BAR[0], z=BARZ), npcPack='karczmarz', floor=BASE, role='inn', npcName='Aldous the Innkeeper', seats=seats(),
                staff=[dict(name='Rosalind the Barmaid', pack='karczmarka', u=362.0, v=60.0, h=BASE, role='talk', route=dict(pts=[[float(a), float(b), c] for (a, b, c) in pts], speed=44.0),
                            lines=['Welcome to the Gilded Swan! Wipe your boots, that is marble.', 'The barges bring our wine from the south, twice a week.', 'Rooms are up the stairs. Fresh linen every day.']),
                       dict(name='Florian the Lutist', pack='bard', u=36.0, v=float(sv) - 10, h=BASE + 12, role='talk', anim='play', face=[1.0, 0.4], above=int(43 + sv),
                            lines=['In Tornemia even the pigeons walk in step.', 'I have a song about the river. It is long, wide and mostly wet.'])],
                lines=['Welcome to the Gilded Swan, the finest inn of the capital.', 'The king himself once dined here. He left no tip.',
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
        put('torch0', x + 110, 0, BASE + 92, k='torch', big=1)
    put('painting0_u', 64, 0, BASE + 82); put('painting2_v', 0, 190, BASE + 86)
    put('torch0', 0, 300, BASE + 92, k='torch', big=1); put('torch0', 0, 90, BASE + 92, k='torch', big=1)
    for a in (150, 310):
        put('column', a, UV - 14, block=(11, 11))


def upper_info():
    import tavern2
    s = [dict(u=float(k * RW + 50), v=float(b), face=[0, f], h=tavern2.SEAT_H) for k in range(3) for (b, f) in ((169, 1), (204, -1))]
    mid = (GAL[0] + GAL[1]) / 2
    return dict(dir='swan_up', name='The Gilded Swan – Rooms', spawn=[50.0, mid], exit=[18.0, mid], floor=BASE, seats=s, parent='swan',
                door=dict(cx=-1, cy=-1, u=UP_DOOR[0], v=UP_DOOR[1]), back=[-16.0, 4.0])


def gen():
    room('swan', 'The Gilded Swan', HU_, HV_, WALL, HI, [(PART[0], PART[1], PART[2], PART[3], 40)], False, _hall,
         [(HEARTH, 12, 0.42, 120)] + [(max(a, 12), max(b, 12), 0.2, 74) for (a, b, _) in TORCHES] + [(a, b, 0.2, 64) for (a, b) in CANDEL] + [(a, b, 0.12, 46) for (a, b, *_) in TABLES],
         [(56, 200, 44, 90, (34, 58, 128)), (352, 632, 304, 368, (128, 30, 44)), (352, 380, 40, 300, (128, 30, 44))], 201)
    room('swan_up', 'The Gilded Swan – Rooms', UU, UV, 150, 200, _up_walls(), True, _upper,
         [(k * RW + 110, 10, 0.26, 70) for k in range(3)] + [(k * RW + 18, 150, 0.2, 60) for k in range(3)] + [(10, 300, 0.24, 80)],
         [(8, UU - 8, GAL[0] + 16, GAL[1] - 24, (128, 30, 44))] + [(k * RW + 20, k * RW + 88, 60, 118, c) for k, c in enumerate(((34, 58, 128), (40, 96, 66), (112, 40, 120)))], 202)


if __name__ == '__main__':
    gen()
