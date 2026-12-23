"""Tornemia – stolica Glastemii: osobny blok 3×3 komórek (41–43, 0–2) z dala od reszty świata; dojście tylko zwojem.
Układ (kafle, u = x na wschód, v = y na południe, środek 60,60) jest też źródłem planu z góry (tools/tornemia_plan.py).
Renderer, zapis warstw i obroty widoku – z tools/worldgen.py, żeby nie zmieniać komórek starego świata.

Użycie:  python tools/tornemia.py               (9 komórek, karczma, world.json)
         python tools/tornemia.py 42,1          (wybrane komórki + world.json)
         python tools/tornemia.py info          (sam world.json)      python tools/tornemia.py inn   (wnętrza karczmy)
WG_ROTS=0 – tylko widok 0 (podgląd), WG_JOBS – liczba procesów."""
import json
import math
import os
import random
import sys
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pixelkit as K          # noqa: E402
import terrain as TR          # noqa: E402
from pixelkit import hsh, vnoise, fbm, stretch   # noqa: E402

T, C, M = 32, 1280, 128
CX0, CY0, NCELL = 41, 0, 3               # blok komórek
OU, OV = CX0 * C, CY0 * C                # początek miasta w układzie świata
SZ = NCELL * C
BASE, STREAM_H, CELLW = 48, 34, 4
CELLS = {(CX0 + i, CY0 + j): 'Tornemia' for i in range(3) for j in range(3)}

# ------------------------------------------------------------------ układ miasta (kafle)
MID, R = 60.0, 58.0                      # środek i promień osi muru
WALL_W, WALL_H, TOWER_TH = 28, 156, 196  # pół-szerokość i wysokość muru (Stilden: 120), baszty bramne
GATE, GATE_T = 44, 34                    # pół-szerokość bramy, pół-bok baszty przy bramie
STAIR_W = 32
MOAT = (14.5, 18.5)                      # fosa: promień wyspy pałacu i zewnętrznego brzegu
RIVER_HALF = 5.0
FOUNTAIN = (60.0, 94.0, 4.1)             # 4× powierzchnia fontanny ze Stilden (promień 2,06)
GATES = {'N': (60, 2), 'E': (118, 60), 'S': (60, 118), 'W': (2, 60)}
SPAWN = (55.5, 99.5)                     # tu stawia zwój
LOFTUS = (64.6, 79.6)

