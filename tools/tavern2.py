"""Wyposażenie karczmy (wersja 2): większe stoły i osobne krzesła (da się na nich usiąść), hokery przy barze, większy bar
z kuflami, piramidy leżących beczek za barem, regały z butelkami i serami, drewniane schody na piętro, bogatszy kominek
i wyraźniejsze ozdoby ścian. Bryły w izometrii 2:1 (Iso z props2), kontur jak reszta obiektów."""
import numpy as np
from scipy import ndimage as ndi

import pixelkit as K
from props2 import INK, Iso, Px, big, iso_face, mount_head, dragon_painting, shield_swords

WOOD = ('#c08a50', '#9a6230', '#6a3e1c')
WOOD_D = ('#8a5626', '#6a4220', '#3a2414')
SEAT_H = 14                      # wysokość siedziska krzesła (postać 42×63 siada na nim)
STOOL_H = 24                     # siedzisko hokera przy barze
TABLE_L, TABLE_W, TABLE_H = 52, 34, 24     # stół o 30% większy niż dawne 40×26, blat na wysokości 24


def mug(g, u, v, z, handle='u'):
    """kufel z piwem: drewniany korpus z obręczami, bursztynowe piwo, czapa piany, ucho"""
    g.box(u, u + 4, v, v + 4, z, z + 6, '#e8a830', '#9a6230', '#6a3e1c',
          lambda f, a, b: '#4a4a52' if f != 't' and (1 <= b < 1.6 or 4 <= b < 4.6) else None)
    g.box(u + 0.3, u + 3.7, v + 0.3, v + 3.7, z + 6, z + 7.5, '#fffdf4', '#f4ecd8', '#ddd0b4')
    g.dot(u + 1, v + 2, z + 8, '#ffffff')
    if handle == 'u':
        g.box(u + 4, u + 5.2, v + 1.4, v + 2.6, z + 1.5, z + 5, '#7a4a20', '#7a4a20', '#4a2c14')
    else:
        g.box(u + 1.4, u + 2.6, v + 4, v + 5.2, z + 1.5, z + 5, '#7a4a20', '#7a4a20', '#4a2c14')


def tavern_table2(seed):
    """duży stół (52×34, o 30% większy): gruby blat z desek z ciemnymi spoinami, cztery toczone nogi z poprzeczkami;
    na blacie kufle z piwem, talerze z jedzeniem, bochen chleba, dzban i świeca. Krzesła to osobne sprite'y."""
    L, W, Hh = TABLE_L, TABLE_W, TABLE_H
    g = Iso(L + W + 16, 96, W + 8, 50)
    r = np.random.default_rng(seed)
    for (u, v) in ((3, 3), (L - 7, 3), (3, W - 7), (L - 7, W - 7)):
        g.box(u, u + 4, v, v + 4, 0, Hh, *WOOD_D)
        g.box(u - 0.6, u + 4.6, v - 0.6, v + 4.6, 8, 10, '#a06a34', '#7a4a20', '#4a2c14')
    g.box(5, L - 5, W / 2 - 1, W / 2 + 1, 6, 8, '#8a5626', '#6a4220', '#3a2414')          # poprzeczka
    g.box(0, L, 0, W, Hh, Hh + 4, '#c89058', '#9a6230', '#5a3418',
          lambda f, a, b: ('#8a5626' if f == 't' and int(b) % 7 == 0 else '#dca468' if f == 't' and int(b) % 7 == 3
                           else '#7a4a20' if f != 't' and b < 1 else None))
    z = Hh + 4
    # talerze z jedzeniem, chleb
    for _ in range(2):
        u, v = r.uniform(6, L - 16), r.uniform(5, W - 14)
        g.box(u, u + 9, v, v + 9, z, z + 0.8, '#f4ecdc', '#c8c0b0', '#a8a090')
        food = ['#c0603a', '#e8c050', '#8a4a2a', '#7ac040'][int(r.integers(0, 4))]
        g.box(u + 2, u + 7, v + 2, v + 7, z + 0.8, z + 2.6, food, food, '#5a2a14')
        g.dot(u + 3, v + 3, z + 3, '#ffffff')
    u, v = r.uniform(L / 2 - 4, L / 2 + 4), r.uniform(4, 8)
    g.box(u, u + 10, v, v + 5, z, z + 4, '#d89a50', '#b07030', '#7a4a20')                # bochen
    g.box(u + 2, u + 3, v, v + 5, z + 3.5, z + 4.2, '#f0c080', '#f0c080', '#c08a50')
    # dzban i świeca
    u, v = L - 12, W / 2 - 3
    g.box(u, u + 5, v, v + 5, z, z + 10, '#b06a3a', '#d88a50', '#8a4a24')
    g.box(u + 5, u + 6.5, v + 2, v + 3, z + 3, z + 8, '#8a4a24', '#8a4a24', '#5a2a14')
    g.box(8, 10.5, W - 9, W - 6.5, z, z + 6, '#f4ecd8', '#e8e0cc', '#b8b0a0')
    g.dot(9, W - 8, z + 7, '#ffd040'); g.dot(9, W - 8, z + 8, '#ff8a2a')
    # kufle z piwem (4–6)
    for i in range(int(r.integers(4, 7))):
        u, v = r.uniform(3, L - 8), r.uniform(3, W - 8)
        mug(g, u, v, z, 'u' if i % 2 else 'v')
    a = g.p.done()
    return a, g.P(L / 2, W / 2, 0)


