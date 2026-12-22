"""Minotaur hero: 8 directions x 15 frames, cell 82x93, feet anchor (41,82).
Character built from analytic 3D primitives (ellipsoids, capsules), posed per frame,
ray-traced orthographically per pixel, cel-shaded and outlined."""
import numpy as np, math, json, os
from PIL import Image

CW, CH = 82, 93
AX, AY = 41, 82
PITCH = math.radians(28)
R_ = np.array([1.0, 0, 0])
F_ = np.array([0, -math.cos(PITCH), -math.sin(PITCH)])
U_ = np.array([0, -math.sin(PITCH), math.cos(PITCH)])
LIGHT = np.array([-0.6, 0.55, 0.75]); LIGHT /= np.linalg.norm(LIGHT)
OUT = np.array([22, 16, 18])

PAL = {
    'fur':     [(152, 96, 62), (116, 70, 46), (84, 50, 36), (58, 34, 28)],
    'furdark': [(76, 48, 36), (56, 36, 28), (42, 28, 24), (30, 20, 20)],
    'muzzle':  [(178, 148, 120), (146, 118, 96), (112, 88, 72), (84, 64, 56)],
    'chest':   [(172, 120, 82), (140, 94, 64), (106, 70, 50), (78, 50, 38)],
    'nose':    [(92, 76, 78), (68, 54, 58), (50, 40, 44), (36, 28, 32)],
    'horntip': [(132, 118, 100), (96, 84, 72), (68, 58, 52), (48, 40, 38)],
    'scar':    [(206, 150, 132), (186, 128, 112), (150, 100, 90), (120, 80, 72)],
    'horn':    [(242, 234, 208), (214, 200, 168), (168, 152, 122), (122, 108, 88)],
    'steel':   [(212, 220, 232), (162, 172, 190), (114, 122, 142), (78, 84, 104)],
    'edge':    [(244, 248, 252), (206, 214, 226), (152, 160, 178), (106, 112, 130)],
    'leather': [(124, 72, 46), (98, 54, 36), (72, 40, 30), (52, 30, 24)],
    'cloth':   [(206, 66, 56), (166, 44, 42), (122, 30, 32), (86, 22, 26)],
    'gold':    [(244, 206, 92), (214, 168, 58), (164, 120, 40), (118, 84, 30)],
    'hoof':    [(96, 90, 98), (68, 62, 72), (50, 46, 56), (36, 32, 42)],
    'wood':    [(172, 122, 72), (138, 94, 54), (102, 68, 42), (74, 48, 32)],
    'dust':    [(206, 192, 168), (176, 160, 136), (140, 126, 106), (108, 96, 82)],
}
# Glastemia: części stroju jako osobne materiały – kolory paczki przesunięte o 1–3 (niewidoczne), żeby gra mogła je
# dokładnie rozpoznać i przekolorować wg przedmiotu (src/chars/minotaur.ts, PARTS). Klucz: (materiał bazowy, przesunięcie).
PARTS = {
    'axesteel': ('steel', (0, 0, 1)), 'axeedge': ('edge', (0, 0, 1)), 'axewood': ('wood', (0, 1, 0)), 'axegrip': ('leather', (0, 0, 1)),
    'pauldron': ('steel', (0, 1, 0)), 'pgold': ('gold', (0, 0, 1)), 'harness': ('leather', (0, 1, 0)),
    'bracer': ('leather', (1, 0, 0)), 'studs': ('gold', (0, 1, 0)),
    'legwrap': ('leather', (0, 0, 2)), 'hoofx': ('hoof', (0, 0, 1)),
    'horngold': ('gold', (1, 0, 0)), 'horncap': ('horntip', (0, 0, 1)),
    'loin': ('cloth', (0, 0, 1)),
    # łuk minotaura-łowcy (Glastemia)
    'bowwood': ('wood', (1, 0, 0)), 'bowgrip': ('leather', (1, 0, 1)), 'bowstring': ('horn', (0, 1, 1)),
    'arrow': ('wood', (0, 0, 2)), 'arrowhead': ('steel', (1, 0, 0)),
}
for _k, (_b, _o) in PARTS.items():
    PAL[_k] = [tuple(int(c + o) for c, o in zip(col, _o)) for col in PAL[_b]]
_all = [c for v in PAL.values() for c in v]
assert len(_all) == len(set(_all)), 'kolory materiałów muszą być unikalne'

# minotaurzyca: MINO_FEMALE=1 – łagodniejsze rysy, różowe oczy, węższa i nieco mniejsza sylwetka
FEMALE = os.environ.get('MINO_FEMALE') == '1'
if FEMALE:
    PAL['fur'] = [(164, 108, 72), (128, 80, 54), (94, 58, 42), (64, 40, 32)]
    PAL['chest'] = [(184, 132, 94), (152, 104, 74), (116, 78, 58), (86, 56, 44)]
    PAL['muzzle'] = [(194, 160, 136), (160, 128, 108), (124, 98, 82), (92, 72, 62)]
    PAL['nose'] = [(150, 100, 112), (118, 76, 90), (88, 56, 68), (62, 40, 50)]
# łaty (Glastemia): osobny materiał sierści – gra maluje je w kolorze łat albo jak resztę sierści
PAL['furspot'] = [tuple(c + o for c, o in zip(col, (0, 0, 2))) for col in PAL['fur']]
_all = [c for v in PAL.values() for c in v]
assert len(_all) == len(set(_all)), 'kolory materiałów muszą być unikalne'
# warianty (Glastemia): rogi, broń (axe / bow / none), łaty; skala całości ×1,2
HORN = os.environ.get('MINO_HORNS', 'both')
WEAPON = 'axe'
SPOTS = True
# Glastemia: łuk łowcy w lewej ręce (stanie, chód) zamiast na plecach – tylko arkusz base_bow (build_game.py)
BOW_HELD = False
# blizny (Glastemia): 5 rodzajów do wyboru w kreatorze; w arkuszach bez blizn, każdy rodzaj to nakładka
# scars_<rodzaj>_<kind>.png liczona z tego samego renderu (render zapisuje piksele blizn w SCAR_LOG)
SCARS = ['chest', 'eye', 'cheek', 'shoulder', 'cross']
SCAR_LOG = None
SKIN_MATS = ('fur', 'furdark', 'furspot', 'chest', 'muzzle')
BIG = 1.2
# proporcje: BW – szerokość tułowia, HS/HR – długość/grubość rogów, LW/AW – nogi/ręce, PW – naramiennik, SC – skala całości
BW, HS, HR, LW, AW, PW, SC = (0.84, 0.8, 0.78, 0.88, 0.84, 0.85, 0.94) if FEMALE else (1, 1, 1, 1, 1, 1, 1)
SC *= BIG


