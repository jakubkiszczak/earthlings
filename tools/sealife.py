"""Życie na morzu: małe sprite'y ryb do atlasu świata (src/render/sealife.ts).
Pixel art w skali gry, światło z lewej-góry; kierunek ruchu L / R rysowany osobno (cieniowanie zawsze od lewej-góry,
bez odbijania gotowych bitmap). Kotwica = punkt na tafli wody pod obiektem."""
import numpy as np
from scipy import ndimage as ndi
import pixelkit as S

hexs, ramp = S.hexs, S.ramp
OUT = hexs(['#140e12'])[0]
FS = hexs(['#1a2a3a', '#26405a', '#345a78', '#4a7892', '#6a98ac', '#94bcc8', '#c6e0e4', '#eef8f6'])   # mała ryba (srebrzysta)
FB = hexs(['#152018', '#1e3226', '#2a4636', '#3a5e44', '#527a52', '#7a9a66', '#a6ba84', '#d4dcae'])   # duża ryba (oliwkowa)
FK = hexs(['#10161e', '#1a2430', '#263646', '#36495c', '#4c6276', '#687e92', '#90a4b4'])              # grzbiet / płetwa (łupek)
SP = hexs(['#4ad6de', '#86eae8', '#c4f6f2', '#f0fffc'])                                                # plusk
L2 = np.array([-0.6, -0.8])


def _finish(col, al, anc):
    out = ndi.binary_dilation(al) & ~al
    col[out] = OUT
    al = al | out
    a = np.zeros(al.shape + (4,), np.uint8)
    a[..., :3] = np.clip(col, 0, 255)
    a[..., 3] = al * 255
    return a, anc


