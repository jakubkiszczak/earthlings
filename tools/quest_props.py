"""Grafiki do questu „Kamienna twarz” (atlas obiektów, tools/worldgen.py → build_sprites):
- toad{k}  – kępka fioletowych muchomorów (cmentarzysko i okolica, zbierane F; src/game/forage.ts),
- berry{k} / berry_e{k} – krzak z czerwonymi jagodami i ten sam krzak po zerwaniu (las na zachód od Stilden).
Woźnica w łóżku (bed_coach_lie / bed_coach_sit) jest w tools/tavern2.py (ta sama bryła co łóżka na piętrze karczmy).
Światło z lewej-góry, ciemny kontur INK jak w props2."""
import numpy as np

import props
from props2 import INK, Px

CAP = ['#4a1c5c', '#6e2a86', '#9440aa', '#b664c8', '#d696e0']     # kapelusz: cień → blask
STEM = ['#a8987e', '#cfc2a6', '#ede4cc']
DOTS = '#f4eee0'


def _mushroom(p, cx, base, h, r, seed):
    """jeden muchomor: trzon (wysokość h) i kapelusz (promień r) z białymi kropkami; światło z lewej-góry"""
    rng = np.random.default_rng(seed)
    p.put(cx - 1, base - h, cx + 2, base, STEM[1])
    p.put(cx - 1, base - h, cx, base, STEM[2])
    p.put(cx + 1, base - h, cx + 2, base, STEM[0])
    p.put(cx - 2, base - 1, cx + 3, base, STEM[0])                       # bulwa u podstawy
    top = base - h - r + 1
    for y in range(top, base - h + 1):
        for x in range(cx - r, cx + r + 1):
            dx, dy = (x - cx) / (r + 0.4), (y - (base - h)) / (r * 0.9)
            if dx * dx + dy * dy > 1 or y > base - h:
                continue
            lit = -dx * 0.6 - dy * 0.5                                    # lewa-góra jaśniej
            k = 1 if lit < -0.25 else 2 if lit < 0.2 else 3 if lit < 0.55 else 4
            if y == base - h:
                k = 0                                                     # brzeg kapelusza od spodu
            p.px(x, y, CAP[k])
    for _ in range(max(2, r) if base - h > top + 1 else 0):               # białe kropki
        x = int(rng.integers(cx - r + 1, cx + r))
        y = int(rng.integers(top + 1, base - h))
        if p.a[y, x, 3] and (x, y) != (cx, top):
            p.px(x, y, DOTS)


def toadstools(k):
    """kępka 2–3 fioletowych muchomorów z trawką; kotwica = środek podstawy"""
    W, H = 22, 20
    p = Px(W, H)
    rng = np.random.default_rng(900 + k)
    for _ in range(6):                                                    # kępki trawy pod grzybami
        x = int(rng.integers(3, W - 3))
        p.px(x, H - 2, '#3a6a2e'); p.px(x, H - 3, '#4e8a3a')
    layout = [[(8, 18, 6, 5), (15, 18, 4, 3)], [(12, 18, 7, 5), (5, 18, 4, 3), (17, 18, 3, 2)], [(9, 18, 5, 4), (14, 18, 7, 4)]][k % 3]
    for i, (cx, base, h, r) in enumerate(layout):
        _mushroom(p, cx, base, h, r, 910 + k * 7 + i)
    return p.done(), (11, 18)


BERRY = ['#6a0e16', '#b0202a', '#e04a4a', '#ff9a8a']


def berry_bush(k, berries=True):
    """krzak z czerwonymi jagodami (berries=False – ten sam krzak po zerwaniu: pojedyncze szypułki);
    kotwica jak w props.bush"""
    R, sd = (10, 520) if k % 2 == 0 else (11, 527)
    col, al, (ax, ay) = props.bush(R, sd)
    h, w = al.shape
    a = np.zeros((h, w, 4), np.uint8)
    a[..., :3] = np.clip(col, 0, 255)
    a[..., 3] = al * 255
    rng = np.random.default_rng(940 + k)
    ys, xs = np.nonzero(al)
    inner = [(x, y) for x, y in zip(xs, ys) if 2 <= y < h - 3 and al[y - 2:y + 3, x - 2:x + 3].all()]
    rng.shuffle(inner)
    placed = []
    for (x, y) in inner:
        if len(placed) >= 13:
            break
        if any(abs(x - px_) < 3 and abs(y - py_) < 3 for px_, py_ in placed):
            continue
        placed.append((x, y))
        if berries:
            for (dx, dy, c) in ((0, 0, 1), (1, 0, 1), (0, 1, 0), (1, 1, 0), (0, 0, 3)):
                a[y + dy, x + dx, :3] = np.array(tuple(int(BERRY[c][i:i + 2], 16) for i in (1, 3, 5)))
            a[y, x + 1, :3] = np.array(tuple(int(BERRY[2][i:i + 2], 16) for i in (1, 3, 5)))
        else:
            a[y, x, :3] = np.array(tuple(int('#5a3a22'[i:i + 2], 16) for i in (1, 3, 5)))
    return a, (ax, ay)


def sprites():
    spr = {}
    for k in range(3):
        spr[f'toad{k}'] = toadstools(k)
    for k in range(2):
        spr[f'berry{k}'] = berry_bush(k, True)
        spr[f'berry_e{k}'] = berry_bush(k, False)
    return spr


if __name__ == '__main__':
    from pathlib import Path
    from PIL import Image
    out = Path(__file__).resolve().parent.parent / 'build_tmp'
    out.mkdir(exist_ok=True)
    s = sprites()
    W = sum(a.shape[1] + 6 for a, _ in s.values())
    H = max(a.shape[0] for a, _ in s.values())
    sheet = Image.new('RGBA', (W, H), (70, 110, 60, 255))
    x = 0
    for a, _ in s.values():
        im = Image.fromarray(a)
        sheet.alpha_composite(im, (x, H - a.shape[0]))
        x += a.shape[1] + 6
    sheet.resize((W * 4, H * 4), Image.NEAREST).save(out / 'quest_props.png')
    print('podgląd:', out / 'quest_props.png')
