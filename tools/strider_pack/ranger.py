"""NPC 'Tropiciel' - an original hooded ranger smoking a pipe (tavern / road NPC). Body from undead.py (same proportions
as the NPC sheets), cell 82x93, feet anchor (41,82). Face shadowed by the hood, stubble, eyes glinting, long pipe with smoke,
dark green weathered cloak, leather jerkin, sword sheathed on the left hip."""
import math, os
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, Rx, Ry, Rz, nrm, ik
import undead as U

M.GROUND_CLIP = True
M.PAL.update({
    'rcloak':  [(92, 100, 76), (68, 76, 58), (50, 56, 44), (34, 38, 32)],
    'rcloakdk': [(70, 76, 60), (52, 58, 46), (38, 42, 36), (26, 28, 26)],
    'rjerkin': [(116, 84, 58), (92, 66, 46), (70, 50, 36), (50, 36, 28)],
    'rjerkdk': [(88, 64, 46), (68, 50, 36), (52, 38, 30), (38, 28, 24)],
    'rpants':  [(86, 76, 66), (66, 58, 52), (50, 44, 40), (36, 32, 30)],
    'rboot':   [(96, 66, 46), (72, 48, 34), (54, 36, 28), (38, 26, 22)],
    'skin':    [(226, 178, 140), (196, 146, 110), (158, 112, 84), (118, 82, 64)],
    'stubble': [(96, 74, 60), (74, 56, 46), (56, 42, 36), (40, 30, 28)],
    'rhair':   [(74, 58, 46), (56, 42, 34), (42, 32, 28), (30, 24, 22)],
    'pipe':    [(150, 100, 62), (118, 76, 46), (88, 56, 36), (62, 40, 28)],
    'ember':   [(255, 232, 140), (255, 176, 70), (226, 110, 40), (170, 64, 30)],
    'smoke':   [(182, 182, 192), (156, 156, 168), (128, 128, 144), (102, 102, 120)],
    'steel':   [(212, 220, 232), (162, 172, 190), (114, 122, 142), (78, 84, 104)],
    'patch':   [(58, 50, 48), (42, 36, 36), (30, 26, 28), (20, 18, 20)],
    'bronze':  [(222, 170, 92), (186, 132, 64), (140, 96, 46), (100, 68, 36)],
    'gem':     [(140, 220, 200), (80, 180, 160), (50, 130, 120), (30, 90, 84)],
    'linen':   [(226, 216, 190), (196, 184, 156), (156, 144, 120), (116, 106, 90)],
    'rtrim':   [(120, 112, 84), (96, 88, 66), (74, 68, 52), (54, 50, 40)],
    'rpatch':  [(110, 104, 78), (88, 82, 62), (66, 62, 48), (48, 44, 36)],
})
DEFAULT = dict(U.DEFAULT)
DEFAULT.update(lean=3, head_pitch=8, sway=-6, twist=0, smoke=0.0,
               Lf=(4.5, 0.8, 3), Rf=(-4.5, -0.6, 3),
               pipe=0.0, glow=0.0, exhale=-1.0, seated=False, lh=None)
M.PAL.update({'emberhot': [(255, 252, 214), (255, 224, 120), (255, 160, 60), (220, 90, 30)],
              'chair': [(150, 104, 64), (120, 80, 50), (92, 60, 40), (66, 44, 32)],
              'chairdk': [(112, 76, 48), (88, 58, 38), (66, 44, 30), (48, 32, 24)]})


def frames(P):
    pel = np.array(P['pel'], float)
    Rt = Rz(math.radians(P['twist'])) @ Rx(-math.radians(P['lean']))
    T = lambda p: pel + Rt @ np.asarray(p, float)
    Rh = Rt @ Rz(math.radians(P['sway'])) @ Rx(-math.radians(P['head_pitch']))
    hc = T((0, 0.5, 25.5))
    return T, Rt, (lambda p: hc + Rh @ np.asarray(p, float)), Rh


