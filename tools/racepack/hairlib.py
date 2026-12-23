"""Fryzury ras z paczki (ork, niziołek, nieumarły): bryły włosów w układzie głowy H i tułowia B, w odcieniach HAIRK."""
import math
import numpy as np
import mino as M
from mino import Cap, Ell, Rx, Ry


def strands(style, H, B, Rh, Rt, k, G):
    """style – nazwa fryzury; H(x, y, z), B(x, y, z) – punkty głowy i tułowia w świecie; k – skala głowy (1 = orczyca); G – grupa brył"""
    out = []
    E = lambda c, r, R=np.eye(3), mat='hairk': out.append(Ell(c, tuple(np.array(r) * k), mat, G, R))
    C = lambda pts, rad, mat='hairk': out.extend(M.chain(pts, [q * k for q in rad], mat, G))

    def cap(full=True):
        E(H(0, -0.9, 1.9), (8.15, 7.9, 6.9), Rh @ Rx(0.3))
        if full: E(H(0, 3.0, 5.6), (7.2, 4.2, 2.0), Rh @ Rx(-0.45))

    def strip(h, w=2.1, n=8):                # pas od czoła do karku
        for i, t in enumerate(np.linspace(0, 1, n)):
            a = math.radians(38 + 150 * t)       # kąt w płaszczyźnie głowy: czoło → kark
            E(H(0, 7.4 * math.cos(a), 0.6 + 7.4 * math.sin(a)), (w, 2.2, h), Rh @ Rx(a - math.pi / 2))

    def braid(pts, r, bead=True, step=1.5):
        seg = []
        for a, b in zip(pts, pts[1:]):
            n = max(1, int(np.linalg.norm(b - a) / step)); seg += [a + (b - a) * i / n for i in range(n)]
        for i, p in enumerate(seg): E(p, (r, r, r * 0.95), Ry(0.5 if i % 2 else -0.5))
        if bead: E(pts[-1], (r * 0.95, r * 0.95, 0.8), mat='gold')
        E(pts[-1] + np.array([0, 0, -1.6]), (r * 0.8, r * 0.8, 1.4))

    if style == 'crest':                     # wysoki, postrzępiony irokez
        strip(2.6, 1.7)
        for t in np.linspace(0, 1, 7):
            a = math.radians(48 + 125 * t); n = np.array([0, math.cos(a), math.sin(a)])
            b = np.array([0, 0, 0.6]) + n * 7.6; L = 5.6 - 2.2 * abs(t - 0.4)
            out.extend([Cap(H(*b), H(*(b + n * L * 0.6)), 1.6 * k, 'hairk', G), Cap(H(*(b + n * L * 0.6)), H(*(b + n * L)), 0.8 * k, 'hairk', G)])
    elif style == 'topknot':                 # kok na czubku
        cap(False)
        E(H(0, -1.2, 9.0), (2.3, 2.3, 1.0), Rh, 'gold')
        E(H(0, -1.4, 11.4), (3.3, 3.3, 2.7), Rh)
        E(H(0.6, -2.4, 13.6), (1.6, 1.6, 1.2), Rh)
    elif style == 'ponytail':                # wysoki koński ogon z czubka, wygolone boki
        strip(1.6, 3.2)
        E(H(0, -3.6, 9.2), (2.2, 2.2, 1.2), Rh @ Rx(0.4), 'gold')
        C([H(0, -4.2, 11.0), H(0, -8.6, 10.6), H(0.3, -11.0, 5.0), B(0.6, -10.6, 18.5), B(1.0, -10.2, 11.5)], [2.3, 2.6, 2.4, 1.8])
        E(B(1.1, -10.0, 9.8), (1.2, 1.2, 1.8))
    elif style == 'braids':                  # dwa grube warkocze na piersi
        cap()
        for sx in (1, -1):
            braid([H(sx * 6.9, 1.8, -1.6), H(sx * 7.2, 4.0, -7.0), B(sx * 6.6, 8.0, 14.0), B(sx * 6.2, 8.6, 8.0)], 1.5)
    elif style == 'dreads':                  # dredy do ramion
        cap()
        for i in range(11):
            a = math.radians(68 + 224 * i / 10); x, y = math.sin(a), math.cos(a); L = 13.0 + (i % 3) * 1.8
            C([H(7.0 * x, 7.0 * y, 2.0), H(8.7 * x, 8.6 * y - 0.4, -4.0), H(9.3 * x, 9.2 * y - 0.8, -L * 0.75), H(9.2 * x, 9.2 * y - 1.0, -L)], [1.35, 1.25, 1.05])
            if i % 3 == 1: E(H(9.3 * x, 9.2 * y - 0.8, -L * 0.78), (1.35, 1.35, 0.8), Rh, 'gold')
    elif style == 'mane':                    # dzika grzywa
        cap()
        E(H(0, -3.4, 1.0), (9.0, 7.0, 8.0), Rh)
        for i in range(13):
            a = math.radians(62 + 236 * i / 12); x, y = math.sin(a), math.cos(a)
            for z, r, L in ((4.0, 1.7, 3.0), (-2.5, 1.9, 4.2)):
                p = np.array([7.6 * x, 7.0 * y - 1.6, z]); q = p + np.array([x * 0.75, y * 0.75, -0.75 if z < 0 else 0.35]) * L
                out.append(Cap(H(*p), H(*q), r * k, 'hairk', G)); E(H(*(q + (q - p) * 0.25)), (0.95, 0.95, 0.95), Rh)
        E(B(0, -7.6, 17.5), (6.0, 2.6, 5.0), Rt)
    elif style == 'crop':                    # krótko przy skórze
        E(H(0, -0.7, 1.5), (7.95, 7.75, 6.9), Rh @ Rx(0.26))
        E(H(0, 3.4, 5.4), (6.0, 3.6, 1.8), Rh @ Rx(-0.45))
    elif style == 'loose':                   # długie, rozpuszczone
        cap()
        for i in range(9):
            a = math.radians(84 + 192 * i / 8); x, y = math.sin(a), math.cos(a); side = abs(x) > 0.8
            C([H(7.1 * x, 7.0 * y - 0.4, 1.0), H(8.1 * x, 7.9 * y - 0.8, -6.0), B(7.6 * x, min(-6.2, 9.2 * y), 15.5), B(6.6 * x, min(-7.2, 9.4 * y), 8.0 if side else 4.5)], [2.0, 2.1, 1.7])
    elif style == 'knots':                   # trzy węzły w rzędzie
        cap(False)
        for a, r in ((62, 2.5), (100, 2.8), (140, 2.5)):
            n = np.array([0, math.cos(math.radians(a)), math.sin(math.radians(a))]); p = np.array([0, -0.6, 0.8]) + n * 8.4
            E(H(*p), (r * 0.8, r * 0.8, 0.9), Rh @ Rx(math.radians(a) - math.pi / 2), 'gold'); E(H(*(p + n * 2.0)), (r, r, r * 0.9), Rh)
    elif style == 'curls':                   # burza loków
        cap()
        r_ = np.random.default_rng(4)
        for i in range(46):
            el, az = r_.uniform(-0.35, 1.45), r_.uniform(0, 2 * math.pi)
            v = np.array([math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)])
            if v[1] > 0.3 and v[2] < 0.6: continue                 # twarz wolna
            E(H(*(np.array([0, -0.9, 1.6]) + v * 7.9)), (2.0, 2.0, 1.9), Rh)
    elif style == 'bob':                     # równo ścięte do brody, z grzywką
        cap()
        E(H(0, 4.6, 4.4), (6.4, 3.2, 1.9), Rh @ Rx(-0.75))
        for i in range(11):
            a = math.radians(72 + 216 * i / 10); x, y = math.sin(a), math.cos(a)
            C([H(7.3 * x, 7.2 * y - 0.4, 2.0), H(8.3 * x, 8.1 * y - 0.6, -2.5), H(7.9 * x, 7.7 * y - 0.6, -6.6)], [2.0, 2.0])
    elif style == 'bun':                     # kok z tyłu głowy
        cap()
        E(H(0, -7.6, 4.6), (2.4, 1.0, 2.4), Rh, 'gold')
        E(H(0, -9.8, 5.2), (3.6, 3.0, 3.4), Rh)
    elif style == 'tousled':                 # krótkie, potargane, grzywka na bok
        cap()
        E(H(2.0, 4.8, 5.4), (5.0, 2.8, 1.8), Rh @ Ry(-0.35))
        for i in range(15):
            a = math.radians(48 + 264 * i / 14); x, y = math.sin(a), math.cos(a)
            for z, L in ((6.2, 2.6), (1.6, 2.2)):
                p = np.array([6.4 * x, 6.2 * y - 1.0, z]); q = p + np.array([x * 0.8 + 0.25, y * 0.8, 0.55 if z > 3 else -0.6]) * L
                out.append(Cap(H(*p), H(*q), 1.35 * k, 'hairk', G))
    elif style == 'wisps':                   # resztki włosów: pojedyncze długie kosmyki na gołej czaszce
        for i, (d, L) in enumerate(((70, 9), (96, 15), (122, 11), (150, 17), (180, 13), (207, 17), (236, 12), (262, 15), (290, 8))):
            a = math.radians(d); x, y = math.sin(a), math.cos(a)
            C([H(3.6 * x, 3.6 * y - 0.8, 7.7), H(7.4 * x, 7.3 * y - 0.6, 2.6), H(8.4 * x, 8.4 * y - 1.0, -L * 0.45), H(7.8 * x, 8.2 * y - 1.4, -L)], [1.0, 1.15, 0.85])
        E(H(0, -1.0, 7.8), (4.2, 4.0, 1.2), Rh)
    elif style == 'spikes':                  # kolce na całej głowie
        cap()
        for el, n, L in ((90, 1, 4.4), (58, 6, 4.4), (24, 9, 3.6)):
            for i in range(n):
                a = 2 * math.pi * (i + 0.5 * (n == 6)) / n; ce = math.cos(math.radians(el))
                v = np.array([math.sin(a) * ce, math.cos(a) * ce, math.sin(math.radians(el))])
                if el == 24 and v[1] > 0.45: continue              # nie na twarzy
                p = np.array([0, -0.8, 1.6]) + v * 7.2; q = p + v * L
                out.append(Cap(H(*p), H(*((p + q) / 2)), 1.7 * k, 'hairk', G)); out.append(Cap(H(*((p + q) / 2)), H(*q), 0.85 * k, 'hairk', G))
    return out