river_x = lambda y: 28.5 + 1.8 * np.sin((np.asarray(y, np.float64) - 10) / 19)
arc = lambda r, a, b, n=60: [(MID + r * math.cos(math.radians(a + (b - a) * i / n)), MID + r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]
_bank = lambda off, a, b: [(float(river_x(y)) + off, y) for y in range(a, b + 1, 4)]
ROADS = [                                # (punkty, szerokość)
    ([(60, -4), (60, 41)], 4), ([(124, 60), (78, 60)], 4), ([(60, 124), (60, 78)], 5), ([(-4, 60), (42, 60)], 4),
    (arc(20.3, 0, 360, 120), 3), (arc(40, -112, -76), 2.4), (arc(50.5, -80, -7), 2.2), (arc(50.5, 7, 82), 2.2),
    (_bank(7.4, 16, 108), 2.6), (_bank(-7.2, 24, 96), 2.4),
    ([(21.5, 25), (45, 23.5)], 3), ([(21, 90), (52, 90)], 3),
    ([(36, 38), (46, 42)], 2.2), ([(37, 30), (52, 33.5), (60, 33.5)], 2.2), ([(39, 14.5), (60, 12)], 2.2),
    ([(35, 105), (60, 107.5)], 2.2), ([(60, 107.5), (80, 105)], 2.2),
    ([(36, 48), (43, 50)], 2.2), ([(35, 98), (48, 101)], 2.2),
    ([(60, 30), (77, 31)], 2.2), ([(90, 31), (100, 30.5)], 2.2), ([(84, 34), (84, 41), (75, 46)], 2.2),
    ([(94, 69), (94, 80), (87, 97)], 2.4), ([(94, 78), (106, 79)], 2.2), ([(72, 98), (90, 97)], 3),
    ([(104, 51), (104, 40), (95, 38)], 2.2), ([(84, 38), (95, 38)], 2.2),
    ([(20, 40), (12.5, 40)], 2.2), ([(20.5, 32), (15, 32)], 2)]
SQUARES = [(50.5, 83, 22, 21), (81, 51, 26, 18), (74, 94, 15, 7), (78, 27.5, 13, 7), (12.5, 77, 10, 12)]
BRIDGES = [(60.0, 2.6), (25.0, 2.1), (90.0, 2.1)]        # mosty przez rzekę: y, pół-szerokość
BR_UP, BR_RAMP = 24, 72                  # wyniesienie pomostu ponad grunt i długość ramp (teksele)
JETTIES = [79.5, 83.0, 86.5]             # pomosty portu (y), z zachodniego brzegu
JETTY_L = 5.2                            # długość pomostu od brzegu
YARD = (78.5, 28.2, 12, 5.8)             # plac ćwiczeń koszar
GARDENS = [(46.5, 15.5, 10.5, 15), (63.5, 15.5, 11.5, 13.5)]    # ogrody królewskie po obu stronach alei północnej
COLUMNS = [(60 + s * 3.9, v) for s in (-1, 1) for v in (105.6, 109, 112.4)] + [(60 + s * 3.9, v) for s in (-1, 1) for v in (8, 13, 18, 23, 28)]
STATUES = [(52.6, 85.2), (70.4, 85.2), (52.6, 101.8), (70.4, 101.8), (56.2, 82.2), (63.8, 82.2), (94, 60)]
STALLS = [((86.5, 55), 0, 'u'), ((91, 55.4), 1, 'u'), ((97.5, 55), 2, 'u'), ((98, 65), 0, '-v'), ((103, 65), 1, '-v'), ((92, 65.6), 2, '-v')]
BENCHES = [(54, 91, 'v'), (54, 97, 'v'), (66.5, 91, 'v'), (66.5, 97, 'v'), (57, 88.4, 'u'), (63, 88.4, 'u'), (56.6, 32, 'v'), (56.6, 24, 'v'),
           (63.4, 24, 'v'), (79, 99.6, 'u'), (87, 63, 'v'), (105.5, 58, 'v'), (37, 57, 'u'), (37, 84, 'v'), (34.5, 36, 'v')]
DUMMIES = [(81, 32), (84, 32.4), (87, 32)]

# budowle: tag, x, y, szer., gł. (kafle), okap, dach, paleta, ściany, drzwi, okna (u, v), dodatki
_B = lambda tag, x, y, w, h, eave, roof, pal, walls, door, wu, wv, **k: dict(tag=tag, x=x, y=y, w=w, h=h, eave_=eave, roof=roof, pal=pal, walls=walls, door=door, wins_u=wu, wins_v=wv, **k)
SHOPDOOR = dict(open_door=True)
PALACE = [
    _B('palace', 51.6, 51.2, 16.8, 6.4, 176, 'gable_u', 'blue', 'stone', None, 2, 9, stained=True, winw=8, winh=52, winz=70, pitch=0.9),
    _B('palace', 50.8, 55, 5.4, 11, 138, 'gable_v', 'blue', 'stone', None, 5, 2, stained=True, winw=8, winh=46, winz=44, pitch=1.0),
    _B('palace', 63.8, 55, 5.4, 11, 138, 'gable_v', 'blue', 'stone', None, 5, 2, stained=True, winw=8, winh=46, winz=44, pitch=1.0),
    _B('palace', 56, 63, 8, 4.2, 150, 'gable_u', 'blue', 'stone', 'v', 0, 2, stained=True, winw=8, winh=60, winz=40, doorw=20, doorh=58, pitch=1.1),
    _B('ptower', 50.2, 49.8, 3, 3, 226, 'hip', 'blue', 'stone', None, 1, 1, stained=True, winw=5, winh=26, winz=180, pitch=2.4),
    _B('ptower', 66.8, 49.8, 3, 3, 226, 'hip', 'blue', 'stone', None, 1, 1, stained=True, winw=5, winh=26, winz=180, pitch=2.4),
    _B('ptower', 50.2, 64.4, 3, 3, 190, 'hip', 'blue', 'stone', None, 1, 1, stained=True, winw=5, winh=26, winz=146, pitch=2.4),
    _B('ptower', 66.8, 64.4, 3, 3, 190, 'hip', 'blue', 'stone', None, 1, 1, stained=True, winw=5, winh=26, winz=146, pitch=2.4),
    _B('ptower', 57.4, 51.9, 5.2, 5.2, 296, 'hip', 'blue', 'stone', None, 3, 3, stained=True, winw=6, winh=40, winz=226, pitch=1.9),
]
CATHEDRAL = [
    _B('church', 78, 81, 6, 12, 180, 'gable_v', 'slate', 'stone', 'v', 8, 2, stained=True, winw=9, winh=84, winz=34, doorw=22, doorh=60, pitch=0.95),
    _B('church', 75, 83.4, 12, 3.6, 164, 'gable_u', 'slate', 'stone', None, 1, 6, stained=True, winw=9, winh=78, winz=34, pitch=1.1),
    _B('ctower', 75.5, 90.4, 2.6, 2.6, 262, 'hip', 'slate', 'stone', None, 1, 1, stained=True, winw=6, winh=30, winz=206, pitch=3.0),
    _B('ctower', 83.9, 90.4, 2.6, 2.6, 262, 'hip', 'slate', 'stone', None, 1, 1, stained=True, winw=6, winh=30, winz=206, pitch=3.0),
]
PLACES = [
    _B('inn', 40.2, 85.6, 8.6, 9.2, 158, 'gable_v', 'teal', 'timber_stone', 'u', 6, 5, open_door=True, lowh=74, pitch=1.0, winz=34, winh=26, wingap=44),
    _B('weapons', 82.4, 45.2, 5.6, 5, 98, 'gable_u', 'terracotta', 'timber_stone', 'v', 2, 4, pitch=1.2, **SHOPDOOR),
    _B('armour', 90.6, 45.2, 5.6, 5, 98, 'gable_u', 'blue', 'stone', 'v', 2, 4, pitch=1.2, **SHOPDOOR),
    _B('jewels', 98.6, 45.2, 5.2, 5, 98, 'gable_u', 'purple', 'merchant', 'v', 2, 4, pitch=1.2, **SHOPDOOR),
    _B('alchemist', 81.6, 63.2, 4.2, 5.4, 96, 'gable_v', 'teal', 'timber_stone', 'u', 4, 2, pitch=1.3, **SHOPDOOR),
    _B('barracks', 78.4, 22.2, 12, 4.6, 110, 'gable_u', 'terracotta', 'stone', 'v', 2, 8, pitch=1.0, doorw=16, doorh=50),
    _B('btower', 75.8, 22.2, 2.6, 2.8, 172, 'hip', 'terracotta', 'stone', None, 1, 1, winz=120, pitch=1.8),
    _B('store', 13, 73.6, 4.6, 3.2, 74, 'gable_u', 'shingle', 'planks', 'v', 1, 2, pitch=1.4),
    _B('store', 18.4, 73.6, 3.2, 3.2, 70, 'gable_v', 'orange', 'planks', 'v', 1, 1, pitch=1.4),
    _B('store', 9.6, 80, 2.8, 5, 78, 'gable_v', 'shingle', 'timber_stone', 'u', 3, 1, pitch=1.4),
]
# kuźnia i warsztat: modele z gry (src/data/structures.ts) – tu tylko wolne, brukowane miejsce (x, y, szer., gł.)
STRUCT_LOTS = [(9.2, 43.2, 10, 8.4), (8.4, 63.2, 10, 8.6)]
FORGE_AT, WORKSHOP_AT = (14.0, 47.4), (13.2, 67.0)
ALL_FIXED = PALACE + CATHEDRAL + PLACES
HOUSE_KINDS = [  # (szer., gł., okap, dach, ściany, okna u, okna v)
    (2.6, 2.9, 81, 'gable_u', 'logs', 2, 1), (2.4, 2.2, 117, 'gable_v', 'merchant', 1, 1), (2.3, 2.9, 84, 'gable_v', 'planks', 1, 2),
    (2.6, 2.1, 120, 'gable_u', 'timber_stone', 1, 1), (2.2, 2.6, 81, 'gable_v', 'logs', 2, 1), (2.9, 2.0, 84, 'gable_u', 'planks', 1, 2),
    (2.6, 2.4, 118, 'gable_v', 'merchant', 1, 2), (3.0, 2.4, 116, 'gable_u', 'plaster', 1, 2)]
HOUSE_PAL = ['orange', 'blue', 'teal', 'purple', 'terracotta', 'terracotta', 'orange', 'slate']

S = 8                                    # siatka układania planu (na kafel)


def band(xx, yy, pts, w):
    """maska pasa o szerokości w wzdłuż łamanej (w jednostkach xx, yy)"""
    m = np.zeros(xx.shape, bool)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        dx, dy = x1 - x0, y1 - y0
        t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        m |= (xx - x0 - t * dx) ** 2 + (yy - y0 - t * dy) ** 2 <= (w / 2) ** 2
    return m


rect = lambda xx, yy, q, g=0: (xx >= q[0] - g) & (xx < q[0] + q[2] + g) & (yy >= q[1] - g) & (yy < q[1] + q[3] + g)
box_of = lambda b: (b['x'], b['y'], b['w'], b['h'])


def masks(xx, yy):
    """maski układu w kaflach: rzeka z fosą, ulice, place (te same dla planu i generatora)"""
    rr = np.hypot(xx - MID, yy - MID)
    river = np.abs(xx - river_x(yy)) < RIVER_HALF
    moat = (rr > MOAT[0]) & (rr < MOAT[1])
    road = np.zeros(xx.shape, bool)
    for p, w in ROADS:
        road |= band(xx, yy, p, w)
    sq = np.zeros(xx.shape, bool)
    for q in SQUARES + STRUCT_LOTS:
        sq |= rect(xx, yy, q)
    pal_br = (np.abs(xx - 60) < 2.5) & (yy > 70) & (yy < 80)
    road &= rr > MOAT[1]
    return dict(rr=rr, river=river, moat=moat & ~pal_br, road=road, square=sq, pal_br=pal_br & (rr > MOAT[0] - 0.5) & (rr < MOAT[1] + 0.5))


@lru_cache(None)
def houses():
    """małe domy przy ulicach: drzwi od wschodu albo południa (te ściany rysuje widok podstawowy), droga najwyżej 2,4 kafla od drzwi"""
    yy, xx = np.mgrid[0:120 * S, 0:120 * S] / S + 0.5 / S
    m = masks(xx, yy)
    way = (m['road'] | m['square']) & ~m['river']
    busy = way | m['moat'] | (np.abs(xx - river_x(yy)) < RIVER_HALF + 1) | (m['rr'] > R - 3.4) | (m['rr'] < 22.4)
    for q in GARDENS + [YARD]:
        busy |= rect(xx, yy, q, 0.4)
    for b in ALL_FIXED:
        busy |= rect(xx, yy, box_of(b), 1.4)
    for (a, b) in COLUMNS + STATUES + [LOFTUS]:
        busy |= np.hypot(xx - a, yy - b) < 1.2
    for (y, hw) in BRIDGES:                                      # rampy mostów
        busy |= (np.abs(yy - y) < hw + 0.8) & (np.abs(xx - river_x(y)) < RIVER_HALF + 3.6)
    for s1 in (-1, 1):                                          # schody na mur przy bramach
        busy |= (np.abs(np.abs(xx - MID) - 6.5) < 5) & (m['rr'] > R - 5) | (np.abs(np.abs(yy - MID) - 6.5) < 5) & (m['rr'] > R - 5)
    rng = random.Random(11)
    spots = [(x / 4, y / 4) for y in range(8, 472) for x in range(8, 472)]
    rng.shuffle(spots)
    out = []
    for want in (1.1, 1.8, 2.6):                                 # najpierw domy tuż przy ulicy
        for (x, y) in spots:
            k = rng.randrange(len(HOUSE_KINDS))
            w, h, eave, roof, walls, wu, wv = HOUSE_KINDS[k]
            if busy[int(y * S):int((y + h) * S) + 1, int(x * S):int((x + w) * S) + 1].any():
                continue
            cands = [('v', x + w / 2, y + h, 0, 1), ('u', x + w, y + h / 2, 1, 0)]
            rng.shuffle(cands)
            for (d, dx, dy, ex, ey) in cands:
                L = next((j / 4 for j in range(1, int(want * 4) + 1) if way[min(959, int((dy + ey * j / 4) * S)), min(959, int((dx + ex * j / 4) * S))]), None)
                if L is None or busy_path(busy, way, dx, dy, ex, ey, L):
                    continue
                out.append(_B('house', x, y, w, h, eave, roof, HOUSE_PAL[rng.randrange(len(HOUSE_PAL))], walls, d, wu, wv, path=L, lowh=60, pitch=1.6))
                busy |= rect(xx, yy, (x, y, w, h), 0.75)
                busy |= band(xx, yy, [(dx, dy), (dx + ex * L, dy + ey * L)], 1.2)
                break
    return out


def busy_path(busy, way, dx, dy, ex, ey, L):
    for j in range(1, int(L * 8)):
        i, k = int((dy + ey * j / 8) * S), int((dx + ex * j / 8) * S)
        if busy[i, k] and not way[i, k]:
            return True
    return False


@lru_cache(None)
def buildings():
    """budowle w tekselach świata, w kolejności rysowania (wieże po korpusach)"""
    out = []
    pinned = {'palace': 0, 'ptower': 1, 'church': 0, 'ctower': 1}
    for b in sorted(ALL_FIXED, key=lambda b: pinned.get(b['tag'], 0)) + houses():
        q = dict(b, u0=int(OU + b['x'] * T), u1=int(OU + (b['x'] + b['w']) * T), v0=int(OV + b['y'] * T), v1=int(OV + (b['y'] + b['h']) * T),
                 base=BASE, eave=BASE + b['eave_'], roofpal=TR.ROOF_PAL[b['pal']], mat=TR.ROOF, wins_u=b['wins_v'], wins_v=b['wins_u'])
        for k, v in dict(lowh=60, winz=27, winw=8, winh=24, wingap=30, doorw=11, doorh=45, pitch=1.2, open_door=False, stained=False).items():
            q.setdefault(k, v)
        out.append(q)
    return out


def lit_stone(tag):
    """budowle z jasnego kamienia (pałac, katedra, karczma)"""
    return tag in ('palace', 'ptower', 'church', 'ctower', 'inn')


# ------------------------------------------------------------------ teren
def wall_towers():
    """okrągłe baszty muru: (x, y) środka na zewnątrz osi, promień (teksele, układ miasta)"""
    out = []
    for i in range(24):
        a = math.radians(7.5 + 15 * i)
        if min(abs(math.sin(a)), abs(math.cos(a))) < 0.2:       # przy bramach stoją baszty bramne
            continue
        out.append((MID * T + (R * T + 30) * math.cos(a), MID * T + (R * T + 30) * math.sin(a), 38))
    return out


def crossbow_posts():
    """kusznicy na murze: (u, v lokalnie w tekselach miasta, kierunek na zewnątrz)"""
    out = []
    for i in range(16):
        a = math.radians(11.25 + 22.5 * i + (4 if i % 2 else -4))
        r = R * T + 4
        out.append((MID * T + r * math.cos(a), MID * T + r * math.sin(a), (math.cos(a), math.sin(a))))
    return out


def gate_decks():
    """pomosty nad bramami (globalnie u0, u1, v0, v1)"""
    c, r, L, W = MID * T, R * T, GATE + 6, 14
    q = [(c - L, c + L, c + s * r - W, c + s * r + W) for s in (-1, 1)] + [(c + s * r - W, c + s * r + W, c - L, c + L) for s in (-1, 1)]
    return [(OU + a, OU + b, OV + c_, OV + d) for (a, b, c_, d) in q]


@lru_cache(None)
def slivers():
    """wąskie paski trawy między ulicami i placami (siatka co 4 teksele) – zamieniane na bruk"""
    g = np.arange(0, SZ, 4) + 2.0
    H, MAT, _ = apply(*np.meshgrid(OU + g, OV + g), raw=True)
    pave = np.pad((MAT != TR.GRASS) & (MAT != TR.DIRT), 12)
    y, x = np.mgrid[-6:7, -6:7]
    c = ndi.binary_closing(pave, x * x + y * y <= 37)
    return (c & ~pave)[12:-12, 12:-12]


def apply(gu, gv, raw=False):
    """wysokości, materiały i maska chodnika na murze dla współrzędnych świata (tablice)"""
    X, Y = np.asarray(gu, np.float64) - OU, np.asarray(gv, np.float64) - OV          # teksele miasta
    x, y = X / T, Y / T
    m = masks(x, y)
    H = np.full(X.shape, BASE, np.int32)
    MAT = np.full(X.shape, TR.GRASS, np.int8)
    rr = m['rr'] * T
    d = rr - R * T                                                                  # odległość od osi muru, > 0 na zewnątrz
    inside = d < 0
    MAT[~inside & (stretch(fbm(gu, gv, 7)) > 0.72)] = TR.DIRT
    MAT[m['road'] | m['square']] = TR.PAVE
    for q in GARDENS:                                                               # alejki ogrodów: krzyż i obwód
        g = rect(x, y, q)
        cx, cy = q[0] + q[2] / 2, q[1] + q[3] / 2
        MAT[g & ((np.abs(x - cx) < 0.7) | (np.abs(y - cy) < 0.7) | (np.hypot(x - cx, y - cy) < 2.2))] = TR.PAVE
    MAT[rect(x, y, YARD)] = TR.DIRT
    MAT[(rr < MOAT[0] * T)] = TR.PAVE                                               # dziedziniec pałacu
    for (bx, by, bw, bh) in [(52, 68.2, 4.4, 1.6), (63.6, 68.2, 4.4, 1.6)]:          # trawniki przed pałacem
        MAT[rect(x, y, (bx, by, bw, bh))] = TR.GRASS
    # nabrzeża: kamienny pas wzdłuż rzeki i fosy
    rd = np.abs(x - river_x(y)) * T - RIVER_HALF * T
    MAT[(rd > 0) & (rd < 18) & inside] = TR.PAVE
    MAT[(rr > MOAT[1] * T) & (rr < MOAT[1] * T + 16)] = TR.PAVE
    # chodniki wokół budynków i ścieżki od drzwi
    for b in buildings():
        q = (b['u0'], b['v0'], b['u1'] - b['u0'], b['v1'] - b['v0'])
        if b['u1'] < gu.min() - 90 or b['u0'] > gu.max() + 90 or b['v1'] < gv.min() - 90 or b['v0'] > gv.max() + 90:
            continue
        MAT[rect(gu, gv, q, 10 if b['tag'] == 'house' else 22) & (H == BASE) & (rd > 0)] = TR.PAVE
        if b.get('path'):
            L = b['path'] * T + 8
            if b['door'] == 'v':
                s_ = (np.abs(gu - (b['u0'] + b['u1']) / 2) < 10) & (gv > b['v1']) & (gv < b['v1'] + L)
            else:
                s_ = (np.abs(gv - (b['v0'] + b['v1']) / 2) < 10) & (gu > b['u1']) & (gu < b['u1'] + L)
            MAT[s_] = TR.PAVE
    if not raw:
        sl = slivers()
        ix, iy = (X // 4).astype(np.int64), (Y // 4).astype(np.int64)
        ok = (ix >= 0) & (iy >= 0) & (ix < sl.shape[1]) & (iy < sl.shape[0]) & (MAT == TR.GRASS)
        MAT[ok & sl[np.clip(iy, 0, sl.shape[0] - 1), np.clip(ix, 0, sl.shape[1] - 1)]] = TR.PAVE
    # woda: rzeka i fosa (lustro niżej – można pływać)
    wat = m['river'] | m['moat']
    H[wat] = STREAM_H
    MAT[wat] = TR.WATER
    # fontanna: trzy misy, woda na każdej
    fr = np.hypot(X - FOUNTAIN[0] * T, Y - FOUNTAIN[1] * T)
    oct_ = np.maximum(np.maximum(np.abs(X - FOUNTAIN[0] * T), np.abs(Y - FOUNTAIN[1] * T)), (np.abs(X - FOUNTAIN[0] * T) + np.abs(Y - FOUNTAIN[1] * T)) * 0.7071)
    f0 = FOUNTAIN[2] * T
    for (sel, h, mt) in ((oct_ < f0 + 12, 4, TR.PAVE), (oct_ < f0, 20, TR.WALL), (oct_ < f0 - 9, 12, TR.WATER), (fr < 62, 46, TR.WALL), (fr < 54, 40, TR.WATER),
                         (fr < 28, 82, TR.WALL), (fr < 21, 76, TR.WATER), (fr < 10, 100, TR.WALL)):
        H[sel], MAT[sel] = BASE + h, mt
    # mosty przez rzekę: pełny kamienny korpus, rampy na brzegach, balustrady (łuki maluje paint_faces)
    for (yb, hw) in BRIDGES:
        rc = float(river_x(yb)) * T
        ax, ay = np.abs(X - rc), np.abs(Y - yb * T)
        e = ax - (RIVER_HALF * T + 6)
        s_ = (ay < hw * T) & (e < BR_RAMP)
        z = BASE + np.clip(BR_UP - np.floor(np.maximum(0, e) / 12) * 4, 0, BR_UP)
        H[s_] = z[s_]
        MAT[s_] = TR.PAVE
        ed = s_ & (ay > hw * T - 6)
        H[ed] = z[ed] + 11
        MAT[ed] = TR.WALL
        post = ed & ((X.astype(np.int64) // 8) % 6 == 0)
        H[post] = z[post] + 17
    b_ = m['pal_br']                                                               # most pałacowy (przez fosę)
    H[b_], MAT[b_] = BASE, TR.PAVE
    ed = b_ & (np.abs(X - 60 * T) > 2.5 * T - 6)
    H[ed], MAT[ed] = BASE + 11, TR.WALL
    H[ed & ((Y.astype(np.int64) // 8) % 5 == 0)] = BASE + 17
    # pomosty portu
    for yj in JETTIES:
        rc = float(river_x(yj)) - RIVER_HALF
        j = (np.abs(y - yj) < 0.75) & (x > rc - 0.7) & (x < rc + JETTY_L)
        H[j], MAT[j] = BASE, TR.WOOD
        pal = j & (np.abs(y - yj) > 0.62) & ((X.astype(np.int64) // 6) % 7 == 0) & (x > rc + 0.3)
        H[pal] = BASE + 9
    # mur
    Hw, walk = town_wall(X, Y, d)
    wm = Hw >= 0
    H[wm], MAT[wm] = Hw[wm], TR.WALL
    # budowle
    for b in buildings():
        q = (gu >= b['u0']) & (gu <= b['u1']) & (gv >= b['v0']) & (gv <= b['v1'])
        if not q.any():
            continue
        du, dv = np.minimum(gu - b['u0'], b['u1'] - gu), np.minimum(gv - b['v0'], b['v1'] - gv)
        e = dv if b['roof'] == 'gable_u' else du if b['roof'] == 'gable_v' else np.minimum(du, dv)
        H[q] = (b['eave'] + np.floor(e * b['pitch']))[q].astype(np.int32)
        MAT[q] = TR.ROOF
        ch = chimney(b)
        if ch:
            c_ = (gu >= ch[0]) & (gu <= ch[1]) & (gv >= ch[2]) & (gv <= ch[3])
            H[c_], MAT[c_] = ch[4], TR.WALL
        dw = b['doorw'] + 3
        if b['door'] == 'u':
            st = (gu > b['u1']) & (gu <= b['u1'] + 6) & (np.abs(gv - (b['v0'] + b['v1']) / 2) < dw)
        elif b['door'] == 'v':
            st = (gv > b['v1']) & (gv <= b['v1'] + 6) & (np.abs(gu - (b['u0'] + b['u1']) / 2) < dw)
        else:
            continue
        H[st], MAT[st] = BASE + 4, TR.PAVE
    return H, MAT, walk


def town_wall(X, Y, d):
    """okrągły mur: wysokości (−1 – bez zmian) i maska przechodnia (chodnik, schody, dachy baszt bramnych)"""
    c = MID * T
    Hw = np.full(X.shape, -1, np.int32)
    walk = np.zeros(X.shape, bool)
    near = np.abs(d) < 90
    if not near.any():
        return Hw, walk
    ax, ay = np.abs(X - c), np.abs(Y - c)
    along = np.minimum(ax, ay)                                                      # odległość od osi bramy
    gate = along < GATE
    ang = np.arctan2(Y - c, X - c) * R * T
    off = GATE + 2 * GATE_T + 50                                                    # szczyt schodów (za rampą na basztę)
    # schody z miasta: rampa wzdłuż wewnętrznego lica, 4 w górę co 4 teksele
    e = along - off
    st = (d < -WALL_W) & (d >= -WALL_W - STAIR_W) & (e >= 0) & (e < WALL_H)
    Hw[st] = BASE + np.minimum(WALL_H, ((WALL_H - 1 - e) // 4 + 1) * 4)[st].astype(np.int32)
    walk |= st
    gap = (np.abs(e) < 10) & (np.abs(d) <= WALL_W)
    body = (np.abs(d) <= WALL_W) & ~gate
    outer = body & (d > WALL_W - 4)
    inner = body & (d < -WALL_W + 3) & ~gap
    Hw[body] = BASE + WALL_H
    Hw[outer] = BASE + WALL_H + 8
    Hw[outer & (np.floor(ang / 8) % 2 == 0)] = BASE + WALL_H + 14
    Hw[inner] = BASE + WALL_H + 5
    walk |= body & ~outer & ~inner
    for (tx, ty, r) in wall_towers():
        q = np.hypot(X - tx, Y - ty)
        t_ = q < r
        if not t_.any():
            continue
        Hw[t_] = BASE + WALL_H + 30
        rim = t_ & (q > r - 5)
        Hw[rim] = BASE + WALL_H + 36
        Hw[rim & (np.floor(np.arctan2(Y - ty, X - tx) * r / 8) % 2 == 0)] = BASE + WALL_H + 42
        walk &= ~t_
    # baszty przy bramach (kwadratowe), rampa z chodnika na dach, przejście na pomost nad bramą
    r_ = GATE_T
    pt = np.maximum(np.abs(along - GATE - r_), np.abs(np.maximum(ax, ay) - R * T))
    t_ = pt < r_
    Hw[t_] = BASE + TOWER_TH
    rim = t_ & (pt > r_ - 5)
    Hw[rim & (((X + Y) // 8).astype(np.int64) % 2 == 0)] = BASE + TOWER_TH + 10
    walk &= ~t_
    e = along - (GATE + 2 * GATE_T)
    lane = (d >= -4) & (d < WALL_W - 5)
    L = TOWER_TH - WALL_H
    ramp = lane & (e >= 0) & (e < L)
    Hw[ramp] = BASE + WALL_H + np.clip(((L - 1 - e) // 4 + 1) * 4, 0, L)[ramp].astype(np.int32)
    walk |= ramp
    top = pt < r_ - 5
    dd = np.maximum(ax, ay) - R * T
    g1 = t_ & (dd >= -6) & (dd < WALL_W - 5) & (e < 0) & (e >= -6)
    g2 = t_ & (np.abs(dd) < 14) & (along >= GATE) & (along < GATE + 6)
    Hw[g1 | g2] = BASE + TOWER_TH
    walk |= top | g1 | g2
    return Hw, walk


def chimney(b):
    if b['tag'] not in ('house', 'inn', 'barracks', 'weapons', 'armour', 'jewels', 'alchemist'):
        return None
    cu, cv, hu, hv = (b['u0'] + b['u1']) / 2, (b['v0'] + b['v1']) / 2, (b['u1'] - b['u0']) / 2, (b['v1'] - b['v0']) / 2
    s = 1 if hsh(b['u0'], b['v0'], 401) > 0.5 else -1
    pu, pv, d = (cu + s * (hu - 12), cv, hv) if b['roof'] == 'gable_u' else (cu, cv + s * (hv - 12), hu)
    return int(pu - 5), int(pu + 4), int(pv - 5), int(pv + 4), int(b['eave'] + d * b['pitch'] + 16)


# ------------------------------------------------------------------ malowanie na ścianach (łuki mostów, kraty rzeki, jasny kamień, chorągwie)
GOLD = K.hexs(['#7a4c12', '#b47a1e', '#e2ac38', '#ffe08a'])
BLUE = K.hexs(['#101c4a', '#1c3480', '#2c52b4', '#5080dc'])


def paint_faces(img, kind, U, V, Z, xs, ys, front_u):
    """U, V – świat, Z – wysokość punktu ściany; front_u – ściana prostopadła do osi u świata (normalna ±u)"""
    X, Y = U - OU, V - OV
    wall = kind == TR.CLIFF_KIND
    by = K.BAYER[ys % 4, xs % 4]
    # jasny kamień: pałac, katedra, parter karczmy; złota listwa pod okapem
    for b in buildings():
        if not lit_stone(b['tag']):
            continue
        q = wall & (X >= b['u0'] - OU) & (X <= b['u1'] - OU) & (Y >= b['v0'] - OV) & (Y <= b['v1'] - OV)
        if not q.any():
            continue
        zb = Z - BASE
        on = q & (zb < b['eave_'] + 200)
        c = img[on]
        g = c.mean(1, keepdims=True)
        grey = (np.ptp(c, axis=1) < 62) & (c.mean(1) > 60)                      # tylko kamień (nie witraże, dachówka ani belki)
        warm = np.clip(g * 1.16 + 26, 0, 255) * np.array([1.03, 0.99, 0.90])
        img[on] = np.where(grey[:, None], warm, c)
        if b['tag'] in ('palace', 'ptower', 'church', 'ctower'):
            tr = q & (np.abs(zb - (b['eave_'] - 9)) < 2.5) & (np.minimum(np.minimum(np.abs(X - b['u1'] + OU), np.abs(X - b['u0'] + OU)), np.minimum(np.abs(Y - b['v1'] + OV), np.abs(Y - b['v0'] + OV))) < 3)
            img[tr] = GOLD[np.clip(np.floor(1.6 + by[tr] + 0.8 * (zb[tr] > b['eave_'] - 9)), 0, 3).astype(int)]
    # chorągwie na pałacu (po obu stronach drzwi) i na basztach bramnych
    def banner(sel, a, z1, w=9, L=54):
        """sel – ściana, a – odległość od osi chorągwi, z1 – wierzch"""
        t_ = z1 - Z
        q = sel & (np.abs(a) < w) & (t_ >= 0) & (t_ < L - np.abs(a) * 0.9)
        if not q.any():
            return
        e = np.abs(a[q]) > w - 2.2
        crest = (np.abs(a[q]) + np.abs(t_[q] - L * 0.4) < 5.5) | ((np.abs(a[q]) < 1.2) & (np.abs(t_[q] - L * 0.4) < 10))
        col = BLUE[np.clip(np.floor(1.7 + 0.7 * np.sin(a[q] * 0.7 + t_[q] * 0.12) + by[q]), 0, 3).astype(int)]
        col = np.where((e | crest)[:, None], GOLD[np.clip(np.floor(2.1 + by[q]), 0, 3).astype(int)], col)
        img[q] = col
        rod = sel & (np.abs(a) < w + 3) & (t_ > -3) & (t_ < 0)
        img[rod] = (58, 40, 26)
    pf = wall & ~front_u
    for bx in (56.7, 63.3):
        banner(pf & (np.abs(Y - 67.2 * T) < 3), X - bx * T, BASE + 142, 10, 66)
    c, rT = MID * T, R * T
    for s in (-1, 1):
        for g in (-1, 1):
            t = c + g * (GATE + GATE_T)
            banner(wall & ~front_u & (np.abs(np.abs(Y - (c + s * rT)) - GATE_T) < 3), X - t, BASE + TOWER_TH - 24, 10, 74)
            banner(wall & front_u & (np.abs(np.abs(X - (c + s * rT)) - GATE_T) < 3), Y - t, BASE + TOWER_TH - 24, 10, 74)
    # koszary: czerwone tarcze nad drzwiami zastępuje sprite; łuki mostów
    def arch(sel, a, half, z0, spring, bars=False):
        zz = Z - z0
        top = spring + np.sqrt(np.clip(half * half - a * a, 0, None)) * 0.9
        ring = sel & (np.abs(a) < half + 4) & (zz >= 0) & (zz < spring + np.sqrt(np.clip((half + 4) ** 2 - a * a, 0, None)) * 0.9)
        hole = sel & (np.abs(a) < half) & (zz >= 0) & (zz < top)
        img[ring] = K.WL[np.clip(np.floor(4.6 + by[ring] - 1.4 * ((np.floor(a[ring] / 5) + np.floor(zz[ring] / 5)) % 2)), 0, 6).astype(int)]
        dk = np.clip(1 - zz[hole] / 40, 0, 1)
        img[hole] = np.stack([10 + 14 * dk, 22 + 44 * dk, 34 + 60 * dk], -1)
        if bars:
            ir = hole & ((np.abs(((a + 60) % 8) - 4) < 1.1) | (np.abs((zz % 14) - 11) < 1.1))
            img[ir] = np.where((np.abs(((a[ir] + 60) % 8) - 3.4) < 0.7)[:, None], (128, 126, 138), (62, 60, 70))
    for (yb, hw) in BRIDGES:
        rc = float(river_x(yb)) * T
        sel = wall & ~front_u & (np.abs(np.abs(Y - yb * T) - hw * T) < 4) & (np.abs(X - rc) < RIVER_HALF * T + 4)
        for k in (-1, 0, 1):
            arch(sel, X - rc - k * 52, 20, STREAM_H, 8)
    sel = wall & front_u & (np.abs(np.abs(X - 60 * T) - 2.5 * T) < 4) & (Y > 74 * T) & (Y < 79 * T)
    arch(sel, Y - (MID + (MOAT[0] + MOAT[1]) / 2) * T, 34, STREAM_H - 22, 0)
    dw = np.hypot(X - c, Y - c) - rT
    rx = X - river_x(Y / T) * T
    sel = wall & (np.abs(dw) < WALL_W + 8) & (np.abs(rx) < RIVER_HALF * T) & (Z < BASE + WALL_H)
    for k in (-1, 0, 1):
        arch(sel, rx - k * 52, 21, STREAM_H, 40, True)
    # okienka strzelnicze w murze
    ang = np.arctan2(Y - c, X - c) * rT
    q = wall & (np.abs(np.abs(dw) - WALL_W) < 4) & (np.abs(rx) > RIVER_HALF * T + 30) & (np.minimum(np.abs(X - c), np.abs(Y - c)) > 330)
    a_ = (ang % 236) - 118
    q1 = q & (np.abs(a_) < 5) & (Z > BASE + 78) & (Z < BASE + 112)
    img[q1] = (150, 142, 136)
    q2 = q & (np.abs(a_) < 2.4) & (Z > BASE + 81) & (Z < BASE + 109)
    img[q2] = (24, 20, 26)
    # koronka kamienia (gzyms) pod chodnikiem muru
    q = wall & (np.abs(np.abs(dw) - WALL_W) < 5) & (np.abs(Z - (BASE + WALL_H - 14)) < 3)
    img[q] = np.clip(img[q] * 1.12 + 14, 0, 255)


# ------------------------------------------------------------------ obiekty
def props(rotv, face_of):
    """opisy obiektów miasta: (rodzaj, nazwy | funkcja widoku, u, v, h, dz, faza, cień, blokada chodzenia (hu, hv) albo None) – układ świata"""
    out = []
    H1, MAT1, _ = apply(*[a.astype(np.float32) for a in np.meshgrid(OU + np.arange(0, SZ, 8) + 4, OV + np.arange(0, SZ, 8) + 4)])
    hx, hy = np.meshgrid(np.arange(0, SZ, 8) + 4, np.arange(0, SZ, 8) + 4)
    grass = (MAT1 == TR.GRASS) & (H1 == BASE)
    soft = ndi.distance_transform_edt(grass) * 8                    # odległość do bruku, wody, ściany
    solid = ndi.distance_transform_edt(H1 == BASE) * 8
    taken = []
    free = lambda x, y, r: all(abs(x - a) > r + c or abs(y - b) > r + c for (a, b, c) in taken)
    at = lambda arr, x, y: float(arr[min(479, max(0, int(y // 8))), min(479, max(0, int(x // 8)))])

    def add(k, names, x, y, h=None, dz=0, ph=None, sh=None, block=None, r=10):
        taken.append((x, y, r))
        out.append((k, names, OU + x, OV + y, h, dz, ph, sh, block))
    rng = random.Random(23)
    ph = lambda: round(rng.random() * 6.28, 3)
    # place i aleje
    for (x, y) in COLUMNS:
        add('prop', ['column'], x * T, y * T, sh=(4, 0, 16, 7, 0.6), block=(10, 10), r=16)
    for i, (x, y) in enumerate(STATUES):
        add('prop', [f'statue{i % 3}'], x * T, y * T, sh=(6, 0, 24, 10, 0.6), block=(18, 18), r=26)
    for ((x, y), k, ax) in STALLS:
        face = {'u': (0, 1), 'v': (1, 0), '-u': (0, -1), '-v': (-1, 0)}[ax]
        add('prop', lambda r, k=k, face=face: [f'stall{k}_g{[rotv(0, 1, g) for g in range(4)].index(rotv(*face, r))}'], x * T, y * T, sh=(6, 2, 26, 9, 0.6), block=(18, 18), r=34)
    for (x, y, ax) in BENCHES:
        add('prop', lambda r, ax=ax: ['bench_r0' if rotv(*((1, 0) if ax == 'u' else (0, 1)), r)[1] == 0 else 'bench_r1'], x * T, y * T,
            sh=(5, 2, 22, 7, 0.5), block=(22, 7) if ax == 'u' else (7, 22), r=24)
    # donice przy fontannie, pałacu i katedrze
    PL = [(60 + 6.4 * math.cos(a), 94 + 6.4 * math.sin(a)) for a in [math.pi / 4 + k * math.pi / 2 for k in range(4)]]
    PL += [(57, 80.2), (57, 69.6), (63, 69.6), (77.2, 94), (84.8, 94), (74.6, 94), (87.4, 94), (49.6, 87), (49.6, 93.4), (81.2, 51.4), (89.3, 51.2), (97.4, 51.2), (105.2, 51.4)]
    for i, (x, y) in enumerate(PL):
        add('prop', [f'planter{i % 4}'], x * T, y * T, block=(18, 18), r=20)
    # port i koszary
    for i, (x, y) in enumerate([(19.6, 78.6), (18.2, 80.6), (16.4, 78.4), (20.6, 85.2), (18.6, 87.6), (14, 86.6), (15.2, 79.2)]):
        add('prop', [f'crates{i % 4}'], x * T, y * T, block=(16, 16), r=20)
    for (x, y) in [(20.8, 80.9), (21.2, 81.6), (17.2, 85), (17.9, 85.4), (13.8, 78), (80, 28.6), (80.7, 28.7)]:
        add('prop', ['barrel'], x * T, y * T, block=(8, 8), r=9)
    for (x, y) in DUMMIES:
        add('prop', ['dummy'], x * T, y * T, sh=(2, 0, 12, 5, 0.6), block=(9, 9), r=14)
    for i, (x, y) in enumerate([(79.2, 29.4), (89.8, 29.4), (79.2, 33.4), (89.8, 33.4)]):
        add('flag', [f'flag{i % 3}_0'], x * T, y * T, h=BASE, dz=2, ph=ph(), r=10)
    # sztandary na basztach bramnych i co drugiej baszcie muru
    c = MID * T
    for (gx, gy) in [(c + s * (GATE + GATE_T), c + t * R * T) for s in (-1, 1) for t in (-1, 1)] + [(c + t * R * T, c + s * (GATE + GATE_T)) for s in (-1, 1) for t in (-1, 1)]:
        out.append(('flag', ['flag0_0'], OU + gx, OV + gy, BASE + TOWER_TH, 4, ph(), None, None))
    for i, (tx, ty, _) in enumerate(wall_towers()):
        out.append(('flag', [f'flag{i % 3}_0'], OU + tx, OV + ty, BASE + WALL_H + 30, 4, ph(), None, None))
    # pochodnie na licach baszt bramnych
    for s in (-1, 1):
        for side in (-1, 1):
            for g in (-1, 1):
                a, b, n = c + g * (GATE + 12), c + s * R * T + side * (GATE_T + 1), side
                out.append(('torch', face_of((0, n), ('torch0', 'torch0')), OU + a, OV + b, BASE + 84, 3, None, None, None))
                out.append(('torch', face_of((n, 0), ('torch0', 'torch0')), OU + b, OV + a, BASE + 84, 3, None, None, None))
    # latarnie wzdłuż ulic
    for (pts, w) in ROADS:
        run, side = 0.0, 1
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            L = math.hypot(x1 - x0, y1 - y0)
            while run < L:
                t = run / L
                nx, ny = -(y1 - y0) / L, (x1 - x0) / L
                x, y = (x0 + (x1 - x0) * t + nx * side * (w / 2 + 0.25)) * T, (y0 + (y1 - y0) * t + ny * side * (w / 2 + 0.25)) * T
                run += 7.5
                side = -side
                if not (40 < x < SZ - 40 and 40 < y < SZ - 40) or math.hypot(x - c, y - c) > R * T - 70 or at(solid, x, y) < 16 or not free(x, y, 40):
                    continue
                if any(rect(x / T, y / T, q) for q in SQUARES):
                    continue
                add('lamp', ['lamp'], x, y, sh=(2, 0, 7, 3, 0.7), block=(6, 6), r=12)
            run -= L
    for (x, y) in [(51.4, 90.5), (51.4, 98), (71.6, 90), (71.6, 98), (56, 103.4), (64, 103.4), (82, 58), (106.4, 54), (106.4, 66), (88, 68.4), (100, 68.4), (74.6, 100), (13, 88.4), (21.6, 77.6), (56.6, 70.4), (63.4, 70.4),
                   (78.6, 34), (90.4, 34)]:
        if free(x * T, y * T, 14):
            add('lamp', ['lamp'], x * T, y * T, sh=(2, 0, 7, 3, 0.7), block=(6, 6), r=12)
    # ogrody: rabaty w kwaterach, żywopłot na obwodzie, drzewa w rogach
    for q in GARDENS:
        cx, cy = q[0] + q[2] / 2, q[1] + q[3] / 2
        for iy in np.arange(q[1] + 0.8, q[1] + q[3] - 0.4, 1.1):
            for ix in np.arange(q[0] + 0.8, q[0] + q[2] - 0.4, 1.0):
                if at(soft, ix * T, iy * T) < 14 or not free(ix * T, iy * T, 4):
                    continue
                edge = min(ix - q[0], q[0] + q[2] - ix, iy - q[1], q[1] + q[3] - iy) < 1.2
                k = int((iy - q[1]) / 1.1)
                if edge:
                    add('bush', [f'bush{(int(ix * 3) + k) % 4}'], ix * T, iy * T, ph=ph(), sh=(3, 1, 8, 4, 0.65), r=8)
                elif abs(ix - cx) > 3.4 and abs(iy - cy) > 4.6 and rng.random() < 0.22 and free(ix * T, iy * T, 40):
                    add_tree(add, rng, ix * T, iy * T, ph)
                else:
                    add('bush', [f'flowers{(k + (ix > cx)) % 4}'], ix * T, iy * T, ph=ph(), r=6)
    # kwiaty przy drzwiach domów
    for i, b in enumerate(buildings()):
        if b['tag'] in ('ptower', 'ctower', 'btower', 'palace'):
            continue
        for s in (-1, 1):
            o = b['doorw'] + 13
            x, y = ((b['u1'] + 13, (b['v0'] + b['v1']) / 2 + s * o) if b['door'] == 'u' else ((b['u0'] + b['u1']) / 2 + s * o, b['v1'] + 13))
            x, y = x - OU, y - OV
            if free(x, y, 6) and at(solid, x, y) > 4:
                add('bush', [f'flowers{(i * 3 + s) % 4}'], x, y, ph=ph(), r=8)
    # drzewa, krzewy i kwietniki na trawnikach (oraz łąka za murem)
    for _ in range(9000):
        x, y = rng.uniform(20, SZ - 20), rng.uniform(20, SZ - 20)
        rad = math.hypot(x - c, y - c) - R * T
        if abs(rad) < 100 and rad > -WALL_W - 90 or min(abs(x - c), abs(y - c)) < 90 and rad > -200:
            continue
        s = at(soft, x, y)
        k = rng.random()
        if k < 0.34 and s > 34 and free(x, y, 44):
            add_tree(add, rng, x, y, ph)
        elif k < 0.62 and s > 14 and free(x, y, 16):
            b_ = rng.randrange(8)
            add('bush', [f'bush{b_}'], x, y, ph=ph(), sh=(4, 1, 9, 4, 0.65), r=10)
        elif k < 0.9 and rad < 0 and s > 12 and free(x, y, 14):
            add('bush', [f'flowers{rng.randrange(4)}'], x, y, ph=ph(), r=9)
    # dym z kominów
    for b in buildings():
        ch = chimney(b)
        if ch and hsh(b['u0'], b['v0'], 402) > 0.5:
            out.append(('smoke', [], (ch[0] + ch[1]) / 2, (ch[2] + ch[3]) / 2, ch[4] + 2, ('front', b, 5), None, None, None))
    return out


def add_tree(add, rng, x, y, ph):
    if rng.random() < 0.3:
        kind, s0 = rng.choice(('dab', 'jablon', 'jablon')), rng.randrange(4)
        add('prop', lambda r, kind=kind, s0=s0: [f'ptree_{kind}_{(s0 + r) % 4 + 1}'], x, y, sh=(18, 0, 36, 13, 0.62), block=(6, 6), r=30)
    else:
        i = rng.randrange(10)
        rr_ = 26 + 2 * i
        add('tree', [f'tree{i}_t', f'tree{i}_c'], x, y, ph=ph(), sh=(rr_ * 0.55, 0, rr_ * 1.15, rr_ * 0.42, 0.62), block=(9, 9), r=26)


# ------------------------------------------------------------------ komórka
_PROPS = None


def gen_cell(ci, cj):
    import worldgen as WG
    global _PROPS
    N, W, HS, X0, Y0 = WG.N, WG.W, WG.HS, WG.X0, WG.Y0
    ou, ov = ci * C, cj * C
    iv, iu = np.mgrid[0:N, 0:N]
    gu, gv = (ou - M + iu).astype(np.float64), (ov - M + iv).astype(np.float64)
    H, MAT, wwalk = apply(gu, gv)

    def face_of(n, names):
        def f(r):
            m = WG.rot_vec(*n, r)
            return [names[0]] if m == (1, 0) else [names[1]] if m == (0, 1) else None
        return f
    if _PROPS is None:
        _PROPS = props(WG.rot_vec, face_of)
    specs = [p for p in _PROPS if ou - M + 4 <= p[2] < ou + C + M - 4 and ov - M + 4 <= p[3] < ov + C + M - 4]
    blds = [b for b in buildings() if b['u1'] > ou - M - 4 and b['u0'] < ou + C + M + 4 and b['v1'] > ov - M - 4 and b['v0'] < ov + C + M + 4]
    d = WG.OUT / f'c{ci}{cj}'
    d.mkdir(parents=True, exist_ok=True)
    for r in WG.ROTS:
        (pa, qa), (pb, qb) = WG.rot_pt(ou, ov, r), WG.rot_pt(ou + C - 1, ov + C - 1, r)
        op, oq = min(pa, pb), min(qa, qb)
        Pg, Qg = (op - M + iu).astype(np.int64), (oq - M + iv).astype(np.int64)
        Ug, Vg = WG.rot_pt(Pg, Qg, (4 - r) % 4)
        IU, IV = (Ug - ou + M).astype(np.int64), (Vg - ov + M).astype(np.int64)
        Hr, MATr = H[IV, IU], MAT[IV, IU]
        Rn = TR.render(Pg, Qg, Hr, MATr, [WG.rot_building(b, r) for b in blds], WG.PALS, W, HS, X0, Y0, seed=ci * 3 + cj)
        img, dep, kind = Rn['img'], Rn['dep'], Rn['kind']
        # ---- malowanie ścian: wysokość z położenia piksela, oś ściany z sąsiadów teksela
        ys, xs = np.nonzero(kind == TR.CLIFF_KIND)
        P_, Q_ = Rn['pu'][ys, xs], Rn['pv'][ys, xs]
        lp, lq = P_ - (op - M), Q_ - (oq - M)
        Z = (lp + lq) // 2 + Y0 - ys
        qn = np.minimum(lq + 1, N - 1)
        pn = np.minimum(lp + 1, N - 1)
        front_q = Hr[qn, lp] <= Hr[lq, pn]                               # lico zwrócone do +q (jak faceL w rendererze)
        Uw, Vw = WG.rot_pt(P_, Q_, (4 - r) % 4)
        px = img[ys, xs]
        paint_faces(px, kind[ys, xs], Uw.astype(np.float64), Vw.astype(np.float64), Z.astype(np.float64), xs, ys, front_q if r % 2 else ~front_q)
        img[ys, xs] = px

        def ground_shadow(x, y, rx, ry, k=0.6, dx=0.0):
            x0, x1, y0, y1 = int(max(0, x + dx - rx - 2)), int(min(W, x + dx + rx + 3)), int(max(0, y - ry - 2)), int(min(HS, y + ry + 3))
            if x1 <= x0 or y1 <= y0:
                return
            yy, xx = np.mgrid[y0:y1, x0:x1]
            e = ((xx - x - dx) / rx) ** 2 + ((yy - y) / ry) ** 2 + K.BAYER[yy % 4, xx % 4] * 0.25
            kd = kind[y0:y1, x0:x1]
            m = (e < 1) & (kd >= 0) & (kd != TR.CLIFF_KIND) & (kd != TR.WATER)
            sub = img[y0:y1, x0:x1]
            sub[m] = sub[m] * k * np.array([0.85, 0.95, 1.15])

        def loc(u, v):
            a, b = WG.rot_pt(u, v, r)
            return a - op + M, b - oq + M
        ents = []
        for (k, names, u, v, h, dz, ph, sh, _) in specs:
            nm = names(r) if callable(names) else names
            if nm is None:
                continue
            lp_, lq_ = loc(u, v)
            if h is None:
                h = int(H[int(np.clip(v - ov + M, 0, N - 1)), int(np.clip(u - ou + M, 0, N - 1))])
            x, y = int(lp_ - lq_ + X0), int((lp_ + lq_) // 2 - h + Y0)
            if isinstance(dz, tuple):                                      # przed dachem budynku (najbliższy narożnik)
                b = dz[1]
                z = int(max(sum(loc(a, c)) for a in (b['u0'], b['u1']) for c in (b['v0'], b['v1'])) - 2 * M) + dz[2]
            else:
                z = int(lp_ + lq_ - 2 * M) + dz
            if sh:
                ground_shadow(x, y + sh[1], sh[2], sh[3], sh[4], dx=sh[0])
            e = dict(k=k, s=nm, x=x, y=y, z=z)
            if ph is not None:
                e['ph'] = ph
            ents.append(e)
        for (u0, u1, v0, v1) in gate_decks():
            if ou - M <= (u0 + u1) / 2 < ou + C + M and ov - M <= (v0 + v1) / 2 < ov + C + M:
                alu = u1 - u0 > v1 - v0
                lp_, lq_ = loc((u0 + u1) / 2, (v0 + v1) / 2)
                ents.append(dict(k='prop', s=['gdeck_p' if WG.rot_vec(*((1, 0) if alu else (0, 1)), r)[0] != 0 else 'gdeck_q'], x=int(lp_ - lq_ + X0),
                                 y=int((lp_ + lq_) // 2 - BASE - TOWER_TH + Y0), z=int(lp_ + lq_ - 2 * M) + GATE + 20))
        ip, iq = np.clip(Rn['pu'] - (op - M), 0, N - 1), np.clip(Rn['pv'] - (oq - M), 0, N - 1)
        Uw, Vw = WG.rot_pt(Rn['pu'], Rn['pv'], (4 - r) % 4)
        pick = np.clip(Uw - ou + M, 0, N - 1), np.clip(Vw - ov + M, 0, N - 1)
        sfx = '' if r == 0 else f'_r{r}'
        WG.save_water(d, Rn, kind, ip, iq, sfx, coarse=True)
        bands, _, _ = WG.save_layers(d, Rn, img, kind, dep, Hr, ip, iq, M, pick=pick, sfx=sfx)
        meta = dict(cx=ci, cy=cj, name='Tornemia', biome='town', W=W, H=HS, X0=X0, Y0=Y0 + M, OFF=M, N=N, CELL=CELLW, NC=N // CELLW, size=C, rot=r, bands=bands, ents=ents)
        dk = [[u0 - ou + (0 if u1 - u0 > v1 - v0 else 4), u1 - ou - (0 if u1 - u0 > v1 - v0 else 4), v0 - ov + (4 if u1 - u0 > v1 - v0 else 0), v1 - ov - (4 if u1 - u0 > v1 - v0 else 0), BASE + TOWER_TH]
              for (u0, u1, v0, v1) in gate_decks() if u1 > ou - M and u0 < ou + C + M and v1 > ov - M and v0 < ov + C + M]
        if dk:
            meta['decks'] = dk
        json.dump(meta, open(d / f'meta{sfx}.json', 'w'), separators=(',', ':'))
        (WG.ROOT / 'build_tmp').mkdir(exist_ok=True)
        Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(WG.ROOT / 'build_tmp' / f'preview_c{ci}{cj}{sfx}.png')
    # ---- siatka chodzenia
    NC = N // CELLW
    sl = (slice(CELLW // 2, None, CELLW), slice(CELLW // 2, None, CELLW))
    cut = lambda a: a[sl][:NC, :NC]
    Hc, Mc, Uc, Vc = cut(H), cut(MAT), cut(gu), cut(gv)
    walk = np.isin(Mc, TR.WALKABLE) & (Hc < BASE + 60) | cut(wwalk)
    X, Y = Uc - OU, Vc - OV
    fo = np.maximum(np.maximum(np.abs(X - FOUNTAIN[0] * T), np.abs(Y - FOUNTAIN[1] * T)), (np.abs(X - FOUNTAIN[0] * T) + np.abs(Y - FOUNTAIN[1] * T)) * 0.7071)
    walk &= fo > FOUNTAIN[2] * T + 2
    for yj in JETTIES:                                                    # słupki pomostów nie zagradzają
        walk |= (Mc == TR.WOOD) & (Hc <= BASE + 9)
    Hc = np.where(Mc == TR.WOOD, BASE, Hc)
    for p in specs:
        if p[8]:
            walk &= ~((np.abs(Uc - p[2]) < p[8][0]) & (np.abs(Vc - p[3]) < p[8][1]))
    walk |= (Mc == TR.WATER) & (Hc == STREAM_H)
    walk &= (X >= 0) & (X < SZ) & (Y >= 0) & (Y < SZ)
    lab, nl = ndi.label(walk, structure=np.ones((3, 3)))
    if nl:
        n_ = ndi.sum(walk, lab, range(1, nl + 1))
        walk &= ~np.isin(lab, 1 + np.nonzero(n_ < 60)[0])
    Image.fromarray(np.where(walk, np.clip(Hc + 1, 1, 254), 0).astype(np.uint8)).save(d / 'walk.png')
    print(f'komórka {ci},{cj} Tornemia: obiekty {len(specs)}, budynki {len(blds)}, {sum(f.stat().st_size for f in d.iterdir()) / 1e6:.1f} MB', flush=True)
    return ci, cj


# ------------------------------------------------------------------ world.json
def cellpos(x, y):
    """teksele miasta → komórka i współrzędne lokalne"""
    i, j = int(x // C), int(y // C)
    return dict(cx=CX0 + i, cy=CY0 + j, u=round(float(x - i * C), 1), v=round(float(y - j * C), 1))


def door_of(tag):
    b = next(q for q in PLACES if q['tag'] == tag)
    if b['door'] == 'u':
        return cellpos((b['x'] + b['w']) * T + 16, (b['y'] + b['h'] / 2) * T), [24.0, 6.0]
    return cellpos((b['x'] + b['w'] / 2) * T, (b['y'] + b['h']) * T + 16), [6.0, 24.0]


SHOPS = [('weapons', 'tshop_weapons', 'The Crossed Blades', 'Hadrian the Swordsmith', ['Every blade here was forged within these walls.', 'A dull sword is a heavy stick. Mine are not dull.']),
         ('armour', 'tshop_armour', "The King's Mail", 'Bertram the Armourer', ['Plate, mail or leather – it only has to be thicker than the claw.', 'The royal guard buys here. So should you.']),
         ('jewels', 'tshop_jewels', 'The Silver Thread', 'Oriel the Jeweller', ['Rings, amulets, gloves – small things that save lives.', 'Gold is soft. What I set in it is not.']),
         ('alchemist', 'tshop_alchemist', 'The Green Alembic', 'Sybil the Alchemist', ['Do not sniff the purple one. Really.', 'Potions, powders and scrolls, fresh every morning.'])]


def info():
    """opis miasta dla gry (world.json → tornemia, wnętrza)"""
    c = MID * T
    g = []
    for s in (-32, 32):
        o = R * T + WALL_W + 14
        for (x, y, fu, fv) in ((c - o, c + s, -1, 0), (c + o, c + s, 1, 0), (c + s, c - o, 0, -1), (c + s, c + o, 0, 1)):
            g.append(dict(cellpos(x, y), fu=fu, fv=fv))
        g.append(dict(cellpos(60 * T + s * 1.6, 70.6 * T), fu=0, fv=1))              # dwaj przy wejściu do pałacu
    xb = [dict(cellpos(x, y), fu=round(fu, 2), fv=round(fv, 2)) for (x, y, (fu, fv)) in crossbow_posts()]
    river = [[round(OU + float(river_x(y)) * T, 1), float(OV + y * T)] for y in np.arange(-4, 124.1, 2)]
    return dict(cx=CX0, cy=CY0, n=NCELL, center=[OU + c, OV + c], radius=R * T, start=cellpos(SPAWN[0] * T, SPAWN[1] * T), guards=g, crossbows=xb, river=river,
                riverHalf=RIVER_HALF * T, bridges=[[OV + (y - h) * T, OV + (y + h) * T] for (y, h) in BRIDGES], loftus=cellpos(LOFTUS[0] * T, LOFTUS[1] * T),
                fountain=[OU + FOUNTAIN[0] * T, OV + FOUNTAIN[1] * T], forge=[OU + FORGE_AT[0] * T, OV + FORGE_AT[1] * T], workshop=[OU + WORKSHOP_AT[0] * T, OV + WORKSHOP_AT[1] * T],
                gates=[[OU + x * T, OV + y * T, 'v' if k in 'NS' else 'u'] for k, (x, y) in GATES.items()],
                jetties=[[OU + (float(river_x(y)) - RIVER_HALF + JETTY_L) * T, OV + y * T] for y in JETTIES],
                places=[dict(name=n, g=[OU + x * T, OV + y * T]) for (n, x, y) in (
                    ('Royal Palace', 60, 66), ('Grand Cathedral', 81, 93.5), ('The Gilded Swan', 49, 90), ('The Crossed Blades (weapons)', 85.2, 50.6),
                    ("The King's Mail (armour)", 93.4, 50.6), ('The Silver Thread (jewellery)', 101.2, 50.6), ('The Green Alembic (alchemist)', 86, 66), ('Royal Barracks', 84.4, 27),
                    ('River port', 17, 82), ('Forge', *FORGE_AT), ('Siege workshop', *WORKSHOP_AT), ('Loftus, elven wizard', *LOFTUS))],
                benches=[dict(cellpos(x * T, y * T), axis=a) for (x, y, a) in BENCHES],
                patrols=[dict(cx=42, cy=1, route=[[a * T - C, b * T - C] for (a, b) in ((60, 42), (45, 47), (42, 60), (45, 73), (60, 79.5), (75, 73), (78, 60), (75, 47))]),
                         dict(cx=42, cy=2, route=[[a * T - C, b * T - 2 * C] for (a, b) in ((60, 86), (53.5, 94), (60, 102.4), (67.5, 94))]),
                         dict(cx=43, cy=1, route=[[a * T - 2 * C, b * T - C] for (a, b) in ((84, 60), (90, 52.5), (106, 52.5), (106, 60), (104, 68), (89, 66))]),
                         dict(cx=42, cy=0, route=[[a * T - C, b * T] for (a, b) in ((60, 34), (60, 10))])])


def update_world(world):
    """dopisuje miasto do world.json (wołane też z worldgen.main – pełne przeliczenie świata nie gubi Tornemii)"""
    cells = [c for c in world.get('cells', []) if (c['cx'], c['cy']) not in CELLS]
    world['cells'] = cells + [dict(cx=i, cy=j, name=n, biome='town', dir=f'c{i}{j}', group='tornemia') for (i, j), n in sorted(CELLS.items())]
    world['tornemia'] = info()
    ints = world.setdefault('interiors', {})
    if 'shop' not in ints:
        return
    for (tag, key, name, npc, lines) in SHOPS:                                       # to samo wnętrze co sklep w Stilden, inny towar i sprzedawca
        door, back = door_of(tag)
        base = {k: v for k, v in ints['shop'].items() if k not in ('door', 'back', 'npcPack', 'npcRoute')}
        ints[key] = dict(base, name=name, npcName=npc, lines=lines, door=door, back=back, npcPack=dict(weapons='sklepikarz', armour='straznik_bez_helmu', jewels='straganiarka', alchemist='czarodziejka')[tag], stock=tag)
    import tornemia_inn as INN
    door, back = door_of('inn')
    ints['swan'] = dict(INN.hall_info(), door=door, back=back)
    ints['swan_up'] = INN.upper_info()


def main():
    import worldgen as WG
    args = sys.argv[1:]
    want = [tuple(int(x) for x in a.split(',')) for a in args if ',' in a] or ([] if args else sorted(CELLS))
    (WG.ROOT / 'build_tmp').mkdir(exist_ok=True)
    if want:
        with Pool(min(int(os.environ.get('WG_JOBS', 4)), len(want))) as pool:
            pool.starmap(gen_cell, want, chunksize=1)
    if not args or 'inn' in args:
        import tornemia_inn as INN
        INN.gen()
    if 'noinfo' in args:
        return
    p = WG.OUT / 'world.json'
    world = json.load(open(p))
    update_world(world)
    json.dump(world, open(p, 'w'), separators=(',', ':'))
    print('world.json: Tornemia dopisana; domów', len(houses()))


if __name__ == '__main__':
    main()
