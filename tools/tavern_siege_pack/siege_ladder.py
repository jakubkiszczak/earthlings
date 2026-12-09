"""Siege ladder on a wheeled cart (same engine/style as the catapult, ram and balloon)."""
import math
import numpy as np
import mino as M
from mino import Ell, Cap, Rx, nrm
import catapult as K
from catapult import Box, beam, wheel


def ladder(P=None):
    P = P or {}
    pr = []
    W = 9.0
    # cart: two side beams, cross beams, 4 small wheels
    for sx in (1, -1):
        pr.append(beam((sx * W, -16, 8), (sx * W, 16, 8), 3.0, 3.2, 'cwood', 1))
        for y in (-10, 10):
            pr.append(beam((sx * (W + 0.2), y - 0.8, 8), (sx * (W + 0.2), y + 0.8, 8), 3.6, 3.8, 'iron', 2))
    for y in (-14, 0, 14):
        pr.append(beam((-W, y, 8.2), (W, y, 8.2), 2.6, 2.6, 'cwooddk', 1))
    for sx in (1, -1):
        for y in (-12, 12):
            pr += wheel((sx * (W + 2.6), y, 6.0), 6.0, 4)
    # ladder: two rails from the back of the cart, leaning forward ~68 deg
    base_y, top_y, top_z = -12.0, 22.0, 82.0
    RW = 7.0
    rails = []
    for sx in (1, -1):
        a = np.array([sx * RW, base_y, 9.5]); b = np.array([sx * RW * 0.8, top_y, top_z])
        rails.append((a, b))
        pr.append(beam(a, b, 2.6, 2.6, 'cwood', 5, side=np.array([1.0, 0, 0])))
        pr.append(Cap(b, b + nrm(b - a) * 3.0 + np.array([0, 1.5, 0]), 1.2, 'iron', 6))                 # iron hooks
        h0 = b + nrm(b - a) * 3.0 + np.array([0, 1.5, 0])
        pr.append(Cap(h0, h0 + np.array([0, 3.0, -2.0]), 1.0, 'iron', 6))
        pr.append(Cap(h0 + np.array([0, 3.0, -2.0]), h0 + np.array([0, 2.4, -4.2]), 0.8, 'iron', 6))
    for k in range(12):                                                                                   # rungs + rope lashings
        t = (k + 0.6) / 12.4
        pa = rails[0][0] + (rails[0][1] - rails[0][0]) * t; pb = rails[1][0] + (rails[1][1] - rails[1][0]) * t
        pr.append(Cap(pa, pb, 0.9, 'cwooddk', 7))
        for p in (pa, pb):
            pr.append(Ell(p, (1.7, 1.7, 1.2), 'rope', 8))
    # struts from the front of the cart to the middle of the ladder
    for sx in (1, -1):
        mid = rails[0 if sx > 0 else 1][0] + (rails[0 if sx > 0 else 1][1] - rails[0 if sx > 0 else 1][0]) * 0.45
        pr.append(beam((sx * W, 14, 9.5), mid, 2.0, 2.0, 'cwooddk', 9))
    # small wooden mantlet (shield) at the foot + red pennant on top
    pr.append(Box((0, -15.5, 14.0), (W + 1, 0.9, 5.5), 'cwood', 10))
    for x in (-6, 0, 6):
        pr.append(Box((x, -16.6, 14.0), (0.5, 0.3, 5.4), 'cwooddk', 10))
    top = (rails[0][1] + rails[1][1]) / 2
    pr.append(Cap(top + np.array([7, 0, 0]), top + np.array([7, 0, 12]), 0.5, 'cwooddk', 11))
    pr += K.flag(top + np.array([7, 0, 11]), P.get('flag', 0.0), 11)
    return pr


def ladder_flat():
    """the ladder lying on trestles in the workshop (for the lashing minigame)"""
    pr = []
    L = 40.0; RW = 7.0
    for sx in (1, -1):
        pr.append(beam((sx * RW, -L, 0), (sx * RW, L, 0), 2.6, 2.6, 'cwood', 5))
    for k in range(12):
        y = -L + 4 + k * (2 * L - 8) / 11
        pr.append(Cap((-RW, y, 0.6), (RW, y, 0.6), 0.9, 'cwooddk', 7))
        if k < 7:
            for sx in (1, -1):
                pr.append(Ell((sx * RW, y, 0.6), (1.7, 1.7, 1.3), 'rope', 8))
    for sx in (1, -1):
        pr.append(Cap((sx * RW, L, 0), (sx * RW, L + 3, 1.5), 1.2, 'iron', 6))
    return pr
