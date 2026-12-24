"""Wnętrza czterech sklepów Tornemii – każdy ma własny układ, ladę, posadzkę, regały i towar:
  weapons   – zbrojownia: ciemne deski, prosta lada w głębi, regały z ostrzami, beczki włóczni, koło szlifierskie
  armour    – chłodny kamień, lada z lewej wzdłuż ściany, szpaler manekinów po prawej
  jewels    – marmur i fiolet, lada w podkowę pośrodku tylnej ściany, dwa rzędy szklanych gablot
  alchemist – zielone płytki, narożna lada w kształcie L, kocioł pośrodku, zioła
Pochodnie w każdym sklepie wiszą na tej samej wysokości i w równych odstępach. Potok wnętrza: tornemia_inn.room()."""
import numpy as np

import pixelkit as K
from tornemia_inn import BASE, BRASS, MAHO, OAK, _edge, counter_top, marble, panels, room, tone

U, V, WALL, HI = 352, 304, 164, 190
TORCH_H, LADA = 120, 28
STEEL = K.hexs(['#23242c', '#3a3c48', '#565a68', '#747a8a', '#969cac', '#bcc2d0', '#e0e4ec'])
PLUM = K.hexs(['#200c28', '#381644', '#522462', '#6e3682', '#8c4ea2', '#ac70c0', '#d0a0dc'])
MOSS = K.hexs(['#161e16', '#26341f', '#3a4e2c', '#54693c', '#728a52', '#94a870', '#bccc98'])


def tiles(pal_a, pal_b, size, veins=False, seed=0):
    """posadzka z płytek w dwóch paletach (szachownica albo jedna barwa)"""
    A, B = K.hexs(pal_a), K.hexs(pal_b)

    def f(img, kind, H, pu, pv, pl, ql, area):
        ys, xs = np.nonzero((kind >= 0) & (H[ql, pl] == BASE) & (pu >= area[0]) & (pu < area[1]) & (pv >= area[2]) & (pv < area[3]))
        u, v = pu[ys, xs].astype(np.int64), pv[ys, xs].astype(np.int64)
        tu, tv = u // size, v // size
        i = np.clip(np.floor(1.3 + 1.6 * K.hsh(tu.astype(np.float32), tv.astype(np.float32), 41 + seed) + 0.9 * K.vnoise(u.astype(np.float32), v.astype(np.float32), 9, 42) + K.BAYER[ys % 4, xs % 4]), 0, 4).astype(int)
        c = np.where(((tu + tv) % 2 == 0)[:, None], A[i], B[i])
        if veins:
            c = np.where((np.abs(K.vnoise(u.astype(np.float32), v.astype(np.float32), 21, 9) - 0.5) < 0.014)[:, None], c * 0.85, c)
        g = (u % size == 0) | (v % size == 0)
        img[ys, xs] = np.where(g[:, None], np.minimum(A[0], B[0]) * 0.8, c)
    return f


def boards(img, kind, H, pu, pv, pl, ql, area):
    """podłoga z szerokich ciemnych desek wzdłuż v"""
    ys, xs = np.nonzero((kind >= 0) & (H[ql, pl] == BASE) & (pu >= area[0]) & (pu < area[1]) & (pv >= area[2]) & (pv < area[3]))
    u, v = pu[ys, xs].astype(np.float32), pv[ys, xs].astype(np.float32)
    n = np.floor(u / 16)
    e = np.floor((v + 47 * (n % 3)) / 112)
    i = 1.7 + 1.5 * K.hsh(n, e, 51) + 0.9 * (K.vnoise(u, v / 12, 3, 52) - 0.4) + K.BAYER[ys % 4, xs % 4] - 1.6 * ((u % 16 < 1) | ((v + 47 * (n % 3)) % 112 < 1))
    nail = ((u % 16 - 3) ** 2 < 1.2) & (np.abs((v + 47 * (n % 3)) % 112 - 4) < 0.8)
    img[ys, xs] = np.where(nail[:, None], np.array([40, 30, 28.]), tone(OAK, i))


