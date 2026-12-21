"""Arkusze ras z paczki autora (ork, nieumarły, niziołek, półolbrzym) do gry: assets/art/hero_races/.
Składa strój klasy i ciało (tył → ciało → przód), 8 kierunków w wierszach (S, SE, E, NE, N, NW, W, SW):
  <rasa>_<klasa>_<m|f>.png          21 klatek: stanie 0–1, chód 2–5, cios 6–7, siad 8–9, Silny cios 10–13, śmierć 14, skok 15–20
  <rasa>_<klasa>_<m|f>_shoot.png    4 klatki strzału (broń w klatce)
  <rasa>_<klasa>_<m|f>_act.png      19 klatek łowienia i 7 ścinania, komórka 192×144 (render_extra.py) – tylko klasy grywalne
  <rasa>_w_<broń>_<m|f>.png         nakładka broni (21 klatek)
oraz ikony klas icons/<klasa>… Bez zmian pikseli; PNG z paletą, bezstratnie. Manifest: tools/manifest_add.py.
użycie: .venv/bin/python tools/racepack/build.py [rasa…]   (bez ras – wszystkie)"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art_source/rasy_klasy/rasa_klasa'
EXTRA = ROOT / 'build_tmp/racepack'
OUT = ROOT / 'assets/art/hero_races'
DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW']
G = {'m': 'male', 'f': 'female'}
F21 = list(range(21)); F37 = list(range(15)) + list(range(31, 37))      # 37-klatkowe: bez obrotu głowy i rozsypania
CHOP = [0, 2, 3, 4, 5, 5, 1]                                            # 7 klatek gry z 9 generatora (jak minotaur)
RACES = {
    'undead': dict(cell=(82, 93), frames=F37, body={'m': 'npc_nieumarly', 'f': 'npc_nieumarla'}, play=['warrior', 'wizard', 'darkknight', 'shaman', 'assassin', 'necromancer']),
    'orc': dict(cell=(96, 110), frames=F21, body={'m': 'hero_ork', 'f': 'hero_orczyca'}, play=['warrior', 'hunter', 'shaman', 'champion', 'assassin', 'druid']),
    'halfling': dict(cell=(82, 93), frames=F21, body={'m': 'hero_niziolek', 'f': 'hero_niziolka'}, play=['wizard', 'healer', 'bard', 'assassin', 'necromancer']),
    # krasnolud z silnika 3D (paczka v1): bez arkusza strzału i bez klatek łowienia / ścinania (act=False – gra pokazuje wtedy stanie)
    'dwarf': dict(cell=(82, 93), frames=F21, body={'m': 'hero_krasnolud', 'f': 'hero_krasnoludka'}, play=['warrior', 'wizard', 'shaman', 'healer', 'champion', 'paladin'], act=False),
}
WEAPONS = {'halfling': ('staff', 'mace', 'dagger', 'crossbow', 'rod'), 'dwarf': ('sword', 'staff', 'mace', 'knuckles', 'shortsword_shield')}
op = lambda p: Image.open(p).convert('RGBA')
written = []


def stack(*ims):
    out = ims[0].copy()
    for im in ims[1:]:
        # bez mieszania: piksel wyższej warstwy zastępuje niższy
        out.paste(im, (0, 0), im.getchannel('A').point(lambda a: 255 if a else 0))
    return out


def sheet(rows, cell, frames):
    w, h = cell; out = Image.new('RGBA', (w * len(frames), h * len(rows)))
    for r, im in enumerate(rows):
        assert im.height == h and im.width >= w * (max(frames) + 1), (im.size, cell)
        for c, f in enumerate(frames):
            out.paste(im.crop((f * w, 0, f * w + w, h)), (c * w, r * h))
    return out


def save(im, name):
    p = OUT / name
    p.parent.mkdir(parents=True, exist_ok=True)
    px = im.load(); cols = {}
    for c in im.getcolors(1 << 24):
        if c[1][3]: cols[c[1]] = len(cols) + 1
    if len(cols) < 256:
        # paleta bezstratna (kolory z alfą), indeks 0 – przezroczysty
        q = Image.new('P', im.size, 0); qp = q.load()
        for y in range(im.height):
            for x in range(im.width):
                c = px[x, y]
                if c[3]: qp[x, y] = cols[c]
        pal = [0, 0, 0]; tr = [0]
        for c in cols: pal += c[:3]; tr.append(c[3])
        q.putpalette(pal); q.save(p, optimize=True, transparency=bytes(tr))
        assert all(a == b for a, b in zip((v for v in Image.open(p).convert('RGBA').getdata() if v[3]), (v for v in im.getdata() if v[3])))
    else:
        im.save(p, optimize=True)
    written.append(name)


def main():
    only = sys.argv[1:]
    for race, R in RACES.items():
        if only and race not in only: continue
        b, s = SRC / 'bodies' / race, SRC / 'sig'
        bare = '' if race in ('halfling', 'dwarf') else '_bare'
        for g, gn in G.items():
            nm = R['body'][g]
            for cls in R['play']:
                sig = lambda d, k, part: op(s / f'{race}_{cls}_{gn}_{d}{k}_{part}.png')
                save(sheet([stack(sig(d, '', 'back'), op(b / f'{nm}{bare}_{d}.png'), sig(d, '', 'front')) for d in DIRS], R['cell'], R['frames']), f'{race}_{cls}_{g}.png')
                if cls in ('hunter', 'bard'):
                    save(sheet([stack(sig(d, '_shoot', 'back'), op(b / f'{nm}_shoot_{d}.png'), sig(d, '_shoot', 'front')) for d in DIRS], R['cell'], range(4)), f'{race}_{cls}_{g}_shoot.png')
                if R.get('act', True):
                    fish = sheet([op(EXTRA / f'{race}_{cls}_{gn}_{d}_fishing.png') for d in DIRS], (192, 144), range(19))
                    chop = sheet([op(EXTRA / f'{race}_{cls}_{gn}_{d}_chop.png') for d in DIRS], (192, 144), CHOP)
                    act = Image.new('RGBA', (192 * 26, 144 * 8)); act.paste(fish, (0, 0)); act.paste(chop, (192 * 19, 0))
                    save(act, f'{race}_{cls}_{g}_act.png')
            # broń
            if race in WEAPONS:
                for k in WEAPONS[race]:
                    save(sheet([op(b / f'weapon_{k}_{gn}_{d}.png') for d in DIRS], R['cell'], F21), f'{race}_w_{k}_{g}.png')
            else:
                save(sheet([op(b / f'{nm}_weapon_{d}.png') for d in DIRS], R['cell'], R['frames']), f'{race}_w_blade_{g}.png')
                k = {'undead': 'staff', 'orc': 'bow'}[race]
                save(sheet([op(EXTRA / f'{race}_{k}_{gn}_{d}.png') for d in DIRS], R['cell'], R['frames']), f'{race}_w_{k}_{g}.png')
        print(race, 'ok', flush=True)
    # półolbrzym: trzy wersje postaci, jeden znak rasy (paczka v1: sig/halfgiant_halfgiant_<wersja>_*)
    b = SRC / 'bodies/halfgiant'
    for nm in ('barbarzynca', 'kolos', 'wodz'):
        if only and 'halfgiant' not in only: break
        rows = [stack(op(SRC / f'sig/halfgiant_halfgiant_{nm}_{d}_back.png'), op(b / f'hero_pololbrzym_{nm}_bare_{d}.png'), op(SRC / f'sig/halfgiant_halfgiant_{nm}_{d}_front.png')) for d in DIRS]
        save(sheet(rows, (136, 176), range(op(b / f'hero_pololbrzym_{nm}_bare_S.png').width // 136)), f'halfgiant_{nm}.png')
        save(sheet([op(b / f'hero_pololbrzym_{nm}_weapon_{d}.png') for d in DIRS], (136, 176), range(op(b / f'hero_pololbrzym_{nm}_weapon_S.png').width // 136)), f'halfgiant_w_{nm}.png')
    for p in sorted((SRC / 'icons').glob('*.png')):
        if '_x4' in p.name: continue
        save(op(p), f'icons/{p.name}')
    print(len(written), 'plików', round(sum((OUT / n).stat().st_size for n in written) / 1e6, 2), 'MB')


if __name__ == '__main__':
    main()
