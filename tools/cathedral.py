"""Wnętrze katedry w Stilden (quest Mitrandusa): .venv/bin/python tools/cathedral.py [--bez-swiata]
Sala z posadzką w szachownicę, witraże jak na zewnątrz (te same szybki: `stained` w tools/terrain.py), czerwony dywan
między rzędami ławek, osiem różnych posągów wojowników i czarodziejów po bokach (tools/cathedral_statues.py), mównica na podwyższeniu przy ścianie zachodniej.
Wejście od wschodu (drzwi nawy od strony placu). Posągi, ławki i mównica to modele wokselowe liczone tutaj
(1 woksel = 1 teksel = 1 piksel), wklejane do bands.webp tego wnętrza – wspólny atlas obiektów zostaje bez zmian."""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import worldgen as W
from cathedral_statues import WARRIORS, WIZARDS
from worldgen import BASE, CELLW, K, MI, OUT, PALS, ROOT, TR

CU, CV = 704, 352                  # sala: 22×11 kafli, u – oś nawy (mównica przy u = 0, wejście przy u = CU)
WALL_H = 216
HU = 236                           # zapas wysokości obrazu nad podłogą
N = CU + 2 * MI
MID = CV / 2
CARPET = 22                        # pół szerokości dywanu
DAIS = (8, 112, 72, 280)           # podwyższenie pod mównicą (u0, u1, v0, v1), wysokość 8 – próg kroku
PEW_U = [184 + 40 * k for k in range(10)]
PEWS_V = [(MID - 72, 70), (MID + 72, 70)]          # środek i długość ławek po obu stronach dywanu
STAT_FAR = [(160 + 136 * k, 26) for k in range(4)]
STAT_NEAR = [(160 + 136 * k, CV - 24) for k in range(4)]
PULPIT = (64, MID)
LIGHTS = [(20, MID - 60), (20, MID + 60), (124, 62), (124, CV - 62)]     # kandelabry

STONE = K.hexs(['#23222c', '#3a3944', '#55535e', '#727079', '#908d92', '#aeaaa8', '#cac5bd', '#e4dfd2'])
GOLD = K.hexs(['#3c2410', '#6e4618', '#a87424', '#d8a43c', '#f4d070', '#fff0b0'])
OAK = K.hexs(['#1e120a', '#38210f', '#553317', '#744821', '#935f2e', '#b17a40', '#cc985a'])
RED = K.hexs(['#2e080c', '#520e14', '#7a161c', '#a22226', '#c43a36', '#dc5c50'])
BOOK = K.hexs(['#6a5a44', '#a89878', '#d8caa8', '#f4ead0', '#fffaea'])
MATS = [STONE, GOLD, OAK, RED, BOOK]