# lady: prostokąty (u0, u1, v0, v1); p – paleta, t – okucia
SHOPS = {
    'weapons': dict(title='The Crossed Blades', bars=[(84, 268, 84, 106)], pal=MAHO, floor=boards, tint=(1.0, 0.90, 0.78), npc=(176, 58), rug=[(96, 256, 150, 250, (112, 30, 34))]),
    'armour': dict(title="The King's Mail", bars=[(88, 110, 64, 236)], pal=STEEL, floor=tiles(['#4a5060', '#5e6476', '#727a8c', '#8890a2', '#a0a8b8'], ['#5a5e68', '#70747e', '#868a94', '#9ca0a8', '#b2b6bc'], 26), tint=(0.92, 0.96, 1.04), npc=(56, 150), rug=[(150, 230, 40, 276, (30, 58, 122))]),
    'jewels': dict(title='The Silver Thread', bars=[(120, 140, 40, 118), (212, 232, 40, 118), (120, 232, 98, 118)], pal=PLUM, floor=tiles(['#b0a498', '#c8bcae', '#dcd2c4', '#ece4d8', '#f8f2ea'], ['#4a2c5a', '#5c3a6e', '#704a84', '#86609a', '#9c78b0'], 22, True), tint=(1.02, 0.96, 0.97), npc=(176, 66), rug=[(150, 202, 150, 292, (92, 34, 120))]),
    'alchemist': dict(title='The Green Alembic', bars=[(92, 112, 40, 172), (24, 112, 152, 172)], pal=MOSS, floor=tiles(['#2e4a40', '#3c5e50', '#4c7262', '#5e8876', '#76a08c'], ['#54584a', '#6a6e5c', '#808470', '#969a84', '#acb09a'], 20, seed=3), tint=(0.95, 0.98, 0.92), npc=(62, 104), rug=[]),
}
TORCHES = {'weapons': [(40, 0), (312, 0), (0, 60), (0, 244)], 'armour': [(88, 0), (264, 0), (0, 60), (0, 244)], 'jewels': [(72, 0), (280, 0), (0, 76), (0, 228)], 'alchemist': [(132, 0), (308, 0), (0, 36), (0, 268)]}


def _paint(bars, pal):
    def f(img, k):
        u, v, z, by, fu, top = k['u'], k['v'], k['z'], k['by'], k['fu'], k['top']
        d, along = np.full(len(u), -1.0), np.zeros(len(u), bool)
        for q in bars:
            e = _edge(u, v, q)
            along |= (e >= 0) & (e > d) & (q[1] - q[0] < q[3] - q[2])
            d = np.maximum(d, e)
        a = np.where(fu, v, u)
        o = np.where(fu, min(q[2] for q in bars), min(q[0] for q in bars))
        img[:] = np.where(top[:, None], counter_top(np.where(along, v, u), np.where(along, u, v), by, pal, d), panels(a - o, z, LADA, by, fu, pal, BRASS, 24))
    return f


