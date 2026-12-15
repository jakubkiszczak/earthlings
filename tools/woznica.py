"""Woźnica w łóżku – wariant „siedzi” (quest „The Stone Face”: po miksturze woźnica siada oparty o wezgłowie).

Paczka `art_source/npc_woznica` (generator `src/woznica.py`, silnik wokseli paczek) daje tylko woźnicę śpiącego
(`assets/art/npc/woznica_w_lozku/npc_woznica_lozko_{1..4}.png`). Ten skrypt buduje tę samą bryłę łóżka z rzeczami
woźnicy, ale z postacią siedzącą: tułów w koszuli oparty o poduszkę przy wezgłowiu, głowa z bandażem twarzą w stronę
nóg łóżka (+y), otwarte oczy, wąsy; ręce na kołdrze; nogi pod kołdrą. Ta sama komórka i kotwica co arkusze paczki
(gra podmienia klatki bez przesunięcia). Wynik: `assets/art/npc/woznica_w_lozku/npc_woznica_siedzi_1.png`
(4 klatki: oddech i płomień świecy, widok 1 – jedyny używany w karczmie).

  .venv/bin/python tools/woznica.py
"""
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK = os.path.join(ROOT, 'art_source', 'npc_woznica')
sys.path.insert(0, os.path.join(PACK, 'src'))
sys.path.insert(0, os.path.join(PACK, 'src', 'engine'))
import woznica as WZ           # noqa: E402  (generator z paczki: build, materiały, FRAMES)
import props as P              # noqa: E402
from props import E            # noqa: E402

OUT = os.path.join(ROOT, 'assets', 'art', 'npc', 'woznica_w_lozku')


