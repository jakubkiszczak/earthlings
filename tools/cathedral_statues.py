"""Posągi do katedry (tools/cathedral.py): 4 wojowników i 4 czarodziejów, każdy inny – sylwetka, broń, głowa, gest.
Modele wokselowe przodem do +v; prawa ręka postaci to −u, lewa (tarcza) +u. Materiały: 0 kamień, 1 złoto.
Arkusz podglądu: .venv/bin/python tools/cathedral_statues.py → build_tmp/statues.png"""
import numpy as np


def plinth(g):
    g.box(-19, 19, -19, 19, 0, 5); g.box(-16, 16, -16, 16, 5, 17); g.box(-18, 18, -18, 18, 17, 21)
    g.box(-9, 9, 16, 17, 8, 14, 1)                                      # złota tabliczka z przodu


# ---------------- części wspólne
def legs(g, wide=6):
    for s in (-1, 1):
        g.cap((s * wide, 1, 23), (s * (wide - 0.5), 0, 46), 4.6, 5.6)
        g.ell((s * wide, 4, 23), (4.6, 7.5, 4)); g.ell((s * wide, 3, 37), (4.6, 4.6, 4.4))


def skirt(g):
    g.put((g.z >= 44) & (g.z < 58) & ((g.u / (12.5 - np.clip(g.z - 44, 0, 14) * 0.14)) ** 2 + (g.v / (9 - np.clip(g.z - 44, 0, 14) * 0.1)) ** 2 <= 1))
    g.box(-11, 11, -9, 9, 56, 59, 1)


def cape(g, w=9):
    g.put((g.z >= 26) & (g.z < 86) & (np.abs(g.u) < w + (86 - g.z) * 0.09) & (g.v >= -13 - (86 - g.z) * 0.03) & (g.v < -8))


def arm(g, s, elbow, hand, r=4.0):
    """ręka od barku (s: −1 prawa, 1 lewa) przez łokieć do dłoni"""
    g.cap((s * 14, 0, 82), elbow, r, r - 0.5); g.cap(elbow, hand, r - 0.4, r - 0.8)


def helm(g):
    g.cap((0, 0, 86), (0, 0, 92), 4.2); g.ell((0, 0.5, 98), (6.6, 7.4, 8.4))


def face(g, z=97):
    """odsłonięta twarz: oczodoły i nos"""
    for s in (-1, 1):
        g.put(((g.u - s * 2.6) ** 2 / 2.4 + (g.z - z - 1) ** 2 / 1.6 <= 1) & (g.v > 4.6), -1)
    g.ell((0, 7.4, z - 1), (1.3, 1.8, 2.6))


def robe(g, u0=15.5, v0=12.5, folds=11, sash=True):
    t = (g.z - 21) / 48
    f = 1 + 0.07 * np.cos(np.arctan2(g.v, g.u) * folds)
    g.put((g.z >= 21) & (g.z < 70) & ((g.u / ((u0 - 5 * t) * f)) ** 2 + (g.v / ((v0 - 4.4 * t) * f)) ** 2 <= 1))
    g.put((g.z >= 21) & (g.z < 24) & (g.m == 0) & ((g.u / u0) ** 2 + (g.v / v0) ** 2 > 0.8) & (np.abs(g.u) < 17) & (np.abs(g.v) < 14), 1)
    g.ell((0, 0, 75), (11.5, 8.4, 15))
    if sash:
        g.put((np.abs(g.z - 63) < 1.6) & (g.m == 0) & (np.abs(g.u) < 13), 1)


def sleeve(g, s, elbow, hand):
    g.cap((s * 11, 0, 84), elbow, 4.4, 4.8); g.cap(elbow, hand, 4.8, 3.6)


def beard(g, z0=70, k=0.23):
    g.put((g.z > z0) & (g.z < 95) & (np.abs(g.u) < 1 + (g.z - z0) * k) & (g.v > 3) & (g.v < 7.5 + (g.z - 66) * 0.06))