def fish(big, d, pose):
    """ryba w skoku: d = +1 głowa w prawo, −1 w lewo; pose 0 – wznosi się, 1 – szczyt, 2 – opada"""
    Lb, hb = (15, 3.4) if big else (9, 2.1)
    pal = FB if big else FS
    W_, H_ = int(Lb + 10), int(Lb + 8)
    yy, xx = np.mgrid[0:H_, 0:W_].astype(np.float32)
    cx, cy = W_ / 2, H_ / 2
    th = (-0.45, 0.0, 0.45)[pose] * d           # na ekranie y w dół: wznoszenie = nos w górę
    ca, sa = np.cos(th), np.sin(th)
    x_ = ((xx - cx) * ca + (yy - cy) * sa) * d   # wzdłuż ciała (+ = głowa)
    y_ = -(xx - cx) * sa + (yy - cy) * ca
    bw = hb * np.sqrt(np.clip(1 - (x_ / (Lb / 2)) ** 2, 0, 1)) * (1 - 0.25 * (x_ < 0) * (-x_ / (Lb / 2)))
    body = (np.abs(y_) <= bw) & (np.abs(x_) <= Lb / 2)
    tx = -x_ - Lb / 2                            # ogon za ciałem: widełki
    tail = (tx >= -1) & (tx <= (3 if big else 2.2)) & (np.abs(y_) <= 0.6 + tx * 0.9) & (np.abs(y_) >= tx * 0.35 - 0.2)
    al = body | tail
    nrm = np.clip(y_ / np.maximum(bw, 0.6), -1, 1)                  # −1 grzbiet, +1 brzuch
    li = 3.2 - 2.0 * nrm * 0 + 1.6 * (-(xx - cx) / W_ * 2 * 0.6 - (yy - cy) / H_ * 2 * 0.8) - 1.8 * (y_ < -bw * 0.35) + 1.6 * (y_ > bw * 0.4)
    li = np.where(tail & ~body, li - 1.0, li)
    col = np.zeros((H_, W_, 3), np.float32)
    col[al] = ramp(pal, li[al], True, xx[al].astype(int), yy[al].astype(int))
    # oko przy głowie
    ex, ey = cx + d * (Lb / 2 - (2.5 if big else 1.8)) * ca - (-0.8 if big else -0.6) * sa * d, cy + d * (Lb / 2 - (2.5 if big else 1.8)) * sa - 0.9 * ca
    ix, iy = int(round(ex)), int(round(ey))
    if 0 <= ix < W_ and 0 <= iy < H_ and al[iy, ix]:
        col[iy, ix] = OUT
    return _finish(col, al, (W_ // 2, H_ - 1))


def fin(d, h):
    """płetwa grzbietowa nad wodą (wysokość h px), pochylona do tyłu (d – kierunek ruchu)"""
    W_, H_ = 10, h + 2
    col = np.zeros((H_, W_, 3), np.float32); al = np.zeros((H_, W_), bool)
    base = H_ - 1
    for y in range(h):
        t = y / max(1, h - 1)                    # 0 – czubek, 1 – podstawa
        lead = 5 + d * (-2.0 + 4.2 * t)          # krawędź natarcia: od czubka (z tyłu) skosem do przodu
        back = 5 - d * (2.0 + 1.2 * t * t)       # krawędź spływu prawie pionowa, lekko wklęsła
        x0, x1 = sorted((lead, back))
        for x in range(int(np.floor(x0)), int(np.ceil(x1)) + 1):
            if 0 <= x < W_:
                al[base - h + 1 + y, x] = True
                col[base - h + 1 + y, x] = ramp(FK, np.array([3.6 - 1.4 * ((x - x0) / max(1, x1 - x0)) - 1.0 * t]), False)[0]
    return _finish(col, al, (5, base))


def back(d, k):
    """grzbiet dużej ryby wynurzający się z wody: k = 0 – płytko, 1 – wyżej, 2 – najwyżej (z płetwą)"""
    W_, hh = 26, (2, 4, 5)[k]
    H_ = hh + 6
    yy, xx = np.mgrid[0:H_, 0:W_].astype(np.float32)
    cx, base = W_ / 2, H_ - 1
    t = (xx - cx) / (W_ / 2 - 1)
    top = base - hh * np.sqrt(np.clip(1 - t * t, 0, 1)) * (1 - 0.18 * d * t)
    al = (yy >= np.floor(top)) & (yy <= base) & (np.abs(t) < 1)
    if k == 2:                                   # mała płetwa w tylnej części grzbietu
        fx = cx - d * 5
        al |= (yy < top) & (yy >= top - 3 + np.abs(xx - fx) * 1.2 - d * (xx - fx) * 0.5) & (np.abs(xx - fx) < 2.5)
    li = 3.4 - 1.6 * (xx - cx) / W_ * 2 * 0.6 - 2.0 * (yy - (base - hh)) / max(1, hh) + 0.8 * (yy <= top + 0.5)
    col = np.zeros((H_, W_, 3), np.float32)
    col[al] = ramp(FK, li[al], True, xx[al].astype(int), yy[al].astype(int))
    # mokry połysk przy wierzchu, od światła
    gl = al & (yy <= top + 0.9) & (xx < cx - 1) & (xx > cx - 7)
    col[gl] = FK[-1]
    return _finish(col, al, (W_ // 2, base))


def splash(k):
    """plusk: 4 klatki (korona, krople w górze, krople opadają, rozprysk przy tafli)"""
    W_, H_ = 17, 12
    col = np.zeros((H_, W_, 3), np.float32); al = np.zeros((H_, W_), bool)
    base, cx = H_ - 2, W_ // 2
    pts = {
        0: [(0, 0), (-2, -1), (2, -1), (-1, -2), (1, -2), (-3, 0), (3, 0)],
        1: [(-1, -3), (1, -3), (0, -4), (-3, -2), (3, -2), (-4, 0), (4, 0), (-5, -4), (5, -4), (0, -6)],
        2: [(-6, -3), (6, -3), (-4, -6), (4, -6), (-1, -8), (2, -7), (-5, 0), (5, 0)],
        3: [(-7, -1), (7, -1), (-5, -3), (5, -2), (-6, 0), (6, 0), (-3, 0), (3, 0)],
    }[k]
    for (dx, dy) in pts:
        x, y = cx + dx, base + dy
        al[y, x] = True
        col[y, x] = SP[3 if dy < -2 else 2 if dy < 0 else 1]
        if dy <= -2 and dx <= 0:                 # kropla z odblaskiem od lewej-góry
            al[y + 1, x] = True; col[y + 1, x] = SP[1]
    a = np.zeros(al.shape + (4,), np.uint8)
    a[..., :3] = np.clip(col, 0, 255); a[..., 3] = al * 255
    return a, (cx, base)


def sprites():
    """słownik nazwa → (RGBA, kotwica) do atlasu świata"""
    out = {}
    for d, nd in ((1, 'R'), (-1, 'L')):
        for p in range(3):
            out[f'sea_fish_{nd}{p}'] = fish(False, d, p)
            out[f'sea_bigfish_{nd}{p}'] = fish(True, d, p)
            out[f'sea_back_{nd}{p}'] = back(d, p)
        for k, (hs, hb) in enumerate(((3, 4), (5, 7), (7, 10))):     # płetwa wynurza się w 3 krokach
            out[f'sea_fin_{nd}{k}'] = fin(d, hs)
            out[f'sea_finbig_{nd}{k}'] = fin(d, hb)
    for k in range(4):
        out[f'sea_splash{k}'] = splash(k)
    return out


if __name__ == '__main__':
    from PIL import Image
    import sys
    sp = sprites()
    W_ = sum(a.shape[1] + 2 for a, _ in sp.values())
    H_ = max(a.shape[0] for a, _ in sp.values())
    sheet = np.zeros((H_, W_, 4), np.uint8); sheet[..., 2] = 120; sheet[..., 1] = 70; sheet[..., 3] = 255
    x = 0
    for a, _ in sp.values():
        m = a[..., 3] > 0
        sheet[:a.shape[0], x:x + a.shape[1]][m] = a[m]
        x += a.shape[1] + 2
    Image.fromarray(sheet).resize((W_ * 4, H_ * 4), Image.NEAREST).save(sys.argv[1] if len(sys.argv) > 1 else 'sealife_preview.png')