SEAT = 8.6          # chair seat top (units)


def chair(x=0.0, y=-2.2):
    """plain tavern chair: plank seat, four legs with stretchers, slatted back (behind the sitter)"""
    from catapult import Box
    pr = []
    pr.append(Box((x, y, SEAT - 0.6), (9.8, 7.0, 0.7), "chair", 30))
    pr.append(Box((x, y + 6.9, SEAT - 0.6), (10.0, 0.35, 0.8), "chairdk", 30))
    for sx in (1, -1):
        for sy in (1, -1):
            pr.append(Cap((x + sx * 8.8, y + sy * 6.0, 0.0), (x + sx * 8.8, y + sy * 6.0, SEAT - 1.0), 0.9, 'chairdk', 31))
        pr.append(Cap((x + sx * 8.8, y - 6.0, 2.6), (x + sx * 8.8, y + 6.0, 2.6), 0.5, 'chairdk', 31))
        pr.append(Cap((x + sx * 8.8, y - 6.4, SEAT), (x + sx * 9.0, y - 8.4, SEAT + 17.0), 0.95, 'chair', 32))   # back posts
        pr.append(Ell((x + sx * 9.0, y - 8.4, SEAT + 17.4), (1.2, 1.2, 1.0), 'chair', 32))
    for k, z in enumerate((SEAT + 6.0, SEAT + 10.5, SEAT + 15.0)):
        pr.append(Box((x, y - 6.6 - 0.11 * (z - SEAT), z), (8.6, 0.45, 1.1 if k < 2 else 1.6), 'chair', 32))
    return pr