# ---------------- wojownicy
def knight(V):
    """rycerz: hełm z wizurą i grzebieniem, miecz ostrzem w dół, tarcza, peleryna"""
    g = V(24, 24, 134); plinth(g); legs(g); skirt(g)
    g.ell((0, 0, 72), (12.5, 8.6, 17)); cape(g)
    for s in (-1, 1):
        g.ell((s * 13.5, 0, 83), (6.8, 6.8, 6))
    arm(g, -1, (-16, 4, 67), (-13, 12, 60)); arm(g, 1, (17, 3, 66), (14, 10, 60)); helm(g)
    g.put((np.abs(g.u) <= 4) & (g.v > 5) & (g.v < 9) & (np.abs(g.z - 99) < 1.3), -1)
    g.put((np.abs(g.u) < 1.2) & (g.v > 5) & (g.v < 9) & (g.z > 90) & (g.z < 99), -1)
    g.put((np.abs(g.u) < 1.8) & (((g.v + 1) / 10) ** 2 + ((g.z - 99) / 13) ** 2 <= 1) & (g.z > 99))
    g.put((np.abs(g.u + 13) < 2.6) & (np.abs(g.v - 14) < 1.3) & (g.z >= 21) & (g.z < 58))
    g.box(-20, -6, 13, 15, 58, 61, 1); g.cap((-13, 14, 61), (-13, 14, 70), 1.7); g.ell((-13, 14, 71), (2.6, 2.6, 2.6), 1)
    sh = (np.abs(g.v - 13) < 2) & (np.abs(g.u - 14) < 8.6 * np.sqrt(np.clip((g.z - 37) / 26, 0, 1))) & (g.z < 72)
    g.put(sh); g.put(sh & (g.v > 13) & ((np.abs(g.u - 14) < 1.3) | (np.abs(g.z - 60) < 1.3)), 1)
    return g


def paladin(V):
    """paladyn: skrzydlaty hełm, obie dłonie na jelcu wielkiego miecza wbitego przed sobą"""
    g = V(24, 24, 134); plinth(g); legs(g, 7); skirt(g)
    g.ell((0, 0, 72), (13, 8.6, 17)); cape(g, 11)
    for s in (-1, 1):
        g.ell((s * 14, 0, 83), (7.4, 7, 6.4)); g.ell((s * 14, 0, 88), (4.5, 4.5, 2.4), 1)
        arm(g, s, (s * 16, 7, 69), (s * 2.5, 15, 71))
    helm(g)
    g.put((np.abs(g.u) <= 4.4) & (g.v > 5) & (g.v < 9) & (np.abs(g.z - 99) < 1.2), -1)
    for s in (-1, 1):                                                   # skrzydła hełmu
        for k in range(3):
            g.cap((s * 6, -1, 98 + k * 2), (s * (14 - k * 2.5), -5, 108 + k * 5), 2, 0.8, 1)
    g.put((np.abs(g.u) < 3.4) & (np.abs(g.v - 16) < 1.5) & (g.z >= 21) & (g.z < 64))     # klinga ze zbroczem
    g.put((np.abs(g.u) < 0.8) & (g.v > 16) & (g.v < 18) & (g.z >= 30) & (g.z < 64), -1)
    g.box(-11, 11, 15, 17, 64, 67, 1); g.cap((0, 16, 67), (0, 16, 80), 1.9); g.ell((0, 16, 81), (3, 3, 3), 1)
    return g


