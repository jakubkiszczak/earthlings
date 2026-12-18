"""Glastemia – plany map „Podziemia” (SPEC A): grobowiec (The Sunken Crypt) i jaskinia (Ironroot Cave).

Plan powstaje z wycinania prostokątów w litej skale (#) i nakładania wody, poziomów, schodów i przepaści.
Wynik: plany/{grobowiec,jaskinia}.json + podgląd z góry (kafel 16×16, nazwy komnat, znaczniki, trasa gracza).

Układ projektuję pod kamerę izometryczną: wejścia i duże masywy skały są w „tyle” mapy (małe u+v),
a to, co ma być widać (skrzynie, fragment za kratą, podwyższenie), leży bliżej kamery (większe u+v),
nigdy tuż za ścianą od strony kamery.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Plan:
    def __init__(s, W, H):
        s.W, s.H = W, H
        s.g = [['#'] * W for _ in range(H)]

    def rect(s, u0, v0, u1, v1, c='.'):
        for v in range(v0, v1 + 1):
            for u in range(u0, u1 + 1):
                s.g[v][u] = c

    def put(s, u, v, c):
        s.g[v][u] = c

    def cells(s, pts, c):
        for u, v in pts:
            s.g[v][u] = c

    def rows(s):
        return [''.join(r) for r in s.g]

    def blob(s, cu, cv, ru, rv, c='.', seed=0, rough=0.22, only=None):
        """organiczna komora: elipsa z poszarpanym brzegiem"""
        import math, random
        rnd = random.Random(seed)
        ph = [rnd.uniform(0, 6.28) for _ in range(3)]
        for v in range(max(1, int(cv - rv - 2)), min(s.H - 1, int(cv + rv + 3))):
            for u in range(max(1, int(cu - ru - 2)), min(s.W - 1, int(cu + ru + 3))):
                a = math.atan2(v + .5 - cv, u + .5 - cu)
                k = 1 + rough * (0.5 * math.sin(3 * a + ph[0]) + 0.3 * math.sin(5 * a + ph[1]) + 0.2 * math.sin(7 * a + ph[2]))
                if ((u + .5 - cu) / ru) ** 2 + ((v + .5 - cv) / rv) ** 2 <= k * k:
                    if only is None or s.g[v][u] in only:
                        s.g[v][u] = c

    def tunnel(s, pts, w=2, c='.', seed=0):
        """kręty korytarz szerokości w kafli przez punkty"""
        import math
        for (u0, v0), (u1, v1) in zip(pts[:-1], pts[1:]):
            n = int(max(abs(u1 - u0), abs(v1 - v0)) * 3) + 1
            for i in range(n + 1):
                t = i / n
                u, v = u0 + (u1 - u0) * t, v0 + (v1 - v0) * t
                for du in range(-(w // 2), w - w // 2):
                    for dv in range(-(w // 2), w - w // 2):
                        uu, vv = int(round(u + du)), int(round(v + dv))
                        if 1 <= uu < s.W - 1 and 1 <= vv < s.H - 1 and s.g[vv][uu] == '#':
                            s.g[vv][uu] = c


# Plany w kilku poziomach (decyzja: komnaty ok. 4× większe, każda mapa ≤ 40×40 wg SPEC).
# Przejścia między poziomami: pole "links" (rozszerzenie formatu, opis w README):
#   {"at": [u, v], "to": "<id planu>", "arrive": [u, v], "kind": "stairs_down|stairs_up|shaft_down|shaft_up"}
# "entry" poziomu niższego = miejsce przybycia z poziomu wyżej; "exit" = schody w górę (powrót poziom wyżej).

def room(name, rect, note):
    return {'name': name, 'rect': list(rect), 'note': note}


def finish(p, meta):
    js = dict(meta)
    js['rows'] = p.rows()
    js.setdefault('materials', [])
    for k in ('objects', 'mobs', 'lights', 'loot', 'links'):
        js.setdefault(k, [])
    js.setdefault('note', 'szkic fazy 0')
    return js


# ======================================================================= GROBOWIEC – poziom 1 (40×40)
def grobowiec():
    p = Plan(40, 40)
    p.rect(1, 1, 16, 12)                     # Przedsionek 16×12
    p.put(3, 4, 'E')                         # u stóp schodów z krypty (schody na kaflach u 2–3, v 1–3)
    p.rect(17, 1, 38, 10)                    # Galeria ossuarium 22×10 wzdłuż wysokiej tylnej ściany (nisze)
    p.rect(17, 5, 18, 12, '#')               # filar-masyw między przedsionkiem a galerią (przejście górą, v 1–4)
    p.rect(28, 11, 33, 14)                   # przejście galeria → sala kolumn (6 kafli szerokości)
    p.rect(10, 15, 38, 36)                   # Sala kolumn 29×22
    p.rect(2, 13, 5, 26)                     # korytarz zachodni (przedsionek → sala kolumn, pętla)
    p.rect(6, 23, 9, 26)
    p.rect(2, 29, 8, 38)                     # Komora za zawałem 7×10 – ślepy zaułek ze skrzynią
    p.rect(2, 27, 5, 28)                     #   przejście z korytarza zachodniego zasypane gruzem (obiekty blokujące)
    p.rect(9, 34, 9, 35)                     #   wejście „inną drogą”: drzwi z sali kolumn (ściana u=9)
    p.rect(30, 37, 34, 38)                   # zejście na poziom 2 przy dolnej krawędzi (dobrze widoczne)
    meta = {
        'id': 'grobowiec', 'name': 'The Sunken Crypt', 'size': [40, 40], 'level': 1,
        'wall': 'mur_grobowca', 'floor': 'plyty_grobowca',
        'materials': [{'rect': [2, 27, 5, 28], 'mat': 'gruz'}, {'rect': [2, 29, 5, 31], 'mat': 'gruz'}],
        'rooms': [
            room('Antechamber', (1, 1, 16, 12), 'u stóp schodów z krypty, dwa posągi strażników, pierwsze pochodnie'),
            room('Ossuary Gallery', (17, 1, 38, 10), 'nisze z kośćmi i urnami, płaskorzeźby w wysokiej tylnej ścianie'),
            room('West Passage', (2, 13, 9, 26), 'korytarz z przedsionka do sali kolumn (pętla)'),
            room('Hall of Columns', (10, 15, 38, 36), 'dwa rzędy kolumn, rzędy sarkofagów, jeden otwarty i pusty, płaskorzeźba z procesją'),
            room('Buried Chamber', (2, 29, 8, 38), 'od korytarza zamknięta zawałem; wejście z sali kolumn; skrzynia'),
            room('Stair Down', (30, 37, 34, 38), 'schody w dół do Sunken Halls (poziom 2)'),
        ],
        'entry': [3.5, 4.5], 'exit': [3, 4],
        'links': [{'at': [32, 38], 'to': 'grobowiec_2', 'arrive': [3.5, 4.5], 'kind': 'stairs_down'}],
        'objects': [
            {'prop': 'plaskorzezba_1', 'at': [8.5, 0.5], 'note': 'procesja ku słońcu – przedsionek, tylna ściana'},
            {'prop': 'plaskorzezba_2', 'at': [24.5, 14.5], 'note': 'procesja – sala kolumn, ściana tylna przy przejściu'},
        ],
    }
    route = [(3.5, 4.5), (16, 3), (37, 4), (31, 9), (31, 15), (36, 24), (31, 36), (32, 38)]
    alt = [(31, 20), (12, 20), (7, 24.5), (3.5, 20), (3.5, 13), (8, 8)]
    return finish(p, meta), None, [route, [(14, 34.5), (5, 34)], [(31, 18)] + alt]


# ======================================================================= GROBOWIEC – poziom 2 (40×40)
def grobowiec_2():
    p = Plan(40, 40)
    p.rect(1, 1, 6, 4)                       # podest u stóp schodów z poziomu 1 (schody na kaflach u 2–3, v 1–3)
    p.put(3, 4, 'E')
    p.rect(1, 5, 26, 24)                     # Zalana krypta 26×20
    p.rect(2, 6, 25, 23, '~')
    p.rect(9, 5, 14, 9, 'w')                 # głęboka niecka pod wodospadem (sięga tylnej ściany v=4)
    p.rect(18, 15, 21, 18, 'w'); p.rect(5, 17, 7, 19, 'w')
    p.rect(2, 21, 8, 23, '.'); p.rect(19, 21, 25, 23, '.')
    p.rect(27, 9, 30, 13)                    # wyjście na wschód
    p.rect(31, 9, 34, 25)                    # korytarz grobowy (wschodni) w dół, do komnaty grobowej
    p.rect(14, 26, 38, 38)                   # Komnata grobowa 25×13
    p.rect(24, 29, 35, 37, '1')              # podwyższenie
    p.cells([(28, 28), (29, 28), (30, 28)], '/')
    p.rect(20, 25, 23, 25)                   # drugie przejście z zalanej krypty (pętla)
    p.rect(5, 25, 6, 29)                     # korytarz na południe z zalanej krypty…
    p.rect(5, 30, 6, 30)                     # …kafle pod kratą (krata zamknięta blokuje jako obiekt)
    p.rect(1, 31, 12, 38)                    # Zapieczętowane katakumby za kratą – przy dolnej krawędzi, dobrze widoczne
    meta = {
        'id': 'grobowiec_2', 'name': 'The Sunken Crypt – Sunken Halls', 'size': [40, 40], 'level': 2,
        'wall': 'mur_grobowca', 'floor': 'plyty_grobowca',
        'materials': [{'rect': [1, 5, 26, 24], 'mat': 'mul'}],
        'rooms': [
            room('Stair Landing', (1, 1, 6, 4), 'u stóp schodów z poziomu 1'),
            room('Flooded Crypt', (1, 5, 26, 24), 'woda po kostki, wodospad z tylnej ściany do głębokiej niecki, płaskorzeźba z łodzią, wolne zombie'),
            room('Mourners\' Passage', (27, 9, 34, 24), 'korytarz z zalanej krypty do komnaty grobowej'),
            room("Lord's Tomb", (14, 26, 38, 38), 'podwyższenie (poziom 1), sarkofag pana rodu, ołtarz, kandelabry, skrzynia'),
            room('Sealed Catacombs', (1, 31, 12, 38), 'za kratą – widać, nie da się wejść (klucz w przyszłości)'),
        ],
        'entry': [3.5, 4.5], 'exit': [3, 4],
        'links': [{'at': [3, 1], 'to': 'grobowiec', 'arrive': [32.5, 36.5], 'kind': 'stairs_up'}],
        'objects': [
            {'prop': 'wodospad_scienny', 'at': [11.5, 4.5], 'note': 'woda z kamiennej rynny w tylnej ścianie spada do niecki'},
            {'prop': 'plaskorzezba_3', 'at': [0.5, 14.5], 'note': 'łódź na falach – zalana krypta, lewa ściana'},
            {'prop': 'plaskorzezba_3', 'at': [24.5, 25.5], 'note': 'łódź – komnata grobowa, ściana za sarkofagiem'},
            {'prop': 'krata_zelazna', 'at': [6, 30.5], 'note': 'zamknięta; za nią katakumby'},
        ],
    }
    route = [[(3.5, 4.5), (5, 6), (12, 11), (26, 11), (32.5, 12), (32.5, 24), (29, 28), (29, 33), (20, 30), (21.5, 25), (14, 22), (5.5, 24), (5.5, 29.5)]]
    return finish(p, meta), None, route


# ======================================================================= JASKINIA – poziom 1 (40×40)
def jaskinia():
    p = Plan(40, 40)
    p.blob(9.0, 8.0, 8.4, 7.2, seed=1)                       # Wylot ~18×16
    p.rect(2, 1, 5, 3); p.put(3, 2, 'E')
    p.tunnel([(16, 6), (21, 6), (24, 9)], w=3, seed=2)        # Kręta galeria
    p.blob(26.0, 12.5, 5.0, 4.0, seed=3)
    p.blob(26.0, 12.5, 3.2, 2.4, '1', seed=4, only='.')
    p.cells([(24, 9), (25, 9)], '/'); p.cells([(27, 15), (28, 15)], '/')
    p.tunnel([(27, 16), (24, 19), (20, 21)], w=3, seed=5)
    p.blob(27.0, 29.0, 11.0, 9.2, seed=6, rough=0.14)        # Podziemne jeziorko ~22×19
    p.blob(27.0, 28.5, 8.4, 6.8, '~', seed=7, only='.')
    p.blob(27.0, 28.2, 5.8, 4.4, 'w', seed=8, only='~')
    p.tunnel([(16, 22), (19, 22)], w=3, seed=9)
    p.blob(12.0, 24.0, 4.6, 3.6, seed=10)                     # zakole z naciekami (pętla wokół jeziorka z zachodu)
    p.tunnel([(11, 27), (13, 33), (18, 36)], w=3, seed=11)
    p.rect(30, 37, 33, 38)                                    # zejście szybem na poziom 2 (przy dolnej krawędzi)
    for v in range(36, 39):
        for u in range(28, 35):
            if p.g[v][u] == '#':
                p.g[v][u] = '.'
    meta = {
        'id': 'jaskinia', 'name': 'Ironroot Cave', 'size': [40, 40], 'level': 1,
        'wall': 'skala_sciana', 'floor': 'skala_dno',
        'materials': [{'rect': [16, 19, 38, 38], 'mat': 'mul'}],
        'rooms': [
            room('Cave Mouth', (1, 1, 17, 15), 'dzienne światło, mech i paprocie'),
            room('Winding Gallery', (16, 5, 31, 21), 'stalagmity, nacieki, dno na dwóch poziomach (1, /)'),
            room('Dripstone Bend', (7, 20, 17, 37), 'zakole z naciekami – pętla wokół jeziorka'),
            room('Still Pool', (16, 19, 38, 38), 'jeziorko, kapanie, brzeg dookoła'),
            room('Shaft Down', (28, 36, 34, 38), 'zejście szybem na poziom 2'),
        ],
        'entry': [3.5, 2.5], 'exit': [3, 2],
        'links': [{'at': [31, 38], 'to': 'jaskinia_2', 'arrive': [4.5, 3.5], 'kind': 'shaft_down'}],
    }
    route = [[(3.5, 2.5), (10, 8), (18, 6), (24.5, 9.5), (26, 12.5), (27.5, 15.5), (21, 21), (18, 22), (19, 28), (24, 36), (31, 38)],
             [(17, 22), (12, 24), (12, 30), (18, 36)]]
    return finish(p, meta), None, route


# ======================================================================= JASKINIA – poziom 2 (40×40)
def jaskinia_2():
    p = Plan(40, 40)
    p.blob(10.0, 6.5, 8.6, 5.4, seed=21)                     # Brzeg przepaści (przybycie z szybu)
    p.rect(2, 2, 6, 4); p.put(4, 3, 'E')
    p.blob(27.0, 8.0, 10.0, 6.2, seed=22)
    p.rect(14, 4, 20, 9)
    # przepaść: 4 rzędy (v=15..18) przez całą szerokość, otwarte brzegi; kładka 1×4 w kolumnie u=20
    p.rect(1, 13, 38, 14, '.')
    p.rect(1, 13, 1, 14, '#')
    p.rect(1, 15, 38, 18, '_')
    p.rect(1, 19, 38, 20, '.')
    p.cells([(20, 15), (20, 16), (20, 17), (20, 18)], '.')
    for v in (13, 14, 19, 20):                                # brzegi nieregularne
        for u in range(1, 39):
            if (u * 7 + v * 3) % 11 == 0:
                p.g[v][u] = '#' if v in (13, 20) else p.g[v][u]
    p.blob(20.0, 29.5, 14.0, 9.4, seed=23, rough=0.12)       # Komora kryształów ~28×19
    p.rect(35, 22, 35, 38, '#')                               # ściana gniazda
    p.blob(37.0, 30.0, 1.9, 8.6, seed=24, rough=0.1)          # Gniazdo pająków (ślepy zaułek)
    p.rect(35, 34, 35, 35)                                    #   wąskie wejście (zamyka pajęczyna)
    p.rect(36, 22, 38, 38, '#'); p.blob(37.0, 30.0, 1.9, 8.6, seed=24, rough=0.1)
    p.rect(30, 34, 36, 35)                                    #   wąskie wejście do gniazda (2 kafle, zamyka pajęczyna)
    p.rect(1, 31, 4, 33)                                      # tunel górniczy na poziom 3 (zachód)
    meta = {
        'id': 'jaskinia_2', 'name': 'Ironroot Cave – The Chasm', 'size': [40, 40], 'level': 2,
        'wall': 'skala_sciana', 'floor': 'skala_dno',
        'rooms': [
            room('Chasm Ledge', (1, 1, 38, 14), 'przybycie z szybu, stalagmity, brzeg przepaści'),
            room('The Chasm', (1, 13, 38, 20), 'przepaść 4 kafle; kładka linowa (u=20) – jedyne przejście dalej'),
            room('Crystal Hollow', (6, 21, 34, 38), 'świecące kryształy i grzyby, pająki kryształowe'),
            room('Spider Nest', (35, 22, 38, 38), 'pajęczyny, kokony, ślepy zaułek ze skrzynią; wejście zamyka sieć'),
            room('Old Mine Tunnel', (1, 30, 6, 34), 'tunel górników na poziom 3'),
        ],
        'entry': [4.5, 3.5], 'exit': [4, 3],
        'links': [{'at': [4, 2], 'to': 'jaskinia', 'arrive': [30.5, 36.5], 'kind': 'shaft_up'},
                  {'at': [1, 31], 'to': 'jaskinia_3', 'arrive': [36.5, 3.5], 'kind': 'tunnel'}],
        'objects': [{'prop': 'kladka_linowa', 'at': [20.5, 17.0], 'note': 'kafle pod kładką są w planie podłogą (.), generator rysuje pod nimi otchłań'}],
    }
    route = [[(4.5, 3.5), (12, 7), (20, 12), (20, 19), (18, 26), (30, 30), (35, 34.5), (37, 26)], [(18, 26), (8, 32), (1.5, 32)]]
    return finish(p, meta), None, route


# ======================================================================= JASKINIA – poziom 3 (40×40)
def jaskinia_3():
    p = Plan(40, 40)
    p.rect(33, 1, 38, 6); p.put(36, 3, 'E')                  # wylot tunelu z poziomu 2
    p.tunnel([(35, 6), (33, 10)], w=3, seed=31)
    p.rect(4, 9, 35, 30)                                      # Wyrobisko 32×22 (poszerzone przez górników)
    p.blob(19.5, 19.5, 17.0, 12.0, seed=32, rough=0.08)
    p.rect(15, 16, 23, 22, '#')                               # filar skalny zostawiony przez górników (pętla dookoła)
    p.rect(5, 9, 10, 12, '3')                                 # półka nad wyrobiskiem (poziom 3, bez schodów) – widać, nie da się wejść
    p.blob(10.0, 34.0, 7.0, 3.6, seed=33)                     # Obóz górnika – wnęka przy dolnej krawędzi
    p.rect(8, 31, 11, 31)
    p.blob(32.0, 34.0, 5.0, 3.4, seed=34)                     # Chodnik rudy – ślepy zaułek ze skrzynią górnika
    p.rect(30, 30, 32, 31)
    meta = {
        'id': 'jaskinia_3', 'name': 'Ironroot Cave – Iron Diggings', 'size': [40, 40], 'level': 3,
        'wall': 'skala_sciana', 'floor': 'zwir_kopalni',
        'rooms': [
            room('Tunnel Mouth', (33, 1, 38, 8), 'wylot tunelu z poziomu 2'),
            room('Iron Diggings', (3, 7, 36, 31), 'tory, wózek, żyły rudy w ścianach, filar skalny w środku (pętla)'),
            room("Miner's Camp", (3, 30, 17, 38), 'legowisko, zgaszone ognisko, latarnia, skrzynia'),
            room('Ore Drift', (26, 30, 37, 38), 'boczny chodnik z bogatą żyłą rudy, skrzynia górnika'),
        ],
        'entry': [36.5, 3.5], 'exit': [36, 3],
        'links': [{'at': [36, 1], 'to': 'jaskinia_2', 'arrive': [2.5, 31.5], 'kind': 'tunnel'}],
    }
    route = [[(36.5, 3.5), (33, 10), (27, 13), (12, 14), (8, 22), (12, 27), (10, 33)], [(12, 27), (27, 26), (31, 32), (32, 35)], [(27, 26), (28, 18), (27, 13)]]
    return finish(p, meta), None, route


PLANS = [grobowiec, grobowiec_2, jaskinia, jaskinia_2, jaskinia_3]


# ======================================================================= zasłanianie (izometria)
WALL_LOW_BAND = 2      # ściany w pasie 2 kafli przy dolnych krawędziach (duże u / duże v) generator obniża do ~8 px


def occlusion(js):
    """0 = widoczny, 1 = częściowo zasłonięty, 2 = zasłonięty przez wysoką ścianę bliżej kamery.
    Kamera patrzy od strony dużych u+v; ściana (u+1,v+1) i (u+2,v+2) przykrywa kafel w całości,
    (u+1,v) i (u,v+1) – w połowie (obie naraz = w całości)."""
    rows = js['rows']; W, H = js['size']

    def tall(u, v):
        if not (0 <= u < W and 0 <= v < H):
            return False
        if rows[v][u] != '#':
            return False
        return not (u >= W - WALL_LOW_BAND or v >= H - WALL_LOW_BAND)
    occ = [[0] * W for _ in range(H)]
    for v in range(H):
        for u in range(W):
            if rows[v][u] == '#':
                continue
            full = tall(u + 1, v + 1) or tall(u + 2, v + 2) or (tall(u + 1, v) and tall(u, v + 1))
            part = tall(u + 1, v) or tall(u, v + 1) or tall(u + 2, v + 1) or tall(u + 1, v + 2)
            occ[v][u] = 2 if full else (1 if part else 0)
    return occ


# ======================================================================= podgląd
COLORS = {'#': (52, 50, 58), '.': (172, 160, 136), '1': (196, 186, 160), '2': (214, 206, 182), '3': (230, 224, 204),
          '/': (156, 116, 74), '~': (96, 150, 176), 'w': (40, 82, 126), '_': (8, 8, 10), 'E': (110, 180, 90)}


def font(sz, bold=True):
    f = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    return ImageFont.truetype(f, sz)


def draw_plan(js, route=None, scale=2, markers=True, title=None):
    T = 16
    W, H = js['size']
    pad = 28
    im = Image.new('RGB', (W * T + 2 * pad, H * T + 2 * pad + 22), (34, 34, 40))
    d = ImageDraw.Draw(im)
    for v, r in enumerate(js['rows']):
        for u, c in enumerate(r):
            x, y = pad + u * T, pad + 22 + v * T
            d.rectangle((x, y, x + T - 1, y + T - 1), fill=COLORS[c])
            if c not in '#_':
                d.rectangle((x, y, x + T - 1, y + T - 1), outline=tuple(max(0, k - 22) for k in COLORS[c]))
    for m in js.get('materials', []):
        u0, v0, u1, v1 = m['rect']
        for v in range(v0, v1 + 1):
            for u in range(u0, u1 + 1):
                if js['rows'][v][u] in '.123':
                    x, y = pad + u * T, pad + 22 + v * T
                    col = {'gruz': (128, 118, 104), 'mul': (120, 104, 78), 'zwir_kopalni': (150, 136, 112)}.get(m['mat'])
                    if col:
                        d.rectangle((x + 3, y + 3, x + T - 4, y + T - 4), fill=col)
    occ = occlusion(js)
    for v in range(H):
        for u in range(W):
            if occ[v][u]:
                x, y = pad + u * T, pad + 22 + v * T
                for k in range(0, T, 4 if occ[v][u] == 2 else 8):
                    d.line((x + k, y, x, y + k), fill=(70, 60, 90)); d.line((x + T - 1, y + k, x + k, y + T - 1), fill=(70, 60, 90))
    P = lambda u, v: (pad + u * T, pad + 22 + v * T)
    if markers:
        for o in js.get('objects', []):
            x, y = P(*o['at']); d.rectangle((x + 4, y + 4, x + 11, y + 11), fill=(120, 96, 200), outline=(20, 20, 30))
        for l in js.get('lights', []):
            x, y = P(*l['at']); d.ellipse((x + 3, y + 3, x + 12, y + 12), fill=(240, 170, 70) if l['kind'] not in ('crystal', 'fungus') else (110, 200, 255), outline=(20, 20, 30))
        for mb in js.get('mobs', []):
            x, y = P(*mb['at']); d.ellipse((x + 2, y + 2, x + 13, y + 13), fill=(210, 60, 50), outline=(20, 20, 30))
        for lt in js.get('loot', []):
            x, y = P(*lt['at']); d.rectangle((x + 3, y + 3, x + 12, y + 12), fill=(250, 220, 40), outline=(20, 20, 30))
    if route:
        routes = route if isinstance(route[0], list) else [route]
        for k, rt in enumerate(routes):
            pts = [(pad + u * T, pad + 22 + v * T) for u, v in rt]
            d.line(pts, fill=(255, 255, 255), width=3, joint='curve')
            d.line(pts, fill=(230, 60, 60) if k == 0 else (240, 150, 60), width=1)
        x, y = pad + js['entry'][0] * T, pad + 22 + js['entry'][1] * T
        d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(110, 220, 90), outline=(0, 0, 0))
    for l in js.get('links', []):
        x, y = pad + (l['at'][0] + .5) * T, pad + 22 + (l['at'][1] + .5) * T
        d.polygon([(x, y - 8), (x + 8, y), (x, y + 8), (x - 8, y)], fill=(80, 220, 220), outline=(0, 0, 0))
        lab = ('▼ ' if 'down' in l['kind'] or l['kind'] == 'tunnel' else '▲ ') + l['to']
        d.text((x + 10, y - 6), lab, font=font(10), fill=(120, 240, 240))
    f = font(11)
    for r in js['rooms']:
        u0, v0, u1, v1 = r['rect']
        cx, cy = pad + (u0 + u1 + 1) / 2 * T, pad + 22 + (v0 + v1 + 1) / 2 * T
        tw = d.textlength(r['name'], font=f)
        d.rectangle((cx - tw / 2 - 3, cy - 8, cx + tw / 2 + 3, cy + 7), fill=(20, 20, 26))
        d.text((cx - tw / 2, cy - 7), r['name'], font=f, fill=(250, 240, 210))
    d.text((pad, 8), title or f"{js['name']}  – poziom {js.get('level', 1)}  ({W}×{H})", font=font(14), fill=(240, 240, 240))
    # osie
    d.text((pad + W * T - 40, pad + 6), 'u →', font=font(10, False), fill=(200, 200, 200))
    d.text((6, pad + 22 + H * T - 14), 'v ↓', font=font(10, False), fill=(200, 200, 200))
    return im.resize((im.width * scale, im.height * scale), Image.NEAREST)


def main(write_json=True):
    os.makedirs(os.path.join(ROOT, 'plany'), exist_ok=True)
    out = {}
    for fn in PLANS:
        js, _, route = fn()
        out[js['id']] = (js, route)
        if write_json:
            with open(os.path.join(ROOT, 'plany', f"{js['id']}.json"), 'w', encoding='utf-8') as f:
                json.dump(js, f, ensure_ascii=False, indent=1)
    return out


def occ_report(js):
    occ = occlusion(js)
    fl = [(u, v) for v in range(js['size'][1]) for u in range(js['size'][0]) if js['rows'][v][u] not in '#_w']
    full = sum(occ[v][u] == 2 for u, v in fl); part = sum(occ[v][u] == 1 for u, v in fl)
    return f"{js['id']}: kafli podłogi {len(fl)}, zasłoniętych {full} ({100*full//len(fl)}%), częściowo {part}"


if __name__ == '__main__':
    res = main()
    for k, (js, route) in res.items():
        print(occ_report(js))
    for k, (js, route) in res.items():
        draw_plan(js, route).save(os.path.join(ROOT, 'preview', 'koncepcja', f'plan_szkic_{k}.png'))
