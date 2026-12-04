"""Krypta z paczek krypta_wieza_klatki / krypta_animacja_klatki (assets/art/props/crypt/): 4 widoki (kolejne obroty
modelu), drzwi zamknięte i otwarte. Skala ×2 (drzwi na wysokość bohatera), bez brązowego boku „wyspy” ziemi – trawa
krypty leży na terenie gry. Kolejność widoków w paczce jest odwrotna niż w paczce cmentarza: widok k ma drzwi
w kierunku R^k(+q), R: (p, q) → (−q, p), więc dla stałego kierunku w świecie numer widoku maleje z obrotem kamery."""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DIR = ROOT / 'assets' / 'art' / 'props' / 'crypt'
SCALE = 2
SIDE = 10          # maks. grubość boku wyspy (piksele paczki)


def _strip_side(a):
    """usuwa od dołu każdej kolumny brązową ziemię i ciemny kontur boku wyspy"""
    a = a.copy()
    rgb = a[..., :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    earth = (r > g) & (g > b) & (r - b > 15) & (r + g + b < 330)
    dark = (r + g + b) < 110
    for x in range(a.shape[1]):
        ys = np.nonzero(a[:, x, 3])[0]
        if not len(ys):
            continue
        y = ys.max()
        n = 0
        while y >= 0 and n < SIDE and a[y, x, 3] and (earth[y, x] or dark[y, x]):
            a[y, x] = 0
            y -= 1
            n += 1
    return a


# trawa cmentarza w grze (oliwkowa, od najjaśniejszej) – zielenie paczki (trawa wyspy, bluszcz) przechodzą na nią wg jasności
GRASS = np.array([(134, 143, 70), (108, 122, 58), (96, 116, 64), (86, 102, 50), (73, 82, 39), (58, 69, 34), (38, 56, 36)])
BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16
EDGE = 6           # szerokość rozproszonej krawędzi wyspy (piksele paczki)


def _blend_grass(a):
    """zielenie → paleta trawy cmentarza; krawędź wyspy rozproszona wzorem Bayera (trawa przechodzi w teren gry)"""
    from scipy import ndimage as ndi
    a = a.copy()
    rgb = a[..., :3].astype(int)
    vis = a[..., 3] > 0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    green = vis & (g > r + 8) & (g > b + 8)
    lum = rgb @ np.array([0.3, 0.59, 0.11])
    gl = GRASS @ np.array([0.3, 0.59, 0.11])
    lo, hi = np.percentile(lum[green], [5, 95])
    t = np.clip((lum - lo) / max(1, hi - lo), 0, 1)                      # 0 – najciemniejsza, 1 – najjaśniejsza
    want = gl.min() + t * (gl.max() - gl.min())
    idx = np.abs(want[..., None] - gl[None, None, :]).argmin(-1)
    a[green, :3] = GRASS[idx[green]]
    # odległość od pustego tła – tylko dolna część obrazu (wyspa), nie dach i wieża
    d = ndi.distance_transform_edt(vis)
    h, w = vis.shape
    yy, xx = np.mgrid[0:h, 0:w]
    low = yy > h * 0.45
    ground = green | ((r > g) & (g > b) & (r - b > 15) & (r + g + b < 330))           # trawa i ziemia wyspy
    drop = low & ground & (d <= EDGE) & (BAYER4[yy % 4, xx % 4] > (d - 1) / EDGE)
    a[drop] = 0
    return a


# ------------------------------------------------------------------ wyrazistość i detale (grafika paczki jest miękka,
# o niskim kontraście; po ×2 cegły zlewały się w plamy)
def _lum(a):
    return a[..., :3].astype(float) @ np.array([0.3, 0.59, 0.11])


def _stone(a, sat=40, lo=45):
    rgb = a[..., :3].astype(int)
    return (a[..., 3] > 0) & ((rgb.max(-1) - rgb.min(-1)) < sat) & (_lum(a) > lo)


def _sharpen(a, k=0.7):
    """wyostrzenie jasności (spoiny, łupek, bluszcz, kraty) – w pikselach paczki"""
    from scipy import ndimage as ndi
    a = a.copy()
    vis = a[..., 3] > 0
    L, m = _lum(a), vis.astype(float)
    bl = ndi.uniform_filter(L * m, 3) / np.maximum(ndi.uniform_filter(m, 3), 1e-6)
    rgb = a[..., :3].astype(float) + ((L - bl) * k)[..., None]
    a[..., :3] = np.where(vis[..., None], np.clip(rgb, 0, 255), a[..., :3]).astype(np.uint8)
    return a


def _bricks(a, seed):
    """każda cegła i dachówka (obszar między ciemniejszymi spoinami) z własnym odcieniem; spoiny ciemniejsze"""
    from scipy import ndimage as ndi
    a = a.copy()
    rng = np.random.default_rng(seed)
    L = _lum(a)
    stone = _stone(a)
    m = stone.astype(float)
    bl = ndi.uniform_filter(L * m, 5) / np.maximum(ndi.uniform_filter(m, 5), 1e-6)
    mortar = stone & (L < bl - 7)
    lab, n = ndi.label(stone & ~mortar)
    sizes = ndi.sum(np.ones_like(L), lab, range(1, n + 1))
    dv, warm = rng.normal(0, 9, n + 1), rng.normal(0, 4, n + 1)
    flat = np.concatenate([[True], sizes > 60])                 # duże gładkie płaszczyzny (krzyż, gzymsy) bez zmian
    dv[flat] = 0
    warm[flat] = 0
    out = a[..., :3].astype(float) + dv[lab][..., None]
    out[..., 0] += warm[lab]
    out[..., 2] -= warm[lab]
    out[mortar] -= 10
    a[..., :3] = np.clip(out, 0, 255).astype(np.uint8)
    return a


def _bevel(a, hi=20, lo=14, thr=14):
    """światło z lewej-góry: jasny górny / lewy brzeg cegły pod spoiną, ciemniejszy dolny – 1 px w skali gry"""
    a = a.copy()
    vis = a[..., 3] > 0
    L = _lum(a)
    stone = _stone(a, lo=60)
    up, dn, lf, rt = np.roll(L, 1, 0), np.roll(L, -1, 0), np.roll(L, 1, 1), np.roll(L, -1, 1)
    top = stone & (((up < L - thr) & np.roll(vis, 1, 0)) | ((lf < L - thr) & np.roll(vis, 1, 1)))
    bot = stone & ((dn < L - thr) | (rt < L - thr)) & ~top
    out = a[..., :3].astype(int)
    out[top] += hi
    out[bot] -= lo
    a[..., :3] = np.clip(out, 0, 255).astype(np.uint8)
    return a


MOSS = np.array([(58, 69, 34), (73, 82, 39), (86, 102, 50), (108, 122, 58)])


def _weather(a, seed, n_cracks=20, n_moss=40):
    """pęknięcia (1 px), zacieki pod okapem i kępki mchu przy ziemi – w skali gry"""
    from scipy import ndimage as ndi
    a = a.copy()
    rng = np.random.default_rng(seed + 7)
    h, w = a.shape[:2]
    rgb = a[..., :3].astype(int)
    stone = _stone(a, sat=30, lo=90)
    ys, xs = np.nonzero(stone)
    for _ in range(n_cracks):                                    # zygzak w dół, jasna krawędź z prawej
        i = rng.integers(len(ys))
        y, x, dx = ys[i], xs[i], rng.choice([-1, 1])
        for _ in range(rng.integers(4, 10)):
            if not (0 <= y < h and 0 <= x < w - 1) or not stone[y, x]:
                break
            a[y, x, :3] = rgb[y, x] * 0.55
            if stone[y, x + 1] and rng.random() < 0.5:
                a[y, x + 1, :3] = np.clip(rgb[y, x + 1] + 18, 0, 255)
            y += 1
            x += dx if rng.random() < 0.6 else 0
            if rng.random() < 0.25:
                dx = -dx
    # zacieki: kamień tuż pod łupkiem dachu (ciemny, niebieskawy) – pionowe smugi w dół, rzednące
    roof = (a[..., 3] > 0) & (rgb[..., 2] > rgb[..., 0] + 6) & (_lum(a) < 110)
    eave = stone & np.roll(roof, 1, 0)
    ey, ex = np.nonzero(eave)
    for i in rng.choice(len(ey), size=min(len(ey), 26), replace=False) if len(ey) else []:
        y, x = ey[i], ex[i]
        L_ = rng.integers(6, 16)
        for s in range(L_):
            if y + s >= h or not stone[y + s, x]:
                break
            if rng.random() < 1 - s / L_:
                a[y + s, x, :3] = (a[y + s, x, :3] * 0.86).astype(np.uint8)
    # mech: kamień przy trawie / bluszczu
    green = (a[..., 3] > 0) & (rgb[..., 1] > rgb[..., 0] + 8) & (rgb[..., 1] > rgb[..., 2] + 8)
    yy, xx = np.nonzero(ndi.binary_dilation(green, iterations=6) & stone)
    for _ in range(n_moss if len(yy) else 0):
        i = rng.integers(len(yy))
        for _ in range(rng.integers(3, 8)):
            y2, x2 = yy[i] + rng.integers(-2, 3), xx[i] + rng.integers(-2, 3)
            if 0 <= y2 < h and 0 <= x2 < w and stone[y2, x2]:
                a[y2, x2, :3] = MOSS[rng.integers(4)]
    return a


def view(k, state='zamknieta'):
    """widok k (1–4): (obraz RGBA ×2, kotwica = środek wyspy na ziemi)"""
    a = np.array(Image.open(DIR / f'krypta_wieza_{state}_{k}.png').convert('RGBA'))
    vis = a[..., 3] > 0
    src = a
    cols = [x for x in range(a.shape[1]) if vis[:, x].any()]
    x0, x1 = cols[0], cols[-1]
    ybot = max(np.nonzero(vis[:, x])[0].max() for x in cols)
    ax, ay = (x0 + x1) / 2, ybot - 7 - (x1 - x0) / 4            # środek rombu podstawy (górna powierzchnia wyspy)
    a = _sharpen(src)
    a = _bricks(a, k)
    a = _strip_side(a)
    a = _blend_grass(a)
    a = np.repeat(np.repeat(a, SCALE, 0), SCALE, 1)
    a = _bevel(a)                                    # detale w rozdzielczości gry (1 px – drobniejsze niż piksel paczki)
    a = _weather(a, k)
    return np.ascontiguousarray(a), (int(round(ax * SCALE)), int(round(ay * SCALE)))


def flame(k):
    """płomień na wieży w widoku k: przesunięcie od kotwicy (piksele ekranu, ×2)"""
    a = np.array(Image.open(DIR / f'krypta_wieza_zamknieta_{k}.png').convert('RGBA')).astype(int)
    yel = (a[..., 0] > 230) & (a[..., 1] > 180) & (a[..., 2] < 120) & (a[..., 3] > 0)
    yy, xx = np.nonzero(yel)
    top = yy.argsort()[:20]
    _, (ax, ay) = view(k)
    return [int(xx[top].mean() * SCALE - ax), int(yy[top].mean() * SCALE - ay)]


def index(door_world_r0, r):
    """numer widoku (1–4) dla obrotu kamery r; door_world_r0 – numer widoku 0–3 dla r = 0"""
    return (door_world_r0 - r) % 4 + 1


def _rot(p, q, k):
    """R^k: (p, q) → (−q, p) k razy – położenie punktu modelu w widoku k + 1 względem widoku 1"""
    for _ in range(k):
        p, q = -q, p
    return p, q


def _fit():
    """płomień wieży jako punkt odniesienia: (P, Q, h) w układzie widoku 1 dopasowane do 4 widoków, kotwice
    poprawione tak, by płomień trafiał dokładnie – bryła krypty nie „skacze” przy obrocie kamery"""
    raw = [view(k) for k in range(1, 5)]
    fl = []
    for k in range(1, 5):
        a = np.array(Image.open(DIR / f'krypta_wieza_zamknieta_{k}.png').convert('RGBA')).astype(int)
        yel = (a[..., 0] > 230) & (a[..., 1] > 180) & (a[..., 2] < 120) & (a[..., 3] > 0)
        yy, xx = np.nonzero(yel)
        top = yy.argsort()[:20]
        fl.append((xx[top].mean() * SCALE, yy[top].mean() * SCALE))
    rows, rhs = [], []
    for k in range(4):
        (ax, ay) = raw[k][1]
        # dx = p − q, dy = (p + q)/2 − h, gdzie (p, q) = R^k(P, Q)
        cp = [_rot(1, 0, k), _rot(0, 1, k)]
        rows.append([cp[0][0] - cp[0][1], cp[1][0] - cp[1][1], 0]); rhs.append(fl[k][0] - ax)
        rows.append([(cp[0][0] + cp[0][1]) / 2, (cp[1][0] + cp[1][1]) / 2, -1]); rhs.append(fl[k][1] - ay)
    P, Q, h = np.linalg.lstsq(np.array(rows, float), np.array(rhs, float), rcond=None)[0]
    out = []
    for k in range(4):
        p, q = _rot(P, Q, k)
        out.append((int(round(fl[k][0] - (p - q))), int(round(fl[k][1] - ((p + q) / 2 - h)))))
    return out, (float(P), float(Q), float(h))


_FIT = None


def sprites(state='zamknieta'):
    """{k: (obraz, kotwica)} dla k = 1..4 z wyrównanymi kotwicami"""
    global _FIT
    if _FIT is None:
        _FIT = _fit()
    return {k: (view(k, state)[0], _FIT[0][k - 1]) for k in range(1, 5)}


def tower():
    """płomień wieży w układzie widoku 1: (P, Q, wysokość) w tekselach od środka krypty"""
    global _FIT
    if _FIT is None:
        _FIT = _fit()
    return _FIT[1]
