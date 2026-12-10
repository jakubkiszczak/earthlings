"""NPC: minotaur merchant (shopkeeper) in rich robes, arms crossed.
Built on the minotaur hero body (mino.py): warrior gear removed (axe, pauldron, harness, loincloth, scars),
dressed in a long purple robe with an open crimson over-robe trimmed in gold, ermine mantle, gold sash with a coin
purse, gold chain with a medallion, rings on the horns, big gold nose ring, earrings, and a small velvet cap with a
tassel between the horns. 8 directions, cell 82x93 (feet 41,82) like the hero minotaur; idle 2 frames."""
import math, os
import numpy as np
from PIL import Image
import mino as M
from mino import Ell, Cap, Rx, Ry, Rz, nrm, ik

M.PAL.update({
    'robe':    [(128, 74, 160), (100, 54, 132), (76, 40, 104), (54, 28, 78)],
    'robedk':  [(94, 52, 122), (72, 38, 98), (54, 28, 76), (38, 20, 56)],
    'over':    [(196, 50, 58), (160, 34, 46), (122, 24, 36), (86, 18, 28)],
    'overdk':  [(150, 36, 46), (118, 26, 38), (88, 18, 30), (62, 14, 24)],
    'trim':    [(250, 220, 110), (226, 178, 66), (176, 130, 44), (126, 92, 34)],
    'ermine':  [(250, 248, 240), (226, 222, 212), (186, 182, 174), (146, 142, 136)],
    'spot':    [(40, 36, 40), (30, 28, 32), (22, 20, 24), (16, 14, 18)],
    'sash':    [(70, 150, 110), (52, 120, 86), (38, 92, 66), (28, 68, 50)],
    'velvet':  [(70, 40, 120), (54, 30, 98), (40, 22, 76), (28, 16, 56)],
    'gem':     [(120, 230, 210), (60, 190, 170), (36, 140, 128), (24, 100, 92)],
    'ruby':    [(250, 90, 90), (210, 46, 56), (160, 28, 40), (110, 18, 30)],
})
BASE = dict(lean=2, head_pitch=4, Lf=(5.0, 0.4, 3), Rf=(-5.0, -0.2, 3))


def frames(P):
    pel = np.array(P.get('pel', M.DEFAULT['pel']), float)
    Rt = Rz(math.radians(P.get('twist', 0))) @ Rx(-math.radians(P.get('lean', 5)))
    T = lambda p: pel + Rt @ np.asarray(p, float)
    Rh_ = Rt @ Rz(math.radians(P.get('head_yaw', 0))) @ Rx(-math.radians(P.get('head_pitch', 7)))
    hc = T((0, 1.5, 26.5))
    return T, Rt, (lambda p: hc + Rh_ @ np.asarray(p, float)), Rh_