def _setup(tag):
    S = SHOPS[tag]

    def f(put, st, uc, vc):
        wall_v = lambda nm, u, w=40: put(nm, u, 9, block=(w, 22))                 # regał przy tylnej ścianie v
        wall_u = lambda nm, v, w=40: put(nm + '_u', 9, v, block=(22, w))
        on = lambda nm, u, v: put(nm, u, v, BASE + LADA, z=u + v + 14)
        for (a, b) in TORCHES[tag]:
            put('torch0', a, b, BASE + TORCH_H, k='torch', big=1)
        if tag == 'weapons':
            for i, u in enumerate((92, 176, 260)):
                wall_v(f'tsh_weapons{i}', u)
            wall_u('tsh_weapons1', 152)
            for i, u in enumerate((104, 140, 178, 214, 250)):
                on(('titem_daggers', 'counter_sword', 'titem_arrows', 'counter_axe', 'titem_hammer')[i], u, 95)
            put('tspears', 32, 36, block=(14, 14)); put('tspears', 326, 36, block=(14, 14)); put('tspears', 26, 212, block=(14, 14))
            put('tgrind', 296, 168, block=(18, 14)); put('crates1', 34, 272, block=(18, 18)); put('dummy', 316, 116, block=(9, 9))
            st['walk'] &= ~(vc < 78)
        elif tag == 'armour':
            for i, v in enumerate((98, 150, 202)):
                wall_u(f'tsh_armour{(0, 1, 2)[i]}', 66 + 86 * i)
            wall_v('tsh_armour1', 176)
            for i, v in enumerate((84, 118, 152, 186, 216)):
                on(('titem_gauntlets', 'counter_helmet', 'titem_shield', 'titem_boots', 'titem_gauntlets')[i], 99, v)
            for i in range(5):                                                    # szpaler manekinów w równych odstępach
                put(f'mannequin{(1, 2, 3, 2, 1)[i]}', 262, 52 + 46 * i, block=(11, 11))
            put('shieldsw0_u', 312, 0, BASE + 76); put('crates0', 326, 40, block=(18, 18))
            st['walk'] &= ~(uc < 84)
        elif tag == 'jewels':
            wall_v('tsh_jewels0', 60); wall_v('tsh_jewels1', 292); wall_u('tsh_jewels1', 118); wall_u('tsh_jewels0', 204)
            for (nm, u, v) in (('titem_rings', 130, 66), ('titem_crown', 146, 108), ('titem_gems', 176, 108), ('titem_mirror', 206, 108), ('titem_rings', 222, 66)):
                on(nm, u, v)
            for i in range(3):                                                   # gabloty: dwa równe rzędy wzdłuż chodnika
                put(f'tcase{i}', 118, 168 + 46 * i, block=(17, 17)); put(f'tcase{(i + 1) % 3}', 234, 168 + 46 * i, block=(17, 17))
            put('planter0', 30, 276, block=(16, 16)); put('planter2', 330, 44, block=(16, 16)); put('painting2_u', 176, 0, BASE + 74)
            st['walk'] &= ~((uc > 116) & (uc < 236) & (vc < 98))
        else:
            for i, u in enumerate((66, 220)):
                wall_v(f'tsh_alchemist{i}', u)
            wall_u('tsh_alchemist2', 88)
            wall_u('tsh_alchemist1', 214)
            for (nm, u, v) in (('titem_potions', 102, 62), ('titem_alembic', 102, 98), ('titem_book', 102, 132), ('titem_mortar', 84, 162), ('titem_potions', 52, 162)):
                on(nm, u, v)
            put('tcauldron', 220, 150, block=(18, 18))
            for (a, b, k) in ((282, 40, 1), (326, 40, 3), (326, 84, 0), (30, 276, 2)):
                put(f'planter{k}', a, b, block=(16, 16))
            put('barrel', 140, 34, block=(9, 9)); put('barrel', 156, 32, block=(9, 9)); put('candelab_1', 268, 262, k='anim', big=1, block=(9, 9))
            st['walk'] &= ~((uc < 118) & (vc < 178))
        for (u0, u1, v0, v1) in S['bars']:
            st['walk'] &= ~((uc > u0 - 6) & (uc < u1 + 6) & (vc > v0 - 6) & (vc < v1 + 6))
    return f


def shop_info(tag):
    S = SHOPS[tag]
    return dict(dir=f'tshop_{tag}', name=S['title'], spawn=[290.0, 250.0], exit=[324.0, 272.0], npc=[float(x) for x in S['npc']], floor=BASE, role='shop')


def gen(tags=None):
    for i, tag in enumerate(tags or SHOPS):
        S = SHOPS[tag]
        room(f'tshop_{tag}', S['title'], U, V, WALL, HI, [], True, _setup(tag),
             [(max(a, 12), max(b, 12), 0.24, 84) for (a, b) in TORCHES[tag]] + [(S['npc'][0], S['npc'][1], 0.10, 70)] + ([(220, 150, 0.18, 60)] if tag == 'alchemist' else []),
             S['rug'], 210 + i, blocks=[(*q, LADA) for q in S['bars']], paint=_paint(S['bars'], S['pal']), floor=S['floor'], wall_tint=S['tint'])
