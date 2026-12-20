"""Własne budynki: kuźnia w Stilden i port z molo (zamiast modeli paczki budynki_v3). Modele wokselowe budowane tutaj,
renderowane silnikiem wokselowym paczki (art_source/budynki_v3/engine.py – rzut, światło, cienie) w skali drobniejszej niż
paczka: 1 woksel = 2 teksele (piksel renderu = piksel gry, bez powiększania), kolory z palet domów Stilden
(tools/terrain.py: tynk, belki muru pruskiego, kamienny parter, dachówka, bale, gont).
- kuźnia: dom z muru pruskiego na kamiennym parterze, dach z pomarańczowej dachówki; przy nim otwarta wiata na słupach
  (dach pulpitowy): piec z paleniskiem (żar), okap i komin ponad dach (dym rysuje gra), kowadło na pniu, beczka do
  hartowania, węgiel, stojak z narzędziami, bruk pod wiatą;
- workshop: warsztat oblężniczy w rogu miasta (hala z wielkimi wrotami, katapulta, żuraw, belki, stół z planami);
- port: drewniana szopa szkutnicza z bali (dach z gontu, wrota od strony morza), pochylnia z łodzią w budowie (stępka,
  wręgi, pierwsze pasy poszycia), stos desek, beczka smoły, nabrzeże z desek wzdłuż brzegu, molo z głowicą w morze
  (pale, pachołki, latarnia).
Pocięcie na części z własną głębią i arkusze jak w structures.py (część 0 – podłoga i pomost pod postaciami).
Siatka chodzenia gry ma pola 4×4 teksele = 2×2 woksele: w json pola blokujące, pomost, środki części i punkty podane
w jednostkach 4 teksele (jak dotąd – src/data/structures.ts bez zmian).
Uruchomienie: .venv/bin/python tools/forge_pack/buildings2.py forge|port|workshop [szybko]"""
import importlib
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / 'art_source' / 'budynki_v3'
SCR = Path('/private/tmp/claude-501/s/554430320396/scratchpad')
GROUND = 8          # wierzch gruntu: warstwa z = 7 to podłoga (bruk, deski), budowla od z = 8

sys.path.insert(0, str(PACK))
sys.path.insert(0, str(ROOT / 'tools'))
import pixelkit as K                     # noqa: E402  (palety i rampy domów Stilden – tools/terrain.py)
E = importlib.import_module('engine')
E.CRISP = True

# ---- materiały w barwach Stilden
TIMB, PLAS, STONEB, TILE, LOGW, SHING, COBB, BRICK, SHUTR, GLASS, HAY, DOORW = 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101
E.PAL.update({
    TIMB: [(92, 56, 28), (84, 50, 25), (100, 62, 32)],          # belki (WD)
    PLAS: [(226, 216, 190), (218, 208, 182), (232, 224, 200)],  # tynk (PL)
    STONEB: [(162, 154, 148), (162, 154, 148), (162, 154, 148)],  # mur miasta (WL, ciosy w teksturze)
    TILE: [(180, 82, 42), (172, 78, 40), (186, 86, 44)],         # dachówka (RF)
    LOGW: [(150, 92, 44), (140, 84, 40), (160, 100, 50)],         # bale (LOG)
    SHING: [(112, 82, 56), (102, 74, 50), (122, 90, 62)],         # gont (RB)
    COBB: [(150, 138, 118), (150, 138, 118), (150, 138, 118)],     # bruk (wycinek placu)
    BRICK: [(158, 82, 58), (146, 74, 52), (170, 92, 64)],
    SHUTR: [(44, 90, 64), (40, 82, 58), (50, 98, 70)],            # okiennice (SHUT)
    GLASS: [(58, 72, 92), (52, 64, 84), (64, 78, 100)],
    HAY: [(214, 184, 112), (204, 172, 100), (222, 194, 124)],
    DOORW: [(138, 90, 50), (138, 90, 50), (138, 90, 50)],          # drzwi domów (K.DR, deski w teksturze)
})
E.PAL[E.WOOD] = [(118, 74, 38), (108, 68, 34), (126, 80, 42)]
E.PAL[E.PLANK] = [(170, 120, 72), (160, 110, 66), (178, 128, 78)]
E.PAL[E.HULL] = [(132, 86, 48), (122, 78, 44), (140, 92, 52)]


# dachówka jak w domach Stilden (tools/terrain.py: RF – ciepła terakota, rzędy co 4 teksele, styki co 5, mech)
RF = K.hexs(['#2e1610', '#4e2216', '#72301c', '#963f22', '#b4522a', '#cc6a34', '#e08844', '#f0aa62'])
# bruk spod fontanny: wycinek terenu placu (bez cieni), próbkowany pikselami ekranu – ten sam wzór co chodnik w mieście
_PAVE = None


def pave_patch():
    global _PAVE
    if _PAVE is None:
        im = np.asarray(Image.open(ROOT / 'assets/generated/world/c11/ground.webp').convert('RGB'), np.float32)
        _PAVE = im[980:1080, 1386:1546]
    return _PAVE


def _shade(col, sel, m):
    """jasność oświetlenia silnika względem barwy bazowej materiału (cienie, strony)"""
    base = np.mean(E.PAL[m][0])
    return (col[sel].mean(1) / base)[:, None]


def _pix(x, y, z):
    """piksel ekranu renderu (rzut silnika: px = 2N + 2(x − y), py = 2Z + x + y − 2z); punkt trafienia leży w środku
    piksela (+0,5), więc floor – round dawał co drugi piksel podwójny (rozmyty bruk)"""
    return (np.floor(2 * E.N + 2 * (x - y) + 1e-6).astype(int), np.floor(2 * E.Z + x + y - 2 * z + 1e-6).astype(int))


# piksele bruku ostatniego renderu (indeksy obrazu): wierzch – odtwarzany po wyostrzeniu, boki – przezroczyste
# (podłoga leży na gruncie gry, jej 2-pikselowa krawędź wyglądała jak podest)
COBB_PIX = {'top': np.zeros(0, int), 'side': np.zeros(0, int)}


