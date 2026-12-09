"""'Tavern Siege' - 1v1 card duel for gold in the tavern (Arcomage-like), mock-ups in pixel art, English UI.
Screens: 0 challenge & stake, 1 gameplay at the table."""
import math, os
import numpy as np
from PIL import Image
import pixui as U
import minigame as MG
import siege_minigame as SM
import catapult as K
import siege2 as S2
import siege_ladder as SL

SW, SH, SC = 400, 225, 3
DST = 'karczma_out'
paste, canvas = MG.paste, MG.canvas
WOODC, IRONC, MANAC = (150, 104, 62), (120, 126, 144), (140, 84, 200)


def tavern_bg(im):
    """tavern interior: back wall with shelves, barrels, candles; big table in front"""
    for y in range(0, 92):
        for x in range(0, SW, 16):
            c = (96, 64, 44) if (x // 16 + y // 8) % 2 else (90, 60, 40)
            U.rect(im, x, y, x + 16, y + 1, c)
    for y in range(0, 92, 8):
        U.rect(im, 0, y, SW, y + 1, (64, 42, 30))
    rng = np.random.default_rng(2)
    for sx in (30, 250):                                                    # shelves with bottles and mugs
        U.rect(im, sx, 30, sx + 120, 33, (70, 46, 30)); U.rect(im, sx, 30, sx + 120, 31, (130, 90, 56))
        for k in range(9):
            x = sx + 6 + k * 13
            col = [(70, 120, 70), (140, 60, 50), (110, 90, 150), (190, 160, 90)][k % 4]
            if k % 3 == 2:
                U.rect(im, x, 22, x + 7, 30, (170, 140, 90)); U.rect(im, x + 7, 24, x + 9, 28, (170, 140, 90))
            else:
                U.rect(im, x + 2, 16, x + 4, 20, col); U.rect(im, x, 20, x + 6, 30, col); U.rect(im, x + 1, 21, x + 2, 28, (230, 230, 230))
    for bx in (6, 362):                                                     # barrels
        U.rect(im, bx, 56, bx + 32, 92, (120, 80, 48))
        for y in (60, 74, 88):
            U.rect(im, bx, y, bx + 32, y + 2, (70, 70, 80))
        U.rect(im, bx + 4, 56, bx + 6, 92, (150, 104, 62))
    for cx in (200,):                                                      # chandelier glow
        for y in range(0, 70):
            for x in range(130, 270):
                d = math.hypot(x - cx, (y - 12) * 1.6)
                if d < 70 and (x + y) % 2 == 0:
                    px = im[y, x, :3].astype(int); im[y, x, :3] = np.minimum(255, px + np.array([int(40 * (1 - d / 70)), int(26 * (1 - d / 70)), 0]))
        U.rect(im, cx - 30, 8, cx + 30, 10, (60, 40, 26))
        for x in (cx - 26, cx - 9, cx + 8, cx + 25):
            U.rect(im, x, 4, x + 2, 8, (240, 230, 200)); U.rect(im, x, 1, x + 2, 4, (255, 200, 80))
    for y in range(92, SH):                                                 # table top
        t = (y - 92) / (SH - 92)
        c = (126 - int(20 * t), 84 - int(14 * t), 50 - int(8 * t))
        U.rect(im, 0, y, SW, y + 1, c)
    for y in range(96, SH, 11):
        U.rect(im, 0, y, SW, y + 1, (86, 56, 34))
    for _ in range(60):
        x = int(rng.integers(0, SW - 6)); y = int(rng.integers(96, SH)); U.rect(im, x, y, x + int(rng.integers(3, 9)), y + 1, (112, 74, 44))


def castle(im, cx, base, tower, wall, flag):
    """a player's tower (height = tower HP) with a wall in front (height = wall HP)"""
    th = int(tower * 1.5); wh = int(wall * 1.2)
    x0 = cx - 13
    for y in range(base - th, base):                                       # stone tower with bricks
        for x in range(x0, x0 + 26):
            brick = ((y - base) % 6 == 0) or (((x - x0 + (6 if ((base - y) // 6) % 2 else 0)) % 12) == 0)
            c = (96, 92, 100) if brick else ((150, 146, 152) if x < x0 + 9 else ((128, 124, 132) if x < x0 + 20 else (108, 104, 112)))
            im[y, x] = (*c, 255)
    for k in range(4):                                                     # crenellations
        U.rect(im, x0 - 2 + k * 8, base - th - 5, x0 + 3 + k * 8, base - th, (140, 136, 144))
    U.rect(im, x0 - 2, base - th - 1, x0 + 28, base - th + 1, (96, 92, 100))
    U.rect(im, cx - 3, base - th + 8, cx + 3, base - th + 16, (40, 30, 30))           # window
    U.rect(im, cx - 2, base - th + 9, cx + 2, base - th + 15, (255, 200, 90))
    U.rect(im, cx, base - th - 18, cx + 1, base - th - 5, (60, 40, 26))              # flag
    U.rect(im, cx + 1, base - th - 18, cx + 10, base - th - 12, flag)
    U.rect(im, cx + 1, base - th - 13, cx + 8, base - th - 12, tuple(max(0, v - 50) for v in flag))
    wx0 = cx - 22
    for y in range(base - wh, base):                                       # wall in front
        for x in range(wx0, wx0 + 44):
            brick = ((y - base) % 5 == 0) or (((x - wx0 + (5 if ((base - y) // 5) % 2 else 0)) % 10) == 0)
            im[y, x] = (*((110, 92, 72) if brick else (168, 140, 104)), 255)
    for k in range(6):
        U.rect(im, wx0 + k * 8, base - wh - 3, wx0 + 5 + k * 8, base - wh, (176, 148, 110))
    U.rect(im, wx0 - 4, base, wx0 + 48, base + 3, (70, 60, 52))


def res_panel(im, x, y, vals, flip=False, tw=None):
    U.panel(im, x, y, x + 86, y + 66)
    if tw:
        U.rect(im, x + 6, y + 40, x + 80, y + 41, U.PARCH_D)
        U.text(im, x + 8, y + 44, 'TOWER', U.INK); U.text(im, x + 56, y + 44, str(tw[0]), U.INK)
        U.text(im, x + 8, y + 54, 'WALL', U.INK); U.text(im, x + 56, y + 54, str(tw[1]), U.INK)
    for k, (ic, col, label, stock, prod) in enumerate(vals):
        yy = y + 7 + k * 11
        U.icon(im, x + 7, yy - 1, ic)
        U.text(im, x + 20, yy + 1, label, U.INK)
        U.text(im, x + 56, yy + 1, str(stock), U.INK)
        U.text(im, x + 70, yy + 1, f'+{prod}', (40, 110, 40))


def card(im, x, y, name, kind, cost, art, lines, dim=False, glow=False):
    """card 56x78: colour by resource, cost gem, art window, name, effect"""
    col = {'wood': WOODC, 'iron': IRONC, 'mana': MANAC}[kind]
    w, h = 56, 78
    if glow:
        for d in (2, 1):
            U.rect(im, x - d, y - d, x + w + d, y + h + d, (255, 220, 110) if d == 2 else (255, 240, 170))
    U.rect(im, x, y, x + w, y + h, (30, 20, 14))
    U.rect(im, x + 1, y + 1, x + w - 1, y + h - 1, col)
    U.rect(im, x + 1, y + 1, x + w - 1, y + 3, tuple(min(255, v + 50) for v in col))
    U.rect(im, x + 4, y + 10, x + w - 4, y + 42, (40, 30, 26))
    U.rect(im, x + 5, y + 11, x + w - 5, y + 41, (200, 186, 150))
    if art is not None:
        ah, aw = art.shape[:2]
        paste(im, art, x + w // 2 - aw // 2, y + 41 - ah)
    U.rect(im, x + 4, y + 45, x + w - 4, y + h - 4, U.PARCH)
    U.text_c(im, x + w // 2, y + 3, name, U.WHITE)
    for k, ln in enumerate(lines):
        U.text_c(im, x + w // 2, y + 48 + k * 9, ln, U.INK)
    ic = {'wood': 'beam', 'iron': 'ingot', 'mana': 'gem'}[kind]
    U.rect(im, x + w - 15, y + h - 13, x + w - 1, y + h - 1, (30, 20, 14)); U.rect(im, x + w - 14, y + h - 12, x + w - 2, y + h - 2, (236, 214, 166))
    U.text_c(im, x + w - 8, y + h - 10, str(cost), U.INK)
    if dim:
        reg = im[y:y + h, x:x + w, :3].astype(float); im[y:y + h, x:x + w, :3] = (reg * 0.45 + 20).astype(np.uint8)


def hero_art(path, cw, ch, frame, box):
    im = np.array(Image.open(path).crop((frame * cw, 0, frame * cw + cw, ch)))
    ys, xs = np.where(im[..., 3] > 0)
    im = im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    if im.shape[0] > box[1]:
        k = box[1] / im.shape[0]
        im = np.array(Image.fromarray(im).resize((max(1, int(im.shape[1] * k)), box[1]), Image.NEAREST))
    return im


def arts():
    A = {}
    A['catapult'] = SM.fit_render(K.catapult(), 44, 28)
    A['ram'] = SM.fit_render(S2.ram(), 44, 28)
    A['balloon'] = SM.fit_render(S2.balloon(dict(bob=-S2.B0 + 2), part='all'), 40, 28)
    A['ladder'] = SM.fit_render(SL.ladder(), 40, 28)
    A['minotaur'] = hero_art('out/hero_minotaur_SE.png', 82, 93, 11, (44, 29))
    A['shaman'] = hero_art('mob_out/mob_goblin_szaman_SE.png', 82, 93, 7, (44, 29))
    return A


def screen_game(A):
    im = canvas(); tavern_bg(im)
    # top bar: players, pot, turn
    U.panel(im, 4, 4, 140, 26); U.icon(im, 10, 9, 'person'); U.text(im, 22, 12, 'GROMBAR  LV 31', U.INK)
    U.panel(im, 260, 4, 396, 26); U.icon(im, 266, 9, 'person'); U.text(im, 278, 12, 'MIRELLA  LV 28', U.INK)
    U.panel(im, 146, 2, 254, 30, 'dark')
    U.icon(im, 156, 9, 'coin'); U.text(im, 170, 8, 'POT 1 000', U.GOLD); U.text_c(im, 200, 19, 'YOUR TURN  0:18', U.WHITE)
    # castles
    castle(im, 112, 126, 32, 14, (60, 150, 70))
    castle(im, 288, 126, 21, 6, (150, 80, 190))
    # damage popup on the enemy tower (balloon ignores the wall)
    U.text_c(im, 288, 64, '-6', (255, 90, 70), 2)
    for (dx, dy) in ((-14, 4), (16, 8), (-10, 14), (12, -2)):
        U.rect(im, 288 + dx, 90 + dy, 290 + dx, 92 + dy, (150, 146, 152))
    # resources
    res_panel(im, 4, 30, [('beam', WOODC, 'WOOD', 12, 2), ('ingot', IRONC, 'IRON', 17, 3), ('gem', MANAC, 'MANA', 6, 1)], tw=(32, 14))
    res_panel(im, 310, 30, [('beam', WOODC, 'WOOD', 9, 3), ('ingot', IRONC, 'IRON', 4, 2), ('gem', MANAC, 'MANA', 14, 3)], tw=(21, 6))
    # last played card + log
    card(im, 172, 40, 'BALLOON', 'iron', 10, A['balloon'], ['TOWER -6', 'NO WALL'])
    U.text_c(im, 200, 122, 'MIRELLA PLAYED A CARD', (236, 214, 166))
    # hand
    hand = [('CATAPULT', 'iron', 6, 'catapult', ['TOWER -8'], False, False),
            ('RAM', 'iron', 8, 'ram', ['WALL -14'], False, True),
            ('LADDER', 'wood', 3, 'ladder', ['WALL -4', 'DRAW 1'], False, False),
            ('MINOTAUR', 'iron', 18, 'minotaur', ['DAMAGE 16'], True, False),
            ('SHAMAN', 'mana', 7, 'shaman', ['STEAL 4', 'MANA'], True, False),
            ('PALISADE', 'wood', 5, None, ['WALL +8'], False, False)]
    for k, (nm, kind, cost, art, lines, dim, glow) in enumerate(hand):
        x = 22 + k * 60; y = 140 - (8 if glow else 0)
        a = A.get(art) if art else None
        if art is None:                                                     # palisade art: drawn stakes
            a = np.zeros((24, 42, 4), np.uint8)
            for i in range(8):
                xx = 2 + i * 5; hh = 16 + (i % 2) * 4
                a[24 - hh:24, xx:xx + 4] = (150, 104, 62, 255); a[24 - hh:24 - hh + 3, xx + 1:xx + 3] = (196, 146, 92, 255)
                a[24 - hh:24, xx + 3] = (86, 56, 34, 255)
            a[14:16, :] = (90, 60, 36, 255)
        card(im, x, y, nm, kind, cost, a, lines, dim, glow)
    U.text(im, 384, 210, '', U.WHITE)
    return im


def screen_challenge(A):
    im = canvas(); tavern_bg(im)
    U.panel(im, 60, 10, 340, 214)
    U.text_c(im, 200, 20, 'TAVERN SIEGE', U.GOLD, 2)
    U.text_c(im, 200, 38, 'MIRELLA CHALLENGES YOU TO A DUEL!', U.INK)
    castle(im, 110, 112, 16, 8, (60, 150, 70)); castle(im, 290, 112, 16, 8, (150, 80, 190))
    U.text_c(im, 110, 116, 'GROMBAR', U.INK); U.text_c(im, 290, 116, 'MIRELLA', U.INK)
    U.text_c(im, 200, 76, 'VS', U.RED, 2)
    U.text_c(im, 200, 98, '12 WINS', U.INK) if False else None
    U.rect(im, 78, 128, 322, 129, U.PARCH_D)
    U.text(im, 80, 134, 'STAKE (EACH)', U.INK)
    U.rect(im, 160, 133, 286, 141, (40, 24, 16)); U.rect(im, 161, 134, 285, 140, (90, 70, 56)); U.rect(im, 161, 134, 222, 140, U.GOLD)
    U.rect(im, 220, 131, 225, 143, U.WHITE)
    U.icon(im, 292, 132, 'coin'); U.text(im, 304, 134, '500', U.INK)
    rows = [('POT', '1 000'), ('TAVERN FEE 5%', '-50'), ('WINNER TAKES', '950')]
    for k, (a, b) in enumerate(rows):
        U.text(im, 80, 147 + k * 10, a, U.INK); U.text(im, 304, 147 + k * 10, b, U.INK if k < 2 else (40, 110, 40))
    U.text(im, 80, 180, 'WIN: RAISE YOUR TOWER TO 50 OR RAZE THEIRS', (110, 84, 60))
    for k, (t, c) in enumerate((('ACCEPT', U.GREEN), ('DECLINE', (176, 80, 64)))):
        x = 110 + k * 104
        U.rect(im, x, 193, x + 76, 207, (40, 24, 16)); U.rect(im, x + 1, 194, x + 75, 206, tuple(max(0, v - 40) for v in c))
        U.rect(im, x + 1, 194, x + 75, 205, c); U.rect(im, x + 1, 194, x + 75, 196, tuple(min(255, v + 50) for v in c))
        U.text_c(im, x + 38, 197, t, U.WHITE)
    return im


if __name__ == "__main__":
    os.makedirs(DST, exist_ok=True)
    A = arts()
    out = []
    for name, fn in (('0_wyzwanie_stawka', screen_challenge), ('1_rozgrywka', screen_game)):
        im = fn(A)
        Image.fromarray(im).save(f'{DST}/karczma_{name}.png')
        Image.fromarray(im).resize((SW * SC, SH * SC), Image.NEAREST).save(f'{DST}/karczma_{name}_x3.png')
        out.append(im); print(name)
    sheet = Image.new('RGBA', (SW * 2 + 6, SH), (30, 20, 14, 255))
    for k, im in enumerate(out):
        sheet.alpha_composite(Image.fromarray(im), (k * (SW + 6), 0))
    sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(f'{DST}/karczma_ekrany_x2.png')
