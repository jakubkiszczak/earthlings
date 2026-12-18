"""Glastemia „Podziemia” – pierwsze przykładowe widoki (faza 0): wycinki komnat w rzucie gry i w podziemnym oświetleniu.

Sceny budowane silnikiem wokseli (src/engine/engine.py, poświata wyłączona: BAKE_GLOW=False), skala gry:
1 kafel 64×32 = 16×16 wokseli, poziom 24 px = 12 wokseli, wysokie ściany 72 px = 36 wokseli.
Moby wklejone z ref/mobs (wzorzec skali). Oświetlenie jak w SPEC G: wszystko × 0,35,
plamy światła (pochodnia ~#ffb060, kryształ ~#70c8ff) schodkowo z ditheringiem; płomienie, kryształy i woda wodospadu emisyjne.

Wynik: preview/koncepcja/widok_{a,b,c}_x2.png (+ _dzien_x2.png bez oświetlenia, do porównania).
"""
import math
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'engine'))
import engine as E                                # noqa: E402
from engine import (STONE, PLINTH, PILLAR, WATER, FOAM, DEEPW, FLAME, GLOW, CRYST, ROCK, ROCKDK, WAX, POST,  # noqa: E402
                    IRON, BONE, MOSS, WOOD, PLANK, ROPE, COAL, value_noise)

E.BAKE_GLOW = False
ROOT = os.path.dirname(HERE)
REF = os.environ.get('GLASTEMIA_REF', '/home/claude/brief_podz/brief_podziemia/ref')

# ---------------------------------------------------------------- materiały podziemi
SLAB, SLABD, MUD, PLAST, OCHRE, REDO, CHAR, LAPIS, DUSTM, CAVEF, CAVEFD, FERN, RUST, WSLAB, WSEAM, WRIP, WFALL, WFALL2, WFOAM = range(120, 139)
E.PAL.update({
    SLAB:  [(98, 94, 96), (92, 88, 92), (104, 100, 100)],            # płyty grobowca (ciemne)
    SLABD: [(62, 58, 66), (58, 54, 62), (66, 62, 70)],               # spoiny z kurzem
    MUD:   [(96, 84, 66), (88, 78, 60), (104, 92, 72)],              # muł
    PLAST: [(196, 178, 142), (186, 168, 134), (204, 186, 150)],      # wyblakły tynk malowideł
    OCHRE: [(184, 128, 62), (172, 118, 56), (194, 138, 70)],         # ochra
    REDO:  [(152, 66, 48), (142, 60, 44), (160, 74, 54)],            # czerwień żelazowa
    CHAR:  [(62, 52, 52), (56, 48, 48), (70, 58, 58)],               # węgiel drzewny
    LAPIS: [(66, 98, 126), (60, 90, 118), (74, 106, 134)],           # wyblakły błękit
    DUSTM: [(150, 144, 136), (142, 136, 130), (158, 152, 144)],
    CAVEF: [(88, 84, 90), (82, 78, 86), (94, 90, 96)],               # dno jaskini
    CAVEFD: [(64, 60, 76), (60, 56, 72), (70, 66, 80)],              # skała w cieniu – chłodny fiolet
    FERN:  [(78, 120, 58), (70, 110, 52), (88, 130, 64)],
    RUST:  [(132, 86, 62), (122, 78, 56), (140, 94, 68)],            # ruda żelaza
    WSLAB: [(62, 86, 96), (58, 82, 92), (66, 90, 100)],              # płyta pod wodą po kostki
    WSEAM: [(40, 58, 72), (38, 54, 68), (44, 62, 76)],               # spoina pod wodą
    WRIP:  [(150, 186, 196), (140, 178, 190), (160, 194, 204)],      # zmarszczka / odblask
    WFALL: [(112, 168, 200), (104, 160, 194), (120, 176, 206)],      # wodospad
    WFALL2: [(78, 132, 172), (72, 124, 164), (84, 140, 178)],
    WFOAM: [(222, 238, 244), (210, 230, 238), (232, 244, 248)],
})
E.ROCKY = list(getattr(E, 'ROCKY', [])) + [CAVEF, CAVEFD]
# mroczniejsza paleta podziemi: ciemniejszy, chłodniejszy kamień i skała (zamiast jasnego kamienia z powierzchni)
E.PAL[STONE] = [(108, 106, 114), (100, 98, 108), (114, 112, 120)]
E.PAL[PLINTH] = [(84, 82, 94), (78, 76, 88), (90, 88, 100)]
E.PAL[PILLAR] = [(122, 120, 126), (114, 112, 120), (128, 126, 132)]
E.PAL[ROCK] = [(98, 92, 94), (90, 86, 90), (104, 98, 100)]
RELIEF, RELBG = 139, 140
E.PAL[RELIEF] = [(134, 130, 136), (126, 122, 130), (140, 136, 142)]   # wypukły motyw płaskorzeźby
E.PAL[RELBG] = [(82, 80, 90), (78, 76, 86), (86, 84, 94)]         # gładkie, ciosane tło płyty
WALL_H = 36