def chair2(face):
    """krzesło z oparciem o 30% większe (siedzisko 12×12 na wysokości 14); face – strona, w którą patrzy siedzący
    ('u+', 'u-', 'v+', 'v-'); oparcie po przeciwnej stronie. Kotwica = środek siedziska na ziemi."""
    g = Iso(44, 60, 22, 46)
    s = 6
    for (du, dv) in ((-s, -s), (s - 2, -s), (-s, s - 2), (s - 2, s - 2)):
        g.box(du, du + 2, dv, dv + 2, 0, SEAT_H, *WOOD_D)
    g.box(-s, s, -s, s, SEAT_H, SEAT_H + 2.5, '#c89058', '#9a6230', '#5a3418',
          lambda f, a, b: '#dca468' if f == 't' and int(a + b) % 5 == 0 else None)
    back = dict(**{'u+': (-s, -s + 2, -s, s), 'u-': (s - 2, s, -s, s), 'v+': (-s, s, -s, -s + 2), 'v-': (-s, s, s - 2, s)})[face]
    u0, u1, v0, v1 = back
    g.box(u0, u1, v0, v1, SEAT_H + 2.5, SEAT_H + 20, '#b07840', '#8a5626', '#5a3418',
          lambda f, a, b: '#5a3418' if f != 't' and (int(b) % 6 == 5 or 7 < a < 9 and 4 < b < 15) else None)
    g.box(u0 - 0.3, u1 + 0.3, v0 - 0.3, v1 + 0.3, SEAT_H + 20, SEAT_H + 22, '#d09a5a', '#a06a34', '#6a3e1c')
    return g.p.done(), g.P(0, 0, 0)


def stool():
    """hoker barowy: okrągławe siedzisko na wysokości 24, cztery nogi z podnóżkiem"""
    g = Iso(30, 46, 15, 36)
    for (du, dv) in ((-4, -4), (2.5, -4), (-4, 2.5), (2.5, 2.5)):
        g.box(du, du + 1.5, dv, dv + 1.5, 0, STOOL_H, *WOOD_D)
    g.box(-4.5, 4, -4.5, 4, 8, 9.5, '#9a6230', '#7a4a20', '#4a2c14')                      # podnóżek
    g.box(-5, 4.5, -5, 4.5, STOOL_H, STOOL_H + 2.5, '#c89058', '#9a6230', '#5a3418')
    g.box(-4, 3.5, -4, 3.5, STOOL_H + 2.5, STOOL_H + 3.2, '#a8442a', '#8a3020', '#5a1a10')  # skórzana poducha
    return g.p.done(), g.P(0, 0, 0)


