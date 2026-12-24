"""Tornemia – stolica Glastemii: osobny blok 3×3 komórek (41–43, 0–2) z dala od reszty świata, z 16 komórkami okolic (tornemia_land.py); dojście tylko zwojem.
Układ (kafle, u = x na wschód, v = y na południe, środek 60,60) jest też źródłem planu z góry (tools/tornemia_plan.py).
Renderer, zapis warstw i obroty widoku – z tools/worldgen.py, żeby nie zmieniać komórek starego świata.

Użycie:  python tools/tornemia.py               (9 komórek, karczma, world.json)
         python tools/tornemia.py 42,1          (wybrane komórki + world.json)
         python tools/tornemia.py info          (sam world.json)      python tools/tornemia.py inn   (wnętrza karczmy i sklepów)
WG_ROTS=0 – tylko widok 0 (podgląd), WG_JOBS – liczba procesów, WG_WALK=1 – sama siatka chodzenia."""
import json
import math
import os
import pickle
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
import tornemia_races as RC   # noqa: E402
import tornemia_land as LD    # noqa: E402
from pixelkit import hsh, vnoise, fbm, stretch   # noqa: E402

T, C, M = 32, 1280, 128
CX0, CY0, NCELL = 41, 0, 3               # blok komórek
OU, OV = CX0 * C, CY0 * C                # początek miasta w układzie świata
SZ = NCELL * C
BASE, STREAM_H, CELLW = 48, 34, 4
CITY = {(CX0 + i, CY0 + j): 'Tornemia' for i in range(3) for j in range(3)}
CELLS = {**CITY, **LD.NAMES}               # miasto i 16 komórek okolic (tornemia_land.py)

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
BANKS = [(_bank(7.4, 12, 108), 2.6), (_bank(-7.2, 24, 96), 2.4)]          # bulwary nad rzeką
ROADS = [                                # (punkty, szerokość)
    ([(60, -4), (60, 41)], 4), ([(124, 60), (78, 60)], 4), ([(60, 124), (60, 78)], 5), ([(-4, 60), (42, 60)], 4),
    (arc(20.3, 0, 360, 120), 3), (arc(40, -112, -76), 2.4), (arc(50.5, -80, -7), 2.2), (arc(50.5, 7, 82), 2.2), *BANKS,
    ([(21.5, 25), (45, 23.5)], 3), ([(21, 90), (52, 90)], 3),
    (_bank(13.4, 14, 50), 2), (_bank(13.2, 95, 106), 2), (_bank(-13.2, 30, 42), 1.8),           # uliczki na tyłach kamienic
    ([(43.7, 38), (46, 42)], 2.2), ([(43.6, 30), (52, 33.5), (60, 33.5)], 2.2), ([(42.4, 14.5), (60, 12)], 2.2),
    ([(40, 105), (60, 107.5)], 2.2), ([(60, 107.5), (80, 105)], 2.2),
    ([(98.1, 88), (90.8, 88)], 2.2),
    ([(60, 30), (77, 31)], 2.2), ([(90, 31), (100, 30.5)], 2.2), ([(84, 34), (84, 41), (75, 46)], 2.2),
    ([(94, 69), (94, 80), (87, 97)], 2.4), ([(94, 78), (106, 79)], 2.2), ([(72, 98), (90, 97)], 3),
    ([(104, 51), (104, 40), (95, 38)], 2.2), ([(84, 38), (95, 38)], 2.2)]
SQUARES = [(50.5, 83, 22, 21), (81, 51, 26, 18), (74, 94, 15, 7), (78, 27.5, 13, 7), (12.5, 77, 10, 12)]
BRIDGES = [(60.0, 2.6), (25.0, 2.1), (90.0, 2.1)]        # mosty przez rzekę: y, pół-szerokość
BR_UP, BR_HALF = 72, 250                 # wyniesienie środka łukowatego mostu ponad grunt i jego pół-długość (teksele)
BR_ARCH, BR_SPRING, BR_RISE = 128, 10, 60    # wielki łuk pod mostem: pół-szerokość, nasada nad wodą, strzałka
br_top = lambda a: np.clip(BR_UP * (1 - (np.asarray(a, np.float64) / BR_HALF) ** 2), 0, BR_UP)
br_arch = lambda a, r=BR_ARCH: BR_SPRING + BR_RISE * r / BR_ARCH * np.sqrt(np.clip(1 - (np.asarray(a, np.float64) / r) ** 2, 0, None))
RG_HALF, RG_SPRING, RG_RISE = 92, 62, 76    # wielka brama rzeczna w murze: pół-szerokość, nasada łuku nad wodą, strzałka
rg_arch = lambda a, r=RG_HALF: RG_SPRING + RG_RISE * r / RG_HALF * np.sqrt(np.clip(1 - (np.asarray(a, np.float64) / r) ** 2, 0, None))
JETTIES = [79.5, 83.0, 86.5]             # pomosty portu (y), z zachodniego brzegu
JETTY_L = 5.2                            # długość pomostu od brzegu
YARD = (78.5, 28.2, 12, 5.8)             # plac ćwiczeń koszar
GARDENS = [(46.5, 15.5, 10.5, 15), (63.5, 15.5, 11.5, 13.5)]    # ogrody królewskie po obu stronach alei północnej
COLUMNS = [(60 + s * 3.9, v) for s in (-1, 1) for v in (105.6, 109, 112.4)] + [(60 + s * 3.9, v) for s in (-1, 1) for v in (8, 13, 18, 23, 28)]
# posągi stoją tylko przy czterech głównych ulicach (parami po obu stronach)
STATUES = [(60 + s * 3.7, v) for v in (36.6, 82.4) for s in (-1, 1)] + [(u, 60 + s * 3.5) for u in (79.8, 109.6, 19.7) for s in (-1, 1)]
# stragany w dwóch rzędach po obu stronach drogi, jeden przy drugim: rodzaje 0–2 (props2), 3–5 (tornemia_decor), 6 (tornemia_races)
STALLS = [((90.4 + 1.6 * i, 55.0), k, 'v') for i, k in enumerate((0, 3, 4, 1))] + [((91.2 + 1.6 * i, 63.6), k, 'v') for i, k in enumerate((5, 2, 6))]
# posągi dystryktów: rasa → miejsce i strona, w którą patrzy
RACE_STATUES = {'human': (101.6, 65.8, 'v'), 'elf': (53.6, 27.6, 'v'), 'orc': (101.4, 35.0, 'v'), 'undead': (103.4, 88.9, 'v'), 'halfling': (51.4, 102.2, 'v'), 'minotaur': (14.8, 82.6, 'u'), 'dwarf': (14.6, 34.4, 'v')}
WELLS = [(70.6, 101.2), (52.6, 85.2), (104.6, 65.4), (75.6, 33.2), (41.4, 54.4), (18.4, 35.4)]    # studnie (szukane jest najbliższe wolne miejsce)
BENCHES = [(54, 91, 'v'), (54, 97, 'v'), (66.5, 91, 'v'), (66.5, 97, 'v'), (57, 88.4, 'u'), (63, 88.4, 'u'), (56.6, 32, 'v'), (56.6, 24, 'v'),
           (63.4, 24, 'v'), (79, 99.6, 'u'), (87, 63, 'v'), (105.5, 58, 'v'), (37, 84, 'v')]
DUMMIES = [(81, 32), (84, 32.4), (87, 32)]
LIONS = 84                               # lwy w fontannie: odległość od środka (teksele)
GARDEN_TREE = (60.0, 59.2)               # wielkie drzewo na dziedzińcu pałacu
COURT = (54.0, 54.0, 12.0, 11.0)         # dziedziniec-ogród między skrzydłami

# budowle: tag, x, y, szer., gł. (kafle), okap, dach, paleta, ściany, drzwi, okna (u, v), dodatki
_B = lambda tag, x, y, w, h, eave, roof, pal, walls, door, wu, wv, **k: dict(dict(tidy=True), tag=tag, x=x, y=y, w=w, h=h, eave_=eave, roof=roof, pal=pal, walls=walls, door=door, wins_u=wu, wins_v=wv, **k)
SHOPDOOR = dict(open_door=True)
# pałac: ściany z białego marmuru, bardzo strome czerwone dachy, wysokie i wąskie okna; niskie skrzydła od frontu odsłaniają ogród na dziedzińcu
_P = lambda tag, x, y, w, h, eave, roof, wu, wv, wz, wh, pitch, **k: _B(tag, x, y, w, h, eave, roof, 'royal', 'stone', None, wu, wv, lancet=True, winz=wz, winh=wh, pitch=pitch, **{'winw': 5, 'wingap': 44, **k})
PG_Y, PG_HALF, PG_SPRING = 68.7, 38, 92   # wielka brama: lico korpusu bramnego (y), pół-szerokość i początek łuku
PALACE = [
    _P('palace', 58.2, 65.0, 3.6, 3.7, 206, 'gable_v', 0, 0, 36, 60, 1.9),               # korpus bramny (wnętrza: tornemia_palace.py)
    _P('palace', 51.6, 49.8, 16.8, 4.2, 290, 'gable_u', 2, 10, 34, 100, 2.4),
    _P('palace', 50.5, 54, 3.5, 11, 204, 'gable_v', 6, 2, 36, 124, 2.4),
    _P('palace', 66.0, 54, 3.5, 11, 204, 'gable_v', 6, 2, 36, 124, 2.4),
    _P('palace', 50.5, 65, 7.9, 3.1, 122, 'gable_u', 1, 4, 26, 70, 2.0),
    _P('palace', 61.6, 65, 7.9, 3.1, 122, 'gable_u', 1, 4, 26, 70, 2.0),
    _P('ptower', 50.1, 49.5, 3, 3, 392, 'hip', 2, 2, 292, 74, 4.6),
    _P('ptower', 66.9, 49.5, 3, 3, 392, 'hip', 2, 2, 292, 74, 4.6),
    _P('ptower', 50.0, 65.8, 2.9, 2.9, 282, 'hip', 2, 2, 40, 86, 4.6),
    _P('ptower', 67.1, 65.8, 2.9, 2.9, 282, 'hip', 2, 2, 40, 86, 4.6),
    _P('ptower', 56.3, 65.2, 2.075, 3.2, 196, 'hip', 1, 1, 118, 52, 4.4),
    _P('ptower', 61.625, 65.2, 2.075, 3.2, 196, 'hip', 1, 1, 118, 52, 4.4),
    _P('ptower', 57.2, 48.4, 5.6, 5.6, 430, 'hip', 4, 4, 40, 160, 3.1),
    *[_P('ptower', x, y, 1.4, 1.4, 470, 'hip', 1, 1, 400, 40, 6.0, winw=3) for x in (56.7, 61.9) for y in (47.9, 53.0)],
]
# balkony: x, y ściany, wysokość, normalna – tylko tam, gdzie są okna (te same wąskie i wysokie okna co na reszcie ściany): wieża środkowa,
# skrzydła boczne (w osi okna), baszty od frontu
BALCONIES = [(60, 54.0, 240, (0, 1)), (60, 48.4, 240, (0, -1)),
             *[(x, 54 + 11 * k / 12, 98, n) for (x, n) in ((50.5, (-1, 0)), (69.5, (1, 0))) for k in (3, 9)],
             (51.45, 68.7, 168, (0, 1)), (68.55, 68.7, 168, (0, 1)), (50.0, 67.25, 168, (-1, 0)), (70.0, 67.25, 168, (1, 0))]