def barbarian(V):
    """barbarzyńca: rogaty hełm, broda, nagi tors z pasem, dwuostrzowy topór na ramieniu"""
    g = V(24, 24, 140); plinth(g); legs(g, 7.5)
    g.put((g.z >= 40) & (g.z < 58) & ((g.u / (14 + 0.8 * np.cos(g.u * 2))) ** 2 + (g.v / 10) ** 2 <= 1) & ((g.z - 40) * 0.8 > 2 * np.cos(g.u * 1.3)))   # futro
    g.box(-12, 12, -9, 9, 55, 59, 1)
    g.ell((0, 0, 73), (14, 9, 16))
    for s in (-1, 1):
        g.ell((s * 5.5, 5.6, 78), (5.8, 4.2, 4.8)); g.ell((s * 15, 0, 82), (6, 6, 6))       # mięśnie piersi, barki
    d = (g.u * 0.72 + (g.z - 72) * 0.7)
    g.put((np.abs(d) < 1.7) & (g.m == 0) & (g.z > 60) & (g.z < 88) & (g.v > 4), 1)          # pas na skos
    arm(g, -1, (-19, 6, 68), (-13, 14, 78), 4.8); arm(g, 1, (20, 2, 67), (16, 7, 56), 4.8)
    g.ell((15.5, 8, 54), (4, 4, 4))
    helm(g); face(g); beard(g, 78, 0.36)
    g.put((np.abs(g.z - 101) < 1.5) & ((g.u / 8) ** 2 + (g.v / 8.8) ** 2 <= 1), 1)
    for s in (-1, 1):
        g.cap((s * 6, 0, 102), (s * 14, 1, 106), 2.8, 2.1); g.cap((s * 14, 1, 106), (s * 16, 1, 117), 2.1, 0.7)
    g.cap((-11, 18, 66), (-18, -8, 108), 1.7)                           # trzonek przez prawe ramię
    c = np.array((-17.2, -5, 103.5))
    for s in (-1, 1):
        q = ((g.u - c[0]) * 0.35 + (g.v - c[1]) * 0.9, g.z - c[2])
        g.put((np.abs((g.u - c[0]) * 0.94 - (g.v - c[1]) * 0.3) < 1.8) & (s * q[0] > 1) & (s * q[0] < 12) & (np.abs(q[1]) < 3 + s * q[0] * 0.85) & (q[0] ** 2 + q[1] ** 2 < 150))
    return g


def spearman(V):
    """strażnik: otwarty hełm z wysoką kitą, włócznia pionowo, wielka okrągła tarcza"""
    g = V(24, 24, 146); plinth(g); legs(g); skirt(g)
    for k in range(-2, 3):
        g.box(k * 5 - 1.6, k * 5 + 1.6, 7, 9, 43, 56)                  # rzemienne pasy spódnicy
    g.ell((0, 0, 72), (12, 8.4, 17)); g.ell((0, 6.5, 78), (4, 3, 4), 1)
    for s in (-1, 1):
        g.ell((s * 13, 0, 83), (6, 6, 5.4))
    arm(g, -1, (-18, 3, 72), (-19, 11, 80)); helm(g); face(g, 96)
    for s in (-1, 1):
        g.box(*sorted((s * 4.6, s * 7)), 1, 8, 88, 99)                 # policzki hełmu
    g.put((np.abs(g.z - 101) < 1.2) & ((g.u / 7.6) ** 2 + (g.v / 8.4) ** 2 <= 1), 1)
    r = ((g.v + 2) / 13) ** 2 + ((g.z - 100) / 19) ** 2
    g.put((np.abs(g.u) < 2.2) & (r <= 1) & (r > 0.28) & (g.z > 98), 1)                      # kita
    g.cap((-19, 12, 21), (-19, 12, 126), 1.6)
    g.put((np.abs(g.v - 12) < 1.5) & (np.abs(g.u + 19) < np.clip((143 - g.z) * 0.34, 0, 4)) & (g.z > 125) & (g.z < 143))
    g.ell((-19, 12, 125), (2.8, 2.8, 2), 1)
    arm(g, 1, (17, 3, 68), (13, 9, 62))
    rr = np.hypot(g.u - 11, g.z - 60)                                   # tarcza
    bulge = 13 + 4 * (1 - np.clip(rr / 16.5, 0, 1) ** 2)
    sh = (rr < 12.9) & (g.v > 11) & (g.v < bulge); sh |= (rr < 16) & (g.v > 11) & (g.v < 14)
    g.put(sh & (g.u < 24)); g.put(sh & (rr > 13.4), 1); g.ell((11, 17, 60), (3.4, 3, 3.4), 1)
    return g


