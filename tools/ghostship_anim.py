"""Statek-widmo do gry z generatora paczki statki_piracki_widmo (art_source/.../generator/pirate_ships.py, wariant
statek_widmo): model 1,2× większy (geometria skalowana przed renderem – piksele w natywnej rozdzielczości, bez skalowania
bitmap), 8 klatek pętli: kołysanie na fali (przechył −5° ± 2,2° i lekkie kiwanie dziobem), żagiel wydyma wiatr (billow),
strzępy żagla i szmata z rei kołyszą się, smugi dusz unoszą się.
Wynik: assets/art/props/ghostship/ghostship_<DIR>.png – arkusz 4×2 klatek (wspólny kadr wszystkich kierunków) +
ghostship.json (kotwica = linia wody pod środkiem statku, rozmiar klatki, liczba klatek, kl./s, uniesienie kadłuba).
Uruchomienie: .venv/bin/python tools/ghostship_anim.py"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
GEN = ROOT / 'art_source' / 'statki_piracki_widmo' / 'statki_out' / 'generator'
sys.path.insert(0, str(GEN))
import os
os.chdir(GEN)                                   # generator czyta arkusze postaci względem katalogu
import pirate_ships as PS                       # noqa: E402
from mino import Ell, Cap, Ry, Rx               # noqa: E402
from catapult import Box                        # noqa: E402

M, CM, SH = PS.M, PS.CM, PS.SH
S = 1.2                                         # powiększenie modelu
NF = 8                                          # klatki pętli
FPS = 4
CW, CH, AX, AY = 1200, 1200, 600, 795
OUT = ROOT / 'assets' / 'art' / 'props' / 'ghostship'
BIL = [0.35]

# wiatr: żagiel wydymany wg bieżącej klatki (haunted() podaje stałe 0,35)
_sail_y, _ship = PS.sail_y, SH.ship
PS.sail_y = lambda sp, x, z, billow: _sail_y(sp, x, z, BIL[0])
SH.ship = lambda n, P=None: _ship(n, dict(P or {}, billow=BIL[0]))


# ---- starzenie (wrak dłużej na mieliźnie): gnijące deski, muł przy linii wody, wodorosty, pąkle, więcej dziur
M.PAL.update({
    'gmud':  [(104, 96, 62), (84, 76, 50), (64, 58, 40), (46, 42, 30)],
    'grot':  [(92, 86, 70), (72, 66, 54), (54, 50, 42), (38, 36, 30)],
    'gkelp': [(78, 116, 60), (58, 92, 48), (42, 70, 38), (28, 50, 30)],
    'gkelp2': [(110, 104, 52), (88, 82, 42), (66, 62, 34), (46, 44, 28)],
    'gbarn': [(178, 180, 168), (148, 150, 140), (114, 116, 108), (84, 86, 80)],
})
_haunted = PS.haunted


def aged(P=None):
    back, mast, bulw, foam = _haunted(P)
    rng = np.random.default_rng(77)
    sp = PS.SP_G; L, W, Hd = sp['L'], sp['W'], sp['Hd']
    hw = lambda y, z: SH.outline(y, L, W * (0.76 + 0.24 * min(1.0, max(0.0, z) / Hd)))
    # dodatkowe dziury w burtach (ciemne wnętrze) i odpadające deski
    holes = [(1, 0.05 * L, Hd - 5.0), (-1, 0.45 * L, Hd - 3.0), (1, -0.62 * L, Hd - 5.5), (-1, -0.3 * L, Hd - 6.0)]
    def age(lst):
      nb = []
      for p in lst:
        if isinstance(p, Box) and 3 <= p.grp <= 5:
            cx, cy, cz = p.c
            if any(np.sign(cx) == s_ and abs(cy - hy) < 6 and abs(cz - hz) < 3.0 + 1.5 * math.sin(cy) for s_, hy, hz in holes):
                nb.append(Box(p.c - np.array([np.sign(cx) * 2.4, 0, 0]), p.h, 'void', 2, p.R))
                continue
        # gnijące i zamulone deski kadłuba i pokładu (stałe dla deski – bez migotania między klatkami)
        if isinstance(p, Box) and p.mat in ('ghull', 'ghulldk', 'gdeck'):
            q = rng.random()
            if q < 0.28:
                p = Box(p.c, p.h, 'grot', p.grp, p.R)
            elif q < 0.36 and p.mat != 'gdeck':
                p = Box(p.c, p.h, 'gmud', p.grp, p.R)
        nb.append(p)
      return nb
    back, bulw = age(back), age(bulw)
    side = []                                    # dodatki na burtach – w warstwie burt (bliższa burta jest z przodu)
    for s_, hy, hz in holes:
        for k in range(3):
            y = hy + rng.uniform(-6, 6); z = hz + rng.uniform(-2, 3)
            x = s_ * (hw(y, z) + 0.6)
            side.append(Cap((x, y, z), (x + s_ * rng.uniform(0.5, 2.2), y + rng.uniform(-3, 3), z + rng.uniform(-2, 1)), 0.55, 'grot', 3))
    for sx in (1, -1):
        # muł: szeroki, nierówny pas od linii wody do ok. 40% wysokości burty, wyżej zacieki
        for y in np.linspace(-0.93 * L, 0.93 * L, 70):
            z = rng.uniform(0.3, Hd * 0.35)
            w = hw(y, z)
            if w < 2.5:
                continue
            side.append(Ell((sx * (w + 0.5), y, z), (1.2, rng.uniform(2.5, 5), rng.uniform(1.2, 2.8)), 'gmud', 4))
        for y in np.linspace(-0.85 * L, 0.85 * L, 22):
            z0 = rng.uniform(Hd * 0.45, Hd - 1.0)
            w = hw(y, z0)
            side.append(Cap((sx * (w + 0.5), y, z0), (sx * (w + 0.4), y + rng.uniform(-0.6, 0.6), Hd * 0.25), 0.5, 'gmud', 4))
        # wodorosty: pęki zwisające z burty i długie pasma pływające przy kadłubie
        for y in np.linspace(-0.8 * L, 0.8 * L, 16):
            z0 = rng.uniform(Hd * 0.3, Hd * 0.8)
            w = hw(y, z0)
            for j in range(int(rng.integers(2, 4))):
                yy = y + rng.uniform(-2, 2)
                side.append(Cap((sx * (w + 0.8), yy, z0), (sx * (w + 1.3), yy + rng.uniform(-1.5, 1.5), rng.uniform(0.0, 1.5)), 0.5,
                                'gkelp' if j % 2 == 0 else 'gkelp2', 4))
        for y in np.linspace(-0.75 * L, 0.75 * L, 10):
            w = hw(y, 0.5)
            a = sx * (w + 1.0)
            side.append(Cap((a, y, 0.4), (a + sx * rng.uniform(3, 7), y + rng.uniform(-6, 6), 0.3), 0.6, 'gkelp', 4))
        # pąkle przy linii wody
        for y in np.linspace(-0.88 * L, 0.88 * L, 40):
            z = rng.uniform(0.6, Hd * 0.3)
            w = hw(y, z)
            if w < 2.5:
                continue
            side.append(Ell((sx * (w + 0.9), y + rng.uniform(-1, 1), z), (0.7, 0.8, 0.7), 'gbarn', 4))
    bulw += side
    # wodorosty i muł na pokładzie (zalewany przy przypływie)
    for k in range(14):
        x = rng.uniform(-W * 0.6, W * 0.6); y = rng.uniform(-0.55 * L, 0.6 * L)
        back.append(Ell((x, y, Hd + 0.6), (rng.uniform(1.5, 3.5), rng.uniform(2, 5), 0.4), 'gmud' if k % 3 else 'gkelp', 12))
    return back, mast, bulw, foam


PS.haunted = aged


def scale(prims, s):
    out = []
    for p in prims:
        if isinstance(p, Ell):
            out.append(Ell(p.c * s, p.r * s, p.mat, p.grp, p.R))
        elif isinstance(p, Cap):
            out.append(Cap(p.a * s, p.b * s, p.r * s, p.mat, p.grp))
        elif isinstance(p, Box):
            out.append(Box(p.c * s, p.h * s, p.mat, p.grp, p.R))
        else:
            raise TypeError(type(p))
    return out


def sway(prims, ph):
    """strzępy żagla (grp 21, wąskie pasy) i szmata z rei (grp 26) kołyszą się na wietrze"""
    out = []
    for i, p in enumerate(prims):
        if isinstance(p, Box) and (p.grp == 26 or (p.grp == 21 and p.mat == 'gsail2' and p.h[0] < 1.0)):
            d = 0.9 * math.sin(ph + i * 0.7)
            out.append(Box(p.c + np.array([d, 0.6 * math.sin(ph * 1.0 + i), 0]), p.h, p.mat, p.grp, p.R))
        else:
            out.append(p)
    return out


def compose(yaw, k):
    ph = 2 * math.pi * k / NF
    BIL[0] = 0.35 + 0.22 * math.sin(ph)
    back, mast, front = PS.layers(PS.haunted, yaw, dict(wake=0.0))
    roll_ = -5.0 + 2.2 * math.sin(ph)
    pitch = 1.0 * math.sin(ph + 1.3)
    R = Ry(math.radians(roll_)) @ Rx(math.radians(pitch))
    tf = lambda ps: scale([p.xf(R, np.zeros(3)) for p in ps], S)
    mast = sway(mast, ph)
    back, mast, front = tf(back), tf(mast), tf(front)
    img = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    for layer in (back, mast, front):
        img.alpha_composite(Image.fromarray(M.render(layer, [], yaw)))
    return glow(img, yaw, ph)


def proj(p, yaw):
    return CM.proj(np.asarray(p, float) * S, yaw, AX, AY)[0]


def glow(img, yaw, ph):
    """jak ghost_glow w paczce (poświata latarni, mgła przy linii wody, smugi dusz) – w skali S, smugi unoszą się"""
    a = np.array(img).astype(int)
    H, Wd = a.shape[:2]
    mask = np.zeros((H, Wd), bool)
    for c in M.PAL['gglow']:
        mask |= np.all(a[..., :3] == c, axis=2) & (a[..., 3] > 0)
    h = np.array(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7 * S))).astype(float) / 255.0
    h = np.clip(h * 9.0, 0, 1)
    fog = np.zeros((H, Wd))
    yy, xx = np.mgrid[0:H, 0:Wd]
    L, W = PS.SP_G['L'], PS.SP_G['W']
    rng = np.random.default_rng(5)
    for sx in (1, -1):
        for i, y in enumerate(np.linspace(-0.95 * L, 0.95 * L, 14)):
            px, py = proj([sx * (SH.outline(y, L, W) + 6), y, 1.0], yaw)
            r = rng.uniform(10, 18) * S * (1 + 0.12 * math.sin(ph + i))
            fog = np.maximum(fog, np.clip(1 - ((xx - px) ** 2 / (r * 1.8) ** 2 + (yy - py) ** 2 / (r * 0.6) ** 2), 0, 1))
    wisp = np.zeros((H, Wd), bool)
    for (x, y, ph0) in ((10, -40, 0.0), (-14, 30, 2.0), (8, 70, 4.0)):
        for i in range(90):
            t = i / 90
            tt = (t + ph / (2 * math.pi)) % 1.0                      # smuga płynie w górę w pętli
            p = [x + 5 * math.sin(ph0 + tt * 9), y + 4 * math.cos(ph0 + tt * 7), PS.SP_G['Hd'] + 4 + 56 * tt]
            px, py = proj(p, yaw)
            if 0 <= int(py) < H and 0 <= int(px) < Wd and rng.random() > tt * 0.7:
                wisp[int(py), int(px)] = True
                if tt < 0.5 and int(px) + 1 < Wd:
                    wisp[int(py), int(px) + 1] = True
    bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0
    th = bayer[yy % 4, xx % 4]
    inside = a[..., 3] > 0
    glow_on = (h * 0.8 > th) & ~mask
    fog_on = (fog * 0.55 > th)
    col = np.array([150, 255, 170])
    s1 = glow_on & inside
    a[s1, :3] = (a[s1, :3] * 0.5 + col * 0.5).astype(int)
    s2 = glow_on & ~inside & (h > 0.3)
    a[s2, :3] = (110, 220, 150); a[s2, 3] = 255
    s4 = fog_on & ~inside
    a[s4, :3] = (156, 206, 190); a[s4, 3] = 255
    a[wisp, :3] = (190, 255, 210); a[wisp, 3] = 255
    return a.astype(np.uint8)


def main():
    CM.set_cell(CW, CH, AX, AY)
    frames = {}
    for i, dn in enumerate(M.DIRS):
        yaw = math.radians(45 * i)
        frames[dn] = [compose(yaw, k) for k in range(NF)]
        print(dn, flush=True)
    al = np.stack([f[..., 3] for fs in frames.values() for f in fs]).max(0) > 0
    ys, xs = np.nonzero(al)
    y0, y1, x0, x1 = ys.min() - 1, ys.max() + 2, xs.min() - 1, xs.max() + 2
    fw, fh = x1 - x0, y1 - y0
    OUT.mkdir(parents=True, exist_ok=True)
    for dn, fs in frames.items():
        sheet = Image.new('RGBA', (fw * 4, fh * 2), (0, 0, 0, 0))
        for k, f in enumerate(fs):
            sheet.paste(Image.fromarray(f[y0:y1, x0:x1]), ((k % 4) * fw, (k // 4) * fh))
        sheet.save(OUT / f'ghostship_{dn}.png', optimize=True)
    meta = dict(anchor=[AX - int(x0), AY - int(y0)], size=[int(fw), int(fh)], cols=4, frames=NF, fps=FPS, scale=S,
                note='statek-widmo (paczka statki_piracki_widmo, generator pirate_ships.py) 1,2× – tools/ghostship_anim.py; '
                     'arkusz 4×2 klatek: kołysanie i wiatr w żaglu; kotwica = linia wody pod środkiem')
    (OUT / 'ghostship.json').write_text(json.dumps(meta, ensure_ascii=False))
    print('frame', fw, fh, 'anchor', meta['anchor'])


if __name__ == '__main__':
    main()
