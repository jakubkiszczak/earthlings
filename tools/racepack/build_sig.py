"""Znaki klas z paczki „rasa × klasa” v1 do gry (warstwy stroju nakładane kodem na postać):
  człowiek, elf (paper doll 42×63):  assets/art/hero_sig/<rasa>_<klasa>_<m|f>_<back|front>.png
      8 wierszy (S, SE, E, NE, N, NW, W, SW) × 19 klatek: 0–14 arkusz anim, 15–18 arkusz strzału (łowca, bard; inaczej puste)
  minotaur:  assets/art/hero_sig/minotaur_<klasa>_<m|f>_<base|base_bow|shoot>_<back|front>.png  (układ arkuszy minotaura)
      oraz assets/art/hero_minotaur/<m|f>/base_noaxe.png, weapon_staff_doll.png, weapon_staff_leaves.png (szaman, druid – laska)
Bez zmian pikseli; PNG z paletą (save z build.py).  użycie: .venv/bin/python tools/racepack/build_sig.py"""
import shutil
from pathlib import Path
from PIL import Image
import build as B

SRC = B.SRC / 'sig'
OUT = '../hero_sig'   # względem assets/art/hero_races (save z build.py)
PD = {'human': ['warrior', 'hunter', 'wizard', 'healer', 'champion', 'bard', 'assassin', 'paladin'],
      'elf': ['warrior', 'hunter', 'wizard', 'healer', 'darkknight', 'bard', 'assassin', 'druid']}
MINO = ['warrior', 'hunter', 'shaman', 'paladin', 'druid']
CW, CH = 42, 63


def main():
    for race, classes in PD.items():
        for cls in classes:
            for g, gn in B.G.items():
                for part in ('back', 'front'):
                    sheet = Image.new('RGBA', (CW * 19, CH * 8))
                    for r, d in enumerate(B.DIRS):
                        sheet.paste(B.op(SRC / f'{race}_{cls}_{gn}_{d}_anim_{part}.png'), (0, r * CH))
                        shoot = SRC / f'{race}_{cls}_{gn}_{d}_shoot_{part}.png'
                        if shoot.exists(): sheet.paste(B.op(shoot), (CW * 15, r * CH))
                    B.save(sheet, f'{OUT}/{race}_{cls}_{g}_{part}.png')
    for cls in MINO:
        for g in ('m', 'f'):
            for kind in ('base', 'base_bow', 'shoot'):
                for part in ('back', 'front'):
                    p = SRC / f'minotaur_{cls}_{g}_{kind}_{part}.png'
                    if p.exists(): B.save(B.op(p), f'{OUT}/minotaur_{cls}_{g}_{kind}_{part}.png')
    for g in ('m', 'f'):
        for n in ('base_noaxe', 'weapon_staff_doll', 'weapon_staff_leaves'):
            dst = B.ROOT / f'assets/art/hero_minotaur/{g}/{n}.png'
            shutil.copyfile(B.SRC / f'bodies/minotaur/{g}/{n}.png', dst)
            B.written.append(f'../hero_minotaur/{g}/{n}.png')
    print(len(B.written), 'plików')


if __name__ == '__main__':
    main()