CATHEDRAL = [
    _B('church', 78, 81, 6, 12, 180, 'gable_v', 'slate', 'stone', 'v', 8, 2, stained=True, winw=9, winh=84, winz=34, doorw=22, doorh=60, pitch=0.95),
    _B('church', 75, 83.4, 12, 3.6, 164, 'gable_u', 'slate', 'stone', None, 1, 6, stained=True, winw=9, winh=78, winz=34, pitch=1.1),
    _B('ctower', 75.5, 90.4, 2.6, 2.6, 262, 'hip', 'slate', 'stone', None, 1, 1, stained=True, winw=6, winh=30, winz=206, pitch=3.0),
    _B('ctower', 83.9, 90.4, 2.6, 2.6, 262, 'hip', 'slate', 'stone', None, 1, 1, stained=True, winw=6, winh=30, winz=206, pitch=3.0),
]
PLACES = [
    _B('inn', 40.2, 85.6, 8.6, 9.2, 158, 'gable_v', 'teal', 'timber_stone', 'u', 6, 5, open_door=True, lowh=74, pitch=1.0, winz=34, winh=26, wingap=44),
    _B('weapons', 82.4, 45.2, 5.6, 5, 134, 'gable_u', 'terracotta', 'timber_stone', 'v', 2, 4, pitch=1.3, lowh=88, wingap=44, **SHOPDOOR),
    _B('armour', 90.6, 45.2, 5.6, 5, 134, 'gable_u', 'blue', 'stone', 'v', 2, 4, pitch=1.3, lowh=88, wingap=44, **SHOPDOOR),
    _B('jewels', 98.6, 45.2, 5.2, 5, 134, 'gable_u', 'purple', 'merchant', 'v', 2, 4, pitch=1.3, lowh=88, wingap=44, **SHOPDOOR),
    _B('alchemist', 81.6, 63.2, 4.2, 5.4, 132, 'gable_v', 'teal', 'plaster', 'u', 4, 2, pitch=1.4, lowh=88, wingap=44, **SHOPDOOR),
    _B('barracks', 78.4, 22.2, 12, 4.6, 118, 'gable_u', 'terracotta', 'stone', 'v', 2, 8, pitch=1.0, doorw=16, doorh=50),
    _B('btower', 75.8, 22.2, 2.6, 2.8, 172, 'hip', 'terracotta', 'stone', None, 1, 1, winz=120, pitch=1.8),
    _B('store', 9.6, 80, 2.8, 5, 84, 'gable_v', 'slate', 'timber_stone', 'u', 3, 1, pitch=1.4),
]
# siedziby rad siedmiu ras: rasa → budynek (wnętrza: tornemia_halls.py); każda w swoim dystrykcie, drzwiami do ulicy
_H = lambda key, x, y, w, h, eave, roof, pal, walls, door, **k: _B('hall_' + key, x, y, w, h, eave, roof, pal, walls, door, 3 if door == 'u' else 2, 4 if door == 'v' else 3, open_door=True, doorw=14, doorh=52, **{'lowh': 78, 'pitch': 1.3, 'wingap': 44, **k})
HALLS = [
    _H('human', 97, 70.6, 7.4, 5.6, 150, 'gable_u', 'royal', 'stone', 'v', path=1.5, stained=True, winw=8, winh=58, winz=40, pitch=1.5),
    _H('elf', 45.5, 25.2, 5.8, 4.6, 146, 'gable_u', 'teal', 'plaster', 'v', path=1.4, pitch=2.0),
    _H('orc', 92, 32, 6.8, 4.6, 104, 'gable_u', 'terracotta', 'timber_stone', 'v', path=0.6, pitch=1.7),
    _H('undead', 95, 81.4, 6.2, 5.2, 158, 'gable_v', 'purple', 'stone', 'v', path=0.8, stained=True, winw=7, winh=66, winz=40, pitch=2.3),
    _H('halfling', 42.4, 97.4, 6.6, 5.2, 92, 'gable_u', 'orange', 'plaster', 'v', path=2.2, pitch=1.2),
    _H('minotaur', 12.2, 72.6, 7.2, 4.2, 132, 'gable_u', 'blue', 'timber_stone', 'v', pitch=1.2),
    _H('dwarf', 10.9, 36.6, 4.8, 5.6, 120, 'gable_v', 'slate', 'stone', 'u', path=0.8, pitch=0.9),
]
PLACES += HALLS
# kuźnia i warsztat: modele z gry (src/data/structures.ts) – tu tylko wolne, brukowane miejsce (x, y, szer., gł.)
STRUCT_LOTS = [(9.2, 43.2, 8.9, 8.4), (8.4, 63.2, 10, 8.6)]
FORGE_AT, WORKSHOP_AT = (14.0, 47.4), (13.2, 67.0)
ALL_FIXED = PALACE + CATHEDRAL + PLACES
HOUSE_KINDS = [  # (szer., gł., okap, dach, ściany, okna u, okna v): kamień, tynk z murem pruskim i belki – bez bali i desek
    (3.0, 2.7, 122, 'gable_u', 'timber_stone', 2, 2), (2.6, 2.9, 128, 'gable_v', 'merchant', 2, 1), (2.9, 2.6, 118, 'gable_u', 'stone', 1, 2),
    (3.2, 2.5, 124, 'gable_u', 'plaster', 1, 2), (2.5, 3.0, 120, 'gable_v', 'stone', 2, 1), (2.8, 2.8, 126, 'gable_v', 'timber_stone', 2, 2),
    (3.4, 2.7, 124, 'gable_u', 'merchant', 1, 3), (2.4, 2.6, 118, 'gable_v', 'plaster', 1, 1)]
HOUSE_PAL = ['orange', 'blue', 'teal', 'purple', 'terracotta', 'terracotta', 'royal', 'slate']
ROW_KINDS = ['timber_stone', 'plaster', 'stone', 'merchant', 'timber_stone', 'stone', 'plaster']
ROW_DEPTH, ALLEY = 3.0, 1.3              # głębokość kamienicy nad rzeką i szerokość uliczki co 5 budynków
DOOR_N = {'u': (1, 0), 'v': (0, 1), '-u': (-1, 0), '-v': (0, -1)}

S = 8                                    # siatka układania planu (na kafel)