# ---------------- czarodzieje
def wizard(V):
    """czarodziej: spiczasty kapelusz, długa broda, kostur z kulą, zamknięta księga"""
    g = V(24, 24, 146); plinth(g); robe(g)
    g.cap((-11, 0, 84), (-17, 4, 70), 4.4, 4.6); g.cap((-17, 4, 70), (-19, 10, 72), 4.4, 3.8)
    sleeve(g, 1, (15, 4, 70), (8, 12, 68))
    g.box(0, 13, 11, 15, 64, 77, 0); g.box(1, 12, 15, 16, 65, 76, 1); g.box(3, 10, 16, 16, 67, 74, 0)
    g.ell((0, 0.5, 96), (6.2, 6.6, 7.6)); beard(g); g.ell((0, 7, 96), (1.6, 2, 2.4))
    g.put((np.abs(g.z - 101) < 1.3) & (g.u ** 2 + g.v ** 2 < 13.5 ** 2))
    h = (g.z - 101) / 31
    g.put((g.z > 101) & (g.z < 132) & ((g.u + 5 * h ** 2) ** 2 + (g.v + 2 * h ** 2) ** 2 < (8.4 * (1 - h) + 0.8) ** 2))
    g.put((g.z > 102) & (g.z < 105) & (g.m == 0) & (g.u ** 2 + g.v ** 2 > 36) & (g.u ** 2 + g.v ** 2 < 90), 1)
    g.cap((-20, 10, 21), (-20, 10, 112), 1.6); g.ell((-20, 10, 117), (4, 5, 5), 1)
    for s in (-1, 1):
        g.cap((-20, 10, 108), (-20, 10 + s * 5, 114), 1.4); g.cap((-20, 10 + s * 5, 114), (-20, 10 + s * 4, 122), 1.3, 0.8)
    return g


def seer(V):
    """wieszcz: twarz w cieniu głębokiego kaptura, w obu dłoniach wielka kryształowa kula"""
    g = V(24, 24, 126); plinth(g); robe(g, 16.5, 13, 7, False)
    g.put((np.abs(g.u) < 1.6) & (g.v > 4) & (g.z > 24) & (g.z < 60) & (g.m == 0), 1)        # złoty pas materiału z przodu
    for s in (-1, 1):
        sleeve(g, s, (s * 16, 5, 68), (s * 7, 14, 67)); g.cap((s * 15, 5, 67), (s * 12, 8, 54), 4.4, 2)      # szerokie rękawy
    g.ell((0, 14, 74), (7, 7, 7), 1)
    g.put((np.abs(g.z - 67) < 1.5) & (g.u ** 2 + (g.v - 14) ** 2 < 40))
    g.ell((0, -1, 97), (9.6, 9.6, 11)); g.cap((0, -4, 102), (0, -11, 110), 6, 1.2)          # kaptur ze szpicem do tyłu
    g.ell((0, 0, 86), (12.5, 9.4, 5))
    g.put(((g.u / 5.6) ** 2 + ((g.z - 95) / 7.6) ** 2 <= 1) & (g.v > 2), -1); g.ell((0, 0, 94), (4, 4.6, 6))
    return g