def build(pose=None):
    P = dict(DEFAULT); P.update(pose or {})
    T, Rt, Hf, Rh = frames(P)
    # hand targets: right hand holds the pipe bowl under the chin, left hand rests on the sword hilt
    hilt = T((6.2, 4.0, 5.0)) if P['lh'] is None else np.array(P['lh'], float)
    u = P['pipe']                                                      # 0 = pipe resting at the chest, 1 = raised to puff
    bowl_t = Hf((-5.0 + 2.0 * u, 11.0 + 1.6 * u, -12.5 + 5.0 * u))
    sh_r = T((-7.8, 0, 14)); _, hand_r = ik(sh_r, bowl_t, 6.4, 6.2, (-1.0, -0.6, -0.3))
    P['Lh'] = tuple(hilt)
    P['Rh'] = tuple(hand_r)
    P['sword'] = dict(grip=tuple(hand_r), d=(0, 0, 1), back=True)
    pr, _ = U.build(P)
    st = []
    rem = {'cloth': 'rcloak', 'clothdk': 'rcloakdk', 'wrap': 'rjerkin', 'wrapdk': 'rjerkdk', 'bone': 'skin'}
    out = []
    for p in pr:
        if p.grp == 9:                                   # greatsword goes
            continue
        if p.grp == 3:                                   # skull -> rebuilt as a face below
            continue
        if p.grp in (6, 8):                              # legs: trousers + boots
            c = p.c if isinstance(p, Ell) else (p.a + p.b) / 2
            p.mat = 'rboot' if c[2] < 5.5 else 'rpants'
        elif p.grp in (4, 5) and p.mat == 'bone':        # hands: leather gloves
            p.mat = 'rboot'
        else:
            p.mat = rem.get(p.mat, p.mat)
        out.append(p)
    pr = out
    # ---- face in the hood shadow: weathered face, eye patch over the right eye, scar, brows, beard
    pr.append(Ell(Hf((0, 7.6, -1.2)), (5.0, 4.4, 5.8), 'skin', 3, Rh))
    for sx in (1, -1):
        pr.append(Ell(Hf((sx * 2.9, 10.4, -1.6)), (1.6, 1.0, 1.2), 'skin', 3, Rh))           # cheekbones
    pr.append(Ell(Hf((0, 11.8, -1.4)), (1.0, 1.5, 1.8), 'skin', 3, Rh))                       # nose
    pr.append(Ell(Hf((0, 12.6, -2.6)), (0.8, 0.8, 0.6), 'skin', 3, Rh))                       # nose tip
    pr.append(Ell(Hf((0, 10.6, -5.0)), (3.8, 2.2, 2.4), 'stubble', 3, Rh))                    # beard along the jaw
    pr.append(Ell(Hf((0, 10.0, -7.0)), (2.6, 2.0, 1.8), 'stubble', 3, Rh))                    # chin beard
    pr.append(Ell(Hf((0, 9.0, -8.4)), (1.6, 1.4, 1.4), 'rhair', 3, Rh))                       # beard tip
    for sx in (1, -1):
        pr.append(Ell(Hf((sx * 1.6, 11.8, -3.6)), (1.6, 0.8, 0.6), 'stubble', 3, Rh @ Ry(sx * 0.35)))   # moustache halves
    st.append(('lips', Hf((0, 12.0, -4.6)), Rh @ nrm((0, 0.95, -0.2)), 0))
    # left eye (screen right in S): open, a hard look under a heavy brow
    st.append(('eye', Hf((2.2, 11.6, 0.5)), Rh @ nrm((0.3, 0.9, 0.0)), 1))
    pr.append(Ell(Hf((2.2, 11.4, 1.9)), (1.7, 0.7, 0.55), 'rhair', 3, Rh @ Ry(-0.2)))
    # right eye: black leather patch, strap running diagonally across the forehead, a scar under the patch
    pr.append(Ell(Hf((-2.3, 11.5, 0.5)), (1.8, 0.7, 1.6), 'patch', 16, Rh))
    pr.append(Cap(Hf((-2.0, 11.2, 1.8)), Hf((3.6, 9.6, 4.2)), 0.38, 'patch', 16))
    pr.append(Cap(Hf((-3.8, 10.8, 0.4)), Hf((-5.0, 7.0, 0.2)), 0.38, 'patch', 16))
    pr.append(Ell(Hf((-2.0, 11.2, 1.9)), (1.4, 0.6, 0.5), 'rhair', 3, Rh @ Ry(0.25)))
    st.append(('scar', Hf((-2.6, 11.6, -1.4)), Rh @ nrm((-0.3, 0.9, -0.1)), -1))
    for sx in (1, -1):
        pr += M.chain([Hf((sx * 5.0, 5.0, 2.4)), Hf((sx * 5.8, 6.0, -3.0)), Hf((sx * 5.6, 5.6, -8.4))], [1.1, 0.8], 'rhair', 3)
        pr.append(Cap(Hf((sx * 4.2, 6.6, 1.0)), Hf((sx * 4.6, 7.4, -4.6)), 0.6, 'rhair', 3))  # strands framing the face
    pr.append(Ell(Hf((0, 8.4, 4.0)), (5.0, 3.0, 1.3), 'rcloakdk', 2, Rh @ Rx(-0.3)))          # brim shadow
    pr.append(Cap(Hf((-6.6, 6.2, 5.2)), Hf((6.6, 6.2, 5.2)), 0.55, 'rtrim', 2))               # stitched hood edge
    # ---- pipe: mouth -> long stem -> bowl held in the right hand, glowing ember, smoke
    mouth = Hf((-0.8, 11.4, -4.2))
    bowl = hand_r + np.array([0, 0.9, 2.8])
    mid = (mouth + bowl) / 2 + np.array([0, 0.8, -1.2])
    pr += M.chain([mouth, mid, bowl], [0.6, 0.7], 'pipe', 12)
    pr.append(Ell(bowl + [0, 0, 0.6], (1.9, 1.9, 2.2), 'pipe', 12))
    pr.append(Ell(bowl + [0, 0, 2.6], (1.4, 1.4, 0.6), 'emberhot' if P['glow'] > 0.5 else 'ember', 13))
    if P['glow'] > 0.5:                                                 # drawing on the pipe: the ember flares
        pr.append(Ell(bowl + [0, 0, 3.2], (0.8, 0.8, 0.6), 'emberhot', 13))
    e = P['exhale']
    if e >= 0:                                                          # exhaled cloud: leaves the mouth, swells, rises, thins out
        rng = np.random.default_rng(5)
        n = 6 if e < 0.75 else 4
        for k in range(n):
            dirv = np.array([-0.5 + 0.25 * k, 1.0, 0.45])
            c = mouth + dirv * (2.0 + 9.0 * e) + np.array([rng.uniform(-1.5, 1.5), rng.uniform(-1, 1), 6.0 * e * e + k * 0.8 * e])
            r = (0.8 + 1.6 * e) * (1 - 0.1 * k)
            if e > 0.85 and k % 2:
                continue
            pr.append(Ell(c, (r, r, r * 0.8), 'smoke', 22 + k))
    ph = P['smoke']
    for k in range(5):                                                   # curling smoke from the bowl
        z = 3.5 + 3.2 * k
        c = bowl + np.array([-1.0 * k + 1.2 * math.sin(ph + k * 1.2), 0.8 * math.cos(ph + k * 0.9) + 0.6 * k, z])
        if k % 2 == 0 or k == 1:
            pr.append(Ell(c, (1.2 - 0.1 * k, 1.2 - 0.1 * k, 1.0), 'smoke', 14 + k))
    for k in range(3 if e < 0 else 0):                                    # a puff drifting from the mouth
        pr.append(Ell(mouth + np.array([-4.5 - 1.6 * k, 2.0 + 1.0 * k, 3.0 + 2.2 * k + 0.6 * math.sin(ph + k)]), (0.9 - 0.15 * k,) * 3, 'smoke', 20 + k))
    # ---- long cloak hanging behind to the calves, cloak clasp
    if not P['seated']:
        pr.append(Ell(T((0, -5.2, 1.0)), (8.0, 2.2, 15.0), 'rcloak', 1, Rt @ Rx(0.12)))
        for sx in (1, -1):
            pr.append(Ell(T((sx * 7.2, -2.8, 3.0)), (1.8, 3.4, 13.0), 'rcloakdk', 1, Rt @ Rz(sx * 0.2)))
    else:                                                                # seated: cloak falls over the seat and hangs behind
        pr.append(Ell(T((0, -5.4, 4.0)), (7.6, 2.0, 9.5), 'rcloak', 1, Rt @ Rx(0.25)))
        for sx in (1, -1):
            pr.append(Ell(T((sx * 7.0, -2.4, 6.5)), (1.6, 3.0, 6.5), 'rcloakdk', 1, Rt @ Rz(sx * 0.2)))
    pr.append(Ell(T((2.8, 5.6, 15.6)), (1.7, 0.7, 1.7), 'bronze', 17))                       # round bronze clasp
    pr.append(Ell(T((2.8, 6.2, 15.6)), (0.6, 0.4, 0.6), 'gem', 17))
    pr.append(Cap(T((-2.8, 5.6, 15.6)), T((2.8, 5.6, 15.6)), 0.35, 'bronze', 17))            # clasp chain
    # linen shirt collar at the neck
    pr.append(Ell(T((0, 4.8, 14.4)), (2.2, 0.8, 1.8), 'linen', 1))
    # baldric across the chest (right shoulder -> left hip) with buckles, bracers, knife, second pouch
    bal = [T((-6.2, 4.6, 14.6)), T((0, 5.9, 9.0)), T((6.0, 4.8, 3.6))]
    pr += M.chain(bal, [0.9, 0.9], 'rjerkdk', 18)
    for q in (T((-3.6, 5.6, 12.2)), T((3.4, 5.6, 6.2))):
        pr.append(Ell(q, (1.0, 0.5, 1.0), 'steel', 18))
    for sx, hand in ((1, np.array(P['Lh'], float)), (-1, np.array(P['Rh'], float))):
        shp = T((sx * 7.8, 0, 14))
        elb, hd = ik(shp, hand, 6.4, 6.2, (sx * 1.0, -0.6, -0.3))
        dd = nrm(hd - elb)
        pr.append(Cap(elb + dd * 1.6, hd - dd * 1.4, 2.25, 'rjerkdk', 4 if sx > 0 else 5))       # leather bracer
        for k in range(3):
            q = elb + dd * (2.4 + 1.2 * k)
            pr.append(Ell(q, (2.4, 2.4, 0.4), 'rboot', 4 if sx > 0 else 5, M.frame_from(dd, [0, 0, 1.0] if abs(dd[2]) < 0.9 else [1, 0, 0])))
    pr.append(Ell(T((-6.2, 2.0, 1.8)), (1.6, 1.4, 2.0), 'rjerkin', 1))                        # second pouch
    pr.append(Cap(T((-5.0, 4.4, 1.2)), T((-5.6, 5.0, -4.4)), 0.8, 'rjerkdk', 1))              # knife sheath
    pr.append(Cap(T((-5.0, 4.4, 1.2)), T((-4.8, 4.2, 3.6)), 0.55, 'pipe', 1))
    # boots: turned-down cuffs + strap buckles; worn patch on the cloak
    for side, sx in (('L', 1), ('R', -1)):
        f = np.array(P[side + 'f'], float)
        pr.append(Ell(f + [0, 0.2, 4.0], (2.9, 2.9, 1.0), 'rjerkin', 6 if sx > 0 else 8))
        pr.append(Ell(f + [sx * 0.2, 2.2, 1.6], (0.7, 0.4, 0.6), 'steel', 6 if sx > 0 else 8))
    if P['seated']:
        pr += chair()
    pr.append(Ell(T((-3.0, -7.2, -2.0)), (2.4, 0.6, 2.6), 'rcloakdk', 1, Rt))
    pr.append(Ell(T((3.6, -7.0, -8.0)), (2.0, 0.6, 2.2), 'rpatch', 1, Rt))
    # ---- belt with a pouch, sword sheathed on the left hip
    pr.append(Ell(T((0, 0, 3.0)), (7.2, 5.4, 1.2), 'rboot', 1))
    pr.append(Ell(T((-4.4, 4.0, 1.6)), (2.0, 1.4, 2.2), 'rjerkdk', 1))
    sc0 = T((6.4, 2.6, 3.4)); sc1 = T((7.6, -8.0, -10.5)) if not P['seated'] else T((8.6, -12.5, -3.0))
    pr.append(Cap(sc0, sc1, 1.25, 'rjerkdk', 15))
    pr.append(Cap(sc1 - (sc1 - sc0) * 0.08, sc1, 1.4, 'steel', 15))                  # chape
    d = nrm(sc0 - sc1)
    pr.append(Cap(sc0, sc0 + d * 4.0, 0.8, 'rboot', 15))                              # grip
    side = nrm(np.cross(d, [0, 0, 1.0]))
    pr.append(Cap(sc0 - side * 2.4, sc0 + side * 2.4, 0.6, 'steel', 15))              # crossguard
    pr.append(Ell(sc0 + d * 4.6, (1.0, 1.0, 1.0), 'steel', 15))                       # pommel
    return pr, st


