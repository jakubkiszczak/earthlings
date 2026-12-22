"""Statek piracki i nieumarły pirat do gry (paczki autora: statki_piracki_widmo, mob_nieumarly_pirat).
Statek renderowany generatorem paczki w trzech warstwach, żeby pirat chodził po pokładzie między nimi:
  ship_hull.png  – kadłub, pokład i dalsza burta      (8 kierunków obok siebie)
  ship_mast.png  – maszt, żagiel i bandera            (8 kierunków × 4 klatki: wiatr w żaglu, powiewająca bandera)
  ship_front.png – burta bliższa kamerze              (8 kierunków)
  ship.json      – komórka, kotwica (linia wody pod środkiem), dla każdego kierunku końce trasy pirata po pokładzie i maszt
Postać i pocisk – kopia arkuszy z paczki (pirate_<DIR>.png, pirate.json, orb_fly.png, orb_hit.png).
Wynik: assets/art/mobs/pirate/. Uruchomienie: .venv/bin/python tools/pirateship_build.py"""
import json, math, os, shutil, sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
GEN = ROOT / 'art_source/statki_piracki_widmo/statki_out/generator'
MOB = ROOT / 'art_source/mob_nieumarly_pirat/mob_pirat_out'
OUT = ROOT / 'assets/art/mobs/pirate'
sys.path.insert(0, str(GEN)); os.chdir(GEN)
import pirate_ships as PS                      # noqa: E402
M, CM = PS.M, PS.CM

OUT.mkdir(parents=True, exist_ok=True)
CW, CH, AX, AY = PS.CELL
CM.set_cell(CW, CH, AX, AY)
SP = PS.SP_P
FR = 4
hull, front, mast, deck = [], [], [], []
y0, y1, ym = SP['yQ'] + 10, SP['L'] * 0.66, SP['mast']['y']
for i, dn in enumerate(M.DIRS):
    yaw = math.radians(45 * i)
    for k in range(FR):
        ph = 2 * math.pi * k / FR
        b, m, f = PS.layers(PS.pirate, yaw, dict(flag=0.8 + ph, wake=0.0, bowwave=1.0, billow=0.93 + 0.07 * math.sin(ph)))
        if k == 0:
            hull.append(M.render(b, [], yaw)); front.append(M.render(f, [], yaw))
        mast.append(M.render(m, [], yaw))
    P = lambda y: CM.proj(np.array([0, y, SP['Hd'] + 0.7]), yaw, AX, AY)
    (a, da), (c, dc), (_, dm) = P(y0), P(y1), P(ym)
    deck.append(dict(dir=dn, stern=[round(float(a[0] - AX), 1), round(float(a[1] - AY), 1)], bow=[round(float(c[0] - AX), 1), round(float(c[1] - AY), 1)],
                     near=0 if abs(da - dc) < 1 else 1 if dc < da else -1))        # near: który koniec pokładu jest bliżej kamery (1 – dziób)
    print(dn, deck[-1], flush=True)
al = np.any([x[..., 3] > 0 for x in hull + front + mast], 0); ys, xs = np.where(al)
x0, x1, t, bt = xs.min() - 1, xs.max() + 2, ys.min() - 1, ys.max() + 2
cut = lambda x: x[t:bt, x0:x1]
Image.fromarray(np.concatenate([cut(x) for x in hull], 1)).save(OUT / 'ship_hull.png', optimize=True)
Image.fromarray(np.concatenate([cut(x) for x in front], 1)).save(OUT / 'ship_front.png', optimize=True)
Image.fromarray(np.concatenate([np.concatenate([cut(mast[i * FR + k]) for i in range(8)], 1) for k in range(FR)], 0)).save(OUT / 'ship_mast.png', optimize=True)
# linia wody: najniższy piksel kadłuba w każdej 8. kolumnie (tonący statek znika pod tą krzywą)
def water(i):
    a = (cut(hull[i])[..., 3] > 0) | (cut(front[i])[..., 3] > 0)
    xs = np.flatnonzero(a.any(0)); low = np.array([np.flatnonzero(a[:, x]).max() for x in xs])
    return [int(v) for v in np.interp(np.arange(0, a.shape[1] + 8, 8), xs, low)]


for i, d in enumerate(deck):
    d['water'] = water(i)
json.dump(dict(cell=[int(x1 - x0), int(bt - t)], anchor=[int(AX - x0), int(AY - t)], frames=FR, half=round(SP['L'], 1), mast=round((ym - y0) / (y1 - y0), 3), deck=deck), open(OUT / 'ship.json', 'w'))
for d in M.DIRS:
    shutil.copyfile(MOB / f'mob_nieumarly_pirat_{d}.png', OUT / f'pirate_{d}.png')
shutil.copyfile(MOB / 'mob_nieumarly_pirat.json', OUT / 'pirate.json')
shutil.copyfile(MOB / 'pocisk_fioletowa_kula_lot.png', OUT / 'orb_fly.png')
shutil.copyfile(MOB / 'pocisk_fioletowa_kula_trafienie.png', OUT / 'orb_hit.png')