def nrm(v):
    v = np.asarray(v, float); n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


def Rx(a):
    c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def Ry(a):
    c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def Rz(a):
    c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def frame_from(d, b):
    """orthonormal basis with axis0=b (perp to d), axis1=d, axis2=n"""
    d = nrm(d); b = nrm(np.asarray(b) - np.dot(b, d) * d); n = np.cross(b, d)
    return np.stack([b, d, n], 1)


# ---------------- primitives ----------------
class Ell:
    def __init__(s, c, r, mat, grp, Rm=np.eye(3)):
        s.c, s.r, s.mat, s.grp, s.R = np.asarray(c, float), np.asarray(r, float), mat, grp, np.asarray(Rm, float)

    def xf(s, M, t):
        return Ell(M @ s.c + t, s.r, s.mat, s.grp, M @ s.R)

    def hit(s, O, D):
        o = ((O - s.c) @ s.R) / s.r
        d = (D @ s.R) / s.r
        a = (d * d).sum(1); b = (o * d).sum(1); c = (o * o).sum(1) - 1
        h = b * b - a * c
        t = np.where(h >= 0, (-b - np.sqrt(np.maximum(h, 0))) / a, np.inf)
        pl = o + t[:, None] * d  # unit-sphere coords
        nl = pl / s.r            # gradient in local scaled coords
        n = nl @ s.R.T
        return t, n


class Cap:
    def __init__(s, a, b, r, mat, grp):
        s.a, s.b, s.r, s.mat, s.grp = np.asarray(a, float), np.asarray(b, float), r, mat, grp

    def xf(s, M, t):
        return Cap(M @ s.a + t, M @ s.b + t, s.r, s.mat, s.grp)

    def hit(s, O, D):
        ba = s.b - s.a; oa = O - s.a
        baba = ba @ ba; bard = D @ ba; baoa = oa @ ba; rdoa = (oa * D).sum(1); oaoa = (oa * oa).sum(1)
        A = baba - bard * bard
        A = np.where(np.abs(A) < 1e-9, 1e-9, A)
        B = baba * rdoa - baoa * bard
        C = baba * oaoa - baoa * baoa - s.r * s.r * baba
        h = B * B - A * C
        t = np.full(len(O), np.inf)
        ok = h >= 0
        tb = (-B - np.sqrt(np.maximum(h, 0))) / A
        y = baoa + tb * bard
        body = ok & (y > 0) & (y < baba)
        t[body] = tb[body]
        # caps
        oc = np.where((y <= 0)[:, None], oa, O - s.b)
        b2 = (D * oc).sum(1); c2 = (oc * oc).sum(1) - s.r * s.r
        h2 = b2 * b2 - c2
        capok = ok & ~body & (h2 > 0)
        t[capok] = (-b2 - np.sqrt(np.maximum(h2, 0)))[capok]
        P = O + np.where(np.isfinite(t), t, 0)[:, None] * D
        pa = P - s.a
        k = np.clip((pa @ ba) / baba, 0, 1)
        n = P - (s.a + k[:, None] * ba)
        return t, n


def chain(pts, radii, mat, grp):
    return [Cap(pts[i], pts[i + 1], radii[i], mat, grp) for i in range(len(pts) - 1)]


def ik(a, c, l1, l2, hint):
    a, c = np.asarray(a, float), np.asarray(c, float)
    v = c - a; d = np.linalg.norm(v)
    dmax = l1 + l2 - 0.05
    if d > dmax:
        c = a + v / d * dmax; v = c - a; d = dmax
    x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(l1 * l1 - x * x, 0))
    u = v / d
    p = np.asarray(hint, float) - np.dot(hint, u) * u
    p = nrm(p) if np.linalg.norm(p) > 1e-6 else np.array([0, 1.0, 0])
    return a + u * x + p * h, c


def _scaled(p, k):
    """prymityw przeskalowany względem początku układu (stóp)"""
    if isinstance(p, Ell):
        return Ell(p.c * k, p.r * k, p.mat, p.grp, p.R)
    return Cap(p.a * k, p.b * k, p.r * k, p.mat, p.grp)


# ---------------- rogi (Glastemia): warianty ----------------
HORNS = ['both', 'broken', 'straight', 'curved', 'up', 'down', 'filed']