STAMP = {'eye': (["WK"], ["K"]), 'nose': (["K"], ["K"]), 'lips': (["DD"], ["D"]), 'scar': (["S.", ".S", ".S"], ["S", "S"])}
COL = {'K': (26, 20, 18), 'W': (236, 226, 200), 'D': (120, 60, 52), 'S': (206, 120, 106)}


def draw(pr, st, yaw):
    old = dict(U.STAMP), dict(U.COL)
    U.STAMP.clear(); U.STAMP.update(STAMP); U.COL.clear(); U.COL.update(COL)
    try:
        return U.draw(pr, st, yaw)
    finally:
        U.STAMP.clear(); U.STAMP.update(old[0]); U.COL.clear(); U.COL.update(old[1])


if __name__ == "__main__":
    DST = 'npc_tropiciel_out'; os.makedirs(DST, exist_ok=True)
    pr, st = build()
    BG = (64, 52, 46, 255)
    row = np.zeros((93, 82 * 8, 4), np.uint8)
    for i, dn in enumerate(M.DIRS):
        f = draw(pr, st, math.radians(45 * i))
        row[:, i * 82:(i + 1) * 82] = f
        Image.fromarray(f).save(f'{DST}/npc_tropiciel_{dn}.png')
        ys, xs = np.where(f[..., 3] > 0)
        if ys.min() < 1 or xs.min() < 1 or xs.max() > 80 or ys.max() > 91:
            print('edge', dn)
    Image.fromarray(row).save(f'{DST}/npc_tropiciel_8_kierunkow.png')
    W = 82 * 8 * 2
    sheet = Image.new('RGBA', (W, 93 * 5 + 20 + 93 * 2), BG)
    for k, i in enumerate((0, 1)):
        b = Image.new('RGBA', (82, 93), BG); b.alpha_composite(Image.fromarray(row[:, i * 82:(i + 1) * 82]))
        sheet.paste(b.resize((82 * 5, 93 * 5), Image.NEAREST), (10 + k * 82 * 5, 0))
    sc = Image.new('RGBA', (82 * 3, 93), BG)
    sc.alpha_composite(Image.open('undead_out/npc_nieumarly_SE.png').crop((0, 0, 82, 93)), (0, 0))
    sc.alpha_composite(Image.fromarray(row[:, 82:164]), (82, 0))
    sc.alpha_composite(Image.open('out/hero_minotaur_SE.png').crop((0, 0, 82, 93)), (164, 0))
    sheet.paste(sc.resize((82 * 3 * 2, 93 * 2), Image.NEAREST), (82 * 10 + 40, 93 * 1))
    d = Image.new('RGBA', (82 * 8, 93), BG); d.alpha_composite(Image.fromarray(row))
    sheet.paste(d.resize((W, 93 * 2), Image.NEAREST), (0, 93 * 5 + 20))
    sheet.save(f'{DST}/npc_tropiciel_akcept.png')
    print('ok')