def band(xx, yy, pts, w):
    """maska pasa o szerokości w wzdłuż łamanej (w jednostkach xx, yy); siatka regularna – liczony tylko obrys odcinka"""
    m = np.zeros(xx.shape, bool)
    cx, cy, h = xx[0], yy[:, 0], w / 2
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        i = np.nonzero((cx >= min(x0, x1) - h) & (cx <= max(x0, x1) + h))[0]
        j = np.nonzero((cy >= min(y0, y1) - h) & (cy <= max(y0, y1) + h))[0]
        if not len(i) or not len(j):
            continue
        q = (slice(j[0], j[-1] + 1), slice(i[0], i[-1] + 1))
        X, Y, dx, dy = xx[q], yy[q], x1 - x0, y1 - y0
        t = np.clip(((X - x0) * dx + (Y - y0) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        m[q] |= (X - x0 - t * dx) ** 2 + (Y - y0 - t * dy) ** 2 <= h ** 2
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
    for (yb, hw) in BRIDGES:                                     # place przy zejściach z mostów
        ax = np.abs(xx - float(river_x(yb)))
        road |= (np.abs(yy - yb) < hw + 1.5) & (ax > 6.2) & (ax < 9.6)
    road &= rr > MOAT[1]
    return dict(rr=rr, river=river, moat=moat & ~pal_br, road=road, square=sq, pal_br=pal_br & (rr > MOAT[0] - 0.5) & (rr < MOAT[1] + 0.5))


def _grid():
    yy, xx = np.mgrid[0:120 * S, 0:120 * S] / S + 0.5 / S
    return xx, yy


@lru_cache(None)
def _taken():
    """miejsca zajęte przez budowle, bramy, ogrody, mosty (bez ulic)"""
    xx, yy = _grid()
    rr = np.hypot(xx - MID, yy - MID)
    busy = (rr > R - 3.4) | (rr < 22.4) | (np.abs(xx - river_x(yy)) < RIVER_HALF + 1)
    for q in GARDENS + [YARD] + STRUCT_LOTS:
        busy |= rect(xx, yy, q, 0.4)
    for b in PALACE + CATHEDRAL + PLACES:
        busy |= rect(xx, yy, box_of(b), 1.2)
    for (a, b) in COLUMNS + STATUES + [LOFTUS] + [q[:2] for q in RACE_STATUES.values()]:
        busy |= np.hypot(xx - a, yy - b) < 1.2
    for b in HALLS:                                              # wolne miejsce przed drzwiami siedzib
        busy |= rect(xx, yy, (b['x'] + b['w'], b['y'], 5.5, b['h'] + 3) if b['door'] == 'u' else (b['x'], b['y'] + b['h'], b['w'] + 3, 7), 0.2)
    for (y, hw) in BRIDGES:                                      # rampy mostów
        busy |= (np.abs(yy - y) < hw + 1.6) & (np.abs(xx - river_x(y)) < 9.8)
    far = rr > R - 5                                            # schody na mur przy bramach
    busy |= far & ((np.abs(np.abs(xx - MID) - 6.5) < 5) | (np.abs(np.abs(yy - MID) - 6.5) < 5))
    return busy


@lru_cache(None)
def wells():
    """studnie: najbliższe wolne miejsce przy ulicy, nie na jej środku"""
    xx, yy = _grid()
    m = masks(xx, yy)
    mid = np.zeros(xx.shape, bool)
    for p, w in ROADS:
        mid |= band(xx, yy, p, w + 0.9)
    busy = _taken() | mid | m['moat']
    for ((x, y), _, _) in STALLS:
        busy |= np.hypot(xx - x, yy - y) < 2.6
    for (x, y, _) in BENCHES:
        busy |= np.hypot(xx - x, yy - y) < 1.6
    room = ndi.distance_transform_edt(~busy) / S
    out = []
    for (x, y) in WELLS:
        d = np.where(room > 0.7, np.hypot(xx - x, yy - y), 1e9)
        i, k = np.unravel_index(np.argmin(d), d.shape)
        out.append((round(float(xx[i, k]), 2), round(float(yy[i, k]), 2)))
    return out


@lru_cache(None)
def rows():
    """kamienice nad rzeką: ściana w ścianę, szczytami do bulwaru, wąska uliczka co 5 domów → (domy, uliczki)"""
    xx, yy = _grid()
    busy = _taken().copy()
    for p, w in ROADS:
        if (p, w) not in BANKS:
            busy |= band(xx, yy, p, w + 0.3)
    for q in SQUARES:
        busy |= rect(xx, yy, q)
    for (a, b) in wells():
        busy |= np.hypot(xx - a, yy - b) < 1.3
    rng = random.Random(5)
    out, alleys = [], []
    for side in (1, -1):
        y, run, last = 12.0, 0, None
        while y < 107:
            w = rng.choice((2.4, 2.6, 2.8, 3.0))
            rx = float(river_x(y + w / 2))
            x = rx + 8.9 if side > 0 else rx - 8.6 - ROW_DEPTH
            x = round(x * 8) / 8
            if busy[int(y * S):int((y + w) * S) + 1, int(x * S):int((x + ROW_DEPTH) * S) + 1].any():
                y, run = y + 0.25, 0
                continue
            k = len(out)
            pal = rng.choice([p for p in HOUSE_PAL if p != last])
            last = pal
            out.append(_B('house', x, y, ROW_DEPTH, w, 118 + 8 * rng.randrange(5), 'gable_v' if k % 7 == 6 else 'gable_u', pal, ROW_KINDS[k % 7], '-u' if side > 0 else 'u',
                          2, 2, door2='u' if side > 0 else None, path=0.6, lowh=62, pitch=1.5 + 0.15 * rng.randrange(4), row=True))
            y, run = round((y + w) * T) / T, run + 1
            if run == 5:
                alleys.append((x - 0.6, y, ROW_DEPTH + 1.4, ALLEY))
                y, run = y + ALLEY, 0
    return out, alleys


@lru_cache(None)
def houses():
    """domy: rzędy kamienic nad rzeką, potem domy przy ulicach – drzwi z tej strony, z której jest najbliżej do ulicy"""
    xx, yy = _grid()
    m = masks(xx, yy)
    way = (m['road'] | m['square']) & ~m['river']
    busy = way | m['moat'] | _taken()
    for (a, b) in wells():
        busy |= np.hypot(xx - a, yy - b) < 1.5
    out, al = list(rows()[0]), rows()[1]
    for b in out:
        busy |= rect(xx, yy, box_of(b), 0.7)
    for q in al:
        busy |= rect(xx, yy, q)
    rng = random.Random(11)
    spots = [(x / 4, y / 4) for y in range(8, 472) for x in range(8, 472)]
    rng.shuffle(spots)
    for want in (0.75, 1.25, 1.75):                              # najpierw domy tuż przy ulicy
        for (x, y) in spots:
            k = rng.randrange(len(HOUSE_KINDS))
            w, h, eave, roof, walls, wu, wv = HOUSE_KINDS[k]
            if busy[int(y * S):int((y + h) * S) + 1, int(x * S):int((x + w) * S) + 1].any():
                continue
            best = None
            for (d, (ex, ey)) in DOOR_N.items():
                dx, dy = x + w / 2 + ex * w / 2, y + h / 2 + ey * h / 2
                L = next((j / 4 for j in range(1, int(want * 4) + 1) if way[min(959, max(0, int((dy + ey * j / 4) * S))), min(959, max(0, int((dx + ex * j / 4) * S)))]), None)
                if L is None or busy_path(busy, way, dx, dy, ex, ey, L):
                    continue
                cost = L + (0.3 if '-' in d else 0)                 # przy równej odległości: strona widoczna w widoku podstawowym
                if best is None or cost < best[0]:
                    best = (cost, d, L, dx, dy, ex, ey)
            if best:
                _, d, L, dx, dy, ex, ey = best
                out.append(_B('house', x, y, w, h, eave, roof, HOUSE_PAL[rng.randrange(len(HOUSE_PAL))], walls, d, wu, wv, path=L, lowh=62, pitch=1.6))
                busy |= rect(xx, yy, (x, y, w, h), 0.75)
                busy |= band(xx, yy, [(dx, dy), (dx + ex * L, dy + ey * L)], 1.2)
    return out


def busy_path(busy, way, dx, dy, ex, ey, L):
    for j in range(1, int(L * 8)):
        i, k = int((dy + ey * j / 8) * S), int((dx + ex * j / 8) * S)
        if busy[i, k] and not way[i, k]:
            return True
    return False


def farms():
    """zagrody przy polach i wiatrakach (tornemia_land.FARMS)"""
    return [_B('farm', x, y, w, h, 104, 'gable_u' if w >= h else 'gable_v', ('terracotta', 'orange', 'teal')[i % 3], ('timber_stone', 'plaster', 'merchant')[i % 3], d, 1, 2, lowh=52, pitch=1.6)
            for i, (x, y, w, h, d) in enumerate(LD.FARMS)]


@lru_cache(None)
def buildings():
    """budowle w tekselach świata, w kolejności rysowania (wieże po korpusach)"""
    out = []
    pinned = {'palace': 0, 'ptower': 1, 'church': 0, 'ctower': 1}
    for b in sorted(ALL_FIXED, key=lambda b: pinned.get(b['tag'], 0)) + houses() + farms():
        q = dict(b, u0=int(OU + b['x'] * T), u1=int(OU + (b['x'] + b['w']) * T), v0=int(OV + b['y'] * T), v1=int(OV + (b['y'] + b['h']) * T),
                 base=BASE, eave=BASE + b['eave_'], roofpal=TR.ROOF_PAL[b['pal']], mat=TR.ROOF, wins_u=b['wins_v'], wins_v=b['wins_u'])
        for k, v in dict(lowh=60, winz=27, winw=8, winh=24, wingap=30, doorw=11, doorh=45, pitch=1.2, open_door=False, stained=False).items():
            q.setdefault(k, v)
        out.append(q)
    return out


MARBLE = ('palace', 'ptower')


def rot_b(b, r):
    """budynek w widoku r (worldgen.rot_building) z drzwiami z dowolnej strony: rysowane są te, których ściana jest widoczna"""
    import worldgen as WG
    nb = dict(WG.rot_building(dict(b, door=None), r))
    for d in (b.get('door'), b.get('door2')):
        n = WG.rot_vec(*DOOR_N[d], r) if d else None
        if n in ((1, 0), (0, 1)):
            nb['door'] = 'u' if n == (1, 0) else 'v'
            break
    return nb


def door_at(b, d, off):
    """punkt przed drzwiami po stronie d (świat): środek ściany + off na zewnątrz"""
    (ex, ey), cu, cv = DOOR_N[d], (b['u0'] + b['u1']) / 2, (b['v0'] + b['v1']) / 2
    return cu + ex * ((b['u1'] - b['u0']) / 2 + off), cv + ey * ((b['v1'] - b['v0']) / 2 + off)


# ------------------------------------------------------------------ teren
def wall_towers():
    """okrągłe baszty muru: (x, y) środka na zewnątrz osi, promień (teksele, układ miasta)"""
    out = []
    for i in range(24):
        a = math.radians(7.5 + 15 * i)
        if min(abs(math.sin(a)), abs(math.cos(a))) < 0.2:       # przy bramach stoją baszty bramne
            continue
        if any(math.hypot(MID + R * math.cos(a) - x, MID + R * math.sin(a) - y) < 11 for (x, y, _) in river_gates()):
            continue
        out.append((MID * T + (R * T + 30) * math.cos(a), MID * T + (R * T + 30) * math.sin(a), 38))
    for (x, y, _) in river_gates():                              # para baszt po bokach bramy rzecznej
        a0 = math.atan2(y - MID, x - MID)
        for s in (-1, 1):
            a = a0 + s * 162 / (R * T)
            out.append((MID * T + (R * T + 30) * math.cos(a), MID * T + (R * T + 30) * math.sin(a), 38))
    return out


@lru_cache(None)
def river_gates():
    """środki bram rzecznych: (x, y w kaflach, nachylenie muru dv/du) – północna i południowa"""
    out = []
    for s in (-1, 1):
        y = MID + s * 50.0
        for _ in range(30):
            y = MID + s * math.sqrt(R * R - (float(river_x(y)) - MID) ** 2)
        x = float(river_x(y))
        out.append((x, y, -(x - MID) / (y - MID)))
    return out


def crossbow_posts():
    """kusznicy na murze: (u, v lokalnie w tekselach miasta, kierunek na zewnątrz)"""
    out = []
    for i in range(16):
        a = math.radians(11.25 + 22.5 * i + (-4 if i % 2 else 4))
        r = R * T - 15
        out.append((MID * T + r * math.cos(a), MID * T + r * math.sin(a), (math.cos(a), math.sin(a))))
    return out


def wall_benches():
    """ławki na murze co ok. 20 kafli: (u, v w tekselach miasta, kąt w stopniach) – między basztami, bliżej blanków"""
    return [(MID * T + (R * T + 12) * math.cos(math.radians(a)), MID * T + (R * T + 12) * math.sin(math.radians(a)), a) for a in range(10, 360, 20)]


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
    return ((c & ~pave) | ndi.binary_erosion(c))[12:-12, 12:-12]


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
    gx, gy = np.abs(x - GARDEN_TREE[0]), np.hypot(x - GARDEN_TREE[0], y - GARDEN_TREE[1])
    MAT[rect(x, y, COURT) & ~((gx < 1.0) & (y > GARDEN_TREE[1])) & ~((gy > 2.1) & (gy < 3.3))] = TR.GRASS     # ogród na dziedzińcu
    for q in rows()[1]:                                                             # uliczki między kamienicami
        MAT[rect(x, y, q)] = TR.PAVE
    # nabrzeża: kamienny pas wzdłuż rzeki i fosy
    rd = np.abs(x - river_x(y)) * T - RIVER_HALF * T
    MAT[(rd > 0) & (rd < 18) & inside] = TR.PAVE
    MAT[(rr > MOAT[1] * T) & (rr < MOAT[1] * T + 16)] = TR.PAVE
    # chodniki wokół budynków i ścieżki od drzwi
    for b in buildings():
        q = (b['u0'], b['v0'], b['u1'] - b['u0'], b['v1'] - b['v0'])
        if b['u1'] < gu.min() - 90 or b['u0'] > gu.max() + 90 or b['v1'] < gv.min() - 90 or b['v0'] > gv.max() + 90:
            continue
        MAT[rect(gu, gv, q, 10 if b['tag'] in ('house', 'farm') else 22) & (H == BASE) & (rd > 0)] = TR.PAVE
        if b.get('path'):
            L = b['path'] * T + 8
            (ex, ey), (px, py) = DOOR_N[b['door']], door_at(b, b['door'], 0)
            along, side = (gu - px) * ex + (gv - py) * ey, np.abs((gu - px) * ey) + np.abs((gv - py) * ex)
            MAT[(side < 10) & (along > 0) & (along < L)] = TR.PAVE
    for (sx, sy, _) in RACE_STATUES.values():
        MAT[(np.hypot(X - sx * T, Y - sy * T) < 32) & (H == BASE) & (rd > 0)] = TR.PAVE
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
    # mosty przez rzekę: wysokie, łukowate, z balustradami (wielki przelotowy łuk wycina open_arches)
    for (yb, hw) in BRIDGES:
        ax, ay = np.abs(X - float(river_x(yb)) * T), np.abs(Y - yb * T)
        s_ = (ay < hw * T) & (ax < BR_HALF)
        z = BASE + np.floor(br_top(ax) / 2).astype(np.int32) * 2
        H[s_] = z[s_]
        MAT[s_] = TR.PAVE
        ed = s_ & (ay > hw * T - 7) & (ax < BR_HALF - 34)
        H[ed] = z[ed] + 12
        MAT[ed] = TR.WALL
        post = ed & ((ax.astype(np.int64) // 9) % 6 == 0)
        H[post] = z[post] + 19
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
    LD.apply(gu, gv, X / T, Y / T, H, MAT)                                          # okolice za murem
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
        for d_ in (b['door'], b.get('door2')):
            if d_:
                (ex, ey), (px, py) = DOOR_N[d_], door_at(b, d_, 0)
                along, side = (gu - px) * ex + (gv - py) * ey, np.abs((gu - px) * ey) + np.abs((gv - py) * ex)
                st = (along > 0) & (along <= 6) & (side < dw) & (MAT != TR.ROOF)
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
    if b['tag'] not in ('house', 'farm', 'inn', 'barracks', 'weapons', 'armour', 'jewels', 'alchemist'):
        return None
    cu, cv, hu, hv = (b['u0'] + b['u1']) / 2, (b['v0'] + b['v1']) / 2, (b['u1'] - b['u0']) / 2, (b['v1'] - b['v0']) / 2
    s = 1 if hsh(b['u0'], b['v0'], 401) > 0.5 else -1
    pu, pv, d = (cu + s * (hu - 12), cv, hv) if b['roof'] == 'gable_u' else (cu, cv + s * (hv - 12), hu)
    return int(pu - 5), int(pu + 4), int(pv - 5), int(pv + 4), int(b['eave'] + d * b['pitch'] + 16)


# ------------------------------------------------------------------ malowanie na ścianach (łuki mostów, kraty rzeki, jasny kamień, chorągwie)
GOLD = K.hexs(['#7a4c12', '#b47a1e', '#e2ac38', '#ffe08a'])
RED = K.hexs(['#5a0c14', '#8a141e', '#b8202a', '#d83a3c'])
CREAM = K.hexs(['#7c7264', '#a49884', '#c4b89e', '#dcd2b8', '#ece4ce', '#f8f3e4'])      # ciosy: narożniki, gzymsy, cokoły
IVORY = K.hexs(['#6e6a76', '#94909a', '#b4b0b4', '#cecac8', '#e2ddd6', '#f0ebe2', '#fcf9f2'])


BLOCKS = K.hexs(['#6c646c', '#7e767c', '#8c848a', '#9a9296', '#a89c98', '#bca27e', '#cbb08a'])      # bloki muru jak w terrain.render: szare i piaskowe


def edge_wall(img, wall, X, Y, Z, xs, ys, r):
    """mur miasta widziany prawie z kantu: cegły liczone wzdłuż muru ściskają się tam w paski, więc układ bloków idzie po ekranie (kolumna, wysokość)"""
    from worldgen import rot_vec
    x, y = X - MID * T, Y - MID * T
    rr = np.hypot(x, y)
    sel = wall & (np.abs(rr - R * T) <= WALL_W + 3) & (np.minimum(np.abs(x), np.abs(y)) > GATE + 2 * GATE_T) & (Z > BASE)
    if not sel.any():
        return
    nu, nv = rot_vec(x[sel] / rr[sel], y[sel] / rr[sel], r)
    f = np.abs(nu + nv) / math.sqrt(2)                                               # 1 – lico na wprost, 0 – z kantu
    q = np.nonzero(sel)[0][f < 0.5]
    z = Z[q] - BASE
    row = np.floor(z / 10).astype(int)
    a = xs[q] + (row % 2) * 11 + np.floor(hsh(row, row * 0 + 3, 911) * 6)
    col = np.floor(a / 22)
    h = hsh(col, row, 912)
    tone = np.where(h > 0.72, 5 + (h > 0.86), np.floor(h * 6.9))
    c = BLOCKS[np.clip(tone, 0, 6).astype(int)] * (1 + 0.05 * K.BAYER[ys[q] % 4, xs[q] % 4] - 0.04)[:, None]
    joint = (z % 10 < 1.1) | (a % 22 < 1)
    c = np.where(joint[:, None], c * 0.55, np.where((z % 10 > 8.8)[:, None], c * 1.09, c))
    img[q] = np.clip(c * (0.84 + 0.16 * np.clip(z / 60, 0, 1))[:, None], 0, 255)


def paint_faces(img, kind, U, V, Z, xs, ys, front_u, r=0):
    """U, V – świat, Z – wysokość punktu ściany; front_u – ściana prostopadła do osi u świata (normalna ±u)"""
    from tornemia_decor import lion_mask
    X, Y = U - OU, V - OV
    wall = kind == TR.CLIFF_KIND
    by = K.BAYER[ys % 4, xs % 4]
    pick = lambda pal, i: pal[np.clip(np.floor(i), 0, len(pal) - 1).astype(int)]
    edge_wall(img, wall, X, Y, Z, xs, ys, r)
    # budynki: jaśniejszy kamień (pałac – marmur), narożniki z ciosów, gzyms z ząbkami, listwa między piętrami, cokół
    xa, xb, ya, yb_ = X.min(), X.max(), Y.min(), Y.max()
    for b in buildings():
        u0, u1, v0, v1 = b['u0'] - OU, b['u1'] - OU, b['v0'] - OV, b['v1'] - OV
        if u1 < xa or u0 > xb or v1 < ya or v0 > yb_:
            continue
        q = np.nonzero(wall & (X >= u0) & (X <= u1) & (Y >= v0) & (Y <= v1))[0]
        if not len(q):
            continue
        zb, fu, d = Z[q] - BASE, front_u[q], b['by'] if 'by' in b else by[q]
        c = img[q]
        g = c.mean(1, keepdims=True)
        lit = b['tag'] in ('church', 'ctower', 'inn')
        grey = (np.ptp(c, axis=1) < 62) & (c.mean(1) > 60) & (zb < b['eave_'] + 260)       # tylko kamień i tynk (nie szyby, dachówka ani belki)
        if b['tag'] in MARBLE:
            new = pick(IVORY, (g[:, 0] - 52) / 24 + 1.4 + d - 1.1 * fu * 0.6)
        else:
            new = np.clip(g * (1.16 if lit else 1.12) + (26 if lit else 18), 0, 255) * np.array([1.03, 0.99, 0.90])
        c = np.where(grey[:, None], new, c)
        a = np.where(fu, Y[q] - v0, X[q] - u0)                                   # wzdłuż ściany i odległość od narożnika
        L = np.where(fu, v1 - v0, u1 - u0)
        e = np.minimum(a, L - a)
        shade = np.where(fu, 0.0, 0.0) + d
        pal = IVORY if b['tag'] in MARBLE else CREAM
        eave = b['eave_']
        body = zb < eave
        big = b['tag'] in (*MARBLE, 'church', 'ctower', 'inn', 'barracks')
        # drzwi i ich obramienie zostają
        dn = [DOOR_N[k] for k in (b['door'], b.get('door2')) if k]
        near = np.zeros(len(q), bool)
        for (ex, ey) in dn:
            near |= (fu == (ex != 0)) & (np.abs(a - L / 2) < b['doorw'] + 5) & (zb < b['doorh'] + b['doorw'] + 6)
        qn = body & (e < np.where(np.floor(zb / 9) % 2 == 0, 9, 5) * (1.0 if big or L.min() > 60 else 0.7)) & ~near
        c[qn] = pick(pal, 3.1 + shade[qn] - 1.5 * (zb[qn] % 9 < 1) + 0.7 * (zb[qn] % 9 > 7.5))
        pl = body & (zb < 9) & ~near
        c[pl] = pick(pal, 2.0 + shade[pl] - 1.0 * (a[pl] % 14 < 1) + 1.2 * (zb[pl] > 7))
        co = body & (zb >= eave - 7)
        c[co] = pick(pal, 3.6 + shade[co] + 1.0 * (zb[co] > eave - 2.5) - 1.4 * (zb[co] < eave - 5.8))
        dt = body & (zb < eave - 7) & (zb >= eave - 11)
        c[dt] = np.where((a[dt] % 7 < 4)[:, None], pick(pal, 3.2 + shade[dt]), c[dt] * 0.62)
        if b['walls'] != 'logs' and b['eave_'] > 90:
            for zs in ([b['lowh']] if b['tag'] not in MARBLE else range(150, int(eave) - 30, 150)):
                ls = body & (np.abs(zb - zs) < 2.6) & ~near
                c[ls] = pick(pal, 3.4 + shade[ls] + 1.0 * (zb[ls] > zs + 0.8) - 1.6 * (zb[ls] < zs - 1.4))
        if b['tag'] in (*MARBLE, 'church', 'ctower'):                                  # złota listwa pod okapem
            tr = np.abs(zb - (eave - 13)) < 1.6
            c[tr] = GOLD[np.clip(np.floor(1.6 + d[tr] + 0.8 * (zb[tr] > eave - 13)), 0, 3).astype(int)]
        img[q] = c
    # sztandary: czerwone ze złotym lwem i lamówką
    lm = lion_mask()

    def banner(sel, a, z1, w=14, L=64, flip=False):
        """sel – ściana, a – odległość od osi sztandaru, z1 – wierzch"""
        t_ = z1 - Z
        q = sel & (np.abs(a) < w) & (t_ >= 0) & (t_ < L - (w - np.abs(a)) * 0.7)
        if not q.any():
            return
        aa, tt = a[q], t_[q]
        k = w / 14
        i, j = np.floor((-aa if flip else aa) / k + 10).astype(int), np.floor((tt - 8 * k) / k).astype(int)
        ok = (i >= 0) & (i < 20) & (j >= 0) & (j < 20)
        lv = np.where(ok, lm[np.clip(j, 0, 19), np.clip(i, 0, 19)], 0)
        col = pick(RED, 1.9 + 0.7 * np.sin(aa * 0.55 + tt * 0.06) + by[q])
        rim = (np.abs(aa) > w - 2.4) | (tt < 2.4) | (tt > L - (w - np.abs(aa)) * 0.7 - 2.6)
        col = np.where((rim | (lv == 2))[:, None], pick(GOLD, 2.2 + by[q]), np.where((lv == 1)[:, None], GOLD[1], col))
        img[q] = col
        rod = sel & (np.abs(a) < w + 3) & (t_ > -3) & (t_ < 0)
        img[rod] = (58, 40, 26)
    def great_gate(sel, a, z):
        """wielka brama pałacu: marmurowy portal ze złotymi archiwoltami, uchylone dębowe wrota z okuciami, w głębi hol z czerwonym chodnikiem"""
        w, H_ = PG_HALF, PG_SPRING
        q = np.nonzero(sel & (np.abs(a) < w + 16) & (z >= 0) & (z < H_ + w + 16))[0]
        if not len(q):
            return
        e, zz, b_ = np.abs(a[q]), z[q], by[q]
        top = lambda r: H_ + np.sqrt(np.clip(r * r - e * e, 0, None))
        inn = lambda r: (e < r) & (zz < top(r))
        c_ = img[q]
        ang = np.floor(np.arctan2(np.maximum(zz - H_, 0), a[q]) * 9) % 2
        for (r, pal, i) in ((w + 13, IVORY, 4.6), (w + 9, GOLD, 1.8), (w + 7, IVORY, 5.4), (w + 3, IVORY, 3.0), (w + 1.5, GOLD, 2.4)):
            m = inn(r)
            c_[m] = pick(pal, i + b_[m] - (0.9 * ((ang[m] if r == w + 13 else 0) * (zz[m] > H_)) + (1.2 * (zz[m] % 13 < 1) if r == w + 13 else 0) * (zz[m] <= H_)))
        ho = inn(w)
        glow = np.exp(-((zz[ho] - 50) / 46) ** 2 - (e[ho] / 24) ** 2)
        c_[ho] = pick(K.hexs(['#2a1210', '#4a2016', '#7a3c1c', '#b4682a', '#e8a848', '#ffdc8c']), 0.8 + 4.0 * glow + b_[ho])
        col = ho & (np.abs(e - 19) < 2.4) & (zz > 10) & (zz < 96)                      # kolumny holu
        c_[col] = pick(IVORY, 2.4 + 1.6 * (e[col] < 19) + b_[col])
        rug = ho & (zz < 26) & (e < 15 - zz * 0.34)
        c_[rug] = np.where((e[rug] > 12.6 - zz[rug] * 0.34)[:, None], pick(GOLD, 2.4 + b_[rug]), pick(RED, 1.9 + b_[rug]))
        lf = ho & (e > w - 14 + 2.0 * (zz > H_))                                       # skrzydła wrót
        x = e[lf] - (w - 14)
        c_[lf] = pick(K.hexs(['#2c160c', '#4a2814', '#6e3e1e', '#94582c', '#b87a42']), 2.0 + b_[lf] - 1.3 * (x % 4.6 < 0.8))
        band = lf & ((np.abs(zz % 30 - 15) < 2.2) | (np.abs(e - (w - 13)) < 1))
        c_[band] = pick(GOLD, 1.8 + b_[band] + 0.9 * ((e[band] % 5) < 1.6))
        img[q] = c_
    # lew zwrócony w lewo patrzącego: na ścianie ±u i ±v oś „w prawo” ekranu zależy od obrotu widoku
    dx_ = xs - xs.mean()
    ru = np.corrcoef(X, dx_)[0, 1] < 0 if len(X) > 9 and np.ptp(X) > 0 else False
    rv = np.corrcoef(Y, dx_)[0, 1] < 0 if len(Y) > 9 and np.ptp(Y) > 0 else False
    pu, pv = wall & front_u, wall & ~front_u
    for (xo, face, z1, w, L) in ((57.34, 68.4, 104, 14, 66), (62.66, 68.4, 104, 14, 66), (58.3, 54, 250, 12, 60), (61.7, 54, 250, 12, 60),
                                 (51.6, 49.5, 280, 14, 66), (68.4, 49.5, 280, 14, 66)):
        banner(pv & (np.abs(Y - face * T) < 3), X - xo * T, BASE + z1, w, L, ru)
    for (yo, face, z1) in ((51, 50.1, 380), (51, 69.9, 380), (59.6, 50.5, 176), (59.6, 69.5, 176)):
        banner(pu & (np.abs(X - face * T) < 3), Y - yo * T, BASE + z1, 14, 66, rv)
    great_gate(pv & (np.abs(Y - PG_Y * T) < 3), X - 60 * T, Z - BASE)
    banner(pv & (np.abs(Y - PG_Y * T) < 3), X - 60 * T, BASE + 197, 17, 40, ru)
    c, rT = MID * T, R * T
    for s in (-1, 1):
        for g in (-1, 1):
            t = c + g * (GATE + GATE_T)
            banner(pv & (np.abs(np.abs(Y - (c + s * rT)) - GATE_T) < 3), X - t, BASE + TOWER_TH - 20, 21, 98, ru)
            banner(pu & (np.abs(np.abs(X - (c + s * rT)) - GATE_T) < 3), Y - t, BASE + TOWER_TH - 20, 21, 98, rv)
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
        sel = wall & ~front_u & (np.abs(np.abs(Y - yb * T) - hw * T) < 4) & (np.abs(X - rc) < RIVER_HALF * T + 60)
        a_ = np.abs(X - rc)
        for (z0, z1, k) in ((STREAM_H + br_arch(a_), STREAM_H + br_arch(a_, BR_ARCH + 9), 4.2), (BASE + br_top(a_) - 5, BASE + br_top(a_), 4.6)):       # klińce łuku i gzyms
            rg = sel & (Z >= z0) & (Z < z1) & (a_ < BR_ARCH + 9)
            img[rg] = pick(CREAM, k - 1.3 + by[rg] - 1.5 * (((np.arctan2(Z[rg] - STREAM_H, (X - rc)[rg]) * 34) % 3) < 0.35) * (k < 4.5))
    sel = wall & front_u & (np.abs(np.abs(X - 60 * T) - 2.5 * T) < 4) & (Y > 74 * T) & (Y < 79 * T)
    arch(sel, Y - (MID + (MOAT[0] + MOAT[1]) / 2) * T, 34, STREAM_H - 22, 0)
    dw = np.hypot(X - c, Y - c) - rT
    rx = X - river_x(Y / T) * T
    sel = wall & (np.abs(dw) < WALL_W + 8) & (np.abs(rx) < RG_HALF + 14) & (Z < BASE + WALL_H - 16)      # wielka brama: klińce łuku i złota obwódka
    for (z0, z1, k) in ((0, STREAM_H + rg_arch(rx, RG_HALF + 12), 4.4), (0, STREAM_H + rg_arch(rx, RG_HALF + 3), 2.4)):
        rg = sel & (Z < z1) & (np.abs(rx) < RG_HALF + (12 if k > 4 else 3))
        zz = Z[rg] - STREAM_H - RG_SPRING
        cut = np.where(zz > 0, (np.arctan2(zz, rx[rg]) * 30) % 3 < 0.35, Z[rg] % 13 < 1.2)
        img[rg] = pick(CREAM, k + by[rg] - 1.7 * cut) if k > 4 else pick(GOLD, 1.4 + by[rg])
    # okienka strzelnicze po obu stronach baszt i sztandary z lwem pośrodku odcinków muru (co 15°)
    deg = np.degrees(np.arctan2(Y - c, X - c))
    a_ = ((deg + 7.5) % 15 - 7.5) * rT * math.pi / 180
    q = wall & (np.abs(np.abs(dw) - WALL_W) < 5) & (np.abs(rx) > RIVER_HALF * T + 40) & (np.minimum(np.abs(X - c), np.abs(Y - c)) > 330)
    for o in (-96, 96):
        q1 = q & (np.abs(a_ - o) < 5) & (Z > BASE + 78) & (Z < BASE + 112)
        img[q1] = (170, 162, 150)
        q2 = q & (np.abs(a_ - o) < 2.4) & (Z > BASE + 81) & (Z < BASE + 109)
        img[q2] = (24, 20, 26)
    for fl in (False, True):
        half = q & ((_screen_dir(deg, ru, rv) < 0) == fl)
        banner(half, a_, BASE + WALL_H - 22, 21, 98, fl)
    # koronka kamienia (gzyms) pod chodnikiem muru
    q = wall & (np.abs(np.abs(dw) - WALL_W) < 5) & (np.abs(Z - (BASE + WALL_H - 14)) < 3)
    img[q] = np.clip(img[q] * 1.12 + 14, 0, 255)


def _screen_dir(deg, ru, rv):
    """znak zmiany x ekranu przy obchodzeniu muru w stronę rosnącego kąta (ru, rv – czy x ekranu maleje z X, Y)"""
    a = np.radians(deg)
    return -np.sin(a) * (-1 if ru else 1) + np.cos(a) * (-1 if rv else 1)


# ------------------------------------------------------------------ obiekty
def land_grid():
    """wysokości i materiały całej krainy co 8 tekseli (do ustawiania obiektów okolic)"""
    return apply(*np.meshgrid(OU + np.arange(LD.X0 * T, LD.X1 * T, 8) + 4.0, OV + np.arange(LD.Y0 * T, LD.Y1 * T, 8) + 4.0))[:2]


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
    rot4 = lambda r, base, face: [rotv(*base, g) for g in range(4)].index(rotv(*face, r))
    for ((x, y), k, ax) in STALLS:
        add('prop', lambda r, k=k, face=DOOR_N[ax]: [f'stall{k}_g{rot4(r, (0, 1), face)}'], x * T, y * T, sh=(6, 2, 26, 9, 0.6), block=(24, 18), r=34)
    for key, (x, y, ax) in RACE_STATUES.items():                     # posągi dystryktów
        add('prop', lambda r, key=key, face=DOOR_N[ax]: [f'dstat_{key}_{rot4(r, (0, 1), face)}'], x * T, y * T, sh=(5, 0, 17, 8, 0.6), block=(12, 12), r=44)
    for (x, y) in wells():
        add('prop', ['twell'], x * T, y * T, sh=(6, 2, 26, 11, 0.6), block=(22, 22), r=34)
    # pałac: ogromne drzewo na dziedzińcu, balkony ze sztandarami
    add('prop', ['gianttree'], GARDEN_TREE[0] * T, GARDEN_TREE[1] * T, sh=(20, 0, 150, 66, 0.66), block=(26, 26), r=60)
    for (x, y, z, n) in BALCONIES:
        out.append(('prop', face_of(n, ('balcony_u', 'balcony_v')), OU + x * T + n[0], OV + y * T + n[1], BASE + z, 34, None, None, None))
    # lwy w fontannie, pyskami na zewnątrz
    for n in DOOR_N.values():
        out.append(('prop', lambda r, n=n: [f'flion_{rot4(r, (1, 0), n)}'], OU + FOUNTAIN[0] * T + n[0] * LIONS, OV + FOUNTAIN[1] * T + n[1] * LIONS, BASE + 12, 6, None, None, None))
    # szyldy nad drzwiami sklepów i karczmy
    for b in buildings():
        if b['tag'] in ('weapons', 'armour', 'jewels', 'alchemist', 'inn'):
            (px, py), n = door_at(b, b['door'], 1), DOOR_N[b['door']]
            out.append(('prop', face_of(n, (f"tsign_{b['tag']}_u", f"tsign_{b['tag']}_v")), px, py, BASE + 64, 32, None, None, None))
    # siedziby rad: herb nad drzwiami i chorągwie po bokach
    for b in buildings():
        if b['tag'].startswith('hall_'):
            key, (px, py), n = b['tag'][5:], door_at(b, b['door'], 1), DOOR_N[b['door']]
            out.append(('prop', face_of(n, (f'dcrest_{key}_u', f'dcrest_{key}_v')), px, py, BASE + 60, 34, None, None, None))
            for s in (-1, 1):
                o = s * (((b['v1'] - b['v0']) if n[0] else (b['u1'] - b['u0'])) / 2 - 22)
                out.append(('prop', face_of(n, (f'dban_{key}_u', f'dban_{key}_v')), px + abs(n[1]) * o, py + abs(n[0]) * o, BASE + 14, 33, None, None, None))
    # ławki na murze (sprite obrócony tak, by siedzisko biegło wzdłuż muru)
    for (x, y, a) in wall_benches():
        tu, tv = -math.sin(math.radians(a)), math.cos(math.radians(a))
        out.append(('prop', lambda r, tu=tu, tv=tv: [f'wbench_{int(round(math.atan2(*rotv(tu, tv, r)[::-1]) / (math.pi / 8))) % 8}'], OU + x, OV + y, BASE + WALL_H, 2, None, None, (15, 15)))
    for (x, y, ax) in BENCHES:
        add('prop', lambda r, ax=ax: ['bench_r0' if rotv(*((1, 0) if ax == 'u' else (0, 1)), r)[1] == 0 else 'bench_r1'], x * T, y * T,
            sh=(5, 2, 22, 7, 0.5), block=(22, 7) if ax == 'u' else (7, 22), r=24)
    # donice przy fontannie, pałacu i katedrze
    PL = [(60 + 6.4 * math.cos(a), 94 + 6.4 * math.sin(a)) for a in [math.pi / 4 + k * math.pi / 2 for k in range(4)]]
    PL += [(57, 80.2), (56.6, 70.2), (63.4, 70.2), (77.2, 94), (84.8, 94), (74.6, 94), (87.4, 94), (49.6, 87), (49.6, 93.4), (81.2, 51.4), (89.3, 51.2), (97.4, 51.2), (105.2, 51.4)]
    for i, (x, y) in enumerate(PL):
        add('prop', [f'planter{i % 4}'], x * T, y * T, block=(18, 18), r=20)
    # port i koszary (nic przed drzwiami Horn Hall: kafle 12–19 × 77–80, tam staje wychodzący bohater)
    for i, (x, y) in enumerate([(19.6, 78.6), (18.2, 80.6), (19.9, 81.6), (20.6, 85.2), (18.6, 87.6), (14, 86.6), (15.3, 87.1)]):
        add('prop', [f'crates{i % 4}'], x * T, y * T, block=(16, 16), r=20)
    for (x, y) in [(20.8, 80.9), (21.2, 81.6), (17.2, 85), (17.9, 85.4), (15.2, 86), (80, 28.6), (80.7, 28.7)]:
        add('prop', ['barrel'], x * T, y * T, block=(8, 8), r=9)
    for (x, y) in DUMMIES:
        add('prop', ['dummy'], x * T, y * T, sh=(2, 0, 12, 5, 0.6), block=(9, 9), r=14)
    for i, (x, y) in enumerate([(79.2, 29.4), (89.8, 29.4), (79.2, 33.4), (89.8, 33.4)]):
        add('flag', ['lflag_0'], x * T, y * T, h=BASE, dz=2, ph=ph(), r=10)
    # sztandary na basztach bramnych i co drugiej baszcie muru
    c = MID * T
    for (gx, gy) in [(c + s * (GATE + GATE_T), c + t * R * T) for s in (-1, 1) for t in (-1, 1)] + [(c + t * R * T, c + s * (GATE + GATE_T)) for s in (-1, 1) for t in (-1, 1)]:
        out.append(('flag', ['lflag_0'], OU + gx, OV + gy, BASE + TOWER_TH, 4, ph(), None, None))
    for i, (tx, ty, _) in enumerate(wall_towers()):
        out.append(('flag', ['lflag_0'], OU + tx, OV + ty, BASE + WALL_H + 30, 4, ph(), None, None))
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
                if not by_hall(x / T, y / T, 2.2):
                    add('lamp', ['lamp'], x, y, sh=(2, 0, 7, 3, 0.7), block=(6, 6), r=12)
            run -= L
    for (x, y) in [(51.4, 90.5), (51.4, 98), (71.6, 90), (71.6, 98), (56, 103.4), (64, 103.4), (82, 58), (106.4, 54), (106.4, 66), (88, 68.4), (100, 68.4), (74.6, 100), (13, 88.4), (21.6, 77.6), (57.6, 71.4), (62.4, 71.4),
                   (78.6, 34), (90.4, 34)]:
        if free(x * T, y * T, 14):
            add('lamp', ['lamp'], x * T, y * T, sh=(2, 0, 7, 3, 0.7), block=(6, 6), r=12)
    # sztandary dystryktów na słupach wzdłuż ulic
    spots = []
    for (pts, w) in ROADS:
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            L = max(1e-6, math.hypot(x1 - x0, y1 - y0))
            for t in np.arange(0, L, 0.5):
                for sd in (-1, 1):
                    spots.append((x0 + (x1 - x0) * t / L - (y1 - y0) / L * sd * (w / 2 + 0.3), y0 + (y1 - y0) * t / L + (x1 - x0) / L * sd * (w / 2 + 0.3)))
    rng.shuffle(spots)
    for key in RC.KEYS:
        got = []
        for (x, y) in spots:
            if len(got) < 9 and RC.inside(key, x, y) and not by_hall(x, y, 3.2) and not any(b['tag'] != 'hall_' + key and by_hall(x, y, 9, b) for b in HALLS) and math.hypot(x - MID, y - MID) < R - 4 and all(math.hypot(x - a, y - b) > 7 for (a, b) in got) and at(solid, x * T, y * T) >= 20 and free(x * T, y * T, 26):
                got.append((x, y))
                add('flag', [f'dflag_{key}_0'], x * T, y * T, h=BASE, dz=2, ph=ph(), r=10)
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
        if b['tag'] in ('ptower', 'ctower', 'btower', 'palace', 'farm'):
            continue
        for s in (-1, 1):
            o = b['doorw'] + 13
            if not b['door'] or b.get('row'):
                continue
            (px, py), (ex, ey) = door_at(b, b['door'], 13), DOOR_N[b['door']]
            x, y = px + abs(ey) * s * o - OU, py + abs(ex) * s * o - OV
            if free(x, y, 6) and at(solid, x, y) > 4:
                add('bush', [f'flowers{(i * 3 + s) % 4}'], x, y, ph=ph(), r=8)
    # drzewa, krzewy i kwietniki na trawnikach (oraz łąka za murem)
    for _ in range(9000):
        x, y = rng.uniform(20, SZ - 20), rng.uniform(20, SZ - 20)
        rad = math.hypot(x - c, y - c) - R * T
        if rad > 0:                                                               # za murem sadzi tornemia_land
            continue
        if abs(rad) < 100 and rad > -WALL_W - 90 or min(abs(x - c), abs(y - c)) < 90 and rad > -200:
            continue
        s = at(soft, x, y)
        k = rng.random()
        if math.hypot(x / T - GARDEN_TREE[0], y / T - GARDEN_TREE[1]) < 12 and k < 0.34:            # w ogrodzie pałacu tylko jedno drzewo
            k = 0.7
        if k < 0.34 and s > 34 and free(x, y, 44):
            add_tree(add, rng, x, y, ph)
        elif k < 0.62 and s > 14 and free(x, y, 16):
            b_ = rng.randrange(8)
            add('bush', [f'bush{b_}'], x, y, ph=ph(), sh=(4, 1, 9, 4, 0.65), r=10)
        elif k < 0.9 and rad < 0 and s > 12 and free(x, y, 14):
            add('bush', [f'flowers{rng.randrange(4)}'], x, y, ph=ph(), r=9)
    # okolice: drzewa, uprawy, pastwiska, wioska (układ co 8 tekseli)
    LD.props(lambda k, names, x, y, h=None, dz=0, ph=None, sh=None, block=None: out.append((k, names, OU + x, OV + y, h, dz, ph, sh, block)), land_grid(), ph, rot4)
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


# ------------------------------------------------------------------ prześwity pod mostami
def open_arches(img, kind, Rn, ip, iq, op, oq, Y0, r, WG):
    """Wycina wielkie łuki mostów: piksel ściany pod łukiem staje się wodą albo wnętrzem sklepienia w warstwie gruntu
    (poza pasmami głębi), więc łódź płynąca pod mostem jest widoczna w prześwicie, a most ją zasłania.
    Zmienia img, kind, ip, iq; zwraca siłę cienia na wodzie pod mostem (0–1; od lica narasta stopniowo, więc nie widać granicy)."""
    shade = np.zeros(kind.shape, np.float32)
    N, M_ = WG.N, M
    ys, xs = np.nonzero(kind == TR.CLIFF_KIND)
    P_, Q_ = Rn['pu'][ys, xs], Rn['pv'][ys, xs]
    Z = (P_ - op + M_ + Q_ - oq + M_) // 2 + Y0 - ys
    U, V = WG.rot_pt(P_, Q_, (4 - r) % 4)
    X, Y = U - OU, V - OV
    bu, bv = WG.rot_vec(-1, -1, (4 - r) % 4)                                         # w głąb ekranu, w osiach świata
    for (yb, hw) in BRIDGES:
        rc = float(river_x(yb)) * T
        a = X - rc
        s_ = (np.abs(np.abs(Y - yb * T) - hw * T) < 3) & (np.abs(a) < BR_ARCH) & (Z - STREAM_H < br_arch(a))
        if not s_.any():
            continue
        j = np.nonzero(s_)[0]
        h, a0 = np.maximum(0, Z[j] - STREAM_H).astype(np.float64), a[j].astype(np.float64)
        hit = np.full(len(j), -1.0)
        for t in range(1, 90):
            m = (hit < 0) & (t <= h) & (h - t > br_arch(a0 + bu * t))
            m |= (hit < 0) & (t <= h) & (np.abs(a0 + bu * t) >= BR_ARCH)
            hit[m] = t
        yy, xx = ys[j], xs[j]
        st = hit >= 0                                                                # wewnętrzna ściana sklepienia
        course = (np.floor((h - hit) / 8) + np.floor(hit / 13)) % 2
        k = 2.1 - hit / 34 + 0.5 * course - 0.9 * ((h - hit) % 8 < 1) + K.BAYER[yy % 4, xx % 4] * 0.8
        img[yy[st], xx[st]] = CREAM[np.clip(np.floor(k[st]), 0, 3).astype(int)] * np.array([0.62, 0.66, 0.78])
        kind[yy[st], xx[st]] = TR.PAVE
        kind[yy[~st], xx[~st]] = TR.WATER
        shade[yy[~st], xx[~st]] = np.clip(h[~st] / 44, 0.01, 1)
        # teksel do animacji i wyboru: odkryta woda odbita względem lica mostu
        o = np.sign(Y[j] - yb * T)
        Un, Vn = np.clip(X[j], rc - RIVER_HALF * T + 20, rc + RIVER_HALF * T - 20) + OU, yb * T + o * (hw * T + 1 + h) + OV
        pn, qn = WG.rot_pt(Un, Vn, r)
        ip[yy, xx] = np.clip(pn - op + M_, 0, N - 1).astype(ip.dtype)
        iq[yy, xx] = np.clip(qn - oq + M_, 0, N - 1).astype(iq.dtype)
    # wielkie bramy rzeczne: tunel przez mur wzdłuż rzeki
    c = MID * T
    dw = np.hypot(X - c, Y - c) - R * T
    rx = X - river_x(Y / T) * T
    j = np.nonzero((np.abs(dw) < WALL_W + 3) & (np.abs(X - 28.5 * T) < 400) & (np.abs(rx) < RG_HALF) & (Z - STREAM_H < rg_arch(rx)))[0]
    if len(j):
        h, X0_, Y0_ = np.maximum(0, Z[j] - STREAM_H).astype(np.float64), X[j].astype(np.float64), Y[j].astype(np.float64)
        ray = lambda t: (X0_ + bu * t, Y0_ + bv * t)
        off = lambda q: q[0] - river_x(q[1] / T) * T
        inw = lambda q: np.abs(np.hypot(q[0] - c, q[1] - c) - R * T) < WALL_W
        hit = np.full(len(j), -1.0)
        for t in range(1, RG_SPRING + RG_RISE + 2):
            q = ray(t)
            o = off(q)
            hit[(hit < 0) & (t <= h) & inw(q) & ((np.abs(o) >= RG_HALF) | (h - t > rg_arch(o)))] = t
        yy, xx = ys[j], xs[j]
        st = hit >= 0
        course = (np.floor((h - hit) / 9) + np.floor(hit / 15)) % 2
        k = 2.2 - hit / 40 + 0.5 * course - 0.9 * ((h - hit) % 9 < 1) + K.BAYER[yy % 4, xx % 4] * 0.8
        img[yy[st], xx[st]] = CREAM[np.clip(np.floor(k[st]), 0, 3).astype(int)] * np.array([0.56, 0.58, 0.70])
        end = ray(h)
        land = ~st & (np.abs(off(end)) > RIVER_HALF * T - 6)                          # za murem widać już brzeg
        img[yy[land], xx[land]] = np.array([64, 92, 52.]) * (0.8 + 0.3 * K.BAYER[yy[land] % 4, xx[land] % 4])[:, None]
        wt = ~st & ~land
        kind[yy[st | land], xx[st | land]] = TR.PAVE
        kind[yy[wt], xx[wt]] = TR.WATER
        shade[yy[wt], xx[wt]] = np.clip(h[wt] / 60, 0.01, 1)
        o = np.where(dw[j] < 0, 1, -1) * np.where(Y0_ < c, 1, -1)                      # odkryta woda przed licem
        Vn = Y0_ + o * (3 + h * 0.8)
        Un = river_x(Vn / T) * T + np.clip(off((X0_, Y0_)), -RIVER_HALF * T + 24, RIVER_HALF * T - 24)
        pn, qn = WG.rot_pt(Un + OU, Vn + OV, r)
        ip[yy, xx] = np.clip(pn - op + M_, 0, N - 1).astype(ip.dtype)
        iq[yy, xx] = np.clip(qn - oq + M_, 0, N - 1).astype(iq.dtype)
    return shade


def preview(img, kind, shade, ents, path):
    """szybki podgląd: obiekty z atlasu rysowane po kolei głębi (bez zasłaniania przez ściany)"""
    f = preview_sprites(path.parent)
    spr = pickle.loads(f.read_bytes())
    a = np.clip(img, 0, 255).astype(np.uint8)
    a[shade > 0] = (30, 70, 110)
    im = Image.fromarray(a).convert('RGBA')
    for e in sorted(ents, key=lambda e: e['z']):
        for n in e['s']:
            if n in spr:
                px, (ax, ay) = spr[n]
                X_, Y_ = e['x'] - ax, e['y'] - ay
                cx, cy = max(0, -X_), max(0, -Y_)
                if cx < px.shape[1] and cy < px.shape[0]:
                    im.alpha_composite(Image.fromarray(px[cy:, cx:]), (X_ + cx, Y_ + cy))
    im.convert('RGB').save(path)


def preview_sprites(tmp):
    """duże sprite'y do podglądu, liczone raz na zmianę plików"""
    import tornemia_decor as D
    import tornemia_land_sprites as LS
    import tornemia_sprites as SP
    f = tmp / 'preview_sprites.pkl'                               # duże sprite'y raz na zmianę plików
    if not f.exists() or f.stat().st_mtime < max(Path(m.__file__).stat().st_mtime for m in (D, SP, LS)):
        f.write_bytes(pickle.dumps({**SP.sprites(), **D.sprites_world(), **LS.sprites()}))
    return f


# ------------------------------------------------------------------ komórka
_PROPS = None


def biome(i, j):
    """kraina: miasto i wioska bez potworów, reszta okolic – zielone wzgórza (poziomy 7–10)"""
    return 'town' if (i, j) in CITY or (i, j) == (44, 3) else 'greenhills'


def gen_cell(ci, cj):
    import worldgen as WG
    global _PROPS
    N, W, HS, X0, Y0 = WG.N, WG.W, WG.HS, WG.X0, WG.Y0
    ou, ov = ci * C, cj * C
    iv, iu = np.mgrid[0:N, 0:N]
    gu, gv = (ou - M + iu).astype(np.float64), (ov - M + iv).astype(np.float64)
    H, MAT, wwalk = apply(gu, gv)
    tx, ty = (gu - OU) / T, (gv - OV) / T
    m_ = masks(tx, ty)
    WET = ((m_['river'] | m_['moat'] | (m_['pal_br'] & (m_['rr'] > MOAT[0]) & (m_['rr'] < MOAT[1]))) & (LD.sea_d(tx, ty) > 0)) | LD.wet(tx, ty)
    FLAT = LD.no_occ(tx, ty, H, MAT)
    SOFT = FLAT & np.isin(MAT, (TR.GRASS, TR.DIRT, TR.PATH, TR.SAND))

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
    for r in () if os.environ.get('WG_WALK') else WG.ROTS:                   # WG_WALK=1 – sama siatka chodzenia, bez malowania
        (pa, qa), (pb, qb) = WG.rot_pt(ou, ov, r), WG.rot_pt(ou + C - 1, ov + C - 1, r)
        op, oq = min(pa, pb), min(qa, qb)
        Pg, Qg = (op - M + iu).astype(np.int64), (oq - M + iv).astype(np.int64)
        Ug, Vg = WG.rot_pt(Pg, Qg, (4 - r) % 4)
        IU, IV = (Ug - ou + M).astype(np.int64), (Vg - ov + M).astype(np.int64)
        Hr, MATr = H[IV, IU], MAT[IV, IU]
        Rn = TR.render(Pg, Qg, Hr, MATr, [rot_b(b, r) for b in blds], WG.PALS, W, HS, X0, Y0, seed=ci * 3 + cj, slabs=MATr != TR.PATH, wet=WET[IV, IU], soft=SOFT[IV, IU])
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
        paint_faces(px, kind[ys, xs], Uw.astype(np.float64), Vw.astype(np.float64), Z.astype(np.float64), xs, ys, front_q if r % 2 else ~front_q, r)
        img[ys, xs] = px

        ys, xs = np.nonzero(kind >= 0)                                   # okolice: pola, wioska, wrota podziemi
        P_, Q_ = Rn['pu'][ys, xs], Rn['pv'][ys, xs]
        Uw, Vw = WG.rot_pt(P_, Q_, (4 - r) % 4)
        px = img[ys, xs]
        view = [a[1] - 0.8 * a[0] for a in (WG.rot_vec(1, 0, r), WG.rot_vec(0, 1, r))]
        LD.paint(px, kind[ys, xs], Uw.astype(np.float64), Vw.astype(np.float64), xs, ys, OU, OV, ((P_ - op + M + Q_ - oq + M) // 2 + Y0 - ys).astype(np.float64), view)
        img[ys, xs] = px

        def ground_shadow(x, y, rx, ry, k=0.6, dx=0.0):
            x0, x1, y0, y1 = int(max(0, x + dx - rx - 2)), int(min(W, x + dx + rx + 3)), int(max(0, y - ry - 2)), int(min(HS, y + ry + 3))
            if x1 <= x0 or y1 <= y0:
                return
            yy, xx = np.mgrid[y0:y1, x0:x1]
            e = ((xx - x - dx) / rx) ** 2 + ((yy - y) / ry) ** 2 + K.BAYER[yy % 4, xx % 4] * 0.25
            kd = kind[y0:y1, x0:x1]
            m = (e < 1) & (kd >= 0) & (kd != TR.CLIFF_KIND) & (kd != TR.WATER) & (kd != TR.ROOF)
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
                ents.append(dict(k='prop', s=['tgate_p' if WG.rot_vec(*((1, 0) if alu else (0, 1)), r)[0] != 0 else 'tgate_q'], x=int(lp_ - lq_ + X0),
                                 y=int((lp_ + lq_) // 2 - BASE - TOWER_TH + Y0), z=int(lp_ + lq_ - 2 * M) + GATE + 20))
        ip, iq = np.clip(Rn['pu'] - (op - M), 0, N - 1), np.clip(Rn['pv'] - (oq - M), 0, N - 1)
        sfx = '' if r == 0 else f'_r{r}'
        shade = open_arches(img, kind, Rn, ip, iq, op, oq, Y0, r, WG)
        if os.environ.get('WG_PREVIEW'):                                 # sam obraz terenu z naniesionymi obiektami, bez zapisu warstw
            preview(img, kind, shade, ents, WG.ROOT / 'build_tmp' / f'preview_c{ci}{cj}{sfx}.png')
            continue
        Uw, Vw = WG.rot_pt(ip + op - M, iq + oq - M, (4 - r) % 4)
        pick = np.clip(Uw - ou + M, 0, N - 1), np.clip(Vw - ov + M, 0, N - 1)
        WG.save_water(d, Rn, kind, ip, iq, sfx, coarse=True)
        if (shade > 0).any():                                                  # woda w cieniu mostu
            f = d / f'water_a{sfx}.png'
            wa = np.array(Image.open(f))
            fb = d / f'water_b{sfx}.png'
            wb = np.array(Image.open(fb))
            dry = (shade > 0) & (wb < 100)                                     # odbity teksel wypadł na pomoście albo brzegu – bez piany, głęboka woda
            wa[..., 0] = np.where(dry, np.minimum(wa[..., 0], 50), wa[..., 0])
            wa[..., 0] = np.where(shade > 0, np.clip(wa[..., 0].astype(int) - np.round(34 * shade).astype(int), 1, 255), wa[..., 0])
            Image.fromarray(wa).save(f, optimize=True)
            Image.fromarray(np.where(dry, 255, wb).astype(np.uint8)).save(fb, optimize=True)
        bands, _, _ = WG.save_layers(d, Rn, img, kind, dep, Hr, ip, iq, M, no_occ=FLAT[IV, IU], pick=pick, sfx=sfx, overlap=True)
        meta = dict(cx=ci, cy=cj, name=CELLS[(ci, cj)], biome=biome(ci, cj), W=W, H=HS, X0=X0, Y0=Y0 + M, OFF=M, N=N, CELL=CELLW, NC=N // CELLW, size=C, rot=r, bands=bands, ents=ents)
        dk = [[u0 - ou + (0 if u1 - u0 > v1 - v0 else 4), u1 - ou - (0 if u1 - u0 > v1 - v0 else 4), v0 - ov + (4 if u1 - u0 > v1 - v0 else 0), v1 - ov - (4 if u1 - u0 > v1 - v0 else 0), BASE + TOWER_TH]
              for (u0, u1, v0, v1) in gate_decks() if u1 > ou - M and u0 < ou + C + M and v1 > ov - M and v0 < ov + C + M]
        for (yb, hw) in BRIDGES:                                          # łukowate mosty: [u0, u1, v0, v1, szczyt, oś łuku u, pół-długość, grunt]
            cu, cv, q = float(river_x(yb)) * T + OU - ou, yb * T + OV - ov, BR_ARCH + 6
            if cu + q > -M and cu - q < C + M and cv + hw * T > -M and cv - hw * T < C + M:
                dk.append([round(cu - q, 1), round(cu + q, 1), round(cv - hw * T + 8, 1), round(cv + hw * T - 8, 1), BASE + BR_UP, round(cu, 1), BR_HALF, BASE])
        if dk:
            meta['decks'] = dk
        json.dump(meta, open(d / f'meta{sfx}.json', 'w'), separators=(',', ':'))
        (WG.ROOT / 'build_tmp').mkdir(exist_ok=True)
        Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(WG.ROOT / 'build_tmp' / f'preview_c{ci}{cj}{sfx}.png')
    if os.environ.get('WG_PREVIEW'):
        return ci, cj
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
    ramps = np.zeros(walk.shape, bool)                                    # wjazdy na mosty też są brukiem na tej wysokości
    for (yb, hw) in BRIDGES:                                              # pod łukiem mostu woda; po moście chodzi się pomostem (decks)
        ax, br = np.abs(X - float(river_x(yb)) * T), np.abs(Y - yb * T) < hw * T
        ramps |= (ax < 280) & (np.abs(Y - yb * T) < hw * T - 6)
        w_ = br & (ax < BR_ARCH - 2)
        swim = w_ & (ax < BR_ARCH - 16)
        Hc = np.where(swim, STREAM_H, Hc)
        Mc = np.where(swim, TR.WATER, Mc)
        walk &= ~(w_ & ~swim)
    for p in specs:
        if p[8]:
            walk &= ~((np.abs(Uc - p[2]) < p[8][0]) & (np.abs(Vc - p[3]) < p[8][1]))
    walk |= (Mc == TR.WATER) & (Hc == STREAM_H)
    walk &= (X >= LD.X0 * T) & (X < LD.X1 * T) & (Y >= LD.Y0 * T) & (Y < LD.Y1 * T) & ~((Mc == TR.PAVE) & (Hc > BASE + 7) & (Hc < BASE + 20) & ~ramps)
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


def hall_front(b):
    """miejsce przed drzwiami siedziby (kafle)"""
    return (b['x'] + b['w'] + 0.9, b['y'] + b['h'] / 2) if b['door'] == 'u' else (b['x'] + b['w'] / 2, b['y'] + b['h'] + 0.9)


def by_hall(x, y, r, only=None):
    """czy punkt (kafle) leży przy drzwiach siedziby"""
    return any(math.hypot(x - hall_front(b)[0], y - hall_front(b)[1]) < r for b in ([only] if only else HALLS))


def info():
    """opis miasta dla gry (world.json → tornemia, wnętrza)"""
    import tornemia_halls as HL
    c = MID * T
    g = []
    for s in (-32, 32):
        o = R * T + WALL_W + 14
        for (x, y, fu, fv) in ((c - o, c + s, -1, 0), (c + o, c + s, 1, 0), (c + s, c - o, 0, -1), (c + s, c + o, 0, 1)):
            g.append(dict(cellpos(x, y), fu=fu, fv=fv))
        g.append(dict(cellpos(60 * T + s * 1.6, 70.6 * T), fu=0, fv=1))              # dwaj przy wejściu do pałacu
    xb = [dict(cellpos(x, y), fu=round(fu, 2), fv=round(fv, 2)) for (x, y, (fu, fv)) in crossbow_posts()]
    river = [[round(OU + float(river_x(y)) * T, 1), float(OV + y * T)] for y in np.arange(LD.Y0, LD.Y1 + 0.1, 2)]
    return dict(LD.info(cellpos, OU, OV), cx=CX0, cy=CY0, n=NCELL, center=[OU + c, OV + c], radius=R * T, start=cellpos(SPAWN[0] * T, SPAWN[1] * T), guards=g, crossbows=xb, river=river,
                riverHalf=RIVER_HALF * T, bridges=[[OV + (y - h) * T, OV + (y + h) * T] for (y, h) in BRIDGES], loftus=cellpos(LOFTUS[0] * T, LOFTUS[1] * T),
                fountain=[OU + FOUNTAIN[0] * T, OV + FOUNTAIN[1] * T], forge=[OU + FORGE_AT[0] * T, OV + FORGE_AT[1] * T], workshop=[OU + WORKSHOP_AT[0] * T, OV + WORKSHOP_AT[1] * T],
                riverGates=[dict(g=[round(OU + x * T, 1), round(OV + y * T, 1)], slope=round(k, 4), half=RG_HALF, spring=RG_SPRING, rise=RG_RISE) for (x, y, k) in river_gates()],
                gates=[[OU + x * T, OV + y * T, 'v' if k in 'NS' else 'u'] for k, (x, y) in GATES.items()],
                jetties=[[OU + (float(river_x(y)) - RIVER_HALF + JETTY_L) * T, OV + y * T] for y in JETTIES],
                places=[dict(name=n, g=[OU + x * T, OV + y * T]) for (n, x, y) in (
                    ('Royal Palace', 60, 69.6), ('Grand Cathedral', 81, 93.5), ('The Gilded Swan', 49, 90), ('The Crossed Blades (weapons)', 85.2, 50.6),
                    ("The King's Mail (armour)", 93.4, 50.6), ('The Silver Thread (jewellery)', 101.2, 50.6), ('The Green Alembic (alchemist)', 86, 66), ('Royal Barracks', 84.4, 27),
                    ('River port', 17, 82), ('Forge', *FORGE_AT), ('Siege workshop', *WORKSHOP_AT), ('Loftus, elven wizard', *LOFTUS), *((f"{HL.HALLS[b['tag'][5:]]['title']} ({RC.BY[b['tag'][5:]][1]})", *hall_front(b)) for b in HALLS))],
                benches=[dict(cellpos(x * T, y * T), axis=a) for (x, y, a) in BENCHES]
                + [dict(cellpos(x, y), axis='u' if abs(math.sin(math.radians(a))) > 0.707 else 'v', n=[round(math.cos(math.radians(a)), 3), round(math.sin(math.radians(a)), 3)]) for (x, y, a) in wall_benches()],
                wells=[[OU + x * T, OV + y * T] for (x, y) in wells()], stalls=[cellpos(x * T, (y + 1.05) * T) for ((x, y), _, _) in STALLS],
                lions=[[n[0] * LIONS, n[1] * LIONS] for n in DOOR_N.values()],
                patrols=[dict(cx=42, cy=1, route=[[a * T - C, b * T - C] for (a, b) in ((60, 42), (45, 47), (42, 60), (45, 73), (60, 79.5), (75, 73), (78, 60), (75, 47))]),
                         dict(cx=42, cy=2, route=[[a * T - C, b * T - 2 * C] for (a, b) in ((60, 86), (53.5, 94), (60, 102.4), (67.5, 94))]),
                         dict(cx=43, cy=1, route=[[a * T - 2 * C, b * T - C] for (a, b) in ((84, 60), (90, 52.5), (106, 52.5), (106, 60), (104, 68), (89, 66))]),
                         dict(cx=42, cy=0, route=[[a * T - C, b * T] for (a, b) in ((60, 34), (60, 10))])])


def update_world(world):
    """dopisuje miasto do world.json (wołane też z worldgen.main – pełne przeliczenie świata nie gubi Tornemii)"""
    cells = [c for c in world.get('cells', []) if (c['cx'], c['cy']) not in CELLS]
    world['cells'] = cells + [dict(cx=i, cy=j, name=n, biome=biome(i, j), dir=f'c{i}{j}', group='tornemia') for (i, j), n in sorted(CELLS.items())]
    world['tornemia'] = info()
    import tornemia_shops as SH
    ints = world.setdefault('interiors', {})
    if 'shop' not in ints:
        return
    for (tag, key, name, npc, lines) in SHOPS:                                       # każdy sklep ma własne wnętrze (tornemia_shops)
        door, back = door_of(tag)
        ints[key] = dict(SH.shop_info(tag), name=name, npcName=npc, lines=lines, door=door, back=back, npcPack=dict(weapons='sklepikarz', armour='straznik_bez_helmu', jewels='straganiarka', alchemist='czarodziejka')[tag], stock=tag)
    import tornemia_halls as HL
    for b in HALLS:
        key = b['tag'][5:]
        door, back = door_of(b['tag'])
        ints[f'hall_{key}'] = dict(HL.hall_info(key), door=door, back=back)
    import tornemia_palace as PL
    for key, d in PL.infos().items():
        ints[key] = dict(d, door=cellpos(60 * T, PG_Y * T + 16), back=[6.0, 24.0]) if key == 'palace' else d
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
        if os.environ.get('WG_PREVIEW'):
            preview_sprites(WG.ROOT / 'build_tmp')
        with Pool(min(int(os.environ.get('WG_JOBS', 4)), len(want))) as pool:
            pool.starmap(gen_cell, want, chunksize=1)
    if not args or 'inn' in args:
        import tornemia_inn as INN
        INN.gen()
    if not args or 'halls' in args:
        import tornemia_halls as HL
        HL.gen()
    if not args or 'palace' in args:
        import tornemia_palace as PL
        PL.gen()
    if 'noinfo' in args:
        return
    p = WG.OUT / 'world.json'
    world = json.load(open(p))
    update_world(world)
    json.dump(world, open(p, 'w'), separators=(',', ':'))
    print('world.json: Tornemia dopisana; domów', len(houses()))


if __name__ == '__main__':
    main()