def horn_prims(kind, sx, Hf, Rh_):
    """róg po stronie sx w układzie głowy: kość (horn), szpic / nasadka (horncap), pierścień u nasady (horngold)"""
    if kind == 'none':
        return []
    H, R = HS, HR
    base = Hf((sx * 7.0, -0.4, 5.4))
    if kind == 'broken' and sx < 0:                   # prawy róg odłamany w połowie – postrzępiony koniec
        k = [base, Hf((sx * 11.0 * H, 0.1, 6.5))]
        out = chain(k, [2.8 * R], 'horn', 3)
        out.append(Ell(Hf((sx * 11.6 * H, 0.3, 6.9)), (1.9 * R, 1.6 * R, 2.2 * R), 'horncap', 3, Rh_ @ Ry(sx * 0.6)))
        out.append(Cap(Hf((sx * 11.2 * H, 0.1, 7.6)), Hf((sx * 12.0 * H, 0.4, 8.6)), 0.8 * R, 'horncap', 3))
    else:
        mid, cap = {
            'both': ([(12.0, 0.2, 6.8), (15.2, 1.0, 10.4)], [(16.0, 2.2, 14.6), (14.6, 3.4, 18.4)]),
            'broken': ([(12.0, 0.2, 6.8), (15.2, 1.0, 10.4)], [(16.0, 2.2, 14.6), (14.6, 3.4, 18.4)]),
            'straight': ([(12.0, 0.6, 6.4), (16.6, 1.4, 7.2)], [(19.4, 2.0, 7.8), (22.0, 2.6, 8.3)]),
            'curved': ([(12.4, 0.8, 7.0), (15.4, 4.0, 9.4)], [(14.4, 7.4, 10.8), (11.6, 9.6, 10.4)]),
            'up': ([(9.4, -0.2, 9.4), (10.6, 0.3, 14.6)], [(10.6, 0.9, 18.6), (9.8, 1.6, 22.4)]),
            'down': ([(12.2, -0.2, 5.2), (15.2, 1.4, 2.0)], [(14.8, 3.4, -1.6), (12.8, 5.2, -3.6)]),
            'filed': ([(10.4, -0.1, 6.3)], [(11.2, 0.0, 6.6)]),
        }[kind]
        f = lambda q: Hf((sx * q[0] * H, q[1], q[2] * (H if kind != 'down' else 1)))
        pts = [base] + [f(q) for q in mid]
        out = chain(pts, [2.8 * R, 2.3 * R][:len(pts) - 1], 'horn', 3)
        if kind == 'filed':                              # spiłowany: płaski, jaśniejszy przekrój
            out += chain([pts[-1], f(cap[0])], [2.5 * R], 'horncap', 3)
        else:
            out += chain([pts[-1], f(cap[0]), f(cap[1])], [1.7 * R, 0.9 * R], 'horncap', 3)
    out.append(Ell(Hf((sx * 8.4, -0.2, 5.8)), (2.2 * R, 2.2 * R, 1.6), 'horngold', 3, Rh_))   # pierścień
    return out


# ---------------- łaty (Glastemia): płaskie plamy na powierzchni ciała ----------------
def _patch(c, n, a, mat='furspot'):
    n = nrm(n); t1 = nrm(np.cross(n, [0, 0, 1.0]) if abs(n[2]) < 0.9 else np.cross(n, [1.0, 0, 0])); t2 = np.cross(n, t1)
    return Ell(c - n * 0.35, (a[0], a[1], 0.75), mat, 1, np.stack([t1, t2, n], 1))


def _on_ell(Tf, Rm, ctr, r, u):
    u = nrm(u); pl = u / math.sqrt(((u / np.asarray(r)) ** 2).sum())
    nl = pl / np.asarray(r) ** 2
    return Tf(np.asarray(ctr) + pl), Rm @ nrm(nl)


SPOT_TORSO = [((0.5, 0.7, 0.4), (4.2, 3.2)), ((-0.7, -0.6, 0.2), (4.6, 3.6)), ((0.95, -0.1, -0.2), (3.4, 2.8)),
              ((-0.3, 0.9, -0.5), (3.0, 2.4)), ((0.2, -0.9, -0.4), (3.2, 2.6))]


def spot_prims(T, Rt, Hf, Rh_, P):
    out = []
    for u, a in SPOT_TORSO:
        c, n = _on_ell(T, Rt, (0, 0, 10.5), (11 * BW, 7.6, 8.4), u)
        out.append(_patch(c, n, a))
    hr = (8.8, 8.2, 8.6) if FEMALE else (9.6, 8.8, 9.0)
    for u, a in [((-0.55, 0.6, 0.55), (3.4, 2.8)), ((0.6, -0.5, 0.4), (3.0, 2.6))]:
        c, n = _on_ell(Hf, Rh_, (0, 0, 0), hr, u)
        a = tuple(x * 0.85 for x in a)
        out.append(Ell(c - n * 0.35, (a[0], a[1], 0.75), 'furspot', 2, _patch(c, n, a).R))
    # udo lewej nogi i przedramię prawej ręki – plama na powierzchni kapsuły
    hip = T((5 * (0.92 if FEMALE else 1), 0, -1))
    knee, _ = ik(hip, np.array(P['Lf'], float), 7.4, 6.8, (0, 1, 0.1))
    ax_ = nrm(knee - hip); side = nrm(np.cross(ax_, [0, 0, 1.0]) if abs(ax_[2]) < 0.95 else np.array([1.0, 0, 0]))
    for sgn in (1, -1):
        n = nrm(side * sgn + Rt @ np.array([0, 0.6, 0]))
        out.append(Ell((hip + knee) / 2 + n * (4.3 * LW - 0.35), (2.6, 3.2, 0.75), 'furspot', 6, _patch(np.zeros(3), n, (1, 1)).R))
    return out


# ---------------- łuk (Glastemia) ----------------
def bow_prims(grip, d, b, draw=0.0, hand=None, arrow=False):
    """łuk: majdan w grip, ramiona wzdłuż d (góra), wygięte do łucznika (−b); cięciwa do dłoni hand przy naciągu"""
    grip = np.asarray(grip, float); d = nrm(d); b = nrm(np.asarray(b, float) - np.dot(b, d) * d)
    L = 16.5
    pts = [grip + d * (L * t) - b * (3.2 * t * t) for t in np.linspace(-1, 1, 9)]
    out = [Cap(pts[i], pts[i + 1], 1.15 if abs(i - 3.5) < 2 else 0.9, 'bowwood', 8) for i in range(8)]
    out.append(Cap(grip - d * 1.6, grip + d * 1.6, 1.35, 'bowgrip', 8))
    top, bot = pts[-1], pts[0]
    if draw > 0 and hand is not None:
        nock = np.asarray(hand, float)
    else:
        nock = (top + bot) / 2 - b * 0.2
    out += [Cap(top, nock, 0.42, 'bowstring', 8), Cap(nock, bot, 0.42, 'bowstring', 8)]
    if arrow:
        tipp = grip + b * 4.0 if draw > 0 else nock + b * 18
        out.append(Cap(nock, tipp, 0.5, 'arrow', 8))
        out.append(Ell(tipp + b * 0.9, (0.9, 0.9, 1.6), 'arrowhead', 8, frame_from(b, d)))
    return out


def BOW_BACK(P):
    pel = np.array(P.get('pel', (0, 0, 16)), float)
    Rt = Rz(math.radians(P.get('twist', 0))) @ Rx(-math.radians(P.get('lean', 0)))
    return dict(grip=tuple(pel + Rt @ np.array([0, -8.6, 8.0])), d=tuple(Rt @ np.array([0.62, 0, 0.78])), b=tuple(Rt @ np.array([0, -1.0, 0])))