class Vox:
    """bryły w siatce wokseli; środek podstawy = (0, 0, 0), obraz w rzucie 2:1 gry, światło z lewej-góry"""
    def __init__(self, ru, rv, h):
        self.ru, self.rv, self.h = ru, rv, h
        self.u, self.v, self.z = np.meshgrid(np.arange(-ru, ru + 1), np.arange(-rv, rv + 1), np.arange(h), indexing='ij')
        self.m = np.full(self.u.shape, -1, np.int8)

    def put(self, sel, mat=0):
        self.m[sel] = mat

    def box(self, u0, u1, v0, v1, z0, z1, mat=0):
        self.put((self.u >= u0) & (self.u <= u1) & (self.v >= v0) & (self.v <= v1) & (self.z >= z0) & (self.z < z1), mat)

    def ell(self, c, r, mat=0):
        self.put(((self.u - c[0]) / r[0]) ** 2 + ((self.v - c[1]) / r[1]) ** 2 + ((self.z - c[2]) / r[2]) ** 2 <= 1, mat)

    def cap(self, a, b, r0, r1=None, mat=0):
        """walec / stożek między punktami a i b (promień r0 → r1)"""
        a, b = np.array(a, float), np.array(b, float)
        r1 = r0 if r1 is None else r1
        d = b - a
        P = np.stack([self.u - a[0], self.v - a[1], self.z - a[2]], -1)
        t = np.clip((P @ d) / (d @ d), 0, 1)
        self.put(np.linalg.norm(P - t[..., None] * d, axis=-1) <= r0 + (r1 - r0) * t, mat)

    def turn(self):
        """obrót o 90°: przód z +v na +u"""
        o = Vox(self.rv, self.ru, self.h)
        o.m = np.ascontiguousarray(np.transpose(self.m, (1, 0, 2))[:, ::-1])
        return o

    def back(self):
        """obrót o 180°: przód z +v na −v (nie odbicie – tarcza zostaje w lewej ręce)"""
        o = Vox(self.ru, self.rv, self.h)
        o.m = np.ascontiguousarray(self.m[::-1, ::-1])
        return o

    def render(self, seed=0):
        occ = self.m >= 0
        f = ndi.gaussian_filter(occ.astype(np.float32), 1.5)
        gu, gv, gz = np.gradient(f)
        ln = np.sqrt(gu ** 2 + gv ** 2 + gz ** 2) + 1e-6
        # lewa ściana na ekranie to +v, prawa +u: światło z lewej-góry
        lam = (-gu * 0.18 - gv * 0.62 - gz * 0.76) / ln
        idx = np.nonzero(occ)
        u, v, z = self.u[idx], self.v[idx], self.z[idx]
        R = self.ru + self.rv
        x = u - v + R + 1
        y = np.floor((u + v + R) / 2).astype(int) - z + self.h
        w_, h_ = 2 * R + 3, self.h + R + 3
        order = np.argsort(u + v + z, kind='stable')                  # dalsze najpierw
        img = np.zeros((h_, w_, 4), np.uint8)
        top = np.full((h_, w_), -1, np.int64)
        top[y[order], x[order]] = order
        ys, xs = np.nonzero(top >= 0)
        k = top[ys, xs]
        dep = np.full((h_, w_), -999, np.int32); dep[ys, xs] = (u + v + z)[k]
        near = ndi.maximum_filter(dep, size=5)[ys, xs] - dep[ys, xs]    # zagłębienia za bliższą bryłą – ciemniejsze
        lit = lam[idx][k] * 3.4 + 2.0 - np.clip(near - 4, 0, 12) * 0.17
        lit += 0.9 * (W.vnoise(xs.astype(float), ys.astype(float), 5, 60 + seed) - 0.5)
        mt = self.m[idx][k]
        for i, pal in enumerate(MATS):
            s = mt == i
            if s.any():
                img[ys[s], xs[s], :3] = np.clip(K.ramp(pal, lit[s] * (len(pal) - 1) / 6.2, True, xs[s], ys[s]), 0, 255)
        img[ys, xs, 3] = 255
        a = img[..., 3] > 0                                             # ciemny kontur w sylwetce
        rim = a & ~ndi.binary_erosion(a)
        img[rim, :3] = (img[rim, :3] * 0.42).astype(np.uint8)
        anc = (R + 1, R // 2 + self.h)
        yy, xx = np.nonzero(a)
        y0, x0 = yy.min(), xx.min()
        return img[y0:yy.max() + 1, x0:xx.max() + 1], (anc[0] - x0, anc[1] - y0)


def pew(length):
    """ławka wzdłuż v, siedzący patrzy na −u (mównica); oparcie od strony wejścia"""
    L = length // 2
    g = Vox(12, L + 3, 34)
    g.box(-7, 6, -L, L, 12, 15, 2); g.box(5, 7, -L, L, 12, 31, 2); g.box(4, 9, -L, L, 30, 33, 2)
    for k in range(-L + 8, L - 4, 14):
        g.put((g.u == 7) & (g.v >= k) & (g.v < k + 8) & (g.z >= 17) & (g.z < 27), -1)                                  # płyciny
    for s in (-1, 1):
        a, b = sorted((s * L, s * (L + 3)))
        g.box(-8, 8, a, b, 0, 22, 2); g.box(3, 9, a, b, 22, 33, 2); g.ell((-5, s * (L + 1.5), 22), (3.4, 2.4, 2.6), 2)
    g.box(-5, 5, -L, L, 2, 4, 2)
    return g


def pulpit():
    """mównica: kamienny trzon, dębowy kosz ze złotym gzymsem, pochylony pulpit z otwartą księgą; mówca za nią (−u)"""
    g = Vox(22, 24, 58)
    rr = np.maximum(np.maximum(np.abs(g.u), np.abs(g.v)), (np.abs(g.u) + np.abs(g.v)) * 0.72)
    g.put((rr < 18) & (g.z < 4)); g.put((rr < 15) & (g.z >= 4) & (g.z < 8)); g.put((rr < 9) & (g.z >= 8) & (g.z < 17))
    g.put((rr < 9 + (g.z - 17) * 0.9) & (g.z >= 17) & (g.z < 25))
    g.put((rr < 16) & (g.z >= 25) & (g.z < 44), 2)
    g.put((rr < 17.5) & (((g.z >= 25) & (g.z < 28)) | ((g.z >= 42) & (g.z < 45))), 1)
    g.put((rr >= 14.5) & (rr < 16) & (np.abs(g.v) < 1.6) & (g.z > 29) & (g.z < 41), 1)                                # złoty krzyż rombów
    g.put((rr >= 14.5) & (rr < 16) & (np.abs(g.v) < 5) & (np.abs(g.z - 36) < 1.5), 1)
    top = 47 + (g.u + 12) * 0.3
    g.put((np.abs(g.u) < 11) & (np.abs(g.v) < 15) & (g.z >= 44) & (g.z < top), 2)
    g.put((np.abs(g.u) < 8) & (np.abs(g.v) < 12) & (np.abs(g.v) > 0.6) & (g.z >= top) & (g.z < top + 2), 4)
    return g


def main():
    d = OUT / 'cathedral'
    d.mkdir(parents=True, exist_ok=True)
    iv, iu = np.mgrid[0:N, 0:N]
    u, v = (iu - MI).astype(np.int64), (iv - MI).astype(np.int64)
    H = np.full((N, N), BASE, np.int32)
    MAT = np.full((N, N), TR.PAVE, np.int8)
    def wall(u0, u1, v0, v1, **kw):
        return dict(dict(u0=u0, u1=u1, v0=v0, v1=v1, base=BASE, eave=BASE + WALL_H, top=BASE + WALL_H, roof='flat', walls='stone',
                         door=None, wins_u=0, wins_v=0, winz=52, winw=16, winh=104, wingap=99, stained=True), **kw)
    walls = [wall(-10, -1, -10, CV + 5, wins_v=3), wall(-10, CU + 5, -10, -1, wins_u=7)]
    # pilastry między oknami
    for k in range(8):
        c = -10 + (CU + 15) / 8 * (k + 0.5)
        walls.append(wall(int(c) - 7, int(c) + 7, 0, 6))
    for k in range(4):
        c = -10 + (CV + 15) / 4 * (k + 0.5)
        walls.append(wall(0, 6, int(c) - 7, int(c) + 7))
    for b in walls:
        m = (u >= b['u0']) & (u <= b['u1']) & (v >= b['v0']) & (v <= b['v1'])
        H[m] = b['top']; MAT[m] = TR.WALL
    dais = (u >= DAIS[0]) & (u < DAIS[1]) & (v >= DAIS[2]) & (v < DAIS[3])
    H[dais] = BASE + 8
    front = ((u >= CU) & (u < CU + 6) & (v >= -10) & (v < CV + 6)) | ((v >= CV) & (v < CV + 6) & (u >= -10) & (u < CU + 6))
    H[front] = BASE + 8; MAT[front] = TR.WALL
    Wd, Hd = 2 * N, N + HU + 8
    R = TR.render(u, v, H, MAT, walls, PALS, Wd, Hd, N, HU, seed=211, dry=True)
    img, dep, kind = R['img'], R['dep'], R['kind']
    pl = lambda a: np.clip(a + MI, 0, N - 1)
    pu_l, pv_l = pl(R['pu']), pl(R['pv'])
    kind[~((R['pu'] >= -10) & (R['pu'] < CU + 6) & (R['pv'] >= -10) & (R['pv'] < CV + 6))] = -1
    pu, pv = R['pu'].astype(np.float32), R['pv'].astype(np.float32)
    ys, xs = np.mgrid[0:Hd, 0:Wd]
    # wysokość piksela nad podłogą: z rzutu y = (u + v + 2 MI) / 2 − h + HU
    zpx = (pu + pv + 2 * MI) / 2 + HU - ys - BASE
    hpx = H[pv_l, pu_l]
    floor = (kind >= 0) & (hpx <= BASE + 8) & (pu >= 0) & (pv >= 0) & (pu < CU) & (pv < CV) & (zpx >= hpx - BASE - 1.5)
    # posadzka: płyty 32×32 w szachownicę (jasny i ciemny kamień), fuga, żyłki
    tu, tv = np.floor(pu / 32), np.floor(pv / 32)
    edge = np.minimum(np.minimum(pu % 32, 31 - pu % 32), np.minimum(pv % 32, 31 - pv % 32))
    chk = (tu + tv) % 2
    vein = np.abs(W.vnoise(pu, pv, 22, 70) - 0.5) < 0.018
    f = 3.5 + 1.5 * chk + 0.8 * (W.vnoise(pu, pv, 30, 71) - 0.5) + 0.5 * (K.hsh(tu, tv, 72) - 0.5) - 1.5 * (edge < 1) - 0.7 * vein
    fl = np.clip(K.ramp(STONE, f.ravel(), True, xs.ravel(), ys.ravel()), 0, 255).reshape(Hd, Wd, 3)
    img[floor] = fl[floor]
    # dywan: od wejścia do stóp podwyższenia i przez nie, złota lamówka, splot i romby
    dv = np.abs(pv - MID)
    car = floor & (dv < CARPET) & (pu > 34)
    e = CARPET - dv
    rf = 2.9 + 0.7 * ((np.floor(pu) + np.floor(pv)) % 3 == 0) + 0.6 * (W.vnoise(pu, pv, 14, 73) - 0.5)
    rf -= 0.9 * ((np.abs((pu % 48) - 24) / 10 + dv / 8 < 1.05) & (np.abs((pu % 48) - 24) / 10 + dv / 8 > 0.75))
    rc = K.ramp(RED, rf.ravel(), True, xs.ravel(), ys.ravel()).reshape(Hd, Wd, 3)
    gc = K.ramp(GOLD, (2.9 + 0.8 * ((pu % 6) < 3)).ravel(), True, xs.ravel(), ys.ravel()).reshape(Hd, Wd, 3)
    col = np.where((e < 1.6)[..., None], RED[0], np.where((e < 4.6)[..., None], gc, np.where((e < 6)[..., None], RED[1], rc)))
    img[car] = col[car]
    # światło: chłodny półmrok, smugi barw witraży na posadzce pod oknami, ciepło świec przy mównicy
    by = K.BAYER[ys % 4, xs % 4]
    light = np.full(pu.shape, 0.8, np.float32) + 0.16 * np.clip(zpx / WALL_H, 0, 1)
    for (a, b) in LIGHTS + [PULPIT]:
        light += 0.34 * np.exp(-((pu - a) ** 2 + (pv - b) ** 2) / 62 ** 2)
    light = np.floor(light * 14 + by) / 14
    tint = np.stack([np.full_like(light, 1.0), np.full_like(light, 0.95), np.full_like(light, 0.92)], -1)
    # witraże świecą – bez przyciemnienia
    sat = img.max(-1) - img.min(-1)
    glass = (kind == TR.WALL) & (sat > 60) & (zpx > 50)
    g_ = img.mean(-1, keepdims=True)
    stone = (kind == TR.WALL) & ~glass                                 # mury wewnątrz: spokojniejszy, jasny kamień
    img[stone] = (img * 0.45 + g_ * 0.55 * np.array([1.04, 1.0, 0.95]))[stone]
    img[~glass] = (img * light[..., None] * tint)[~glass]
    img[glass] = np.clip(img[glass] * 1.22 + 8, 0, 255)
    PAL = K.hexs(['#c83a3a', '#3a5ac8', '#e8c040', '#3aa05a', '#9a4ac8', '#e87a2a'])
    def beam(along, across, centre, k):
        """skośna plama barwnego światła okna: pasy kolorów, zanik w głąb sali"""
        s = along - centre - across * 0.35
        inside = (np.abs(s) < 17) & (across > 12) & (across < 118)
        a = np.where(inside, 0.62 * (1 - (across - 12) / 106), 0)
        a = np.floor(a * 12 + by) / 12
        ci = (np.floor((s + 17) / 6.8) + np.floor(across / 15) + k).astype(int) % len(PAL)
        return np.clip(a, 0, 1), PAL[ci]
    for k in range(7):
        a, c = beam(pu, pv, -10 + (CU + 15) / 8 * (k + 1), k)
        a = np.where(floor, a, 0)[..., None]
        img[:] = img * (1 - a * 0.45) + c * a * 0.62
    W.save_water(d, R, kind, pu_l, pv_l)
    back = (u < 8) | (v < 8)
    bands, _, _ = W.save_layers(d, R, img, kind, dep, H, pu_l, pv_l, MI, no_occ=back | dais)

    # ---------------- siatka chodzenia i obiekty
    NC = N // CELLW
    s = slice(CELLW // 2, None, CELLW)
    Hc, uc, vc = (a[s, s][:NC, :NC] for a in (H, u, v))
    walk = (Hc <= BASE + 8) & (uc >= 12) & (uc < CU - 4) & (vc >= 12) & (vc < CV - 4)
    tiles, props, ents = {}, [], []
    def spr(name, g):
        tiles[name] = g.render(len(tiles))
    def put(name, cu, cv_, h=0, block=(0, 0)):
        nonlocal walk
        (a, anc) = tiles[name]
        x, y = int(cu - cv_ + N) - anc[0], int((cu + cv_ + 2 * MI) // 2 - BASE - h + HU) - anc[1]
        props.append((name, int(x), int(y), int(cu + cv_)))
        walk &= ~((np.abs(uc - cu) < block[0]) & (np.abs(vc - cv_) < block[1]))
    spr('pew', pew(PEWS_V[0][1])); spr('pulpit', pulpit())
    # na przemian wojownik i czarodziej, żaden się nie powtarza; oba rzędy patrzą na ławki
    for k, (a, b) in enumerate(STAT_FAR + STAT_NEAR):
        near, i = k >= 4, k // 2
        g = (WARRIORS if (k + near) % 2 == 0 else WIZARDS)[i](Vox)
        spr(f'posag{k}', g.back() if near else g)
        put(f'posag{k}', a, b, 0, (22, 22))
    seats = []
    for a in PEW_U:
        for (b, L) in PEWS_V:
            put('pew', a, b, 0, (12, L // 2 + 6))
            seats += [dict(u=float(a - 1), v=float(b + q), face=[-1, 0], h=13) for q in (-22, 0, 22)]
    put('pulpit', *PULPIT, 8, (20, 22))
    for (a, b) in LIGHTS:
        hh = 8 if a < DAIS[1] and DAIS[2] <= b < DAIS[3] else 0
        ents.append(dict(k='anim', s=[f'candelab_{q}' for q in range(4)], x=int(a - b + N), y=int((a + b + 2 * MI) // 2 - BASE - hh + HU), z=int(a + b)))
        walk &= np.hypot(uc - a, vc - b) > 9
    # spójność: wszystko wolne musi być osiągalne od wejścia
    lab, _ = ndi.label(walk)
    spawn, exit_ = (CU - 56.0, float(MID)), (CU - 22.0, float(MID))
    cell = lambda p: lab[int((p[1] + MI) // CELLW), int((p[0] + MI) // CELLW)]
    assert cell(spawn) and cell(spawn) == cell(exit_) == cell((PULPIT[0] - 34, MID)) == cell((300, 62)) == cell((300, CV - 62)), 'katedra: brak przejścia'
    walk = lab == cell(spawn)
    Image.fromarray(np.where(walk, Hc + 1, 0).astype(np.uint8)).save(d / 'walk.png')

    # obiekty dopisane do atlasu pasm (jedna grafika na rodzaj, wiele wpisów)
    atl = np.array(Image.open(d / 'bands.webp').convert('RGBA'))
    y0, x0 = atl.shape[0], 0
    hh = max(a.shape[0] for a, _ in tiles.values()) + 1
    atl = np.vstack([atl, np.zeros((hh, atl.shape[1], 4), np.uint8)])
    at = {}
    for nm, (a, _) in tiles.items():
        atl[y0:y0 + a.shape[0], x0:x0 + a.shape[1]] = a
        at[nm] = (int(x0), int(y0), int(a.shape[1]), int(a.shape[0])); x0 += a.shape[1] + 1
    Image.fromarray(atl).save(d / 'bands.webp', lossless=True, quality=100, method=6)
    for (nm, x, y, z) in props:
        ax, ay, w_, h_ = at[nm]
        bands.append(dict(z=z, x=x, y=y, ax=ax, ay=ay, w=w_, h=h_))
    meta = dict(cx=-1, cy=-1, name='Cathedral', biome='interior', W=Wd, H=Hd, X0=N, Y0=HU + MI, OFF=MI, N=N, CELL=CELLW, NC=NC, size=CU,
                bands=bands, ents=ents)
    json.dump(meta, open(d / 'meta.json', 'w'), separators=(',', ':'))
    # podgląd: obraz z obiektami od najdalszych
    pv_ = Image.fromarray(np.dstack([np.clip(img, 0, 255).astype(np.uint8), np.where(kind >= 0, 255, 0).astype(np.uint8)]))
    for (nm, x, y, z) in sorted(props, key=lambda p: p[3]):
        a = Image.fromarray(tiles[nm][0]); pv_.paste(a, (x, y), a)
    (ROOT / 'build_tmp').mkdir(exist_ok=True)
    pv_.save(ROOT / 'build_tmp' / 'preview_cathedral.png')
    if '--bez-swiata' in sys.argv:
        return
    wp = OUT / 'world.json'
    world = json.loads(wp.read_text())
    ints = world['interiors']
    old = ints.get('cathedral', {})
    # drzwi nawy: ściana +u od strony placu (gen. miasta – CHURCH); portal tuż przed nimi, wejście po zadaniu Mitrandusa
    door = dict(cx=1, cy=1, u=float(W.CTR + W.CHURCH[0] + W.CHURCH[2] + 10 - W.C), v=float(W.CTR + W.CHURCH[1] - W.C))
    walk_pts = [[150.0, MID, 6.0], [420.0, MID, 5.0], [610.0, MID, 7.0], [610.0, 62.0, 4.0], [420.0, 62.0, 6.0], [150.0, 62.0, 4.0]]
    ints['cathedral'] = dict(old, dir='cathedral', name='Cathedral', spawn=list(spawn), exit=list(exit_), floor=BASE, door=door, back=[20.0, 0.0],
                             seats=seats, staff=[dict(name='Dagastus', u=150.0, v=MID, h=BASE, role='talk', face=[1, 0],
                                                      look=dict(race='undead', cls='wizard', gender='male'), route=dict(pts=walk_pts, speed=11.0),
                                                      lines=['Ask me a question. I will try to find the answer.'])])
    wp.write_text(json.dumps(world, separators=(',', ':')))
    print('katedra zapisana', len(bands), 'pasm', atl.shape)


if __name__ == '__main__':
    main()
