"""Podziemia: katakumby pod kryptą cmentarza (2 poziomy) i jaskinia Ironroot pod Stormhornem (3 poziomy).

Układ, materiały i obiekty – paczka tools/podziemia_pack (kopia potrzebnych części art_source/podziemia_v1: plany/*.json, materialy/, props/); rysowanie jak w makiecie paczki
(src/makieta.py): rzut 2:1, ściany 72 px, światło schodkowe z ditheringiem. Wynik na poziom, jak każde wnętrze:
assets/generated/world/<katalog>/ ground.webp, bands.webp (ściany, podwyższenia, obiekty i klatki animacji), pick.png, walk.png
(kanał R – wysokość + 1, kanał G – czy pole nie zasłania widoku), water_*.png (puste), meta.json (+ anims) oraz wpisy
interiors w world.json (wejścia, przejścia, potwory, światła, skrzynie).

Uruchomienie: .venv/bin/python tools/dungeons.py [klucz …]   (bez argumentów – wszystkie poziomy)"""
import json
import math
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'tools' / 'podziemia_pack'
OUT = ROOT / 'assets' / 'generated' / 'world'
sys.path.insert(0, str(SRC / 'src'))
import props_jaskinia  # noqa: E402,F401  (rejestruje palety materiałów świecących)
from widoki import E  # noqa: E402
from plany_obiekty import foot  # noqa: E402

TILE, TW, TH, LV = 32, 64, 32, 24
WALL_H, WALL_LOW, BASE = 72, 8, 48
CELL = 4
BG = (10, 10, 14)
AMB, INTEN, STEPS, BAND = 0.56, .78, 4, .3
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 + 1 / 32
LIGHTC = {'torch': (255, 176, 96), 'candle': (255, 190, 120), 'crystal': (112, 200, 255), 'fungus': (110, 230, 200), 'daylight': (226, 234, 255)}
EMIS = {tuple(int(x) for x in c) for m in E.EMISSIVE for c in E.PAL.get(m, [])}
# leżą płasko na podłodze – rysowane w terenie, pod postaciami
FLAT = {'kaluza_1', 'kaluza_2', 'tory_1', 'tory_2', 'zejscie_w_dol', 'szyb_w_dol', 'kosci_zwierzat', 'kladka_linowa'}
# brama z pajęczyny: bez pająków w jaskini nie ma czego pilnować, a zamykałaby skrzynię w gnieździe
SKIP = {'pajeczyna_jaskinia_1', 'pajeczyna_jaskinia_2'}
CHESTS = {'skrzynia_grobowa', 'skrzynia_gornika'}