# ------------------------------------------------------------------ dialog portrait (bust, 128x128)
PSTAMP = {'eye': (["KKKKK", "KWWDK", ".KKK."], ["KKK", "WDK", "KK."]),
          'nose': (["K"], ["K"]),
          'lips': (["DDDDD", ".DDD."], ["DDD"]),
          'scar': (["S...", ".S..", ".SS.", "..S.", "..S."], ["S.", "S.", ".S", ".S"]),
          'wr': (["D..", ".D.", "D.."], ["D.", ".D"]),
          'fold': (["D", "D", ".", "D"], ["D", "D"])}
PCOL = {'K': (24, 18, 16), 'W': (236, 226, 200), 'D': (96, 52, 44), 'S': (214, 128, 112)}


def portrait(yaw_deg=-28, k=4.2, size=128):
    import chop_mino as CM
    pr, st = build(dict(smoke=0.8))
    P = dict(DEFAULT)
    _, _, Hf, _ = frames(P)
    hc = Hf((0, 4.0, -3.0)) * k
    yaw = math.radians(yaw_deg)
    (sx, sy), _ = CM.proj(hc, yaw, 0, 0)
    CM.set_cell(size, size, int(size / 2 - sx), int(size * 0.47 - sy))
    pr = [p for p in pr if p.mat not in ('smoke',) and not (p.mat == 'rcloakdk' and p.grp == 2)]
    pr = [Ell(p.c * k, p.r * k, p.mat, p.grp, p.R) if isinstance(p, Ell) else Cap(p.a * k, p.b * k, p.r * k, p.mat, p.grp) for p in pr]
    st = [(kd, p * k, n, s) for kd, p, n, s in st]
    st.append(('wr', Hf((3.6, 10.8, 0.2)) * k, nrm(Hf((0.5, 1.0, 0)) - Hf((0, 0, 0))), 1))           # crow's feet
    st.append(('fold', Hf((-1.9, 12.0, -2.6)) * k, nrm(Hf((0, 1.0, -0.2)) - Hf((0, 0, 0))), 0))     # nose-to-mouth lines
    st.append(('fold', Hf((1.9, 12.0, -2.6)) * k, nrm(Hf((0, 1.0, -0.2)) - Hf((0, 0, 0))), 0))
    bowl3 = None
    for p in pr:
        if p.mat == 'ember':
            bowl3 = p.c
    eye_world = Hf((0, 11.5, 0.8)) * k
    old = dict(U.STAMP), dict(U.COL)
    U.STAMP.clear(); U.STAMP.update(PSTAMP); U.COL.clear(); U.COL.update(PCOL)
    try:
        img = U.draw(pr, st, yaw)
    finally:
        U.STAMP.clear(); U.STAMP.update(old[0]); U.COL.clear(); U.COL.update(old[1])
        (ex, ey), _ = CM.proj(eye_world, yaw, M.AX, M.AY)
        (bx, by), _ = CM.proj(bowl3, yaw, M.AX, M.AY) if bowl3 is not None else ((0, 0), 0)
        CM.set_cell(82, 93, 41, 82)
    # hood shadow: skin and hair above the eye line get darker toward the brim (ordered dither)
    yy, xx = np.mgrid[0:size, 0:size]
    B = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0
    skin = np.zeros((size, size), bool)
    for c in M.PAL['skin'] + M.PAL['rhair'] + M.PAL['stubble']:
        skin |= np.all(img[..., :3] == c, axis=2)
    sh = np.clip((ey + 3 - yy) / 14.0, 0, 1)
    dark = skin & (sh * 0.9 > B[yy % 4, xx % 4])
    img[dark, :3] = (img[dark, :3] * 0.62).astype(np.uint8)
    # pipe smoke: thin dithered wisps curling up from the bowl
    if bowl3 is not None:
        for w in range(3):
            for i in range(60):
                t = i / 60
                x = bx - 2 + w * 3 + 7 * math.sin(t * 7 + w * 2) * t - 18 * t * (1 if w != 1 else 0.6)
                y = by - 4 - 70 * t
                if 0 <= int(y) < size and 0 <= int(x) < size and (i + w) % 2 == 0 and np.random.default_rng(i * 7 + w).random() > t * 0.8:
                    for dx in range(2 if t < 0.5 else 1):
                        X = int(x) + dx
                        if X < size:
                            img[int(y), X, :3] = (196, 196, 206) if t < 0.4 else (170, 170, 184)
                            img[int(y), X, 3] = 255
    return img