def extra_textures(col, m, face, x, y, z, u, side):
    """tekstury nowych materiałów (wstrzykiwane do render silnika paczki)"""
    tl = m == TILE                                                        # dachówka: rzędy (z), dachówki wzdłuż kalenicy (y)
    if tl.any():
        px, py = _pix(x[tl], y[tl], z[tl])
        zz, al = z[tl] * 2, y[tl] * 2                                      # w tekselach; kalenica wzdłuż y

        trow = np.floor(zz / 4); tl_ = (zz % 4) / 4
        tcol = np.floor((al + (trow % 2) * 2.5) / 5)
        seam = ((al + (trow % 2) * 2.5) % 5) < 0.9
        ri = 4.0 + 1.2 * (K.hsh(trow, tcol, 75) - 0.5) - 1.6 * (tl_ < 0.25) + 0.7 * (tl_ > 0.7) - 0.8 * seam
        c = K.ramp(RF, ri, True, px % 4, py % 4).astype(np.float32)
        mossn = K.vnoise(al, zz * 1.3, 9, 97)
        moss = (mossn > 0.8) & (K.hsh(np.floor(al), np.floor(zz), 98) > 0.45)
        c = np.where(moss[:, None], K.ramp(K.G, 2.0 + 4.0 * (mossn - 0.8), True, px % 4, py % 4), c)
        col[tl] = c * _shade(col, tl, TILE) * 1.05
    cb = (m == COBB) & (face == 0)                                         # bruk jak przy fontannie
    hid = E._VOX[0]
    COBB_PIX['top'], COBB_PIX['side'] = hid[cb], hid[(m == COBB) & side]
    if cb.any():
        P = pave_patch()
        px, py = _pix(x[cb], y[cb], z[cb])
        h, w = P.shape[:2]
        qx, qy = px % (2 * w), py % (2 * h)
        qx = np.where(qx >= w, 2 * w - 1 - qx, qx); qy = np.where(qy >= h, 2 * h - 1 - qy, qy)
        col[cb] = P[qy, qx] * np.clip(_shade(col, cb, COBB), 0, 1.15)
    st = (m == STONEB) & side                                              # mur jak w mieście: ciosy, rzędy różnej wysokości
    if st.any():
        px, py = _pix(x[st], y[st], z[st])
        zz, al = z[st] * 2, u[st] * 2
        row = np.floor(zz / 6); lz = (zz % 6) / 6
        bw = 10 + 12 * K.hsh(row, 61); off = K.hsh(row, 62) * 23
        cid = np.floor((al + off) / bw); la = ((al + off) % bw) / bw
        bh = K.hsh(row, cid, 6)
        wi = 2.8 + 1.8 * bh + 1.3 * (lz > 0.78) - 1.1 * (lz < 0.18) + 0.6 * (la < 0.12) - 0.5 * (la > 0.9)
        joint = (lz < 0.12) | (la < 0.08)
        wi = np.where(joint, 0.9, wi)
        c = K.ramp(K.WL, wi, True, px % 4, py % 4).astype(np.float32)
        warm = bh > 0.66
        c = np.where((warm & ~joint)[:, None], K.ramp(K.CB, wi - 0.3, True, px % 4, py % 4), c)
        col[st] = c * _shade(col, st, STONEB) * 1.05
    dw = (m == DOORW)                                                      # drzwi jak w domach: pionowe deski, poprzeczki
    if dw.any():
        px, py = _pix(x[dw], y[dw], z[dw])
        zz, al = z[dw] * 2, u[dw] * 2
        seam = (al % 4.5) < 1
        di = np.where(seam, 0.6, 2.6 + 1.2 * ((zz - 16) % 11 < 1))
        col[dw] = K.ramp(K.DR, di, True, px % 4, py % 4).astype(np.float32) * _shade(col, dw, DOORW)
    tp = (m == STONEB) & (face == 0)                                       # wierzch kamienia (czapa komina, cokół)
    col[tp] *= 0.95
    sg = m == SHING
    col[sg & (((x % 1.5) < 0.45) | (((y + (np.floor(x / 1.5) % 2) * 0.75) % 1.5) < 0.4))] *= 0.8
    lg = (m == LOGW) & side                                               # bale: szczelina co 2 i zaokrąglenie
    col[lg & ((z % 2) < 0.45)] *= 0.62
    col[lg & ((z % 2) > 1.5)] *= 1.1
    col[(m == LOGW) & (face == 0)] *= 1.08
    br = (m == BRICK) & side
    col[br & (((z % 1) < 0.3) | ((((u + (np.floor(z) % 2) * 0.75) % 1.5) < 0.3)))] *= 0.72
    pl = (m == PLAS) & side
    hp = E.hash3(np.floor(u * 2).astype(int), np.floor(z * 2).astype(int), np.full(z.shape, 9))
    col[pl & (hp < 0.08)] *= 0.93
    tb = (m == TIMB)
    col[tb & (((u * 2.0 + z * 0.4) % 2) < 0.3)] *= 0.86
    sh = (m == SHUTR) & side
    col[sh & ((u % 1) < 0.3)] *= 0.8
    hy = m == HAY
    col[hy & (((u * 3 + z) % 2) < 0.6)] *= 0.86
    return col


def patch_engine():
    """render silnika z mapą trafionych wokseli i tekstur nowych materiałów"""
    import inspect
    src = inspect.getsource(E.render).replace('def render(', 'def _render_vox(', 1)
    key = '    var = (hash3(vx, vy, vz) * 3).astype(int) % 3'
    assert key in src
    src = src.replace(key, "    globals()['_VOX'] = (hidx, vx, vy, vz, W, H)\n" + key)
    key2 = '    # gate highlights'
    assert key2 in src
    src = src.replace(key2, '    col = _EXTRA(col, m, face, x, y, z, u, side)\n' + key2)
    E._EXTRA = extra_textures
    exec(src, E.__dict__)


def render_vox(G, A):
    img = E._render_vox(G, A)
    hidx, vx, vy, vz, W, H = E._VOX
    vox = np.full((H * W, 3), -1, np.int32)
    vox[hidx] = np.stack([vx, vy, vz], 1)
    return img, vox.reshape(H, W, 3)