def sorceress(V):
    """czarodziejka: długie włosy, diadem, uniesiona dłoń z płomieniem, kostur z półksiężycem w drugiej"""
    g = V(24, 24, 146); plinth(g); robe(g, 16.5, 12, 13)
    g.put((np.abs(g.z - 64) < 7) & ((g.u / 7.6) ** 2 + (g.v / 6.4) ** 2 > 1) & (g.m >= 0), -1)                              # talia
    g.put((np.abs(g.z - 64) < 1.8) & ((g.u / 8.4) ** 2 + (g.v / 7.2) ** 2 <= 1), 1)
    for s in (-1, 1):
        g.ell((s * 4.4, 6, 77), (4.2, 3.4, 4))
    g.cap((-11, 0, 85), (-18, 4, 88), 3.6, 3.4); g.cap((-18, 4, 88), (-18, 8, 104), 3.4, 2.6)                               # prawa w górze
    g.ell((-18, 8, 107), (4.6, 4.6, 2.4))
    for (a, b, t, r) in ((-18, 8, 126, 4.2), (-21, 8, 119, 2.8), (-15, 9, 120, 2.8)):
        g.cap((a, b, 111), (a, b, t), r, 0.5, 1)
    g.cap((11, 0, 85), (17, 3, 72), 3.6, 3.8); g.cap((17, 3, 72), (19, 11, 78), 3.8, 3)
    g.cap((19, 12, 21), (19, 12, 112), 1.5)
    r1, r2 = np.hypot(g.u - 18, g.z - 120), np.hypot(g.u - 18, g.z - 124)
    g.put((np.abs(g.v - 12) < 1.8) & (r1 < 8.5) & (r2 > 6.8) & (g.u < 24), 1)                # półksiężyc
    g.cap((0, 0, 86), (0, 0, 92), 3.2)
    g.put((g.z > 62) & (g.z < 102) & ((g.u / (8.2 + (100 - g.z) * 0.05)) ** 2 + ((g.v + 5) / 5.6) ** 2 <= 1))                  # włosy
    g.ell((0, -0.5, 99), (7.6, 7.2, 8)); g.put((np.abs(g.u) < 5) & (g.v > 3.4) & (g.z > 89) & (g.z < 102), -1)
    g.ell((0, 1, 96), (5.2, 5.6, 6.8)); face(g, 95)
    g.put((np.abs(g.z - 102) < 1.2) & ((g.u / 8) ** 2 + (g.v / 7.8) ** 2 <= 1), 1); g.ell((0, 7, 104), (1.8, 1.6, 2.6), 1)
    return g


def scholar(V):
    """uczony arcymag: łysy, w wysokim kołnierzu, z krótką brodą, czyta wielką otwartą księgę"""
    g = V(24, 24, 122); plinth(g); robe(g, 15, 12, 9)
    for s in (-1, 1):
        g.put((np.abs(g.u - s * 5) < 1.5) & (g.v > 3) & (g.z > 24) & (g.z < 84) & (g.m == 0), 1)                              # złote pasy stuły
        sleeve(g, s, (s * 16, 4, 68), (s * 9, 13, 70))
    g.ell((0, 0, 84), (13.5, 9, 5))
    ring = (g.u / 10.5) ** 2 + ((g.v + 1) / 9.5) ** 2
    g.put((ring <= 1) & (ring > 0.66) & (g.z > 84) & (g.z < 92 + np.clip(-g.v, -3, 8) * 1.1) & (g.v < 5))                     # kołnierz
    g.cap((0, 0, 86), (0, 2, 92), 3.6); g.ell((0, 2, 98), (6.4, 7, 8)); face(g, 97)
    for s in (-1, 1):
        g.ell((s * 6.6, 1.5, 97), (1.3, 2, 2.6)); g.ell((s * 2.7, 8.2, 100.4), (2.2, 1.2, 0.9))                              # uszy, brwi
    g.put((g.z > 83) & (g.z < 94) & (np.abs(g.u) < 2 + (g.z - 83) * 0.34) & (g.v > 3) & (g.v < 10))
    top = 72 + np.abs(g.u) * 0.32 - (g.v - 14) * 0.45                   # księga pochylona do czytającego
    bk = (np.abs(g.u) < 15) & (g.v > 8) & (g.v < 21)
    g.put(bk & (np.abs(g.z - top) < 1.4), 1)
    g.put((np.abs(g.u) < 13.5) & (np.abs(g.u) > 0.8) & (g.v > 9) & (g.v < 20) & (g.z > top) & (g.z < top + 3.4))
    return g


WARRIORS = [knight, paladin, barbarian, spearman]
WIZARDS = [wizard, seer, sorceress, scholar]

if __name__ == '__main__':
    from PIL import Image
    from cathedral import ROOT, Vox
    s = Image.new('RGB', (1000, 760), '#5a5862')
    for j, turn in enumerate((False, True)):
        for i, f in enumerate(WARRIORS + WIZARDS):
            g = f(Vox); a, (ax, ay) = (g.turn() if turn else g).render(i)
            im = Image.fromarray(a); s.paste(im, (62 + i * 125 - ax, 345 + j * 375 - 170 - ay + 0), im)
    s = s.crop((0, 0, 1000, 600)).resize((2000, 1200), 0); s.save(ROOT / 'build_tmp' / 'statues.png')
