"""Pixel UI kit for Glastemia mock-ups: 5x7 font with Polish letters, panels, bars, icons."""
import numpy as np
from PIL import Image

G = {
    'A': [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
    'B': ["XXXX.", "X...X", "X...X", "XXXX.", "X...X", "X...X", "XXXX."],
    'C': [".XXX.", "X...X", "X....", "X....", "X....", "X...X", ".XXX."],
    'D': ["XXXX.", "X...X", "X...X", "X...X", "X...X", "X...X", "XXXX."],
    'E': ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"],
    'F': ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "X...."],
    'G': [".XXX.", "X...X", "X....", "X.XXX", "X...X", "X...X", ".XXXX"],
    'H': ["X...X", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
    'I': ["XXX", ".X.", ".X.", ".X.", ".X.", ".X.", "XXX"],
    'J': ["..XXX", "...X.", "...X.", "...X.", "X..X.", "X..X.", ".XX.."],
    'K': ["X...X", "X..X.", "X.X..", "XX...", "X.X..", "X..X.", "X...X"],
    'L': ["X....", "X....", "X....", "X....", "X....", "X....", "XXXXX"],
    'M': ["X...X", "XX.XX", "X.X.X", "X.X.X", "X...X", "X...X", "X...X"],
    'N': ["X...X", "XX..X", "X.X.X", "X..XX", "X...X", "X...X", "X...X"],
    'O': [".XXX.", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
    'P': ["XXXX.", "X...X", "X...X", "XXXX.", "X....", "X....", "X...."],
    'Q': [".XXX.", "X...X", "X...X", "X...X", "X.X.X", "X..X.", ".XX.X"],
    'R': ["XXXX.", "X...X", "X...X", "XXXX.", "X.X..", "X..X.", "X...X"],
    'S': [".XXXX", "X....", "X....", ".XXX.", "....X", "....X", "XXXX."],
    'T': ["XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "..X.."],
    'U': ["X...X", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
    'V': ["X...X", "X...X", "X...X", "X...X", ".X.X.", ".X.X.", "..X.."],
    'W': ["X...X", "X...X", "X...X", "X.X.X", "X.X.X", "XX.XX", "X...X"],
    'X': ["X...X", "X...X", ".X.X.", "..X..", ".X.X.", "X...X", "X...X"],
    'Y': ["X...X", "X...X", ".X.X.", "..X..", "..X..", "..X..", "..X.."],
    'Z': ["XXXXX", "....X", "...X.", "..X..", ".X...", "X....", "XXXXX"],
    '0': [".XXX.", "X...X", "X..XX", "X.X.X", "XX..X", "X...X", ".XXX."],
    '1': ["..X..", ".XX..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
    '2': [".XXX.", "X...X", "....X", "...X.", "..X..", ".X...", "XXXXX"],
    '3': ["XXXX.", "....X", "....X", ".XXX.", "....X", "....X", "XXXX."],
    '4': ["...X.", "..XX.", ".X.X.", "X..X.", "XXXXX", "...X.", "...X."],
    '5': ["XXXXX", "X....", "XXXX.", "....X", "....X", "X...X", ".XXX."],
    '6': [".XXX.", "X....", "X....", "XXXX.", "X...X", "X...X", ".XXX."],
    '7': ["XXXXX", "....X", "...X.", "..X..", ".X...", ".X...", ".X..."],
    '8': [".XXX.", "X...X", "X...X", ".XXX.", "X...X", "X...X", ".XXX."],
    '9': [".XXX.", "X...X", "X...X", ".XXXX", "....X", "....X", ".XXX."],
    ' ': ["...", "...", "...", "...", "...", "...", "..."],
    '.': [".", ".", ".", ".", ".", ".", "X"],
    ',': ["..", "..", "..", "..", "..", ".X", "X."],
    ':': [".", "X", ".", ".", ".", "X", "."],
    '!': ["X", "X", "X", "X", "X", ".", "X"],
    '?': [".XXX.", "X...X", "....X", "...X.", "..X..", ".....", "..X.."],
    '%': ["XX...", "XX..X", "...X.", "..X..", ".X...", "X..XX", "...XX"],
    '/': ["....X", "....X", "...X.", "..X..", ".X...", "X....", "X...."],
    '-': ["....", "....", "....", "XXXX", "....", "....", "...."],
    '+': [".....", "..X..", "..X..", "XXXXX", "..X..", "..X..", "....."],
    '(': [".X", "X.", "X.", "X.", "X.", "X.", ".X"],
    ')': ["X.", ".X", ".X", ".X", ".X", ".X", "X."],
    '[': ["XX", "X.", "X.", "X.", "X.", "X.", "XX"],
    ']': ["XX", ".X", ".X", ".X", ".X", ".X", "XX"],
    'x': [".....", ".....", "X...X", ".X.X.", "..X..", ".X.X.", "X...X"],
    '<': ["...X", "..X.", ".X..", "X...", ".X..", "..X.", "...X"],
    '>': ["X...", ".X..", "..X.", "...X", "..X.", ".X..", "X..."],
}
ACC = {'Ą': ('A', 'og'), 'Ć': ('C', 'ac'), 'Ę': ('E', 'og'), 'Ł': ('L', 'sl'), 'Ń': ('N', 'ac'), 'Ó': ('O', 'ac'),
       'Ś': ('S', 'ac'), 'Ź': ('Z', 'ac'), 'Ż': ('Z', 'dot')}


def glyph(ch):
    ch = ch if ch in ('x',) else ch.upper()
    if ch in ACC:
        base, mark = ACC[ch]
        g = [list(r) for r in G[base]]
        top = ['.' * len(g[0])]; bot = ['.' * len(g[0])]
        w = len(g[0])
        top = [list('.' * w), list('.' * w)]; bot = [list('.' * w)]
        if mark == 'ac':
            top[0][min(w - 2, 3)] = 'X'; top[1][min(w - 3, 2)] = 'X'
            if base in ('C', 'S', 'O', 'N', 'Z'):
                g[0] = list(g[0])
        elif mark == 'dot':
            top[1][w // 2] = 'X'
        elif mark == 'og':
            bot[0][w - 2] = 'X'
        elif mark == 'sl':
            g[3][1] = 'X'; g[2][2] = 'X'
        return [''.join(r) for r in top] + [''.join(r) for r in g] + [''.join(r) for r in bot], 2
    g = G.get(ch, G['?'])
    return g, 0


def text_w(s, sc=1):
    return sum((len(glyph(c)[0][0]) + 1) * sc for c in s) - sc


def text(img, x, y, s, col, sc=1, shadow='auto'):
    if shadow == 'auto':
        shadow = None if 0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2] < 140 else (40, 24, 16)
    """img: RGBA numpy; y = top of the cap height"""
    cx = x
    for c in s:
        g, up = glyph(c)
        for j, row in enumerate(g):
            for i, ch in enumerate(row):
                if ch == 'X':
                    for dy in range(sc):
                        for dx in range(sc):
                            X, Y = cx + i * sc + dx, y + (j - up) * sc + dy
                            if shadow is not None and 0 <= Y + sc < img.shape[0] and 0 <= X + sc < img.shape[1]:
                                if img[Y + sc, X + sc, 3] == 0 or tuple(img[Y + sc, X + sc, :3]) != tuple(col):
                                    img[Y + sc, X + sc] = (*shadow, 255)
        for j, row in enumerate(g):
            for i, ch in enumerate(row):
                if ch == 'X':
                    img[y + (j - up) * sc:y + (j - up + 1) * sc, cx + i * sc:cx + (i + 1) * sc] = (*col, 255)
        cx += (len(g[0]) + 1) * sc
    return cx


def text_c(img, cx, y, s, col, sc=1, shadow='auto'):
    return text(img, cx - text_w(s, sc) // 2, y, s, col, sc, shadow)


def rect(img, x0, y0, x1, y1, col):
    img[max(y0, 0):y1, max(x0, 0):x1] = (*col, 255) if len(col) == 3 else col


PARCH = (236, 214, 166); PARCH_D = (206, 178, 126); INK = (64, 40, 26); WOODF = (132, 88, 52); WOODF_D = (86, 54, 32)
GOLD = (255, 208, 72); GOLD_D = (200, 140, 40); GREEN = (96, 186, 72); GREEN_D = (52, 120, 44); RED = (206, 64, 52)
WHITE = (250, 246, 232); BLUE = (78, 140, 196)


def panel(img, x0, y0, x1, y1, style='parch'):
    """wooden frame + parchment (or dark) panel with bevel"""
    rect(img, x0, y0, x1, y1, (40, 24, 16))
    rect(img, x0 + 1, y0 + 1, x1 - 1, y1 - 1, WOODF_D)
    rect(img, x0 + 2, y0 + 2, x1 - 2, y1 - 2, WOODF)
    rect(img, x0 + 2, y0 + 2, x1 - 2, y0 + 3, (168, 118, 72))
    for x in range(x0 + 6, x1 - 4, 9):                         # wood grain on the frame
        img[y0 + 2, x:x + 3] = (*WOODF_D, 255)
    inner = PARCH if style == 'parch' else (52, 36, 30)
    inner_d = PARCH_D if style == 'parch' else (38, 26, 22)
    rect(img, x0 + 4, y0 + 4, x1 - 4, y1 - 4, inner_d)
    rect(img, x0 + 5, y0 + 5, x1 - 4, y1 - 4, inner)
    for (cx, cy) in ((x0 + 2, y0 + 2), (x1 - 4, y0 + 2), (x0 + 2, y1 - 4), (x1 - 4, y1 - 4)):  # corner rivets
        rect(img, cx, cy, cx + 2, cy + 2, (196, 170, 110))
    if style == 'parch':                                        # parchment speckles
        rng = np.random.default_rng(x0 * 7 + y0)
        for _ in range((x1 - x0) * (y1 - y0) // 60):
            X = int(rng.integers(x0 + 6, x1 - 5)); Y = int(rng.integers(y0 + 6, y1 - 5))
            img[Y, X] = (*PARCH_D, 255)


def bar(img, x0, y0, w, h, frac, col=GREEN, col_d=GREEN_D, bg=(60, 40, 30)):
    rect(img, x0, y0, x0 + w, y0 + h, (30, 18, 12))
    rect(img, x0 + 1, y0 + 1, x0 + w - 1, y0 + h - 1, bg)
    f = int((w - 2) * frac)
    rect(img, x0 + 1, y0 + 1, x0 + 1 + f, y0 + h - 1, col_d)
    rect(img, x0 + 1, y0 + 1, x0 + 1 + f, y0 + h - 2, col)
    rect(img, x0 + 1, y0 + 1, x0 + 1 + f, y0 + 2, tuple(min(255, c + 50) for c in col))


ICON_COL = {'P': (176, 110, 230), 'p': (120, 64, 180), 'Q': (230, 200, 255), 'O': (236, 170, 60), 'o': (190, 120, 40), 'F': (214, 176, 120), 'f': (170, 130, 84), 'r': (172, 46, 40), 'H': (232, 220, 190), 'h': (196, 182, 150), 'K': (34, 22, 16), 'W': (150, 104, 62), 'w': (196, 146, 92), 'd': (100, 66, 40), 'S': (176, 182, 198), 's': (120, 126, 144),
            'G': GOLD, 'g': GOLD_D, 'B': (40, 36, 40), 'b': (80, 74, 80), 'T': (26, 22, 26), 'R': RED, 'Y': (250, 236, 170),
            'C': (214, 196, 150), 'c': (170, 150, 108), 'L': BLUE, 'l': (180, 220, 240), 'E': GREEN, 'e': GREEN_D, 'V': WHITE}
ICONS = {
    'hammer': ["....KKKKK...", "...KSSSSSK..", "...KSssssK..", "...KKKKKKK..", ".....KWK....", ".....KwK....",
               ".....KWK....", ".....KwK....", ".....KWK....", ".....KdK....", ".....KdK....", ".....KKK...."],
    'nail': ["..KKKKK..", "..KSSSK..", "...KSK...", "...KSK...", "...KSK...", "...KsK...", "...KsK...", "....K....", "....K...."],
    'plank': ["KKKKKKKKKKKK", "KwwwwwwwwwwK", "KWWdWWWWWdWK", "KWWWWWWdWWWK", "KddddddddddK", "KKKKKKKKKKKK"],
    'tar': ["...KKKKKK...", "..KbbbbbbK..", ".KBTTTTTTBK.", ".KBTTTTTTBK.", ".KbBBBBBBbK.", ".KbbbbbbbbK.", ".KbBBBBBBbK.",
            ".KbbbbbbbbK.", "..KKKKKKKK.."],
    'brush': ["......KK", ".....KwK", "....KwK.", "...KWK..", "..KKK...", ".KTTK...", "KTTK....", "KTK....."],
    'patch': ["..KKKKKK..", ".KCCcCCCK.", "KCcCCCcCCK", "KCCCcCCCcK", "KcCCCCcCCK", "KCCcCCCCCK", ".KCCCcCCK.", "..KKKKKK.."],
    'drop': ["...K...", "..KlK..", ".KlLLK.", "KlLLLLK", "KLLLLLK", "KLLLLLK", ".KLLLK.", "..KKK.."],
    'clock': ["..KKKKK..", ".KYYYYYK.", "KYYYKYYYK", "KYYYKYYYK", "KYYYKKKYK", "KYYYYYYYK", "KYYYYYYYK", ".KYYYYYK.", "..KKKKK.."],
    'star': ["....K....", "...KGK...", "...KGK...", "KKKGGGKKK", "KGGGGGGGK", ".KGGGGGK.", "..KGGGK..", ".KGGKGGK.", ".KGK.KGK.", ".KK...KK."],
    'star0': ["....K....", "...KcK...", "...KcK...", "KKKcccKKK", "KcccccccK", ".KcccccK.", "..KcccK..", ".KccKccK.", ".KcK.KcK.", ".KK...KK."],
    'steam': ["..V...V..", ".V...V...", "..V...V..", "...V...V.", "..V...V..", ".V...V...", "........."],
    'check': ["........KK", ".......KEK", "......KEK.", "KK...KEK..", "KEK.KEK...", ".KEKEK....", "..KEK....."],
    'coin': ["..KKKKK..", ".KGGGGGK.", "KGGYGGGgK", "KGYGKGGgK", "KGYGKGGgK", "KGGGKGGgK", "KGGGGGggK", ".KgggggK.", "..KKKKK.."],
    'lock': ["..KKKK..", ".KsKKsK.", ".KK..KK.", "KKKKKKKK", "KGGGGGGK", "KGGKKGGK", "KGGKKGGK", "KgggggggK"[:8], "KKKKKKKK"],
    'person': ["..KKK..", ".KwwwK.", ".KwwwK.", "..KKK..", ".KLLLK.", "KLLLLLK", "KLLLLLK", ".KK.KK."],
    'cross': ["KK...KK", "KRK.KRK", ".KRKRK.", "..KRK..", ".KRKRK.", "KRK.KRK", "KK...KK"],
    'beam': ["KKKKKKKKKK.", "KwWWWWWWWKK", "KWWdWWWWWKwK", "KWWWWWdWWKdK", "KddddddddKwK", "KKKKKKKKKKK."],
    'rope': ["..KKKKK..", ".KCcCcCK.", "KCcKKKcCK", "KcCK.KCcK", "KCcKKKcCK", ".KCcCcCK.", "..KKKKK..", "......KcK", ".......KK"],
    'ingot': ["..KKKKKKK.", ".KSSSSSSSK", "KSSSSSSSsK", "KsssssssssK"[:10], "KKKKKKKKKK"],
    'leather': ["KKKKKKKKK", "KWdWdWdWK", "KdWWWWWdK", "KWWWWWWWK", "KdWWWWWdK", "KWdWdWdWK", "KKKKKKKKK"],
    'hide': [".K.....K.", "KFK...KFK", "KFFKKKFFK", ".KFFFFFK.", ".KFfFfFK.", ".KFFFFFK.", "KFFKKKFFK", "KFK...KFK", ".K.....K."],
    'cloth': ["KKKKKKKKK.", "KHHHHHHHKK", "KrrrrrrrKhK", "KHHHHHHHKhK", "KrrrrrrrKhK", "KHHHHHHHKK.", "KKKKKKKKK.."],
    'wicker': ["KKKKKKKKK", "KwWwWwWwK", "KWwWwWwWK", "KwWwWwWwK", "KWwWwWwWK", ".KwWwWwK.", "..KKKKK.."],
    'oil': ["...KKK...", "...KdK...", "..KKKKK..", ".KOOOOOK.", "KOOoOOOOK", "KOOOOoOOK", "KOOOOOOOK", ".KooooOK.", "..KKKKK.."],
    'up': ["KKKKKKKKKKK", "KHHHHHHHHHK", "KHHHHKHHHHK", "KHHHKKKHHHK", "KHHKKKKKHHK", "KHHHHKHHHHK", "KHHHHKHHHHK", "KhhhhhhhhhK", "KKKKKKKKKKK"],
    'down': ["KKKKKKKKKKK", "KHHHHHHHHHK", "KHHHHKHHHHK", "KHHHHKHHHHK", "KHHKKKKKHHK", "KHHHKKKHHHK", "KHHHHKHHHHK", "KhhhhhhhhhK", "KKKKKKKKKKK"],
    'left': ["KKKKKKKKKKK", "KHHHHHHHHHK", "KHHHKHHHHHK", "KHHKKHHHHHK", "KHKKKKKKKHK", "KHHKKHHHHHK", "KHHHKHHHHHK", "KhhhhhhhhhK", "KKKKKKKKKKK"],
    'right': ["KKKKKKKKKKK", "KHHHHHHHHHK", "KHHHHHKHHHK", "KHHHHHKKHHK", "KHKKKKKKKHK", "KHHHHHKKHHK", "KHHHHHKHHHK", "KhhhhhhhhhK", "KKKKKKKKKKK"],
    'gem': ["...KKK...", "..KQPpK..", ".KQPPPpK.", "KQPPPPPpK", "KPPPPPPpK", ".KPPPPpK.", "..KPPpK..", "...KpK...", "....K...."],
    'sword': ["........KK", ".......KSK", "......KSK.", ".....KSK..", "KK..KSK...", ".KKKSK....", "..KdK.....", ".KdKKK....", "KdK..K....", "KK........"],
    'anchor': ["...KKK...", "...KSK...", "..KKSKK..", "....S....", "..KKSKK..", "....S....", "K...S...K", "KS..S..SK", ".KSSSSSK.", "..KKKKK.."],
}


def icon(img, x, y, name, sc=1):
    for j, row in enumerate(ICONS[name]):
        for i, ch in enumerate(row):
            if ch != '.':
                img[y + j * sc:y + (j + 1) * sc, x + i * sc:x + (i + 1) * sc] = (*ICON_COL[ch], 255)
