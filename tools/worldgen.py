"""Generator świata 5×5 (komórki −1…3 w obu osiach, Stilden w środku – 1,1): każda komórka 40×40 kafli (1280 tekseli) + margines 128 tekseli z sąsiadów.
Ukształtowanie, drogi, rzeka i rozmieszczenie obiektów liczone w globalnych współrzędnych,
więc komórki łączą się bez szwów. Wynik: assets/generated/world/.

Użycie:  python tools/worldgen.py            (cały świat)
         python tools/worldgen.py 1,1 0,2    (wybrane komórki + wspólne sprite'y)"""
import json
import os
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pixelkit as K          # noqa: E402
import props                  # noqa: E402
import sealife                # noqa: E402
import opengate               # noqa: E402
import treebase               # noqa: E402
import crypt as CRY           # noqa: E402
import shop2                  # noqa: E402
import lanterns               # noqa: E402
import stage2                 # noqa: E402
import props2                 # noqa: E402
import tavern2                # noqa: E402
import quest_props            # noqa: E402
import props_north            # noqa: E402
import desert as DE
import north as NO            # noqa: E402
import mountains as MT        # noqa: E402
import terrain as TR          # noqa: E402
from pixelkit import hsh, vnoise, fbm, stretch   # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'generated' / 'world'

T = 32                  # tekseli na kafel
TILES = 40
C = T * TILES           # bok komórki w tekselach
M = 128                 # margines (widok na sąsiada)
N = C + 2 * M
GRID = 3                # środek obrotu widoku = środek komórki 1,1 (kwadrat 0…3 i −1…4 mają ten sam środek)
G0, G1 = -1, 4          # zakres komórek świata: G0 ≤ i < G1
BASE = 48               # poziom gruntu (poziomy co 24)
CELLW = 4               # rozdzielczość siatki chodzenia (tekseli)
BW = 8                  # grubość pasma głębi
MAXH = 300              # zapas na najwyższe obiekty (wieża katedry, karczma)
X0 = N
Y0 = MAXH
W = 2 * N
HS = N + MAXH + 8
CTR = 1.5 * C           # środek świata (= środek miasta)

# biomy: nazwa, paleta trawy, progi wzgórz (wyż, szczyt, niż), gęstość drzew/krzaków/kamieni, ciemne drzewa
BIOMES = {
    'town':       dict(pal=0, hi=2.0, top=2.0, lo=-1.0, tree=0.03, bush=0.10, rock=0.00, dark=0.0),
    'meadow':     dict(pal=0, hi=0.80, top=2.0, lo=-1.0, tree=0.07, bush=0.30, rock=0.03, dark=0.1),
    'forest':     dict(pal=0, hi=0.78, top=2.0, lo=-1.0, tree=0.50, bush=0.25, rock=0.03, dark=0.3),
    'hills':      dict(pal=0, hi=0.62, top=0.80, lo=-1.0, tree=0.14, bush=0.15, rock=0.18, dark=0.2),
    'river':      dict(pal=0, hi=0.84, top=2.0, lo=-1.0, tree=0.12, bush=0.25, rock=0.05, dark=0.1),
    'ruins':      dict(pal=0, hi=0.74, top=2.0, lo=0.22, tree=0.16, bush=0.20, rock=0.10, dark=0.4),
    'darkforest': dict(pal=2, hi=0.74, top=2.0, lo=-1.0, tree=0.60, bush=0.20, rock=0.04, dark=0.9),
    'cemetery':   dict(pal=1, hi=0.86, top=2.0, lo=-1.0, tree=0.08, bush=0.08, rock=0.04, dark=0.9),
    'crags':      dict(pal=0, hi=0.58, top=0.74, lo=0.28, tree=0.06, bush=0.10, rock=0.34, dark=0.3),
    # północ (tools/north.py): teren z tarasów skalnych – obiekty tylko na dnie kotlin
    'hollows':    dict(pal=0, hi=2.0, top=2.0, lo=-1.0, tree=0.05, bush=0.12, rock=0.30, dark=0.7),
    'pass':       dict(pal=0, hi=2.0, top=2.0, lo=-1.0, tree=0.03, bush=0.08, rock=0.30, dark=0.9),
    # otwarte morze na południe od lądu (SEA_CELLS) – bez obiektów i potworów
    'sea':        dict(pal=0, hi=0.84, top=2.0, lo=-1.0, tree=0.0, bush=0.0, rock=0.0, dark=0.1),
    # góry za krańcem lądu (komórki-ramy, FRAMES): sama skała, bez obiektów
    # pustynia za morzem (tools/desert.py) – własne ukształtowanie i obiekty
    'desert':     dict(pal=0, hi=2.0, top=2.0, lo=-1.0, tree=0.0, bush=0.0, rock=0.0, dark=0.0),
    'peaks':      dict(pal=0, hi=2.0, top=2.0, lo=-1.0, tree=0.0, bush=0.0, rock=0.0, dark=0.9),
}
PALS = [K.G, K.GD, K.GN]
CELLS = {
    (-1, -1): ('Ruins', 'ruins'), (0, -1): ('Overgrown Vale', 'forest'), (1, -1): ('Meadows', 'meadow'),
    (2, -1): ('Gloomwood', 'darkforest'), (3, -1): ('Dark Forest', 'darkforest'),
    (-1, 0): ('Broken Ridge', 'hills'), (0, 0): ('Oldwood', 'forest'), (1, 0): ('Northfields', 'meadow'),
    (2, 0): ('Pinewatch', 'forest'), (3, 0): ('Stormhorn', 'crags'),
    (-1, 1): ('Forest', 'forest'), (0, 1): ('Westwood', 'forest'), (1, 1): ('Stilden', 'town'),
    (2, 1): ('Eastfields', 'meadow'), (3, 1): ('Hills', 'hills'),
    (-1, 2): ('Mournwood', 'darkforest'), (0, 2): ('Greenhollow', 'forest'), (1, 2): ('Southfields', 'meadow'),
    (2, 2): ('Highlands', 'hills'), (3, 2): ('Eagle Peaks', 'crags'),
    (-1, 3): ('Graveyard', 'cemetery'), (0, 3): ('Windy Shore', 'river'), (1, 3): ('Riverbank', 'river'),
    (2, 3): ('Driftwood Coast', 'river'), (3, 3): ('Crags', 'crags'),
    **{(i, 4): ('Coastal Waters', 'sea') for i in range(G0, G1)},   # drugi rząd morza (do SEA_END)
    **{(i, j): ('Open Sea', 'sea') for i in (1, 2) for j in (5, 6, 7)},          # za mgłą: wielkie morze, dalej pustynia
    **{(i, j): ('Sunscar Desert', 'desert') for i in (1, 2) for j in (8, 9)},
    **NO.CELLS,                          # północ za klifem: Spider Hollows (1,-2), Shadow Pass (1,-3)
}
# komórki odosobnione: poza kwadratem świata 3×3, za barierą mgły – wchodzi się tylko portalem (łodzią); siatka chodzenia
# i sąsiedzi tylko w obrębie własnej komórki
ISOLATED = {(i, j) for i in (1, 2) for j in range(5, 10)}
BANK = dict(cx=1, cy=5, w=2, h=5)          # prostokąt komórek za mgłą (Open Sea i pustynia) – world.json fogBank
# otwarte morze: komórki głównej grupy na południe od kwadratu świata; pływać da się do SEA_END (dalej sama mgła)
SEA_CELLS = [(i, 4) for i in range(G0, G1)]
SEA_END = G1 * C + 740
EXTRA = list(NO.CELLS) + SEA_CELLS        # komórki głównej grupy poza kwadratem świata


def in_world(gu, gv):
    """punkt w którejś komórce świata (kwadrat 3×3 albo komórka odosobniona)"""
    ci, cj = np.floor(np.asarray(gu) / C), np.floor(np.asarray(gv) / C)
    m = (ci >= G0) & (cj >= G0) & (ci < G1) & (cj < G1)
    for (i, j) in list(ISOLATED) + EXTRA:
        m = m | ((ci == i) & (cj == j))
    return m


def in_group(gu, gv, ci, cj):
    """punkt osiągalny z komórki (ci, cj): kwadrat 3×3 albo – dla odosobnionej – tylko ona sama"""
    a, b = np.floor(np.asarray(gu) / C), np.floor(np.asarray(gv) / C)
    if (ci, cj) in ISOLATED:
        return (a >= BANK['cx']) & (a < BANK['cx'] + BANK['w']) & (b >= BANK['cy']) & (b < BANK['cy'] + BANK['h'])
    m = (a >= G0) & (b >= G0) & (a < G1) & (b < G1)
    for (i, j) in EXTRA:                                 # północ i otwarte morze należy do głównej grupy (przejścia przez krawędzie)
        m = m | ((a == i) & (b == j))
    return m


# komórki-ramy: sąsiedzi głównej grupy poza światem (bez pasa morza) – sam teren gór za krańcem lądu, nieprzechodni;
# gra wczytuje je jak zwykłych sąsiadów, więc za krawędzią widać dalszy ciąg terenu zamiast pustki
FRAMES = sorted({(i + di, j + dj) for (i, j) in CELLS if (i, j) not in ISOLATED
                 for di in (-1, 0, 1) for dj in (-1, 0, 1)} - set(CELLS) - {(i, j) for i in range(G0 - 1, G1 + 1) for j in range(G1 - 1, G1 + 2)})
# góry wokół pustyni
DESERT_FRAMES = [(i, j) for j in (8, 9, 10) for i in (0, 1, 2, 3) if (i, j) not in CELLS]
FRAMES = FRAMES + DESERT_FRAMES
ALL_CELLS = {**CELLS, **{f: ('Peaks', 'peaks') for f in FRAMES}}
WORLD_RECTS = [(G0 * C, G0 * C, G1 * C, G1 * C)] + [(i * C, j * C, (i + 1) * C, (j + 1) * C) for (i, j) in sorted(NO.CELLS)]
PEAK_STEP = 18                           # teksele na poziom (24 px) – strome tarasy gór za krańcem lądu
PEAK_TOP = BASE + 24 * 44                # najwyższy szczyt (dalej ogranicza go jeszcze obraz komórki i widok – gen_cell)
# przed światem zbocze łagodniejsze niż kąt widoku (OCC_K < 1) – inaczej cały teren zlewa się w jedną linię na ekranie
OCC_K = 0.55
OCC_SIDE, OCC_SLOPE = 720, 0.8          # zbocze gór obok świata na ekranie (px w bok, px wysokości na px)
PEAK_IN = 6                              # próbka terenu świata tyle tekseli w głąb od krawędzi (podstawa gór)


def world_near(gu, gv):
    """odległość punktu od świata (suma prostokątów) i punkt próbki terenu świata tuż przy krawędzi"""
    gu, gv = np.asarray(gu, np.float32), np.asarray(gv, np.float32)
    d = np.full(gu.shape, np.inf, np.float32)
    su, sv = np.zeros_like(gu), np.zeros_like(gv)
    for (u0, v0, u1, v1) in WORLD_RECTS:
        dd = np.hypot(gu - np.clip(gu, u0, u1 - 1), gv - np.clip(gv, v0, v1 - 1))
        m = dd < d
        d[m] = dd[m]
        su[m] = np.clip(gu[m], u0 + PEAK_IN, u1 - 1 - PEAK_IN)
        sv[m] = np.clip(gv[m], v0 + PEAK_IN, v1 - 1 - PEAK_IN)
    return d, su, sv


def beyond_land(gu, gv):
    """Teren za krańcem lądu (punkty poza światem, poza pasem morza): dalszy ciąg terenu z krawędzi – morze zostaje
    morzem, ląd wznosi się stromymi tarasami skalnymi (jak góry Przesmyku). Zwraca (H, MAT, podstawa)."""
    d, su, sv = world_near(gu, gv)
    Hb, Mb, _ = layout(su, sv)
    Hb = Hb.astype(np.int32)
    water = Mb == TR.WATER
    taper = np.ones(gu.shape, np.float32)
    if SEA:                                                       # przy wybrzeżu góry łagodnie schodzą do morza
        taper = np.clip((np.minimum(river_v(su) - 44, (G1 - 1) * C) - 40 - sv) / 260, 0, 1)
    jag = (vnoise(gu, gv, 26, 71) - 0.5) * 30 + (vnoise(gu, gv, 9, 72) - 0.5) * 10
    k = 0.75 + 0.6 * vnoise(gu, gv, 170, 73)                      # grzbiety i przełęcze
    lev = np.floor(np.clip((d * k + jag - 4) / PEAK_STEP, 0, None) * taper)
    top = BASE + 24 * np.floor((PEAK_TOP - BASE) / 24 * (0.5 + 0.5 * vnoise(gu, gv, 150, 74)))   # szczyty i przełęcze
    H = np.minimum(Hb + 24 * lev.astype(np.int32), np.maximum(top, Hb).astype(np.int32))
    MAT = np.where(lev > 0, TR.STONE, np.where(water, TR.WATER, np.where(np.isin(Mb, (TR.PATH, TR.PAVE, TR.WALL)), TR.GRASS, Mb)))
    H = np.where(water & (lev == 0), Hb, H)
    return H.astype(np.int32), MAT.astype(np.int8), Hb


def sea_beyond(gu, gv):
    """poza światem, ale w pasie morza (ostatni rząd i dalej na południe) – morze ciągnie się pod mgłą zamiast urwiska"""
    return ~in_world(gu, gv) & (np.asarray(gv) >= (G1 - 1) * C)


def biome_at(ci, cj):
    if (ci, cj) in NO.CELLS:
        return BIOMES[CELLS[(ci, cj)][1]]
    ci, cj = min(max(ci, G0), G1 - 1), min(max(cj, G0), G1 - 1)
    return BIOMES[CELLS[(ci, cj)][1]]


def interp(gu, gv, key):
    """Parametr biomu interpolowany dwuliniowo między środkami komórek (gładkie przejścia)."""
    fu, fv = gu / C - 0.5, gv / C - 0.5
    i0, j0 = np.floor(fu).astype(int), np.floor(fv).astype(int)
    tu, tv = np.clip(fu - i0, 0, 1), np.clip(fv - j0, 0, 1)
    tab = np.array([[biome_at(i, j)[key] for i in range(G0 - 1, G1 + 1)] for j in range(G0 - 1, G1 + 1)], np.float32)
    g = lambda i, j: tab[np.clip(j - G0 + 1, 0, G1 - G0 + 1), np.clip(i - G0 + 1, 0, G1 - G0 + 1)]
    return (g(i0, j0) * (1 - tu) * (1 - tv) + g(i0 + 1, j0) * tu * (1 - tv) + g(i0, j0 + 1) * (1 - tu) * tv + g(i0 + 1, j0 + 1) * tu * tv)


def river_v(gu):
    f = lambda u: 3.45 * C + 140 * np.sin(u / 420.0) + 60 * np.sin(u / 170.0 + 1.0)
    # przy cmentarzysku (komórka −1) brzeg jak w dawnej komórce 0 – za południowym płotem, nie na grobach
    k = np.clip((240 - gu) / 300, 0, 1)
    k = k * k * (3 - 2 * k)
    return f(gu) * (1 - k) + f(gu + C) * k


# most: drewniana kładka nad rzeką na drodze południowej (osobny sprite – pod nim płynie woda)
BR_HALF_W, BR_HALF_L, BR_H = 18, 112, BASE + 2
SEA = True                               # południe świata to morze (od dawnej rzeki) – most zbędny

# strumień przez cały północny rząd komórek (wodospady na krawędziach świata) i mosty z paczki mosty.zip
STREAM_H = BASE - 14                     # lustro wody w korycie (brzegi to niskie urwiska)
STREAM_HALF = 56                         # pół szerokości koryta (2× szerszy niż w pierwszej wersji)


def stream_v(gu):
    return G0 * C + 690 + 70 * np.sin(gu / 310.0 + 0.7) + 25 * np.sin(gu / 97.0)


# (u środka mostu, rodzaj); mosty biegną wzdłuż v (w poprzek strumienia), pół-długość pomostu, pół-szerokość
# mosty z paczki mosty_komplet: kładka, kamienny zdobiony (3 łuki) na drodze z miasta, kamienny łukowy, drewniany zdobiony
STREAM_BRIDGES = [(700 - C, 'kladka_drewniana'), (520, 'most_kamienny_lukowy'), (CTR, 'most_kamienny_zdobiony'),
                  (2520, 'most_kamienny_lukowy'), (3330, 'kladka_drewniana')]   # most w Dark Forest (u 3150) usunięty
# przechodnia pół-szerokość pomostu (teksele) – mosty 3× szersze niż w paczce (`BR.WIDE` w tools/mosty_komplet/long_bridges.py)
SB_HW = {'kladka_drewniana': 21, 'most_drewniany_zdobiony': 27, 'most_kamienny_lukowy': 24, 'most_kamienny_zdobiony': 30}
SB_MIN_LEN = 176                         # krótsze pomosty wydłużamy do tej długości (koryto 112 + przyczółki na brzegach)
_SB_META = json.load(open(Path(__file__).resolve().parent.parent / 'assets/art/props/bridges/mosty.json'))
SB_LEN = {k: max(SB_MIN_LEN, m['len_texels']) for k, m in _SB_META.items()}   # długość pomostu w grze (teksele)
SB_HALF = {k: L // 2 for k, L in SB_LEN.items()}
# łowiska ryb (globalne u): strumień – z dala od mostów STREAM_BRIDGES; morze – wzdłuż brzegu (poza cmentarzem)
# (u, wymagany poziom łowienia); w strumieniu łąki i ruiny – w gęstym lesie korony drzew zasłaniają wodę
FISH_STREAM_U = [(1000 - C, 1), (1000, 1), (1600, 1), (2230, 2), (2850, 2), (4130, 3)]
FISH_SEA_U = [(380, 1), (1350, 1), (1900, 2), (2500, 4), (3200, 5), (4300, 5)]
# łowisko przy porcie przeniesione na koniec molo obok Stephena (globalnie u, v); FISH_SEA_U zostaje dla wysepek
FISH_SEA = [(1350, 1, None), (380, 1, None), (1884, 2, 3336.0 + C), (2500, 4, None), (3200, 5, None), (4300, 5, None)]
# port z molo (globalnie: środek portu → koniec molo) – skały i kamienie co najmniej PORT_CLEAR od tego odcinka
PORT_SEG = ((1890.0, 3100.0 + C), (1884.0, 3290.0 + C))
PORT_CLEAR = 330
GHOST_C = (1888.0, 3648.0 + C)          # dawne miejsce statku-widma (wolne od skał – rozmieszczenie skał bez zmian)
# Open Sea za mgłą (komórki 1…2 × 5…7): wyspa na wschodzie środkowego rzędu, statek-widmo rufą na jej zachodnim brzegu (src/data/structures.ts GHOST)
GHOST_SHIFT = (1200.0, 1600.0)            # przesunięcie wyspy ze statkiem z dawnego środka Fog Bank (kształt brzegu bez zmian)
FOG_ISLAND = (2050.0 + GHOST_SHIFT[0], 4480.0 + 2 * C + GHOST_SHIFT[1], 130.0)
GHOST_G = (1806.0 + GHOST_SHIFT[0], 4468.0 + 2 * C + GHOST_SHIFT[1])
GHOST_DOOR_G = (GHOST_G[0] + 158.0, GHOST_G[1] - 36.0)
# przejście przez mgłę (tylko łodzią): Open Sea przy SEA_END ↔ północny skraj Fog Bank; SAIL_U – szlak bez skał
SAIL_U, SAIL_W = 1920.0, 150.0


def _seg_dist(u, v, a, b):
    (ax, ay), (bx, by) = a, b
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)))
    return float(np.hypot(u - ax - t * dx, v - ay - t * dy))


def fish_sea_spots():
    """[(u, v, poziom)] łowisk morskich: domyślnie kawałek od brzegu, przy porcie – na końcu molo"""
    return [(float(u_), float(v_) if v_ is not None else float(river_v(np.array([u_]))[0]) - 10, l_) for (u_, l_, v_) in FISH_SEA]