# ---------------------------------------------------------------- budowanie
class Model:
    """model w jednostkach bazowych (współrzędne jak w projekcie budynku), zapisywany w drobnej siatce S razy gęstszej
    (S – powiększenie budowli; 1 woksel siatki = 2 teksele gry). Bryły (box, put) – zaokrąglone do siatki; krzywe
    (dach, szczyty, beczki, kadłub) liczone wprost w drobnej siatce – schodki dachu mają 1 woksel siatki."""

    def __init__(self, n, z, S=1.0):
        self.S, self.Cb = S, n // 2
        self.N = int(np.ceil(n * S / 2)) * 2
        self.Z = int(np.ceil(z * S))
        self.C = self.N // 2
        self.G = np.zeros((self.N, self.N, self.Z), np.int16)
        self.A = np.ones((self.N, self.N, self.Z), np.float32)

    # bazowe → drobne (dolna granica komórki bazowej)
    def fx(self, x):
        return self.C + int(np.floor((x - self.Cb) * self.S + 1e-6))

    def fz(self, z):
        return GROUND + int(np.floor((z - GROUND) * self.S + 1e-6))

    def bx(self, xf):
        """środek drobnego woksela → współrzędna bazowa"""
        return self.Cb + (xf + 0.5 - self.C) / self.S

    def bz(self, zf):
        return GROUND + (zf + 0.5 - GROUND) / self.S

    def rng(self, a0, a1, z=False):
        f = self.fz if z else self.fx
        lo, hi = f(a0), max(f(a0), f(a1 + 1) - 1)
        lim = self.Z if z else self.N
        return max(lo, 0), min(hi, lim - 1)

    def box(self, x0, x1, y0, y1, z0, z1, m):
        (a, b), (c, d), (e, f) = self.rng(x0, x1), self.rng(y0, y1), self.rng(z0, z1, True)
        if b >= a and d >= c and f >= e:
            self.G[a:b + 1, c:d + 1, e:f + 1] = m

    def put(self, x, y, z, m):
        self.box(x, x, y, y, z, z, m)

    def putf(self, x, y, z, m):
        """jeden drobny woksel w punkcie bazowym (x, y, z) – krzywe"""
        xf, yf = self.C + int(np.floor((x - self.Cb) * self.S)), self.C + int(np.floor((y - self.Cb) * self.S))
        zf = GROUND + int(np.floor((z - GROUND) * self.S))
        if 0 <= xf < self.N and 0 <= yf < self.N and 0 <= zf < self.Z:
            self.G[xf, yf, zf] = m

    def shade(self, x0, x1, y0, y1, z0, z1, v):
        (a, b), (c, d), (e, f) = self.rng(x0, x1), self.rng(y0, y1), self.rng(z0, z1, True)
        self.A[a:b + 1, c:d + 1, e:f + 1] = v

    def cells(self, x0, x1, y0, y1, z0, z1):
        """drobne woksele bryły bazowej z ich środkami w jednostkach bazowych"""
        (a, b), (c, d), (e, f) = self.rng(x0, x1), self.rng(y0, y1), self.rng(z0, z1, True)
        for xf in range(a, b + 1):
            for yf in range(c, d + 1):
                for zf in range(e, f + 1):
                    yield xf, yf, zf, self.bx(xf), self.bx(yf), self.bz(zf)

    def gable(self, x0, x1, y0, y1, z0, axis, m, slope=0.8, ridge=None, ends=None):
        """dach dwuspadowy nad prostokątem (z okapem); kalenica wzdłuż osi axis ('x' / 'y'); liczony w drobnej siatce"""
        (ax0, ax1) = self.rng(x0, x1) if axis == 'y' else self.rng(y0, y1)
        (bl0, bl1) = self.rng(y0, y1) if axis == 'y' else self.rng(x0, x1)
        cf = (ax0 + ax1 + 1) / 2
        halff = (ax1 + 1 - ax0) / 2
        z0f = self.fz(z0)
        th = max(2, int(round(2 * self.S)))
        for a in range(ax0, ax1 + 1):
            h = z0f + int(round((halff - abs(a + 0.5 - cf)) * slope))
            for zz in range(max(z0f, h - th + 1), min(h, self.Z - 1) + 1):
                if axis == 'y':
                    self.G[a, bl0:bl1 + 1, zz] = m
                else:
                    self.G[bl0:bl1 + 1, a, zz] = m
            if ridge and abs(a + 0.5 - cf) < self.S:
                for zz in range(h + 1, min(h + int(np.ceil(self.S)), self.Z - 1) + 1):
                    if axis == 'y':
                        self.G[a, bl0:bl1 + 1, zz] = ridge
                    else:
                        self.G[bl0:bl1 + 1, a, zz] = ridge
        across = (x0, x1) if axis == 'y' else (y0, y1)
        return (across[1] - across[0]) / 2, (across[0] + across[1]) / 2

    def gable_wall(self, axis, fixed, a0, a1, z0, m, slope=0.8):
        """trójkąt szczytu w ścianie o stałym y (axis 'y') albo x (axis 'x')"""
        lo, hi = self.rng(a0, a1)
        fl, fh = self.rng(fixed, fixed)
        cf = (lo + hi + 1) / 2
        halff = (hi + 1 - lo) / 2
        z0f = self.fz(z0)
        for a in range(lo, hi + 1):
            h = z0f + int(round((halff - abs(a + 0.5 - cf)) * slope)) - 1
            if h < z0f:
                continue
            if axis == 'x':
                self.G[fl:fh + 1, a, z0f:h + 1] = m
            else:
                self.G[a, fl:fh + 1, z0f:h + 1] = m