def framed(img, size=128):
    """portrait in a dark wooden frame with a warm candle-lit background, for the dialog window"""
    bg = np.zeros((size + 8, size + 8, 4), np.uint8); bg[..., 3] = 255
    yy, xx = np.mgrid[0:size + 8, 0:size + 8]
    d = np.hypot(xx - (size + 8) * 0.35, yy - (size + 8) * 0.75) / size
    t = np.clip(1 - d, 0, 1)
    bg[..., 0] = (34 + 70 * t).astype(np.uint8); bg[..., 1] = (26 + 40 * t).astype(np.uint8); bg[..., 2] = (24 + 16 * t).astype(np.uint8)
    B = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0
    q = ((t * 6) % 1 > B[yy % 4, xx % 4]).astype(int)
    bg[..., 0] = np.clip(bg[..., 0] + q * 6, 0, 255)
    out = Image.fromarray(bg)
    out.alpha_composite(Image.fromarray(img), (4, 4))
    a = np.array(out)
    for i, c in enumerate([(30, 20, 14), (120, 82, 50), (86, 58, 36), (30, 20, 14)]):
        a[i, :, :3] = c; a[-1 - i, :, :3] = c; a[:, i, :3] = c; a[:, -1 - i, :3] = c
    return Image.fromarray(a)