def build(pose=None):
    P = dict(BASE); P.update(pose or {})
    T, Rt, Hf, Rh_ = frames(P)
    # crossed arms: each hand tucked at the opposite elbow, the right forearm in front
    P['Lh'] = tuple(T((-6.6, 12.0, 15.2)))                                  # upper forearm (behind)
    P['Rh'] = tuple(T((6.8, 13.6, 11.6)))                                   # lower forearm (in front)
    P['axe'] = dict(grip=None, d=(0, 0.12, 1), b=(0.45, 1, 0), back=True)
    pr, dc, st = M.build_char(P)
    keep = []
    for p in pr:
        if p.grp in (8, 9):                                                  # axe, tail
            continue
        if p.grp == 5 and p.mat == 'steel':                                  # pauldron + spikes
            continue
        if p.grp == 1 and p.mat in ('leather', 'cloth'):                     # harness, belt, loincloth
            continue
        if p.grp in (4, 5):                                                  # arms -> wide robe sleeves
            if p.mat == 'fur' and isinstance(p, Cap):
                p.mat = 'robe' if p.grp == 5 else 'robedk'; p.r = p.r * 1.2  # purple sleeves; the back arm a shade darker
            elif p.mat == 'leather':
                p.mat = 'ermine'; p.r = p.r * 1.3                            # wide ermine cuffs
        keep.append(p)
    pr = keep
    dc = [d for d in dc if d[1] not in ('scar', 'steel')]
    st = [s for s in st if s[2] != 'skull']
    # ---- robe: inner purple robe down to the hooves, flared; open crimson over-robe with gold edges
    for k, z in enumerate(np.linspace(-9.6, 8.0, 12)):
        t = (z + 9.6) / 17.6
        rx = 13.6 - 4.4 * t ** 0.7; ry = 10.0 - 2.8 * t ** 0.7
        pr.append(Ell(T((0, 0.2, z)), (rx, ry, 2.4), 'robe', 10, Rt))
        pr.append(Ell(T((0, -0.8, z)), (rx + 0.7, ry * 0.92, 2.4), 'over', 11, Rt))        # over-robe (open at the front)
        for sx in (1, -1):                                                                  # gold front edges of the over-robe
            pr.append(Ell(T((sx * rx * 0.48, ry * 0.86, z)), (1.3, 0.9, 2.3), 'trim', 12, Rt @ Rz(-sx * 0.5)))
        if k % 3 == 1:                                                                      # embroidered motif on the inner robe
            pr.append(Ell(T((0, ry + 0.2, z)), (1.4, 0.5, 1.2), 'trim', 13, Rt))
    hem = T((0, 0.2, -10.6))
    pr.append(Ell(hem, (14.0, 10.4, 0.9), 'trim', 14, Rt))                                  # hem band
    pr.append(Ell(hem + Rt @ np.array([0, -0.8, 0.2]), (14.6, 10.0, 0.9), 'overdk', 14, Rt))
    # upper body: robe over the torso, V-neck showing the chest fur
    pr.append(Ell(T((0, -0.6, 10.4)), (11.4, 7.8, 7.6), 'over', 15, Rt))
    pr.append(Ell(T((0, 3.8, 11.2)), (6.0, 4.8, 6.4), 'robe', 15, Rt))
    pr.append(Ell(T((0, 5.6, 14.2)), (3.2, 2.6, 3.4), 'chest', 15, Rt))
    for sx in (1, -1):
        pr += M.chain([T((sx * 4.2, 7.4, 17.2)), T((sx * 1.4, 8.4, 11.0)), T((sx * 0.6, 8.6, 5.0))], [1.0, 0.9], 'trim', 16)
    # ermine mantle over the shoulders with black spots
    pr.append(Ell(T((0, -1.6, 17.6)), (13.4, 9.6, 3.6), 'ermine', 17, Rt))
    pr.append(Ell(T((0, -4.6, 15.6)), (11.2, 4.0, 5.0), 'ermine', 17, Rt))
    for (x, y, z) in ((-8, 4.6, 17.6), (-3, 6.8, 18.4), (3, 6.8, 18.4), (8, 4.6, 17.6), (-10, -2, 19.6), (10, -2, 19.6),
                      (-5, -7.2, 16.8), (5, -7.2, 16.8), (0, -8.6, 14.0)):
        pr.append(Ell(T((x, y * 1.25, z)), (0.7, 0.45, 0.9), 'spot', 18, Rt))
    # gold chain + medallion with a ruby
    pr += M.chain([T((-6.0, 7.0, 18.0)), T((-3.0, 9.2, 13.6)), T((0, 9.6, 12.2)), T((3.0, 9.2, 13.6)), T((6.0, 7.0, 18.0))],
                  [0.5] * 4, 'trim', 19)
    pr.append(Ell(T((0, 10.4, 11.6)), (1.9, 0.8, 1.9), 'trim', 19, Rt))
    pr.append(Ell(T((0, 11.0, 11.6)), (0.9, 0.5, 0.9), 'ruby', 19, Rt))
    # sash with hanging ends + coin purse
    pr.append(Ell(T((0, 0.2, 3.0)), (10.2, 8.2, 1.9), 'sash', 20, Rt))
    pr.append(Ell(T((4.6, 8.0, 3.2)), (1.8, 1.0, 1.6), 'sash', 20, Rt))
    pr += M.chain([T((5.0, 8.4, 2.0)), T((5.8, 8.8, -3.0)), T((5.4, 8.6, -7.0))], [1.0, 0.8], 'sash', 20)
    pr += M.chain([T((3.8, 8.6, 2.0)), T((3.6, 9.0, -2.4)), T((2.8, 8.8, -5.2))], [0.9, 0.7], 'sash', 20)
    pr.append(Ell(T((-8.4, 6.2, 0.6)), (2.4, 1.8, 2.8), 'leather', 21, Rt))               # purse
    pr.append(Ell(T((-8.4, 6.4, 3.0)), (1.6, 1.2, 0.6), 'trim', 21, Rt))
    pr.append(Ell(T((-8.6, 8.0, 0.4)), (0.6, 0.4, 0.6), 'trim', 21))
    # head jewellery: big nose ring, gold horn caps, earrings, velvet cap with a tassel
    pr += M.chain([Hf((-1.6, 12.6, -5.0)), Hf((-1.0, 13.4, -7.4)), Hf((0, 13.6, -8.2)), Hf((1.0, 13.4, -7.4)), Hf((1.6, 12.6, -5.0))],
                  [0.55] * 4, 'trim', 22)
    for sx in (1, -1):
        pr.append(Ell(Hf((sx * 14.6, 3.4, 18.4)), (1.4, 1.4, 1.8), 'trim', 22, Rh_))          # horn tip caps
        pr.append(Ell(Hf((sx * 12.4, 0.4, 7.4)), (2.1, 2.1, 1.4), 'trim', 22, Rh_))           # second horn ring
        pr.append(Ell(Hf((sx * 12.4, 0.4, 7.4)) + Rh_ @ np.array([0, 1.2, 0]), (0.6, 0.5, 0.6), 'gem', 22))
        pr += M.chain([Hf((sx * 11.0, -1.4, 0.0)), Hf((sx * 11.6, -0.4, -2.0)), Hf((sx * 11.0, 0.6, -0.4))], [0.4, 0.4], 'trim', 22)
    pr.append(Ell(Hf((0, -1.0, 9.6)), (5.2, 5.0, 2.8), 'velvet', 23, Rh_))
    pr.append(Ell(Hf((0, -1.0, 8.2)), (5.6, 5.4, 0.9), 'trim', 23, Rh_))
    pr.append(Ell(Hf((0, -1.0, 12.2)), (0.9, 0.9, 0.9), 'trim', 23, Rh_))
    ph = P.get('tassel', 0.0)
    pr += M.chain([Hf((0, -1.0, 12.4)), Hf((2.0 + ph, -3.0, 11.6)), Hf((3.0 + ph, -4.6, 9.0))], [0.45, 0.35], 'trim', 23)
    pr.append(Ell(Hf((3.0 + ph, -4.6, 8.2)), (0.9, 0.9, 1.3), 'trim', 23))
    # fists poking out of the cuffs at the opposite elbows (fur hands + ermine cuff rims)
    for hand, sx in ((np.array(P['Lh'], float), -1), (np.array(P['Rh'], float), 1)):
        dirv = np.array([sx, 0.0, 0.0])                                     # forearm runs across the chest
        pr.append(Ell(hand + Rt @ (dirv * 1.4 + np.array([0, 0.4, 0])), (2.2, 2.2, 2.2), 'furdark', 25))
        pr.append(Ell(hand - Rt @ (dirv * 1.6), (1.0, 2.8, 2.8), 'ermine', 25, Rt))
    # rings on the fingers (visible hand on top)
    rh = np.array(P['Rh'], float)
    pr.append(Ell(rh + Rt @ np.array([0.6, 1.4, 1.2]), (0.8, 0.6, 0.8), 'trim', 24))
    pr.append(Ell(rh + Rt @ np.array([0.6, 1.8, 1.2]), (0.45, 0.4, 0.45), 'gem', 24))
    return pr, dc, st