def lengthen_bridge(a, anc, along_u, D):
    """Wydłuża pomost z paczki o D tekseli wzdłuż jego osi bez skalowania: rozcina sprite pionowo w środkowej kolumnie
    (wybranej tak, by nie wypadła na słupku), dalszą część przesuwa o (±D, D/2) i wypełnia przerwę kopiami pasa 2 px
    sprzed cięcia, każdą o 1 px niżej (izometria 2:1). Oś u biegnie na ekranie w prawo-w dół, oś v – w lewo-w dół."""
    h, w = a.shape[:2]
    if not along_u:                                   # oś v = lustro osi u: liczymy na odbiciu i odbijamy z powrotem
        b, (bx, by) = lengthen_bridge(np.ascontiguousarray(a[:, ::-1]), (w - 1 - anc[0], anc[1]), True, D)
        return np.ascontiguousarray(b[:, ::-1]), (b.shape[1] - 1 - bx, by)
    D -= D % 2
    if D <= 0:
        return a, tuple(anc)
    op = a[..., 3] > 0
    cnt = op.sum(0)
    cands = [x for x in range(w // 2 - 12, w // 2 + 13, 1) if 2 <= x < w - 2]
    xm = min(cands, key=lambda x: (cnt[x - 2] + cnt[x - 1], abs(x - w // 2)))   # najmniej pikseli = bez słupka
    out = np.zeros((h + D // 2 + 1, w + D, 4), np.uint8)
    def paste(src, x0, y0):
        m = src[..., 3] > 0
        reg = out[y0:y0 + src.shape[0], x0:x0 + src.shape[1]]
        reg[m] = src[m]
    paste(a[:, :xm], 0, 0)
    strip = a[:, xm - 2:xm]
    for j in range(0, D, 2):
        paste(strip, xm + j, (j + 2) // 2)
    paste(a[:, xm:], xm + D, D // 2)
    return out, (anc[0] + D // 2, anc[1] + D // 4)


def stream_bridge_decks(ou, ov, M):
    """pomosty mostów nad strumieniem jako druga warstwa chodzenia komórki (lokalnie, z marginesem M):
    [u0, u1, v0, v1, wysokość] – pod mostem płynie się strumieniem"""
    out = []
    for (bu, kind) in STREAM_BRIDGES:
        bv = float(stream_v(np.array([bu]))[0])
        hw, hl = SB_HW[kind] - 2, SB_HALF[kind] - 2
        if ou - M - hw <= bu < ou + C + M + hw and ov - M - hl <= bv < ov + C + M + hl:
            out.append([float(bu - hw - ou), float(bu + hw - ou), float(bv - hl - ov), float(bv + hl - ov), BASE])
    return out


def beside_stream_bridge(gu, gv):
    """pas wzdłuż boków mostu (schody, balustrady) – nie da się tu stanąć ani wejść na most z boku"""
    m = np.zeros(np.shape(gu), bool)
    for (bu, kind) in STREAM_BRIDGES:
        bv = float(stream_v(np.array([bu]))[0])
        du_ = np.abs(gu - bu)
        m |= (du_ >= SB_HW[kind] - 2) & (du_ < SB_HW[kind] + 16) & (np.abs(gv - bv) < SB_HALF[kind] + 16)
    return m


def on_stream_bridge(gu, gv, pad=0):
    m = np.zeros(np.shape(gu), bool)
    for (bu, kind) in STREAM_BRIDGES:
        bv = float(stream_v(np.array([bu]))[0])
        m |= (np.abs(gu - bu) < SB_HW[kind] + pad) & (np.abs(gv - bv) < SB_HALF[kind] + pad)
    return m
SEA_H = BASE - 4                         # poziom tafli morza (krok 4 od plaży – da się wejść)
BRIDGE = dict(u0=int(CTR - BR_HALF_W), u1=int(CTR + BR_HALF_W), v0=int(river_v(CTR) - BR_HALF_L), v1=int(river_v(CTR) + BR_HALF_L))


# ------------------------------------------------------------------ morze: skały i wysepki (teren – piana wokół liczy się sama)
# Skały: kamienny wierzch (TR.STONE) 1–3 poziomy nad taflą – blokują pływanie. Wysepki: piasek i trawa na poziomie plaży
# (krok 4 nad taflą jak plaża) – da się na nie wypłynąć i odpocząć (pływanie dłużej niż SWIM_SAFE kosztuje zdrowie);
# na wysepkach krzewy i kamienie, bez drzew. Wszystko z dala od brzegu, łowisk i krawędzi świata.
SEA_ISLANDS, SEA_BIG_ROCKS, SEA_SMALL_ROCKS = 10, 36, 76


def sea_features():
    """[(u, v, R, rodzaj, wysokość wierzchu, ziarno)] – rodzaj: 'island' | 'rock' | 'pebble'; deterministycznie."""
    rng = np.random.default_rng(4242)
    U0_, W_ = G0 * C, G1 * C
    out = []
    # wysepki liczone jak dawniej (dawne łowiska) – wrak stoi przy wysepce; skały – nowe łowiska i strefa portu
    fish_old = [(float(u_), float(river_v(np.array([u_]))[0])) for (u_, _) in FISH_SEA_U]
    fish_new = [(u_, v_) for (u_, v_, _) in fish_sea_spots()]

    def ok(u, v, R, gap, kind):
        shore = float(river_v(np.array([u]))[0])
        if v - R < shore + 70 or v + R > W_ - 70 or u - R < U0_ + 70 or u + R > W_ - 70:
            return False
        if any(np.hypot(u - fu, v - fv) < R + 130 for (fu, fv) in (fish_old if kind == 'island' else fish_new)):
            return False
        if kind != 'island' and _seg_dist(u, v, *PORT_SEG) < R + PORT_CLEAR:
            return False
        if kind != 'island' and np.hypot(u - GHOST_C[0], v - GHOST_C[1]) < R + 190:     # statek-widmo (src/data/structures.ts GHOST)
            return False
        return all(np.hypot(u - a, v - b) > R + r_ + gap for (a, b, r_, _, _, _) in out)

    for kind, n, (r0, r1), gap in (('island', SEA_ISLANDS, (55, 100), 160), ('rock', SEA_BIG_ROCKS, (14, 30), 70),
                                   ('pebble', SEA_SMALL_ROCKS, (4, 9), 26)):
        placed_, tries = 0, 0
        while placed_ < n and tries < 4000:
            tries += 1
            R = float(rng.uniform(r0, r1))
            u = float(rng.uniform(U0_ + 70, W_ - 70))
            shore = float(river_v(np.array([u]))[0])
            # małe kamienie częściej przy wysepkach i dużych skałach (grupy), reszta rozrzucona
            if kind == 'pebble' and out and rng.random() < 0.6:
                a, b, r_, _, _, _ = out[int(rng.integers(len(out)))]
                ang = rng.uniform(0, 2 * np.pi)
                dd = r_ + R + rng.uniform(30, 60)
                u, v = a + np.cos(ang) * dd, b + np.sin(ang) * dd
            else:
                v = float(rng.uniform(shore + 70 + R, W_ - 70 - R))
            if not ok(u, v, R, gap, kind):
                continue
            # wysokość szczytu nad taflą: kamienie tuż nad wodą, duże skały kopulaste
            hgt = BASE if kind == 'island' else SEA_H + int(rng.uniform(16, 22 + R * 1.1)) if kind == 'rock' else SEA_H + int(rng.uniform(9, 14))
            out.append((u, v, R, kind, hgt, int(rng.integers(1 << 30))))
            placed_ += 1
    return out


def fog_features():
    """Open Sea za mgłą: wyspa ze statkiem-widmem, wysepki i skały (deterministycznie; z dala od statku, wejścia i krawędzi)"""
    rng = np.random.default_rng(1313)
    u0, v0, u1, v1 = 1 * C, 5 * C, 3 * C, 8 * C + 60
    iu, iv, iR = FOG_ISLAND
    out = [(iu, iv, iR, 'island', BASE, 131313)]
    for kind, n, (r0, r1), gap in (('island', 5, (60, 105), 420), ('rock', 34, (14, 34), 80), ('pebble', 70, (4, 9), 30)):
        placed_, tries = 0, 0
        while placed_ < n and tries < 6000:
            tries += 1
            R = float(rng.uniform(r0, r1))
            u, v = float(rng.uniform(u0 + 90 + R, u1 - 90 - R)), float(rng.uniform(v0 + 260, v1 - R))
            if np.hypot(u - iu, v - iv) < iR + R + 120 or (abs(v - GHOST_G[1]) < 54 + R + 60 and GHOST_G[0] - 154 - R - 60 < u < GHOST_G[0] + 154):
                continue
            if any(np.hypot(u - a, v - b) < R + r_ + gap for (a, b, r_, _, _, _) in out):
                continue
            hgt = BASE if kind == 'island' else SEA_H + int(rng.uniform(16, 22 + R * 1.1)) if kind == 'rock' else SEA_H + int(rng.uniform(9, 14))
            out.append((u, v, R, kind, hgt, int(rng.integers(1 << 30))))
            placed_ += 1
    return out


def open_sea_features(prev):
    """wysepki i skały drugiego rzędu morza (SEA_CELLS) – osobna lista, dawne skały (sea_features) bez zmian"""
    rng = np.random.default_rng(777)
    out = []
    for kind, n, (r0, r1), gap in (('island', 6, (60, 95), 260), ('rock', 24, (14, 32), 80), ('pebble', 48, (4, 9), 28)):
        placed_, tries = 0, 0
        while placed_ < n and tries < 4000:
            tries += 1
            R = float(rng.uniform(r0, r1))
            u, v = float(rng.uniform(G0 * C + 90, G1 * C - 90)), float(rng.uniform(G1 * C - 40, SEA_END - 100 - R))
            if abs(u - SAIL_U) < SAIL_W + R or any(np.hypot(u - a, v - b) < R + r_ + gap for (a, b, r_, _, _, _) in prev + out):
                continue
            hgt = BASE if kind == 'island' else SEA_H + int(rng.uniform(16, 22 + R * 1.1)) if kind == 'rock' else SEA_H + int(rng.uniform(9, 14))
            out.append((u, v, R, kind, hgt, int(rng.integers(1 << 30))))
            placed_ += 1
    return out


SEA_FEATURES = sea_features() if SEA else []
if SEA:
    SEA_FEATURES += open_sea_features(SEA_FEATURES) + fog_features()


# ------------------------------------------------------------------ obrót widoku (4 widoki co 90°)
ROTS = tuple(int(x) for x in os.environ.get('WG_ROTS', '0,1,2,3').split(','))   # np. WG_ROTS=0 – szybki podgląd


def rot_pt(u, v, r):
    """punkt świata (u, v) → współrzędne widoku obróconego o r×90° (p, q); obrót kwadratu świata wokół jego środka"""
    G1 = GRID * C - 1
    return [(u, v), (v, G1 - u), (G1 - u, G1 - v), (G1 - v, u)][r % 4]


def rot_vec(du, dv, r):
    """wektor świata → wektor w widoku r"""
    for _ in range(r % 4):
        du, dv = dv, -du
    return du, dv


def rot_building(b, r):
    """budynek w układzie widoku r: prostokąt, oś dachu, strona drzwi (tylko widoczne ściany +p/+q), liczba okien"""
    if r == 0:
        return b
    (p0, q0), (p1, q1) = rot_pt(b['u0'], b['v0'], r), rot_pt(b['u1'], b['v1'], r)
    nb = dict(b, u0=min(p0, p1), u1=max(p0, p1), v0=min(q0, q1), v1=max(q0, q1))
    if r % 2:
        nb['roof'] = {'gable_u': 'gable_v', 'gable_v': 'gable_u'}.get(b['roof'], b['roof'])
        nb['wins_u'], nb['wins_v'] = b.get('wins_v', 0), b.get('wins_u', 0)
    door = None
    if b.get('door') in ('u', 'v'):
        n = rot_vec(*((1, 0) if b['door'] == 'u' else (0, 1)), r)
        door = 'u' if n == (1, 0) else 'v' if n == (0, 1) else None
    nb['door'] = door
    return nb


def bridge_sprite(transpose=False):
    """pomost wzdłuż v; transpose=True – ten sam most wzdłuż u (widok obrócony o 90°)"""
    pad = 6
    L, Wd = BRIDGE['v1'] - BRIDGE['v0'], BRIDGE['u1'] - BRIDGE['u0']
    S = L + 2 * pad
    iv, iu = np.mgrid[0:S, 0:S]
    u = iu - pad; v = iv - pad
    deck = (u >= 0) & (u < Wd) & (v >= 0) & (v < L)
    H = np.full((S, S), BR_H - 4, np.int32)
    MAT = np.full((S, S), TR.WOOD, np.int8)
    H[deck] = BR_H
    edge = deck & ((u < 3) | (u >= Wd - 3))
    H[edge] = BR_H + 5
    post = edge & ((v % 22) < 3)
    H[post] = BR_H + 13
    # pale pod mostem: przed przednią krawędzią (+u) teren głęboko, więc krawędź pomostu schodzi do wody
    vc = L / 2
    for pv_ in (vc - 34, vc, vc + 34):
        H[(u == Wd) & (np.abs(v - pv_) < 5)] = 0
        H[(u >= 0) & (u < Wd) & (v == L) & (np.abs(u - Wd / 2) < 4) & (abs(pv_ - vc) < 1)] = BR_H - 4
    Wi, Hs_ = 2 * S, S + 40 + BR_H
    if transpose:
        H, MAT = H.T.copy(), MAT.T.copy()
    R = TR.render(u, v, H, MAT, [], PALS, Wi, Hs_, S, 40 + BR_H, seed=5, wood_axis='u' if transpose else 'v')
    lu_, lv_ = (L, Wd) if transpose else (Wd, L)
    keep = (R['pu'] >= 0) & (R['pu'] < lu_) & (R['pv'] >= 0) & (R['pv'] < lv_) & (R['kind'] >= 0)
    ys, xs = np.nonzero(keep)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    rgba = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
    rgba[..., :3] = np.clip(R['img'][y0:y1, x0:x1], 0, 255)
    rgba[..., 3] = np.where(keep[y0:y1, x0:x1], 255, 0)
    # kotwica = teksel (0, 0) pomostu na wysokości BR_H
    ax = (0 - 0 + pad - pad) + S - x0
    ay = (2 * pad) // 2 - BR_H + 40 + BR_H - y0
    return rgba, (int(ax), int(ay))


def gate_deck_sprite(along_p=True):
    """pomost nad bramą (widok): kamienna płyta grubości DECK_T z blankami po obu stronach, wzdłuż p albo q;
    kotwica = środek pomostu na wysokości chodnika"""
    pad = 4
    L, Wd = 2 * (GATE + 6), 2 * DECK_HW
    S = L + 2 * pad
    iv, iu = np.mgrid[0:S, 0:S]
    P, Q = iu - pad, iv - pad
    a, c = (P, Q) if along_p else (Q, P)                           # a – wzdłuż pomostu, c – w poprzek
    deck = (a >= 0) & (a < L) & (c >= 0) & (c < Wd)
    Z0 = 30                                                        # podstawa ponad mchem u stóp muru (z < 20)
    H = np.full((S, S), Z0, np.int32)
    MAT = np.full((S, S), TR.WALL, np.int8)
    H[deck] = Z0 + DECK_T
    edge = deck & ((c < 4) | (c >= Wd - 4))
    H[edge] = Z0 + DECK_T + 8
    H[edge & (((a // 8) % 2) == 0)] = Z0 + DECK_T + 14                 # blanki jak na murze
    Wi, Hs_ = 2 * S, S + 40 + Z0 + DECK_T
    R = TR.render(P, Q, H, MAT, [], PALS, Wi, Hs_, S, 40 + Z0 + DECK_T, seed=9)
    lp_, lq_ = (L, Wd) if along_p else (Wd, L)
    keep = (R['pu'] >= 0) & (R['pu'] < lp_) & (R['pv'] >= 0) & (R['pv'] < lq_) & (R['kind'] >= 0)
    ys, xs = np.nonzero(keep)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    rgba = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
    rgba[..., :3] = np.clip(R['img'][y0:y1, x0:x1], 0, 255)
    rgba[..., 3] = np.where(keep[y0:y1, x0:x1], 255, 0)
    # kotwica: środek pomostu (lp/2, lq/2) na wysokości DECK_T → x = p − q + S, y = (p + q)/2 − h + Y0
    ax, ay = lp_ / 2 - lq_ / 2 + S - x0, (lp_ + lq_) / 4 - (Z0 + DECK_T) + 40 + Z0 + DECK_T - y0
    return rgba, (int(round(ax)), int(round(ay)))


def lamp_sprite():
    w, h = 11, 40
    a = np.zeros((h, w, 4), np.uint8)
    def put(x0, x1, y0, y1, c):
        a[y0:y1, x0:x1, :3] = K.hexs([c])[0]; a[y0:y1, x0:x1, 3] = 255
    put(4, 7, 9, 36, '#3a3640'); put(4, 5, 9, 36, '#5a5662'); put(6, 7, 9, 36, '#24222a')
    put(2, 9, 35, 39, '#6c6a72'); put(2, 4, 35, 39, '#8a8890'); put(7, 9, 35, 39, '#4a4850')
    put(2, 9, 2, 10, '#24222a'); put(3, 8, 3, 9, '#ffd060'); put(3, 5, 3, 9, '#fff0a8'); put(7, 8, 3, 9, '#e8a030')
    put(5, 6, 3, 9, '#3a3640')
    put(3, 8, 0, 2, '#3a3640'); put(5, 6, 0, 1, '#5a5662')
    al = a[..., 3] > 0
    out = ndi.binary_dilation(al) & ~al
    a[out] = (20, 14, 18, 255)
    return a, (5, 38)


def town_lamps():
    bs = town_buildings()
    lamps = []
    for d in (-410, -290, -175, 175, 290, 410):
        side = 26 if d > 0 else -26
        lamps += [(CTR + d, CTR + side), (CTR - side, CTR + d)]
    lamps += [(CTR + x, CTR + y) for x in (-160, 160) for y in (-160, 160)]
    ok = []
    for (u, v) in lamps:
        if any(b['u0'] - 12 < u < b['u1'] + 12 and b['v0'] - 12 < v < b['v1'] + 12 for b in bs):
            continue
        ok.append((float(u), float(v)))
    return ok


FOUNTAIN_R = 66                          # fontanna z lwami (sprite z assets/art/props/fountain_lions, misa ~180 px) – promień misy
STASH = (CTR + 92, CTR - 28)              # skrzynia gracza przy fontannie
# stragany (pozycja, towar, strona klientów: u → +v, v → +u, -u → −v, -v → −u). Miejsca wybrane tak, by w żadnym
# z 4 obrotów widoku nie stały przed drzwiami sklepu ani karczmy (poza pasami |Δu−Δv| < 95 i |Δu+Δv| < 95 od drzwi)
STALLS = [((CTR - 96, CTR - 126), 0, 'u'), ((CTR + 66, CTR - 108), 1, 'u'), ((CTR + 126, CTR + 126), 2, '-v')]
# donice: na południu przy fontannie, na północy dalej (tam stoją stragany – donice nie mogą stać między nimi)
PLANTERS = []                              # donice przy fontannie usunięte (prośba gracza)
TOWNFOLK = [
    dict(name='Liwia', kind='woman', u=CTR - 38, v=CTR - 86, face=(1, 1),
         lines=['Fresh apples! Straight from the orchard outside the walls.', 'Watch out for wolves on the road to the Meadows.', 'My brother guards the east gate.']),
    dict(name='Mitrandus', kind='elder', u=CTR + 98, v=CTR + 30, face=(-1, 0), heal=True,
         lines=['May the light heal you, traveller.', 'In my day, dragons flew over the Ruins…', 'The cathedral was built before the skeletons came.',
                'Come back when your wounds start to trouble you.']),
    # straganiarka obok pierwszego straganu (z boku – za nim zasłaniałby ją daszek) – handel: jabłka, ziemniaki, ryby, chleb, kwiaty
    dict(name='Amara', kind='vendor', u=CTR - 96 + 4, v=CTR - 126 - 44, face=(1, 1), shop='market',
         lines=['Apples, potatoes, fresh fish, bread and flowers!', 'Fish from the stream – caught this morning.', 'Take some bread for the road, traveller.']),
]
 # przy katedrze: donice z kwiatami wzdłuż ściany +v i przy drzwiach; mały ogród na południe od nawy
CHURCH_PLANTERS = [(CTR + du, CTR + 344) for du in (-400, -340, -280, -220)] + [(CTR - 150, CTR + 214), (CTR - 150, CTR + 306)]
GARDEN = (-300, 410, 70, 40)             # ogród: środek u, v, pół-wymiary (rabaty w rzędach, krzewy na rogach)


def church_garden():
    """rabaty (kwiaty) i krzewy ogrodu przy katedrze: listy punktów (u, v) w układzie świata"""
    cu, cv, hu, hv = GARDEN
    beds = [(CTR + cu + du, CTR + cv + dv) for du in range(-hu + 14, hu - 13, 28) for dv in (-hv + 12, 0, hv - 12)]
    bushes = [(CTR + cu + su * (hu + 6), CTR + cv + sv * (hv + 4)) for su in (-1, 1) for sv in (-1, 1)]
    return beds, bushes


# ławki (u, v względem środka miasta, oś długości): przy fontannie, przed katedrą i karczmą
BENCHES = [(128, 70, 'v'), (70, 128, 'u'), (-150, 60, 'v'), (-60, 150, 'u'), (128, -70, 'v'), (-140, 340, 'v'), (280, -36, 'u')]   # z dala od SPAWN
# patrole strażników po ulicach (punkty trasy względem środka miasta; między nimi A*)
PATROLS = [[(16, -440), (16, 440)],                  # ulica północ–południe (przez plac, wokół fontanny)
           [(-440, -16), (440, -16)]]                 # ulica zachód–wschód
RING = 78                                # chodnik wokół miasta: odległość od osi muru


WALL_W = 28                              # pół-szerokość muru (mur 56 tekseli)
WALL_H = 120                             # wysokość chodnika na murze nad gruntem
GATE_T, CORNER_T = 34, 44                # pół-wymiary baszt przy bramach i dużych wież w narożnikach (szersze niż mur)
GATE_TH, CORNER_TH = 160, 176            # wysokości baszt i wież
STAIR_L, STAIR_W = 120, 32               # schody: długość (30 stopni po 4 – łagodne) i szerokość


def wall_stairs():
    """schody na mur od strony miasta: po jednych na każdy odcinek muru (8), górą przy baszcie bramnej.
    (oś, pozycja muru, kierunek do środka, początek u/v na dole, koniec na górze)"""
    a0, a1 = TOWN_WALL
    off = GATE + 2 * GATE_T + 10
    st = []
    for wall_axis, wpos, inward in (('u', a0, 1), ('u', a1, -1), ('v', a0, 1), ('v', a1, -1)):
        for sgn in (-1, 1):
            top = CTR + sgn * off
            st.append((wall_axis, wpos, inward, top + sgn * STAIR_L, top))
    return st


def town_wall(gu, gv):
    """mur miejski: wysokości (H, -1 = bez zmian), maska muru i maska przechodnia (chodnik na murze + schody)"""
    a0, a1 = TOWN_WALL
    Hw = np.full(gu.shape, -1, np.int32)
    walk = np.zeros(gu.shape, bool)
    gate = (np.abs(gu - CTR) < GATE) | (np.abs(gv - CTR) < GATE)
    inner_gap = np.zeros(gu.shape, bool)
    # schody (rampa ze stopniami 6 co 4 teksele) i luka w wewnętrznym przedpiersiu przy ich górze
    for (ax, wpos, inward, bot, top) in wall_stairs():
        along, across = (gv, gu) if ax == 'u' else (gu, gv)            # mur na stałym u biegnie wzdłuż v
        face = wpos + inward * WALL_W
        lo, hi = min(bot, top), max(bot, top)
        m = (along >= lo) & (along < hi) & ((across - face) * inward >= 0) & ((across - face) * inward < STAIR_W)
        k = (np.abs(along - bot) - (along < bot)) // 4                   # stopień liczony od dolnej krawędzi (oba kierunki)
        Hw[m] = BASE + np.minimum(WALL_H, (k + 1) * 4)[m]
        walk |= m
        inner_gap |= (np.abs(along - top) < 10) & (np.abs(across - wpos) <= WALL_W)
    for (wpos, ax) in ((a0, 'u'), (a1, 'u'), (a0, 'v'), (a1, 'v')):
        across, along = (gu, gv) if ax == 'u' else (gv, gu)
        out_dir = -1 if wpos == a0 else 1
        d = (across - wpos) * out_dir                                    # >0 na zewnątrz
        body = (np.abs(across - wpos) <= WALL_W) & (along > a0 - WALL_W) & (along < a1 + WALL_W) & ~gate
        outer = body & (d > WALL_W - 4)
        inner = body & (d < -WALL_W + 3) & ~inner_gap
        Hw[body] = BASE + WALL_H
        Hw[outer] = BASE + WALL_H + 8
        Hw[outer & ((((along) // 8) % 2) == 0)] = BASE + WALL_H + 14        # blanki
        Hw[inner] = BASE + WALL_H + 5
        walk |= body & ~outer & ~inner
    # lekkie uszkodzenia: w kilku miejscach wyszczerbione blanki i odłupana korona muru (z obu stron)
    for (wi, along0, L, side) in wall_damage():
        wpos, ax = ((a0, 'u'), (a1, 'u'), (a0, 'v'), (a1, 'v'))[wi]
        across, along = (gu, gv) if ax == 'u' else (gv, gu)
        out_dir = -1 if wpos == a0 else 1
        d = (across - wpos) * out_dir * side                             # side 1 – zewnętrzna strona, -1 – od miasta
        t_ = (along - along0) / (L / 2)
        jag = (vnoise(gu, gv, 5, 811 + wi) - 0.5) * 10
        reg = (np.abs(t_) < 1) & (np.abs(across - wpos) <= WALL_W)
        depth = (1 - t_ ** 2) * (10 + jag)                               # głębokość wyszczerbienia, najgłębiej w środku
        bite = reg & (d > WALL_W - 9 - 4 * (1 - np.abs(t_))) & (depth > 2)
        Hw[bite] = np.minimum(Hw[bite], (BASE + WALL_H - depth[bite]).astype(np.int32))
        walk &= ~bite
    # baszty przy bramach i duże wieże w narożnikach
    towers = [(CTR + s_ * (GATE + GATE_T), w, GATE_T, GATE_TH) for s_ in (-1, 1) for w in (a0, a1)]
    towers += [(w, CTR + s_ * (GATE + GATE_T), GATE_T, GATE_TH) for s_ in (-1, 1) for w in (a0, a1)]
    towers += [(x, y, CORNER_T, CORNER_TH) for x in (a0, a1) for y in (a0, a1)]
    for (pu_, pv_, r_, h_) in towers:
        bt = (np.abs(gu - pu_) < r_) & (np.abs(gv - pv_) < r_)
        Hw[bt] = BASE + h_
        rim = bt & ((np.abs(gu - pu_) > r_ - 5) | (np.abs(gv - pv_) > r_ - 5))
        Hw[rim & ((((gu + gv) // 8) % 2) == 0)] = BASE + h_ + 10
        walk &= ~bt
    # schody z chodnika muru na baszty przy bramach: rampa ze stopniami (4 w górę co 4 teksele) w zewnętrznej połowie
    # chodnika (wewnętrzna zostaje płaska – tam dochodzą schody z miasta), przejście w blankach i przechodni dach baszty
    # (także na duże wieże w narożnikach – z obu odcinków muru: wejście jedną rampą, zejście drugą)
    for (ax, wpos, along0, sg, tr_, th_) in tower_stairs():
        across, along = (gu, gv) if ax == 'u' else (gv, gu)
        out_dir = -1 if wpos == a0 else 1
        d = (across - wpos) * out_dir                                    # >0 na zewnątrz
        e = (along - along0) * sg                                        # 0 przy baszcie, rośnie od niej
        L_ = (th_ - WALL_H) // 4 * 4
        lane = (d >= -2) & (d < WALL_W - 5)
        ramp = lane & (e >= 0) & (e < L_)
        k = (L_ - 1 - e) // 4
        Hw[ramp] = BASE + WALL_H + np.clip((k + 1) * 4, 0, th_ - WALL_H)[ramp].astype(np.int32)
        walk |= ramp
        pu_, pv_ = (wpos, along0 - sg * tr_) if ax == 'u' else (along0 - sg * tr_, wpos)
        top = (np.abs(gu - pu_) < tr_ - 5) & (np.abs(gv - pv_) < tr_ - 5)
        gap = lane & (e < 0) & (e >= -6)                                 # przejście w blankach baszty
        Hw[gap] = BASE + th_
        walk |= top | gap
    # pomosty nad bramami: przejścia w blankach baszt od strony bramy (sam pomost to osobna warstwa – pod nim brama)
    for (u0_, u1_, v0_, v1_) in gate_decks():
        alu = (u1_ - u0_) > (v1_ - v0_)                                  # pomost wzdłuż u (mur na stałym v)
        across, along = (gv, gu) if alu else (gu, gv)
        c_ = (v0_ + v1_) / 2 if alu else (u0_ + u1_) / 2
        for sg in (-1, 1):
            e = (along - CTR) * sg
            gap = (np.abs(across - c_) < DECK_HW) & (e >= GATE) & (e < GATE + 6)
            Hw[gap] = BASE + GATE_TH
            walk |= gap
    return Hw, walk, gate


DECK_HW = 14                                              # pół-szerokość pomostu nad bramą
DECK_T = 22                                               # grubość pomostu (lico pod chodnikiem)


def gate_decks():
    """pomosty nad bramami łączące baszty (globalnie u0, u1, v0, v1): chodnik na wysokości dachu baszt (GATE_TH)"""
    a0, a1 = TOWN_WALL
    out = []
    for w in (a0, a1):
        out.append((CTR - GATE - 6, CTR + GATE + 6, w - DECK_HW, w + DECK_HW))          # mur na stałym v – brama w u
        out.append((w - DECK_HW, w + DECK_HW, CTR - GATE - 6, CTR + GATE + 6))          # mur na stałym u – brama w v
    return out


TORCH_STEP = 180                                          # pochodnie na murze co 20 kroków (krok = 9 tekseli)


def wall_walk_torches():
    """pochodnie na murze: na wewnętrznym licu zewnętrznego przedpiersia (świecą na chodnik), co TORCH_STEP
    wzdłuż każdego odcinka, z dala od baszt, ramp i narożnych wież; (u, v, normalna lica)"""
    a0, a1 = TOWN_WALL
    out = []
    for (wpos, ax) in ((a0, 'u'), (a1, 'u'), (a0, 'v'), (a1, 'v')):
        od = -1 if wpos == a0 else 1
        for sg in (-1, 1):
            al = CTR + sg * (GATE + 2 * GATE_T + TSTAIR_L + 18)
            while abs(al - CTR) < (a1 - a0) / 2 - CORNER_T - (CORNER_TH - WALL_H) - 14:
                acr = wpos + od * (WALL_W - 5)
                n = (-od, 0) if ax == 'u' else (0, -od)
                out.append(((acr, al) if ax == 'u' else (al, acr)) + (n,))
                al += sg * TORCH_STEP
    return out


TSTAIR_L = (GATE_TH - WALL_H) // 4 * 4                    # długość rampy na basztę (40 = 10 stopni)


def tower_stairs():
    """rampy z muru na baszty bramne i wieże narożne: (oś muru, pozycja muru, krawędź wieży wzdłuż muru,
    kierunek od wieży, pół-wymiar wieży, wysokość wieży)"""
    a0, a1 = TOWN_WALL
    out = []
    for (ax, wpos) in (('u', a0), ('u', a1), ('v', a0), ('v', a1)):
        for sg in (-1, 1):
            out.append((ax, wpos, CTR + sg * (GATE + 2 * GATE_T), sg, GATE_T, GATE_TH))
        out.append((ax, wpos, a0 + CORNER_T, 1, CORNER_T, CORNER_TH))
        out.append((ax, wpos, a1 - CORNER_T, -1, CORNER_T, CORNER_TH))
    return out


def wall_damage():
    """miejsca uszkodzeń muru: (odcinek 0–3, środek wzdłuż muru, długość, strona 1 = na zewnątrz / -1 = od miasta)"""
    rng = np.random.default_rng(4242)
    a0, a1 = TOWN_WALL
    out = []
    for wi in range(4):
        for k in range(3):
            for _ in range(20):
                p_ = float(rng.uniform(a0 + 70, a1 - 70))
                if abs(p_ - CTR) < GATE + 2 * GATE_T + 30 or any(abs(p_ - q[1]) < 80 for q in out if q[0] == wi):
                    continue
                out.append((wi, p_, float(rng.uniform(16, 30)), 1 if rng.random() < 0.6 else -1))
                break
    return out


def wall_windows():
    """okienka w murze: rzadko, po obu stronach (u, v na licu muru, normalna lica w świecie); z dala od baszt,
    schodów (od strony miasta) i uszkodzeń"""
    a0, a1 = TOWN_WALL
    dmg = wall_damage()
    out = []
    for wi, (wpos, ax) in enumerate(((a0, 'u'), (a1, 'u'), (a0, 'v'), (a1, 'v'))):
        od = -1 if wpos == a0 else 1
        for side, ds in ((1, (200, 400)), (-1, (330,))):              # zewnątrz: 2 na połowę odcinka, od miasta: 1 (za schodami)
            for sg in (-1, 1):
                for d in ds:
                    al = CTR + sg * (d + 24 * (hsh(wi, sg, d, 913) - 0.5))
                    if any(q[0] == wi and abs(q[1] - al) < 45 for q in dmg):
                        continue
                    acr = wpos + od * side * (WALL_W + 1)
                    n = (od * side, 0) if ax == 'u' else (0, od * side)
                    u, v = (acr, al) if ax == 'u' else (al, acr)
                    out.append((u, v, n))
    return out


def gate_torches():
    """pochodnie przy bramach: na licach baszt po obu stronach przejścia, 2 od zewnątrz i 2 od strony miasta"""
    a0, a1 = TOWN_WALL
    out = []
    for (wpos, ax) in ((a0, 'u'), (a1, 'u'), (a0, 'v'), (a1, 'v')):
        od = -1 if wpos == a0 else 1
        for side in (1, -1):
            for sg in (-1, 1):
                al = CTR + sg * (GATE + 12)
                acr = wpos + od * side * (GATE_T + 1)
                n = (od * side, 0) if ax == 'u' else (0, od * side)
                u, v = (acr, al) if ax == 'u' else (al, acr)
                out.append((u, v, n))
    return out


def house_chimney(b):
    """komin domu: (u0, u1, v0, v1, wysokość szczytu) na kalenicy, bliżej jednego końca; None dla wież, katedry i karczmy"""
    if b.get('roof', 'flat') == 'flat' or b['tag'] in ('tavern', 'church', 'church_tower', 'tower', 'crypt'):
        return None
    cu, cv = (b['u0'] + b['u1']) / 2, (b['v0'] + b['v1']) / 2
    hu, hv = (b['u1'] - b['u0']) / 2, (b['v1'] - b['v0']) / 2
    side = 1 if hsh(b['u0'], b['v0'], 401) > 0.5 else -1
    if b['roof'] == 'gable_u':
        pu, pv, d = cu + side * (hu - 12), cv, hv
    elif b['roof'] == 'gable_v':
        pu, pv, d = cu, cv + side * (hv - 12), hu
    else:
        pu, pv, d = cu + side * hu * 0.35, cv - hv * 0.25, min(hu, hv) * 0.6
    ridge = b['eave'] + d * b.get('pitch', 0.8)
    return (int(pu - 4), int(pu + 4), int(pv - 4), int(pv + 4), int(ridge + 14))


def town_flags():
    """sztandary z herbem tylko na murach: baszty przy bramach i narożne wieże (u, v, wysokość podstawy masztu);
    w mieście (plac, ulice, wieża katedry) bez flag i sztandarów"""
    a0, a1 = TOWN_WALL
    g_ = GATE + GATE_T
    fl = [(CTR + s_ * g_, w, BASE + GATE_TH) for s_ in (-1, 1) for w in (a0, a1)] + [(w, CTR + s_ * g_, BASE + GATE_TH) for s_ in (-1, 1) for w in (a0, a1)]
    fl += [(x, y, BASE + CORNER_TH) for x in (a0, a1) for y in (a0, a1)]
    return [(float(u), float(v), int(h)) for (u, v, h) in fl]


def town_guards():
    """strażnicy: po dwóch przed każdą bramą (na zewnątrz muru), z kierunkiem patrzenia"""
    a0, a1 = TOWN_WALL
    g = []
    for s_ in (-32, 32):
        o_ = WALL_W + 14
        g += [((a0 - o_, CTR + s_), (-1, 0)), ((a1 + o_, CTR + s_), (1, 0)), ((CTR + s_, a0 - o_), (0, -1)), ((CTR + s_, a1 + o_), (0, 1))]
    return [dict(u=float(u), v=float(v), fu=fu, fv=fv) for ((u, v), (fu, fv)) in g]


def town_flowers():
    """rabaty: wokół fontanny i przy wejściach do domów"""
    bs = town_buildings()
    pts = []
    for b in bs:
        if b['tag'] in ('tower', 'church_tower'):
            continue
        if b['door'] == 'u':
            dc = (b['v0'] + b['v1']) / 2
            pts += [(b['u1'] + 14, dc - 22), (b['u1'] + 14, dc + 22)]
        else:
            dc = (b['u0'] + b['u1']) / 2
            pts += [(dc - 22, b['v1'] + 14), (dc + 22, b['v1'] + 14)]
    ok = []
    for (u, v) in pts:
        if abs(u - CTR) < 22 or abs(v - CTR) < 22:
            continue
        if any(b['u0'] - 10 < u < b['u1'] + 10 and b['v0'] - 10 < v < b['v1'] + 10 for b in bs):
            continue
        if np.hypot(u - STASH[0], v - STASH[1]) < 24 or any(np.hypot(u - q[0][0], v - q[0][1]) < 30 for q in STALLS):
            continue
        ok.append((float(u), float(v)))
    return ok


# ------------------------------------------------------------------ miasto (komórka 1,1), współrzędne globalne
def rect(cu, cv, hu, hv):
    return dict(u0=int(CTR + cu - hu), u1=int(CTR + cu + hu), v0=int(CTR + cv - hv), v1=int(CTR + cv + hv))


TOWN_WALL = (C + 56, 2 * C - 56)         # mur miejski: kwadrat (oś muru); powiększony o 2 kratki z każdej strony
# warsztat oblężniczy w północno-zachodnim rogu przy murach (budowla: src/data/structures.ts WORKSHOP); brukowany dziedziniec
# przed nim i ścieżka do ulicy – współrzędne względem środka miasta (u0, u1, v0, v1)
WORKSHOP_YARD = (-520, -306, -340, -226)
WORKSHOP_PATH = (-424, -404, -226, -34)
GATE = 44                                # połowa szerokości bramy
# strażnik bez hełmu na murze (północny odcinek v = a0, na chodniku muru), patrzy na zewnątrz
# trenerzy rzemiosła: rybak przy bramie północnej (droga nad strumień), drwal przy bramie zachodniej (las)
# Old Tomas przeniósł się do portu w Riverbank (trener łowienia i szkutnictwa) – postać w src/data/structures.ts
TOWNFOLK.append(dict(name='Gorm the Woodcutter', kind='woodcutter', u=TOWN_WALL[0] + 80, v=CTR + 60, face=(1, 0), train='woodcutting',
                     lines=['Pine is soft, oak is hard. Learn the trees before they learn you.', 'Every log you cut teaches your arms something.',
                            'Oaks need a practised woodcutter – come back when you are ready.']))
# Walle – dowódca straży na północnym murze (wcześniej „Wall Guard”); w queście kamiennej twarzy pozwala porozmawiać z woźnicą
TOWNFOLK.append(dict(name='Walle', kind='guard', u=CTR - 300, v=TOWN_WALL[0], face=(0, -1),
                     lines=['I am Walle, captain of the Stilden guard. Nothing passes these walls without my say.',
                            'A merchant caravan from the north never arrived. Only the coachman came back – pale as a ghost.',
                            'The coachman rests upstairs in the tavern. Mitrandus is trying to bring him back to his senses.',
                            'Quiet out there today. Too quiet. Keep your eyes on the northern road.']))
# Domy: (środek u, v względem środka miasta, pół-wymiary hu, hv, wysokość okapu (przed skalą BLD_HS), dach, paleta dachu,
#        ściany, ściana z drzwiami ('u' = +u, 'v' = +v), okna na ścianie +v, okna na ścianie +u, znacznik)
# dach: gable_u – dwuspadowy z kalenicą wzdłuż u, gable_v – wzdłuż v, hip – czterospadowy; palety: TR.ROOF_PAL
# Pierwsza linia wokół fontanny: tylko sklep i karczma. Domy (styl drewniany z paczki domy_drewniane: chata z bali,
# dom z desek, dom kupca, mur pruski na kamiennym parterze) – w drugiej linii zabudowy.
HOUSES = [
    (-255, -128, 56, 88, 67, 'gable_v', 'terracotta', 'stone', 'u', 2, 6, 'shop'),            # sklep: fasada 2× szersza
    (215, -131, 76, 73, 92, 'gable_u', 'terracotta', 'plaster', 'v', 6, 4, 'tavern'),     # karczma: rzut 3× większy, front jak dawniej     # karczma „Pod Złotym Kuflem” (2 piętra)     # karczma „Pod Złotym Kuflem” (2 piętra)
    (-420, -300, 40, 46, 54, 'gable_u', 'orange', 'logs', 'v', 1, 2, None),
    (-250, -390, 38, 34, 78, 'gable_v', 'blue', 'merchant', 'u', 1, 1, None),
    (-440, 418, 36, 46, 56, 'gable_v', 'teal', 'planks', 'v', 2, 1, None),
    (-410, 110, 40, 32, 80, 'gable_u', 'purple', 'timber_stone', 'u', 1, 1, None),
    # dom naprzeciw katedry (250, 300) usunięty – stoi tu kuźnia (src/data/structures.ts, FORGE)
    (420, 230, 34, 46, 54, 'gable_v', 'orange', 'logs', 'u', 1, 2, None),
    (300, 440, 46, 30, 56, 'gable_u', 'teal', 'planks', 'v', 2, 1, None),
    (230, -405, 40, 38, 78, 'gable_v', 'blue', 'merchant', 'v', 2, 1, None),
    (415, -240, 30, 42, 54, 'gable_u', 'orange', 'logs', 'u', 1, 2, None),
]
CHURCH_TOWER_H = 200                     # wieża katedry (okap)
CHURCH = (-300, 260, 128, 68)            # nawa katedry: środek u, v (względem środka miasta), pół-wymiary
CHURCH_TW = (-300 - 128 - 20, 260, 20)  # wieża przy zachodnim końcu nawy: środek u, v, pół-bok
TOWER = None                             # dawna wieża za karczmą – usunięta (karczma 3× większa)
SPAWN = (CTR - 100, CTR + 92)          # na placu, z dala od fontanny i donic


# skala wysokości budynków względem dawnej postaci 28×42: postać ma dziś 42×63 (×1,5), więc ściany, drzwi i okna też ×1,5
BLD_HS = 1.5
DOOR_W, DOOR_H, WIN_W, WIN_H, WIN_Z, WIN_GAP = 11, 45, 8, 24, 27, 30     # drzwi o 20% mniejsze niż 14×56


def town_buildings():
    bs = []
    a0_, a1_ = TOWN_WALL
    for (cu, cv, hu, hv, eave, roof, pal, walls, door, wu, wv, tag) in HOUSES:
        r = rect(cu, cv, hu, hv)
        # domy tuż przy murze usunięte (zostają te dalej od muru)
        if tag is None and min(r['u0'] - a0_, a1_ - r['u1'], r['v0'] - a0_, a1_ - r['v1']) <= 134:
            continue
        bs.append(dict(r, base=BASE, eave=BASE + int(eave * BLD_HS), roof=roof, roofpal=TR.ROOF_PAL[pal], walls=walls, door=door,
                       lowh=60,
                       wins_u=wu, wins_v=wv, winz=WIN_Z, winw=WIN_W, winh=WIN_H, wingap=WIN_GAP, doorw=DOOR_W, doorh=DOOR_H,
                       mat=TR.ROOF, tag=tag, pitch=0.9 if tag == 'tavern' else 1.3 if tag else 1.6,      # domy drewniane: strome dachy jak w paczce
                       open_door=tag in ('shop', 'tavern')))                                              # do sklepu i karczmy da się wejść
    # katedra: wysoka nawa z dwuspadowym dachem, duże łukowe drzwi od strony placu, okna z witrażami; wieża z iglicą z tyłu
    # (rzut 4× większy niż dawne 128×68: każdy bok ×2; wysokość ścian i kalenicy jak dawniej)
    nave = rect(CHURCH[0], CHURCH[1], CHURCH[2], CHURCH[3])
    bs.append(dict(nave, base=BASE, eave=BASE + int(86 * BLD_HS), roof='gable_u', roofpal=2, walls='stone', door='u', wins_u=8, wins_v=4,
                   winz=21, winw=8, winh=48, wingap=WIN_GAP, stained=True, doorw=19, doorh=55, pitch=0.6, mat=TR.ROOF, tag='church'))
    tw_ = rect(CHURCH_TW[0], CHURCH_TW[1], CHURCH_TW[2], CHURCH_TW[2])
    bs.append(dict(tw_, base=BASE, eave=BASE + CHURCH_TOWER_H, roof='hip', roofpal=2, walls='stone', door=None, wins_u=1, wins_v=1,
                   winz=150, winw=4, winh=20, stained=True, pitch=3.0, mat=TR.ROOF, tag='church_tower'))
    if TOWER is None:                    # wieża za karczmą usunięta
        return bs
    r = rect(TOWER[0], TOWER[1], TOWER[2], TOWER[3])
    bs.append(dict(r, base=BASE + 8, top=BASE + 8 + 150, eave=BASE + 8 + 150, roof='flat', walls='stone', door='u',
                   wins_u=1, wins_v=0, winz=60, mat=TR.WALL, tag='tower', plinth=8))
    return bs


# cmentarzysko w komórce (-1,3): ogrodzony prostokąt (płot i brama z paczki cmentarz_dodatki), aleja z bramy na wschodzie,
# nagrobki z terenu, otwarte groby, krzyże, przewrócone nagrobki, świece i latarnie (animowane); tu pojawiają się zombie
CEM = dict(u0=60 - C, u1=1116 - C, v0=3 * C - 214, v1=3 * C - 214 + 48 * 15)        # ok. 4× dawna powierzchnia; na granicy Mournwood i Cmentarza
CRYPT = dict(u0=CEM['u0'] + 70, u1=CEM['u0'] + 176, v0=int(CEM['v0'] + 24 * 15 - 46), v1=int(CEM['v0'] + 24 * 15 + 46))   # krypta na końcu alei
# krypta z paczki krypta_wieza (tools/crypt.py, sprite ×2): środek modelu CRYPT_C, drzwi od alei (+u) na osi alei;
# obrys kolizji w układzie świata względem środka (sala i wieża), wyspa trawy ze świecami i latarniami ok. ±75 tekseli
CRYPT_C = (CRYPT['u1'] - 6, (CRYPT['v0'] + CRYPT['v1']) / 2 - 22)
CRYPT_BLOCK = [(-70, 5, -15, 45), (-70, -32, -58, -15)]          # (du0, du1, dv0, dv1)
CRYPT_DOOR = (CRYPT_C[0] + 24, CRYPT_C[1] + 22)
CRYPT_FRONT = CRYPT_C[0] + 75                                     # koniec wyspy przed drzwiami
CROSS_U = (CEM['u0'] + CEM['u1']) / 2 + 40                                   # aleja poprzeczna (północ–południe)
CEM_MID = (CEM['v0'] + CEM['v1']) / 2
# brakujące odcinki płotu (indeksy odcinków po 48): u – 22 odcinki (północ v0, południe v1), v – 15 (zachód u0, wschód u1 z bramą w 7)
CEM_HOLES = dict(n=(5, 11, 17), s=(4, 10, 16), w=(2, 5, 11), e=(2, 4, 11))     # zachód: nie za kryptą
CEM_PROPS = dict(grob='otwarty_grob', krzyz='przechylony_krzyz', nagrobek='przewrocony_nagrobek')


def in_cemetery(u, v, pad=0):
    return (u > CEM['u0'] - pad) & (u < CEM['u1'] + pad) & (v > CEM['v0'] - pad) & (v < CEM['v1'] + pad)


def cemetery_plan():
    """Lista (rodzaj, u, v, strona 0–3). Rodzaje: stone (nagrobek z terenu), grob, krzyz, nagrobek, swiece, latarnia,
    plot_u / plot_v (odcinek płotu wzdłuż osi), brama."""
    out = []
    u0, u1, v0, v1 = CEM['u0'], CEM['u1'], CEM['v0'], CEM['v1']
    # dziury w płocie: po 3 brakujące odcinki na każdej stronie (przechodzą bohater i potwory; wschód – obok bramy)
    for k in range(int((u1 - u0) // 48)):
        if k not in CEM_HOLES['n']:
            out.append(('plot_u', u0 + 24 + 48 * k, v0, 0))
        if k not in CEM_HOLES['s']:
            out.append(('plot_u', u0 + 24 + 48 * k, v1, 0))
    nv = int((v1 - v0) // 48)
    for k in range(nv):
        if k not in CEM_HOLES['w']:
            out.append(('plot_v', u0, v0 + 24 + 48 * k, 0))
        if k not in CEM_HOLES['e']:
            out.append(('brama' if k == nv // 2 else 'plot_v', u1, v0 + 24 + 48 * k, 0))
    # latarnie: przy bramie (na zewnątrz), w rogach, wzdłuż alei i przy krypcie
    lamps = [(u1 + 22, CEM_MID - 52), (u1 + 22, CEM_MID + 52), (u0 + 22, v0 + 22), (u0 + 22, v1 - 22),
             (u1 - 22, v0 + 22), (u1 - 22, v1 - 22)]                    # przy krypcie latarnie ma sprite krypty
    lamps += [(uu, CEM_MID + sgn * 30) for uu in range(int(CRYPT['u1']) + 160, int(u1) - 60, 170) for sgn in (-1, 1)]
    lamps += [(CROSS_U + sgn * 30, vv) for vv in (v0 + 120, v1 - 120) for sgn in (-1, 1)]
    for (u, v) in lamps:
        out.append(('latarnia', u, v, int(hsh(u, v, 31) * 4)))
    # kamienne płyty (ścieżka z paczki) na alei głównej i poprzecznej
    for uu in range(int(CRYPT_FRONT) + 6, int(u1) + 30, 34):
        out.append(('sciezka', uu, CEM_MID, 0))
    for vv in range(int(v0) + 30, int(v1) - 20, 34):
        if abs(vv - CEM_MID) > 20:
            out.append(('sciezka', CROSS_U, vv, 0))
    # groby w rzędach po obu stronach alei (bez alei poprzecznej i placu przed kryptą)
    for j in range(15):
        for i in range(17):
            u = u0 + 62 + i * 58 + 8 * hsh(i, j, 3)
            v = v0 + 46 + j * 46 + 6 * hsh(i, j, 4)
            if abs(v - CEM_MID) < 34 or v > v1 - 30 or u > u1 - 40 or abs(u - CROSS_U) < 34:
                continue
            if u < CRYPT_FRONT + 30 and abs(v - CRYPT_C[1]) < 100:
                continue
            x = hsh(i, j, 5)
            kind = ('stone' if x < 0.38 else 'grob' if x < 0.52 else 'krzyz' if x < 0.70 else 'nagrobek' if x < 0.84
                    else 'swiece' if x < 0.94 else None)
            if kind:
                out.append((kind, int(u), int(v), int(hsh(i, j, 6) * 4)))
    return out


def cemetery_graves():
    return [(u, v) for (k, u, v, _) in cemetery_plan() if k == 'stone']


def ruin_walls():
    """Fragmenty murów w komórce Ruins (-1,-1): odcinki wzdłuż u lub v z przerwami."""
    rr = np.random.default_rng(17)
    segs = []
    for k in range(40):
        u = (G0 + rr.uniform(0.08, 0.92)) * C
        v = (G0 + rr.uniform(0.12, 0.92)) * C
        L = rr.uniform(60, 180)
        along_u = rr.random() < 0.5
        h = int(rr.choice([16, 24, 32, 40]))
        segs.append((u, v, L, along_u, h))
    return segs


# ------------------------------------------------------------------ północny kraniec świata: ogromny klif z głową w murze
CLIFF_H = 216                            # wysokość ściany klifu (9 poziomów) – jak mur z głową (sprite 168×247)
HEAD_U = CTR                             # głowa na końcu drogi z miasta na północ


def north_cliff_v(gu):
    """linia czoła klifu (v) – poszarpana, prosta przy głowie"""
    gu = np.asarray(gu, np.float64)
    j = (vnoise(gu, gu * 0 + 7, 60, 931) - 0.5) * 44 + (vnoise(gu, gu * 0 + 3, 17, 932) - 0.5) * 14
    flat = np.clip((np.abs(gu - HEAD_U) - 70) / 60, 0, 1)
    return G0 * C + 100 + (j - 30) * flat                                        # poza głową ściana tylko się cofa (nic jej nie zasłania)


def sea_shape(gu, gv, f):
    """odległość względna od środka obiektu morza (< 1 – w środku), brzeg poszarpany szumem"""
    u, v, R, kind, _, sd = f
    if sd == 131313:                                      # wyspa ze statkiem: brzeg jak w dawnym miejscu
        gu, gv, u, v = gu - GHOST_SHIFT[0], gv - GHOST_SHIFT[1], u - GHOST_SHIFT[0], v - GHOST_SHIFT[1]
    jag = 0.22 if kind == 'island' else 0.32
    n = (vnoise(gu, gv, max(4.0, R * 0.45), sd % 997) - 0.5) * 2 * jag + (vnoise(gu, gv, max(2.0, R * 0.18), sd % 991 + 7) - 0.5) * jag * 0.6
    return np.hypot(gu - u, (gv - v) * (1.0 if kind == 'island' else 1.15)) / R - n


def sea_islands(gu, gv, H, MAT, sea):
    """skały i wysepki na morzu (SEA_FEATURES) wpisane w teren"""
    g0, g1, h0, h1 = float(gu.min()), float(gu.max()), float(gv.min()), float(gv.max())
    for f in SEA_FEATURES:
        u, v, R, kind, hgt, sd = f
        if u + R * 1.6 < g0 or u - R * 1.6 > g1 or v + R * 1.6 < h0 or v - R * 1.6 > h1:
            continue
        box = (np.abs(gu - u) < R * 1.6) & (np.abs(gv - v) < R * 1.6) & sea
        if not box.any():
            continue
        d = np.full(gu.shape, 9.0, np.float32)
        d[box] = sea_shape(gu[box], gv[box], f)
        if kind == 'island':
            m = d < 1
            H[m] = BASE
            sand = m & (d > 0.62 + (vnoise(gu, gv, 9, sd % 983) - 0.5) * 0.25)
            MAT[m] = TR.GRASS
            MAT[sand] = TR.DIRT
            # kamienisty występ na brzegu wysepki (od strony morza – „za” wyspą)
            cu, cv = u + R * 0.6 * np.cos(sd % 6), v + R * 0.6 * np.sin(sd % 6)
            rk = m & (np.hypot(gu - cu, gv - cv) < R * 0.17 * (1 + (vnoise(gu, gv, 6, sd % 977) - 0.5)))
            dk = np.hypot(gu - cu, gv - cv) / (R * 0.19)
            H[rk] = np.maximum(H[rk], np.round(BASE + 3 + 9 * np.sqrt(np.clip(1 - dk[rk] ** 2, 0, 1)) * (0.8 + 0.4 * vnoise(gu[rk], gv[rk], 5, sd % 971))).astype(np.int32))
            MAT[rk] = TR.STONE
        else:
            m = d < 1
            # kopuła z poszarpanym wierzchem (bryły, uskoki) – nie płaski słup
            gm, vm = gu[m], gv[m]
            dome = np.sqrt(np.clip(1 - d[m] ** 2, 0, 1))
            crag = 0.75 + 0.5 * vnoise(gm, vm, max(3.0, R * 0.3), sd % 967) - 0.25 * (vnoise(gm, vm, 3, sd % 961) > 0.7)
            H[m] = np.round(SEA_H + 4 + (hgt - SEA_H - 4) * dome * crag).astype(np.int32)
            MAT[m] = TR.STONE


# ------------------------------------------------------------------ ukształtowanie
ROAD_PAVE = (CTR - TOWN_WALL[0]) + 160    # drogi z miasta: bruk do 5 kratek (160 tekseli) za murem, dalej ziemia


# trakty ziemne między górami, w poprzek drogi zachód–wschód: zachodni Ruins ↔ brama cmentarza, wschodni Dark Forest ↔ Crags
TRAIL_W = (0.0, -430.0)                   # (u, północny koniec v); południowy koniec – aleja cmentarza
TRAIL_E = (3866.0, -430.0, 3960.0)


def trail_dist(gu, gv):
    """odległość od traktów (TRAIL_W, TRAIL_E) – szeroko falujących"""
    gu, gv = np.asarray(gu, np.float64), np.asarray(gv, np.float64)
    wob = (vnoise(gu * 0 + 5, gv, 260, 95) - 0.5) * 70 * np.clip(np.abs(gv - CTR) / 300, 0, 1)
    a = np.hypot(gu - TRAIL_W[0] + wob, np.maximum(0, np.maximum(TRAIL_W[1] - gv, gv - CEM_MID)))
    b = np.hypot(gu - TRAIL_E[0] + wob * 0.5, np.maximum(0, np.maximum(TRAIL_E[1] - gv, gv - TRAIL_E[2])))
    c = np.hypot(gv - CEM_MID, np.maximum(0, np.maximum(CEM['u1'] + 20 - gu, gu - TRAIL_W[0])))      # do bramy cmentarza
    return np.minimum(np.minimum(a, b), c)


def road_dist(gu, gv):
    """odległość od osi dróg (osie świata przez środek miasta, lekko falujące) i traktów"""
    jit = (vnoise(gu, gv, 40, 91) - 0.5) * 14
    return np.minimum(np.minimum(np.abs(gu - CTR + jit), np.abs(gv - CTR - jit)), trail_dist(gu, gv))


HRAMP_F, HRAMP_GAP, HRAMP_W = 0.10, 190, 22


def hill_ramps(gu, gv, n, hi, top, H):
    """pochylnie na płaskie wzgórza biomów: w pasach co HRAMP_GAP tekseli (w obu osiach) zbocze pod progiem wzgórza wznosi się
    stopniami po 4 px zamiast pionowego uskoku – na większość wzgórz da się wejść"""
    strip = (np.abs(gu % HRAMP_GAP - HRAMP_GAP / 2) < HRAMP_W) | (np.abs(gv % HRAMP_GAP - HRAMP_GAP / 2) < HRAMP_W)
    for lim, b in ((hi, BASE), (top, BASE + 24)):
        k = (n - (lim - HRAMP_F)) / HRAMP_F
        m = strip & (k > 0) & (n <= lim) & (H == b) & (lim < 1.5)
        H[m] = b + (4 * np.round(6 * k[m])).astype(np.int32)


def layout(gu, gv, base_out=None):
    """H i MAT dla tablic globalnych współrzędnych; plus lista budynków. base_out (dict) – dostaje 'B': podstawa gór
    za krańcem lądu (teren świata przy krawędzi) i 'ob': maska tych punktów."""
    n = stretch(fbm(gu, gv, 5, (320, 160, 80, 40), (1, .5, .25, .12)))
    hi, top, lo = interp(gu, gv, 'hi'), interp(gu, gv, 'top'), interp(gu, gv, 'lo')
    H = np.full(gu.shape, BASE, np.int32)
    MAT = np.zeros(gu.shape, np.int8)
    H[n > hi] = BASE + 24
    H[n > top] = BASE + 48
    H[n < lo] = BASE - 24
    hill_ramps(gu, gv, n, hi, top, H)
    # dróżki ziemne pod drzewami
    dirt = (stretch(fbm(gu, gv, 7)) > 0.78)
    MAT[dirt] = TR.DIRT
    # drogi: osie świata przez środek miasta
    rdist = road_dist(gu, gv)
    H[rdist < 70] = BASE
    # bruk do ROAD_PAVE (5 kratek za murem), dalej ziemna ścieżka o nierównych brzegach
    paved = np.maximum(np.abs(gu - CTR), np.abs(gv - CTR)) < ROAD_PAVE
    MAT[(rdist < 15) & paved] = TR.PATH
    MAT[(rdist < 13 + (vnoise(gu, gv, 9, 93) - 0.5) * 6) & ~paved] = TR.DIRT
    # rzeka: nieregularne brzegi (szum), niższy taras przy wodzie; most to osobny sprite nad wodą
    rn = (vnoise(gu, gv, 48, 61) - 0.5) * 30 + (vnoise(gu, gv, 17, 62) - 0.5) * 12 + (vnoise(gu, gv, 7, 63) - 0.5) * 5
    rd = np.abs(gv - river_v(gu)) + rn
    bank = rd < 100
    H[bank & (H > BASE)] = BASE
    lowbank = rd < 72 + (vnoise(gu, gv, 23, 64) - 0.5) * 16
    H[lowbank] = BASE - 24
    MAT[lowbank & (MAT == TR.PATH)] = TR.GRASS
    water = rd < 44
    H[water] = 0
    MAT[water] = TR.WATER
    # morze: od północnego brzegu dawnej rzeki na południe; tafla tuż pod gruntem (SEA_H), żeby dało się wejść i pływać.
    # Dawny niski brzeg rzeki znika – plaża na poziomie gruntu (piasek i trawa)
    sea = (gv - river_v(gu) + rn) > -44
    coast = (rd < 110) & ~sea
    H[coast & (H < BASE)] = BASE
    MAT[coast & (MAT == TR.WATER)] = TR.DIRT
    MAT[coast & (rd < 80) & (vnoise(gu, gv, 13, 66) > 0.35) & (MAT == TR.GRASS)] = TR.DIRT
    H[sea] = SEA_H
    MAT[sea] = TR.WATER
    sea_islands(gu, gv, H, MAT, sea)
    # strumień (północny rząd komórek): koryto poniżej gruntu, brzegi z szumem
    sd = np.abs(gv - stream_v(gu)) + (vnoise(gu, gv, 31, 91) - 0.5) * 10
    sbank = sd < STREAM_HALF + 10
    H[sbank & (H > BASE)] = BASE
    swat = sd < STREAM_HALF
    H[swat] = STREAM_H
    MAT[swat] = TR.WATER
    MAT[sbank & ~swat & (MAT == TR.PATH)] = TR.DIRT
    # dojścia do mostów: teren przy końcach pomostów na poziomie gruntu (bez uskoku za dłuższym mostem)
    for (bu_, kd_) in STREAM_BRIDGES:
        bv_ = float(stream_v(np.array([bu_]))[0])
        dv_ = np.abs(gv - bv_)
        near_ = (np.abs(gu - bu_) < SB_HW[kd_] + 24) & (dv_ < SB_HALF[kd_] + 90) & ~swat
        cap_ = BASE + np.maximum(0, dv_ - (SB_HALF[kd_] + 6)) * 0.8                     # rampa ~0,8 na teksel (krok ≤ 8)
        H[near_] = np.minimum(H[near_], np.round(cap_[near_]))
        # i odwrotnie: zagłębienie (np. posadzka ruin) podniesione do poziomu pomostu, z taką samą rampą w dół
        H[near_] = np.maximum(H[near_], np.round(2 * BASE - cap_[near_]))
    # miasto: wyrównany teren, plac, mur z bramami
    town = (gu > C + 4) & (gu < 2 * C - 4) & (gv > C + 4) & (gv < 2 * C - 4)
    H[(gu > C - 30) & (gu < 2 * C + 30) & (gv > C - 30) & (gv < 2 * C + 30)] = BASE      # także pas tuż za murem
    MAT[town & (MAT == TR.DIRT)] = TR.GRASS
    plaza = town & (np.abs(gu - CTR) < 200) & (np.abs(gv - CTR) < 200)
    MAT[plaza] = TR.PAVE
    street = town & ((np.abs(gu - CTR) < 34) | (np.abs(gv - CTR) < 34))          # główne ulice brukowane
    MAT[street] = TR.PAVE
    for b in town_buildings():                                                    # chodniki wokół domów
        side = (gu > b['u0'] - 20) & (gu < b['u1'] + 20) & (gv > b['v0'] - 20) & (gv < b['v1'] + 20)
        MAT[town & side] = TR.PAVE
    for (x0, x1, y0, y1), m_ in ((WORKSHOP_YARD, TR.PAVE), (WORKSHOP_PATH, TR.PATH)):
        MAT[town & (gu > CTR + x0) & (gu < CTR + x1) & (gv > CTR + y0) & (gv < CTR + y1)] = m_
    a0, a1 = TOWN_WALL
    # (wąskie chodniki – przecznice i ścieżka wzdłuż muru – usunięte; zostają główne ulice, plac i bruk przy domach)
    # fontanna: rysuje ją gra (sprite z lwami); tu tylko bruk pod misą i wokół (przejście blokuje maska chodzenia)
    fr = np.hypot(gu - CTR, gv - CTR)
    MAT[(fr < FOUNTAIN_R + 10) & town] = TR.PAVE
    Hw, _, _ = town_wall(gu, gv)
    wm = Hw >= 0
    H[wm] = Hw[wm]
    MAT[wm] = TR.WALL
    buildings = town_buildings()                                        # krypta – sprite z paczki (tools/crypt.py)
    for b in buildings:
        pl = b.get('plinth', 0)
        if pl:
            m = (gu >= b['u0'] - 8) & (gu <= b['u1'] + 8) & (gv >= b['v0'] - 8) & (gv <= b['v1'] + 8)
            H[m] = b['base']; MAT[m] = TR.PAVE
        m = (gu >= b['u0']) & (gu <= b['u1']) & (gv >= b['v0']) & (gv <= b['v1'])
        if b['roof'] == 'flat':
            H[m] = b['top']
        else:
            du_ = np.minimum(gu - b['u0'], b['u1'] - gu)
            dv_ = np.minimum(gv - b['v0'], b['v1'] - gv)
            d_ = dv_ if b['roof'] == 'gable_u' else du_ if b['roof'] == 'gable_v' else np.minimum(du_, dv_)
            H[m] = (b['eave'] + np.floor(d_ * b.get('pitch', 0.8)))[m].astype(np.int32)
        MAT[m] = b['mat']
        ch = house_chimney(b)
        if ch:                                                            # kamienny komin ponad dachem
            mc = (gu >= ch[0]) & (gu <= ch[1]) & (gv >= ch[2]) & (gv <= ch[3])
            H[mc] = ch[4]; MAT[mc] = TR.WALL
        if b['tag'] == 'church_tower':
            continue
        if b['tag'] == 'tower':
            ringb = m & (((gu - b['u0']) < 4) | ((b['u1'] - gu) < 4) | ((gv - b['v0']) < 4) | ((b['v1'] - gv) < 4))
            merlon = ringb & ((((gu - b['u0']) // 7 + (gv - b['v0']) // 7) % 2) == 0)
            H[merlon] = b['top'] + 10
        else:
            # ścieżka spod drzwi
            if b['door'] == 'u':
                dc = (b['v0'] + b['v1']) / 2
                walk = (gu > b['u1']) & (gu < b['u1'] + 40) & (np.abs(gv - dc) < 10) & town
            else:
                dc = (b['u0'] + b['u1']) / 2
                walk = (gv > b['v1']) & (gv < b['v1'] + 40) & (np.abs(gu - dc) < 10) & town
            MAT[walk & (MAT == TR.GRASS)] = TR.PAVE
            # kamienny schodek przed drzwiami
            dwh = b.get('doorw', 11) + 3
            if b['door'] == 'u':
                stp = (gu > b['u1']) & (gu <= b['u1'] + 6) & (np.abs(gv - dc) < dwh)
            else:
                stp = (gv > b['v1']) & (gv <= b['v1'] + 6) & (np.abs(gu - dc) < dwh)
            H[stp & town] = b['base'] + 4; MAT[stp & town] = TR.PAVE
            # dalej chodnik prosto do najbliższej drogi lub chodnika (w kierunku wyjścia z drzwi)
            lines = [CTR, a0 + RING, a1 - RING]
            if b['door'] == 'u':
                p0 = b['u1'] + 40
                ahead = [x for x in lines if x >= p0] or [max(lines)]
                tgt = min(ahead, key=lambda x: abs(x - p0))
                conn = (gu >= p0 - 2) & (gu <= tgt) & (np.abs(gv - dc) < 7)
            else:
                p0 = b['v1'] + 40
                ahead = [x for x in lines if x >= p0] or [max(lines)]
                tgt = min(ahead, key=lambda x: abs(x - p0))
                conn = (gv >= p0 - 2) & (gv <= tgt) & (np.abs(gu - dc) < 7)
            MAT[conn & town & ((MAT == TR.GRASS) | (MAT == TR.DIRT))] = TR.PATH
    # cmentarz: wyrównany teren, ziemia przy grobach, aleja z bramy (bruk), nagrobki z terenu
    cem = in_cemetery(gu, gv, 30) & (H > 0)
    H[cem] = BASE
    MAT[cem & (MAT == TR.PATH)] = TR.GRASS
    MAT[in_cemetery(gu, gv) & (vnoise(gu, gv, 19, 71) > 0.62) & (MAT == TR.GRASS)] = TR.DIRT
    alley = (gu > CRYPT['u1'] - 4) & (gu < CEM['u1'] + 60) & (np.abs(gv - CEM_MID) < 14)
    alley |= in_cemetery(gu, gv, -10) & (np.abs(gu - CROSS_U) < 12)
    alley |= (gu > CRYPT['u1'] - 4) & (gu < CRYPT['u1'] + 50) & (np.abs(gv - CEM_MID) < 50)       # plac przed kryptą
    MAT[alley] = TR.PAVE
    for (u, v) in cemetery_graves():
        m = (np.abs(gu - u) < 5) & (np.abs(gv - v) < 3)
        H[m] = np.maximum(H[m], BASE + 10); MAT[m] = TR.WALL
        m2 = (np.abs(gu - u) < 9) & (np.abs(gv - v - 8) < 6) & (MAT == TR.GRASS)
        MAT[m2] = TR.DIRT
    # ruiny: fragmenty murów i posadzki
    for (u, v, L, along_u, h) in ruin_walls():
        if along_u:
            m = (gu > u) & (gu < u + L) & (np.abs(gv - v) < 5)
            gap = (hsh(np.floor((gu - u) / 18), 7, int(u)) < 0.25)
        else:
            m = (gv > v) & (gv < v + L) & (np.abs(gu - u) < 5)
            gap = (hsh(np.floor((gv - v) / 18), 8, int(v)) < 0.25)
        m &= (H == BASE) & ~gap
        top_ = BASE + h - (hsh(np.floor(gu / 9), np.floor(gv / 9), 9) * 3).astype(np.int32) * 6
        H[m] = np.maximum(H[m], top_[m]); MAT[m] = TR.WALL
        fl_ = (np.abs(gu - (u + (L / 2 if along_u else 0))) < 60) & (np.abs(gv - (v + (0 if along_u else L / 2))) < 40)
        MAT[fl_ & (MAT == TR.GRASS) & (H == BASE) & (hsh(np.floor(gu / 7), np.floor(gv / 7), 11) > 0.35)] = TR.PAVE
    mw, mp = MT.apply(gu, gv, H, MAT, TR)                # góry z pochylniami (tools/mountains.py)
    if base_out is not None:
        base_out.update(mwalk=mw, mpath=mp)
    # północny kraniec: płaskowyż nad ogromnym klifem (czoło zwrócone na południe, +v)
    cliff = gv < north_cliff_v(gu)
    H[cliff] = BASE + CLIFF_H
    MAT[cliff] = np.where(MAT[cliff] == TR.WATER, TR.GRASS, MAT[cliff])
    MAT[cliff & (MAT == TR.PATH)] = TR.GRASS
    # północ: wąwóz przez klif, Spider Hollows i Shadow Pass (tarasy skalne, kotliny)
    NO.apply(gu, gv, H, MAT, cliff, TR)
    DE.apply(gu, gv, H, MAT, TR)                         # pustynia za Open Sea
    # za krańcem lądu: dalszy ciąg terenu – strome góry (beyond_land); morze ciągnie się dalej (sea_beyond)
    out = ~in_world(gu, gv)
    dm = DE.mountains(gu, gv)                            # ściany wokół pustyni
    sb = sea_beyond(gu, gv) & ~dm
    ob = out & ~sb & ~dm
    B = np.zeros(gu.shape, np.int32)
    if dm.any():
        H[dm], MAT[dm], B[dm] = DE.rise(gu[dm].astype(np.float64), gv[dm].astype(np.float64), TR)
    if ob.any():
        Hb, Mb, Bb = beyond_land(gu[ob], gv[ob])
        H[ob], MAT[ob], B[ob] = Hb, Mb, Bb
    if base_out is not None:
        base_out.update(B=B, ob=ob | dm)
    H[sb] = SEA_H                                        # morze ciągnie się pod mgłą (bez wodospadu na krawędzi)
    MAT[sb] = TR.WATER
    return H, MAT, buildings


# ------------------------------------------------------------------ biblioteka sprite'ów (wspólna)
PACK_TREES = ('dab', 'sosna', 'jablon')   # drzewa z paczki drzewa.zip – ok. 20% wszystkich drzew
PACK_TREE_SHARE = 0.2
TREE_VARIANTS = [(26 + 2 * k, 300 + k, 16 + k % 4 * 3, k >= 10) for k in range(16)]
BUSH_VARIANTS = [(7 + k % 4, 500 + k) for k in range(8)]
ROCK_VARIANTS = [(10 + 2 * k, 700 + k) for k in range(8)]


def rgba(col, al):
    a = np.zeros(al.shape + (4,), np.uint8)
    a[..., :3] = np.clip(col, 0, 255)
    a[..., 3] = al * 255
    return a


def build_sprites():
    spr = {}
    for i, (R, sd, th, dk) in enumerate(TREE_VARIANTS):
        col, al, anc = props.tree(R, sd, th, 7 + R // 10, dk)
        can = props.tree.canopy & al
        spr[f'tree{i}_t'] = (rgba(col, al & ~can), anc)
        spr[f'tree{i}_c'] = (rgba(col, can), anc)
    for i, (R, sd) in enumerate(BUSH_VARIANTS):
        col, al, anc = props.bush(R, sd)
        spr[f'bush{i}'] = (rgba(col, al), anc)
    for i, (rw, sd) in enumerate(ROCK_VARIANTS):
        col, al, anc = props.rock(rw, sd)
        spr[f'rock{i}'] = (rgba(col, al), anc)
    col, al, anc = props.chest()
    spr['chest'] = (rgba(col, al), anc)
    spr['bridge'] = bridge_sprite()
    spr['gdeck_p'] = gate_deck_sprite(True)
    spr['gdeck_q'] = gate_deck_sprite(False)
    spr.update(sealife.sprites())                         # ryby na morzu (src/render/sealife.ts)
    spr['bridge_t'] = bridge_sprite(transpose=True)
    spr['lamp'] = props2.lamp_big()
    spr['shopsign'] = props2.shop_sign()
    a_, anc = props2.shop_sign()
    spr['shopsign_m'] = (np.ascontiguousarray(a_[:, ::-1]), (a_.shape[1] - 1 - anc[0], anc[1]))
    for i in range(4):
        spr[f'flowers{i}'] = props2.flowerbed(i)
    for t in (1, 2, 3):
        spr[f'mannequin{t}'] = props2.mannequin(t)
    spr['weaponrack'] = props2.iso_face(*props2.weapon_rack(), along='u')        # przy tylnej ścianie v
    spr.update(shop2.all_sprites())                                              # regały, okna sklepu, lada, skrzynie
    spr.update(lanterns.build(rot_pt, BASE)[0])                                  # sznury z lampionami nad placem
    spr.update(DE.sprites(rgba))                                                 # pustynia: kaktusy, palmy, kości, piaskowiec
    spr.update(props_north.all_sprites(rgba))                                    # góry północy: uschłe drzewa, czaszki, pajęczyny
    spr.update(quest_props.sprites())                                         # muchomory, krzaki z jagodami (quest)
    spr.update(stage2.all_sprites())                                             # karczma: świece, kandelabry, scena
    spr['shelfitems'] = props2.iso_face(*props2.accessory_shelf(), along='v')    # przy tylnej ścianie u
    spr['shelfitems_u'] = props2.iso_face(*props2.accessory_shelf(), along='u')
    for k in range(3):
        for g_ in range(4):                                          # stragan widziany z czterech stron
            spr[f'stall{k}_g{g_}'] = props2.stall_iso(k, g_)
        spr[f'head{k}_u'] = props2.iso_face(*props2.big(props2.mount_head)(k), along='u', depth=3)
        spr[f'head{k}_v'] = props2.iso_face(*props2.big(props2.mount_head)(k), along='v', depth=3)
        spr[f'dragonpic{k}_u'] = props2.iso_face(*props2.big(props2.dragon_painting)(k), along='u', depth=2)
        spr[f'dragonpic{k}_v'] = props2.iso_face(*props2.big(props2.dragon_painting)(k), along='v', depth=2)
        spr[f'fire_{k}'] = props2.iso_face(*props2.hearth(k), along='u', depth=10)
        for f_ in range(3):
            spr[f'flag{k}_{f_}'] = props2.flag(k, f_)
    for k in range(4):
        spr[f'planter{k}'] = props2.planter(k)
        spr[f'planter_e{k}'] = props2.planter(k, flowers=False)      # po zerwaniu kwiatów (src/game/planters.ts)
    for k in range(2):
        spr[f'bench_r{k}'] = props2.bench(k)
    # drzewa z paczki (assets/art/props/trees): dąb, sosna, jabłoń, każde z 4 stron; kotwica = środek podstawy
    for kind in PACK_TREES:
        for k in range(1, 5):
            a_ = np.array(Image.open(ROOT / 'assets' / 'art' / 'props' / 'trees' / f'{kind}_{k}.png').convert('RGBA'))
            h_, w_ = a_.shape[:2]
            anc_ = (w_ // 2, h_ - 1 - w_ // 4)
            # bez „wyspy” ziemi z paczki – drzewo stoi na terenie gry (cień rysuje generator)
            a_ = treebase.strip_island_conifer(a_, anc_) if kind == 'sosna' else treebase.strip_island(a_, anc_)
            spr[f'ptree_{kind}_{k}'] = (a_, anc_)
    # cmentarz (assets/art/props/cemetery): każdy obiekt w 4 wersjach (kolejne obroty widoku), latarnie i świece po 4 klatki
    CEMD = ROOT / 'assets' / 'art' / 'props' / 'cemetery'
    def cem_img(name):
        a_ = np.array(Image.open(CEMD / name).convert('RGBA'))
        return a_
    for k in range(1, 5):
        for nm in ('ogrodzenie', 'brama', 'otwarty_grob', 'przechylony_krzyz', 'przewrocony_nagrobek', 'sciezka'):
            a_ = cem_img(f'{nm}_{k}.png')
            h_, w_ = a_.shape[:2]
            spr[f'cem_{nm}_{k}'] = (a_, (w_ // 2, h_ - 1 - w_ // 4))
        a_ = opengate.open_gate(CEMD / f'brama_{k}.png', k)          # brama otwarta (skrzydła odsunięte do środka)
        h_, w_ = a_.shape[:2]
        spr[f'cem_brama_open_{k}'] = (a_, (w_ // 2, h_ - 1 - w_ // 4))
        anim = json.load(open(CEMD / 'animacje.json'))
        for nm, pre in (('latarnia', 'cemlamp'), ('swiece', 'candles')):
            A_ = anim[f'{nm}_{k}']
            sh_ = cem_img(A_['sheet'])
            fw, fh = A_['frame_w'], A_['frame_h']
            for f in range(A_['frames']):
                a_ = np.ascontiguousarray(sh_[:fh, f * fw:(f + 1) * fw])
                spr[f'{pre}{k}_{f}'] = (a_, (fw // 2, fh - 1 - fw // 4))
    for k, (a_, anc_) in CRY.sprites().items():                      # krypta (4 widoki, drzwi zamknięte)
        spr[f'crypt_{k}'] = (a_, anc_)
    BRD = ROOT / 'assets' / 'art' / 'props' / 'bridges'
    bmeta = json.load(open(BRD / 'mosty.json'))
    for kind, mm in bmeta.items():
        for k, vw in mm['views'].items():
            a_ = np.array(Image.open(BRD / vw['file']).convert('RGBA'))
            spr[f'{kind}_{k}'] = lengthen_bridge(a_, tuple(vw['anchor']), along_u=k in ('1', '3'), D=SB_LEN[kind] - mm['len_texels'])
    spr['wwin_u'] = props2.iso_face(*props2.wall_window(), along='u', depth=2)   # okienko w murze (ściana o normalnej +q)
    spr['wwin_v'] = props2.iso_face(*props2.wall_window(), along='v', depth=2)   # (ściana o normalnej +p)
    spr['tavernsign'] = props2.tavern_sign()
    a_, anc = props2.tavern_sign()
    spr['tavernsign_m'] = (np.ascontiguousarray(a_[:, ::-1]), (a_.shape[1] - 1 - anc[0], anc[1]))
    spr['chimney'] = props2.chimney()
    for k in range(2):
        spr[f'shieldsw{k}_u'] = props2.iso_face(*props2.big(props2.shield_swords)(k), along='u', depth=3)
        spr[f'shieldsw{k}_v'] = props2.iso_face(*props2.big(props2.shield_swords)(k), along='v', depth=3)
    spr['barshelf'] = props2.iso_face(*props2.bar_shelf(), along='v', depth=6)
    spr['barrel'] = props2.barrel()
    for k in range(4):
        spr[f'cannon{k}'] = props2.cannon(k)                         # wnętrze statku-widma (gen_ghostship)
    spr.update(tavern2.all_sprites())                                # wyposażenie karczmy (wersja 2)
    spr['barcounter'] = props2.bar_counter(180)
    for k in range(3):
        spr[f'ttable{k}'] = props2.tavern_table(k)
    spr['torch0'] = props2.torch(0)
    spr['torch1'] = props2.torch(1)
    import hero9
    frames_h = hero9.all_frames()
    for nm, a_ in frames_h.items():
        spr[nm] = (a_, (14, 41))
    # kupiec: ten sam szkielet postaci, inne kolory (włosy, chusta, kaftan, spodnie)
    swap = {'H': '#5a3a22', 'h': '#43291a', 'g': '#2e1c12', 'G': '#1e120c', 'R': '#3a8a4a', 'r': '#286434', 'x': '#173f20',
            'B': '#6a5a8a', 'b': '#4a3e66', 'D': '#2e2644', 'c': '#d8c070', 'L': '#7a5a3a', 'l': '#5a3e26', 'n': '#3a2616'}
    cmap = {tuple(int(hero9.PAL[k][i:i + 2], 16) for i in (1, 3, 5)): tuple(int(v[i:i + 2], 16) for i in (1, 3, 5)) for k, v in swap.items()}
    for d_ in ('S', 'SE'):
        for k_ in (0, 1):
            a_ = frames_h[f'hero_{d_}_idle{k_}'].copy()
            rgb = a_[..., :3]
            for src, dst in cmap.items():
                mm = (rgb[..., 0] == src[0]) & (rgb[..., 1] == src[1]) & (rgb[..., 2] == src[2])
                rgb[mm] = dst
            spr[f'npc_{d_}_idle{k_}'] = (a_, (14, 41))
    col, al = props.pixmap(props.DOG, props.DP)
    d0 = rgba(col, al)
    d1 = d0.copy()
    part = d0[8:11, 0:16].copy(); d1[8:11, 0:16] = 0
    for r_ in range(part.shape[0]):
        m = part[r_, :, 3] > 0
        d1[8 + r_ - 1, 0:16][m] = part[r_][m]
    spr['dog0'] = (d0, (7, 10)); spr['dog1'] = (d1, (7, 10))
    sh = np.zeros((7, 21, 4), np.uint8)
    yy_, xx_ = np.mgrid[0:7, 0:21]
    e = ((xx_ - 10) / 10) ** 2 + ((yy_ - 3) / 3.2) ** 2 + K.BAYER[yy_ % 4, xx_ % 4] * 0.3
    sh[e < 1] = (10, 20, 30, 110)
    spr['shadow'] = (sh, (10, 3))
    import tornemia_sprites
    import tornemia_decor
    import tornemia_palace
    import tornemia_races
    import tornemia_land_sprites
    spr.update(tornemia_land_sprites.sprites())           # okolice: drzewa, uprawy, wiatraki, zwierzęta, Leviathan's Rib
    spr.update(tornemia_sprites.sprites())                # kolumny, posągi, barki, kraty (tools/tornemia.py)
    spr.update(tornemia_decor.sprites())                  # sztandary, lwy, studnie, balkony, bramy, szyldy, wyposażenie sklepów
    spr.update(tornemia_palace.sprites())                 # wyposażenie pałacu królewskiego
    spr.update(tornemia_races.sprites())                  # dystrykty ras: sztandary, posągi, siedziby rad
    items = sorted(spr.items(), key=lambda kv: -kv[1][0].shape[0])
    SW = 4096                                             # szeroki arkusz: wysokość poniżej 4096 (limit tekstur na słabszych GPU)
    x = y = rowh = 0
    frames = {}
    for nm, (a_, anc) in items:
        h_, w_ = a_.shape[:2]
        if x + w_ + 2 > SW:
            x, y, rowh = 0, y + rowh + 2, 0
        frames[nm] = [x + 1, y + 1, w_, h_, int(anc[0]), int(anc[1])]
        x += w_ + 2
        rowh = max(rowh, h_)
    atl = np.zeros((y + rowh + 2, SW, 4), np.uint8)
    for nm, (a_, anc) in items:
        fx, fy, w_, h_ = frames[nm][:4]
        atl[fy:fy + h_, fx:fx + w_] = a_
    Image.fromarray(atl).save(OUT / 'sprites.png')
    return frames, {k: v[0].shape[:2] for k, v in spr.items()}


# ------------------------------------------------------------------ obiekty: siatka globalna z losowym przesunięciem
PROP_STEP = 40


def props_in(gu0, gv0, gu1, gv1):
    """Kandydaci obiektów w prostokącie współrzędnych globalnych (deterministycznie, niezależnie od komórki)."""
    out = []
    for gj in range(int(gv0 // PROP_STEP) - 1, int(gv1 // PROP_STEP) + 2):
        for gi in range(int(gu0 // PROP_STEP) - 1, int(gu1 // PROP_STEP) + 2):
            u = gi * PROP_STEP + float(hsh(gi, gj, 1)) * PROP_STEP
            v = gj * PROP_STEP + float(hsh(gi, gj, 2)) * PROP_STEP
            if not (gu0 <= u < gu1 and gv0 <= v < gv1):
                continue
            b = biome_at(int(u // C), int(v // C))
            r = float(hsh(gi, gj, 3))
            pick = float(hsh(gi, gj, 4))
            kind = 'tree' if r < b['tree'] else 'bush' if r < b['tree'] + b['bush'] else 'rock'
            if NO.in_north(u, v) and not NO.prop_ok(kind, u, v):
                continue
            if r < b['tree']:
                dark = float(hsh(gi, gj, 5)) < b['dark']
                idx = 10 + int(pick * 6) if dark else int(pick * 10)
                out.append(('tree', idx, u, v))
            elif r < b['tree'] + b['bush']:
                out.append(('bush', int(pick * len(BUSH_VARIANTS)), u, v))
            elif r < b['tree'] + b['bush'] + b['rock']:
                out.append(('rock', int(pick * len(ROCK_VARIANTS)), u, v))
    return out



NPROP_STEP = 44


def north_props_in(gu0, gv0, gu1, gv1):
    """Obiekty gór (północ i płaskowyż nad klifem Meadows): uschłe drzewa i czaszki na tarasach, pajęczyny przy ścianach
    kotlin, kości na dnie. Deterministycznie w układzie globalnym (bez szwów)."""
    out = []
    for gj in range(int(gv0 // NPROP_STEP) - 1, int(gv1 // NPROP_STEP) + 2):
        for gi in range(int(gu0 // NPROP_STEP) - 1, int(gu1 // NPROP_STEP) + 2):
            u = gi * NPROP_STEP + float(hsh(gi, gj, 61)) * NPROP_STEP
            v = gj * NPROP_STEP + float(hsh(gi, gj, 62)) * NPROP_STEP
            if not (gu0 <= u < gu1 and gv0 <= v < gv1):
                continue
            peak = MT.rocky(u, v)
            north = bool(NO.in_north(u, v))
            plateau = G0 * C <= u < G1 * C and G0 * C <= v < float(north_cliff_v(np.array([u]))[0]) - 16
            if not (north or plateau or peak) or not bool(in_world(u, v)):
                continue
            r, pick = float(hsh(gi, gj, 63)), float(hsh(gi, gj, 64))
            op = bool(NO._sample(u, v, 'open')) and bool(NO.in_region(u, v))
            if not op:                                                    # skała: tarasy i płaskowyż
                if peak and r > 0.86:
                    kind, idx = 'rock', int(pick * len(ROCK_VARIANTS))
                elif r < (0.10 if peak else 0.20):
                    kind, idx = 'deadtree', int(pick * 4) % 4
                elif r < 0.27:
                    kind, idx = 'skull', int(pick * 3) % 3
                else:
                    continue
            else:                                                         # dno kotlin i wąwozów
                pocket = bool(NO._sample(u, v, 'pocket'))
                wd = float(NO._sample(u, v, 'wd'))
                if pocket and wd < 16 and r < 0.55:
                    kind, idx = 'web', int(pick * 3) % 3
                elif r < 0.08 and not bool(NO._sample(u, v, 'trail')):
                    kind, idx = 'skull', int(pick * 3) % 3
                else:
                    continue
            if north and not NO.prop_ok('tree' if kind == 'deadtree' else kind, u, v):
                continue
            out.append((kind, idx, u, v))
    return out


# ------------------------------------------------------------------ zapis warstw komórki (świat i wnętrza)
def save_water(d, R, kind, pu_l, pv_l, sfx='', coarse=False):
    """Dane wody do animacji na CPU: water_a (indeks koloru, fazy fal), water_b (piana)."""
    HSd, Wd = kind.shape
    wm = kind == TR.WATER
    depthn = np.clip(R['dist'] / 70, 0, 1)
    base = 5.6 - 4.4 * depthn + 0.8 * (R['wn'] - 0.5) - 1.6 * R['shadow']
    q = R['dist'] - 3.0 * R['foamn']
    B_ = base[pv_l, pu_l]; WF = R['wf'][pv_l, pu_l]; WF2 = R['wf2'][pv_l, pu_l]; Q = q[pv_l, pu_l]
    wr = np.zeros((HSd, Wd, 3), np.uint8)
    wr[..., 0] = np.where(wm, np.clip(B_ * 18 + 1, 1, 255), 0)
    wr[..., 1] = np.where(wm, np.clip(WF * 255, 0, 255), 0)
    wr[..., 2] = np.where(wm, np.clip(WF2 * 255, 0, 255), 0)
    if coarse:                                    # wielkie morze za mgłą: grubsza kwantyzacja faz fal – mniejsze pliki
        wr[..., 1:] = np.where(wm[..., None], wr[..., 1:] // 4 * 4 + 2, 0)
    wq = np.where(wm, np.clip((Q + 4) * 20, 0, 255), 0).astype(np.uint8)
    Image.fromarray(wr).save(d / f'water_a{sfx}.png', optimize=True)
    Image.fromarray(wq).save(d / f'water_b{sfx}.png', optimize=True)


def save_layers(d, R, img, kind, dep, H, pu_l, pv_l, Mg, no_occ=None, pick=None, sfx='', overlap=False):
    """pu_l/pv_l – indeksy tablic (H, no_occ) dla pikseli; pick – (u, v) lokalne do mapy wyboru (domyślnie te same)"""
    """ground.webp (teren pod wszystkim), bands.webp (pasma głębi: ściany, klify, dachy), pick.png (piksel → teksel)."""
    HSd, Wd = kind.shape
    wm = kind == TR.WATER
    land = (kind >= 0) & ~wm
    base_rgba = np.zeros((HSd, Wd, 4), np.uint8)
    base_rgba[..., :3] = np.clip(img, 0, 255)
    base_rgba[..., 3] = np.where(land, 255, 0)
    Image.fromarray(base_rgba).save(d / f'ground{sfx}.webp', lossless=True, quality=75, method=4)   # method 6 – 25× wolniej, a plik mniejszy o 5%
    raised = H > ndi.minimum_filter(H, size=129)
    occ = land & ((kind == TR.CLIFF_KIND) | raised[pv_l, pu_l])
    if no_occ is not None:
        occ &= ~no_occ[pv_l, pu_l]          # np. teren pod mostem – nie może zasłaniać pomostu
    band = np.where(occ, dep // (2 * BW), -1)
    pieces = []
    CH = 256
    for b in np.unique(band[band >= 0]):
        # zakładka 1 px na sąsiednie pasmo i kolumnę: przy ułamkowym oddaleniu widoku między kawałkami nie zostają szczeliny
        m = ndi.binary_dilation(band == b, structure=np.ones((3, 3))) & occ if overlap else band == b
        ys_, xs_ = np.nonzero(m)
        for cx0 in range(int(xs_.min() // CH) * CH, int(xs_.max()) + 1, CH):
            sel = (xs_ >= cx0) & (xs_ < cx0 + CH + (1 if overlap else 0))
            if not sel.any():
                continue
            y0, y1 = ys_[sel].min(), ys_[sel].max() + 1
            x0, x1 = xs_[sel].min(), xs_[sel].max() + 1
            tile = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
            tile[..., :3] = np.clip(img[y0:y1, x0:x1], 0, 255)
            tile[..., 3] = np.where(m[y0:y1, x0:x1], 255, 0)
            pieces.append((int(b), x0, y0, tile))
    AW = 4096                  # szeroki atlas: wysokość poniżej 4096 (limit tekstur na słabszych GPU)
    x = y = rowh = 0
    placed_b = []
    for (b, x0, y0, t) in sorted(pieces, key=lambda p: -p[3].shape[0]):
        h_, w_ = t.shape[:2]
        if x + w_ + 1 > AW:
            x, y, rowh = 0, y + rowh + 1, 0
        placed_b.append((b, x0, y0, x, y, t))
        x += w_ + 1
        rowh = max(rowh, h_)
    AH = max(1, y + rowh + 1)
    atl = np.zeros((AH, AW, 4), np.uint8)
    bands = []
    for (b, x0, y0, ax, ay, t) in placed_b:
        atl[ay:ay + t.shape[0], ax:ax + t.shape[1]] = t
        bands.append(dict(z=int(b) * BW - 2 * Mg, x=int(x0), y=int(y0), ax=int(ax), ay=int(ay), w=int(t.shape[1]), h=int(t.shape[0])))
    Image.fromarray(atl).save(d / f'bands{sfx}.webp', lossless=True, quality=75, method=4)   # method 6 – 25× wolniej, a plik mniejszy o 5%

    # ---- mapa wyboru (piksel → teksel lokalny + OFF) i siatka chodzenia
    pk = np.full((HSd, Wd), 0xFFFFFF, np.int64)
    ok = (R['pu'] > -90000) & (kind >= 0)
    ku, kv = pick if pick is not None else (pu_l, pv_l)
    pk[ok] = (ku[ok].astype(np.int64) << 11) | kv[ok]
    Image.fromarray(np.dstack([(pk >> 16) & 255, (pk >> 8) & 255, pk & 255]).astype(np.uint8)).save(d / f'pick{sfx}.png', optimize=True)
    return bands, AW, AH


# ------------------------------------------------------------------ komórka
def peak_caps(Pg, Qg, Ug, Vg, Br, r, world=None):
    """Najwyższe góry za krańcem lądu w danym obrocie widoku: (1) szczyt mieści się w obrazie komórki-właściciela
    (głębokość punktu w jej widoku + zapas – jak _hcap w north.py), (2) góra przed światem (bliżej kamery) nie zasłania
    bohatera: wierzch nie wyżej niż stopy na najniższym (na ekranie) punkcie świata za nią w tej samej kolumnie ±24 px."""
    lu, lv = Ug - np.floor(Ug / C) * C, Vg - np.floor(Vg / C) * C
    a, b = [(lu, lv), (lv, C - 1 - lu), (C - 1 - lu, C - 1 - lv), (C - 1 - lv, lu)][r % 4]
    cap = (a + b) / 2 + M + MAXH - 16 - 24 * np.floor(vnoise(Ug, Vg, 60, 75) * 5)     # poszarpana grań przy górze obrazu
    S0 = (Pg + Qg).astype(np.float64)
    occ = np.full(Pg.shape, np.inf)
    rects = []
    for (u0, v0, u1, v1) in world or WORLD_RECTS:
        (pa, qa), (pb, qb) = rot_pt(u0, v0, r), rot_pt(u1 - 1, v1 - 1, r)
        rects.append((min(pa, pb), max(pa, pb), min(qa, qb), max(qa, qb)))
    # kolumny obok: im dalej w bok od świata na ekranie, tym wyżej (łagodne zbocze zamiast pionowej ściany)
    for o in range(-OCC_SIDE, OCC_SIDE + 1, 24):
        c = (Pg - Qg + o).astype(np.float64)
        Sw = np.full(Pg.shape, -np.inf)
        for (p0, p1, q0, q1) in rects:
            qmin = np.maximum(q0, p0 - c)
            qtop = np.minimum(np.minimum(q1, p1 - c), np.floor((S0 - c) / 2) - 1)
            Sw = np.where(qtop >= qmin, np.maximum(Sw, 2 * qtop + c), Sw)
        pen = max(0, abs(o) - 24) * OCC_SLOPE
        occ = np.minimum(occ, np.where(np.isfinite(Sw), Br + np.maximum(0, OCC_K * (S0 - Sw) / 2 - 8) + pen, np.inf))
    return np.minimum(cap, occ)


def gen_cell(ci, cj, sizes):
    name, biome = ALL_CELLS[(ci, cj)]
    ou, ov = ci * C, cj * C                       # początek komórki w globalnych
    iv, iu = np.mgrid[0:N, 0:N]
    gu = (ou - M + iu).astype(np.float32)
    gv = (ov - M + iv).astype(np.float32)
    bo = {}
    H, MAT, buildings = layout(gu, gv, base_out=bo)
    B, ob = bo['B'], bo['ob']
    # poza grupą komórek (za barierą mgły, np. Riverbank widziany z Fog Bank i odwrotnie) – gładkie morze: skały i wysepki
    # sąsiada wystawałyby ponad mgłę (pasma głębi są nad warstwą mgły)
    og = ~in_group(gu, gv, ci, cj) & (in_world(gu, gv) | sea_beyond(gu, gv)) & ~ob
    if (ci, cj) in DESERT_FRAMES:                         # ramy pustyni widzą morze i ląd za mgłą
        og = np.zeros(H.shape, bool)
    H[og] = SEA_H
    MAT[og] = TR.WATER
    gui, gvi = gu.astype(np.int64), gv.astype(np.int64)
    # paleta trawy: komórka z poszarpaną granicą (szum), żeby nie było prostej linii
    jit = (vnoise(gu, gv, 30, 13) - 0.5) * 90
    pc = np.clip(((gu + jit) // C).astype(int), G0, G1 - 1)
    pr = np.clip(((gv - jit) // C).astype(int), G0, G1 - 1)
    gpid = np.zeros((N, N), np.int8)
    for (i, j), (_, bn) in CELLS.items():
        gpid[(pc == i) & (pr == j)] = BIOMES[bn]['pal']

    # obiekty
    free_mat = ((MAT == TR.GRASS) | (MAT == TR.DIRT)) & (road_dist(gu, gv) > 20) & ~bo['mpath']    # ziemna droga – bez krzaków i kamieni
    Hpad = ndi.minimum_filter(H, 9) == ndi.maximum_filter(H, 9)
    clear = ndi.distance_transform_edt(free_mat & Hpad)
    placed = []
    for (kind, idx, u, v) in props_in(ou - M + 4, ov - M + 4, ou + C + M - 4, ov + C + M - 4):
        lu, lv = int(u - ou + M), int(v - ov + M)
        if not bool(in_world(u, v)):                     # za krańcem lądu – wysokość gór zależy od obrotu widoku
            continue
        need = 14 if kind == 'tree' else 8 if kind == 'bush' else 6
        if clear[lv, lu] < need:
            continue
        if kind == 'tree' and (abs(u - CTR) < 60 or abs(v - CTR) < 60 or float(trail_dist(np.array([u]), np.array([v]))[0]) < 50):
            continue
        if kind == 'tree' and C - 70 < u < 2 * C + 70 and C - 70 < v < 2 * C + 70:      # korony nie wchodzą na mur
            continue
        if in_cemetery(u, v, 40):
            continue
        if SEA and v > river_v(u) - 44 - 50:                 # morze i pas plaży: bez drzew, krzewów i kamieni
            continue
        if abs(v - float(stream_v(np.array([u]))[0])) < STREAM_HALF + 26:   # strumień i jego brzegi
            continue
        # przy mostach bez drzew, krzewów i kamieni – korony zasłaniały pomost (w każdym obrocie widoku)
        if any(abs(u - bu) < (150 if kind == 'tree' else 90) and abs(v - float(stream_v(np.array([bu]))[0])) < STREAM_HALF + (170 if kind == 'tree' else 100)
               for (bu, _) in STREAM_BRIDGES):
            continue
        placed.append((kind, idx, u, v, lu, lv))
    # góry północy: na tarasach skalnych (inny materiał niż trawa) – wystarczy płaski kawałek; pajęczyny przy ścianach
    for (kind, idx, u, v) in north_props_in(ou - M + 4, ov - M + 4, ou + C + M - 4, ov + C + M - 4):
        lu, lv = int(u - ou + M), int(v - ov + M)
        if kind in ('deadtree', 'skull', 'rock') and (not Hpad[lv, lu] or bo['mpath'][lv, lu]):
            continue
        if any(abs(u - p_[2]) < 18 and abs(v - p_[3]) < 18 for p_ in placed):
            continue
        placed.append((kind, idx, u, v, lu, lv))
    # pustynia: kaktusy, uschłe drzewa, skały, kości, palmy w oazie
    for (kind, idx, u, v) in DE.props_in(ou - M + 4, ov - M + 4, ou + C + M - 4, ov + C + M - 4) if cj >= 7 else []:
        lu, lv = int(u - ou + M), int(v - ov + M)
        q = 3 if kind in ('drybush', 'skull', 'bush') else 6
        w_ = H[lv - q:lv + q + 1, lu - q:lu + q + 1], MAT[lv - q:lv + q + 1, lu - q:lu + q + 1]
        if ob[lv, lu] or not np.isin(w_[1], (TR.SAND, TR.GRASS)).all() or int(w_[0].max()) - int(w_[0].min()) > 9:
            continue
        placed.append((kind, idx, u, v, lu, lv))
    # wysepki na morzu: kilka krzewów i kamieni (bez drzew – za blisko wody)
    for f in SEA_FEATURES:
        fu, fv, fR, fk, _, fsd = f
        if fk != 'island' or not (ou - M - fR < fu < ou + C + M + fR and ov - M - fR < fv < ov + C + M + fR):
            continue
        for i in range(14):
            a_ = hsh(fsd % 100003, i, 301) * 2 * np.pi
            r_ = fR * (0.12 + 0.45 * float(hsh(fsd % 100003, i, 302)))
            u, v = fu + np.cos(a_) * r_, fv + np.sin(a_) * r_
            lu, lv = int(u - ou + M), int(v - ov + M)
            if not (4 <= lu < N - 4 and 4 <= lv < N - 4) or H[lv, lu] != BASE or MAT[lv, lu] not in (TR.GRASS, TR.DIRT):
                continue
            if any(np.hypot(u - p_[2], v - p_[3]) < 22 for p_ in placed):
                continue
            pk = float(hsh(fsd % 100003, i, 303))
            if pk < 0.55:
                placed.append(('bush', int(pk / 0.55 * len(BUSH_VARIANTS)) % len(BUSH_VARIANTS), float(u), float(v), lu, lv))
            elif pk < 0.8:
                placed.append(('rock', int((pk - 0.55) / 0.25 * 4), float(u), float(v), lu, lv))
    # skrzynia przy sklepie
    shop = next(b for b in buildings if b['tag'] == 'shop')
    shop_door = (shop['u1'] + 16, (shop['v0'] + shop['v1']) / 2)        # portal przed drzwiami (+u)
    chest_uv = (shop['u1'] + 14, shop['v0'] - 6)
    tav = next(b for b in buildings if b['tag'] == 'tavern')
    tav_door = ((tav['u0'] + tav['u1']) / 2, tav['v1'] + 16)          # portal przed drzwiami (+v)

    # ---- obiekty: opisy w układzie świata; rzut na ekran osobno dla każdego widoku
    rr = np.random.default_rng((ci * 7 + cj) % 2 ** 32)
    specs = []
    def add(k, s_, u, v, h=None, dz=0, ph=None, sh=None, zfront=None):
        specs.append(dict(k=k, s=s_, u=float(u), v=float(v), h=h, dz=dz, ph=ph, sh=sh, zfront=zfront))
    for (kd_, idx, u, v, lu, lv) in placed:
        if kd_ == 'tree' and hsh(u, v, 950) < PACK_TREE_SHARE:
            kind_ = PACK_TREES[int(hsh(u, v, 951) * 3) % 3]
            side0 = int(hsh(u, v, 952) * 4)
            R_ = 30 if kind_ == 'sosna' else 34 if kind_ == 'dab' else 24
            add('prop', lambda r, kind_=kind_, side0=side0: [f'ptree_{kind_}_{(side0 + r) % 4 + 1}'], u, v,
                sh=(R_ * 0.55, 0, R_ * 1.15, R_ * 0.42, 0.62))
        elif kd_ == 'tree':
            R_ = TREE_VARIANTS[idx][0]
            add('tree', [f'tree{idx}_t', f'tree{idx}_c'], u, v, ph=round(float(rr.random() * 6.28), 3), sh=(R_ * 0.55, 0, R_ * 1.15, R_ * 0.42, 0.62))
        elif kd_ == 'bush':
            R_ = BUSH_VARIANTS[idx][0]
            add('bush', [f'bush{idx}'], u, v, ph=round(float(rr.random() * 6.28), 3), sh=(R_ * 0.4, 1, R_, R_ * 0.4, 0.65))
        elif kd_ == 'deadtree':
            add('prop', [f'deadtree{idx}'], u, v, sh=(9, 0, 22, 8, 0.5))
        elif kd_ in ('cactus', 'palm'):
            add('prop', [f'{kd_}{idx}'], u, v, sh=(6, 0, 15, 6, 0.6) if kd_ == 'cactus' else (12, 0, 30, 11, 0.62))
        elif kd_ in ('skull', 'web', 'ribs', 'drybush', 'drock'):
            add('prop', [f'{kd_}{idx}'], u, v)
        else:
            add('prop', [f'rock{idx}'], u, v)
    if in_cemetery(np.array([ou - M, ou + C + M]), np.array([ov - M, ov + C + M]), 0).any() or (ci == -1 and cj in (2, 3)):
        for (kd_, u, v, side0) in cemetery_plan():
            if kd_ == 'stone' or not (ou - M + 8 <= u < ou + C + M - 8 and ov - M + 8 <= v < ov + C + M - 8):
                continue
            if kd_ in ('plot_u', 'plot_v', 'brama'):
                s0 = 0 if kd_ == 'plot_u' else 1
                nm_ = 'brama_open' if kd_ == 'brama' else 'ogrodzenie'
                add('prop', lambda r, nm_=nm_, s0=s0: [f'cem_{nm_}_{(s0 + r) % 4 + 1}'], u, v)
            elif kd_ == 'sciezka':                                     # płaska – zawsze pod postaciami i obiektami
                add('prop', lambda r: [f'cem_sciezka_{r % 4 + 1}'], u, v, dz=-300)
            elif kd_ == 'latarnia':
                add('anim', lambda r, side0=side0: [f'cemlamp{(side0 + r) % 4 + 1}_0'], u, v)
            elif kd_ == 'swiece':
                add('anim', lambda r, side0=side0: [f'candles{(side0 + r) % 4 + 1}_0'], u, v)
            else:
                add('prop', lambda r, nm_=CEM_PROPS[kd_], side0=side0: [f'cem_{nm_}_{(side0 + r) % 4 + 1}'], u, v)
        if ou - M - 80 <= CRYPT_C[0] < ou + C + M + 80 and ov - M - 80 <= CRYPT_C[1] < ov + C + M + 80:
            # widok paczki krypty k ma drzwi w kierunku R^(k−1)(+q); drzwi na +u (świat) → przy r = 0 widok 4, maleje z r
            add('prop', lambda r: [f'crypt_{CRY.index(3, r)}'], *CRYPT_C, h=BASE)
    for (bu, kind) in STREAM_BRIDGES:
        bv = float(stream_v(np.array([bu]))[0])
        if ou - M <= bu < ou + C + M and ov - M <= bv < ov + C + M:
            add('bridge', lambda r, kind=kind: [f'{kind}_{(r + 1) % 4 + 1}'], bu, bv, h=STREAM_H, dz=-60)   # w poprzek strumienia (widoki 2/4 – wzdłuż v)
    if (ci, cj) == (1, 1):
        for (u, v) in town_lamps():
            add('lamp', ['lamp'], u, v, sh=(2, 0, 7, 3, 0.7))
        for i, (u, v) in enumerate(town_flowers()):
            add('bush', [f'flowers{i % 4}'], u, v, ph=round(float(rr.random() * 6.28), 3))
        add('stash', ['chest'], *STASH, sh=(4, 0, 17, 5, 0.6))
        # gruz pod wyszczerbionym murem
        a0_, a1_ = TOWN_WALL
        for (wi, p_, L, side) in wall_damage():
            wpos, ax = ((a0_, 'u'), (a1_, 'u'), (a0_, 'v'), (a1_, 'v'))[wi]
            out_dir = -1 if wpos == a0_ else 1
            for k in range(2):
                acr = wpos + out_dir * side * (WALL_W + 7 + 5 * k)
                alg = p_ + (k - 0.5) * L * 0.5
                u_, v_ = (acr, alg) if ax == 'u' else (alg, acr)
                add('prop', [f'rock{int(hsh(u_, v_, 812) * 3)}'], u_, v_)
        for ((u, v), k, ax_) in STALLS:
            face = {'u': (0, 1), 'v': (1, 0), '-u': (0, -1), '-v': (-1, 0)}[ax_]   # strona klientów w świecie
            def stall_name(r, k=k, face=face):
                f = rot_vec(*face, r)
                g_ = [rot_vec(0, 1, g) for g in range(4)].index(f)
                return [f'stall{k}_g{g_}']
            add('prop', stall_name, u, v, sh=(6, 2, 26, 9, 0.6))
        for i, (u, v) in enumerate(PLANTERS + CHURCH_PLANTERS):
            add('prop', [f'planter{i % 4}'], u, v)
        beds_, bushes_ = church_garden()
        for i, (u, v) in enumerate(beds_):
            add('bush', [f'flowers{(i * 3 + 1) % 4}'], u, v, ph=round(float(rr.random() * 6.28), 3))
        for i, (u, v) in enumerate(bushes_):
            R_ = BUSH_VARIANTS[i % 4][0]
            add('bush', [f'bush{i % 4}'], u, v, ph=round(float(rr.random() * 6.28), 3), sh=(R_ * 0.4, 1, R_, R_ * 0.4, 0.65))
        for (bu, bv, ax_) in BENCHES:
            def bench_name(r, ax_=ax_):
                d_ = rot_vec(*((1, 0) if ax_ == 'u' else (0, 1)), r)
                return ['bench_r0' if d_[1] == 0 else 'bench_r1']
            add('prop', bench_name, CTR + bu, CTR + bv, sh=(5, 2, 22, 7, 0.5))
        # sznury z lampionami (sklep – karczma – katedra): odcinki zaczepione we wsporniku A, głębia – środek odcinka
        strs_ = lanterns.strings(BASE)
        for (si, k, r_, dz_, nm_) in lanterns.build(rot_pt, BASE)[1]:
            A3 = strs_[si][0]
            add('lstring', lambda r, r_=r_, nm_=nm_: [nm_] if r == r_ else None, A3[0], A3[1], h=A3[2], dz=dz_)
        for i, (u, v, h) in enumerate(town_flags()):
            add('flag', [f'flag{i % 3}_0'], u, v, h=h, dz=4, ph=round(float(rr.random()), 3))
        # szyldy tylko gdy ich ściana jest widoczna (zwrócona do +p albo +q)
        def sign(names):
            def f(r, wall):
                n = rot_vec(*wall, r)
                return [names[0]] if n == (1, 0) else [names[1]] if n == (0, 1) else None
            return f
        # okienka w murze i pochodnie przy bramach – tylko na licach zwróconych do widza
        def face_spr(n, names):
            def f(r, n=n):
                m = rot_vec(*n, r)
                return [names[0]] if m == (1, 0) else [names[1]] if m == (0, 1) else None
            return f
        for (u, v, n) in wall_windows():
            add('prop', face_spr(n, ('wwin_v', 'wwin_u')), u, v, h=BASE + 58, dz=2)
        for (u, v, n) in gate_torches():
            add('torch', face_spr(n, ('torch0', 'torch0')), u, v, h=BASE + 78, dz=3)
        for (u, v, n) in wall_walk_torches():                            # pochodnie na chodniku muru
            add('torch', face_spr(n, ('torch0', 'torch0')), u, v, h=BASE + WALL_H + 4, dz=3)
        for (u0_, u1_, v0_, v1_) in gate_decks():                         # pomosty nad bramami (z = najbliższy narożnik)
            alu = (u1_ - u0_) > (v1_ - v0_)
            add('prop', lambda r, alu=alu: ['gdeck_p' if rot_vec(*((1, 0) if alu else (0, 1)), r)[0] != 0 else 'gdeck_q'],
                (u0_ + u1_) / 2, (v0_ + v1_) / 2, h=BASE + GATE_TH, dz=GATE + 6 + DECK_HW)
        tsign = sign(('tavernsign', 'tavernsign_m'))
        add('prop', lambda r: tsign(r, (0, 1)), (tav['u0'] + tav['u1']) / 2 + 20, tav['v1'] + 2, h=BASE + DOOR_H + 10, dz=2)
        ridge = tav['eave'] + int((tav['v1'] - tav['v0']) / 2 * tav.get('pitch', 0.8))
        cu_, cv_ = tav['u1'] - 18, (tav['v0'] + tav['v1']) / 2
        add('prop', ['chimney'], cu_, cv_, h=ridge - 6, zfront=(tav, 4))
        add('smoke', [], cu_, cv_, h=ridge + 24, zfront=(tav, 5))
        for b_ in buildings:
            ch = house_chimney(b_)
            if ch and hsh(b_['u0'], b_['v0'], 402) > 0.4:             # z części kominów leci dym
                add('smoke', [], (ch[0] + ch[1]) / 2, (ch[2] + ch[3]) / 2, h=ch[4] + 2, zfront=(b_, 5))
        ssign = sign(('shopsign', 'shopsign_m'))
        add('prop', lambda r: ssign(r, (1, 0)), shop['u1'] + 2, (shop['v0'] + shop['v1']) / 2 - 18, h=BASE + DOOR_H + 8, dz=2)

    under_bridge = (np.abs(gu - CTR) < BR_HALF_W + 14) & (gv > BRIDGE['v0'] - 6) & (gv < BRIDGE['v1'] + 6) & (not SEA)
    # pod mostami nad strumieniem i obok nich teren (brzegi koryta) nie zasłania pomostu – sprite wystaje poza pomost
    for (bu_, kd_) in STREAM_BRIDGES:
        bv_ = float(stream_v(np.array([bu_]))[0])
        under_bridge |= (np.abs(gu - bu_) < SB_HW[kd_] + 30) & (np.abs(gv - bv_) < SB_HALF[kd_] + 24)
    bcx, bcy = int(((BRIDGE['u0'] + BRIDGE['u1']) / 2) // C), int(((BRIDGE['v0'] + BRIDGE['v1']) / 2) // C)
    d = OUT / f'c{ci}{cj}'
    d.mkdir(parents=True, exist_ok=True)
    total_bands = 0
    for r in ROTS:
        # początek komórki w układzie widoku i indeksy tablic świata dla każdego piksela-teksela widoku
        (pa, qa), (pb, qb) = rot_pt(ou, ov, r), rot_pt(ou + C - 1, ov + C - 1, r)
        op, oq = min(pa, pb), min(qa, qb)
        Pg = (op - M + iu).astype(np.int64)
        Qg = (oq - M + iv).astype(np.int64)
        Ug, Vg = rot_pt(Pg, Qg, (4 - r) % 4)
        IU, IV = (Ug - ou + M).astype(np.int64), (Vg - ov + M).astype(np.int64)
        Hr, MATr, gpr = H[IV, IU], MAT[IV, IU], gpid[IV, IU]
        obr = ob[IV, IU]
        if obr.any():                                    # góry za krańcem lądu: niższe tam, gdzie zasłoniłyby grę
            Br = B[IV, IU]
            capr = peak_caps(Pg[obr], Qg[obr], Ug[obr], Vg[obr], Br[obr], r, [DE.RECT, DE.SEA_RECT] if cj >= 7 else None)
            hb = Br[obr]
            hq = hb + 24 * np.floor(np.maximum(0, capr - hb) / 24).astype(np.int32)
            if cj >= 7:                                  # pustynia: wielkie pionowe bloki z wąskimi półkami zamiast drobnych schodków
                blk = 168
                sh_ = (vnoise(Ug[obr], Vg[obr], 52, 78) * 0.7 + vnoise(Ug[obr], Vg[obr], 15, 79) * 0.3) * blk
                hq = hb + np.maximum(0, np.floor((np.maximum(0, capr - hb) - sh_) / blk) * blk + sh_ * 0.35).astype(np.int32) // 12 * 12
                hq = np.where(capr - hb < sh_, hb, np.minimum(hq, np.maximum(hb, capr)).astype(np.int32))
            Hr = Hr.copy()
            Hr[obr] = np.minimum(Hr[obr], hq)
            if cj >= 7:                                  # bez cienkich, osobno stojących słupków skały
                up = np.where(obr, Hr - Br, 0)
                Hr = np.where(obr, Br + np.minimum(up, ndi.grey_opening(up, size=(44, 44))), Hr)
        R = TR.render(Pg, Qg, Hr, MATr, [rot_building(b, r) for b in buildings], PALS, W, HS, X0, Y0, seed=ci * 3 + cj, gpid=gpr, sandy=(Vg >= DE.V0) if cj >= 7 else None)
        img, dep, kind = R['img'], R['dep'], R['kind']
        # poza światem: przezroczyście (w grze widać tam niebo)

        def ground_shadow(x, y, rx, ry, k=0.6, dx=0.0):
            x0, x1 = int(max(0, x + dx - rx - 2)), int(min(W, x + dx + rx + 3))
            y0, y1 = int(max(0, y - ry - 2)), int(min(HS, y + ry + 3))
            if x1 <= x0 or y1 <= y0:
                return
            yy, xx = np.mgrid[y0:y1, x0:x1]
            e = ((xx - x - dx) / rx) ** 2 + ((yy - y) / ry) ** 2 + K.BAYER[yy % 4, xx % 4] * 0.25
            kd = kind[y0:y1, x0:x1]
            m = (e < 1) & (kd >= 0) & (kd != TR.CLIFF_KIND) & (kd != TR.WATER)
            sub = img[y0:y1, x0:x1]
            sub[m] = sub[m] * k * np.array([0.85, 0.95, 1.15])

        def loc(u, v):
            P_, Q_ = rot_pt(u, v, r)
            return P_ - op + M, Q_ - oq + M

        ents = []
        for sp in specs:
            names = sp['s'](r) if callable(sp['s']) else sp['s']
            if names is None:
                continue
            lp, lq = loc(sp['u'], sp['v'])
            h = sp['h']
            if h is None:
                h = int(H[int(np.clip(sp['v'] - ov + M, 0, N - 1)), int(np.clip(sp['u'] - ou + M, 0, N - 1))])
            x, y = int(lp - lq + X0), int((lp + lq) // 2 - h + Y0)
            if sp['zfront'] is not None:                                   # przed dachem budynku (najbliższy narożnik)
                b_, off = sp['zfront']
                z = int(max(sum(loc(cu2, cv2)) for cu2 in (b_['u0'], b_['u1']) for cv2 in (b_['v0'], b_['v1'])) - 2 * M) + off
            else:
                z = int(lp + lq - 2 * M) + sp['dz']
            if sp['sh']:
                dx_, dy_, rx_, ry_, k_ = sp['sh']
                ground_shadow(x, y + dy_, rx_, ry_, k_, dx=dx_)
            e = dict(k=sp['k'], s=names, x=x, y=y, z=z)
            if sp['ph'] is not None:
                e['ph'] = sp['ph']
            ents.append(e)
        if (ci, cj) == (bcx, bcy) and not SEA:
            (pa, qa), (pb, qb) = loc(BRIDGE['u0'], BRIDGE['v0']), loc(BRIDGE['u1'] - 1, BRIDGE['v1'] - 1)
            lp, lq = min(pa, pb), min(qa, qb)
            ents.append(dict(k='bridge', s=['bridge_t' if r % 2 else 'bridge'], x=int(lp - lq + X0), y=int((lp + lq) // 2 - BR_H + Y0), z=int(lp + lq - 2 * M) - 8))

        # piksel → indeks tablic widoku (woda, pasma) i lokalne (u, v) świata (mapa wyboru – gra liczy w układzie świata)
        ip_l = np.clip(R['pu'] - (op - M), 0, N - 1)
        iq_l = np.clip(R['pv'] - (oq - M), 0, N - 1)
        Uw, Vw = rot_pt(R['pu'], R['pv'], (4 - r) % 4)
        pick_u = np.clip(Uw - ou + M, 0, N - 1); pick_v = np.clip(Vw - ov + M, 0, N - 1)
        sfx = '' if r == 0 else f'_r{r}'
        save_water(d, R, kind, ip_l, iq_l, sfx, coarse=cj >= 5)
        # góry za krańcem lądu bez pasm głębi (przed światem przycięte poniżej stóp, za nim leżą za wszystkim) – tylko teren
        bands, AW, AH = save_layers(d, R, img, kind, dep, Hr, ip_l, iq_l, M, no_occ=(under_bridge | ob)[IV, IU], pick=(pick_u, pick_v), sfx=sfx)
        total_bands += len(bands)
        NC_ = N // CELLW
        meta = dict(cx=ci, cy=cj, name=name, biome=biome, W=W, H=HS, X0=X0, Y0=Y0 + M, OFF=M, N=N, CELL=CELLW, NC=NC_,
                    size=C, rot=r, bands=bands, ents=ents)
        decks_ = stream_bridge_decks(ou, ov, M)
        if decks_:
            meta['decks'] = decks_
        if (ci, cj) == (1, 1):                                         # pomosty nad bramami: osobna warstwa chodzenia
            meta['decks'] = decks_ + [[u0_ - ou, u1_ - ou, v0_ - ov + (4 if u1_ - u0_ > v1_ - v0_ else 0), v1_ - ov - (4 if u1_ - u0_ > v1_ - v0_ else 0), BASE + GATE_TH]
                             if u1_ - u0_ > v1_ - v0_ else [u0_ - ou + 4, u1_ - ou - 4, v0_ - ov, v1_ - ov, BASE + GATE_TH]
                             for (u0_, u1_, v0_, v1_) in gate_decks()]
        json.dump(meta, open(d / f'meta{sfx}.json', 'w'), separators=(',', ':'))
        if r == 0:
            (ROOT / 'build_tmp').mkdir(exist_ok=True)
            Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(ROOT / 'build_tmp' / f'preview_c{ci}{cj}.png')
        else:
            Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(ROOT / 'build_tmp' / f'preview_c{ci}{cj}_r{r}.png')

    NC = N // CELLW
    Hc = H[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    Mc = MAT[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    Gc = gu[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC], gv[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    walk = np.isin(Mc, TR.WALKABLE) & (Hc < BASE + 60)
    walk |= (Mc == TR.SAND) & ~ob[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]           # wydmy i wzgórza pustyni
    walk |= bo['mwalk'][CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC] & np.isin(Mc, TR.WALKABLE + [TR.STONE])   # góry
    walk |= town_wall(*Gc)[1]                                                     # chodnik na murze i schody
    walk &= in_group(Gc[0], Gc[1], ci, cj)                 # bariera mgły: poza swoją grupą komórek nie da się wejść
    walk &= (Gc[1] > north_cliff_v(Gc[0]) + 4) | NO.walk_ok(*Gc)           # płaskowyż nad klifem – niedostępny (poza wąwozem)
    walk &= ~NO.face_block(*Gc)                                              # ściana z kamienną twarzą w Przesmyku
    for (kd_, idx, u, v, lu, lv) in placed:
        if kd_ in ('skull', 'web', 'bush', 'drybush'):               # czaszki, pajęczyny i małe krzaki nie zagradzają drogi (postać i katapulta przechodzą)
            continue
        r = 2 if kd_ == 'tree' else 1
        cic, cjc = lu // CELLW, lv // CELLW
        walk[max(0, cjc - r):cjc + r + 1, max(0, cic - r):cic + r + 1] = False
    if ci == -1 and cj in (2, 3):
        def block(u0_, u1_, v0_, v1_):
            a_, b_ = int((u0_ - ou + M) // CELLW), int((u1_ - ou + M) // CELLW)
            c_, d_ = int((v0_ - ov + M) // CELLW), int((v1_ - ov + M) // CELLW)
            if b_ < 0 or d_ < 0:
                return
            walk[max(0, c_):d_ + 1, max(0, a_):b_ + 1] = False
        for (kd_, u, v, _) in cemetery_plan():
            if kd_ == 'plot_u':
                block(u - 25, u + 25, v - 5, v + 5)
            elif kd_ == 'plot_v':
                block(u - 5, u + 5, v - 25, v + 25)
            elif kd_ == 'brama':                                       # słupki bramy, środek przechodni
                block(u - 6, u + 6, v - 34, v - 18); block(u - 6, u + 6, v + 18, v + 34)
            elif kd_ in ('latarnia', 'swiece'):
                block(u - 5, u + 5, v - 5, v + 5)
            elif kd_ in ('grob', 'krzyz', 'nagrobek'):
                block(u - 12, u + 12, v - 9, v + 9)
        for (a0_, a1_, b0_, b1_) in CRYPT_BLOCK:                       # sala i wieża krypty
            block(CRYPT_C[0] + a0_, CRYPT_C[0] + a1_, CRYPT_C[1] + b0_, CRYPT_C[1] + b1_)
    if (ci, cj) == (1, 1):
        for (u, v) in town_lamps() + town_flowers() + [STASH] + PLANTERS + [q[0] for q in STALLS]:
            cic, cjc = int((u - ou + M) // CELLW), int((v - ov + M) // CELLW)
            walk[cjc - 1:cjc + 2, cic - 1:cic + 2] = False
        cic, cjc = int((STASH[0] - ou + M) // CELLW), int((STASH[1] - ov + M) // CELLW)
        walk[cjc - 3:cjc + 4, cic - 4:cic + 4] = False
        for (u, v) in PLANTERS + CHURCH_PLANTERS + [q[0] for q in STALLS]:
            cic, cjc = int((u - ou + M) // CELLW), int((v - ov + M) // CELLW)
            walk[cjc - 4:cjc + 5, cic - 4:cic + 5] = False
        for (u, v) in sum(church_garden(), []):
            cic, cjc = int((u - ou + M) // CELLW), int((v - ov + M) // CELLW)
            walk[cjc - 2:cjc + 3, cic - 2:cic + 3] = False
        walk &= np.hypot(Gc[0] - CTR, Gc[1] - CTR) >= FOUNTAIN_R + 2      # misa fontanny
        for (bu, bv, ax_) in BENCHES:                                    # ława: 40 × 11 tekseli
            hu_, hv_ = (22, 7) if ax_ == 'u' else (7, 22)
            u0_, u1_ = int((CTR + bu - hu_ - ou + M) // CELLW), int((CTR + bu + hu_ - ou + M) // CELLW)
            v0_, v1_ = int((CTR + bv - hv_ - ov + M) // CELLW), int((CTR + bv + hv_ - ov + M) // CELLW)
            walk[v0_:v1_ + 1, u0_:u1_ + 1] = False
    # most: przechodni pomost nad wodą (wysokość pomostu)
    on_bridge = (np.abs(Gc[0] - CTR) < BR_HALF_W - 4) & (Gc[1] > BRIDGE['v0'] + 2) & (Gc[1] < BRIDGE['v1'] - 2) & (not SEA)
    # morze (i rzeka, która do niego uchodzi): można wejść i pływać – w siatce chodzenia wysokość 0 (wartość 1)
    swim = (Mc == TR.WATER) & (Hc == SEA_H) & in_group(Gc[0], Gc[1], ci, cj)
    if (ci, cj) not in ISOLATED:
        swim &= Gc[1] < SEA_END                              # dalej sama mgła
    walk |= swim
    walk |= on_bridge
    Hc = np.where(on_bridge, BR_H, Hc)
    # strumień: można wskoczyć i pływać (także pod mostami – pomosty to druga warstwa chodzenia `decks`);
    # pas wzdłuż boków mostów na lądzie zablokowany – na most wchodzi się tylko od końców
    stream_sw = (Mc == TR.WATER) & (Hc == STREAM_H)
    walk |= stream_sw
    walk &= ~(beside_stream_bridge(Gc[0], Gc[1]) & ~stream_sw)
    # usuń małe odcięte wysepki (np. wnętrza ruin)
    lab, nl = ndi.label(walk, structure=np.ones((3, 3)))
    if nl:
        sizes_ = ndi.sum(walk, lab, range(1, nl + 1))
        small = np.isin(lab, 1 + np.nonzero(sizes_ < 400)[0])
        walk &= ~small
    wg = np.where(walk, np.clip(Hc + 1, 1, 254), 0).astype(np.uint8)
    Image.fromarray(wg).save(d / 'walk.png')

    extra = {}
    if (ci, cj) == (1, 1):
        extra = dict(shop=[float(shop_door[0] - ou), float(shop_door[1] - ov)], spawn=[float(SPAWN[0] - ou), float(SPAWN[1] - ov)],
                     stash=[float(STASH[0] - ou), float(STASH[1] - ov)],
                     tavern=[float(tav_door[0] - ou), float(tav_door[1] - ov)],
                     guards=[dict(g, u=g['u'] - ou, v=g['v'] - ov) for g in town_guards()],
                     folk=[dict(t, u=t['u'] - ou, v=t['v'] - ov, face=list(t['face'])) for t in TOWNFOLK],
                     benches=[dict(u=float(CTR + bu - ou), v=float(CTR + bv - ov), axis=ax_) for (bu, bv, ax_) in BENCHES],
                     patrols=[dict(route=[[float(CTR + a - ou), float(CTR + b - ov)] for (a, b) in r_]) for r_ in PATROLS])
    sz = sum(os.path.getsize(d / f) for f in ['ground.webp', 'bands.webp', 'water_a.png', 'water_b.png', 'pick.png', 'walk.png', 'meta.json'])
    print(f'komórka {ci},{cj} {name}: 4 widoki, pasma {total_bands}, obiekty {len(specs)}, widok 0: {sz / 1e6:.1f} MB', flush=True)
    return (ci, cj), extra


# ------------------------------------------------------------------ wnętrze sklepu
RU, RV = 320, 256        # pokój 10×8 kafli
MI = 32                  # margines wokół pokoju
NI = max(RU, RV) + 2 * MI
SHOP_WALL = 170          # wysokość tylnych ścian sklepu (wystawa broni, wysokie regały)
HI_MAX = 190
RUG = (96, 262, 70, 206) # dywan (u0, u1, v0, v1)


def gen_interior():
    d = OUT / 'shop'
    d.mkdir(parents=True, exist_ok=True)
    iv, iu = np.mgrid[0:NI, 0:NI]
    u = (iu - MI).astype(np.int64); v = (iv - MI).astype(np.int64)
    H = np.full((NI, NI), BASE, np.int32)
    MAT = np.full((NI, NI), TR.WOOD, np.int8)
    room = (u >= 0) & (u < RU) & (v >= 0) & (v < RV)
    # ściany tylne (wysokie, z oknami) i przednie (niski cokół, żeby widzieć wnętrze)
    walls = [dict(u0=-10, u1=-1, v0=-10, v1=RV + 5, base=BASE, eave=BASE + SHOP_WALL, top=BASE + SHOP_WALL, roof='flat', walls='plaster',
                  door=None, wins_u=0, wins_v=0, winz=42),
             dict(u0=-10, u1=RU + 5, v0=-10, v1=-1, base=BASE, eave=BASE + SHOP_WALL, top=BASE + SHOP_WALL, roof='flat', walls='plaster',
                  door=None, wins_u=0, wins_v=0, winz=42)]
    for b in walls:
        m = (u >= b['u0']) & (u <= b['u1']) & (v >= b['v0']) & (v <= b['v1'])
        H[m] = b['top']; MAT[m] = TR.WALL
    front = ((u >= RU) & (u < RU + 6) & (v >= -10) & (v < RV + 6)) | ((v >= RV) & (v < RV + 6) & (u >= -10) & (u < RU + 6))
    H[front] = BASE + 8; MAT[front] = TR.WALL
    # lada (drewno) i regały
    COUNTER = (56, 72, 60, 200)        # lada: niska, kupiec stoi dość daleko za nią, żeby był cały widoczny
    m = (u >= COUNTER[0]) & (u <= COUNTER[1]) & (v >= COUNTER[2]) & (v <= COUNTER[3])
    H[m] = BASE + 20; MAT[m] = TR.WOOD
    W_, HS_ = 2 * NI, NI + HI_MAX + 8
    R = TR.render(u, v, H, MAT, walls, PALS, W_, HS_, NI, HI_MAX, seed=99)
    img, dep, kind = R['img'], R['dep'], R['kind']
    pu_l = np.clip(R['pu'] + MI, 0, NI - 1); pv_l = np.clip(R['pv'] + MI, 0, NI - 1)
    # poza pokojem: przezroczyste
    inside = (R['pu'] >= -10) & (R['pu'] < RU + 6) & (R['pv'] >= -10) & (R['pv'] < RV + 6)
    kind[~inside] = -1
    # ciepłe światło z okien (prosty gradient od tylnej ściany)
    lightf = np.clip(1.15 - (R['pu'] + R['pv']) / (RU + RV) * 0.45, 0.7, 1.15)
    img *= lightf[..., None] * np.array([1.0, 0.96, 0.88])
    # ozdobna podłoga: dywan z bordiurą i wzorem rombów na środku sali (piksele podłogi pod dywanem), parkiet w jodełkę obok
    pu_, pv_ = R['pu'].astype(np.float32), R['pv'].astype(np.float32)
    floor_px = (kind >= 0) & (pu_ >= 0) & (pv_ >= 0) & (pu_ < RU) & (pv_ < RV)
    rug = floor_px & (pu_ > RUG[0]) & (pu_ < RUG[1]) & (pv_ > RUG[2]) & (pv_ < RUG[3]) & (H[pv_l, pu_l] == BASE)
    du_ = np.minimum(pu_ - RUG[0], RUG[1] - pu_); dv_ = np.minimum(pv_ - RUG[2], RUG[3] - pv_); edge = np.minimum(du_, dv_)
    cu_, cv_ = (RUG[0] + RUG[1]) / 2, (RUG[2] + RUG[3]) / 2
    dia = (np.abs(pu_ - cu_) / 9 + np.abs(pv_ - cv_) / 9) % 4
    by = K.BAYER[np.arange(img.shape[0])[:, None] % 4, np.arange(img.shape[1])[None, :] % 4]
    col = np.where((edge < 3)[..., None], np.array([60, 30, 20.]),
          np.where((edge < 8)[..., None], np.array([214, 168, 70.]),
          np.where((edge < 10)[..., None], np.array([60, 30, 20.]),
          np.where((dia < 0.6)[..., None], np.array([226, 182, 86.]),
          np.where((dia < 1.6)[..., None], np.array([30, 52, 110.]), np.array([150, 34, 38.]))))))
    col = col * (0.92 + 0.16 * (by[..., None] - 0.47))
    img[rug] = col[rug] * lightf[rug][..., None]
    save_water(d, R, kind, pu_l, pv_l)
    # tylne ściany sklepu w terenie (pod wyposażeniem): wysokie regały przy ścianie nie są przycinane przez pasy ściany
    back_wall = (u < 0) | (v < 0)
    bands, AW, AH = save_layers(d, R, img, kind, dep, H, pu_l, pv_l, MI, no_occ=back_wall)
    NC = NI // CELLW
    Hc = H[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    uc = u[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]; vc = v[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    walk = (Hc == BASE) & (uc >= 4) & (uc < RU - 4) & (vc >= 4) & (vc < RV - 4) & (uc > COUNTER[1] + 6)
    walk &= vc > 24                                                       # regały przy tylnej ścianie
    for (cu, cv_, rr_) in [(296, 74, 14), (296, 112, 14), (296, 150, 14), (14, 236, 18), (14, 26, 18),
                           (30, 236, 16), (300, 36, 16), (110, 236, 16)]:
        walk &= np.hypot(uc - cu, vc - cv_) > rr_
    wg = np.where(walk, BASE + 1, 0).astype(np.uint8)
    Image.fromarray(wg).save(d / 'walk.png')
    def scr(lu, lv):
        return int(lu - lv + NI), int((lu + lv + 2 * MI) // 2 - BASE + HI_MAX)
    def scrh(lu, lv, h):
        return int(lu - lv + NI), int((lu + lv + 2 * MI) // 2 - h + HI_MAX)
    ents = []
    # regały przy tylnej ścianie v, manekiny ze zbrojami z przodu sali, skrzynie w rogach, akcesoria przy ścianie u
    for (cu, cv_, nm) in [(88, 0, 'shopshelf0'), (168, 0, 'shopshelf1'), (248, 0, 'shopshelf2'),
                          (296, 74, 'mannequin1'), (296, 112, 'mannequin2'), (296, 150, 'mannequin3'),
                          (9, 234, 'shopshelf_u0'), (9, 28, 'shopshelf_u1'),
                          (30, 236, 'crates0'), (300, 36, 'crates1'), (110, 236, 'crates2')]:
        x, y = scr(cu, cv_)
        ents.append(dict(k='prop', s=[nm], x=x, y=y, z=int(cu + cv_)))
    # okna na ścianie za sprzedawcą – od regału do regału (v 54–208)
    x, y = scrh(1, 131, BASE + 40)
    ents.append(dict(k='prop', s=['shopwindows'], x=x, y=y, z=1 + 131))
    # na ladzie: topór, miecz, hełm, kwiatek w doniczce (głębia – przedni brzeg lady, kupiec za ladą pod nimi)
    for (nm, cv_) in (('counter_axe', 78), ('counter_sword', 112), ('counter_helmet', 152), ('counter_flowers', 186)):
        x, y = scrh(64, cv_, BASE + 20)
        ents.append(dict(k='prop', s=[nm], x=x, y=y, z=COUNTER[1] + cv_ + 2))
    # pochodnie: na tylnej ścianie poza regałami (u 52–284); nad regałami przy oknach – bez pochodni
    for (cu, cv_, hh) in [(2, 28, 146), (2, 234, 146)]:
        x, y = scrh(cu, cv_, BASE + hh)
        ents.append(dict(k='torch', s=['torch0'], x=x, y=y, z=int(cu + cv_)))
    meta = dict(cx=-1, cy=-1, name='Shop', biome='interior', W=W_, H=HS_, X0=NI, Y0=HI_MAX + MI, OFF=MI, N=NI, CELL=CELLW, NC=NC,
                size=max(RU, RV), bands=bands, ents=ents)
    json.dump(meta, open(d / 'meta.json', 'w'), separators=(',', ':'))
    (ROOT / 'build_tmp').mkdir(exist_ok=True)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(ROOT / 'build_tmp' / 'preview_shop.png')
    print('wnętrze sklepu zapisane', flush=True)
    return dict(dir='shop', name='Shop', spawn=[262.0, 196.0], exit=[290.0, 222.0], npc=[22.0, 130.0], floor=BASE)


# ------------------------------------------------------------------ wnętrze karczmy „Pod Złotym Kuflem”
TU, TV = 448, 400        # sala 14×12,5 kafla (duże stoły)
NT = max(TU, TV) + 2 * MI
HT = 250                 # zapas wysokości obrazu (wyższe ściany i kominek)
TAV_TABLES = [(160, 110), (268, 110), (376, 112), (160, 210), (268, 210), (376, 210), (160, 310), (268, 310)]
HEARTH_U = 212           # środek kominka przy tylnej ścianie v
TAV_STAGE = (0, 86, 304, 398)      # scena z kotarami w kącie przy ścianie u (u0, u1, v0, v1), za barem – poza siatką chodzenia
# pochodnie (u, v, wysokość nad podłogą) – na obu ścianach, ponad meblami i obok ozdób
TAV_TORCHES = [(150, 0, 96), (300, 0, 96), (330, 0, 150), (430, 0, 160), (0, 40, 96), (0, 124, 124), (0, 206, 96), (0, 290, 96)]
TAV_CANDELABRA = [(98, 306), (130, 396), (436, 60)]   # stojące kandelabry
TAV_WALL = 228           # wysokość ścian sali (kominek, schody na antresolę i obrazy mieszczą się pod krawędzią)
TAV_BAR = (56, 84, 40, 270)        # bar (u0, u1, v0, v1) – karczmarz za nim (mniejsze u), przed nim hokery
TAV_BAR_Z = TAV_BAR[1] + TAV_BAR[2] - 4     # głębokość rysowania baru (przedni koniec lady) – hokery mają większą
TAV_STOOLS = [(94, 50 + 32 * k) for k in range(7)]
# krzesła wokół stołu: (du, dv, strona, w którą patrzy siedzący – do stołu)
TAV_CHAIRS = [(-13, -25, 'vp'), (13, -25, 'vp'), (-13, 25, 'vm'), (13, 25, 'vm'), (-34, 0, 'up'), (34, 0, 'um')]
CHAIR_FACE = {'up': (1, 0), 'um': (-1, 0), 'vp': (0, 1), 'vm': (0, -1)}


STRIDER = (376 + 13, 210 - 25)  # Strider na krześle 'vp' przy środkowym prawym stole – przodem do wejścia (drzwi od +v)
STRIDER_LIFT = 8                # klatki siedzenia paczki bez krzesła (tools/strider_nochair.py): siedzisko paczki ~8 px niżej niż krzesła karczmy
TAV_UP = (409.0, 12.0)     # portal na piętro na podeście u góry schodów, przy drzwiach (karczma)
# schody na piętro (sprite `stairs` z tavern2.stairs2: 14 stopni po 6 tekseli i 8 px, podest 26 tekseli) – przechodnie:
# wysokość w siatce chodzenia rośnie co stopień; pas między ścianą a balustradą
STAIRS_U0, STAIRS_RUN, STAIRS_RISE, STAIRS_N, STAIRS_LAND = 309, 6, 8, 14, 26
STAIRS_V = (4, 24)
TAV_BARRELS = [('barrels3', 74), ('barrels3b', 234)]   # niskie stosy beczek za barem (u = 14, przy ścianie)
TAV_STEP = (42, 152)       # podest karczmarza za barem (środek u, v) – krasnolud stoi wyżej i widać go zza lady
TAV_STEP_H = 10


def tavern_staff(bar_z, scv, stage_z):
    """karczmarka (trasa: za barem przy beczułkach → koniec baru → przejścia między stołami i z powrotem) i bard na scenie"""
    bu = TAV_BAR[1] + 26                          # przejście przed hokerami
    pts = [(40, 226, 3.0), (40, 284, 0), (bu, 284, 0), (bu, 260, 0), (214, 260, 2.0), (322, 260, 2.5), (322, 160, 2.0),
           (214, 160, 2.0), (bu, 160, 1.0), (bu, 260, 0), (bu, 284, 0), (40, 284, 0)]
    maid = dict(name='Hanka the Barmaid', pack='karczmarka', u=40.0, v=226.0, h=BASE, role='talk',
                route=dict(pts=[[float(a), float(b), c] for (a, b, c) in pts], speed=46.0),
                behind=dict(u=TAV_BAR[0], v1=TAV_BAR[3] + 4, z=bar_z),
                lines=['One ale for the traveller? Coming right up!', 'Mind the bard – Ellie bites if you don\'t clap.',
                       'Bogumił brews the beer himself. Don\'t tell him it\'s too strong.', 'Busy night… my feet are killing me.'])
    bard = dict(name='Ellie the Bard', pack='bard', u=36.0, v=float(scv) - 14, h=BASE + 12, role='talk', anim='play', face=[1.0, 0.55], above=stage_z,
                lines=['A song for the brave one who walks in with mud on the boots!', 'I sing of dragons, but I have never seen one. Have you?',
                       'Tips go in the hat. The hat is on my head. It\'s complicated.'])
    # Strider – gracz karczemny: siedzi przy stole (krzesło wpalone w klatki paczki) i pyka fajkę; rozmowa → Tavern Siege
    # siedzi na zwykłym krześle karczmy (chair_vp, klatki paczki bez wpalonego krzesła), przodem do wejścia; co minutę zaprasza do gry
    strider = dict(name='Strider', pack='strider', u=float(STRIDER[0]), v=float(STRIDER[1]) + 2, h=BASE + STRIDER_LIFT, role='game', anim='pipe',
                   face=[0.0, 1.0], above=int(STRIDER[0] + STRIDER[1]),
                   lines=['Care for a game of Tavern Siege? Gold on the table, towers on the cards.'],
                   shouts=['Tavern Siege! Who dares to face me? Gold on the table!', 'Towers, walls and catapults – a game, anyone?',
                           'Come on, brave ones! One round of Tavern Siege, double or nothing!', 'My tower stands unbeaten tonight. Prove me wrong!'])
    return [maid, bard, strider]


def tavern_seats():
    """miejsca do siedzenia w karczmie: krzesła przy stołach i hokery przy barze (u, v, kierunek twarzy, wysokość
    siedziska, front – postać zawsze przed sprite'em)"""
    seats = []
    for (cu, cv_) in TAV_TABLES:
        for (du, dv, f) in TAV_CHAIRS:
            if (cu + du, cv_ + dv) == STRIDER:
                continue
            seats.append(dict(u=float(cu + du), v=float(cv_ + dv), face=list(CHAIR_FACE[f]), h=tavern2.SEAT_H))
    for (u, v) in TAV_STOOLS:
        seats.append(dict(u=float(u), v=float(v), face=[-1, 0], h=tavern2.STOOL_H, front=True))
    return seats


def gen_tavern():
    d = OUT / 'tavern'
    d.mkdir(parents=True, exist_ok=True)
    iv, iu = np.mgrid[0:NT, 0:NT]
    u = (iu - MI).astype(np.int64); v = (iv - MI).astype(np.int64)
    H = np.full((NT, NT), BASE, np.int32)
    MAT = np.full((NT, NT), TR.WOOD, np.int8)
    walls = [dict(u0=-10, u1=-1, v0=-10, v1=TV + 5, base=BASE, eave=BASE + TAV_WALL, top=BASE + TAV_WALL, roof='flat', walls='plaster',
                  door=None, wins_u=0, wins_v=0, winz=60),
             dict(u0=-10, u1=TU + 5, v0=-10, v1=-1, base=BASE, eave=BASE + TAV_WALL, top=BASE + TAV_WALL, roof='flat', walls='plaster',
                  door=None, wins_u=0, wins_v=0, winz=60)]
    for b in walls:
        m = (u >= b['u0']) & (u <= b['u1']) & (v >= b['v0']) & (v <= b['v1'])
        H[m] = b['top']; MAT[m] = TR.WALL
    front = ((u >= TU) & (u < TU + 6) & (v >= -10) & (v < TV + 6)) | ((v >= TV) & (v < TV + 6) & (u >= -10) & (u < TU + 6))
    H[front] = BASE + 8; MAT[front] = TR.WALL
    m = (u >= TAV_BAR[0]) & (u <= TAV_BAR[1]) & (v >= TAV_BAR[2]) & (v <= TAV_BAR[3])
    MAT[m] = TR.WOOD                                                     # lada to sprite; tu tylko blokada chodzenia
    W_, HS_ = 2 * NT, NT + HT + 8
    R = TR.render(u, v, H, MAT, walls, PALS, W_, HS_, NT, HT, seed=77)
    img, dep, kind = R['img'], R['dep'], R['kind']
    pu_l = np.clip(R['pu'] + MI, 0, NT - 1); pv_l = np.clip(R['pv'] + MI, 0, NT - 1)
    inside = (R['pu'] >= -10) & (R['pu'] < TU + 6) & (R['pv'] >= -10) & (R['pv'] < TV + 6)
    kind[~inside] = -1
    # ciepłe światło: kominek, pochodnie, kandelabry i świece na stołach rozlewają plamy światła na podłodze i ścianach
    pu_, pv_ = R['pu'], R['pv']
    fire_d = np.hypot(pu_ - HEARTH_U, pv_ - 10)
    lightf = 0.8 + 0.45 * np.exp(-fire_d / 120) - (pu_ + pv_) / (TU + TV) * 0.08
    srcs = [(max(u_, 12), max(v_, 12), 0.26, 70) for (u_, v_, _) in TAV_TORCHES]
    srcs += [(u_, v_, 0.24, 64) for (u_, v_) in TAV_CANDELABRA] + [(u_, v_, 0.16, 46) for (u_, v_) in TAV_TABLES]
    srcs += [(TAV_STAGE[1], (TAV_STAGE[2] + TAV_STAGE[3]) / 2, 0.18, 60)]                     # rampa sceny
    for (su, sv, a_, r_) in srcs:
        lightf = lightf + a_ * np.exp(-(((pu_ - su) ** 2 + (pv_ - sv) ** 2) / (r_ * r_)))
    lightf = np.clip(lightf, 0.7, 1.42)
    img *= lightf[..., None] * np.array([1.0, 0.86, 0.66])
    save_water(d, R, kind, pu_l, pv_l)
    bands, AW, AH = save_layers(d, R, img, kind, dep, H, pu_l, pv_l, MI)
    # ściany sali są tylko z tyłu – pasy ścian zawsze pod wyposażeniem (szeroki kominek, kotary sceny nie są nimi przycinane)
    for b in bands:
        b['z'] -= 160
    NC = NT // CELLW
    Hc = H[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    uc = u[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]; vc = v[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    walk = (Hc == BASE) & (uc >= 4) & (uc < TU - 4) & (vc >= 4) & (vc < TV - 4) & (uc > TAV_BAR[1] + 8)
    for (cu, cv_) in TAV_TABLES:
        walk &= ~((np.abs(uc - cu) < 46) & (np.abs(vc - cv_) < 37))      # stół z krzesłami
    for (su, sv) in TAV_STOOLS:
        walk &= ~((np.abs(uc - su) < 6) & (np.abs(vc - sv) < 6))         # hokery
    walk &= ~((np.abs(uc - HEARTH_U) < 66) & (vc < 34))                  # kominek
    walk &= ~((uc > 120) & (uc < 160) & (vc < 56))                       # stos polan
    walk &= ~((uc < 140) & (vc < 22))                                    # regały
    walk &= ~((uc > STAIRS_U0 - 2) & (vc < 34))                          # schody (poza pasem stopni – niżej); przed nimi wolna podłoga
    walk &= ~((uc < TAV_STAGE[1] + 16) & (vc > TAV_STAGE[2] - 6))       # scena ze stopniami
    for (cu, cv_) in TAV_CANDELABRA:
        walk &= ~((np.abs(uc - cu) < 9) & (np.abs(vc - cv_) < 9))         # kandelabry
    # schody: podejście od dołu (−u) i pas stopni do podestu z drzwiami na piętro
    s_end = STAIRS_U0 + STAIRS_N * STAIRS_RUN
    lane = (uc >= STAIRS_U0 - 22) & (uc < s_end + STAIRS_LAND - 2) & (vc >= STAIRS_V[0]) & (vc < STAIRS_V[1])
    hst = np.where(uc < STAIRS_U0, BASE, np.where(uc < s_end, BASE + (np.floor((uc - STAIRS_U0) / STAIRS_RUN) + 1) * STAIRS_RISE,
                                                  BASE + STAIRS_N * STAIRS_RISE))
    walkH = np.where(walk, BASE + 1, 0)
    walkH = np.where(lane, hst + 1, walkH)
    Image.fromarray(walkH.astype(np.uint8)).save(d / 'walk.png')
    def scrh(lu, lv, h):
        return int(lu - lv + NT), int((lu + lv + 2 * MI) // 2 - h + HT)
    ents = []
    def put(nm, cu, cv_, h=BASE, k='prop', z=None, **kw):
        x, y = scrh(cu, cv_, h)
        ents.append(dict(k=k, s=[nm], x=x, y=y, z=int(cu + cv_) if z is None else z, **kw))
    for i, (cu, cv_) in enumerate(TAV_TABLES):
        put(f'ttable2_{i % 3}', cu, cv_)
        put(f'tcandle_{i % 4}', cu, cv_, BASE + tavern2.TABLE_H, k='anim', z=int(cu + cv_) + 1, big=1)   # świecznik na stole
        for (du, dv, f) in TAV_CHAIRS:
            put(f'chair_{f}', cu + du, cv_ + dv)      # także krzesło Stridera (siada na nim, miejsce zajęte – nie ma go w seats)
    for (su, sv) in TAV_STOOLS:
        put('stool', su, sv)
    # piramidy leżących beczek za barem (dnem do sali)
    # niskie stosy beczek przy ścianie (2 rzędy – nie wystają nad bar); między nimi podest karczmarza
    # bar to jeden długi sprite: rysowany z głębokością przedniego końca (TAV_BAR_Z) – hokery przed nim nie znikają pod ladą;
    # to, co stoi za barem (beczki, podest), ma głębokość rysowania zd poniżej baru – nie prześwituje nad ladę
    for i, (nm, cv_) in enumerate(TAV_BARRELS):
        put(nm, 14, cv_, z=int(cv_), zd=TAV_BAR_Z - 12 + i)
    put('barstep', TAV_STEP[0], TAV_STEP[1], z=int(TAV_STEP[0] + TAV_STEP[1]) - 40, zd=TAV_BAR_Z - 6)
    put('barshelf', 1, 92, BASE + 66); put('barshelf', 1, 164, BASE + 66)
    put('bar2', (TAV_BAR[0] + TAV_BAR[1]) / 2, (TAV_BAR[2] + TAV_BAR[3]) / 2, zd=TAV_BAR_Z)
    put('fire2_0', HEARTH_U, 2, k='fire', ph=0.0)
    put('logpile', 140, 42)
    put('rack0', 50, 8); put('rack1', 104, 8)
    # koniec schodów przy narożniku sali (u ≤ 446); rysowane pod postaciami (bohater wchodzi po stopniach)
    put('stairs', STAIRS_U0 + (STAIRS_N * STAIRS_RUN + STAIRS_LAND) / 2, 13, zd=STAIRS_U0 - 20)
    # ściany: wyraźne głowy, obrazy w złotych ramach, tarcze z mieczami
    # ozdoby ścian w granicach ścian (szerokość obrazu ok. 100 wzdłuż ściany, wierzch poniżej krawędzi ściany)
    put('painting0_u', 70, 0, BASE + 132)
    put('shieldsw0_v', 0, 86, BASE + 118); put('shieldsw1_v', 0, 160, BASE + 118)        # tarcze nad półkami za barem
    put('painting2_v', 0, 250, BASE + 120)
    for (cu, cv_, hh) in TAV_TORCHES:
        put('torch0', cu, cv_, BASE + hh, k='torch', big=1)
    for i, (cu, cv_) in enumerate(TAV_CANDELABRA):
        put(f'candelab_{i % 4}', cu, cv_, k='anim', big=1)
    # mała scena: podest, kotary rozsunięte i podpięte na ścianie za nim, stołek grajka z lutnią
    su0, su1, sv0, sv1 = TAV_STAGE
    scu, scv = (su0 + su1) / 2, (sv0 + sv1) / 2
    put('curtains_v', 0, scv, BASE + 12, z=int(scv))
    put('stage', scu, scv, z=int(scu + scv))
    put('stool', 18, scv + 24, BASE + 12, z=int(18 + scv + 24))        # lutnia w rękach barda (NPC)
    meta = dict(cx=-1, cy=-1, name='Tavern', biome='interior', W=W_, H=HS_, X0=NT, Y0=HT + MI, OFF=MI, N=NT, CELL=CELLW, NC=NC,
                size=max(TU, TV), bands=bands, ents=ents)
    json.dump(meta, open(d / 'meta.json', 'w'), separators=(',', ':'))
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(ROOT / 'build_tmp' / 'preview_tavern.png')
    print('wnętrze karczmy zapisane', flush=True)
    bar_z = TAV_BAR_Z
    return dict(dir='tavern', name='The Golden Tankard Inn', spawn=[380.0, 344.0], exit=[414.0, 370.0],
                npc=[float(TAV_STEP[0]), float(TAV_STEP[1])], npcH=BASE + TAV_STEP_H, npcBehind=dict(u=TAV_BAR[0], z=bar_z), npcPack='karczmarz', floor=BASE,
                role='inn', npcName='Bogumił the Innkeeper', seats=tavern_seats(), staff=tavern_staff(bar_z, scv, int(scu + scv)),
                lines=['Have a seat, traveller! Our brewery makes the best beer in Glastemia.',
                       'A guard brought that bear head back from the Crags. Says he did it with his bare hands…',
                       'Dragons? One was seen over the Ruins. Hence the paintings – as a warning.',
                       'Nothing beats resting by the fireplace. Sit down and your health comes back.'])


# ------------------------------------------------------------------ piętro karczmy: korytarz i 8 pokoi gościnnych
UPU, UPV = 448, 320       # piętro: 4 pokoje z tyłu (v < UP_CV0), korytarz, 4 pokoje z przodu
UP_CV0, UP_CV1 = 128, 192 # korytarz (v)
UP_PART = 34              # niskie ścianki działowe (widać, co jest w pokojach)
UP_WALL = 150             # tylne ściany piętra
UP_ROOM = UPU // 4        # szerokość pokoju (u)
UP_DOOR = (58, 88)        # drzwi w ściance od korytarza (u względem początku pokoju)
UP_LOCKED = 3             # zamknięty pokój (tylny rząd, ostatni) – przed drzwiami Tyson
NU = max(UPU, UPV) + 2 * MI
HU = 200


def up_rooms():
    """pokoje piętra: (indeks, u0, tył?, v ściany od korytarza, v podłogi przy ściance – wezgłowie)"""
    out = []
    for k in range(4):
        out.append((k, k * UP_ROOM, True))
    for k in range(4):
        out.append((4 + k, k * UP_ROOM, False))
    return out


def gen_tavern_up():
    d = OUT / 'tavern_up'
    d.mkdir(parents=True, exist_ok=True)
    iv, iu = np.mgrid[0:NU, 0:NU]
    u = (iu - MI).astype(np.int64); v = (iv - MI).astype(np.int64)
    H = np.full((NU, NU), BASE, np.int32)
    MAT = np.full((NU, NU), TR.WOOD, np.int8)
    def wall(u0, u1, v0, v1, top):
        return dict(u0=u0, u1=u1, v0=v0, v1=v1, base=BASE, eave=BASE + top, top=BASE + top, roof='flat', walls='plaster',
                    door=None, wins_u=0, wins_v=0, winz=60)
    walls = [wall(-10, -1, -10, UPV + 5, UP_WALL), wall(-10, UPU + 5, -10, -1, UP_WALL)]
    # ścianki działowe: wzdłuż korytarza (z drzwiami do każdego pokoju) i między pokojami
    for (vw0, vw1) in ((UP_CV0 - 6, UP_CV0 - 1), (UP_CV1, UP_CV1 + 5)):
        x = 0
        for k in range(4):
            a, b = k * UP_ROOM + UP_DOOR[0], k * UP_ROOM + UP_DOOR[1]
            walls.append(wall(x, a - 1, vw0, vw1, UP_PART))
            x = b
        walls.append(wall(x, UPU - 1, vw0, vw1, UP_PART))
    for k in range(1, 4):
        walls.append(wall(k * UP_ROOM - 3, k * UP_ROOM + 2, 0, UP_CV0 - 7, UP_PART))
        walls.append(wall(k * UP_ROOM - 3, k * UP_ROOM + 2, UP_CV1 + 6, UPV - 1, UP_PART))
    for b in walls:
        m = (u >= b['u0']) & (u <= b['u1']) & (v >= b['v0']) & (v <= b['v1'])
        H[m] = b['top']; MAT[m] = TR.WALL
    front = ((u >= UPU) & (u < UPU + 6) & (v >= -10) & (v < UPV + 6)) | ((v >= UPV) & (v < UPV + 6) & (u >= -10) & (u < UPU + 6))
    H[front] = BASE + 8; MAT[front] = TR.WALL
    # zamknięte drzwi pokoju za Tysonem (deski, wyższe niż ścianka)
    lk0 = UP_LOCKED * UP_ROOM
    locked = (u >= lk0 + UP_DOOR[0]) & (u < lk0 + UP_DOOR[1]) & (v >= UP_CV0 - 6) & (v < UP_CV0)
    H[locked] = BASE + 48; MAT[locked] = TR.WOOD
    W_, HS_ = 2 * NU, NU + HU + 8
    R = TR.render(u, v, H, MAT, walls, PALS, W_, HS_, NU, HU, seed=88)
    img, dep, kind = R['img'], R['dep'], R['kind']
    pu_l = np.clip(R['pu'] + MI, 0, NU - 1); pv_l = np.clip(R['pv'] + MI, 0, NU - 1)
    inside = (R['pu'] >= -10) & (R['pu'] < UPU + 6) & (R['pv'] >= -10) & (R['pv'] < UPV + 6)
    kind[~inside] = -1
    pu_, pv_ = R['pu'].astype(np.float32), R['pv'].astype(np.float32)
    # dywaniki w pokojach (wzór z bordiurą, kolor pokoju) i chodnik w korytarzu
    floor_px = (kind >= 0) & (H[pv_l, pu_l] == BASE)
    by = K.BAYER[np.arange(img.shape[0])[:, None] % 4, np.arange(img.shape[1])[None, :] % 4]
    RUGC = [(150, 34, 38), (30, 52, 110), (40, 90, 50), (150, 110, 40)]
    rugs = []
    for (k, u0, back) in up_rooms():
        rv0, rv1 = (56, 112) if back else (UP_CV1 + 50, UP_CV1 + 106)
        rugs.append((u0 + 40, u0 + 100, rv0, rv1, RUGC[k % 4]))
    rugs.append((14, UPU - 14, UP_CV0 + 14, UP_CV1 - 14, (120, 30, 30)))
    for (a0, a1, b0, b1, c_) in rugs:
        rug = floor_px & (pu_ > a0) & (pu_ < a1) & (pv_ > b0) & (pv_ < b1)
        edge = np.minimum(np.minimum(pu_ - a0, a1 - pu_), np.minimum(pv_ - b0, b1 - pv_))
        dia = (np.abs(pu_ - (a0 + a1) / 2) / 7 + np.abs(pv_ - (b0 + b1) / 2) / 7) % 3
        col = np.where((edge < 2)[..., None], np.array([50, 26, 18.]),
              np.where((edge < 5)[..., None], np.array([214, 168, 70.]),
              np.where((dia < 0.7)[..., None], np.array([226, 182, 86.]), np.array(c_, np.float64))))
        col = col * (0.92 + 0.16 * (by[..., None] - 0.47))
        img[rug] = col[rug]
    # ciepłe światło: pochodnie w pokojach i korytarzu
    lightf = 0.78 - (pu_ + pv_) / (UPU + UPV) * 0.06
    srcs = [(u_ + 4, v_, 0.32, 60) for (u_, v_, _) in up_torches()]
    for (su, sv, a_, r_) in srcs:
        lightf = lightf + a_ * np.exp(-(((pu_ - su) ** 2 + (pv_ - sv) ** 2) / (r_ * r_)))
    lightf = np.clip(lightf, 0.66, 1.4)
    img *= lightf[..., None] * np.array([1.0, 0.86, 0.66])
    save_water(d, R, kind, pu_l, pv_l)
    # tylne ściany do terenu (zawsze pod wyposażeniem), ścianki działowe – pasy głębi (zasłaniają postać za nimi)
    back_wall = (u < 0) | (v < 0)
    bands, AW, AH = save_layers(d, R, img, kind, dep, H, pu_l, pv_l, MI, no_occ=back_wall)
    NC = NU // CELLW
    Hc = H[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    uc = u[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]; vc = v[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    walk = (Hc == BASE) & (uc >= 4) & (uc < UPU - 4) & (vc >= 4) & (vc < UPV - 4)
    ents = []
    def scrh(lu, lv, h):
        return int(lu - lv + NU), int((lu + lv + 2 * MI) // 2 - h + HU)
    def put(nm, cu, cv_, h=BASE, k='prop', z=None, block=None, **kw):
        nonlocal walk
        x, y = scrh(cu, cv_, h)
        ents.append(dict(k=k, s=[nm], x=x, y=y, z=int(cu + cv_) if z is None else z, **kw))
        if block:
            hu_, hv_ = block
            walk &= ~((np.abs(uc - cu) < hu_) & (np.abs(vc - cv_) < hv_))
    seats = []
    for (k, u0, back) in up_rooms():
        vb = 2 if back else UP_CV1 + 8                          # ściana za wezgłowiem: tylna albo ścianka korytarza
        # zamknięty pokój: woźnica w łóżku (quest „Kamienna twarz”; po miksturze gra podmienia na bed_coach_sit)
        if k == UP_LOCKED:
            # łóżko z paczki npc_woznica (1×2 kafle, stołek ze świecą i buty po stronie −u) – szersze niż zwykłe, bez szafki
            put('bed_coach_lie', u0 + 36, vb + 34, block=(19, 35))
            walk &= ~((np.abs(uc - (u0 + 11)) < 7) & (np.abs(vc - (vb + 12)) < 7))   # stołek
            put('wardrobe', u0 + 18, vb + 92, block=(11, 19))
        else:
            put(f'bed_{k % 4}', u0 + 19, vb + 23, block=(17, 27))
            put(f'nstand_{k % 2}', u0 + 44, vb + 9, block=(10, 10))
            put('wardrobe', u0 + 18, vb + 84 if back else vb + 76, block=(11, 19))   # odsunięta od ścianki działowej (u0 − 3…u0 + 2)
        tv = vb + 60 if back else vb + 66
        put(f'nstand_{(k + 1) % 2}', u0 + 86, tv, block=(10, 10))
        put('chair_vp', u0 + 86, tv - 17, block=(7, 7))
        seats.append(dict(u=float(u0 + 86), v=float(tv - 17), face=[0, 1], h=tavern2.SEAT_H))
    for (cu, cv_, hh) in up_torches():
        put('torch0', cu, cv_, BASE + hh, k='torch', big=1)
    Image.fromarray(np.where(walk, BASE + 1, 0).astype(np.uint8)).save(d / 'walk.png')
    meta = dict(cx=-1, cy=-1, name='Tavern – upper floor', biome='interior', W=W_, H=HS_, X0=NU, Y0=HU + MI, OFF=MI, N=NU, CELL=CELLW, NC=NC,
                size=max(UPU, UPV), bands=bands, ents=ents)
    json.dump(meta, open(d / 'meta.json', 'w'), separators=(',', ':'))
    (ROOT / 'build_tmp').mkdir(exist_ok=True)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(ROOT / 'build_tmp' / 'preview_tavern_up.png')
    print('piętro karczmy zapisane', flush=True)
    cmid = (UP_CV0 + UP_CV1) / 2
    tyson = dict(name='Tyson', pack='tyson', u=float(lk0 + sum(UP_DOOR) / 2), v=float(UP_CV0 + 12), h=BASE, role='talk', face=[1.0, 1.0],
                 lines=['Nobody goes in. Twelfth hour of my watch and I\'m starving.', 'Orders are orders. This room stays shut.',
                        'Bring me something to eat and maybe we can talk.'])
    return dict(dir='tavern_up', name='The Golden Tankard Inn – Rooms', spawn=[40.0, cmid], exit=[14.0, cmid],
                floor=BASE, seats=seats, staff=[tyson],
                locked=[float(lk0 + UP_DOOR[0]), float(lk0 + UP_DOOR[1]), float(UP_CV0 - 6), float(UP_CV0)],
                # pokój woźnicy (quest „The Stone Face”): Tyson wpuszcza – gra przenosi postać za drzwi i z powrotem
                room=dict(inside=[float(lk0 + sum(UP_DOOR) / 2), float(UP_CV0 - 24)], out=[float(lk0 + sum(UP_DOOR) / 2), float(UP_CV0 + 26)],
                          bed=[float(lk0 + 19), 25.0], u0=float(lk0), u1=float(lk0 + UP_ROOM), v1=float(UP_CV0 - 6)))


def up_torches():
    """pochodnie piętra (u, v, wysokość nad podłogą): na lewej ścianie każdego pokoju i na tylnej ścianie korytarza"""
    out = []
    for (k, u0, back) in up_rooms():
        vb = 2 if back else UP_CV1 + 8
        out.append((u0 + (1 if u0 == 0 else 3), vb + (40 if back else 50), 26 if u0 else 90))
    out += [(1, (UP_CV0 + UP_CV1) / 2 - 20, 90)]
    return out


# ------------------------------------------------------------------ statek-widmo: wnętrze pod pokładem (3 pomieszczenia)
GH_ROOM, GH_V = 176, 192          # pomieszczenie (u) i szerokość kadłuba (v); 3 × 176 × 192 ≈ 99 kafli
GH_U = 3 * GH_ROOM
GH_DOOR = (72, 120)               # przejścia w grodziach (v)
GH_WALL = 140                     # burty
GH_PART = 70                      # grodzie między pomieszczeniami
GH_CHEST = (GH_U - 44, 40.0)      # skrzynia na końcu ostatniego pomieszczenia
GH_ENTRY = (36.0, 150.0)          # wejście z rufy (pierwsze pomieszczenie)
GH_MOBS = [('skeleton', 224.0, 60.0), ('skeleton', 300.0, 152.0), ('wraith', 308.0, 64.0),
           ('skeleton', 424.0, 152.0), ('wraith', 416.0, 60.0), ('wraith', 488.0, 112.0)]


def gen_ghostship():
    d = OUT / 'ghostship'
    d.mkdir(parents=True, exist_ok=True)
    NG = max(GH_U, GH_V) + 2 * MI
    iv, iu = np.mgrid[0:NG, 0:NG]
    u = (iu - MI).astype(np.int64); v = (iv - MI).astype(np.int64)
    H = np.full((NG, NG), BASE, np.int32)
    MAT = np.full((NG, NG), TR.WOOD, np.int8)
    def wall(u0, u1, v0, v1, top, wu=0, wv=0):
        return dict(u0=u0, u1=u1, v0=v0, v1=v1, base=BASE, eave=BASE + top, top=BASE + top, roof='flat', walls='planks',
                    door=None, wins_u=wu, wins_v=wv, winz=70)
    walls = [wall(-10, -1, -10, GH_V + 5, GH_WALL), wall(-10, GH_U + 5, -10, -1, GH_WALL, wu=6, wv=6)]
    for k in (1, 2):                                                   # grodzie z przejściem
        x = k * GH_ROOM
        walls.append(wall(x - 3, x + 2, 0, GH_DOOR[0] - 1, GH_PART))
        walls.append(wall(x - 3, x + 2, GH_DOOR[1], GH_V - 1, GH_PART))
    for b in walls:
        m = (u >= b['u0']) & (u <= b['u1']) & (v >= b['v0']) & (v <= b['v1'])
        H[m] = b['top']; MAT[m] = TR.WALL
    front = ((u >= GH_U) & (u < GH_U + 6) & (v >= -10) & (v < GH_V + 6)) | ((v >= GH_V) & (v < GH_V + 6) & (u >= -10) & (u < GH_U + 6))
    H[front] = BASE + 8; MAT[front] = TR.WALL
    W_, HS_ = 2 * NG, NG + HU + 8
    R = TR.render(u, v, H, MAT, walls, PALS, W_, HS_, NG, HU, seed=131)
    img, dep, kind = R['img'], R['dep'], R['kind']
    pu_l = np.clip(R['pu'] + MI, 0, NG - 1); pv_l = np.clip(R['pv'] + MI, 0, NG - 1)
    inside = (R['pu'] >= -10) & (R['pu'] < GH_U + 6) & (R['pv'] >= -10) & (R['pv'] < GH_V + 6)
    kind[~inside] = -1
    pu_, pv_ = R['pu'].astype(np.float32), R['pv'].astype(np.float32)
    # ciemne, zbutwiałe drewno: przyciemnienie i chłodny, zielonkawo-szary odcień
    g_ = img.mean(-1, keepdims=True)
    img[:] = img * 0.55 + g_ * 0.45
    img *= np.array([0.62, 0.70, 0.72])
    # zimne światło przez okna w burcie (plamy na podłodze pod oknami) i słaba poświata wody przy wejściu
    floor_px = (kind >= 0) & (H[pv_l, pu_l] == BASE)
    light = np.zeros(pu_.shape, np.float32)
    for k in range(3):
        for du_ in (50, 126):
            su = k * GH_ROOM + du_
            light += 0.55 * np.exp(-(((pu_ - su) / 26) ** 2 + ((pv_ - 46) / 40) ** 2))
    light += 0.25 * np.exp(-(((pu_ - GH_CHEST[0]) ** 2 + (pv_ - GH_CHEST[1]) ** 2) / 50 ** 2))
    light = np.where(floor_px | (kind == TR.WALL), light, light * 0.6)
    by = K.BAYER[np.arange(img.shape[0])[:, None] % 4, np.arange(img.shape[1])[None, :] % 4]
    lq = np.floor(light * 6 + by) / 6                                  # światło w stopniach z ditheringiem (pixel art)
    img += lq[..., None] * np.array([70, 110, 130.])
    # deski podłogi: szpary i przegniłe miejsca
    gap = floor_px & ((np.floor(pv_) % 16) == 0)
    img[gap] *= 0.6
    rot_ = floor_px & (fbm(pu_ * 3, pv_ * 3, 77) > 0.72)
    img[rot_] *= np.array([0.7, 0.85, 0.75])
    save_water(d, R, kind, pu_l, pv_l)
    back_wall = (u < 0) | (v < 0)
    bands, AW, AH = save_layers(d, R, img, kind, dep, H, pu_l, pv_l, MI, no_occ=back_wall)
    NC = NG // CELLW
    Hc = H[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    uc = u[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]; vc = v[CELLW // 2::CELLW, CELLW // 2::CELLW][:NC, :NC]
    walk = (Hc == BASE) & (uc >= 4) & (uc < GH_U - 4) & (vc >= 4) & (vc < GH_V - 4)
    ents = []
    def scrh(lu, lv, h):
        return int(lu - lv + NG), int((lu + lv + 2 * MI) // 2 - h + HU)
    def put(nm, cu, cv_, h=BASE, k='prop', block=None):
        nonlocal walk
        x, y = scrh(cu, cv_, h)
        ents.append(dict(k=k, s=[nm], x=x, y=y, z=int(cu + cv_)))
        if block:
            walk &= ~((np.abs(uc - cu) < block[0]) & (np.abs(vc - cv_) < block[1]))
    # armaty przy burcie (lufy w furtach), beczki, skrzynie, skrzynia ze skarbem na końcu
    for k in range(3):
        for du_ in (50, 126):
            if k == 2 and du_ == 126:
                continue
            put('cannon1', k * GH_ROOM + du_, 22, block=(18, 14))
    for (cu, cv_, nm) in [(20, 24, 'barrel'), (30, 176, 'barrel'), (196, 176, 'crates1'), (330, 172, 'barrel'), (210, 24, 'crates2'),
                          (380, 176, 'crates0'), (510, 176, 'barrel')]:
        put(nm, cu, cv_, block=(12, 12))
    put('chest', *GH_CHEST, block=(16, 12))
    Image.fromarray(np.where(walk, BASE + 1, 0).astype(np.uint8)).save(d / 'walk.png')
    meta = dict(cx=-1, cy=-1, name='Ghost ship – below deck', biome='interior', W=W_, H=HS_, X0=NG, Y0=HU + MI, OFF=MI, N=NG, CELL=CELLW, NC=NC,
                size=max(GH_U, GH_V), bands=bands, ents=ents)
    json.dump(meta, open(d / 'meta.json', 'w'), separators=(',', ':'))
    (ROOT / 'build_tmp').mkdir(exist_ok=True)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(ROOT / 'build_tmp' / 'preview_ghostship.png')
    print('wnętrze statku-widma zapisane', flush=True)
    return dict(dir='ghostship', name='The Ghost Ship', spawn=[GH_ENTRY[0] + 20, GH_ENTRY[1]], exit=list(GH_ENTRY), floor=BASE,
                chest=[float(GH_CHEST[0]), float(GH_CHEST[1])])




def _job(args):
    return gen_cell(*args)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    frames, sizes = build_sprites()
    args = sys.argv[1:]
    do_shop = not args or 'shop' in args
    do_ship = not args or 'ship' in args
    # 'atlas' – tylko atlas obiektów i world.json, bez komórek i wnętrz; 'reszta' – komórki jeszcze niepoliczone (wznowienie)
    want = [tuple(int(x) for x in a.split(',')) for a in args if a not in ('shop', 'atlas', 'ship', 'reszta')] or ([] if args else sorted(ALL_CELLS))
    if 'reszta' in args:
        want += [c for c in sorted(ALL_CELLS) if not (OUT / f'c{c[0]}{c[1]}' / 'walk.png').exists()]
    results = []
    if want:
        with Pool(min(int(os.environ.get('WG_JOBS', 3)), len(want))) as pool:
            results = pool.map(_job, [(i, j, sizes) for (i, j) in want])
    shop_int = gen_interior() if do_shop else None
    tav_int = gen_tavern() if do_shop else None
    up_int = gen_tavern_up() if do_shop else None
    ship_int = gen_ghostship() if do_ship else None
    town = dict(results).get((1, 1))
    wpath = OUT / 'world.json'
    world = json.load(open(wpath)) if wpath.exists() else {}
    world.update(dict(
        grid=GRID, tiles=TILES, cellSize=C,
        cells=[dict(cx=i, cy=j, name=ALL_CELLS[(i, j)][0], biome=ALL_CELLS[(i, j)][1], dir=f'c{i}{j}',
                    **({'isolated': True} if (i, j) in ISOLATED else {}), **({'frame': True} if (i, j) in FRAMES else {}))
               for (i, j) in sorted(ALL_CELLS)],
        frames=frames, WA=K.WA.astype(int).tolist(), BAYER=(K.BAYER + 0.47).tolist(),
    ))
    if town:
        world['start'] = dict(cx=1, cy=1, u=town['spawn'][0], v=town['spawn'][1])
        # odrodzenie po śmierci: przed drzwiami katedry (drzwi w ścianie +u nawy, na środku v)
        world['respawn'] = dict(cx=1, cy=1, u=float(CTR + CHURCH[0] + CHURCH[2] + 26 - C), v=float(CTR + CHURCH[1] - C), face='u')
        world['shop'] = dict(cx=1, cy=1, u=town['shop'][0], v=town['shop'][1])
        world['stash'] = dict(cx=1, cy=1, u=town['stash'][0], v=town['stash'][1])
        world['guards'] = [dict(cx=1, cy=1, **g) for g in town['guards']]
        world['folk'] = [dict(cx=1, cy=1, **t) for t in town['folk']]
        world['benches'] = [dict(cx=1, cy=1, **b) for b in town['benches']]
        world['patrols'] = [dict(cx=1, cy=1, **p) for p in town['patrols']]
    hv_ = float(north_cliff_v(np.array([HEAD_U]))[0])
    world['cemetery'] = dict(u0=CEM['u0'], u1=CEM['u1'], v0=CEM['v0'], v1=CEM['v1'])         # globalne
    world['seaH'] = SEA_H
    # mgła na krańcu morza: przejście łodzią Open Sea (rząd 4) ↔ Fog Bank (1,5)
    world.pop('landEdges', None)                                   # dawna zasłona krańca lądu – teraz komórki-ramy (FRAMES)
    world['fogEdge'] = dict(w=round(float(river_v(np.array([G0 * C + 0.0]))[0]) - 44, 1), e=round(float(river_v(np.array([G1 * C - 1.0]))[0]) - 44, 1))
    world.pop('fogPortals', None)
    world['seaEnd'] = SEA_END                                      # koniec morza (globalne v): dalej mgła, łodzią – do fogBank
    world['fogBank'] = BANK
    world['bankCoast'] = dict(w=round(float(DE.coast(DE.U0)), 1), e=round(float(DE.coast(DE.U1 - 1)), 1))   # brzeg pustyni na skrajach (koniec mgły)
    world['span'] = [G0, G1]                                       # zakres komórek świata (bariera mgły, tło)
    world['peaks'] = MT.summits()
    world['streamH'] = STREAM_H                                    # lustro strumienia (pływanie)
    # wysepki na morzu (globalnie u, v, promień) – bez potworów
    world['seaIslands'] = [[round(f[0], 1), round(f[1], 1), round(f[2] * 1.3, 1)] for f in SEA_FEATURES if f[3] == 'island']
    # łowiska ryb: w strumieniu (środek koryta, z dala od mostów) i w morzu (kawałek od brzegu); h – poziom tafli
    fish = [dict(u=float(u_), v=round(float(stream_v(np.array([u_]))[0]), 1), h=STREAM_H, lvl=l_) for (u_, l_) in FISH_STREAM_U]
    fish += [dict(u=u_, v=round(v_, 1), h=SEA_H, lvl=l_) for (u_, v_, l_) in fish_sea_spots()]
    world['fishing'] = fish
    P_, Q_, th_ = CRY.tower()                                  # płomień wieży (układ widoku 1 paczki → świat: (Q, −P))
    world['crypt'] = dict(u=float(CRYPT_DOOR[0]), v=float(CRYPT_DOOR[1]),
                          tower=dict(u=round(CRYPT_C[0] + Q_, 1), v=round(CRYPT_C[1] - P_, 1), h=round(BASE + th_, 1)))
    # kamienna twarz: w pionowej ścianie na końcu kotliny Przesmyku (dawniej w klifie nad Meadows – tam teraz wąwóz)
    world['stoneHead'] = dict(cx=NO.PASS[0], cy=NO.PASS[1], u=float(NO.FACE_U), v=float(NO.FACE_V), h=BASE)
    world['north'] = NO.world_info()
    ints = world.get('interiors', {})
    keep = lambda k: {x: ints.get(k, {})[x] for x in ('door', 'back') if x in ints.get(k, {})}   # drzwi z poprzedniego miasta
    if shop_int:
        # Mailo bardzo powoli przechadza się za ladą (lada v 60–200) i przystaje
        route = dict(pts=[[22.0, 130.0, 4.0], [26.0, 182.0, 5.0], [22.0, 130.0, 3.0], [26.0, 78.0, 5.0]], speed=12.0)
        ints['shop'] = dict(shop_int, role='shop', npcName='Mailo the Merchant', npcPack='mailo', npcRoute=route, **keep('shop'))
    if tav_int:
        ints['tavern'] = dict(tav_int, **keep('tavern'))
    if up_int:
        # piętro: wejście portalem u stóp schodów w karczmie (drzwi we wnętrzu „tavern”), wyjście – z powrotem przed schody
        ints['tavern_up'] = dict(up_int, parent='tavern', door=dict(cx=-1, cy=-1, u=TAV_UP[0], v=TAV_UP[1]), back=[-16.0, 4.0])
    if ship_int or 'ghostship' in ints:
        # statek-widmo rozbity przy wysepce w Fog Bank (src/data/structures.ts – GHOST_DOOR): portal na brzegu przy rufie;
        # pod pokładem 3 szkielety i 3 upiory (środkowe i ostatnie pomieszczenie), chłodne światło z furt działowych
        ints['ghostship'] = dict(ship_int or ints['ghostship'], door=dict(cx=int(GHOST_DOOR_G[0] // C), cy=int(GHOST_DOOR_G[1] // C), u=GHOST_DOOR_G[0] % C, v=GHOST_DOOR_G[1] % C), back=[18.0, 10.0],
                                 dungeon=dict(group='ship', level=1, chests=[],
                                              mobs=[dict(kind=k_, u=u_, v=v_) for (k_, u_, v_) in GH_MOBS],
                                              lights=[[GH_ROOM * (k_ + 0.5), 90.0, 170.0, 1] for k_ in range(3)]))
    if town:
        ints.setdefault('shop', {})['door'] = dict(cx=1, cy=1, u=town['shop'][0], v=town['shop'][1])
        ints['shop']['back'] = [22.0, 6.0]
        if 'tavern' in ints:
            ints['tavern']['door'] = dict(cx=1, cy=1, u=town['tavern'][0], v=town['tavern'][1])
            ints['tavern']['back'] = [6.0, 22.0]
    world['interiors'] = ints
    import tornemia
    tornemia.update_world(world)                          # stolica Tornemia (osobny generator, wnętrza zawsze na końcu)
    json.dump(world, open(wpath, 'w'), separators=(',', ':'))
    print('świat zapisany:', wpath)


if __name__ == '__main__':
    main()
