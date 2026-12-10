"""Sznury z lampionami między sklepem, karczmą i katedrą (paczka sznur_lampiony, styl A_festyn – papierowe lampiony
w barwach miasta, wersja dzienna, 4 klatki kołysania; generator paczki: tools/lampiony_pack/lantern_string.py).
Sznur rysowany osobno w każdym obrocie widoku i cięty na odcinki: każdy odcinek to osobny sprite z własną głębią
(środek odcinka), wszystkie zaczepione w tym samym punkcie (wspornik A) – bez szczelin między odcinkami."""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lampiony_pack'))
import lantern_string as LS  # noqa: E402

STYLE = 'A_festyn'
FRAMES = 4
SEG_PX = 28              # długość odcinka na ekranie


def strings(base):
    """(A, B, zwis): wsporniki na ścianach (u, v, wysokość bezwzględna); sklep: wschodnia i południowa ściana,
    karczma: zachodnia, katedra: północna i wschodnia – trójkąt nad placem; zaczepy tuż pod okapami, mały zwis –
    lampiony wiszą wyraźnie nad głowami postaci"""
    return [((1722, 1726, base + 94), (2058, 1742, base + 128), 14),     # sklep → karczma (okap sklepu 100, karczmy 138)
            ((1702, 1881, base + 94), (1720, 2111, base + 122), 10),     # sklep → katedra (okap katedry 129)
            ((2058, 1846, base + 128), (1749, 2128, base + 122), 16)]    # karczma → katedra (nad fontanną)


def _proj(rot_pt, u, v, h, r):
    p, q = rot_pt(u, v, r)
    return p - q, (p + q) / 2 - h, p + q


def build(rot_pt, base):
    """→ (sprites {nazwa: (rgba, kotwica)}, specs [(si, k, r, dz, nazwa_klatki_0)]); A każdego sznura to punkt (u, v, h) obiektu"""
    spr, specs = {}, []
    for si, (A3, B3, sag) in enumerate(strings(base)):
        for r in range(4):
            ax, ay, ad = _proj(rot_pt, *A3, r)
            bx, by, bd = _proj(rot_pt, *B3, r)
            ox, oy = min(ax, bx) - 24, min(ay, by) - 24
            W = int(abs(bx - ax) + 48); H = int(abs(by - ay) + sag + 70)
            A = (int(round(ax - ox)), int(round(ay - oy))); B = (int(round(bx - ox)), int(round(by - oy)))
            L = math.hypot(B[0] - A[0], B[1] - A[1])
            n = max(2, int(math.ceil(L / SEG_PX)))
            side = 1 if B[0] > A[0] else -1
            frames = []
            for f in range(FRAMES):
                im = np.zeros((H, W, 4), np.uint8)
                LS.draw_string(im, A, B, sag, STYLE, lit=False, frame=f * 2, nframes=8, ground=None, shadows=False, seed=si)
                # piksel → odcinek: parametr t najbliższego punktu liny (lampion wisi pod swoim punktem)
                sway = 0.8 * math.sin(2 * math.pi * f * 2 / 8)
                t, P = LS.rope_pts((A[0] + side * 5, A[1]), (B[0] - side * 5, B[1]), sag, sway)
                ys, xs = np.nonzero(im[..., 3])
                d = (xs[:, None] - P[None, :, 0]) ** 2 + ((ys[:, None] - P[None, :, 1]) * 0.6) ** 2
                seg = np.minimum((t[np.argmin(d, axis=1)] * n).astype(int), n - 1)
                frames.append((im, ys, xs, seg))
            for k in range(n):
                tm = (k + 0.5) / n
                um, vm = A3[0] + (B3[0] - A3[0]) * tm, A3[1] + (B3[1] - A3[1]) * tm
                dz = int(round(sum(rot_pt(um, vm, r)) - ad))
                # wspólna ramka odcinka dla 4 klatek (kołysanie ±1 px)
                sel = [(ys[seg == k], xs[seg == k]) for (_, ys, xs, seg) in frames]
                allx = np.concatenate([s[1] for s in sel]); ally = np.concatenate([s[0] for s in sel])
                if not len(allx):
                    continue
                x0, x1, y0, y1 = allx.min(), allx.max() + 1, ally.min(), ally.max() + 1
                for f, ((im, _, _, _), (yy, xx)) in enumerate(zip(frames, sel)):
                    out = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
                    out[yy - y0, xx - x0] = im[yy, xx]
                    spr[f'lstr{si}_{k}_r{r}_{f}'] = (out, (int(A[0] - x0), int(A[1] - y0)))
                specs.append((si, k, r, dz, f'lstr{si}_{k}_r{r}_0'))
    return spr, specs