POSES = [dict(), dict(pel=(0, 0, 15.6), head_pitch=7, head_yaw=-6, tassel=0.8)]

if __name__ == "__main__":
    DST = 'npc_kupiec_minotaur_out'; os.makedirs(DST, exist_ok=True)
    BG = (92, 70, 56, 255)
    rows = []
    for i, dn in enumerate(M.DIRS):
        yaw = math.radians(45 * i)
        fr = []
        for P in POSES:
            pr, dc, st = build(P)
            old = M.STAMPC['I']; M.STAMPC['I'] = (236, 186, 60)
            f = M.render(pr, dc, yaw, (0, 0, 0), st)
            M.STAMPC['I'] = old
            ys, xs = np.where(f[..., 3] > 0)
            if ys.min() < 1 or xs.min() < 1 or xs.max() > M.CW - 2 or ys.max() > M.CH - 2:
                print('edge', dn, ys.min(), ys.max(), xs.min(), xs.max())
            fr.append(f)
        Image.fromarray(fr[0]).save(f'{DST}/npc_kupiec_minotaur_{dn}.png')
        Image.fromarray(np.concatenate(fr, 1)).save(f'{DST}/npc_kupiec_minotaur_idle_{dn}.png')
        rows.append(fr[0])
    row = np.concatenate(rows, 1)
    Image.fromarray(row).save(f'{DST}/npc_kupiec_minotaur_8_kierunkow.png')
    CWm, CHm = M.CW, M.CH
    W = CWm * 8 * 2
    sheet = Image.new('RGBA', (W, CHm * 5 + 20 + CHm * 2), BG)
    for k, i in enumerate((0, 1)):
        b = Image.new('RGBA', (CWm, CHm), BG); b.alpha_composite(Image.fromarray(rows[i]))
        sheet.paste(b.resize((CWm * 5, CHm * 5), Image.NEAREST), (10 + k * CWm * 5, 0))
    sc = Image.new('RGBA', (82 * 3, 93), BG)
    sc.alpha_composite(Image.open('out/hero_minotaur_SE.png').crop((0, 0, 82, 93)), (0, 0))
    sc.alpha_composite(Image.fromarray(rows[1]), (82, 0))
    sc.alpha_composite(Image.open('npc_tropiciel_out/npc_tropiciel_SE.png'), (164, 0))
    sheet.paste(sc.resize((82 * 3 * 2, 93 * 2), Image.NEAREST), (CWm * 10 + 40, CHm))
    d = Image.new('RGBA', (CWm * 8, CHm), BG); d.alpha_composite(Image.fromarray(row))
    sheet.paste(d.resize((W, CHm * 2), Image.NEAREST), (0, CHm * 5 + 20))
    sheet.save(f'{DST}/npc_kupiec_minotaur_akcept.png')
    print('ok')