def bar2(L=230, D=26):
    """duży bar wzdłuż v (front od strony +u): blat z wywiniętą krawędzią, panele z ramkami, mosiężna listwa na nogi;
    na blacie rząd kufli z piwem, butelki, ścierka, mała beczułka z kranem"""
    Hh = 34
    g = Iso(L + D + 20, (L + D) // 2 + 70, L + 8, 60)
    g.box(2, D, 0, L, 0, Hh, '#9a6230', '#8a5626', '#6a3e1c',
          lambda f, a, b: ('#4a2c14' if f == 'u' and (int(a) % 26 < 1.2 or b < 2 or b > Hh - 3)
                           else '#b07a40' if f == 'u' and (int(a) % 26 in (3, 4) or 6 <= b < 7)
                           else '#5a3418' if f == 'u' and int(a) % 26 > 22 else None))
    g.box(D, D + 1.2, 0, L, 4, 5.5, '#e8c860', '#c8a040', '#8a6a20')                      # mosiężna listwa
    g.box(-1, D + 3, -2, L + 2, Hh, Hh + 3, '#c89058', '#a06a34', '#5a3418',
          lambda f, a, b: '#8a5626' if f == 't' and int(a) % 9 == 0 else '#dca468' if f == 't' and int(b) % 9 == 4 else None)
    z = Hh + 3
    r = np.random.default_rng(55)
    for i, v in enumerate(range(10, L - 30, 17)):
        mug(g, r.uniform(8, D - 6), v + r.uniform(-2, 2), z, 'u' if i % 2 else 'v')
    for v in (L - 62, L - 56):                                                         # butelki
        c = ['#2a6a3a', '#6a3a1a'][(v // 6) % 2]
        g.box(6, 9, v, v + 3, z, z + 10, c, c, '#1a2a1a'); g.box(7, 8, v + 1, v + 2, z + 10, z + 14, c, c, '#1a2a1a')
        g.dot(7.5, v + 1.5, z + 15, '#c8a070')
    g.box(10, 20, L - 44, L - 36, z, z + 1, '#e8e0cc', '#c8c0b0', '#a8a090')            # ścierka
    # beczułka z kranem na końcu baru (leży wzdłuż u)
    barrel_lying(g, 4, L - 24, z, 7, 16)
    g.box(20, 23, L - 18, L - 16, z + 4, z + 6, '#c8a040', '#a08030', '#6a5020')
    g.box(22, 23, L - 18, L - 16, z + 1, z + 4, '#c8a040', '#a08030', '#6a5020')
    return g.p.done(), g.P(D / 2, L / 2, 0)


def barrel_lying(g, u0, cv, z0, r, L):
    """beczka leżąca wzdłuż u (dno widoczne od strony +u): klepki z brzuścem, żelazne obręcze, dno z pierścieniami i czopem"""
    cz = z0 + r
    for u in np.arange(0, L + 1e-6, 0.5):
        bul = r * (0.84 + 0.16 * np.sin(np.pi * u / L))
        hoop = min(abs(u - 2.5), abs(u - L + 2.5), abs(u - L / 2 + 3), abs(u - L / 2 - 3)) < 0.9
        for ang in np.arange(0, 2 * np.pi, 0.5 / max(bul, 1)):
            v_, z_ = cv + bul * np.cos(ang), cz + bul * np.sin(ang)
            light = 0.5 + 0.5 * np.sin(ang) - 0.25 * np.cos(ang)              # światło z lewej-góry
            stave = int((ang / (2 * np.pi)) * 18) % 2
            if hoop:
                c = ['#2a2830', '#4a4652', '#6a6672', '#8a8692'][min(3, int(light * 3.9))]
            else:
                c = [['#5a3418', '#7a4a20', '#9a6230', '#b07a40'], ['#4a2c14', '#6a4220', '#8a5626', '#a06a34']][stave][min(3, int(light * 3.9))]
            g.dot(u0 + u, v_, z_, c)
    ue = u0 + L
    rr = r * 0.84
    for v_ in np.arange(-rr, rr + 1e-6, 0.5):
        for z_ in np.arange(-rr, rr + 1e-6, 0.5):
            d = np.hypot(v_, z_)
            if d > rr:
                continue
            c = '#2a2830' if d > rr - 1 else '#c08a50' if d > rr - 2.2 else ('#a06a34' if int(v_ + 20) % 4 == 0 else '#b88048')
            if d < 1.4:
                c = '#4a2c14'
            g.dot(ue, cv + v_, cz + z_, c, 0.4)


def barrel_stack(nb=5, rows=3, r=9, L=24, seed=0):
    """piramida leżących beczek na drewnianym legarze: nb beczek w dolnym rzędzie, każdy wyższy o jedną mniej"""
    V = nb * (2 * r + 1) + 2
    top = 3 + r + (rows - 1) * r * 1.75 + r
    g = Iso(V + L + 20, int(V + L) // 2 + int(top) + 16, V + 8, int(top) + 8)
    g.box(1, L - 1, 0, V, 0, 3, '#6a4220', '#5a3418', '#3a2414')                       # legary
    for k in range(rows):
        for i in range(nb - k):
            cv = 1 + r + (2 * r + 1) * i + k * (r + 0.5)
            barrel_lying(g, 0, cv, 3 + k * r * 1.75, r, L)
    return g.p.done(), g.P(L / 2, V / 2, 0)


def barstep(L=78, D=26, Hh=10):
    """podest z desek za barem (krasnolud-karczmarz stoi wyżej): rama z belek, deski w poprzek, stopień z boku"""
    g = Iso(L + D + 30, (L + D) // 2 + Hh + 30, (L + D) // 2 + 8, (L + D) // 4 + Hh + 6)
    g.box(-D / 2, D / 2, -L / 2, L / 2, 0, Hh, '#9a6230', '#7a4a20', '#4a2c14',
          lambda f, a, b: '#5a3418' if (f == 't' and int(b + 80) % 7 < 1) or (f != 't' and b < 2) else None)
    g.box(D / 2, D / 2 + 7, -12, 12, 0, Hh / 2, '#8a5626', '#6a3e1c', '#4a2c14')
    return g.p.done(), g.P(0, 0, 0)


def shelf_rack(seed, W=64):
    """regał przy tylnej ścianie (wzdłuż u, plecy przy v = 0): 4 półki z butelkami (zielone, brązowe, czerwone wino),
    krążki sera (jeden nadkrojony), gliniane dzbany i słoje; boki i wieniec z ciemnego drewna"""
    D, Hh = 13, 92
    g = Iso(W + D + 14, (W + D) // 2 + Hh + 14, D + 6, Hh + 8)
    r = np.random.default_rng(seed)
    g.box(0, W, 0, 1.5, 0, Hh, '#5a3418', '#5a3418', '#3a2414')                       # plecy
    for u0 in (0, W - 2.5):
        g.box(u0, u0 + 2.5, 0, D, 0, Hh, '#8a5626', '#7a4a20', '#4a2c14')
    shelves = [3, 26, 49, 72]
    for z in shelves + [Hh - 2.5]:
        g.box(2.5, W - 2.5, 1.5, D, z - 2.5, z, '#b07a40', '#9a6230', '#5a3418')
    for si, z in enumerate(shelves):
        kind = ['cheese', 'bottles', 'jars', 'bottles'][si]
        u = 4.0
        while u < W - 8:
            if kind == 'cheese':
                rad = r.uniform(4.2, 5.2)
                cut = r.random() < 0.35
                for zz in np.arange(z, z + 5, 0.5):
                    for ang in np.arange(0, 2 * np.pi, 0.12):
                        if cut and 0 < ang < 1.2:
                            continue
                        for rr in (rad, rad - 1) if zz < z + 4.6 else np.arange(0, rad, 0.6):
                            cu, cv = u + rad + rr * np.cos(ang), D / 2 + rr * np.sin(ang) * 0.9
                            rind = rr >= rad - 0.6 or zz >= z + 4.6
                            g.dot(cu, cv, zz, ('#f0c040' if zz >= z + 4.6 else '#e8a030') if rind else '#f8e080')
                    if cut:
                        for rr in np.arange(0, rad, 0.5):
                            for ang in (0.0, 1.2):
                                g.dot(u + rad + rr * np.cos(ang), D / 2 + rr * np.sin(ang) * 0.9, zz, '#fae890', 0.2)
                u += 2 * rad + 2
            elif kind == 'bottles':
                c = ['#2a7a3a', '#7a4a1a', '#8a1a2a', '#5a8a9a'][int(r.integers(0, 4))]
                hl = K.hexs([c])[0]
                light = '#%02x%02x%02x' % tuple(int(min(255, x * 1.6)) for x in hl)
                g.box(u, u + 3, D / 2 - 1.5, D / 2 + 1.5, z, z + 11, c, c, '#1a1a1a', lambda f, a, b: light if f == 'v' and a < 0.8 else None)
                g.box(u + 1, u + 2, D / 2 - 0.5, D / 2 + 0.5, z + 11, z + 16, c, c, '#1a1a1a')
                g.dot(u + 1.5, D / 2, z + 17, '#c8a070')
                if r.random() < 0.5:
                    g.box(u + 0.2, u + 2.8, D / 2 + 1.5, D / 2 + 1.7, z + 3, z + 7, '#f4ecd8', '#f4ecd8', '#c8c0b0')   # etykieta
                u += 4.5
            else:
                cc = ['#b06a3a', '#8a7a6a', '#c8a070'][int(r.integers(0, 3))]
                g.box(u, u + 6, D / 2 - 3, D / 2 + 3, z, z + 9, cc, cc, '#5a3418')
                g.box(u + 1, u + 5, D / 2 - 2, D / 2 + 2, z + 9, z + 11, '#e8dcc0', '#d8ccb0', '#a89878')
                u += 8
    return g.p.done(), g.P(W / 2, D / 2, 0)


def stairs(n=14, run=6, rise=8, Wd=26):
    """drewniane schody wzdłuż tylnej ściany (v = 0), w górę ku +u: pełne stopnie z deskami, policzek od strony +v,
    balustrada z tralkami i poręczą; u góry podest z drzwiami na piętro"""
    top = n * rise
    Lp = 26
    Lt = n * run + Lp
    g = Iso(Lt + Wd + 24, (Lt + Wd) // 2 + top + 64, Wd + 10, top + 56)
    for k in range(n):
        u0 = k * run
        g.box(u0, u0 + run, 0, Wd, 0, (k + 1) * rise, '#b07a40', '#8a5626', '#5a3418',
              lambda f, a, b, k=k: ('#4a2c14' if f == 'v' and b > (k + 1) * rise - 1.2
                                    else '#7a4a20' if f == 'v' and int(b) % 8 == 0 else '#d09a5a' if f == 't' and a < 1 else None))
    u0 = n * run
    g.box(u0, u0 + Lp, 0, Wd, 0, top, '#b07a40', '#8a5626', '#5a3418',
          lambda f, a, b: '#7a4a20' if f != 't' and int(b) % 8 == 0 else None)
    # drzwi na piętro w tylnej ścianie (na podeście)
    g.box(u0 + 5, u0 + 20, 0, 1.5, top, top + 34, '#6a3e1c', '#6a3e1c', '#4a2c14',
          lambda f, a, b: '#3a2414' if f == 'v' and (a < 1 or a > 14 or b > 33) else '#8a5626' if f == 'v' and int(a) % 4 == 0 else None)
    g.dot(u0 + 17, 2, top + 16, '#e8c860')
    # balustrada: tralki co 2 stopnie i poręcz
    for k in range(0, n + 4, 2):
        u = min(k * run + 2, u0 + Lp - 2)
        zb = min(k + 1, n) * rise
        g.box(u, u + 1.6, Wd - 2, Wd - 0.4, zb, zb + 22, '#8a5626', '#7a4a20', '#4a2c14')
    for t in np.arange(0, u0 + Lp, 0.5):
        zb = min(t / run * rise + rise, top) + 22
        g.box(t, t + 0.6, Wd - 2.4, Wd, zb, zb + 2, '#c08a50', '#a06a34', '#6a3e1c')
    return g.p.done(), g.P(Lt / 2, Wd / 2, 0)


def logpile():
    """stos polan przy kominku: kilka warstw okrągłych polan (czoła widoczne od +u)"""
    g = Iso(48, 44, 26, 30)
    for row in range(3):
        for i in range(4 - row):
            cv = 3 + i * 5 + row * 2.5
            cz = 2.5 + row * 4.3
            for u in np.arange(0, 16, 0.5):
                for ang in np.arange(0, 2 * np.pi, 0.25):
                    g.dot(u, cv + 2.5 * np.cos(ang), cz + 2.5 * np.sin(ang), '#6a4220' if np.sin(ang) < 0 else '#8a5626')
            for vv in np.arange(-2.5, 2.6, 0.5):
                for zz in np.arange(-2.5, 2.6, 0.5):
                    d = np.hypot(vv, zz)
                    if d <= 2.5:
                        g.dot(16, cv + vv, cz + zz, '#e8c890' if d < 1.2 else '#c8a070' if d < 2 else '#7a4a20', 0.4)
    return g.p.done(), g.P(8, 10, 0)


def hearth2(frame):
    """kominek z wieloma detalami (124×150, płaski front – iso_face): kamienna obudowa z ciosami i zwężającym się okapem
    komina, rzeźbione wsporniki i rozety, herb nad łukiem, gzyms z talerzami, świecznikami, butelkami, rogiem i dzbanem,
    pęki ziół i kiełbasy pod gzymsem, łuk z klińcami i zwornikiem, osmalona cegła wnętrza z blaskiem, ruszt z koziołkami,
    polana, kocioł na żurawiu, pogrzebacz, szczypce i łopatka, kamienna płyta przed paleniskiem; ogień w 3 klatkach"""
    W, H = 124, 150
    p = Px(W, H)
    r = np.random.default_rng(3)
    # obudowa: dolna szeroka część + okap komina zwężający się ku górze
    def stones(x0, x1, y0, y1):
        y = y0
        while y < y1:
            hh = int(r.integers(6, 10)); x = x0 - int(r.integers(0, 10))
            while x < x1:
                ww = int(r.integers(10, 19))
                c = ['#8a8692', '#7e7a88', '#948f9c', '#76727e', '#86828e'][int(r.integers(0, 5))]
                xa, xb = max(x + 1, x0), min(x + ww, x1)
                if xb > xa:
                    p.put(xa, y + 1, xb, min(y + hh, y1), c); p.put(xa, y + 1, xb, y + 2, '#aaa6b2')
                    p.put(xb - 1, y + 1, xb, min(y + hh, y1), '#5a5662'); p.put(xa, min(y + hh, y1) - 1, xb, min(y + hh, y1), '#626070')
                    if r.random() < 0.25:                                   # pęknięcia i mech
                        cx_ = int(r.integers(xa, xb)); p.px(cx_, y + 3, '#4a4652'); p.px(cx_ + 1, y + 4, '#4a4652')
                x += ww
            y += hh
    p.put(0, 0, W, H, '#5a5662')
    for y in range(0, 52):                                                   # okap komina (trapez)
        inset = int(22 - y * 0.25)
        p.put(inset, y, W - inset, y + 1, '#6a6672')
    stones(10, W - 10, 0, 52)
    for y in range(0, 52):                                                   # tło po bokach okapu – przezroczyste
        inset = int(22 - y * 0.25)
        p.a[y, :inset, 3] = 0; p.a[y, W - inset:, 3] = 0
    stones(0, W, 52, H)
    # sadza nad łukiem i ciepły blask ognia na kamieniach
    yy, xx = np.mgrid[0:H, 0:W]
    cx = W / 2
    soot = np.clip(1 - np.hypot((xx - cx) / 26, (yy - 66) / 30), 0, 1) * (yy < 92)
    glow = np.clip(1 - np.hypot((xx - cx) / 60, (yy - 128) / 40), 0, 1)
    rgb = p.a[..., :3].astype(np.float32)
    rgb *= (1 - 0.45 * soot)[..., None]
    rgb += (glow * 60)[..., None] * np.array([1.0, 0.45, 0.1])
    p.a[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    # herb nad łukiem: tarcza z lwem, skrzyżowane miecze
    p.line(cx - 16, 20, cx + 16, 44, '#c8ccd8'); p.line(cx + 16, 20, cx - 16, 44, '#c8ccd8')
    p.put(cx - 1, 18, cx + 1, 22, '#8a6a20'); p.put(cx - 1, 42, cx + 1, 46, '#8a6a20')
    for y in range(22, 42):
        w = 9 if y < 34 else int(9 - (y - 34) * 1.1)
        p.put(cx - w, y, cx + w, y + 1, '#2a4a9a' if y > 23 else '#e8c860')
        p.px(cx - w, y, '#e8c860'); p.px(cx + w - 1, y, '#e8c860')
    p.put(cx - 3, 27, cx + 3, 35, '#e8c860'); p.put(cx - 1, 25, cx + 2, 28, '#e8c860'); p.px(cx + 3, 33, '#e8c860')
    # gzyms na rzeźbionych wspornikach z rozetami
    p.put(0, 52, W, 59, '#5a3418'); p.put(0, 52, W, 53, '#c08a50'); p.put(0, 58, W, 59, '#3a2414')
    for x in range(2, W, 6):
        p.px(x, 55, '#7a4a20')
    for x in (4, W - 14):
        p.put(x, 59, x + 10, 72, '#7a7684'); p.put(x, 59, x + 2, 72, '#9a96a4'); p.put(x + 8, 59, x + 10, 72, '#56525e')
        p.put(x + 3, 62, x + 7, 66, '#aaa6b2'); p.px(x + 4, 63, '#5a5662'); p.px(x + 5, 64, '#5a5662')
    # na gzymsie: świeczniki, talerze, butelki, róg, dzban, klepsydra
    for x in (10, W - 14):
        p.put(x - 2, 49, x + 6, 52, '#c8a040'); p.put(x + 1, 36, x + 3, 49, '#c8a040')
        p.put(x, 30, x + 4, 37, '#f4ecd8'); p.px(x + 1, 27, '#ffd040'); p.px(x + 2, 26, '#ff8a2a'); p.px(x + 2, 28, '#fff0a0')
    for x, c in ((24, '#e8e0d0'), (36, '#d8ccb8')):                       # talerze oparte o ścianę
        for y in range(38, 52):
            w = int(np.sqrt(max(0, 36 - (y - 45) ** 2)))
            p.put(x - w, y, x + w, y + 1, c)
        p.put(x - 3, 42, x + 3, 48, '#b8a888'); p.px(x - 1, 43, '#3a6aa8'); p.px(x + 1, 45, '#3a6aa8')
    for x, c in ((W - 36, '#2a6a3a'), (W - 31, '#7a2a1a'), (W - 26, '#6a4a1a')):
        p.put(x, 40, x + 4, 52, c); p.put(x + 1, 36, x + 3, 40, c); p.put(x + 1, 35, x + 3, 36, '#c8a070'); p.px(x, 42, '#ffffff')
    p.line(W - 52, 50, W - 42, 43, '#e8dcc0'); p.line(W - 52, 51, W - 42, 44, '#c8b8a0'); p.line(W - 42, 43, W - 40, 39, '#5a4a3a')
    # zioła i kiełbasy pod gzymsem
    for x in (22, 30, W - 34, W - 26):
        p.line(x, 59, x, 64, '#4a3a2a')
        for k in range(5):
            p.px(x - 2 + k, 65 + (k % 2), '#5a8a3a'); p.px(x - 1 + k % 3, 67 + k % 2, '#7aa84a')
    for x in (44, 50, W - 52, W - 46):
        p.line(x, 59, x, 62, '#4a3a2a'); p.put(x - 1, 62, x + 2, 72, '#9a3a2a'); p.put(x - 1, 62, x, 72, '#c85a3a')
    # łuk paleniska z klińcami i zwornikiem
    ox0, ox1, top = 20, W - 20, 86
    rx = (ox1 - ox0) / 2
    for y in range(top - 14, H):
        for x in range(ox0 - 8, ox1 + 8):
            ro = rx + 8
            ins = abs(x - cx) <= ro and (y >= top or ((x - cx) / ro) ** 2 + ((y - top) / 16) ** 2 <= 1)
            if ins:
                ang = np.arctan2(y - top, x - cx)
                seg = int((ang + np.pi) / (np.pi / 9))
                p.px(x, y, '#b8b4c0' if seg % 2 else '#a29eac')
                if y < top and abs(((ang + np.pi) / (np.pi / 9)) % 1) < 0.08:
                    p.px(x, y, '#5a5662')
    p.put(cx - 5, top - 18, cx + 6, top - 5, '#c8c4d0'); p.put(cx - 4, top - 17, cx + 5, top - 16, '#e0dce8')
    p.put(cx - 5, top - 6, cx + 6, top - 5, '#6a6672')
    # osmalone wnętrze z cegły z blaskiem ognia
    for y in range(top - 6, H - 4):
        for x in range(ox0, ox1):
            if abs(x - cx) < rx and (y >= top + 2 or ((x - cx) / rx) ** 2 + ((y - top - 2) / 10) ** 2 <= 1):
                brick = (y % 5 == 0) or ((x + (y // 5) * 4) % 10 == 0)
                dep = (y - top) / (H - top)
                hot = np.exp(-((x - cx) / 22) ** 2) * dep
                base = (38 + int(40 * hot), 20 + int(16 * hot), 16 + int(4 * hot))
                p.a[y, x, :3] = tuple(int(v * (0.65 if brick else 1.0)) for v in base); p.a[y, x, 3] = 255
    # żuraw z kotłem
    p.put(ox0 + 4, top + 4, ox0 + 6, H - 8, '#2a2830')
    p.put(ox0 + 4, top + 4, cx + 2, top + 6, '#3a3640')
    p.line(cx, top + 6, cx, top + 20, '#3a3640')
    for y in range(top + 20, top + 36):
        w = 11 - abs(y - (top + 27)) * 0.5
        p.put(cx - w, y, cx + w, y + 1, '#2a2830' if y > top + 23 else '#4a4652')
        p.px(cx - w, y, '#5a5662')
    p.put(cx - 11, top + 20, cx + 11, top + 22, '#5a5662'); p.px(cx - 7, top + 25, '#7a7684'); p.px(cx - 6, top + 24, '#8a8692')
    for k in range(3):                                                   # para z kotła
        p.px(cx - 3 + k * 3, top + 16 - k, '#c8c4d0')
    # ruszt i koziołki, polana
    for x in (ox0 + 10, ox1 - 13):
        p.put(x, H - 18, x + 3, H - 5, '#2a2830'); p.put(x - 1, H - 19, x + 4, H - 17, '#4a4652'); p.px(x + 1, H - 20, '#8a8692')
    for x in range(ox0 + 8, ox1 - 8, 4):
        p.put(x, H - 9, x + 1, H - 6, '#3a3640')
    p.put(ox0 + 8, H - 13, ox1 - 8, H - 9, '#6a4220'); p.put(ox0 + 8, H - 13, ox1 - 8, H - 12, '#8a5626')
    p.put(ox0 + 14, H - 17, ox1 - 16, H - 13, '#5a3418'); p.put(ox0 + 14, H - 17, ox1 - 16, H - 16, '#7a4a24')
    p.put(ox0 + 10, H - 13, ox0 + 13, H - 9, '#e8c890'); p.put(ox1 - 11, H - 13, ox1 - 8, H - 9, '#e8c890')
    # żar
    for x in range(ox0 + 4, ox1 - 4):
        if (x * 7 + frame * 3) % 5 < 3:
            p.px(x, H - 6, ['#ff6a1a', '#ffb030', '#c03a10'][(x + frame) % 3])
    p.put(ox0 + 4, H - 5, ox1 - 4, H - 3, '#3a1a10')
    # ogień
    fr = np.random.default_rng(frame * 11 + 5)
    for layer, c in enumerate(['#c8300a', '#ff6a1a', '#ffb030', '#fff0a0']):
        for i in range(18 - layer * 4):
            x = int(ox0 + 12 + fr.integers(0, ox1 - ox0 - 24))
            h = int((32 - layer * 7) + fr.integers(-4, 7))
            w = 5 - layer // 2
            for k in range(h):
                ww = max(1, int(w * (1 - k / h)))
                sway = int(round(np.sin(k * 0.35 + frame * 2 + i) * 1.6 * k / h))
                p.put(x + sway - ww // 2, H - 15 - k, x + sway + (ww + 1) // 2, H - 14 - k, c)
    for i in range(9):
        x = int(ox0 + 14 + fr.integers(0, ox1 - ox0 - 28)); y = int(top + 4 + fr.integers(0, 26))
        p.px(x, y, '#ffd060')
    # narzędzia przy palenisku: pogrzebacz, szczypce, łopatka na stojaku
    sx = W - 9
    p.put(sx, H - 40, sx + 1, H - 2, '#3a3640'); p.put(sx - 3, H - 3, sx + 4, H - 1, '#2a2830')
    p.put(sx - 4, H - 40, sx + 5, H - 38, '#4a4652')
    for k, x in enumerate((sx - 3, sx + 1, sx + 4)):
        p.line(x, H - 38, x, H - 14, '#5a5662'); p.px(x, H - 39, '#c8a040')
    p.put(sx - 5, H - 14, sx - 1, H - 10, '#4a4652'); p.line(sx + 4, H - 14, sx + 5, H - 10, '#4a4652')
    # płyta przed paleniskiem
    p.put(ox0 - 10, H - 3, ox1 + 10, H, '#9a96a4'); p.put(ox0 - 10, H - 3, ox1 + 10, H - 2, '#bab6c4')
    return p.done(), (W // 2, H - 1)


def vivid(sprite_anchor, contrast=1.3, sat=1.35, scale=True):
    """wyraźniejsza ozdoba ściany: mocniejszy kontrast i nasycenie (kontur zostaje)"""
    a, anc = sprite_anchor
    a = a.copy()
    rgb = a[..., :3].astype(np.float32)
    m = rgb.mean(-1, keepdims=True)
    rgb = m + (rgb - m) * sat
    rgb = 128 + (rgb - 128) * contrast
    al = a[..., 3] > 0
    ink = np.all(a[..., :3] == np.array(INK, np.uint8), -1)
    a[..., :3] = np.where((al & ~ink)[..., None], np.clip(rgb, 0, 255), a[..., :3]).astype(np.uint8)
    return a, anc


def framed_painting(k):
    """duży obraz w złotej ramie (52×40): smok nad górami / statek na wzburzonym morzu / zamek o zachodzie"""
    W, H = 52, 40
    p = Px(W, H)
    p.put(0, 0, W, H, '#8a6a20')
    p.put(1, 1, W - 1, H - 1, '#e8c860'); p.put(2, 2, W - 2, H - 2, '#b08a30'); p.put(3, 3, W - 3, H - 3, '#f0d878')
    for x in range(4, W - 4, 4):
        p.px(x, 1, '#fff0a8'); p.px(x, H - 2, '#8a6a20')
    p.put(4, 4, W - 4, H - 4, '#3a2a1a')
    x0, y0, x1, y1 = 5, 5, W - 5, H - 5
    sky = [('#3a5a9a', '#7a9ad8', '#e8b060'), ('#2a3a5a', '#4a6a8a', '#8aa8c8'), ('#5a2a4a', '#c85a3a', '#f8c060')][k % 3]
    for y in range(y0, y1):
        t = (y - y0) / (y1 - y0)
        c = sky[0] if t < 0.35 else sky[1] if t < 0.7 else sky[2]
        p.put(x0, y, x1, y + 1, c)
    if k % 3 == 0:                                                       # smok nad górami
        for x in range(x0, x1):
            h = int(8 + 5 * np.sin(x * 0.35) + 3 * np.sin(x * 0.9))
            p.put(x, y1 - h, x + 1, y1, '#4a4a5a'); p.px(x, y1 - h, '#e8e8f0')
        p.put(20, 12, 32, 16, '#c8301a'); p.put(30, 10, 35, 13, '#c8301a'); p.px(35, 10, '#ffd040')
        p.line(22, 12, 15, 7, '#a82010'); p.line(15, 7, 26, 12, '#a82010'); p.line(26, 12, 31, 6, '#a82010'); p.line(31, 6, 30, 12, '#a82010')
        p.line(20, 15, 14, 18, '#c8301a')
        p.line(36, 11, 42, 10, '#ffb030'); p.line(36, 12, 43, 13, '#ff6a1a')
    elif k % 3 == 1:                                                     # statek na morzu
        for y in range(y1 - 11, y1):
            for x in range(x0, x1):
                if (x + y * 3) % 7 < 2:
                    p.px(x, y, '#e8f0f8')
                else:
                    p.px(x, y, '#1a3a6a' if y > y1 - 6 else '#2a5a8a')
        p.put(18, y1 - 15, 36, y1 - 11, '#5a3418'); p.put(20, y1 - 16, 34, y1 - 15, '#7a4a20')
        p.put(26, 8, 27, y1 - 15, '#3a2414')
        p.put(20, 10, 26, 22, '#f4ecd8'); p.put(27, 12, 33, 22, '#e8dcc0'); p.put(26, 7, 30, 9, '#c8301a')
    else:                                                                # zamek o zachodzie
        p.put(x0, y1 - 6, x1, y1, '#2a3a1a')
        p.put(16, 14, 36, y1 - 6, '#3a2a3a')
        for x in (16, 32):
            p.put(x, 10, x + 5, y1 - 6, '#2a1a2a')
            for b in range(0, 5, 2):
                p.put(x + b, 8, x + b + 1, 10, '#2a1a2a')
        p.put(24, 22, 28, y1 - 6, '#1a0a1a')
        for (x, y) in ((19, 18), (34, 15), (25, 17)):
            p.px(x, y, '#ffd060')
        p.put(40, 9, 44, 13, '#fff0a0')
    return p.done(), (W // 2, H - 1)


def wall_decor():
    """sprite'y ozdób ścian: większe i wyraźniejsze (Scale2x + kontrast): głowy, obrazy w złotych ramach, tarcze z mieczami"""
    spr = {}
    for k in range(3):
        for along in ('u', 'v'):
            spr[f'head{k}_{along}'] = iso_face(*vivid(big(mount_head)(k)), along=along, depth=3)
            spr[f'painting{k}_{along}'] = iso_face(*vivid(big(framed_painting)(k), 1.1, 1.15), along=along, depth=3)
    for k in range(2):
        for along in ('u', 'v'):
            spr[f'shieldsw{k}_{along}'] = iso_face(*vivid(big(shield_swords)(k)), along=along, depth=3)
    return spr


def all_sprites():
    """wszystkie sprite'y wyposażenia karczmy (nazwa → (RGBA, kotwica))"""
    spr = {}
    for k in range(3):
        spr[f'ttable2_{k}'] = tavern_table2(k)
    for f in ('u+', 'u-', 'v+', 'v-'):
        spr[f'chair_{f[0]}{"p" if f[1] == "+" else "m"}'] = chair2(f)
    spr['stool'] = stool()
    spr['bar2'] = bar2()
    spr['barrels5'] = barrel_stack(5, 3)
    spr['barrels4'] = barrel_stack(4, 3, seed=1)
    spr['barrels3'] = barrel_stack(4, 2, seed=2)
    spr['barrels3b'] = barrel_stack(4, 2, seed=3)
    spr['barstep'] = barstep()
    for k in range(2):
        spr[f'rack{k}'] = shelf_rack(20 + k)
    spr['stairs'] = stairs()
    spr['logpile'] = logpile()
    for k in range(3):
        spr[f'fire2_{k}'] = iso_face(*hearth2(k), along='u', depth=12)
    spr.update(wall_decor())
    return spr
