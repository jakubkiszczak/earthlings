"""Potwory podziemi: kopiuje arkusze z paczek w art_source/ (bez zmian pikseli) do assets/art/mobs/ i zapisuje opis animacji
w jednym formacie „pasek klatek na kierunek” (src/chars/strippack.ts): idle, walk, attack, death + czasy klatek.
Dopisuje pliki do assets/art/manifest.json. Uruchomienie: .venv/bin/python tools/dungeon_mobs.py"""
import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'art_source'
OUT = ROOT / 'assets' / 'art' / 'mobs'
DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW']
GW = json.loads((ART / 'gobliny_wampir' / 'mob_goblini_wampir.json').read_text())['mobs']
UP = json.loads((ART / 'mob_upior_v2' / 'mob_upior_out' / 'mob_upior.json').read_text())
BAT = ART / 'podziemia_v1' / 'podziemia' / 'mobs' / 'nietoperz'
BJ = json.loads((BAT / 'mob_nietoperz.json').read_text())


def anims(src, names):
    """animacje pod nazwami gry i czasy klatek (w paczkach: lista w kolejności klatek wszystkich animacji)"""
    times = list(src['frame_times'].values())
    order = [f for a in src['animations'].values() for f in a]
    by = dict(zip(order, times))
    an = {new: src['animations'][old] for new, old in names.items()}
    return an, {f'{a}_{i + 1}': by[f] for a, fr in an.items() for i, f in enumerate(fr)}


def pack(d, name, files, cell, feet, frames, an, ft):
    o = OUT / d
    o.mkdir(parents=True, exist_ok=True)
    for q in DIRS:
        im = Image.open(files(q))
        assert im.size == (cell[0] * frames, cell[1]), (name, q, im.size)
        shutil.copyfile(files(q), o / f'{name}_{q}.png')
    (o / f'{name}.json').write_text(json.dumps(dict(cell=list(cell), feet_anchor=list(feet), frames=frames, directions=DIRS,
                                                    animations=an, frame_times=ft), indent=1))


STD = dict(idle='idle', walk='walk', attack='attack', death='death')
for d, key, name, names in (
    ('goblin', 'goblin', 'goblin', STD),
    ('goblin', 'kusznik', 'goblin_sniper', {**STD, 'attack': 'shoot'}),
    ('goblin', 'szaman', 'goblin_shaman', {**STD, 'attack': 'cast'}),
    ('vampire', 'wampir', 'vampire', dict(idle='idle', walk='bat_fly', transform='bat_transform', attack='attack', death='death')),
):
    q = GW[key]
    pack(d, name, lambda x, f=q['file']: ART / 'gobliny_wampir' / f.replace('{dir}', x), q['cell'], q['feet_anchor'], q['frames'], *anims(q, names))
pack('wraith', 'wraith', lambda x: ART / 'mob_upior_v2' / 'mob_upior_out' / f'mob_upior_{x}.png', UP['cell'], UP['ground_anchor'], UP['frames'],
     *anims(UP, {**STD, 'walk': 'move'}))
an = {new: BJ['anims'][old]['frames'] for new, old in {**STD, 'idle': 'hover', 'walk': 'fly'}.items()}
ft = {f'{new}_{i + 1}': round(1 / BJ['anims'][old]['fps'], 3) for new, old in {**STD, 'idle': 'hover', 'walk': 'fly'}.items() for i in range(len(an[new]))}
pack('bat', 'bat', lambda x: BAT / f'mob_nietoperz_{x}.png', (BJ['frame_w'], BJ['frame_h']), BJ['anchor'], 14, an, ft)

mp = ROOT / 'assets' / 'art' / 'manifest.json'
man = json.loads(mp.read_text())
src = {'goblin': 'goblini_wampir_komplet.zip', 'vampire': 'goblini_wampir_komplet.zip', 'wraith': 'mob_upior.zip', 'bat': 'glastemia_podziemia_v1.zip'}
files = [(d, p) for d in src for p in sorted((OUT / d).iterdir()) if p.suffix in ('.png', '.json')]
own = {str(p.relative_to(ROOT)) for _, p in files}
man['assets'] = [a for a in man['assets'] if a['path'] not in own]
for d, p in files:
    e = dict(path=str(p.relative_to(ROOT)), role='mob')
    if p.suffix == '.png':
        e.update(size=list(Image.open(p).size), filter='nearest')
    e.update(source=dict(kind='pack', tool=src[d], post='none'), status='approved', sha256=hashlib.sha256(p.read_bytes()).hexdigest()[:16])
    man['assets'].append(e)
mp.write_text(json.dumps(man, indent=1, ensure_ascii=False) + ('\n' if mp.read_text().endswith('\n') else ''))
print(len(files), 'plików')
