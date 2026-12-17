"""Mapa północna: Spider Hollows (komórka 1,-2) i Shadow Pass (1,-3) – zaakceptowana makieta art_source/przesmyk_plan.

Łańcuch kotlin (zaułków z pająkami) połączonych bardzo wąskimi wąwozami; w Hollows trzeba przejść całą komórkę, w Pass
zaułki prowadzą do bramy, za nią kotlina z pięcioma posągami (golemy) i ściana z kamienną twarzą. Wąwóz z Meadows
przecina północny klif w miejscu dawnej głowy na końcu drogi z miasta.

Góry z tarasów: stopień 24 px co ok. 56 tekseli od dna (nachylenie < 1:2) – dno doliny widać z każdego z 4 widoków
(wysoka pionowa ściana zasłaniałaby korytarze). Pionowa jest tylko ściana z twarzą.
Wysokości liczone raz dla całego obszaru północy (pamięć podręczna w procesie) – bez szwów na granicach komórek.
"""
import numpy as np
from scipy import ndimage as ndi

from pixelkit import vnoise

C = 1280
NV = -C                                  # północna krawędź kwadratu świata (komórki −1…3 – worldgen.G0); północ leży za nią
BASE, CLIFF_H = 48, 216
CU = 1                                   # kolumna komórek północy (u = C..2C)
HOLLOWS, PASS = (1, -2), (1, -3)
CELLS = {HOLLOWS: ('Spider Hollows', 'hollows'), PASS: ('Shadow Pass', 'pass')}

A = lambda u, v: (C + u, NV - C + v)        # lokalne (u, v) Hollows → globalne
B = lambda u, v: (C + u, NV - 2 * C + v)    # lokalne (u, v) Pass → globalne

GORGE = 18                               # pół-szerokość wąskiego wąwozu (ok. 1 kafel przejścia)
# kotliny: środek (globalnie), promień, rodzaj pająków (None – bez pająków)
POCKETS = {
    'A1': (A(640, 1120), 105, None),
    'A2': (A(240, 1040), 120, 'venom'),
    'A3': (A(290, 680), 120, 'crystal'),
    'A4': (A(660, 620), 135, 'cave'),        # wóz zaginionej karawany (faza 2 Cowork)
    'A5': (A(1040, 840), 120, 'cave'),
    'A6': (A(1050, 400), 115, 'venom'),
    'A7': (A(640, 230), 115, 'crystal'),
    'A8': (A(240, 250), 105, 'venom'),
    'Ax': (A(1170, 1170), 85, 'cave'),       # ślepy zaułek: kości
    'Ay': (A(90, 430), 80, 'crystal'),       # ślepy zaułek: kokony
    'B1': (B(300, 1090), 115, 'cave'),
    'B2': (B(820, 1060), 115, 'venom'),
    'B3': (B(1060, 720), 110, 'crystal'),
    'B4': (B(620, 680), 100, None),          # przedpole bramy
    'Bx': (B(110, 760), 85, 'venom'),        # ślepy zaułek
}
GORGES = [
    [A(640, 1400), A(640, 1280), A(630, 1200), A(640, 1120)],                 # przez klif z Meadows
    [A(640, 1120), A(470, 1150), A(330, 1090), A(240, 1040)],
    [A(240, 1040), A(180, 900), A(250, 780), A(290, 680)],
    [A(290, 680), A(430, 600), A(540, 640), A(660, 620)],
    [A(660, 620), A(820, 700), A(900, 820), A(1040, 840)],
    [A(1040, 840), A(1120, 1000), A(1170, 1170)],
    [A(1040, 840), A(1150, 680), A(1100, 540), A(1050, 400)],
    [A(1050, 400), A(900, 300), A(760, 210), A(640, 230)],
    [A(640, 230), A(480, 180), A(330, 270), A(240, 250)],
    [A(290, 680), A(170, 560), A(90, 430)],
    [A(240, 250), A(300, 100), A(290, 0), B(300, 1180), B(300, 1090)],
    [B(300, 1090), B(480, 1180), B(660, 1120), B(820, 1060)],
    [B(300, 1090), B(200, 920), B(110, 760)],
    [B(820, 1060), B(980, 930), B(1060, 720)],
    [B(1060, 720), B(900, 620), B(760, 700), B(620, 680)],
    [B(620, 680), B(640, 560), B(640, 450)],
]
PASS_C, PASS_R = B(640, 250), (330, 200)  # kotlina Przesmyku (elipsa)
# noc na północy: ok. 7 kratek w głąb wąwozu za klifem Meadows (kafel 59,−1 – v globalne ≈ −32) – dalej Spider Hollows
# i Shadow Pass całe w nocy; przejście na odcinku NIGHT_FADE (granica komórki 1,−2: v = NIGHT_V)
NIGHT_CY, NIGHT_V, NIGHT_FADE = -2, 1230, 36   # noc ok. 7 kratek w głąb wąwozu (59,−1 w Spider Hollows)
GATE_V = 450                               # lokalne v bramy Przesmyku (od niej w głąb noc)
FACE_U, FACE_V = 640, 72                   # lokalnie (Pass): czoło ściany z twarzą
FACE_HALF = 150                            # pół-szerokość pionowej ściany
# posągi golemów w podkowie (lokalnie w Pass), kolejność budzenia: od lewej do prawej
STATUES = [(round(640 + 165 * np.cos(a)), round(240 - 120 * np.sin(a))) for a in np.radians([180, 135, 90, 45, 0])]