# ---------------- character ----------------
DEFAULT = dict(
    pel=(0, 0, 16), lean=5, twist=0, roll=0, head_pitch=7, head_yaw=0,
    Lh=(13.5, 3, 15.5), Rh=(-13.5, 3, 15.5),
    Lf=(5.5, 0, 3), Rf=(-5.5, 0, 3),
    axe=dict(grip=None, d=(-0.6, 0.62, 0.5), b=(0.5, -0.1, 0.8)), two_hand=False,   # na ukos w bok: ostrze z dala od klatki piersiowej
    tail=(0, -3, -9), glob=None, extra=[], eyes_closed=False,
)


def build_char(pose):
    P = dict(DEFAULT); P.update(pose)
    prims, decals, stamps = [], [], []
    pel = np.array(P['pel'], float)
    Rt = Rz(math.radians(P['twist'])) @ Rx(-math.radians(P['lean'])) @ Ry(math.radians(P['roll']))
    T = lambda p: pel + Rt @ np.asarray(p, float)           # torso frame, origin at pelvis
    Rh_ = Rt @ Rz(math.radians(P['head_yaw'])) @ Rx(-math.radians(P['head_pitch']))
    hc = T((0, 1.5, 26.5))
    Hf = lambda p: hc + Rh_ @ np.asarray(p, float)          # head frame

    # torso
    prims.append(Ell(T((0, 0, 10.5)), (11 * BW, 7.6, 8.4), 'fur', 1, Rt))
    prims.append(Ell(T((0, 0.3, 3.5)), (8.6 * (1.04 if FEMALE else 1), 6.4, 5.8), 'fur', 1, Rt))
    prims.append(Ell(T((0, 3.6, 11)), (7.2 * BW, 4.6, 6.4), 'chest', 1, Rt))
    prims.append(Cap(T((0, 0, 14)), T((0, 0.8, 21)), 5.8 * (0.82 if FEMALE else 1), 'fur', 1))   # neck
    # belt + loincloth
    prims.append(Ell(T((0, 0.2, 2.2)), (9.4 * BW, 7.0, 1.9), 'harness', 1, Rt))
    prims.append(Ell(T((0, 6.4, -3.6)), (4.8, 1.2, 5.6), 'loin', 1, Rt))
    prims.append(Ell(T((0, -6.2, -3.4)), (5.2, 1.2, 5.4), 'loin', 1, Rt))
    stamps.append((T((0, 7.4, 2.6)), Rt @ np.array([0, 1.0, 0]), 'skull', None))
    prims.append(Ell(T((0, -3.6, 18.5)), (9.6 * BW, 6.6 * (0.85 if FEMALE else 1), 7.0 * (0.85 if FEMALE else 1)), 'fur', 1, Rt))
    for mx, my, mz, r in [(0, -2.5, 22.5, 6.5), (6, -1.5, 20, 5.0), (-6, -1.5, 20, 5.0), (3.5, 1.5, 21.5, 4.5),
                          (-3.5, 1.5, 21.5, 4.5), (0, -6.5, 17, 4.5)]:
        r *= 0.78 if FEMALE else 1                       # grzywa na garbie (u niej mniejsza)
        prims.append(Ell(T((mx * BW, my, mz)), (r, r * 0.9, r * 0.85), 'furdark', 1, Rt))
    for sx in (1, -1):
        prims.append(Ell(T((sx * 4.0 * BW, 4.8, 12.6)), (4.0, 3.0, 3.2) if FEMALE else (4.6, 3.2, 3.6), 'chest', 1, Rt))
    if FEMALE:                                            # opaska na piersi w kolorze przepaski
        prims.append(Ell(T((0, 5.2, 12.8)), (8.0, 3.2, 2.3), 'loin', 1, Rt))
    # blizny (Glastemia): wszystkie rodzaje jako osobne decale 'scar:<rodzaj>' – render rysuje je tylko do SCAR_LOG
    def surf(c, r, R, u):                                 # punkt na powierzchni elipsoidy w kierunku u (układ elipsoidy)
        u = nrm(np.asarray(u, float))
        return c + R @ (np.asarray(r, float) * u)
    def sline(c, r, R, u0, u1, n, tag):
        for i in range(n):
            t = i / max(1, n - 1)
            decals.append((surf(c, r, R, np.asarray(u0, float) * (1 - t) + np.asarray(u1, float) * t), tag, 0 if i < n // 2 else 1))
    for j in range(3):                                    # pazury na piersi (dawne blizny samca)
        for i in range(4):
            decals.append((T((1.6 + j * 1.6 + i * 0.9, 8.2 - 0.1 * i, 15.0 - i * 1.3 - j * 0.3)), 'scar:chest', 0 if i < 2 else 1))
    cc, cr = T((0, 3.6, 11)), (7.2 * BW, 4.6, 6.4)        # krzyż na piersi
    sline(cc, cr, Rt, (-0.55, 0.8, 0.55), (0.45, 0.85, -0.5), 9, 'scar:cross')
    sline(cc, cr, Rt, (0.55, 0.8, 0.55), (-0.45, 0.85, -0.5), 9, 'scar:cross')
    hr = (8.8, 8.2, 8.6) if FEMALE else (9.6, 8.8, 9.0)    # przez lewe oko (od czoła po policzek)
    sline(Hf((0, 0, 0)), hr, Rh_, (0.5, 0.62, 0.62), (0.36, 0.93, -0.12), 9, 'scar:eye')
    mc, mr = (Hf((0, 7.0, -3.6)), (5.6, 4.4, 3.9)) if FEMALE else (Hf((0, 7.4, -4.0)), (6.6, 4.8, 4.6))
    for dz_ in (0.0, -0.35):                              # dwie równoległe na prawym policzku (pysk)
        sline(mc, mr, Rh_, (-0.85, 0.35, 0.45 + dz_), (-0.55, 0.75, 0.05 + dz_), 6, 'scar:cheek')
    # harness strap across chest (front + back)
    prims += chain([T((7.5, 6.2, 16)), T((1, 7.9, 10.5)), T((-7.5, 6.6, 4.5))], [1.25, 1.25], 'harness', 1)
    prims += chain([T((7.5, -6.0, 16)), T((1, -7.3, 10.5)), T((-7.5, -6.2, 4.5))], [1.25, 1.25], 'harness', 1)
    decals.append((T((1, 8.9, 10.5)), 'pauldron', 0))
    # head
    prims.append(Ell(Hf((0, 0, 0)), (8.8, 8.2, 8.6) if FEMALE else (9.6, 8.8, 9.0), 'fur', 2, Rh_))
    prims.append(Ell(Hf((0, 7.0, -3.6)), (5.6, 4.4, 3.9), 'muzzle', 2, Rh_) if FEMALE else Ell(Hf((0, 7.4, -4.0)), (6.6, 4.8, 4.6), 'muzzle', 2, Rh_))
    prims.append(Ell(Hf((0, 1.6, 7.0)), (6.2, 5.0, 3.2), 'furdark', 2, Rh_) if FEMALE else Ell(Hf((0, 0.8, 7.6)), (5.4, 4.2, 2.8), 'furdark', 2, Rh_))     # forelock (u niej grzywka)
    prims.append(Ell(Hf((0, 10.6, -3.4)), (3.6, 1.3, 2.0), 'nose', 2, Rh_) if FEMALE else Ell(Hf((0, 11.6, -3.6)), (4.4, 1.5, 2.4), 'nose', 2, Rh_))        # nose pad
    if not FEMALE:
        prims.append(Ell(Hf((0, 6.6, -8.2)), (4.6, 3.6, 1.8), 'furdark', 2, Rh_))      # beard tuft
    for sx in (1, -1):
        prims.append(Ell(Hf((sx * 9.8, -1.6, 1.2)), (3.8, 1.6, 2.1), 'fur', 2, Rh_ @ Ry(-sx * 0.5)))
        if not FEMALE:                                    # krzaczaste, zmarszczone brwi (u niej bez)
            prims.append(Ell(Hf((sx * 3.9, 7.9, 4.1)), (3.5, 1.5, 1.35), 'furdark', 2, Rh_ @ Ry(-sx * 0.5)))
        prims += horn_prims(HORN, sx, Hf, Rh_)
        # eyes (2px tall), nostrils
        e = Hf((sx * 3.9, 8.1, 2.3))
        stamps.append((e, Rh_ @ nrm((sx * 0.45, 0.85, 0.2)), 'eyec' if P['eyes_closed'] else 'eye', Rh_ @ np.array([-sx, 0, 0.0])))
        decals.append((Hf((sx * 1.9, 13.0, -3.3)), 'nose', 3))
    stamps.append((Hf((-0.3, 12.6, -6.1)), Rh_ @ nrm((0, 0.9, -0.4)), 'mouth', None))
    for p_ in [(1.6, 13.0, -4.6), (-1.6, 13.0, -4.6)]:
        decals.append((Hf(p_), 'gold', 0 if p_[0] == 0 else 1))

    # legs
    for side, sx in (('L', 1), ('R', -1)):
        hip = T((sx * 5 * (0.92 if FEMALE else 1), 0, -1)); foot = np.array(P[side + 'f'], float)
        knee, foot = ik(hip, foot, 7.4, 6.8, (0, 1, 0.1))
        g = 6 if sx > 0 else 7
        prims.append(Cap(hip, knee, 4.3 * LW, 'fur', g))
        prims.append(Cap(knee, foot, 3.4 * LW, 'fur', g))
        prims.append(Cap(knee + (foot - knee) * 0.15, knee + (foot - knee) * 0.4, 3.75 * LW, 'legwrap', g))
        fwd = Rt @ np.array([0, 1.0, 0]) if P['glob'] is None else np.array([0, 1.0, 0])
        fwd[2] = 0; fwd = nrm(fwd)
        prims.append(Ell(foot + fwd * 0.9 - np.array([0, 0, 1.0]), (3.2 * LW, 3.9 * LW, 2.2), 'hoofx', g,
                         Rz(math.atan2(-fwd[0], fwd[1]))))

    # tail
    tb = T((0, -6.5, 1)); tt = tb + np.array(P['tail'], float)
    prims += chain([tb, (tb + tt) / 2 + np.array([0, -1.5, 0]), tt], [1.5, 1.2], 'fur', 9)
    prims.append(Ell(tt + np.array([0, 0, -1.2]), (2.0, 2.0, 2.8), 'furdark', 9))

    if SPOTS:
        prims += spot_prims(T, Rt, Hf, Rh_, P)
    # axe
    ax = P['axe']
    grip = np.array(ax['grip'] if ax['grip'] is not None else P['Rh'], float)
    d = nrm(ax['d']); Bm = frame_from(d, ax['b'])
    b = Bm[:, 0]
    sitting = P['pel'][2] < 9
    if WEAPON == 'bow' and P.get('bow') is None and ax.get('world') is None and BOW_HELD and not sitting:
        lh = np.array(P['Lh'], float)                     # łuk w lewej ręce, pionowo, cięciwą do tyłu
        prims += bow_prims(grip=tuple(lh), d=tuple(Rt @ nrm((0.1, 0.32, 1))), b=tuple(Rt @ nrm((-1.0, 0.25, 0.0))))   # wygięty ku sylwetce – z przodu widać łuk i cięciwę
    elif WEAPON == 'bow' and P.get('bow') is None and ax.get('world') is None:
        prims += bow_prims(**BOW_BACK(P))                 # łuk przewieszony przez plecy
    if WEAPON == 'bow' and P.get('bow') is not None:
        prims += bow_prims(**P['bow'])
    if WEAPON != 'axe':
        pass
    elif ax.get('world') is None:
        prims.append(Cap(grip - 9 * d, grip + 20 * d, 1.2, 'axewood', 8))
        prims.append(Ell(grip - 9.5 * d, (1.9, 1.9, 1.9), 'axesteel', 8))
        for k in (-4, 2):
            prims.append(Cap(grip + k * d, grip + (k + 1.4) * d, 1.6, 'axegrip', 8))
        hcx = grip + 17 * d
        prims.append(Cap(hcx - 2.5 * d, hcx + 2.5 * d, 1.9, 'axesteel', 8))
        prims.append(Ell(hcx + 3.2 * d, (1.4, 1.4, 1.4), 'axesteel', 8))
        prims.append(Cap(hcx + 3.2 * d, hcx + 8.0 * d, 0.85, 'axeedge', 8))
        for sb in (1, -1):
            prims.append(Ell(hcx + sb * 3.4 * b, (3.4, 3.6, 0.9), 'axesteel', 8, Bm))
            prims.append(Ell(hcx + sb * 5.6 * b, (1.8, 5.6, 1.0), 'axeedge', 8, Bm))
    if ax.get('back') or (WEAPON == 'bow' and BOW_HELD and not sitting):
        Rh = np.array(P['Rh'], float); Lh = np.array(P['Lh'], float)
    else:
        Rh = grip
        Lh = grip + 6 * d if P['two_hand'] else np.array(P['Lh'], float)

    # arms
    for side, sx, hand in (('L', 1, Lh), ('R', -1, Rh)):
        sh = T((sx * 11.2 * (0.88 if FEMALE else 1), 0, 14.5))
        elb, hand = ik(sh, hand, 8.8, 8.2, (sx * 1.0, -0.8, -0.2))
        g = 4 if sx > 0 else 5
        prims.append(Cap(sh, elb, 3.7 * AW, 'fur', g))
        prims.append(Cap(elb, hand, 3.2 * AW, 'fur', g))
        prims.append(Cap(elb + (hand - elb) * 0.35, elb + (hand - elb) * 0.8, 3.55 * AW, 'bracer', g))
        if sx > 0:                                        # blizna: trzy cięcia na lewym ramieniu (bez naramiennika)
            ua = nrm(elb - sh); out_ = nrm(np.cross(ua, Rt @ np.array([0, 1.0, 0])) * sx + Rt @ np.array([sx * 0.3, 0.6, 0]))
            for k_ in range(3):
                for i in range(5):
                    t_ = 0.18 + k_ * 0.2 + i * 0.03
                    decals.append((sh + (elb - sh) * t_ + out_ * (3.7 * AW - 0.2) + Rt @ np.array([0, (i - 2) * 0.55, 0]), 'scar:shoulder', 0 if i < 3 else 1))
        prims.append(Ell(hand, (2.9 * AW, 2.9 * AW, 2.9 * AW), 'furdark', g))
        if sx < 0:  # pauldron on the right shoulder
            prims.append(Ell(sh + Rt @ np.array([-0.6, 0, 2.2]), (5.4 * PW, 5.6 * PW, 3.8 * PW), 'pauldron', g, Rt))
            prims.append(Ell(sh + Rt @ np.array([-0.8, 0, 4.6]), (3.2 * PW, 3.6 * PW, 1.6), 'pauldron', g, Rt))
            decals += [(sh + Rt @ np.array([-3.5, 4.6, 2.8]), 'pgold', 0)]
            for sp in [(-1, 0, 1), (-1, 0.5, 0.35), (-1, -0.5, 0.35)]:
                base = sh + Rt @ np.array([-1.5, 0, 5.2]); dv = Rt @ nrm(sp)
                prims.append(Cap(base, base + dv * 5.0 * PW, 0.9, 'pauldron', g))
        for q in (0.5, 0.7):
            pnt = elb + (hand - elb) * q
            decals.append((pnt + Rt @ np.array([0, 3.6 * AW, 0]), 'studs', 0))

    prims += P['extra']
    if SC != 1:
        Ms = np.eye(3) * SC
        prims = [_scaled(p, SC) for p in prims]
        decals = [(Ms @ p, m, k) for p, m, k in decals]
        stamps = [(Ms @ p, n, k, iv) for p, n, k, iv in stamps]
    if P['glob'] is not None:
        M, t = P['glob']
        prims = [p.xf(M, t) for p in prims]
        decals = [(M @ p + t, m, k) for p, m, k in decals]
        stamps = [(M @ p + t, M @ n, k, None if iv is None else M @ iv) for p, n, k, iv in stamps]
        pts = np.array([q for p in prims for q in ([p.c] if isinstance(p, Ell) else [p.a, p.b])])
        ctr = (pts.min(0) + pts.max(0)) / 2
        sh_ = np.array([-ctr[0], -ctr[1], 0])
        prims = [p.xf(np.eye(3), sh_) for p in prims]
        decals = [(p + sh_, m, k) for p, m, k in decals]
        stamps = [(p + sh_, n, k, iv) for p, n, k, iv in stamps]
    if ax.get('world') is not None and WEAPON == 'axe':
        g_, d_, b_ = [np.array(v, float) for v in ax['world']]
        d_ = nrm(d_); Bm = frame_from(d_, b_); bb = Bm[:, 0]
        prims.append(Cap(g_ - 9 * d_, g_ + 22 * d_, 1.3, 'axewood', 8))
        hcx = g_ + 18.5 * d_
        prims.append(Cap(hcx - 3 * d_, hcx + 3 * d_, 2.1, 'axesteel', 8))
        for sb in (1, -1):
            prims.append(Ell(hcx + sb * 4.6 * bb, (4.6, 5.4, 1.1), 'axesteel', 8, Bm))
            prims.append(Ell(hcx + sb * 7.4 * bb, (2.6, 7.6, 1.15), 'axeedge', 8, Bm))
    return prims, decals, stamps


# ---------------- renderer ----------------
px, py = np.meshgrid(np.arange(CW), np.arange(CH))
SX = (px + 0.5 - AX).ravel(); SU = (AY - (py + 0.5)).ravel()
O_ = SX[:, None] * R_ + SU[:, None] * U_ - 300 * F_
D_ = np.tile(F_, (O_.shape[0], 1))


STAMPC = {'K': (22, 16, 18), 'W': (238, 228, 204), 'I': (214, 40, 34), 'D': (120, 18, 20),
          'T': (240, 234, 214), 'B': (226, 218, 196)}
EYE = {4: ["KKK.", "WIDK"], 3: ["KK.", "WIK"], 2: ["KK", "IK"]}
EYEC = {4: ["....", "KKKK"], 3: ["...", "KKK"], 2: ["..", "KK"]}
MOUTH = {5: ["KKKKK", "T.K.T"], 3: ["KKK", "T.T"]}
if FEMALE:   # różowe tęczówki, rzęsy zamiast ciężkiej brwi, większe oko; usta bez kłów
    STAMPC.update(I=(238, 112, 176), D=(170, 60, 124))
    EYE = {4: ["..KK", "WIIK"], 3: [".KK", "WIK"], 2: [".K", "IK"]}
    MOUTH = {5: [".KKK."], 3: ["KK"]}
SKULL = ["BBB", "KBK", ".B."]


def render(prims, decals, yaw, post=(0, 0, 0), stamps=()):
    M = Rz(-yaw)  # character local -> world: local +y -> (sin a, cos a)
    post = np.asarray(post, float)
    prims = [p.xf(M, post) for p in prims]
    decals = [(M @ p + post, m, k) for p, m, k in decals]
    stamps = [(M @ p + post, M @ n, k, None if iv is None else M @ iv) for p, n, k, iv in stamps]
    n = O_.shape[0]
    T = np.full(n, np.inf); NN = np.zeros((n, 3)); MAT = np.full(n, -1); GRP = np.zeros(n, int)
    mats = list(PAL.keys())
    for p in prims:
        t, nn = p.hit(O_, D_)
        sel = t < T
        T[sel] = t[sel]; NN[sel] = nn[sel]; MAT[sel] = mats.index(p.mat); GRP[sel] = p.grp
    hit = np.isfinite(T)
    NN = NN / np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-9)
    ndl = NN @ LIGHT
    lvl = np.where(ndl > 0.62, 0, np.where(ndl > 0.12, 1, np.where(ndl > -0.38, 2, 3)))
    img = np.zeros((n, 4), np.uint8)
    for i, m in enumerate(mats):
        s = hit & (MAT == i)
        img[s, :3] = np.array(PAL[m], np.uint8)[lvl[s]]
    img[hit, 3] = 255
    img = img.reshape(CH, CW, 4); T2 = T.reshape(CH, CW); G2 = GRP.reshape(CH, CW)
    scars = {}
    # decals
    for p, m, k in decals:
        sx = p @ R_; su = p @ U_; dp = (p - (sx * R_ + su * U_ - 300 * F_)) @ F_
        X = int(math.floor(sx + AX)); Y = int(math.floor(AY - su))
        if 0 <= X < CW and 0 <= Y < CH and np.isfinite(T2[Y, X]) and dp < T2[Y, X] + 1.6:
            if m.startswith('scar:'):                     # blizna do wyboru: tylko na sierści, zapis do nakładki
                if mats[MAT[Y * CW + X]] in SKIN_MATS:            # jasna krawędź i ciemna bruzda pod nią
                    lst = scars.setdefault(m[5:], [])
                    lst.append((Y, X, PAL['scar'][k]))
                    if Y + 1 < CH and MAT[(Y + 1) * CW + X] >= 0 and mats[MAT[(Y + 1) * CW + X]] in SKIN_MATS:
                        lst.append((Y + 1, X, PAL['scar'][3]))
                continue
            if m == 'eye':
                img[Y, X, :3] = (26, 14, 16)
            else:
                img[Y, X, :3] = PAL[m][k]
    render.last_depth = T2.copy()
    alpha = img[:, :, 3] > 0
    def sh(a, dy, dx, fill):
        r = np.full_like(a, fill)
        ys = slice(max(dy, 0), CH + min(dy, 0)); yd = slice(max(-dy, 0), CH + min(-dy, 0))
        xs = slice(max(dx, 0), CW + min(dx, 0)); xd = slice(max(-dx, 0), CW + min(-dx, 0))
        r[ys, xs] = a[yd, xd]
        return r
    # inner lines: pixel behind a much nearer neighbour of another group
    edge = np.zeros_like(alpha)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        nt = sh(T2, dy, dx, np.inf); ng = sh(G2, dy, dx, 0)
        edge |= alpha & np.isfinite(nt) & (nt < T2 - 3.5) & (ng != G2)
    img[edge, :3] = (img[edge, :3] * 0.35 + OUT * 0.65).astype(np.uint8)
    tocam = -F_
    for p, nn_, kind, iv in stamps:
        sx = p @ R_; su = p @ U_; dp = (p - (sx * R_ + su * U_ - 300 * F_)) @ F_
        X = int(math.floor(sx + AX)); Y = int(math.floor(AY - su))
        if not (0 <= X < CW and 0 <= Y < CH and np.isfinite(T2[Y, X]) and dp < T2[Y, X] + (15 if kind == 'mouth' else 3.2)):
            continue
        c = nrm(nn_) @ tocam
        if kind in ('eye', 'eyec'):
            tbl = EYE if kind == 'eye' else EYEC
            w = 4 if c > 0.55 else 3 if c > 0.2 else 2 if c > -0.15 else 0
            if not w:
                continue
            pat = tbl[w]
            if (iv @ R_) <= 0:
                pat = [r[::-1] for r in pat]
            ox = X - (w // 2); oy = Y - 1
        elif kind == 'mouth':
            if c < 0.1:
                continue
            pat = MOUTH[5] if c > 0.4 else MOUTH[3]; ox = X - len(pat[0]) // 2; oy = Y - 1
        else:
            if c < 0.35:
                continue
            pat = SKULL; ox = X - 1; oy = Y - 1
        for yy, row in enumerate(pat):
            for xx, ch in enumerate(row):
                if ch == '.':
                    continue
                Xp, Yp = ox + xx, oy + yy
                if 0 <= Xp < CW and 0 <= Yp < CH and img[Yp, Xp, 3]:
                    img[Yp, Xp, :3] = STAMPC[ch]
    out = np.zeros_like(alpha)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        out |= sh(alpha, dy, dx, False)
    out &= ~alpha
    img[out, :3] = OUT; img[out, 3] = 255
    if SCAR_LOG is not None:                              # piksele blizn (bez krawędzi wewnętrznych i konturu)
        SCAR_LOG.append({v: [(y, x, c) for (y, x, c) in px_ if img[y, x, 3] and not edge[y, x]] for v, px_ in scars.items()})
    return img


# ---------------- poses (15 frames) ----------------
def poses():
    F = []
    F.append(dict())                                                         # 0 idle
    F.append(dict(pel=(0, 0, 15.3), lean=3, head_pitch=3,
                  Lh=(13.6, 3, 14.9), Rh=(-13.6, 3, 14.9), tail=(1, -3, -9)))  # 1 idle breathe
    # walk 2..5
    F.append(dict(pel=(0, 0.5, 15.2), Lf=(5.5, 7, 3), Rf=(-5.5, -6.5, 4.6), lean=4,
                  Rh=(-13, 7.5, 16), Lh=(13, -3.5, 16), tail=(2.5, -3, -8.5)))
    F.append(dict(pel=(0, 0.5, 16.4), Lf=(5.5, 0.5, 3), Rf=(-5.5, 1.5, 7.6), lean=4,
                  Rh=(-13.5, 3, 16.5), Lh=(13.5, 2, 16.5), tail=(0, -3.5, -8.5)))
    F.append(dict(pel=(0, 0.5, 15.2), Lf=(5.5, -6.5, 4.6), Rf=(-5.5, 7, 3), lean=4,
                  Rh=(-13, -3.5, 16), Lh=(13, 7.5, 16), tail=(-2.5, -3, -8.5)))
    F.append(dict(pel=(0, 0.5, 16.4), Lf=(5.5, 1.5, 7.6), Rf=(-5.5, 0.5, 3), lean=4,
                  Rh=(-13.5, 2, 16.5), Lh=(13.5, 3, 16.5), tail=(0, -3.5, -8.5)))
    # attack 6..7 (two-handed swing)
    F.append(dict(pel=(0, -1, 15.5), lean=-6, twist=-22, head_pitch=-4, Lf=(5.5, 3, 3), Rf=(-6, -3, 3),
                  axe=dict(grip=(-8, -4, 37), d=(0.25, -0.75, 0.6), b=(1, 0.3, 0.3)), two_hand=True,
                  tail=(-2, -4, -7)))
    F.append(dict(pel=(0, 2, 14.5), lean=18, twist=14, head_pitch=6, Lf=(5.5, 6.5, 3), Rf=(-6, -3.5, 3.5),
                  axe=dict(grip=(-2, 12, 19), d=(0.2, 0.95, -0.15), b=(1, 0, 0.2)), two_hand=True,
                  tail=(2, -5, -5)))
    # sit 8..9
    sit = dict(pel=(0, -1, 6.5), lean=-4, Lf=(6.5, 10, 2.6), Rf=(-6.5, 10, 2.6),
               Lh=(9.5, 7, 10.5), axe=dict(grip=(-14, 4, 13), d=(-0.6, 0.55, 0.58), b=(0.5, -0.1, 0.8)), tail=(3, -8, -3))
    F.append(dict(sit))
    s2 = dict(sit); s2.update(pel=(0, -1, 6), lean=0, head_pitch=8, eyes_closed=True, Lh=(9.5, 7, 10))
    F.append(s2)
    # power strike 10..13
    F.append(dict(pel=(0, -1, 12.5), lean=-10, head_pitch=-8, Lf=(7, 2, 3), Rf=(-7, -1, 3),
                  axe=dict(grip=(-2, -5, 45), d=(0.1, -0.85, 0.5), b=(1, 0, 0)), two_hand=True, tail=(0, -2, -9)))
    F.append(dict(pel=(0, 1, 26), lean=-4, head_pitch=-6, Lf=(5.5, 1, 17), Rf=(-5.5, -2, 15.5),
                  axe=dict(grip=(-2, 0, 50), d=(0.05, 0.35, 0.94), b=(1, 0, 0)), two_hand=True, tail=(0, -5, -5)))
    dust = [Ell((x, y, z), (r, r, r * 0.7), 'dust', 10) for x, y, z, r in
            [(-5, 10, 1.3, 2.2), (4.5, 10.5, 1.2, 2.0), (-1, 13.5, 1.0, 1.8), (7, 7, 1.0, 1.5), (-8, 7, 1, 1.4)]]
    F.append(dict(pel=(0, 2, 10.5), lean=28, head_pitch=4, Lf=(8, 3, 3), Rf=(-8, 0, 3),
                  axe=dict(grip=(0, 2, 21), d=(0.05, 0.3, -0.95), b=(1, 0, 0)), two_hand=True,
                  tail=(0, -6, -2), extra=dust))
    F.append(dict(pel=(0, 1, 14), lean=10, Lf=(6.5, 2, 3), Rf=(-6.5, -1, 3),
                  axe=dict(grip=(-9, 7, 19), d=(0.3, 0.5, 0.8), b=(1, 0, 0)), two_hand=True, tail=(1, -4, -7)))
    # death 14: lying on the back, axe dropped beside
    Mx = Rx(math.radians(90))
    F.append(dict(pel=(0, 0, 16), Lh=(19, 3, 25), Rh=(-19, 4, 23), Lf=(8, 9, 9), Rf=(-8, 8, 7), head_pitch=-10, eyes_closed=True,
                  glob=(Mx, np.array([0, 10, 7.5])), tail=(0, 0, -9),
                  axe=dict(grip=None, d=(0, 0, 1), b=(1, 0, 0), world=((-16, 2, 2.2), (0.6, -0.8, 0), (0.8, 0.6, 0.3)))))
    return F


DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW']
if __name__ == '__main__':
    os.makedirs('out', exist_ok=True)
    F = poses()
    built = [build_char(p) for p in F]
    strips = {}
    for i, dname in enumerate(DIRS):
        yaw = math.radians(45 * i)
        strip = np.zeros((CH, CW * 15, 4), np.uint8)
        for k, (pr, dc, st) in enumerate(built):
            strip[:, k * CW:(k + 1) * CW] = render(pr, dc, yaw, (0, -14, 0) if k == 14 else (0, 0, 0), st)
        Image.fromarray(strip).save(f'out/hero_minotaur_{dname}.png')
        strips[dname] = strip
    np.save('out/strips.npy', np.stack([strips[d] for d in DIRS]))
    print('ok')