def timber_frame(M, axis, fixed, a0, a1, z0, z1, step=8):
    """mur pruski na ścianie: słupy co step, podwalina i oczep, zastrzały w skrajnych polach"""
    def p(a, z):
        if axis == 'x':
            M.put(fixed, a, z, TIMB)
        else:
            M.put(a, fixed, z, TIMB)
    for z in range(z0, z1 + 1):
        for a in list(range(a0, a1 + 1, step)) + [a1]:
            p(a, z)
    for a in range(a0, a1 + 1):
        p(a, z0); p(a, z1)
        p(a, (z0 + z1) // 2)
    # zastrzały: pierwsze i ostatnie pole
    for (s, e) in ((a0, min(a0 + step, a1)), (max(a1 - step, a0), a1)):
        n = e - s
        for k in range(n + 1):
            z = z0 + int(round(k * ((z1 - z0) // 2) / max(n, 1)))
            p(s + k if s == a0 else e - k, z)


def window(M, axis, fixed, a, z, w=4, h=6, shutters=True):
    """okno: szyba, rama, okiennice po bokach (na ścianie o stałym x lub y, lico zewnętrzne)"""
    for da in range(-1, w + 1):
        for dz in range(-1, h + 1):
            edge = da in (-1, w) or dz in (-1, h)
            m = TIMB if edge else GLASS
            if axis == 'x':
                M.put(fixed, a + da, z + dz, m)
            else:
                M.put(a + da, fixed, z + dz, m)
    if shutters:
        for sa in (a - 3, a - 2, a + w + 1, a + w + 2):
            for dz in range(0, h):
                if axis == 'x':
                    M.put(fixed + 1, sa, z + dz, SHUTR)
                else:
                    M.put(sa, fixed + 1, z + dz, SHUTR)


def house_door(M, yface, xc):
    """drzwi jak w domach Stilden (tools/terrain.py): 22 × 45 tekseli + półkolisty łuk, drewniana ościeżnica 3 teksele,
    deski i poprzeczki w teksturze DOORW, gałka; w drobnej siatce (1 woksel = 2 teksele), na licu +y o stałym y"""
    yf = M.rng(yface, yface)[1]
    xcf = M.C + (xc - M.Cb) * M.S                                         # środek drzwi w drobnej siatce
    z0 = M.fz(8)
    hw, dh, fr = 5.5, 22.5, 1.5                                            # pół-szerokość, wysokość do łuku, ościeżnica
    for xf in range(int(xcf - hw - fr - 1), int(xcf + hw + fr + 2)):
        a = xf + 0.5 - xcf
        for zf in range(z0, z0 + int(dh + hw + fr + 2)):
            zb = zf + 0.5 - z0
            inner = abs(a) < hw and (zb < dh or a * a + (zb - dh) ** 2 < hw * hw)
            outer = abs(a) < hw + fr and (zb < dh or a * a + (zb - dh) ** 2 < (hw + fr) ** 2)
            if inner:
                M.G[xf, yf, zf] = DOORW
                M.G[xf, yf - 1, zf] = DOORW
            elif outer:
                M.G[xf, yf, zf] = TIMB
    M.G[int(xcf + 2.5), yf, z0 + 11] = E.IRON                              # gałka


def barrel(M, x, y, z0, h=7, r=2.2, top=None):
    for xf, yf, zf, xb, yb, zb in M.cells(int(x - r - 1), int(x + r + 1), int(y - r - 1), int(y + r + 1), z0, z0 + h - 1):
        d = np.hypot(xb - x, yb - y)
        t = (zb - z0) / h
        bulge = r + 0.5 * np.sin(np.pi * t)
        if d < bulge:
            hoop = (abs(t - 0.2) < 0.07 or abs(t - 0.8) < 0.07) and d > bulge - 1
            M.G[xf, yf, zf] = top if (top is not None and t > 1 - 1 / h and d < r) else (E.IRON if hoop else E.WOOD)


def build_forge():
    M = Model(112, 96, 2.0)
    B = E
    # bruk: podwórze kuźni pod wiatą i przed nią
    M.box(22, 90, 36, 78, 7, 7, COBB)
    # dom: x 26..55, y 40..71; kamienny parter 8..17, mur pruski 18..38
    X0, X1, Y0, Y1 = 26, 55, 40, 71
    M.box(X0, X1, Y0, Y1, 8, 17, STONEB)
    M.box(X0, X1, Y0, Y1, 18, 38, PLAS)
    M.box(X0 + 1, X1 - 1, Y0 + 1, Y1 - 1, 9, 38, 0)                       # wnętrze puste (nie widać, ale lżej)
    M.box(X0 - 1, X1 + 1, Y0 - 1, Y1 + 1, 8, 8, STONEB)                   # cokół
    for (ax, fx, a0, a1) in (('x', X1, Y0, Y1), ('y', Y1, X0, X1), ('x', X0, Y0, Y1), ('y', Y0, X0, X1)):
        timber_frame(M, ax, fx, a0, a1, 18, 38)
    # drzwi frontowe (lico +y), okna
    house_door(M, Y1, 39.5)
    window(M, 'y', Y1, 29, 22, 4, 7)
    window(M, 'y', Y1, 47, 22, 4, 7)
    window(M, 'y', Y1, 47, 11, 4, 4, shutters=False)
    window(M, 'x', X1, 60, 23, 4, 6)                                       # nad wiatą (lico +x)
    window(M, 'x', X0, 46, 22, 4, 7, shutters=False)                       # tył (lica −x, −y)
    window(M, 'x', X0, 58, 22, 4, 7, shutters=False)
    window(M, 'y', Y0, 32, 22, 4, 7, shutters=False)
    window(M, 'y', Y0, 45, 22, 4, 7, shutters=False)
    # dach domu: kalenica wzdłuż y, szczyty od ±y
    half, c = M.gable(X0 - 2, X1 + 2, Y0 - 2, Y1 + 2, 39, 'y', TILE, slope=0.85, ridge=TIMB)
    for fy in (Y0, Y1):
        M.gable_wall('y', fy, X0, X1, 39, PLAS, slope=0.85)
        for xx in range(X0, X1 + 1, 6):                                    # pionowe belki szczytu
            for zz in range(39, 39 + int((half - abs(xx + 0.5 - c - 0.5)) * 0.85)):
                M.put(xx, fy, zz, TIMB)
    window(M, 'y', Y1, 39, 42, 3, 4, shutters=False)
    # wiata: x 56..84, y 42..70, dach pulpitowy z 37 (przy ścianie) do 28 (na zewnątrz)
    S0, S1, T0, T1 = 56, 84, 42, 70
    def zroof(xb):                                                         # dach pulpitowy: 38 przy ścianie → 33 na końcu
        return 38 - (xb - S0) * 5 / (S1 + 2 - S0)
    for xf, yf, zf, xb, yb, zb in M.cells(S0, S1 + 2, T0 - 1, T1 + 1, 8, 40):
        zr = zroof(xb)
        if zr - 1.6 <= zb < zr + 0.4:
            M.G[xf, yf, zf] = TIMB if (xb > S1 + 2 and zb < zr - 0.6) else TILE
        elif zb < zr - 1.6:
            M.A[xf, yf, zf] = 0.86                                         # cień pod wiatą
    for py in (T0, (T0 + T1) // 2, T1):                                    # słupy i oczep
        M.box(S1 - 1, S1, py - 1, py, 8, 31, TIMB)
        M.box(S1 - 1, S1, py - 1, py, 8, 8, STONEB)
    M.box(S1 - 1, S1, T0 - 1, T1, 31, 32, TIMB)
    for py in (T0, T1):                                                    # zastrzały pod oczepem
        for k in range(4):
            M.put(S1 - 1, py + (k if py == T0 else -k), 30 - k, TIMB)
    # piec przy otwartym froncie wiaty: x 58..68, y 57..67; palenisko od +y (od ulicy)
    M.box(58, 68, 57, 67, 8, 20, STONEB)
    M.box(60, 66, 65, 67, 11, 16, 0)                                       # otwór paleniska
    M.box(60, 66, 63, 64, 11, 16, B.EMBER)
    M.box(61, 65, 65, 66, 11, 11, B.COAL)
    M.box(62, 64, 65, 65, 12, 12, B.EMBER)
    M.box(59, 67, 67, 67, 17, 17, BRICK)                                   # łuk nad paleniskiem
    M.box(58, 68, 67, 68, 10, 10, STONEB)                                  # płyta przed paleniskiem
    for z in range(21, 28):                                                # okap zwężający się w komin
        k = (z - 21) // 2
        M.box(58 + k // 2, 68 - k // 2, 57 + k // 2, 67 - k, z, z, STONEB)
    M.box(60, 65, 58, 63, 28, 62, STONEB)                                   # komin przez dach, ponad kalenicę domu
    M.box(59, 66, 57, 64, 63, 64, STONEB)                                  # czapa komina
    M.box(61, 64, 59, 62, 63, 64, 0)
    M.box(61, 64, 59, 62, 62, 62, B.COAL)
    # miech obok pieca
    M.box(58, 62, 49, 54, 8, 12, B.LEATHER)
    M.box(58, 62, 49, 54, 13, 13, B.WOOD)
    M.box(63, 64, 51, 52, 11, 11, B.WOOD)
    # kowadło na pniu przy narożu wiaty
    M.box(71, 75, 62, 66, 8, 12, B.BARK)
    M.box(71, 75, 62, 66, 12, 12, B.WOOD)
    M.box(70, 77, 63, 64, 15, 16, B.IRON)
    M.box(72, 75, 62, 65, 13, 14, B.IRON)
    M.box(78, 79, 63, 64, 16, 16, B.IRON)                                  # róg
    M.box(73, 75, 63, 64, 17, 17, B.EMBER)                                 # rozżarzone żelazo
    # beczka do hartowania, węgiel, narzędzia
    barrel(M, 79.5, 47.5, 8, 8, 2.6, top=B.WATER)
    M.box(66, 72, 43, 46, 8, 9, B.COAL)
    M.box(67, 71, 44, 45, 10, 10, B.COAL)
    M.box(56, 56, 43, 52, 22, 23, B.WOOD)                                  # półka z narzędziami na ścianie domu
    for k, ty in enumerate((44, 46, 48, 50)):
        M.box(57, 57, ty, ty, 14, 21, B.WOOD if k % 2 else B.IRON)
        M.box(57, 57, ty, ty, 13 + (k % 2) * 7, 14 + (k % 2) * 7, B.IRON)
    # sztaby i skrzynia z rudą przed wiatą
    M.box(80, 83, 62, 66, 8, 11, B.WOOD)
    M.box(81, 82, 63, 65, 12, 12, B.ROCKDK)
    M.box(81, 81, 64, 64, 13, 13, B.ROCK)
    return M, dict(hearth=(63.5, 73.5), anvil=(71.0, 73.5), smoke=(63.0, 61.0, 65), golin=(78.5, 72.5))


def build_port():
    M = Model(140, 72, 1.4)
    B = E
    # cały port na drewnianej platformie (bez prześwitującej trawy): y 12..65, x 6..114, rama i pale pod spodem
    M.box(6, 114, 12, 65, 7, 7, B.PLANK)
    M.box(6, 114, 12, 65, 6, 6, B.WOOD)
    for x in range(6, 115, 12):
        M.box(x, x + 1, 64, 65, 2, 6, B.WOOD)
    for y in range(12, 66, 12):
        M.box(6, 7, y, y + 1, 2, 6, B.WOOD)
        M.box(113, 114, y, y + 1, 2, 6, B.WOOD)
    # nabrzeże z desek wzdłuż brzegu: y 54..65, x 8..112; krawędź z belki, pachołki
    M.box(8, 112, 54, 65, 7, 7, B.PLANK)
    M.box(8, 112, 54, 65, 6, 6, B.WOOD)
    M.box(8, 112, 65, 65, 6, 7, B.WOOD)
    for x in range(12, 113, 26):
        if 46 <= x <= 64:
            continue
        M.box(x, x + 1, 64, 65, 8, 10, B.WOOD)
        M.box(x, x + 1, 64, 65, 3, 5, B.WOOD)
    # molo: x 50..61, y 66..125; głowica x 34..77, y 126..137
    M.box(50, 61, 66, 125, 7, 7, B.PLANK)
    M.box(34, 77, 126, 137, 7, 7, B.PLANK)
    M.box(50, 61, 66, 125, 6, 6, B.WOOD)
    M.box(34, 77, 126, 137, 6, 6, B.WOOD)
    for y in range(70, 126, 18):                                           # pale i słupki na krawędziach
        for x in (50, 60):
            M.box(x, x + 1, y, y + 1, 2, 5, B.WOOD)
            M.box(x, x + 1, y, y + 1, 8, 9, B.WOOD)
    for (x, y) in ((34, 126), (76, 126), (34, 136), (76, 136), (46, 136), (64, 136)):
        M.box(x, x + 1, y, y + 1, 2, 5, B.WOOD)
        M.box(x, x + 1, y, y + 1, 8, 10, B.WOOD)
    # latarnia na głowicy
    M.box(76, 77, 130, 131, 8, 24, B.WOOD)
    M.box(73, 77, 130, 131, 24, 24, B.WOOD)
    M.box(73, 74, 130, 131, 20, 22, B.GLOW)
    M.box(73, 74, 130, 131, 23, 23, B.IRON)
    # zwój liny i beczka na głowicy
    for a in range(16):
        t = a / 16 * 2 * np.pi
        M.putf(70 + 2.2 * np.cos(t), 129 + 2.2 * np.sin(t), 8.2, B.ROPE)
    barrel(M, 40.5, 129.5, 8, 7, 2.2, top=B.WOOD)
    # szopa szkutnicza z bali: x 10..45, y 16..51; wrota od morza (+y)
    X0, X1, Y0, Y1 = 10, 45, 16, 51
    M.box(X0, X1, Y0, Y1, 8, 9, STONEB)
    M.box(X0, X1, Y0, Y1, 10, 31, LOGW)
    M.box(X0 + 1, X1 - 1, Y0 + 1, Y1 - 1, 8, 31, 0)
    M.box(X0 + 1, X1 - 1, Y0 + 1, Y1 - 1, 7, 7, B.PLANK)
    for (cx, cy) in ((X0, Y0), (X1, Y0), (X0, Y1), (X1, Y1)):              # wystające końce bali na narożach
        for z in range(10, 32, 2):
            M.put(cx + (1 if cx == X1 else -1), cy, z, LOGW)
            M.put(cx, cy + (1 if cy == Y1 else -1), z, LOGW)
    half, c = M.gable(X0 - 3, X1 + 3, Y0 - 2, Y1 + 3, 32, 'y', SHING, slope=0.75, ridge=B.WOOD)
    for fy in (Y0, Y1):
        M.gable_wall('y', fy, X0, X1, 32, B.PLANK, slope=0.75)
    # wrota (otwarte, ciemne wnętrze) i belka nad nimi
    M.box(19, 36, Y1, Y1, 8, 27, 0)
    M.shade(19, 36, Y0 + 1, Y1, 8, 31, 0.45)
    M.box(18, 37, Y1, Y1, 28, 29, B.WOOD)
    M.box(18, 18, Y1, Y1, 8, 27, B.WOOD)
    M.box(37, 37, Y1, Y1, 8, 27, B.WOOD)
    M.box(16, 17, Y1 + 1, Y1 + 2, 8, 26, B.WOOD)                           # skrzydło wrót otwarte na zewnątrz
    M.box(38, 39, Y1 + 1, Y1 + 2, 8, 26, B.WOOD)
    # w środku: łódź pod pokryciem (dziób widoczny), deski
    M.box(24, 31, 36, 50, 8, 10, B.HULL)
    M.box(25, 30, 37, 49, 11, 11, B.HULL)
    window(M, 'x', X1, 24, 17, 4, 6, shutters=False)
    window(M, 'x', X1, 36, 17, 4, 6, shutters=False)
    M.box(X1 + 1, X1 + 1, 30, 32, 26, 28, B.GLOW)                          # latarnia przy szopie
    M.box(X1 + 1, X1 + 1, 31, 31, 29, 29, B.IRON)
    # pochylnia: x 56..92, y 20..53 – pomost z desek, prowadnice, łódź w budowie na kozłach
    M.box(56, 92, 20, 53, 7, 7, B.PLANK)
    for x in (64, 84):
        M.box(x, x + 1, 20, 53, 8, 8, B.WOOD)
    KX = 74.5
    L0, L1 = 22, 51                                                        # łódź: rufa y 22, dziób y 51 (od morza)
    for y in (25, 33, 41, 48):                                             # kozły pod kadłubem
        M.box(70, 79, y, y + 1, 8, 9, B.WOOD)
    M.box(74, 75, L0, L1, 10, 11, E.IRON if False else B.WOOD)            # stępka
    M.box(74, 75, L1, L1 + 1, 10, 24, B.WOOD)                              # dziobnica
    M.box(74, 75, L0 - 1, L0, 10, 21, B.WOOD)                              # tylnica

    def half_w(y):
        t = (y - L0) / (L1 - L0)
        return 9.5 * np.sin(np.pi * min(max(t, 0.02), 0.98)) ** 0.7

    def hull_z(dx, w):
        return 11 + 9 * (abs(dx) / max(w, 1)) ** 2

    st = 0.5 / M.S                                                         # krok próbkowania: pół drobnego woksela
    for y0 in range(L0 + 2, L1 - 1, 3):                                    # wręgi (ciemne, od stępki do burty z = 23)
        for y in np.arange(y0, y0 + 1, st):
            w = half_w(y)
            for dx in np.arange(-w, w + 0.01, st):
                M.putf(KX + dx, y, hull_z(dx, w), B.WOOD)
            for side in (-1, 1):
                for z in np.arange(hull_z(w, w), 23.5, st):
                    M.putf(KX + side * w, y, z, B.WOOD)
    for y in np.arange(L0 + 1, L1, st):                                    # poszycie: dolne pasy (jasne deski)
        w = half_w(y)
        for dx in np.arange(-w, w + 0.01, st):
            z = hull_z(dx, w)
            if z <= 15.5:
                M.putf(KX + dx, y, z, B.PLANK)
        for side in (-1, 1):                                               # górna listwa burty
            for z in np.arange(23, 24, st):
                M.putf(KX + side * w, y, z, B.WOOD)
    # stos desek, kozioł, beczka smoły
    for k in range(4):
        M.box(87, 91, 24 + k, 44 - k, 8 + k, 8 + k, B.PLANK)
    barrel(M, 61.5, 26.5, 8, 7, 2.2, top=B.COAL)
    M.box(58, 63, 44, 45, 10, 10, B.WOOD)                                  # kozieł do piłowania
    for (x, y) in ((58, 44), (63, 44), (58, 45), (63, 45)):
        M.box(x, x, y, y, 8, 9, B.WOOD)
    # skrzynie i beczki na nabrzeżu
    M.box(96, 101, 55, 60, 8, 12, B.WOOD)
    M.box(97, 100, 56, 59, 13, 13, B.PLANK)
    M.box(102, 105, 57, 60, 8, 10, B.PLANK)
    barrel(M, 108.5, 57.5, 8, 7, 2.2, top=B.WOOD)
    return M, dict(shipyard=(70.0, 58.0), smoke=None, angler=(42.0, 135.0), route=[(55.5, 60.0), (55.5, 118.0), (62.0, 130.0), (55.5, 118.0)])


def line3(M, a, b, r, m, m2=None):
    """belka między punktami bazowymi a → b o przekroju kwadratowym (pół-szerokość r)"""
    a, b = np.array(a, float), np.array(b, float)
    n = int(np.ceil(np.linalg.norm(b - a) * M.S * 2)) + 1
    off = np.arange(-r, r + 0.01, 0.5 / M.S)
    for k in range(n):
        p = a + (b - a) * k / max(1, n - 1)
        for i in off:
            for j in off:
                for h in off:
                    M.putf(p[0] + i, p[1] + j, p[2] + h, m2 if m2 is not None and (k // 5) % 2 else m)


def wheel3(M, x, y, z, r, w):
    """koło w płaszczyźnie x–z (oś wzdłuż y): obręcz, szprychy, piasta z żelaza"""
    for dy in np.arange(0, w, 0.5 / M.S):
        for dx in np.arange(-r, r + 0.01, 0.5 / M.S):
            for dz in np.arange(-r, r + 0.01, 0.5 / M.S):
                d = np.hypot(dx, dz)
                if d > r:
                    continue
                a = np.degrees(np.arctan2(dz, dx)) % 45
                if d > r - 0.9:
                    m = E.WOOD
                elif d < 1.1:
                    m = E.IRON
                elif min(a, 45 - a) < 26 / max(d, 1):
                    m = E.PLANK
                else:
                    m = TIMB
                M.putf(x + dx, y + dy, z + dz, m)


def catapult(M, x, y):
    """gotowa katapulta (~22 × 12 × 18 pól, ok. 2 × wzrost bohatera na długość), dziób w stronę +x"""
    z0 = 8
    for yy in (y - 4.5, y + 4.5):                                          # podłużnice
        line3(M, (x - 11, yy, z0 + 4.5), (x + 11, yy, z0 + 4.5), 0.8, E.PLANK)
    for xx in (x - 10, x - 1, x + 10):                                     # poprzeczki
        line3(M, (xx, y - 4.5, z0 + 4.5), (xx, y + 4.5, z0 + 4.5), 0.7, E.WOOD)
    for xx in (x - 7.5, x + 7.5):
        line3(M, (xx, y - 6.5, z0 + 3.4), (xx, y + 6.5, z0 + 3.4), 0.5, E.IRON)
        wheel3(M, xx, y - 7, z0 + 3.5, 3.5, 1.2)
        wheel3(M, xx, y + 5.9, z0 + 3.5, 3.5, 1.2)
    for yy in (y - 4.5, y + 4.5):                                          # kozioł: słupy i zastrzały
        line3(M, (x + 3, yy, z0 + 5), (x + 3, yy, z0 + 17), 0.8, E.WOOD)
        line3(M, (x + 9.5, yy, z0 + 5), (x + 3.6, yy, z0 + 15), 0.6, E.PLANK)
        line3(M, (x - 4, yy, z0 + 5), (x + 2.6, yy, z0 + 12), 0.6, E.PLANK)
    line3(M, (x + 3, y - 5, z0 + 17), (x + 3, y + 5, z0 + 17), 0.9, HAY, E.LEATHER)   # belka zderzaka owinięta skórą
    line3(M, (x - 1, y - 5, z0 + 6.4), (x - 1, y + 5, z0 + 6.4), 1.3, HAY, TIMB)      # zwój skręconych lin
    line3(M, (x - 1, y, z0 + 6.5), (x - 12, y, z0 + 13.5), 0.7, E.PLANK)     # ramię
    for dx in np.arange(-2.2, 2.3, 0.25):                                  # łyżka z kamieniem
        for dy in np.arange(-2.2, 2.3, 0.25):
            if np.hypot(dx, dy) < 2.2:
                M.putf(x - 13 + dx, y + dy, z0 + 13.6 + np.hypot(dx, dy) * 0.5, E.WOOD)
            for dz in np.arange(0, 1.8, 0.25):
                if np.hypot(dx, dy) ** 2 + dz ** 2 < 2.6:
                    M.putf(x - 13 + dx, y + dy, z0 + 14.8 + dz, E.ROCK)


def build_workshop():
    """warsztat oblężniczy w rogu Stilden: wysoka hala z muru pruskiego na kamiennym cokole, dach z gontu, wielkie wrota
    otwarte na dziedziniec (+y); na dziedzińcu gotowa katapulta, żuraw, stosy belek, stół z planami"""
    M = Model(112, 92, 2.0)
    B = E
    X0, X1, Y0, Y1 = 33, 78, 22, 57
    M.box(X0, X1, Y0, Y1, 8, 13, STONEB)
    M.box(X0, X1, Y0, Y1, 14, 36, PLAS)
    M.box(X0 + 1, X1 - 1, Y0 + 1, Y1 - 1, 8, 36, 0)
    # płyta cokołu tylko pod ścianami (w hali zostaje podłoga z desek)
    for (a, b, c_, d) in ((X0 - 1, X1 + 1, Y0 - 1, Y0), (X0 - 1, X1 + 1, Y1, Y1 + 1), (X0 - 1, X0, Y0, Y1), (X1, X1 + 1, Y0, Y1)):
        M.box(a, b, c_, d, 8, 8, STONEB)
    for (ax, fx, a0, a1) in (('x', X1, Y0, Y1), ('y', Y1, X0, X1), ('x', X0, Y0, Y1), ('y', Y0, X0, X1)):
        timber_frame(M, ax, fx, a0, a1, 14, 36, step=9)
    half, c = M.gable(X0 - 3, X1 + 3, Y0 - 2, Y1 + 3, 37, 'y', SHING, slope=0.72, ridge=B.WOOD)
    for fy in (Y0, Y1):
        M.gable_wall('y', fy, X0, X1, 37, B.PLANK, slope=0.72)
        for xx in range(X0, X1 + 1, 9):
            for zz in range(37, 37 + int((half - abs(xx + 0.5 - c - 0.5)) * 0.72)):
                M.put(xx, fy, zz, TIMB)
    # wrota: szeroki otwór, ciemne wnętrze, nadproże, skrzydła otwarte na boki
    G0, G1 = 43, 68
    M.box(G0, G1, Y1 - 1, Y1 + 1, 8, 31, 0)
    M.box(G0, G1, Y1, Y1 + 1, 7, 7, B.PLANK)
    # wnętrze: podłoga z desek, ściany obite deskami ze słupami – bez surowego kamienia, który wyglądał jak mur miasta
    for yy in range(Y0 + 1, Y1):
        M.box(X0 + 1, X1 - 1, yy, yy, 7, 7, B.PLANK if (yy // 3) % 2 else B.WOOD)
    M.box(X0 + 1, X0 + 1, Y0 + 1, Y1 - 1, 8, 36, B.PLANK)
    M.box(X0 + 1, X1 - 1, Y0 + 1, Y0 + 1, 8, 36, B.PLANK)
    for yy in range(Y0 + 2, Y1, 8):
        M.box(X0 + 2, X0 + 2, yy, yy + 1, 8, 36, TIMB)
    for xx in range(X0 + 2, X1, 8):
        M.box(xx, xx + 1, Y0 + 2, Y0 + 2, 8, 36, TIMB)
    M.box(X0 + 2, X0 + 2, Y0 + 2, Y1 - 1, 34, 35, TIMB); M.box(X0 + 2, X1 - 1, Y0 + 2, Y0 + 2, 34, 35, TIMB)
    # stół warsztatowy i narzędzia na lewej ścianie, koła i skrzynie pod tylną, beczka, latarnia
    M.box(X0 + 3, X0 + 7, 33, 47, 14, 14, B.PLANK)
    for yy in (33, 46):
        M.box(X0 + 3, X0 + 3, yy, yy + 1, 8, 13, B.WOOD); M.box(X0 + 7, X0 + 7, yy, yy + 1, 8, 13, B.WOOD)
    M.box(X0 + 4, X0 + 6, 35, 38, 15, 15, B.IRON); M.box(X0 + 5, X0 + 5, 41, 45, 15, 16, B.WOOD)
    for yy, h, m in ((32, 6, B.IRON), (36, 8, B.WOOD), (40, 5, B.IRON), (44, 7, B.WOOD)):
        M.box(X0 + 2, X0 + 2, yy, yy, 28 - h, 28, m); M.box(X0 + 2, X0 + 2, yy - 1, yy + 1, 28 - h, 29 - h, B.IRON)
    for xx in (47, 57):
        wheel3(M, xx, Y0 + 3.5, 13.5, 5, 1.2)
    M.box(64, 71, Y0 + 3, Y0 + 9, 8, 14, B.WOOD); M.box(64, 71, Y0 + 3, Y0 + 9, 11, 11, B.IRON)
    barrel(M, 50.5, 37, 8, 7, 2.3, top=B.WOOD)
    M.box(58, 59, Y0 + 3, Y0 + 4, 25, 28, B.GLOW); M.box(58, 59, Y0 + 3, Y0 + 4, 29, 29, B.IRON)
    # półmrok: im głębiej, tym ciemniej
    for k, yy in enumerate(range(Y0 + 1, Y1, 7)):
        M.shade(X0 + 1, X1 - 1, yy, min(yy + 6, Y1), 7, 36, 0.62 + 0.06 * k)
    M.box(G0 - 2, G1 + 2, Y1, Y1 + 1, 32, 34, TIMB)
    for xx in (G0 - 2, G1 + 1):
        M.box(xx, xx + 1, Y1, Y1 + 1, 8, 31, TIMB)
    for (a, b) in ((34, 41), (70, 77)):                                    # skrzydła przy ścianie, poprzeczki z żelaza
        M.box(a, b, Y1 + 1, Y1 + 1, 9, 30, DOORW)
        for zz in (13, 26):
            M.box(a, b, Y1 + 2, Y1 + 2, zz, zz, B.IRON)
    # wnętrze widoczne przez wrota: rama budowanej machiny, deski pod ścianą
    for yy in (44, 52):
        M.box(48, 63, yy, yy, 11, 12, B.PLANK)
    for xx in (48, 55, 62):
        M.box(xx, xx + 1, 44, 52, 10, 11, B.WOOD)
    M.box(55, 56, 44, 44, 13, 25, B.WOOD); M.box(55, 56, 52, 52, 13, 25, B.WOOD)
    M.box(55, 56, 44, 52, 25, 26, B.WOOD)
    # okna, szyld z katapultą nad wrotami (tarcza), latarnia
    window(M, 'x', X1, 28, 19, 4, 8)
    window(M, 'x', X1, 45, 19, 4, 8)
    window(M, 'x', X0, 30, 19, 4, 8, shutters=False)
    window(M, 'x', X0, 46, 19, 4, 8, shutters=False)
    window(M, 'y', Y0, 42, 19, 4, 8, shutters=False)
    window(M, 'y', Y0, 64, 19, 4, 8, shutters=False)
    window(M, 'y', Y1, 54, 43, 3, 5, shutters=False)
    M.box(52, 59, Y1 + 2, Y1 + 2, 33, 40, TIMB)
    M.box(53, 58, Y1 + 3, Y1 + 3, 34, 39, HAY)
    for k in range(5):
        M.put(53 + k, Y1 + 4, 35 + (k > 1) + (k > 2) + (k > 3), B.WOOD)
    M.box(53, 57, Y1 + 4, Y1 + 4, 35, 35, B.IRON)
    M.box(71, 72, Y1 + 3, Y1 + 4, 27, 29, B.GLOW); M.box(71, 72, Y1 + 2, Y1 + 4, 30, 30, B.IRON)
    # dziedziniec: gotowa katapulta
    catapult(M, 66, 79)
    # żuraw przy zachodnim boku: słup, ramię z zastrzałem, lina z belką
    M.box(35, 38, 64, 67, 8, 9, STONEB)
    M.box(36, 37, 65, 66, 10, 34, TIMB)
    line3(M, (37, 66, 33), (49, 66, 38), 0.8, B.WOOD)
    line3(M, (37, 66, 24), (43, 66, 35), 0.6, B.WOOD)
    for z in range(21, 38):
        M.putf(48.6, 66, z, B.ROPE); M.putf(48.6, 66, z + 0.5, B.ROPE)
    M.box(43, 54, 65, 66, 19, 20, B.PLANK)
    # stos belek, pieńki, beczka ze smołą, zwój liny
    for k in range(3):
        for j in range(3 - k):
            M.box(32, 46, 80 + j * 3 + k, 81 + j * 3 + k, 8 + k * 2, 9 + k * 2, B.PLANK if (k + j) % 2 else B.WOOD)
    barrel(M, 50.5, 90, 8, 7, 2.3, top=B.COAL)
    barrel(M, 55.5, 91, 8, 6, 2.0, top=B.WOOD)
    # stół z planami przed wrotami (punkt F)
    M.box(50, 58, 66, 70, 12, 12, B.PLANK)
    for (x, y) in ((50, 66), (58, 66), (50, 70), (58, 70)):
        M.box(x, x, y, y, 8, 11, B.WOOD)
    M.box(52, 57, 67, 69, 13, 13, B.PAPER)
    M.put(53, 68, 13, SHUTR); M.put(55, 68, 13, SHUTR); M.put(54, 67, 13, SHUTR)
    M.box(51, 51, 67, 67, 13, 14, B.IRON)
    M.solid = [(X0, X1, Y0, Y1)]                                           # do hali się nie wchodzi; cała jest jedną częścią
    return M, dict(siege=(54.5, 73.5))


# ---------------------------------------------------------------- render i zapis
def parts_of(G, block, C, S=1.0):
    """części z własną głębią: bryły przy ziemi (spójne kolumny blokujące, sąsiedztwo 8; długie i cienkie cięte na
    odcinki); kolumny tylko z czymś w górze (okapy, dach wiaty) – do najbliższej bryły do 4 wokseli, dalej osobne części
    (daszki). Środki w jednostkach gry (4 teksele = 2 woksele)."""
    from scipy import ndimage as ndi
    lab, n = ndi.label(block, structure=np.ones((3, 3)))
    out = np.zeros_like(lab)
    k = 0
    for i in range(1, n + 1):
        m = lab == i
        xs, ys = np.nonzero(m)
        bw, bh = np.ptp(xs) + 1, np.ptp(ys) + 1
        L = int(20 * S)
        if m.sum() / (bw * bh) < 0.4 and max(bw, bh) > 28 * S:
            for cx in range(xs.min(), xs.max() + 1, L):
                for cy in range(ys.min(), ys.max() + 1, L):
                    sub = m.copy(); sub[:cx] = False; sub[cx + L:] = False; sub[:, :cy] = False; sub[:, cy + L:] = False
                    if sub.any():
                        k += 1; out[sub] = k
        else:
            k += 1; out[m] = k
    over = (~np.isin(G[:, :, GROUND + 1:], SOFT)).any(2) & ~block
    if out.any():
        d, (ix, iy) = ndi.distance_transform_edt(out == 0, return_indices=True)
        near = over & (d <= 4 * S)
        out[near] = out[ix[near], iy[near]]
        over &= ~near
    clab, cn = ndi.label(over, structure=np.ones((3, 3)))
    for i in range(1, cn + 1):
        k += 1; out[clab == i] = k
    cen = [None] + [[round(float((np.nonzero(out == j)[0].mean() + 0.5 - C) / 2), 2), round(float((np.nonzero(out == j)[1].mean() + 0.5 - C) / 2), 2)]
                    for j in range(1, k + 1)]
    return out, cen


SOFT = [0, E.ROPE, E.GLOW, E.FLAME, E.SMOKE, E.COAL]


LOW = 22            # blokuje tylko to, co stoi przy ziemi (do ~44 px przy S = 1) – pod dachem wiaty i okapami się chodzi


def footprint(G, S=1.0):
    tall = ~np.isin(G[:, :, GROUND + 1:GROUND + int(LOW * S)], SOFT)
    block = tall.any(2)
    deck = np.isin(G[:, :, 7], [E.PLANK, E.WOOD, COBB]) & ~block
    return block, deck


def to_cells(m, C):
    """woksele (2 teksele) → pola siatki gry (4 teksele) względem środka: pole zajęte, gdy którykolwiek z 2×2"""
    n = m.shape[0]
    cells = set()
    for x, y in zip(*np.nonzero(m)):
        cells.add((int(np.floor((x - C) / 2)), int(np.floor((y - C) / 2))))
    return cells


def detail(f, k):
    sys.path.insert(0, str(ROOT / 'tools'))
    import crypt as CR
    a = CR._sharpen(f, 0.5)
    a = CR._bevel(a, hi=12, lo=8, thr=16)
    return np.ascontiguousarray(a)


def main(name, fast=False):
    M, info = dict(forge=build_forge, port=build_port, workshop=build_workshop)[name]()
    E.N, E.Z = M.N, M.Z
    patch_engine()
    N, Z, C = M.N, M.Z, M.N // 2
    G, A = M.G, M.A
    block, deck = footprint(G, M.S)
    for (a, b, c_, d) in getattr(M, 'solid', []):
        (i0, i1), (j0, j1) = M.rng(a, b), M.rng(c_, d)
        block[i0:i1 + 1, j0:j1 + 1] = True
    deck &= ~block
    lab, cen = parts_of(G, block, C, M.S)
    ks = [0] if fast else range(4)
    RV, CP = [], []
    for k in ks:
        RV.append(render_vox(*E.rotate(G, A, k)))
        CP.append((COBB_PIX['top'].copy(), COBB_PIX['side'].copy()))
    if fast:
        Image.fromarray(detail(RV[0][0], 0)).save(SCR / f'{name}2_v1.png')
        print('podgląd', SCR / f'{name}2_v1.png')
        return
    a = np.stack([f for f, _ in RV])[..., 3].max(0) > 0
    ys, xs = np.nonzero(a)
    y0, y1, x0, x1 = ys.min() - 1, ys.max() + 2, xs.min() - 1, xs.max() + 2
    ax, ay = 2 * N - x0, 2 * Z + 2 * C - 2 * GROUND - y0
    out = ROOT / 'assets' / 'art' / 'props' / name
    for old in out.glob(f'{name}_*.png'):
        old.unlink()
    out.mkdir(parents=True, exist_ok=True)
    from scipy import ndimage as ndi
    views = []
    for k, (f, vox) in enumerate(RV):
        img = detail(np.ascontiguousarray(f[y0:y1, x0:x1]), k)
        # bruk bez wyostrzania i fazowania (jak teren placu), boki podłogi przezroczyste
        top = np.zeros(f.shape[:2], bool).ravel(); top[CP[k][0]] = True
        sid = np.zeros(f.shape[:2], bool).ravel(); sid[CP[k][1]] = True
        top, sid = top.reshape(f.shape[:2])[y0:y1, x0:x1], sid.reshape(f.shape[:2])[y0:y1, x0:x1]
        img[top] = f[y0:y1, x0:x1][top]
        img[sid] = 0
        vx = vox[y0:y1, x0:x1]
        lk = np.rot90(lab, k)
        pid = np.where(vx[..., 0] >= 0, lk[np.clip(vx[..., 0], 0, N - 1), np.clip(vx[..., 1], 0, N - 1)], -1)
        miss = pid < 0
        if miss.any():
            _, (iy, ix) = ndi.distance_transform_edt(miss, return_indices=True)
            pid = pid[iy, ix]
        vis = img[..., 3] > 0
        tiles = []
        for j in range(len(cen)):
            m = vis & (pid == j)
            if not m.any():
                continue
            yy, xx = np.nonzero(m)
            ty0, ty1, tx0, tx1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
            t = img[ty0:ty1, tx0:tx1].copy()
            t[~m[ty0:ty1, tx0:tx1]] = 0
            tiles.append((j, t, int(tx0 - ax), int(ty0 - ay)))
        SW = 1024
        x = y = sh = 0
        place = {}
        for j, t, ox, oy in sorted(tiles, key=lambda q: -q[1].shape[0]):
            h, w = t.shape[:2]
            if x + w > SW:
                x, y, sh = 0, y + sh + 1, 0
            place[j] = (x, y, w, h, ox, oy)
            x += w + 1; sh = max(sh, h)
        sheet = np.zeros((y + sh, SW, 4), np.uint8)
        for j, t, ox, oy in tiles:
            px_, py_, w, h, _, _ = place[j]
            sheet[py_:py_ + h, px_:px_ + w] = t
        Image.fromarray(sheet).save(out / f'{name}_{k + 1}.png', optimize=True)
        Image.fromarray(img).save(SCR / f'{name}2_full_{k + 1}.png')
        views.append([list(place[j]) if j in place else None for j in range(len(cen))])
    bc = to_cells(block, C)
    dc = to_cells(deck, C) - bc
    g = lambda p: [round((p[0] - M.Cb) * M.S / 2, 2), round((p[1] - M.Cb) * M.S / 2, 2)]
    meta = dict(anchor=[int(ax), int(ay)], scale=1, texelsPerVoxel=4, block=sorted(map(list, bc)), deck=sorted(map(list, dc)),
                parts=cen, views=views, center=C,
                note='własny model: tools/forge_pack/buildings2.py (1 woksel = 2 teksele; pola, części i punkty w jednostkach 4 teksele)')
    for key, v in info.items():
        if v is None:
            continue
        if key == 'smoke':
            meta['smoke'] = g(v) + [round(2 * (v[2] - GROUND) * M.S)]   # wysokość w pikselach nad gruntem
        elif key == 'route':
            meta['route'] = [g(p) for p in v]
        else:
            meta[key] = g(v)
    (out / f'{name}.json').write_text(json.dumps(meta, separators=(',', ':')))
    print(name, 'anchor', meta['anchor'], 'size', x1 - x0, y1 - y0, 'parts', len(cen) - 1, 'block', len(bc), 'deck', len(dc),
          {k: meta[k] for k in info if k in meta})


if __name__ == '__main__':
    main(sys.argv[1], len(sys.argv) > 2)