# obszar pamięci podręcznej (globalnie): kolumna komórek północy z marginesem + pas klifu Meadows
R_U0, R_U1 = C - 160, 2 * C + 160
R_V0, R_V1 = NV - 2 * C - 160, NV + 420
_cache = {}


def _seg_dist(gu, gv, pts):
    d = np.full(gu.shape, 1e9, np.float32)
    for (a, b), (c, e) in zip(pts, pts[1:]):
        du, dv = c - a, e - b
        t = np.clip(((gu - a) * du + (gv - b) * dv) / max(1e-6, du * du + dv * dv), 0, 1)
        d = np.minimum(d, np.hypot(gu - a - t * du, gv - b - t * dv))
    return d


def in_north(gu, gv):
    """punkt w komórkach północy"""
    gu, gv = np.asarray(gu), np.asarray(gv)
    return (gu >= C) & (gu < 2 * C) & (gv >= NV - 2 * C) & (gv < NV)


def _field():
    if 'H' in _cache:
        return _cache
    gv, gu = np.mgrid[R_V0:R_V1, R_U0:R_U1].astype(np.float32)
    jag = (vnoise(gu, gv, 40, 11) - 0.5) * 34 + (vnoise(gu, gv, 12, 12) - 0.5) * 12
    op = np.full(gu.shape, -1e9, np.float32)
    for pts in GORGES:
        op = np.maximum(op, GORGE - _seg_dist(gu, gv, pts) + jag * 0.12)
    for (pu, pv), r, _ in POCKETS.values():
        op = np.maximum(op, r - np.hypot(gu - pu, (gv - pv) * 1.15) + jag)
    pe = 1 - np.hypot((gu - PASS_C[0]) / PASS_R[0], (gv - PASS_C[1]) / PASS_R[1])
    op = np.maximum(op, pe * 180 + jag)
    open_ = op > 0
    # małe odcięte skrawki dna – do skały
    lab, n = ndi.label(open_)
    if n > 1:
        sz = ndi.sum(open_, lab, range(1, n + 1))
        open_ &= np.isin(lab, 1 + np.nonzero(sz >= 400)[0])
    dist = ndi.distance_transform_edt(~open_)
    step = 56 + (vnoise(gu, gv, 50, 31) - 0.5) * 30
    lev = np.ceil((dist + (vnoise(gu, gv, 22, 32) - 0.5) * 26) / step)
    H = BASE + 24 * np.clip(lev, 1, CLIFF_H // 24)
    # ściana z twarzą: pionowa, za kotliną
    fu, fv = PASS_C[0], NV - 2 * C + FACE_V
    wall = (gv < fv) & (np.abs(gu - fu) < FACE_HALF) & ~open_
    H = np.where(wall, BASE + CLIFF_H, H)
    # góry za ścianą z twarzą i wzdłuż północnego krańca Przesmyku: dużo wyższe (koniec mapy ginie za nimi i w mgle);
    # strome tarasy coraz wyższe w głąb (pełna wysokość już 60 tekseli za czołem ściany z twarzą)
    behind = np.clip((fv + 30 - gv) / 60, 0, 1) * np.clip(1 - (np.abs(gu - fu) - FACE_HALF - 120) / 220, 0, 1)
    edge = np.clip((260 - (gv - NV + 2 * C)) / 260, 0, 1) * (gv > NV - 2 * C - 200)
    rise = np.maximum(behind, edge * 0.8)
    extra = 24 * np.floor(np.clip(rise * MOUNT_LV + (vnoise(gu, gv, 30, 33) - 0.5) * 2.2 * (rise > 0.05), 0, MOUNT_LV))
    H = np.where(open_, H, H + extra)
    H = np.minimum(H, _hcap(gu, gv))
    H = np.where(open_, BASE, H).astype(np.int32)
    # ścieżka: wydeptana ziemia wzdłuż wąwozów
    trail = np.zeros(gu.shape, bool)
    for pts in GORGES:
        trail |= _seg_dist(gu, gv, pts) < 9 + (vnoise(gu, gv, 9, 43) - 0.5) * 6
    # kotliny (bez wąwozów) i odległość od skały – pajęczyny przy ścianach kotlin
    pocket = np.zeros(gu.shape, bool)
    for (pu, pv), r, _ in POCKETS.values():
        pocket |= (r - np.hypot(gu - pu, (gv - pv) * 1.15)) > 0
    wd = ndi.distance_transform_edt(open_)
    _cache.update(H=H, open=open_, trail=trail & open_, pocket=pocket & open_, wd=wd.astype(np.float32))
    return _cache


MOUNT_LV = 24                              # dodatkowe poziomy gór (po 24 px) za twarzą i przy północnym krańcu
MAXH, M = 300, 128                         # jak w worldgen.py: zapas obrazu komórki nad terenem i margines


def _hcap(gu, gv):
    """najwyższy teren, który mieści się w obrazie komórki w każdym z 4 obrotów (głębokość punktu w widoku + zapas)"""
    lu, lv = gu - np.floor(gu / C) * C, gv - np.floor(gv / C) * C
    s = np.minimum(np.minimum(lu + lv, C - lu + lv), np.minimum(2 * C - lu - lv, C + lu - lv)) / 2
    return np.maximum(BASE + CLIFF_H, s + M + MAXH - 16)


def _sample(gu, gv, key):
    f = _field()[key]
    iu = np.clip(np.asarray(gu).astype(np.int64) - R_U0, 0, R_U1 - R_U0 - 1)
    iv = np.clip(np.asarray(gv).astype(np.int64) - R_V0, 0, R_V1 - R_V0 - 1)
    return f[iv, iu]


def in_region(gu, gv):
    gu, gv = np.asarray(gu), np.asarray(gv)
    return (gu >= R_U0) & (gu < R_U1) & (gv >= R_V0) & (gv < R_V1)


def apply(gu, gv, H, MAT, cliff, TR):
    """Teren północy wpisany w tablice layoutu (H, MAT); cliff – maska dawnego płaskowyżu nad klifem Meadows.
    Zwraca maskę przechodniego dna (wąwozy i kotliny)."""
    reg = in_region(gu, gv)
    if not reg.any():
        return np.zeros(gu.shape, bool)
    Hn = _sample(gu, gv, 'H')
    op = _sample(gu, gv, 'open') & reg
    tr = _sample(gu, gv, 'trail') & reg
    north = in_north(gu, gv)
    # komórki północy: tarasy skalne i dno doliny
    m = north & ~op
    H[m] = Hn[m]
    MAT[m] = TR.STONE
    m = north & op
    H[m] = BASE
    MAT[m] = np.where(vnoise(gu[m], gv[m], 20, 45) > 0.58, TR.DIRT, TR.GRASS)
    # klif Meadows: wąwóz przecina płaskowyż, przy nim ściana schodzi tarasami (dalej bez zmian – pionowy klif)
    mc = cliff & reg & ~north
    H[mc] = np.minimum(H[mc], Hn[mc])
    MAT[mc & ~op] = TR.STONE
    g = mc & op
    H[g] = BASE
    MAT[g] = TR.DIRT
    MAT[tr & (north | mc)] = TR.DIRT
    return op


def walk_ok(gu, gv):
    """przechodnie dno w północy (wąwozy, kotliny) – do siatki chodzenia"""
    return _sample(gu, gv, 'open') & in_region(gu, gv)


def prop_ok(kind, gu, gv):
    """Obiekty mapy w kotlinie golemów: bez drzew (zasłaniały walkę) i bez niczego przy posągach i pod ścianą twarzy."""
    du, dv = (gu - PASS_C[0]) / PASS_R[0], (gv - PASS_C[1]) / PASS_R[1]
    if du * du + dv * dv > 1.15:
        return True
    if kind == 'tree':
        return False
    for su, sv in STATUES:
        if (gu - B(su, sv)[0]) ** 2 + (gv - B(su, sv)[1]) ** 2 < 70 ** 2:
            return False
    return gv > B(0, FACE_V)[1] + 90


def face_block(gu, gv):
    """ściana z twarzą wystaje z tarasów – pas przed nią nieprzechodni"""
    fu, fv = PASS_C[0], NV - 2 * C + FACE_V
    return (np.abs(gu - fu) < 62) & (gv < fv + 24) & (gv >= NV - 2 * C)


def world_info():
    """opis dla gry (world.json → north): legowiska pająków, posągi, noc, twarz – lokalnie w komórkach"""
    lairs = []
    for k, ((pu, pv), r, kind) in POCKETS.items():
        if not kind:
            continue
        cx, cy = int(pu // C), int(pv // C)
        lu, lv = pu - cx * C, pv - cy * C
        for (du, dv) in ((-0.35, -0.15), (0.2, 0.25)):
            lairs.append(dict(cx=cx, cy=cy, u=round(lu + r * du, 1), v=round(lv + r * dv, 1), kind=kind, lair=k))
    statues = [dict(cx=PASS[0], cy=PASS[1], u=float(u), v=float(v), order=i) for i, (u, v) in enumerate(STATUES)]
    return dict(lairs=lairs, statues=statues, night=dict(cx=PASS[0], cy=NIGHT_CY, v=NIGHT_V, fade=NIGHT_FADE))
