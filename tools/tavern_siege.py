"""Tavern Siege (gra karczemna): ilustracje 15 kart, tło stołu i ikony zasobów → assets/generated/tavern_siege/.
Machiny (katapulta, taran, balon, drabina), tło karczmy i ikony – generatory paczki Glastemia_minigry_karczma_mosty
(kopie w tools/tavern_siege_pack/); reszta ilustracji rysowana tu w tym samym stylu (kontur, światło z lewej-góry).
Napisy (nazwy kart, opisy, liczby) rysuje gra kodem – tu żadnego tekstu.
Uruchomienie: .venv/bin/python tools/tavern_siege.py"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools' / 'tavern_siege_pack'))
import pixui as U                      # noqa: E402
import minigame as MG                  # noqa: E402
import siege_minigame as SM            # noqa: E402
import catapult as K                   # noqa: E402
import siege2 as S2                    # noqa: E402
import siege_ladder as SL              # noqa: E402
import tavern_duel as TD               # noqa: E402

OUT = ROOT / 'assets' / 'generated' / 'tavern_siege'
AW, AH = 44, 28                        # okno ilustracji na karcie
INK = (30, 20, 14)


def blank(w=AW, h=AH):
    return np.zeros((h, w, 4), np.uint8)


def R(a, x0, y0, x1, y1, c):
    a[max(0, y0):y1, max(0, x0):x1] = (*c, 255)


def outline(a):
    """kontur 1 px wokół sylwetki (jak w sprite'ach gry)"""
    al = a[..., 3] > 0
    o = np.zeros_like(al)
    o[1:, :] |= al[:-1, :]; o[:-1, :] |= al[1:, :]; o[:, 1:] |= al[:, :-1]; o[:, :-1] |= al[:, 1:]
    o &= ~al
    a[o] = (*INK, 255)
    return a


def fit(a, w=AW, h=AH):
    """wycięcie do zawartości i dopasowanie (tylko zmniejszanie całkowite: co drugi piksel) do okna"""
    ys, xs = np.nonzero(a[..., 3])
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    # niewiele za duże (do 4 px) – przycięcie z góry / po bokach zamiast zmniejszania o połowę
    if a.shape[0] <= h + 4 and a.shape[1] <= w + 4:
        dy, dx = max(0, a.shape[0] - h), max(0, a.shape[1] - w)
        return a[dy:, dx // 2:a.shape[1] - (dx - dx // 2)]
    while a.shape[0] > h or a.shape[1] > w:
        a = np.array(Image.fromarray(a).resize((max(1, a.shape[1] // 2), max(1, a.shape[0] // 2)), Image.NEAREST))
    return a


# ------------------------------------------------------------------ ilustracje rysowane tutaj
def palisade():
    a = blank(42, 24)
    for i in range(8):
        x = 2 + i * 5; hh = 16 + (i % 2) * 4
        R(a, x, 24 - hh, x + 4, 24, (150, 104, 62)); R(a, x + 1, 24 - hh, x + 3, 24 - hh + 3, (196, 146, 92))
        R(a, x + 3, 24 - hh, x + 4, 24, (86, 56, 34))
        a[24 - hh - 1, x + 1:x + 3] = (*INK, 255)
    R(a, 0, 14, 42, 16, (90, 60, 36))
    return outline(a)


def masons():
    """mur z cegieł w budowie, kielnia i wiadro zaprawy"""
    a = blank(40, 26)
    for row in range(5):
        y = 25 - (row + 1) * 4
        w = 26 - row * 3
        off = 2 if row % 2 else 0
        for k in range(0, w, 6):
            x = 3 + row * 1 + k + off
            R(a, x, y, x + 5, y + 3, (178, 92, 62) if (k // 6 + row) % 3 else (156, 78, 52))
            R(a, x, y, x + 5, y + 1, (212, 124, 86))
            R(a, x + 5, y, x + 6, y + 4, (196, 186, 164))
        R(a, 3 + row, y + 3, 3 + row + w + 2, y + 4, (196, 186, 164))
    R(a, 30, 14, 38, 24, (120, 126, 144)); R(a, 30, 14, 38, 16, (200, 196, 186)); R(a, 31, 16, 32, 24, (160, 166, 180))  # wiadro
    for k in range(6):                                                                                                   # kielnia
        R(a, 24 + k, 6 + k // 2, 30 - k // 2, 7 + k // 2, (200, 206, 220))
    R(a, 30, 3, 32, 7, (120, 80, 48))
    return outline(a)


def sawmill():
    """piła tarczowa nad pniem, deski"""
    a = blank(42, 26)
    cy, cx, r = 11, 21, 10
    for y in range(26):
        for x in range(42):
            d = np.hypot(x - cx, y - cy)
            if d < r:
                ang = np.arctan2(y - cy, x - cx)
                c = (190, 196, 210) if (x < cx and y < cy) else (150, 156, 172)
                if d < 3:
                    c = (90, 96, 110)
                a[y, x] = (*c, 255)
            elif d < r + 2 and int((np.arctan2(y - cy, x - cx) + 3.2) * 12 / 6.28 * 2) % 2 == 0:
                a[y, x] = (*(170, 176, 190), 255)
    R(a, 2, 19, 40, 26, (150, 104, 62)); R(a, 2, 19, 40, 21, (196, 146, 92))
    for x in range(4, 40, 9):
        R(a, x, 21, x + 1, 26, (110, 74, 44))
    return outline(a)


def forge():
    """kowadło, młot i żar"""
    a = blank(42, 26)
    R(a, 6, 10, 34, 15, (96, 100, 112)); R(a, 6, 10, 34, 11, (150, 156, 170))
    R(a, 2, 10, 8, 13, (96, 100, 112)); R(a, 2, 10, 8, 11, (150, 156, 170))      # róg kowadła
    R(a, 14, 15, 26, 20, (76, 80, 92)); R(a, 10, 20, 30, 24, (66, 70, 82)); R(a, 10, 20, 30, 21, (110, 114, 126))
    R(a, 16, 7, 24, 10, (255, 150, 60)); R(a, 17, 7, 23, 8, (255, 230, 140))     # żarzący się pręt
    R(a, 30, 0, 32, 10, (120, 80, 48))                                            # młot
    R(a, 26, 0, 38, 4, (120, 126, 144)); R(a, 26, 0, 38, 1, (190, 196, 210))
    for (x, y) in ((12, 4), (20, 2), (25, 5), (14, 1)):
        a[y, x] = (255, 210, 90, 255)
    return outline(a)


def portal():
    """kamienny łuk z fioletową poświatą"""
    a = blank(34, 28)
    cx = 17
    for y in range(28):
        for x in range(34):
            dx = (x - cx) / 15.0; dy = (y - 14) / 14.0
            if y >= 14:
                inside = abs(x - cx) < 11
                ring = 11 <= abs(x - cx) < 16
            else:
                d = np.hypot(dx * 15 / 15, dy)
                e = np.hypot((x - cx) / 11.0, (y - 14) / 11.0)
                ring = e >= 1 and np.hypot((x - cx) / 16.0, (y - 14) / 14.0) < 1
                inside = e < 1
            if ring:
                c = (150, 146, 152) if x < cx else (112, 108, 118)
                if (y + (x // 4)) % 5 == 0:
                    c = (90, 86, 96)
                a[y, x] = (*c, 255)
            elif inside:
                t = abs(x - cx) / 11.0
                a[y, x] = (int(170 - 60 * t), int(90 - 40 * t), int(230 - 40 * t), 255)
                if (x * 7 + y * 3) % 11 == 0:
                    a[y, x] = (230, 200, 255, 255)
    return outline(a)


def bite():
    """nietoperz-wampir z kroplą krwi"""
    a = blank(42, 24)
    body = (60, 40, 70); wing = (84, 56, 98); wing_d = (48, 32, 58)
    for x in range(42):
        k = abs(x - 21)
        top = 6 + int(abs(np.sin(k / 5.0)) * 4) + k // 6
        bot = 14 - (k // 8) * 2 + (2 if k % 7 < 3 else 0)
        if k > 3 and top < bot:
            R(a, x, top, x + 1, bot, wing if x < 21 else wing_d)
    R(a, 18, 5, 25, 16, body); R(a, 18, 2, 20, 6, body); R(a, 23, 2, 25, 6, body)
    a[8, 19] = a[8, 23] = (255, 60, 60, 255)
    R(a, 19, 15, 20, 18, (240, 240, 230)); R(a, 23, 15, 24, 18, (240, 240, 230))
    R(a, 21, 19, 23, 23, (190, 20, 30)); R(a, 21, 19, 22, 20, (255, 90, 90))
    return outline(a)


def levelup():
    """złota strzała w górę z gwiazdkami"""
    a = blank(30, 28)
    for y in range(0, 14):
        w = y + 1
        R(a, 15 - w, y, 15 + w, y + 1, (244, 206, 92) if y > 2 else (255, 240, 170))
    R(a, 10, 14, 20, 28, (214, 168, 58)); R(a, 10, 14, 13, 28, (244, 206, 92)); R(a, 18, 14, 20, 28, (164, 120, 40))
    for (x, y) in ((3, 4), (26, 8), (4, 20), (25, 22)):
        a[y, x] = a[y - 1, x] = a[y + 1, x] = a[y, x - 1] = a[y, x + 1] = (255, 250, 210, 255)
    return outline(a)


def mug(a, x, y, tilt=0):
    R(a, x, y + 3, x + 9, y + 15, (196, 146, 92)); R(a, x, y + 3, x + 3, y + 15, (226, 180, 120)); R(a, x + 7, y + 3, x + 9, y + 15, (150, 104, 62))
    for yy in (y + 6, y + 12):
        R(a, x, yy, x + 9, yy + 1, (120, 126, 144))
    R(a, x + 9, y + 6, x + 12, y + 7, (150, 104, 62)); R(a, x + 11, y + 6, x + 12, y + 12, (150, 104, 62)); R(a, x + 9, y + 11, x + 12, y + 12, (150, 104, 62))
    R(a, x - 1, y, x + 10, y + 4, (250, 246, 232)); R(a, x + 1, y - 1, x + 7, y, (250, 246, 232)); R(a, x + 6, y + 2, x + 10, y + 4, (220, 214, 200))


def ale():
    a = blank(40, 26)
    mug(a, 4, 6); mug(a, 22, 9)
    return outline(a)


def brawl():
    """dwa zderzone kufle i iskry"""
    a = blank(42, 26)
    mug(a, 6, 8); mug(a, 23, 8)
    for (x, y) in ((20, 2), (18, 5), (23, 4), (21, 7)):
        a[y, x] = (255, 220, 80, 255)
    return outline(a)


def goblin_shaman():
    """goblin w szacie z kosturem i fioletowym płomykiem many"""
    a = blank(30, 28)
    R(a, 9, 12, 21, 28, (90, 60, 120)); R(a, 9, 12, 12, 28, (120, 84, 156)); R(a, 18, 12, 21, 28, (66, 44, 90))   # szata
    R(a, 10, 3, 20, 12, (96, 156, 64)); R(a, 10, 3, 13, 12, (130, 190, 90))                                        # głowa
    R(a, 5, 5, 10, 8, (96, 156, 64)); R(a, 20, 5, 25, 8, (76, 130, 52))                                            # uszy
    a[6, 13] = a[6, 17] = (255, 230, 80, 255)
    R(a, 13, 9, 18, 10, (40, 60, 30))
    R(a, 24, 2, 26, 28, (120, 80, 48))                                                                             # kostur
    R(a, 22, 0, 28, 3, (176, 110, 230)); a[0, 25] = (230, 200, 255, 255)
    return outline(a)


def minotaur():
    """minotaur z arkusza gry (szarża, SE) z rogami – pomniejszony ×1/2"""
    base = ROOT / 'assets' / 'art' / 'hero_minotaur' / 'm'
    cw, ch, row, fr = 192, 144, 1, 4
    body = np.array(Image.open(base / 'charge.png').convert('RGBA'))[row * ch:(row + 1) * ch, fr * cw:(fr + 1) * cw]
    horn = np.array(Image.open(base / 'horns_both_charge.png').convert('RGBA'))[row * ch:(row + 1) * ch, fr * cw:(fr + 1) * cw]
    body[horn[..., 3] > 0] = horn[horn[..., 3] > 0]
    return fit(body)


# ------------------------------------------------------------------ złożenie
def main():
    OUT.mkdir(parents=True, exist_ok=True)
    arts = {
        'palisade': palisade(), 'masons': masons(), 'sawmill': sawmill(),
        'ladder': SM.fit_render(SL.ladder(), 40, 28),
        'catapult': SM.fit_render(K.catapult(), 44, 28), 'ram': SM.fit_render(S2.ram(), 44, 28),
        'balloon': SM.fit_render(S2.balloon(dict(bob=-S2.B0 + 2), part='all'), 40, 28),
        'minotaur': minotaur(), 'forge': forge(), 'shaman': goblin_shaman(), 'portal': portal(), 'bite': bite(),
        'levelup': levelup(), 'brawl': brawl(), 'ale': ale(),
    }
    # atlas ilustracji: komórki 44×28, wyśrodkowane, do dołu
    names = list(arts)
    atlas = np.zeros((AH, AW * len(names), 4), np.uint8)
    frames = {}
    for i, n in enumerate(names):
        a = fit(arts[n])
        h, w = a.shape[:2]
        x0, y0 = i * AW + (AW - w) // 2, AH - h
        atlas[y0:y0 + h, x0:x0 + w] = a
        frames[n] = [i * AW, 0, AW, AH]
    Image.fromarray(atlas).save(OUT / 'cards.png')
    # ikony zasobów i złota (pixui paczki) – 9×9
    icons = {}
    names_i = ['beam', 'ingot', 'gem', 'coin', 'person']
    ia = np.zeros((10, 10 * len(names_i), 4), np.uint8)
    for i, n in enumerate(names_i):
        U.icon(ia, i * 10, 0, n)
        icons[n] = [i * 10, 0, 10, 10]
    Image.fromarray(ia).save(OUT / 'icons.png')
    # tło: karczma i stół (bez napisów) 400×225
    bg = MG.canvas()
    TD.tavern_bg(bg)
    Image.fromarray(bg).save(OUT / 'table.png')
    json.dump(dict(cards=frames, icons=icons, size=[AW, AH], table=[400, 225]), open(OUT / 'tavern_siege.json', 'w'), indent=1)
    print('tavern siege:', len(frames), 'ilustracji →', OUT)


if __name__ == '__main__':
    main()