# poziomy: plan, nazwa, gdzie staje bohater po przyjściu z góry (spawn), wyjście w górę (exit), potwory (kafle);
# down – zejście na poziom niżej: (miejsce, gdzie staje bohater po powrocie z dołu) – w world.json to drzwi niższego poziomu
LEVELS = {
    'crypt1': dict(
        plan='grobowiec', name='Sunken Crypt', group='crypt', level=1, spawn=(4.7, 5.6), exit=(3.0, 4.5), down=((32.5, 37.4), (32.5, 35.3)),
        mobs=[('wraith', 28, 5), ('bat', 31, 6.5), ('bat', 25, 7), ('wraith', 21, 22), ('bat', 18.5, 18), ('wraith', 31, 29), ('wraith', 27, 33.5),
              ('bat', 34, 33), ('bat', 3.5, 22), ('wraith', 6, 33.5), ('bat', 14, 35)]),
    'crypt2': dict(
        plan='grobowiec_2', name='Sunken Halls', group='crypt', level=2, spawn=(4.7, 5.0), exit=(3.0, 4.5), down=None,
        mobs=[('wraith', 12, 13.5), ('wraith', 20, 20.5), ('bat', 8, 11), ('bat', 21, 10), ('bat', 14, 21.5), ('vampire', 32.5, 14), ('wraith', 32.5, 21),
              ('bat', 36, 27.5), ('vampire', 18.5, 33), ('vampire', 26.5, 33.5)]),
    'cave1': dict(
        plan='jaskinia', name='Ironroot Cave', group='cave', level=1, spawn=(5.4, 3.6), exit=(3.5, 2.4), down=((31.5, 37.4), (31.5, 35.2)),
        mobs=[('bat', 10, 7), ('bat', 12.5, 9.5), ('bat', 15, 6.5), ('goblin', 25.5, 13), ('goblin_sniper', 27.5, 10), ('goblin', 26, 18),
              ('bat', 12, 30), ('bat', 14, 32), ('goblin', 18, 26), ('goblin_shaman', 17.5, 34), ('goblin', 22, 35.5)]),
    'cave2': dict(
        plan='jaskinia_2', name='The Chasm', group='cave', level=2, spawn=(6.3, 4.6), exit=(4.7, 2.8), down=((1.6, 32.5), (3.9, 32.5)),
        mobs=[('bat', 21, 8), ('bat', 23.5, 10), ('bat', 19, 6), ('goblin', 29, 8.5), ('goblin_sniper', 32, 10), ('goblin', 20.5, 22), ('goblin', 18, 28),
              ('goblin_shaman', 21, 30.5), ('goblin_sniper', 25, 28), ('goblin', 28, 33), ('bat', 37.5, 30), ('bat', 37.5, 33.5), ('goblin_sniper', 11, 33)]),
    'cave3': dict(
        plan='jaskinia_3', name='Iron Diggings', group='cave', level=3, spawn=(36.5, 4.6), exit=(36.5, 2.4), down=None,
        mobs=[('goblin', 33, 12), ('goblin_sniper', 27, 10), ('goblin', 25, 12), ('bat', 10, 23), ('bat', 12.5, 25.5), ('bat', 8, 26), ('goblin', 28, 27),
              ('goblin_sniper', 30.5, 24.5), ('goblin_shaman', 31, 28.5), ('goblin', 11, 31.5), ('goblin', 8, 33), ('goblin_shaman', 31, 33.5), ('goblin', 33.5, 33)]),
}
# wejście do jaskini w świecie (globalnie): wylot u stóp Stormhornu – CAVE_MOUTH w src/data/structures.ts + (0, 32);
# wejście do katakumb – drzwi krypty z world.json (crypt); back – gdzie staje bohater po wyjściu (od drzwi)
CAVE_DOOR = (4512, 1212)
BACK = {'crypt1': [36, 14], 'cave1': [0, 36]}

_py, _px = np.mgrid[0:TH, 0:TW]
_U = ((_py + .5) / 16 + (_px + .5 - 32) / 32) / 2
_V = ((_py + .5) / 16 - (_px + .5 - 32) / 32) / 2
DMASK = (_U >= 0) & (_U < 1) & (_V >= 0) & (_V < 1)
TU = np.clip((_U * 64).astype(int), 0, 63)
TV = np.clip((_V * 64).astype(int), 0, 63)


def wall_rows(h):
    return np.array([47 - k if k < 48 else 23 - ((k - 48) % 24) for k in range(h)][::-1])


_T, _S = {}, {}


def tex(name, kind):
    if (name, kind) not in _T:
        _T[(name, kind)] = np.array(Image.open(SRC / 'materialy' / f'{name}_{kind}.png').convert('RGB')).astype(np.float32)
    return _T[(name, kind)]


def sprite(prop, state, view):
    """(klatki RGBA, kotwica, opis) obiektu w danym stanie i widoku"""
    key = (prop, state, view)
    if key not in _S:
        d = SRC / 'props' / prop
        js = json.loads((d / f'{prop}.json').read_text())
        v = view if len(js['anchors']) >= view else 1
        im = np.array(Image.open(d / (f'{prop}_{state}_{v}.png' if js.get('states') else f'{prop}_{v}.png')).convert('RGBA'))
        fw = im.shape[1] // js['frames']
        _S[key] = ([im[:, k * fw:(k + 1) * fw] for k in range(js['frames'])], js['anchors'][v - 1], js)
    return _S[key]


def emissive(rgb, prop):
    em = np.zeros(rgb.shape[:2], bool)
    for c in {tuple(c) for c in np.unique(rgb.reshape(-1, 3), axis=0)} & EMIS:
        em |= np.all(rgb == np.array(c), -1)
    r = rgb.astype(np.int16)
    if prop.startswith('krysztaly'):
        em |= (r[..., 2] > 150) & (r[..., 2] > r[..., 0] + 50)
    if prop == 'wodospad_scienny':
        em |= r.min(-1) > 190
    return em