# ---------------------------------------------------------------- pomocnicze
class S:
    def __init__(s, n, z, seed=1):
        E.N, E.Z = n, z
        s.N, s.Z = n, z
        s.G = np.zeros((n, n, z), np.int16)
        s.A = np.ones((n, n, z), np.float32)
        s.r = np.random.default_rng(seed)
        s.lights = []           # (x, y, z, promień w wokselach, kolor)
        s.mobs = []             # (plik, komórka, kotwica, klatka, x, y, z)

    def fill(s, x0, x1, y0, y1, z0, z1, m):
        s.G[max(0, int(x0)):int(x1) + 1, max(0, int(y0)):int(y1) + 1, max(0, int(z0)):int(z1) + 1] = m

    def put(s, x, y, z, m):
        x, y, z = int(x), int(y), int(z)
        if 0 <= x < s.N and 0 <= y < s.N and 0 <= z < s.Z:
            s.G[x, y, z] = m

    def cyl(s, cx, cy, r, z0, z1, m, fn=None):
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            for y in range(int(cy - r - 1), int(cy + r + 2)):
                if math.hypot(x + .5 - cx, y + .5 - cy) <= r:
                    for z in range(z0, z1 + 1):
                        s.put(x, y, z, fn(x, y, z) if fn else m)

    def ell(s, c, rr, m):
        for x in range(int(c[0] - rr[0] - 1), int(c[0] + rr[0] + 2)):
            for y in range(int(c[1] - rr[1] - 1), int(c[1] + rr[1] + 2)):
                for z in range(int(c[2] - rr[2] - 1), int(c[2] + rr[2] + 2)):
                    if ((x + .5 - c[0]) / rr[0]) ** 2 + ((y + .5 - c[1]) / rr[1]) ** 2 + ((z + .5 - c[2]) / rr[2]) ** 2 <= 1:
                        s.put(x, y, z, m(x, y, z) if callable(m) else m)


