"""Moby pustyni rysowane kodem: olbrzymi skorpion i wielki robal. Model z kul i kapsuł w 3D (x – przód, y – prawy bok, z – góra),
obracany do 8 kierunków i rzutowany jak gra (podłoże 2:1), cieniowany z lewej-góry na rampy barw, z ciemnym konturem.
Zapis: assets/art/mobs/desert/{scorpion,worm}_{DIR}.png + .json (format „pasek klatek na kierunek”, src/chars/strippack.ts).
Uruchomienie: .venv/bin/python tools/desert_mobs.py, potem tools/manifest_add.py."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pixelkit as K  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'art' / 'mobs' / 'desert'
DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW']
ANG = dict(E=0, SE=45, S=90, SW=135, W=180, NW=225, N=270, NE=315)
H = K.hexs
PAL = dict(
    shell=H(['#23100c', '#43201a', '#6b3420', '#944c26', '#bd6a2e', '#dc8f42', '#f2b968']),
    dark=H(['#1a0c0c', '#30161a', '#4c2420', '#6c3626', '#8c4c2e', '#a8663a']),
    leg=H(['#2a140e', '#4c2618', '#784022', '#a4602c', '#cc863e', '#e8ae62']),
    sting=H(['#140a10', '#2c1420', '#54202e', '#8a3038', '#c44e44', '#f08a5c']),
    eye=H(['#0c0a0c', '#1c1418', '#e8d078']),
    skin=H(['#3a1c1c', '#5e3028', '#884a34', '#b06a46', '#cf8e60', '#e6b484', '#f6d8ac']),
    belly=H(['#54342a', '#825a42', '#ae8260', '#d0aa80', '#e8cca2', '#f6e6c6']),
    maw=H(['#1c0608', '#3c0c12', '#6e1a20', '#a03230', '#c85a48']),
    tooth=H(['#8a7a5e', '#c8b890', '#f0e6c8', '#fffbe8']),
    venom=H(['#2a5a12', '#50962a', '#96ec4a', '#c4ff6e', '#f0ffaa']),
    sand=H(['#94603a', '#ac7642', '#bb8548', '#d3a05c', '#e4b973', '#f0cf8e']),
)
YS, ZS = 0.55, 0.86                              # skrót podłoża i wysokości na ekranie


class Scene:
    def __init__(self, w, h, ax, ay, yaw):
        self.w, self.h, self.ax, self.ay = w, h, ax, ay
        self.c, self.s = np.cos(np.radians(yaw)), np.sin(np.radians(yaw))
        self.z = np.full((h, w), -1e9, np.float32)
        self.rgb = np.zeros((h, w, 3), np.float32)
        self.al = np.zeros((h, w), bool)
        self.id = np.zeros((h, w), np.int32)
        self.n = 0
        self.yy, self.xx = np.mgrid[0:h, 0:w]

    def ball(self, p, r, pal, base=0.0, part=None, sq=1.0):
        """kula w punkcie modelu; piksele pod ziemią (z < 0) niewidoczne"""
        x, y, z = p
        gx, gy = x * self.c - y * self.s, x * self.s + y * self.c
        sx, sy = self.ax + gx, self.ay + gy * YS - z * ZS
        x0, x1, y0, y1 = int(max(0, sx - r - 1)), int(min(self.w, sx + r + 2)), int(max(0, sy - r - 1)), int(min(self.h, sy + r + 2))
        if x0 >= x1 or y0 >= y1:
            return
        X, Y = self.xx[y0:y1, x0:x1], self.yy[y0:y1, x0:x1]
        dx, dy = (X - sx) / max(r, 0.5), (Y - sy) / max(r * sq, 0.5)
        d2 = dx * dx + dy * dy
        nz = np.sqrt(np.clip(1 - d2, 0, 1))
        dep = gy * ZS + z * YS + nz * r
        # wysokość piksela nad ziemią: punkt na powierzchni kuli
        hh = z + (-dy * ZS + nz * YS) * r
        m = (d2 <= 1.05) & (dep > self.z[y0:y1, x0:x1]) & (hh > 0)
        if not m.any():
            return
        L = len(PAL[pal])
        f = (L - 1) * (0.46 - 0.34 * dx - 0.36 * dy + 0.16 * nz) + base + 0.5 * (K.hsh(X // 2, Y // 2, 7) - 0.5)
        self.rgb[y0:y1, x0:x1][m] = K.ramp(PAL[pal], f[m], True, X[m], Y[m])
        self.z[y0:y1, x0:x1][m] = dep[m]
        self.al[y0:y1, x0:x1][m] = True
        self.id[y0:y1, x0:x1][m] = part if part is not None else self.n

    def cap(self, a, b, ra, rb, pal, base=0.0, part=None):
        self.n += 1
        a, b = np.array(a, float), np.array(b, float)
        n = int(max(2, np.linalg.norm(b - a) / 0.8))
        for t in np.linspace(0, 1, n):
            self.ball(a + (b - a) * t, ra + (rb - ra) * t, pal, base, part if part is not None else self.n)

    def sand(self, R, h, seed, holes=0.0):
        """kopczyk piasku w środku układu"""
        self.n += 1
        for i in range(26):
            a, q = K.hsh(i, seed, 1) * 6.283, np.sqrt(float(K.hsh(i, seed, 2)))
            if q < holes:
                continue
            self.ball((np.cos(a) * q * R, np.sin(a) * q * R, h * (1 - q * q) - 1.5), 3 + 3 * float(K.hsh(i, seed, 3)), 'sand', 0.6, 9000)

    def spray(self, n, R, up, t, seed):
        """grudki piasku wyrzucone w górę (t 0…1)"""
        for i in range(n):
            a, q = float(K.hsh(i, seed, 11)) * 6.283, 0.4 + 0.8 * float(K.hsh(i, seed, 12))
            z = up * q * 4 * t * (1 - t)
            self.ball((np.cos(a) * R * (0.5 + t * q), np.sin(a) * R * (0.5 + t * q), z + 1), 1.2 + 1.2 * float(K.hsh(i, seed, 13)), 'sand', 1, 9001)

    def image(self):
        # linie między częściami i kontur zewnętrzny
        inner = np.zeros_like(self.al)
        for (dy, dx) in ((0, 1), (1, 0)):
            q = np.roll(self.id, (dy, dx), (0, 1)); zq = np.roll(self.z, (dy, dx), (0, 1)); aq = np.roll(self.al, (dy, dx), (0, 1))
            inner |= self.al & aq & (q != self.id) & (self.z < zq - 2.5) & (self.id < 9000)
        rgb = self.rgb.copy()
        rgb[inner] *= 0.55
        sand = self.id >= 9000
        o = ndi.binary_dilation(self.al & ~sand) & ~self.al
        rgb[o] = (26, 12, 12)
        out = np.zeros((self.h, self.w, 4), np.uint8)
        out[..., :3] = np.clip(rgb, 0, 255)
        out[..., 3] = (self.al | o) * 255
        return out


def scorpion(yaw, walk=0.0, lift=0.0, sting=0.0, claws=0.0, flip=0.0, bob=0.0, sway=0.0, mound=0.0, spray=-1.0, curl=0.0):
    """sting: −1 zamach w tył … 1 uderzenie żądłem przed głową; lift – zanurzenie w piasku; flip – przewrócenie na grzbiet"""
    s = Scene(168, 140, 84, 96, yaw)
    z0, inv = 13 - lift + bob, -1 if flip > 0.5 else 1
    if flip > 0.5:
        z0 = 10
    P = lambda x, y, z: (x, y, z0 + z * inv)
    seg = ((-22, 9.5, 6.5), (-15, 12, 7.5), (-7, 13.5, 8.2), (1, 13.5, 8.6), (9, 12.5, 8.4), (17, 10.5, 7.6))
    for (x, hw, r) in seg:                                       # pancerz: poprzeczne płyty
        s.n += 1
        for y in np.linspace(-hw + r * 0.6, hw - r * 0.6, 9):
            s.ball(P(x, y, 1.4 * (1 - (y / hw) ** 2)), r, 'shell' if inv > 0 else 'dark', 0.2, s.n)
        s.n += 1
        if inv > 0:
            s.ball(P(x - 1, 0, r * 0.62), r * 0.52, 'shell', 1.1, s.n)     # grzbietowy garb płyty
    for y in (-2.6, 2.6):
        s.ball(P(22, y, 6.2), 1.5, 'eye', -1.0, 800)
        s.ball(P(23, y - 0.5, 7.0), 0.6, 'eye', 2.5, 801)
    s.cap(P(24, -2.5, -1), P(28, -1.6, -3), 2.0, 1.2, 'dark'); s.cap(P(24, 2.5, -1), P(28, 1.6, -3), 2.0, 1.2, 'dark')
    # nogi: 4 pary, dwie grupy w przeciwfazie
    for i, x in enumerate((11, 4, -4, -12)):
        for sd in (-1, 1):
            ph = walk * 2 * np.pi + (np.pi if (i + (sd > 0)) % 2 else 0)
            fwd, up = (np.cos(ph) * 5.5, max(0, np.sin(ph)) * 5) if walk is not None and walk >= 0 else (0, 0)
            sp = (10, 4, -5, -13)[i]
            k = 1 - 0.55 * curl
            knee, foot = P(x + sp * 0.5 + fwd * 0.5, sd * 25 * k, 10 + up * 0.6), P(x + sp + fwd, sd * 37 * k, -12 + up + 14 * curl)
            s.cap(P(x, sd * 10, -1), knee, 2.7, 2.2, 'leg', 0.1)
            s.cap(knee, foot, 2.1, 1.0, 'leg', -0.2)
    # szczypce
    for sd in (-1, 1):
        o = claws * 7
        el, wr = P(28 + o * 0.4, sd * (23 + sway * sd), 1), P(41 + o, sd * (17 - claws * 4), 2 + claws * 3)
        s.cap(P(18, sd * 9, -1), el, 3.2, 3.6, 'leg'); s.cap(el, wr, 3.6, 4.2, 'leg', 0.1)
        s.cap(wr, P(48 + o, sd * (15 - claws * 4), 2 + claws * 3), 6.2, 5.2, 'shell', 0.4)
        g = 4.4 * (1 - claws * 0.7)
        s.cap(P(50 + o, sd * (17 - claws * 4), 3 + claws * 3), P(61 + o, sd * (13 - claws * 4) + g, 3 + claws * 3), 3.4, 1.0, 'shell', 0.6)
        s.cap(P(50 + o, sd * (13 - claws * 4), 3 + claws * 3), P(60 + o, sd * (13 - claws * 4) - g, 3 + claws * 3), 2.8, 0.9, 'dark', 0.6)
    # ogon: łuk nad grzbietem
    base = np.array([(-28, 0, 2), (-37, 0, 10), (-42, 0, 22), (-40, 0, 35), (-31, 0, 45), (-19, 0, 49)], float)
    back = np.array([(-28, 0, 2), (-38, 0, 8), (-47, 0, 17), (-50, 0, 30), (-46, 0, 42), (-36, 0, 49)], float)
    hit = np.array([(-27, 0, 4), (-31, 0, 16), (-26, 0, 30), (-12, 0, 40), (6, 0, 41), (24, 0, 32)], float)
    lay = np.array([(-28, 0, 0), (-39, 5, -4), (-49, 12, -6), (-55, 21, -6), (-56, 31, -6), (-50, 39, -6)], float)
    t = base + (hit - base) * max(0, sting) + (back - base) * max(0, -sting)
    t = t + (lay - t) * curl
    t[:, 1] += sway * np.linspace(0, 1, 6) ** 2 * 5
    for i in range(5):
        s.cap(P(*t[i]), P(*t[i + 1]), 5.4 - i * 0.45, 5.0 - i * 0.45, 'shell' if i % 2 else 'leg', 0.3)
    d = t[5] - t[4]; d = d / np.linalg.norm(d)
    s.n += 1
    b = t[5] + d * 5
    s.ball(P(*b), 5.6, 'sting', 0.6, s.n)
    e = d * (1 - 0.5 * max(0, sting)) + np.array([0.35 + 0.3 * max(0, sting), 0, -0.8]) * (1 - curl)
    s.cap(P(*(b + e * 4)), P(*(b + e * 13)), 2.4, 0.6, 'sting', -0.6)
    if mound > 0:
        s.sand(30 * mound + 8, 9 * mound, 3, 0.35 if lift < 14 else 0)
    if spray >= 0:
        s.spray(26, 34, 34, spray, 5)
    return s.image()


def burrow(yaw, t):
    """ukryty: niski kopczyk; ruch – zmarszczki za nim"""
    s = Scene(168, 140, 84, 96, yaw)
    if t is None:
        s.sand(15, 4.5, 21)
        s.cap((-3, 0, 2), (-1, 0, 7.5), 1.6, 0.6, 'sting', 0.2)      # koniec żądła wystaje z piasku
        return s.image()
    s.sand(17, 8, 22)
    s.cap((-3, 0, 3), (-1, 0, 11), 1.8, 0.6, 'sting', 0.2)
    for i in range(12):
        q = ((i / 12) + t / 4) % 1
        for sd in (-1, 1):
            s.ball((-12 - q * 40, sd * (6 + q * 9), 0.5), 3.4 * (1 - q), 'sand', 0.8, 9002)
    s.spray(10, 16, 11, (t % 4 + 0.5) / 4, 23)
    return s.image()


def worm(yaw, ph=0.0, rear=0.0, gape=0.35, fall=0.0, glob=0.0, hop=1.0):
    """rear: −1 cofnięcie … 1 wyrzut głowy do przodu; gape – rozwarcie paszczy; fall 0…1 – śmierć"""
    s = Scene(232, 176, 104, 124, yaw)
    n = 46
    pts = []
    for i in range(n):
        q = i / (n - 1)                                          # 0 – ogon, 1 – głowa
        x = -78 + 112 * q
        y = np.sin(q * 5.2 - ph * 2 * np.pi) * 11 * (1 - q * 0.75)
        z = 11 * q ** 0.5 + max(0.0, np.sin(q * 8.4 - ph * 2 * np.pi)) * 9 * hop * (1 - q) * q * 4 * 0.5
        up = max(0.0, (q - 0.52) / 0.48)
        z += (up ** 1.5) * 58 * (1 - fall) + rear * -6 * up
        x += -np.sin(up * 1.5) * 26 * (1 - fall) + rear * 20 * up ** 2
        if q > 0.86:                                             # kark zgina się do przodu
            x += (q - 0.86) * 95 * (1 - fall * 0.8); z -= (q - 0.86) ** 2 * 900 * (1 - fall)
        r = 15.5 * min(1.0, (0.12 + q * 1.35) ** 0.7) * (1 - 0.1 * np.cos(q * 20))
        z = z + (r - 11 if fall else 0) * fall * 0.4
        pts.append((np.array((x, y + fall * 9 * np.sin(q * 3), z)), r))
    for i, (p, r) in enumerate(pts):                             # pierścienie: co drugi grubszy i jaśniejszy
        g = i % 3
        s.ball(p, r * (1.0 if g else 0.93), 'skin', 0.25 if g == 1 else -0.35 if g == 0 else 0.0, 1 + i // 3)
        if g == 1 and i < n - 5:                                 # jasny brzuch i kolce na grzbiecie
            t = pts[i + 1][0] - pts[i - 1][0]; t = t / max(1e-6, np.linalg.norm(t))
            up = np.array((-t[2], 0, abs(t[0]) + 0.05)); up = up / np.linalg.norm(up)
            s.ball(p - up * r * 0.34, r * 0.8, 'belly', -0.3, 1 + i // 3)
            if i > 6:
                s.n = 200 + i
                s.cap(p + up * r * 0.85, p + up * (r + 5.5) - t * 3, 2.3, 0.7, 'dark', 0.8, 200 + i)
    hp, hr = pts[-1]
    d = pts[-1][0] - pts[-4][0]; d = d / np.linalg.norm(d)
    side = np.array((0, 1.0, 0)); upv = np.cross(d, side); upv = upv / np.linalg.norm(upv)
    if upv[2] < 0:
        upv = -upv
    # paszcza: gruby pierścień warg, gardziel, zęby dookoła, cztery płaty
    R = hr * 0.98
    for a in np.linspace(0, 2 * np.pi, 40, endpoint=False):
        q = side * np.cos(a) + upv * np.sin(a)
        s.ball(hp + d * 4 + q * R * 0.72, 5.2, 'skin', 0.5, 300)
    s.ball(hp + d * 5.5, R * 0.66, 'maw', -1.2, 301)
    s.ball(hp + d * (7.0 + gape * 2), R * (0.34 + 0.2 * gape), 'maw', -3.0, 302)
    for k in range(12):
        a = k * np.pi / 6 + 0.2
        q = side * np.cos(a) + upv * np.sin(a)
        s.cap(hp + d * 8 + q * R * 0.74, hp + d * (13 + gape * 3) + q * R * (0.36 + 0.3 * gape), 1.9, 0.6, 'tooth', 0.4, 310 + k)
    for k in range(4):
        a = k * np.pi / 2 + np.pi / 4
        q = side * np.cos(a) + upv * np.sin(a)
        s.cap(hp + d * 3 + q * R * 0.95, hp + d * (11 - gape * 3) + q * R * (1.02 + 0.5 * gape), 4.0, 1.3, 'skin', 0.3, 330 + k)
    if glob > 0:
        s.ball(hp + d * (9 + glob * 10), 3 + glob * 4, 'venom', 0.6, 9500)
        s.ball(hp + d * (9 + glob * 10) + np.array((0, -1, 3)), 1.4, 'venom', 3, 9501)
    # piasek przy ogonie i brzuchu
    for i in range(18):
        q = float(K.hsh(i, 41, 1)); p, r = pts[int(q * n * 0.5)]
        s.ball((p[0] + (float(K.hsh(i, 41, 2)) - 0.5) * 12, p[1] + (r + 1) * (1 if i % 2 else -1), 0.5), 2 + 2 * float(K.hsh(i, 41, 3)), 'sand', 0.6, 9003)
    return s.image()


W4 = [dict(sway=x, bob=b) for x, b in ((0, 0), (.6, .6), (0, 1), (-.6, .5))]
SCORP = dict(
    idle=(W4, [.22] * 4),
    walk=([dict(walk=i / 6, bob=(i % 3 == 1) * 1.0, sway=np.sin(i * np.pi / 3) * .5) for i in range(6)], [.08] * 6),
    attack=([dict(sting=-.6, claws=.4), dict(sting=-1, claws=1), dict(sting=1, claws=.6, bob=1), dict(sting=.8, claws=.2), dict(sting=.2)], [.12, .14, .1, .16, .14]),
    awaken=([dict(lift=30, mound=1, spray=.12), dict(lift=20, mound=1, spray=.35, claws=1), dict(lift=9, mound=.9, spray=.62, claws=.8, sting=-.5), dict(lift=1, mound=.6, spray=.88, sting=-.4)], [.1, .1, .12, .13]),
    dig=([dict(lift=3, mound=.5, spray=.2), dict(lift=11, mound=.8, spray=.5), dict(lift=22, mound=1, spray=.8), dict(lift=34, mound=.8)], [.09] * 4),
    death=([dict(bob=3, sting=-.5, claws=.5), dict(flip=1, curl=.2), dict(flip=1, curl=.6), dict(flip=1, curl=1)], [.12, .12, .14, .6]),
)
WORM = dict(
    idle=([dict(ph=0, hop=.4), dict(ph=0, hop=.6, rear=-.15, gape=.45), dict(ph=0, hop=.8, rear=-.25, gape=.55), dict(ph=0, hop=.6, rear=-.1, gape=.4)], [.28] * 4),
    walk=([dict(ph=i / 8, gape=.3 + .15 * np.sin(i * np.pi / 4)) for i in range(8)], [.17] * 8),
    attack=([dict(rear=-.6, gape=.2), dict(rear=-1.1, gape=.5, glob=.2), dict(rear=-1.2, gape=.9, glob=.7), dict(rear=.9, gape=1.2), dict(rear=.6, gape=.9), dict(rear=.1, gape=.5)], [.16, .18, .18, .14, .18, .16]),
    death=([dict(rear=-1, gape=1.2), dict(rear=-.4, gape=1, fall=.3), dict(gape=.9, fall=.65), dict(gape=.7, fall=.9), dict(gape=.6, fall=1)], [.16, .16, .14, .12, .6]),
)


def build(name, table, f, anchor, extra=()):
    OUT.mkdir(parents=True, exist_ok=True)
    anims, times, n = {}, {}, 0
    for a, (fr, ts) in table.items():
        anims[a] = list(range(n, n + len(fr))); n += len(fr)
        times.update({f'{a}_{i + 1}': t for i, t in enumerate(ts)})
    for (a, m, _) in extra:
        anims[a] = list(range(n, n + m)); n += m
        times.update({f'{a}_{i + 1}': .12 for i in range(m)})
    for d in DIRS:
        ims = [f(ANG[d], **k) for (fr, _) in table.values() for k in fr]
        for (_, m, g) in extra:
            ims += [g(ANG[d], i) for i in range(m)]
        Image.fromarray(np.concatenate(ims, 1), 'RGBA').save(OUT / f'{name}_{d}.png', optimize=True)
    h, w = ims[0].shape[:2]
    (OUT / f'{name}.json').write_text(json.dumps(dict(cell=[w, h], feet_anchor=list(anchor), frames=n, directions=DIRS, animations=anims, frame_times=times), indent=1))
    print(name, n, 'klatek', (w, h))


if __name__ == '__main__':
    build('scorpion', SCORP, scorpion, (84, 96), (('dormant', 1, lambda y, i: burrow(y, None)), ('burrow', 4, burrow)))
    build('worm', WORM, worm, (104, 124))