def lit(rgb, em, wu, wv, x0, y0, lights):
    """światło na pikselach wycinka (x0, y0 – położenie na obrazie, dla wzoru ditheringu)"""
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[y0:y0 + h, x0:x0 + w]
    bay = BAYER[yy % 4, xx % 4]
    L = np.full((h, w, 3), AMB, np.float32)
    L[...] *= np.array([.94, .97, 1.08], np.float32)                      # chłodny mrok
    for q in lights:
        r = q['r']
        k = np.clip(1 - np.sqrt((wu - q['at'][0]) ** 2 + (wv - q['at'][1]) ** 2) / r, 0, 1) * STEPS
        if not k.any():
            continue
        lo = np.floor(k)
        fr = np.clip((k - lo - (1 - BAND)) / BAND, 0, 1)
        L += ((lo + (fr > bay)) / STEPS)[..., None] * (np.array(LIGHTC[q['kind']], np.float32) / 255 * INTEN)
    out = np.clip(rgb * np.clip(L, 0, 1.2), 0, 255)
    return np.where(em[..., None], rgb, out).astype(np.uint8)


def build(key):
    D = LEVELS[key]
    js = json.loads((SRC / 'plany' / f"{D['plan']}.json").read_text())
    rows = [list(r) for r in js['rows']]
    Wd, Hd = js['size']
    ox, oy = Hd * TW // 2 + 40, WALL_H + 140
    W, H = (Wd + Hd) * TW // 2 + 80, (Wd + Hd) * TH // 2 + oy + 80
    objs = [o for o in js['objects'] if o['prop'] not in SKIP]
    under = set()                                                          # kafle pod kładką: otchłań, po której prowadzą deski
    for o in objs:
        if o['prop'] == 'kladka_linowa':
            under |= {(u, v) for u, v in foot(o)[0]}
    drw = lambda u, v: '_' if (u, v) in under else rows[v][u]
    at = lambda u, v: drw(u, v) if 0 <= u < Wd and 0 <= v < Hd else '#'
    lvl = lambda ch: int(ch) if ch in '123' else 0
    S = lambda u, v, z=0: (ox + (u - v) * TW / 2, oy + (u + v) * TH / 2 - z)
    WT, WTOP = tex(js['wall'], 'wall'), tex(js['wall'], 'top')
    ops = []                                                               # (z, x0, y0, rgb, maska, wu, wv, emisja); z = −1 – teren

    def add(z, x0, y0, rgb, mask, wu, wv, em=None):
        ops.append((z, int(round(x0)), int(round(y0)), np.clip(rgb, 0, 255).astype(np.uint8), mask,
                    np.broadcast_to(np.float32(wu), mask.shape), np.broadcast_to(np.float32(wv), mask.shape), em))

    def ftex(u, v):
        for p in js['materials']:
            u0, v0, u1, v1 = p['rect']
            if u0 <= u <= u1 and v0 <= v <= v1:
                return tex(p['mat'], 'top')
        return tex(js['floor'], 'top')

    def top(u, v, h, tx, z=-1, tint=None, shade=1.0, strips=False):
        x, y = S(u, v, h)
        blk = tx[TV, TU] if tint is None else tint(tx[TV, TU], u, v)
        wu, wv = (u + _U).astype(np.float32), (v + _V).astype(np.float32)
        if not strips:
            add(z, x - 32, y, blk * shade, DMASK, wu, wv)
            return
        k = np.floor((_U + _V) * TILE / 8).astype(int)                     # wierzch podwyższenia: głębia co 8 tekseli
        for i in range(8):
            m = DMASK & (k == i)
            if m.any():
                add(32 * (u + v) + 8 * i, x - 32, y, blk * shade, m, wu, wv)

    def face(u, v, side, z0, h, tx, z, down=False, strips=False):
        sh = .84 if side == 'L' else .64
        rr = (np.arange(h) + 7) % 48 if down else wall_rows(h)
        cols = (((u if side == 'L' else -v) * 32) % 64 + np.arange(32)) % 64
        blk = tx[rr[:, None], cols[None, :]] * sh
        if down:
            f = ((1 - np.arange(h) / h) ** 1.6)[:, None, None]
            blk = blk * f + np.array(BG, np.float32) * (1 - f)
        rgb = np.zeros((h + 17, 32, 3), np.float32)
        mask = np.zeros((h + 17, 32), bool)
        for i in range(32):
            yb = i // 2 if side == 'L' else 16 - i // 2
            rgb[yb:yb + h, i] = blk[:, i]
            mask[yb:yb + h, i] = True
        col = np.arange(32, dtype=np.float32) / 32
        if side == 'L':
            x0, y0 = S(u, v + 1, z0)
            y0 -= 0 if down else h
            wu, wv, dep = u + col, np.float32(v + 1.15), 32 * (u + v + 1) + np.arange(32)
        else:
            x0, y0 = S(u + 1, v + 1, z0)
            y0 -= 16 if down else h + 16
            wu, wv, dep = np.float32(u + 1.15), v + 1 - col, 32 * (u + v + 2) - np.arange(32)
        wu, wv = np.broadcast_to(wu, mask.shape), np.broadcast_to(wv, mask.shape)
        if not strips:
            add(z, x0, y0, rgb, mask, wu, wv)
            return
        for b in np.unique(dep // 8):
            m = mask & (dep // 8 == b)[None, :]
            add(int(b) * 8, x0, y0, rgb, m, wu, wv)

    def water(deep):
        def f(blk, u, v):
            out = blk * .18 + np.array([34, 52, 74]) * .82 if deep else blk * .55 + np.array([70, 104, 134]) * .45
            hl = ((TU + 3 * TV + (u * 7 + v * 13)) % (23 if deep else 17) == 0) & DMASK
            out[hl] = [80, 116, 146] if deep else [150, 186, 210]
            return out
        return f

    # ---------------- dno, woda, krawędzie przepaści
    order = sorted(((u, v) for u in range(Wd) for v in range(Hd)), key=lambda p: (p[0] + p[1], p[0]))
    for u, v in order:
        c = drw(u, v)
        if c not in '.E~w':
            continue
        top(u, v, 0, ftex(u, v), tint=water(c == 'w') if c in '~w' else None)
        if at(u, v + 1) == '_':
            face(u, v, 'L', 0, 80, WT, -1, down=True)
        if at(u + 1, v) == '_':
            face(u, v, 'R', 0, 80, WT, -1, down=True)

    # ---------------- ściany (jeden blok = jedna głębia), podwyższenia i rampy (głębia co 8 tekseli)
    dist = np.full((Hd, Wd), 99)
    q = deque((u, v) for u, v in order if rows[v][u] != '#')
    for u, v in q:
        dist[v, u] = 0
    while q:
        u, v = q.popleft()
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                x, y = u + a, v + b
                if 0 <= x < Wd and 0 <= y < Hd and dist[y, x] > dist[v, u] + 1:
                    dist[y, x] = dist[v, u] + 1
                    q.append((x, y))
    outside = {(u, v) for u, v in order if (u in (0, Wd - 1) or v in (0, Hd - 1)) and dist[v, u] > 1}
    stack = list(outside)
    while stack:
        u, v = stack.pop()
        for p in ((u + 1, v), (u - 1, v), (u, v + 1), (u, v - 1)):
            if 0 <= p[0] < Wd and 0 <= p[1] < Hd and p not in outside and dist[p[1], p[0]] > 1:
                outside.add(p)
                stack.append(p)
    solid = lambda u, v: 0 <= u < Wd and 0 <= v < Hd and rows[v][u] == '#' and (u, v) not in outside
    hw = lambda a, b: WALL_LOW if (a >= Wd - 2 or b >= Hd - 2) else WALL_H
    for u, v in order:
        c = drw(u, v)
        if c == '#' and solid(u, v):
            h, z = hw(u, v), 32 * (u + v + 1)
            for side, (a, b) in (('L', (u, v + 1)), ('R', (u + 1, v))):
                hn = hw(a, b) if solid(a, b) else 0
                if hn < h:
                    face(u, v, side, hn, h - hn, WT, z)
            top(u, v, h, WTOP, z, shade=.92 if dist[v, u] <= 1 else .78 if dist[v, u] == 2 else .62)
        elif c in '123/':
            h = 12 if c == '/' else lvl(c) * LV
            for side, (a, b) in (('L', (u, v + 1)), ('R', (u + 1, v))):
                nb = at(a, b)
                hn = lvl(nb) * LV if nb in '123' else 12 if nb == '/' else 0
                if nb != '#' and hn < h:
                    face(u, v, side, hn, h - hn, WT, 0, strips=True)
            step = (lambda blk, uu, vv: np.where(((TV % 8) == 0)[..., None] & DMASK[..., None], blk * .72, blk)) if c == '/' else None
            # głębia tylko przy tylnej krawędzi (zasłania stopy stojących za podwyższeniem); środek – w terenie, pod obiektami
            inner = all(at(a, b) in '123' for a, b in ((u - 1, v), (u, v - 1), (u - 1, v - 1)))
            top(u, v, h, ftex(u, v), tint=step, strips=not inner)

    # ---------------- obiekty: płaskie w terenie, stałe w pasmach, ruchome i skrzynie osobno
    anims, chests = [], []
    for o in sorted(objs, key=lambda o: o['at'][0] + o['at'][1]):
        prop, (cu, cv) = o['prop'], o['at']
        st = json.loads((SRC / 'props' / prop / f'{prop}.json').read_text()).get('states')
        frames, (ax, ay), pj = sprite(prop, o.get('state') or (st[0] if st else None), o.get('dir', 1))
        x, y = S(cu, cv, max(lvl(rows[v][u]) for u, v in foot(o)[0]) * LV)
        x0, y0 = int(round(x - ax)), int(round(y - ay))
        if prop in CHESTS:
            frames = [sprite(prop, s, 1)[0][0] for s in ('closed', 'open')]
            chests.append(dict(id=f'{key}_{len(chests)}', u=cu * TILE, v=cv * TILE, anim=len(anims)))
        z = int(32 * (cu + cv))
        if prop in FLAT:
            f = frames[0]
            add(-1, x0, y0, f[..., :3], f[..., 3] > 0, cu, cv, emissive(f[..., :3], prop))
        elif len(frames) == 1:
            f = frames[0]
            add(z, x0, y0, f[..., :3], f[..., 3] > 0, cu, cv, emissive(f[..., :3], prop))
        else:
            a = np.max([f[..., 3] for f in frames], 0) > 0                  # wspólny kadr klatek
            ys, xs = np.nonzero(a)
            sl = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
            px, py = x0 + int(xs.min()), y0 + int(ys.min())
            fr = []
            for f in frames:
                g = f[sl]
                wu, wv = np.full(g.shape[:2], cu, np.float32), np.full(g.shape[:2], cv, np.float32)
                fr.append(np.dstack([lit(g[..., :3], emissive(g[..., :3], prop), wu, wv, px, py, js['lights']), np.where(g[..., 3] > 0, 255, 0).astype(np.uint8)]))
            anims.append(dict(x=px, y=py, z=z, w=fr[0].shape[1], h=fr[0].shape[0], fps=0 if prop in CHESTS else pj['fps'], _f=fr))

    # ---------------- obraz całości (teren, minimapa, mapa wyboru) i pasma głębi
    def compose(sel, bx):
        x0, y0, x1, y1 = bx
        rgb = np.zeros((y1 - y0, x1 - x0, 3), np.uint8)
        m_ = np.zeros(rgb.shape[:2], bool)
        em = np.zeros_like(m_)
        wu = np.full(m_.shape, -100, np.float32)
        wv = wu.copy()
        for (_, ax_, ay_, c, m, a, b, e) in sel:
            ys = slice(max(0, y0 - ay_), min(m.shape[0], y1 - ay_))
            xs = slice(max(0, x0 - ax_), min(m.shape[1], x1 - ax_))
            if ys.start >= ys.stop or xs.start >= xs.stop:
                continue
            t = (slice(ay_ + ys.start - y0, ay_ + ys.stop - y0), slice(ax_ + xs.start - x0, ax_ + xs.stop - x0))
            mm = m[ys, xs]
            rgb[t][mm] = c[ys, xs][mm]
            m_[t][mm] = True
            wu[t][mm] = a[ys, xs][mm]
            wv[t][mm] = b[ys, xs][mm]
            em[t][mm] = e[ys, xs][mm] if e is not None else False
        return rgb, m_, em, wu, wv

    ops.sort(key=lambda o: o[0])
    rgb, m, em, wu, wv = compose(ops, (0, 0, W, H))
    d = OUT / key
    d.mkdir(parents=True, exist_ok=True)
    full = lit(rgb, em, wu, wv, 0, 0, js['lights'])
    Image.fromarray(np.dstack([full, np.where(m, 255, 0).astype(np.uint8)])).save(d / 'ground.webp', lossless=True, quality=100, method=6)
    pu = np.clip(np.floor(wu * TILE), 0, Wd * TILE - 1).astype(np.int64)
    pv = np.clip(np.floor(wv * TILE), 0, Hd * TILE - 1).astype(np.int64)
    pk = np.where(m, (pu << 11) | pv, 0xFFFFFF)
    Image.fromarray(np.dstack([(pk >> 16) & 255, (pk >> 8) & 255, pk & 255]).astype(np.uint8)).save(d / 'pick.png', optimize=True)
    for n in 'ab':
        Image.new('RGB' if n == 'a' else 'L', (W, H)).save(d / f'water_{n}.png', optimize=True)

    pieces = []
    for z in sorted({o[0] for o in ops if o[0] >= 0}):
        sel = [o for o in ops if o[0] == z]
        bx = (max(0, min(o[1] for o in sel)), max(0, min(o[2] for o in sel)), min(W, max(o[1] + o[4].shape[1] for o in sel)), min(H, max(o[2] + o[4].shape[0] for o in sel)))
        c, m_, e_, a_, b_ = compose(sel, bx)
        for cx in range(bx[0] // 256 * 256, bx[2], 256):
            for cy in range(bx[1] // 256 * 256, bx[3], 256):
                sl = (slice(max(0, cy - bx[1]), max(0, cy + 256 - bx[1])), slice(max(0, cx - bx[0]), max(0, cx + 256 - bx[0])))
                mm = m_[sl]
                if not mm.any():
                    continue
                ys, xs = np.nonzero(mm)
                y0, x0 = sl[0].start + ys.min(), sl[1].start + xs.min()
                t = (slice(y0, sl[0].start + ys.max() + 1), slice(x0, sl[1].start + xs.max() + 1))
                img = lit(c[t], e_[t], a_[t], b_[t], bx[0] + int(x0), bx[1] + int(y0), js['lights'])
                pieces.append((dict(z=int(z), x=bx[0] + int(x0), y=bx[1] + int(y0)), np.dstack([img, np.where(m_[t], 255, 0).astype(np.uint8)])))
    for a in anims:
        a['f'] = [None] * len(a['_f'])
        pieces += [((a, k), f) for k, f in enumerate(a.pop('_f'))]
    AW = 2048
    x = y = rowh = 0
    spots = []
    for who, im in sorted(pieces, key=lambda p: -p[1].shape[0]):
        h, w = im.shape[:2]
        if x + w + 1 > AW:
            x, y, rowh = 0, y + rowh + 1, 0
        spots.append((who, im, x, y))
        x += w + 1
        rowh = max(rowh, h)
    atl = np.zeros((y + rowh + 1, AW, 4), np.uint8)
    assert atl.shape[0] <= 4096, atl.shape
    bands = []
    for who, im, ax_, ay_ in spots:
        atl[ay_:ay_ + im.shape[0], ax_:ax_ + im.shape[1]] = im
        if isinstance(who, tuple):
            who[0]['f'][who[1]] = [ax_, ay_]
        else:
            bands.append(dict(who, ax=ax_, ay=ay_, w=im.shape[1], h=im.shape[0]))
    Image.fromarray(atl).save(d / 'bands.webp', lossless=True, quality=100, method=6)

    # ---------------- siatka chodzenia i widoku
    n = TILE // CELL
    walk = np.zeros((Hd * n, Wd * n), np.uint8)
    sight = np.zeros_like(walk)
    for v in range(Hd):
        for u in range(Wd):
            c = rows[v][u]
            t = (slice(v * n, v * n + n), slice(u * n, u * n + n))
            sight[t] = 0 if c == '#' else 255
            if c in '.E~123/':
                walk[t] = BASE + 1 + (12 if c == '/' else lvl(c) * LV)
    wall = sight == 0
    near = np.zeros_like(wall)                                              # jedno pole odstępu od ścian
    near[1:] |= wall[:-1]; near[:-1] |= wall[1:]; near[:, 1:] |= wall[:, :-1]; near[:, :-1] |= wall[:, 1:]
    walk[near] = 0
    for o in objs:
        if not json.loads((SRC / 'props' / o['prop'] / f"{o['prop']}.json").read_text())['blocking']:
            continue
        _, (u0, v0, w, dd) = foot(o)
        walk[v0 * n + 1:(v0 + dd) * n - 1, u0 * n + 1:(u0 + w) * n - 1] = 0
    Image.fromarray(np.dstack([walk, sight, np.zeros_like(walk)])).save(d / 'walk.png', optimize=True)

    # ---------------- kontrola: wszystko, co ważne, jest osiągalne z miejsca przybycia (różnica wysokości do 12)
    cell = lambda p: (int(p[0] * TILE // CELL), int(p[1] * TILE // CELL))
    s = cell(D['spawn'])
    assert walk[s[1], s[0]], ('start', key)
    seen = np.zeros_like(wall)
    seen[s[1], s[0]] = True
    q = deque([s])
    while q:
        i, j = q.popleft()
        for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            x, y = i + a, j + b
            if 0 <= x < walk.shape[1] and 0 <= y < walk.shape[0] and not seen[y, x] and walk[y, x] and abs(int(walk[y, x]) - int(walk[j, i])) <= 12:
                seen[y, x] = True
                q.append((x, y))
    for nm, p in [('wyjście', D['exit'])] + ([('zejście', D['down'][0]), ('powrót z dołu', D['down'][1])] if D['down'] else []) + [(m[0], m[1:]) for m in D['mobs']]:
        i, j = cell(p)
        if not seen[j, i]:
            print('  NIEOSIĄGALNE', key, nm, p)
    for c in chests:
        i, j = int(c['u'] // CELL), int(c['v'] // CELL)
        if not seen[max(0, j - 10):j + 11, max(0, i - 10):i + 11].any():
            print('  skrzynia poza zasięgiem', key, c)

    meta = dict(cx=-1, cy=-1, name=D['name'], biome='interior', W=W, H=H, X0=ox, Y0=oy + BASE, OFF=0, N=Wd * TILE, CELL=CELL, NC=Wd * n, size=Wd * TILE,
                bands=bands, ents=[], anims=anims)
    (d / 'meta.json').write_text(json.dumps(meta, separators=(',', ':')))
    P = lambda p: [round(p[0] * TILE, 1), round(p[1] * TILE, 1)]
    print(key, 'atlas', atl.shape, 'pasma', len(bands), 'animacje', len(anims), flush=True)
    up = next((k for k, L in LEVELS.items() if L['group'] == D['group'] and L['level'] == D['level'] - 1), None)
    pos = {}
    if up:                                                                 # drzwi na poziomie wyżej (jak schody karczmy)
        a, b = LEVELS[up]['down']
        pos = dict(parent=up, door=dict(cx=0, cy=0, u=a[0] * TILE, v=a[1] * TILE), back=[round((b[0] - a[0]) * TILE, 1), round((b[1] - a[1]) * TILE, 1)])
    return dict(dir=key, name=D['name'], spawn=P(D['spawn']), exit=P(D['exit']), floor=BASE, **pos,
                dungeon=dict(group=D['group'], level=D['level'], mobs=[dict(kind=m[0], u=m[1] * TILE, v=m[2] * TILE) for m in D['mobs']],
                             lights=[[q['at'][0] * TILE, q['at'][1] * TILE, q['r'] * TILE, 1 if q['kind'] in ('crystal', 'fungus') else 0] for q in js['lights']],
                             chests=chests))


if __name__ == '__main__':
    want = [a for a in sys.argv[1:] if not a.startswith('--')] or list(LEVELS)
    done = {k: build(k) for k in want}
    if '--bez-swiata' in sys.argv: sys.exit()
    wp = OUT / 'world.json'
    world = json.loads(wp.read_text())                                     # tuż przed zapisem – równolegle może pisać worldgen.py
    ints = world['interiors']
    c, n = world['crypt'], 1280
    for k in LEVELS:                                                       # kolejność wpisów = numery komórek wnętrz: tylko dopisywać
        if k in done:
            g = {'crypt1': (c['u'], c['v']), 'cave1': CAVE_DOOR}.get(k)
            ints[k] = {**done[k], **(dict(door=dict(cx=math.floor(g[0] / n), cy=math.floor(g[1] / n), u=g[0] % n, v=g[1] % n), back=BACK[k]) if g else {})}
    wp.write_text(json.dumps(world, separators=(',', ':')))
