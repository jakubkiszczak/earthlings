"""Tła i sprite'y minigier kuźni i stoczni bez napisów (napisy i interfejs rysuje gra): generatory paczek
kuznia_minigra2_uderzenie (smith_strike.py, smith_minigame.py) i 01_minigra_budowa_lodzi (minigame.py, boats.py).
Wynik: assets/generated/minigames/*.png (400×225 – tła; sprite'y z przezroczystością) + minigames.json (kotwice).
Uruchomienie: .venv/bin/python tools/forge_pack/minigame_art.py smith|ship"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art_source'
OUT = ROOT / 'assets' / 'generated' / 'minigames'
KEY = (255, 0, 255)


def keyed(draw, canvas):
    """sprite z rysunku na tle w kolorze klucza → przezroczystość"""
    im = canvas()
    im[..., :3] = KEY
    draw(im)
    a = np.all(im[..., :3] == KEY, -1)
    im[a] = 0
    return im


def save(name, im):
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray(im).save(OUT / f'{name}.png', optimize=True)


def smith():
    sys.path.insert(0, str(ART / 'kuznia_minigra2_uderzenie' / 'kuznia_minigra2_out' / 'generator'))
    sys.path.insert(1, str(ART / 'Glastemia_minigry_karczma_mosty' / 'Glastemia_minigry_karczma_mosty' / '01_minigra_budowa_lodzi' / 'generator'))
    import smith_strike as SS
    import smith_minigame as SMG
    im = SS.canvas(); SMG.smithy(im, 1.0)
    SS.anvil(im, 236, 122, 1.0)
    SS.tongs(im, 262, 112)
    save('smith_bg', im)
    save('smith_hammer_up', keyed(lambda m: SS.hammer(m, 196, 44, 42, swing=0.0), SS.canvas))
    save('smith_hammer_hit', keyed(lambda m: SS.hammer(m, 236, 101, -6, swing=1.0), SS.canvas))
    save('smith_hammer_miss', keyed(lambda m: SS.hammer(m, 254, 103, -10, swing=0.6), SS.canvas))
    return {'steel': [214, 262, 116]}


def ship():
    sys.path.insert(0, str(ART / 'Glastemia_minigry_karczma_mosty' / 'Glastemia_minigry_karczma_mosty' / '01_minigra_budowa_lodzi' / 'generator'))
    import minigame as MG
    im = MG.canvas(); MG.shipyard(im); MG.trestles(im, 170, 150)
    save('ship_bg', im)
    im = MG.canvas(); MG.seaside(im)
    save('sea_bg', im)
    out = {}
    for st in ('frame', 'plank', 'hull'):
        b, (CW, CH, AX, AY) = MG.boat_img(st)
        save(f'boat_{st}', b)
        out[st] = [AX, AY]
    b, (CW, CH, AX, AY) = MG.boat_img('full', cell=(260, 130, 130, 92), P=dict(oar=28))
    save('boat_full', b)
    out['full'] = [AX, AY]
    return out


if __name__ == '__main__':
    which = sys.argv[1]
    meta_p = OUT / 'minigames.json'
    meta = json.loads(meta_p.read_text()) if meta_p.exists() else {}
    meta[which] = smith() if which == 'smith' else ship()
    meta_p.write_text(json.dumps(meta, indent=1))
    print(which, meta[which])