def slab_floor(s, x0, x1, y0, y1, z=1, size=8):
    """płyty grobowca: spoiny co 'size' wokseli, część płyt pęknięta, kurz w spoinach"""
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            seam = (x % size == 0) or (y % size == 0)
            s.fill(x, x, y, y, 0, z, SLABD if seam else SLAB)
    for _ in range((x1 - x0) * (y1 - y0) // 90):          # pęknięcia
        x, y = s.r.integers(x0, x1), s.r.integers(y0, y1)
        for k in range(s.r.integers(3, 7)):
            s.put(x + k, y + (k // 2) * (1 if s.r.random() < .5 else 0), z, SLABD)


def mural(length, height, seed, kind='procession'):
    """starożytne malowidło: mapa materiałów (0 = brak tynku, widać mur). Tylko proste znaki i sylwetki, bez liter."""
    rng = np.random.default_rng(seed)
    M = np.full((height, length), PLAST, np.int16)
    # pasy ozdobne: zygzak u góry, kropki na dole
    for i in range(length):
        M[1 + (i // 2) % 2, i] = REDO
        M[0, i] = REDO
        if i % 4 == 1:
            M[height - 2, i] = OCHRE
        M[height - 1, i] = REDO
    if kind == 'procession':
        # procesja postaci z laskami w stronę tarczy słońca
        for k, x in enumerate(range(3, length - 12, 8)):
            col = OCHRE if k % 2 else REDO
            M[5:7, x:x + 2] = CHAR                      # głowa
            for r in range(7, height - 4):              # szata (trapez)
                w = 1 + (r - 7) // 2
                M[r, x + 1 - w // 2 - 0:x + 1 + w - w // 2] = col
            M[5:height - 4, x + 4] = CHAR               # laska
            M[5, x + 3:x + 6] = OCHRE
        cx = length - 7
        for r in range(height):
            for c in range(length - 13, length):
                d = math.hypot(c + .5 - cx, r + .5 - (height / 2))
                if d < 3.2:
                    M[r, c] = OCHRE
                elif 4.2 < d < 5.4 and (int(math.degrees(math.atan2(r - height / 2, c - cx))) // 30) % 2 == 0:
                    M[r, c] = OCHRE
        M[int(height / 2) - 1:int(height / 2) + 1, cx - 1:cx + 1] = REDO
    elif kind == 'ship':
        # łódź z wiosłami płynąca po falach (podróż do zaświatów) + rząd gwiazd
        mid = length // 2
        for c in range(mid - 9, mid + 10):
            r = height - 7 + int(abs(c - mid) / 4.5)
            M[r - 1:r + 1, c] = CHAR if abs(c - mid) < 8 else REDO
        M[5:height - 8, mid] = CHAR                    # maszt
        for r in range(6, height - 9):                 # żagiel
            M[r, mid + 1:mid + 1 + (r - 4) // 2] = LAPIS
        for k in range(-6, 7, 3):
            M[height - 6:height - 4, mid + k] = CHAR   # wiosła
        for c in range(length):
            if (c // 3) % 2 == 0:
                M[height - 4, c] = LAPIS
            else:
                M[height - 5, c] = LAPIS
        for c in range(4, length - 4, 6):
            M[4 + (c // 6) % 2, c] = OCHRE
    # łuszczący się tynk: losowe ubytki (widać kamień), więcej przy dole
    fl = value_noise(max(length, height) + 2, 5, seed)[:height, :length]
    yy = np.arange(height)[:, None] / height
    M[(fl + yy * 0.25 + rng.random((height, length)) * 0.12) > 0.92] = 0
    return M


def paint_wall(s, M, axis, pos, start, z0):
    """nanosi malowidło na lico ściany: axis='y' – ściana tylna (lico y=pos), malowidło wzdłuż x; 'x' – lico x=pos, wzdłuż y"""
    h, L = M.shape
    for r in range(h):
        for c in range(L):
            m = M[r, c]
            if not m:
                continue
            z = z0 + (h - 1 - r)
            if axis == 'y':
                s.put(start + c, pos, z, m)
            else:
                s.put(pos, start + c, z, m)


def relief(s, M, axis, pos, start, z0):
    """płaskorzeźba zamiast malowidła: płyta wpuszczona w mur o 1 woksel, motyw (procesja, łódź) zostaje na wysokości lica
    i wystaje o 1 woksel w najważniejszych miejscach (głowy, słońce, kadłub); ubytki = odłupany kamień z surowym murem."""
    h, L = M.shape
    for r in range(h):
        for c in range(L):
            z = z0 + (h - 1 - r)
            m = M[r, c]
            if axis == 'y':
                P = lambda d: (start + c, pos + d, z)
            else:
                P = lambda d: (pos + d, start + c, z)
            if m == 0:
                continue                                          # odłupane – surowy mur
            s.put(*P(0), 0)                                       # wpuszczone tło płyty
            s.put(*P(-1), RELBG)
            if m != PLAST:
                s.put(*P(0), RELIEF)                              # motyw w licu ściany
                if m in (CHAR, OCHRE) and (r + c) % 3 != 0:
                    s.put(*P(1), RELIEF)                          # najwyżej wypukłe partie


def back_walls(s, t=3, h=WALL_H, mat=STONE, base=PLINTH):
    s.fill(0, s.N - 1, 0, t - 1, 0, h, mat)
    s.fill(0, t - 1, 0, s.N - 1, 0, h, mat)
    s.fill(0, s.N - 1, t - 1, t - 1, 0, 3, base)     # cokół przy ścianie
    s.fill(t - 1, t - 1, 0, s.N - 1, 0, 3, base)
    s.fill(0, s.N - 1, 0, t - 1, h, h, PLINTH)       # gzyms
    s.fill(0, t - 1, 0, s.N - 1, h, h, PLINTH)


def torch(s, x, y, z, wall='y'):
    """pochodnia w żelaznym uchwycie przy ścianie"""
    s.put(x, y, z - 2, IRON); s.put(x, y, z - 1, WOOD); s.put(x, y, z, WOOD)
    s.put(x, y, z + 1, FLAME); s.put(x, y, z + 2, FLAME)
    s.lights.append((x + .5, y + .5, z + 1, 3 * 16, (255, 166, 86)))


def candle(s, x, y, z, light=True):
    s.put(x, y, z, WAX); s.put(x, y, z + 1, WAX); s.put(x, y, z + 2, FLAME)
    if light:
        s.lights.append((x + .5, y + .5, z + 2, 1.6 * 16, (255, 186, 110)))


def column(s, cx, cy, h=40, broken=False):
    s.fill(cx - 4, cx + 3, cy - 4, cy + 3, 2, 4, PLINTH)          # baza
    s.cyl(cx, cy, 3.1, 5, h - 4 if not broken else h // 2, PILLAR,
          fn=lambda x, y, z: PILLAR if (math.atan2(y + .5 - cy, x + .5 - cx) * 4 / math.pi) % 1 > 0.25 else STONE)  # żłobienia
    if not broken:
        s.fill(cx - 4, cx + 3, cy - 4, cy + 3, h - 3, h, PLINTH)  # głowica


def sarcophagus(s, x, y, length=24, width=12, z=2, open_=False):
    s.fill(x, x + width - 1, y, y + length - 1, z, z + 7, STONE)
    s.fill(x - 1, x + width, y - 1, y + length, z, z + 1, PLINTH)
    if open_:
        s.fill(x + 2, x + width - 3, y + 2, y + length - 3, z + 3, z + 7, 0)
        s.fill(x + width + 1, x + width + 6, y + 3, y + length - 2, z, z + 1, PLINTH)   # wieko obok
    else:
        s.fill(x - 1, x + width, y - 1, y + length, z + 8, z + 9, PLINTH)
        s.fill(x + 2, x + width - 3, y + 3, y + length - 4, z + 10, z + 10, PLINTH)
        for k in range(y + 4, y + length - 4, 4):                 # proste znaki geometryczne na boku
            s.put(x + width - 1, k, z + 4, SLABD)
            s.put(x + width - 1, k + 1, z + 5, SLABD)


def add_mob(s, fname, cell, anchor, frame, x, y, z=2):
    s.mobs.append((fname, cell, anchor, frame, x, y, z))


# ---------------------------------------------------------------- render + oświetlenie
def project(s, x, y, z):
    return int(2 * (x - y) + 2 * s.N), int(x + y - 2 * z + 2 * s.Z)


BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0
EMISSIVE_COLS = None


def render(s, lit=True):
    img = E.render(s.G, s.A)
    T = E.render.last_T.reshape(img.shape[:2])
    H, W = img.shape[:2]
    out = Image.fromarray(img)
    # moby (bez przesłaniania – stoją na otwartej podłodze)
    mob_mask = np.zeros((H, W), bool)
    for fname, cell, anchor, frame, x, y, z in s.mobs:
        sh = Image.open(os.path.join(REF, 'mobs', fname)).convert('RGBA')
        fr = sh.crop((frame * cell[0], 0, (frame + 1) * cell[0], cell[1]))
        px, py = project(s, x, y, z)
        out.alpha_composite(fr, (px - anchor[0], py - anchor[1]))
        a = np.array(fr)[..., 3] > 0
        y0, x0 = py - anchor[1], px - anchor[0]
        ys, xs = np.nonzero(a)
        ok = (ys + y0 >= 0) & (ys + y0 < H) & (xs + x0 >= 0) & (xs + x0 < W)
        mob_mask[ys[ok] + y0, xs[ok] + x0] = True
        T[ys[ok] + y0, xs[ok] + x0] = z + 10           # moby: oświetlane jak punkt nad podłogą
    rgb = np.array(out).astype(np.float32)
    if not lit:
        return Image.fromarray(rgb.astype(np.uint8))
    # pozycja w świecie każdego piksela z bufora głębi silnika (t = z punktu)
    py_, px_ = np.mgrid[0:H, 0:W]
    sx = px_ - 2 * s.N + 0.5; sy = py_ - 2 * s.Z + 0.5
    a = (sy + sx / 2) / 2; b = (sy - sx / 2) / 2
    t = np.where(T > -1e8, T, 0)
    wx, wy, wz = a + t, b + t, t
    light = np.zeros((H, W, 3), np.float32)
    for (lx, ly, lz, R, col) in s.lights:
        d = np.sqrt((wx - lx) ** 2 + (wy - ly) ** 2 + ((wz - lz) * 0.6) ** 2)
        k = np.clip(1 - d / R, 0, 1) ** 1.35
        # schodki co 1/4 + dithering Bayera tylko w wąskim pasie na granicy schodka
        th = BAYER[py_ % 4, px_ % 4]
        fk = k * 4
        base = np.floor(fk)
        q = (base + ((fk - base) > 0.5 + (th - 0.5) * 0.45)) / 4
        light += q[..., None] * (np.array(col, np.float32) / 255.0)[None, None, :] * 0.72
    amb = np.array([0.27, 0.30, 0.40], np.float32)      # średnio ok. 0,32 (SPEC: ×0,35), chłodniej
    f = amb[None, None, :] + light
    lit_rgb = rgb[..., :3] * f
    # emisyjne: płomień, poświata latarni, kryształy, piana wodospadu w świetle – bez przyciemniania
    em = np.zeros((H, W), bool)
    for m in (FLAME, GLOW, CRYST, WFOAM):
        for c in E.PAL[m]:
            em |= (np.abs(rgb[..., :3] - np.array(c, np.float32)).sum(-1) < 30)
    em &= ~mob_mask
    lit_rgb[em] = rgb[em, :3]
    outa = np.dstack([np.clip(lit_rgb, 0, 255), rgb[..., 3]])
    bg = outa[..., 3] == 0
    outa[bg] = (6, 6, 10, 255)
    return Image.fromarray(outa.astype(np.uint8))


# ---------------------------------------------------------------- sceny
def scena_a():
    """Zalana krypta: wodospad z tylnej ściany do głębokiej niecki, woda po kostki, malowidło z łodzią na lewej ścianie,
    zatopiony sarkofag, świece na cokole, zombie brodzący w wodzie."""
    s = S(104, 52, seed=3)
    back_walls(s)
    slab_floor(s, 3, 103, 3, 103)
    # płytka woda (~) po kostki: przez wodę widać płyty i spoiny (woda = przyciemniony, chłodny kolor płyty)
    for x in range(3, 104):
        for y in range(3, 104):
            under = s.G[x, y, 1]
            s.put(x, y, 1, WSLAB if under == SLAB else WSEAM)
    for _ in range(60):                                          # zmarszczki na wodzie
        x, y = s.r.integers(4, 100), s.r.integers(4, 100)
        s.put(x, y, 1, WRIP); s.put(x + 1, y, 1, WRIP)
    s.ell((36, 15, 1.0), (14, 10, 1.2), lambda x, y, z: DEEPW)
    # wodospad: woda wylewa się z pękniętego kamiennego kanału wysoko w tylnej ścianie i spada do niecki
    s.fill(31, 41, 0, 2, 27, 31, 0)                             # wnęka kanału
    s.fill(29, 43, 0, 2, 26, 26, PLINTH)
    s.fill(29, 43, 3, 6, 25, 26, PLINTH)                        # wysunięta rynna (warga)
    s.fill(29, 30, 3, 6, 27, 28, PLINTH); s.fill(42, 43, 3, 6, 27, 28, PLINTH)
    s.fill(31, 41, 3, 6, 26, 26, WFALL)                         # woda w rynnie
    nzw = value_noise(64, 6, 21)
    for x in range(31, 42):
        for z in range(2, 26):
            v = nzw[x, z]
            m = WFOAM if (v > 0.66 or z < 6 or (x in (31, 41) and z % 3)) else (WFALL if v > 0.38 else WFALL2)
            s.put(x, 7, z, m)
            if z > 18:
                s.put(x, 6, z, WFALL)
    for x in range(25, 48):                                       # piana i rozbryzg u podnóża
        for y in range(5, 15):
            d = math.hypot(x - 36, (y - 8) * 1.6)
            if d < 10 and (x * 3 + y) % 4 != 0:
                s.put(x, y, 1 if d > 6 else 2, WFOAM)
    # płaskorzeźba na lewej ścianie (lico x=3): łódź na falach
    relief(s, mural(46, 17, 11, 'ship'), 'x', 2, 30, 10)
    # płaskorzeźba na tylnej ścianie obok wodospadu: procesja
    relief(s, mural(26, 17, 12, 'procession'), 'y', 2, 52, 10)
    # zatopiony sarkofag, przewrócona kolumna, świece
    sarcophagus(s, 66, 40, 24, 12, z=1)
    s.cyl(18, 74, 3.1, 2, 4, PILLAR)
    for x in range(12, 34):
        s.cyl(x, 74, 3.0, 2, 4, PILLAR) if False else None
    s.fill(10, 36, 71, 77, 2, 6, PILLAR)
    s.fill(3, 12, 50, 62, 2, 9, PLINTH)                        # cokół przy ścianie
    for (x, y) in ((6, 52), (8, 56), (6, 59)):
        candle(s, x, y, 10)
    torch(s, 3, 26, 22, 'x')
    torch(s, 70, 3, 22, 'y')
    s.lights.append((36, 9, 6, 2.5 * 16, (110, 170, 210)))      # chłodny odblask wodospadu
    add_mob(s, 'npc_zombie_S.png', (82, 93), (41, 82), 0, 56, 76, 2)
    return s


def scena_b():
    """Sala kolumn → komnata grobowa: dwa rzędy kolumn, sarkofagi (zamknięty, otwarty), malowidło z procesją na tylnej ścianie,
    pochodnie, pajęczyna w rogu, szkielety."""
    s = S(104, 56, seed=5)
    back_walls(s)
    slab_floor(s, 3, 103, 3, 103)
    relief(s, mural(60, 17, 21, 'procession'), 'y', 2, 20, 11)
    relief(s, mural(40, 17, 22, 'ship'), 'x', 2, 24, 11)
    for cy in (22, 58, 94):
        column(s, 28, cy, 44)
    column(s, 64, 22, 44)
    column(s, 64, 58, 44, broken=True)
    s.fill(70, 86, 60, 66, 2, 7, PILLAR)                       # leżący kawałek kolumny
    sarcophagus(s, 40, 30, 24, 12)
    sarcophagus(s, 40, 66, 24, 12, open_=True)
    sarcophagus(s, 80, 20, 24, 12)
    torch(s, 3, 40, 22, 'x'); torch(s, 3, 80, 22, 'x'); torch(s, 50, 3, 22, 'y'); torch(s, 92, 3, 22, 'y')
    for x in range(3, 12):                                       # pajęczyna w rogu (biała nić – na razie woksele)
        pass
    for (x, y) in ((88, 30), (90, 34)):
        s.put(x, y, 2, BONE); s.put(x + 1, y, 2, BONE)
    add_mob(s, 'npc_szkielet_S.png', (82, 93), (41, 82), 0, 60, 86, 2)
    add_mob(s, 'npc_szkielet_S.png', (82, 93), (41, 82), 3, 90, 56, 2)
    return s


def scena_c():
    """Jaskinia: przepaść 4 kafle szeroka z kładką linową 1×4, kryształy po drugiej stronie, latarnia górnika
    na słupku, stalagmity, kałuża; pająk jaskiniowy czeka za kładką."""
    n = 136
    s = S(n, 64, seed=7)
    L = 12                                                      # dno jaskini na poziomie 1 (przepaść poniżej)
    nz = value_noise(n, 7, 3)
    nz2 = value_noise(n, 17, 4)
    for x in range(n):
        for y in range(n):
            s.fill(x, x, y, y, 0, L, CAVEF if nz2[x, y] > 0.35 else CAVEFD)
    # ściany jaskini: nieregularne, warstwowe, chłodny fiolet w szczelinach
    for x in range(n):
        for y in range(n):
            back = min(x, y)
            hh = int(L + 34 + 10 * nz[(x * 3) % n, (y * 3) % n])
            if back < 4 + int(5 * nz[x, (y + 40) % n]):
                for z in range(L, min(hh, 63)):
                    s.put(x, y, z, CAVEFD if (z + int(nz2[x, y] * 6)) % 7 == 0 else ROCK)
    # przepaść 4 kafle (64 woksele) wzdłuż osi x; kładka przechodzi wzdłuż y
    y0, y1 = 36, 99
    for x in range(6, n):
        e0 = y0 + int(4 * nz[x, 5]); e1 = y1 - int(4 * nz[x, 60])
        s.G[x, e0:e1 + 1, :L + 1] = 0
    bx = 64
    for y in range(y0 - 2, y1 + 3):
        sag = int(5 * math.sin(math.pi * (y - y0 + 2) / (y1 - y0 + 4)))
        z = L - sag
        if (y - y0) % 4 != 3:
            s.fill(bx - 5, bx + 4, y, y, z, z, PLANK if (y // 4) % 3 else WOOD)
        s.put(bx - 6, y, z + 5, ROPE); s.put(bx + 5, y, z + 5, ROPE)
        if y % 6 == 0:
            for k in range(1, 5):
                s.put(bx - 6, y, z + k, ROPE); s.put(bx + 5, y, z + k, ROPE)
    for y in (y0 - 4, y1 + 3):
        for x in (bx - 7, bx + 5):
            s.fill(x, x + 1, y, y + 1, L + 1, L + 9, WOOD)
    # kryształy po drugiej stronie (w głębi komory kryształów)
    for (cx, cy, h) in ((100, 112, 24), (107, 116, 15), (96, 120, 12), (26, 114, 18), (32, 120, 10), (116, 104, 10)):
        for k in range(h):
            r = max(0.6, 2.4 * (1 - k / h))
            s.cyl(cx + k * 0.15, cy - k * 0.1, r, L + 1 + k, L + 1 + k, CRYST)
    s.lights.append((100, 114, L + 8, 3.2 * 16, (112, 200, 255)))
    s.lights.append((28, 116, L + 8, 2.6 * 16, (112, 200, 255)))
    # latarnia górnika na słupku kładki
    s.put(bx - 7, y0 - 4, L + 10, IRON); s.put(bx - 7, y0 - 4, L + 11, GLOW); s.put(bx - 7, y0 - 4, L + 12, IRON)
    s.lights.append((bx - 7, y0 - 4, L + 11, 4 * 16, (255, 176, 96)))
    for (cx, cy, h) in ((22, 22, 28), (104, 16, 20), (30, 108, 22), (122, 124, 14), (44, 18, 12)):
        for k in range(h):
            s.cyl(cx, cy, max(0.6, 3.8 * (1 - k / h) ** 1.3), L + 1 + k, L + 1 + k, ROCK if k % 5 else CAVEFD)
    for x in range(82, 98):
        for y in range(14, 26):
            if math.hypot(x - 90, (y - 20) * 1.4) < 7:
                s.put(x, y, L, WSLAB if (x + y) % 5 else WRIP)
    for (x, y) in ((10, 30), (12, 34), (30, 8), (34, 10)):      # mech przy ścianie
        s.put(x, y, L + 1, MOSS)
    add_mob(s, 'mob_pajak_jaskiniowy_SE.png', (216, 156), (108, 104), 0, 92, 116, L + 1)
    return s


def main(only='abc'):
    out = os.path.join(ROOT, 'preview', 'koncepcja')
    for name, fn in (('a', scena_a), ('b', scena_b), ('c', scena_c)):
        if name not in only:
            continue
        s = fn()
        day = render(s, lit=False)
        night = render(s, lit=True)
        day.resize((day.width * 2, day.height * 2), Image.NEAREST).save(os.path.join(out, f'widok_{name}_dzien_x2.png'))
        night.resize((night.width * 2, night.height * 2), Image.NEAREST).save(os.path.join(out, f'widok_{name}_x2.png'))
        print(name, day.size, flush=True)


if __name__ == '__main__':
    main(*sys.argv[1:])
