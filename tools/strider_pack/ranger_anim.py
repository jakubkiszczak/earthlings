"""NPC Tropiciel - animated sheets (cell 82x93, feet 41,82), 8 directions.
0-9   pipe_idle (standing): rest x2, raise the pipe, draw (ember flares) x2, lower, exhale cloud x3
10-11 sit_down (chair appears with the NPC - play reversed for stand_up)
12-21 sit_pipe_idle: the same pipe cycle seated on a tavern chair, left hand on the knee."""
import json, math, os
import numpy as np
from PIL import Image
import mino as M
import chop_mino as CM
import ranger as R

DIRS = M.DIRS
CW, CH, AX, AY = 82, 93, 41, 82


def cycle(base):
    b = dict(base)
    return [('rest_1', 0.5, dict(b, pipe=0.0, smoke=0.0)),
            ('rest_2', 0.5, dict(b, pipe=0.0, smoke=1.3)),
            ('raise', 0.14, dict(b, pipe=0.55, smoke=2.2)),
            ('to_mouth', 0.14, dict(b, pipe=1.0, smoke=2.8, head_pitch=b.get('head_pitch', 8) - 3)),
            ('draw_1', 0.24, dict(b, pipe=1.0, glow=1.0, smoke=3.4, head_pitch=b.get('head_pitch', 8) - 5)),
            ('draw_2', 0.24, dict(b, pipe=1.0, glow=1.0, smoke=4.0, head_pitch=b.get('head_pitch', 8) - 7)),
            ('lower', 0.14, dict(b, pipe=0.5, exhale=0.12, smoke=4.6)),
            ('exhale_1', 0.18, dict(b, pipe=0.0, exhale=0.35, smoke=5.2, head_pitch=b.get('head_pitch', 8) + 2)),
            ('exhale_2', 0.2, dict(b, pipe=0.0, exhale=0.62, smoke=5.8)),
            ('exhale_3', 0.26, dict(b, pipe=0.0, exhale=0.9, smoke=6.4))]


SIT = dict(pel=(0, -1.6, R.SEAT + 1.6), lean=2, head_pitch=8, Lf=(4.8, 6.0, 3.0), Rf=(-4.8, 5.2, 3.0),
           lh=(4.6, 4.8, 12.6), seated=True)


def poses():
    F = [(f'pipe_{n}', t, P) for n, t, P in cycle({})]
    F += [('sit_down_1', 0.14, dict(pel=(0, -0.6, 14.0), lean=14, head_pitch=4, Lf=(4.6, 2.6, 3.0), Rf=(-4.6, 2.0, 3.0), seated=True)),
          ('sit_down_2', 0.14, dict(pel=(0, -1.4, R.SEAT + 3.2), lean=9, head_pitch=6, Lf=(4.8, 4.8, 3.0), Rf=(-4.8, 4.2, 3.0),
                                    lh=(4.6, 4.4, 14.0), seated=True))]
    F += [(f'sit_{n}', t, P) for n, t, P in cycle(SIT)]
    return F


def check(img):
    ys, xs = np.where(img[..., 3] > 0)
    return len(ys) and (ys.min() < 1 or ys.max() > CH - 2 or xs.min() < 1 or xs.max() > CW - 2)


if __name__ == "__main__":
    DST = 'npc_tropiciel_out'; os.makedirs(DST, exist_ok=True)
    CM.set_cell(CW, CH, AX, AY)
    F = poses()
    sheets = {}
    for i, dn in enumerate(DIRS):
        yaw = math.radians(45 * i)
        fr = []
        for name, _, P in F:
            pr, st = R.build(P)
            fr.append(R.draw(pr, st, yaw))
        for k, f in enumerate(fr):
            if check(f):
                ys, xs = np.where(f[..., 3] > 0)
                print('edge', dn, k, F[k][0], ys.min(), ys.max(), xs.min(), xs.max())
        sheets[dn] = fr
        Image.fromarray(np.concatenate(fr, 1)).save(f'{DST}/npc_tropiciel_anim_{dn}.png')
    anims = {'pipe_idle': list(range(0, 10)), 'sit_down': [10, 11], 'stand_up': [11, 10], 'sit_pipe_idle': list(range(12, 22))}
    meta = {'npc': 'tropiciel', 'file': 'npc_tropiciel_anim_{dir}.png', 'cell': [CW, CH], 'feet_anchor': [AX, AY],
            'frames': len(F), 'directions': DIRS, 'animations': anims, 'frame_times': {n: d for n, d, _ in F},
            'note': 'pipe_idle loops while standing: rests, raises the pipe, draws on it (the ember flares, 4-5), lowers it and '
                    'blows a cloud of smoke that swells, rises and thins out. sitting: the chair is baked into frames 10-21 '
                    '(seat under the feet anchor, back behind the NPC); play sit_down once, loop sit_pipe_idle, stand_up = '
                    'sit_down reversed, then switch back to pipe_idle.'}
    json.dump(meta, open(f'{DST}/npc_tropiciel_anim.json', 'w'), indent=1, ensure_ascii=False)
    BG = (64, 52, 46, 255)
    se = Image.fromarray(np.concatenate(sheets['SE'], 1)); bg = Image.new('RGBA', se.size, BG); bg.alpha_composite(se)
    bg.resize((se.width * 2, se.height * 2), Image.NEAREST).save(f'{DST}/podglad_anim_wszystkie_klatki_SE_x2.png')
    seq = anims['pipe_idle'] + anims['sit_down'] + anims['sit_pipe_idle'] * 2 + anims['stand_up']
    times = [int(F[k][1] * 1000) for k in seq]
    show = ['S', 'SE', 'E', 'SW']
    gif = []
    for k in seq:
        im = Image.new('RGBA', (CW * 4, CH), BG)
        for j, dn in enumerate(show):
            im.alpha_composite(Image.fromarray(sheets[dn][k]), (j * CW, 0))
        gif.append(im.convert('RGB').resize((im.width * 3, im.height * 3), Image.NEAREST))
    gif[0].save(f'{DST}/podglad_animacje_x3.gif', save_all=True, append_images=gif[1:], duration=times, loop=0)
    print('ok', len(F))
