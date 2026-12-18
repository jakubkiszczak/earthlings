import numpy as np
from PIL import Image
import engine as E, workshop as W, forge as F, details as Dt
BG = (75, 85, 102, 255)
for name, mod, det in (('warsztat', W, Dt.workshop_details), ('kuznia', F, Dt.forge_details)):
    G, A = mod.build(); G = det(G)
    imgs = [E.render(*E.rotate(G, A, k)) for k in range(4)]
    Fr = np.stack(imgs); a = Fr[..., 3].max(0) > 0
    ys, xs = np.where(a); Fr = Fr[:, ys.min() - 2:ys.max() + 3, xs.min() - 2:xs.max() + 3]
    np.save(f'{name}_views.npy', Fr)
    h, w = Fr.shape[1:3]
    big = Image.new('RGBA', (w, h), BG); big.alpha_composite(Image.fromarray(Fr[0]))
    big.resize((w * 3, h * 3), Image.NEAREST).save(f'{name}_akcept_x3.png')
    row = Image.new('RGBA', (w * 4, h), BG)
    for k in range(4): row.alpha_composite(Image.fromarray(Fr[k]), (k * w, 0))
    row.save(f'{name}_4_widoki.png')
    print(name, w, h, flush=True)
