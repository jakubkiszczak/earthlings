"""Tła i sprite'y minigier kuźni i stoczni bez napisów (napisy i interfejs rysuje gra): generatory paczek
kuznia_minigra2_uderzenie (smith_strike.py, smith_minigame.py) i 01_minigra_budowa_lodzi (minigame.py, boats.py),
warsztat oblężniczy (02…/siege_minigame.py, catapult.py) i noże w karczmie (04…/knife_throw.py).
Wynik: assets/generated/minigames/*.png (400×225 – tła; sprite'y z przezroczystością) + minigames.json (kotwice).
Uruchomienie: .venv/bin/python tools/forge_pack/minigame_art.py smith|ship|siege|knives"""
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


PK = ART / 'Glastemia_minigry_karczma_mosty' / 'Glastemia_minigry_karczma_mosty'


def siege():
    """warsztat oblężniczy: tło hali, pole z zamkiem, katapulta w trzech stanach (rama, naciągnięta, po strzale)"""
    import math
    sys.path.insert(0, str(PK / '02_minigra_warsztat_oblezniczy' / 'generator'))
    import catapult as K
    import siege_minigame as SM
    im = SM.canvas(); SM.workshop(im)
    save('siege_bg', im)
    im = SM.canvas(); SM.field(im)
    save('siege_field', im)
    out = {}
    yaw = math.radians(45 + 90)
    full = K.catapult(dict(arm=12, crank=1.2))
    grp = lambda q: getattr(q, 'grp', None)
    variants = dict(frame=[q for q in full if grp(q) in (1, 2, 3, 4)], cocked=full,
                    fired=K.catapult(dict(arm=80, load=False, rope=False)))
    for name, pr in variants.items():
        b = SM.fit_render(pr, 190 if name != 'fired' else 150, 110 if name == 'cocked' else 120, yaw=yaw)
        save(f'catapult_{name}', b); out[name] = [b.shape[1], b.shape[0]]
    b = SM.fit_render(full, 96, 62, yaw=yaw)
    save('catapult_small', b); out['small'] = [b.shape[1], b.shape[0]]
    b = SM.fit_render(variants['fired'], 84, 74, yaw=yaw)
    save('catapult_small_fired', b); out['small_fired'] = [b.shape[1], b.shape[0]]
    return out


def knives():
    """Tavern Knives: ściana karczmy z tarczą, jabłko, noże (wbity w dwie strony, w locie), dłoń w kolorze skóry rasy, kufel"""
    sys.path.insert(0, str(PK / '04_karczma_tavern_knives_noze' / 'generator'))
    import knife_throw as KT
    KT.U.text_c = KT.U.text = lambda *a, **k: None                          # napisy rysuje gra
    real_apple, KT.apple = KT.apple, lambda *a, **k: None
    im = KT.canvas(); KT.wall(im); KT.target(im)
    save('knives_bg', im)
    KT.blend = lambda *a, **k: None

    def crop(f, name, full=False):
        im = keyed(f, KT.canvas)
        ys, xs = np.nonzero(im[..., 3])
        y0, x0 = ys.min(), xs.min()
        save(name, im[y0:ys.max() + 1, x0:xs.max() + 1])
        return [int(x0), int(y0)]
    out = dict(target=[KT.TX, KT.TY, KT.TR])
    crop(lambda m: real_apple(m, 100, 100), 'knives_apple')
    for who, col in (('you', KT.P1), ('rival', KT.P2)):
        for side, lean in (('r', 1), ('l', -1)):                            # dwa osobne rysunki (bez odbijania)
            x0, y0 = crop(lambda m: KT.stuck_knife(m, 100, 100, col, lean), f'knives_{who}_{side}')
            out[f'{who}_{side}'] = [100 - x0, 100 - y0]
        Image.fromarray(np.array(KT.knife_sprite(col, 40))).save(OUT / f'knives_{who}_fly.png')
    for full in (0, 1):
        crop(lambda m: KT.mug(m, 20, 20, bool(full)), f'knives_mug{full}')
    orig = keyed(lambda m: KT.hand_with_knife(m, 200, 150), KT.canvas)
    ys, xs = np.nonzero(orig[..., 3])
    hand = orig[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    rgb = hand[..., :3].astype(int)
    blade = np.zeros(hand.shape[:2], bool); blade[:30] = True               # rękojeść i ostrze (zielona rękojeść zostaje)
    skin = (rgb[..., 1] > rgb[..., 0] + 8) & (rgb[..., 1] > rgb[..., 2] + 20) & ~np.all(np.abs(rgb - np.array(KT.P1)) < 3, -1) & (hand[..., 3] > 0)
    for name, base in (('orc', None), ('light', (226, 172, 132)), ('brown', (140, 92, 60))):
        h = hand.copy()
        if base:
            k = rgb[..., 1:2] / 172.0
            h[..., :3] = np.where(skin[..., None], np.clip(np.array(base) * k * 1.06, 0, 255), rgb).astype(np.uint8)
        save(f'knives_hand_{name}', h)
    return out


if __name__ == '__main__':
    which = sys.argv[1]
    meta_p = OUT / 'minigames.json'
    meta = json.loads(meta_p.read_text()) if meta_p.exists() else {}
    meta[which] = dict(smith=smith, ship=ship, siege=siege, knives=knives)[which]()
    meta_p.write_text(json.dumps(meta, indent=1))
    print(which, meta[which])
