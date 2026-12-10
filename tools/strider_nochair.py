"""Strider (paczka npc_tropiciel): klatki siedzenia 10–21 bez krzesła wpalonego w klatki – w grze siedzi na zwykłym
krześle karczmy (chair_* z tavern2). Generator paczki (kopie w tools/strider_pack/) z wyłączonym chair();
klatki 0–9 (stanie) zostają bez zmian. Wypisuje wysokość siedziska paczki w pikselach nad kotwicą stóp.
Uruchom: .venv/bin/python tools/strider_nochair.py"""
import math, sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools' / 'strider_pack'))
import mino as M            # noqa: E402
import chop_mino as CM      # noqa: E402
import ranger as R          # noqa: E402
import ranger_anim as RA    # noqa: E402

OUT = ROOT / 'assets' / 'art' / 'npc'


def main():
    CM.set_cell(RA.CW, RA.CH, RA.AX, RA.AY)
    F = RA.poses()
    chair = R.chair
    for i, dn in enumerate(M.DIRS):
        yaw = math.radians(45 * i)
        p = OUT / f'npc_strider_{dn}.png'
        sheet = np.array(Image.open(p).convert('RGBA'))
        for k in range(10, len(F)):
            R.chair = lambda *a, **kw: []
            pr, st = R.build(F[k][2])
            f = R.draw(pr, st, yaw)
            R.chair = chair
            sheet[:, k * RA.CW:(k + 1) * RA.CW] = f
        if dn == 'S':
            # wysokość siedziska paczki: najwyższy piksel samego krzesła w kolumnie środka
            pr, st = R.build(F[12][2]); a = R.draw(pr, st, yaw)
            R.chair = lambda *a_, **kw: []
            pr, st = R.build(F[12][2]); b = R.draw(pr, st, yaw)
            R.chair = chair
            diff = np.any(a != b, -1)
            ys = np.where(diff[:, RA.AX - 12:RA.AX + 12].any(1))[0]
            print('krzesło paczki: y', ys.min(), '…', ys.max(), 'kotwica', RA.AY)
        Image.fromarray(sheet).save(p)
        print(dn, end=' ', flush=True)
    print('→', OUT)


if __name__ == '__main__':
    main()