def build_sit(breath=0, flame=0):
    """łóżko z rzeczami jak w paczce, woźnica siedzi oparty o wezgłowie"""
    G, A = WZ.build(0, flame)
    v = P.Vox(G, 7)
    BX0, BX1, BY0, MZ = WZ.BX0, WZ.BX1, WZ.BY0, WZ.MZ
    cx = (BX0 + BX1) / 2
    qy0 = BY0 + 12
    # zdejmij leżącą postać (głowa, kołnierz, ręce, brzeg kołdry pod brodą) – zostaje rama, siennik, kołdra na nogach
    G[BX0 + 1:BX1, BY0 + 2:qy0 + 10, MZ + 1:] = 0
    v.fill(BX0 + 2, BX1 - 2, BY0 + 2, qy0 + 9, MZ, MZ, WZ.LINEN)
    # kołdra od pasa w dół (nogi), zsunięta – wywinięty brzeg prześcieradła na brzuchu
    for y in range(qy0 + 3, qy0 + 10):
        for x in range(BX0 + 1, BX1):
            dx = abs(x + .5 - cx)
            h = 2 if dx < 4 else 1
            v.fill(x, x, y, y, MZ + 1, MZ + h, WZ.quilt_mat(x, y))
    v.fill(int(cx - 6), int(cx + 6), qy0 + 3, qy0 + 3, MZ + 1, MZ + 3, WZ.LINEN)
    # poduszka oparta o wezgłowie (plecy), niska – widać ją po bokach tułowia
    v.ell((cx, BY0 + 2.2, MZ + 3.2), (6.4, 1.6, 3.0), WZ.PILLOW)
    # tułów w koszuli: zaokrąglone ramiona, wcięcie w pasie; biodra i uda pod kołdrą
    v.ell((cx, BY0 + 5.2, MZ + 5.4 + breath * 0.5), (3.6, 2.1, 4.6), WZ.SHIRT)
    v.ell((cx, BY0 + 5.0, MZ + 8.6 + breath), (4.3, 1.9, 1.5), WZ.SHIRT)              # barki
    v.fill(int(cx - 3), int(cx + 2), BY0 + 6, qy0 + 2, MZ + 1, MZ + 2, WZ.SHIRT)
    v.put(cx - 0.5, BY0 + 7, MZ + 8 + breath, WZ.SKIN)                               # rozpięty kołnierz
    v.put(cx - 0.5, BY0 + 7, MZ + 7 + breath, WZ.SKIN)
    # szyja i głowa
    v.fill(int(cx - 1), int(cx + 1), BY0 + 4, BY0 + 6, MZ + 10 + breath, MZ + 11 + breath, WZ.SKIN)
    hc = np.array([cx, BY0 + 5.2, MZ + 14.2 + breath])
    R = (3.4, 3.3, 3.5)
    v.ell(hc, R, WZ.SKIN)
    xs = range(int(hc[0] - R[0]) - 1, int(hc[0] + R[0]) + 2)
    ys = range(int(hc[1] - R[1]) - 1, int(hc[1] + R[1]) + 2)
    zs = range(int(hc[2] - R[2]) - 1, int(hc[2] + R[2]) + 2)
    front = {}                                          # najdalszy woksel skóry w stronę +y (twarz) dla (x, z)
    for x in xs:
        for y in ys:
            for z in zs:
                if G[x, y, z] != WZ.SKIN:
                    continue
                dz = z + .5 - hc[2]
                dy = y + .5 - hc[1]
                if dz > 1.9:
                    G[x, y, z] = WZ.HAIRG                       # czubek głowy: siwe włosy
                elif dz > 0.7:
                    G[x, y, z] = WZ.BAND                        # bandaż przez czoło dookoła głowy
                elif dy < -0.6:
                    G[x, y, z] = WZ.HAIRG                       # tył głowy
                elif abs(x + .5 - hc[0]) > R[0] - 0.9 and dy < 1.2:
                    G[x, y, z] = WZ.HAIRG                       # bokobrody
                if G[x, y, z] == WZ.SKIN:
                    front[(x, z)] = max(front.get((x, z), -1), y)
    fx, fz = int(hc[0]), int(hc[2])
    fy = lambda x, z: front.get((x, z), int(hc[1] + R[1] - 1))
    for ex in (fx - 2, fx + 1):                         # otwarte oczy i brwi
        v.put(ex, fy(ex, fz), fz, WZ.EYEC)
        v.put(ex, fy(ex, fz + 1), fz + 1, WZ.HAIRG)
    v.put(fx - 1, fy(fx - 1, fz - 1) + 1, fz - 1, WZ.SKIN)   # nos
    v.put(fx, fy(fx, fz - 1) + 1, fz - 1, WZ.SKIN)
    for x in range(fx - 2, fx + 2):                     # wąsy-podkowa
        v.put(x, fy(x, fz - 2), fz - 2, WZ.MUST)
    for x in (fx - 3, fx + 2):
        v.put(x, fy(x, fz - 2), fz - 2, WZ.MUST)
        v.put(x, fy(x, fz - 3), fz - 3, WZ.MUST)
    v.put(hc[0] + R[0] + 0.5, hc[1] - 1, hc[2] + 1, WZ.BAND)   # supeł bandaża
    # ręce: rękawy wzdłuż boków, dłonie na kołdrze na brzuchu
    for sx in (-1, 1):
        x = int(cx + sx * 4.6) - (1 if sx < 0 else 0)
        v.fill(x, x, BY0 + 4, BY0 + 6, MZ + 4, MZ + 8 + breath, WZ.SHIRT)
        v.fill(x, x, BY0 + 7, qy0 + 2, MZ + 3, MZ + 4, WZ.SHIRT)
        v.fill(int(cx + sx * 2.4) - (1 if sx < 0 else 0), int(cx + sx * 2.4) + (0 if sx < 0 else 1), qy0 + 2, qy0 + 3,
               MZ + 3, MZ + 4, WZ.SKIN)
    return G, A


def main():
    os.makedirs(OUT, exist_ok=True)
    ims = []
    # wspólny kadr z arkuszami paczki: te same klatki leżącego (widok 1) liczone razem z siedzącym
    for (b, fl) in WZ.FRAMES:
        ims.append(E.render(*WZ.build(b, fl)))
    for (b, fl) in WZ.FRAMES:
        ims.append(E.render(*build_sit(b, fl)))
    anchor = P.ground_anchor(WZ.N_GRID)                 # po zbudowaniu siatki (silnik zna jej rozmiar)
    crops, anc = P.crop_views(ims, anchor, pad=2)
    ch, cw = crops[0].shape[:2]
    nf = len(WZ.FRAMES)
    sheet = Image.new('RGBA', (cw * nf, ch), (0, 0, 0, 0))
    for k in range(nf):
        im = crops[nf + k].copy()
        im[..., 3] = np.where(im[..., 3] > 0, 255, 0)
        sheet.alpha_composite(Image.fromarray(im), (k * cw, 0))
    path = os.path.join(OUT, 'npc_woznica_siedzi_1.png')
    sheet.save(path)
    print('zapisano', path, 'komórka', (cw, ch), 'kotwica', tuple(int(a) for a in anc))


if __name__ == '__main__':
    main()
