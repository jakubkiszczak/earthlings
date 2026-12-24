"""Siedziby rad siedmiu ras Tornemii (wnętrza thall_<rasa>): dowódca przed tronem na podeście, stół narad pośrodku, radni wokół niego
i wyposażenie pasujące do rasy. Sprite'y: tornemia_races.py; potok wnętrza: tornemia_inn.room(). Wygląd postaci: src/chars/cityfolk.ts (LOOKS)."""
import numpy as np

import pixelkit as K
from tornemia_inn import BASE, BRASS, MAHO, OAK, _edge, counter_top, marble, panels, room
from tornemia_shops import PLUM, STEEL, TORCH_H, boards, tiles

U, V, WALL, HI = 352, 304, 164, 190
POD, PH = (112, 240, 0, 76), 10            # podest z tronem (u0, u1, v0, v1) i jego wysokość
FERN = K.hexs(['#14281e', '#1e4030', '#2c5a44', '#3f785a', '#5a9874', '#80b894', '#b0d8bc'])
CLAY = K.hexs(['#2a140e', '#452216', '#643422', '#844a30', '#a46444', '#c48460', '#e2aa86'])
HONEY = K.hexs(['#3e2610', '#5e3c18', '#805622', '#a27432', '#c29448', '#dcb468', '#f2d694'])
SEA = K.hexs(['#141e2e', '#20324a', '#30496a', '#44648a', '#5e82a8', '#84a6c6', '#b4cce0'])

HALLS = {
    'human': dict(title='Lion Hall', pal=MAHO, floor=marble, tint=(1.0, 0.94, 0.82), rug=(130, 28, 36),
                  props=[('mannequin2', 60, 30, 11), ('mannequin2', 292, 30, 11), ('tsh_alchemist1_u', 9, 118, 0), ('flion_0', 60, 214, 22), ('candelab_1', 262, 252, 9), ('planter1', 30, 276, 16)],
                  chief=('Lord Marshal Aldric Vane', 'chiefHuman', ['Seven peoples, one wall. My task is to keep it that way.', 'The Lion Ward pays for the gates, the guard and most of the wine.', 'Serve the city well and the Lion will remember your name.']),
                  council=[('Alderman Tobias', 'oar1', ['Taxes, tolls and tempers. That is the council in three words.', 'The market wants a third row of stalls. The market always wants more.']),
                           ('Herald Corwin', 'herald', ['The council of the Lion Ward is in session. Speak clearly.', 'I have announced four kings and one runaway goat.'])]),
    'elf': dict(title='Hall of Leaves', pal=FERN, floor=tiles(['#8aa492', '#9eb8a4', '#b2cab6', '#c8dcca', '#deecde'], ['#5c7e6c', '#6e927e', '#82a692', '#98baa6', '#b0ceba'], 22), tint=(0.92, 1.02, 0.94), rug=(34, 98, 74),
                props=[('hdeco_tree', 48, 44, 16), ('hdeco_tree', 304, 44, 16), ('hdeco_crystal', 92, 226, 9), ('hdeco_crystal', 262, 226, 9), ('hdeco_tree', 40, 250, 16), ('planter0', 26, 150, 16), ('planter3', 326, 128, 16)],
                chief=('Lady Caelwyn', 'chiefElf', ['The oldest tree in the garden remembers this place without a wall.', 'Haste is a human habit. Sit, breathe, then speak.', 'What the moon shows in this pool, the council considers. Tonight it shows you.']),
                council=[('Faelar of the Bow', 'elfm', ['Two hundred years on the wall walk and I still miss the forest.', 'An arrow is a decision you cannot take back.']),
                         ('Sister Ithiel', 'sylvaine', ['The gardens feed the soul. The orchards feed the rest.', 'Loftus was my pupil. He talks to swords now.'])]),
    'orc': dict(title="Warchief's Hall", pal=CLAY, floor=tiles(['#4a3a2c', '#5a4838', '#6c5846', '#806a56', '#947e68'], ['#443426', '#544232', '#665240', '#7a6450', '#8e7862'], 38), tint=(1.0, 0.84, 0.68), rug=(110, 66, 40),
                props=[('hdeco_drum', 70, 40, 15), ('hdeco_drum', 282, 40, 15), ('hdeco_skulls', 34, 92, 8), ('hdeco_skulls', 318, 92, 8), ('weaponrack', 46, 176, 16), ('hdeco_skulls', 34, 262, 8), ('hdeco_drum', 92, 262, 15)],
                chief=('Warchief Morgath Ironjaw', 'chiefOrc', ['Orc give word. Word is stronger than wall.', 'You fight? Good. You run? Do it outside.', 'Old days we climb this wall. Now we guard it. Better view.']),
                council=[('Gurna Bonecaller', 'orcf', ['Spirits say yes. Spirits also say bring meat.', 'Fire hears every lie told in this hall.']),
                         ('Rukh the Trainer', 'orcm', ['Ten swings before breakfast. Then ten more.', 'Recruits cry on day one. On day two they sing.'])]),
    'undead': dict(title='The Silent Court', pal=PLUM, floor=tiles(['#2c2438', '#3a3048', '#483c5a', '#584a6c', '#6a5a80'], ['#4c4856', '#5c5868', '#6c687a', '#7e7a8c', '#928ea0'], 26), tint=(0.86, 0.80, 1.0), rug=(74, 38, 110),
                   props=[('hdeco_coffin', 62, 14, 16), ('hdeco_coffin', 290, 14, 16), ('hdeco_ghostfire', 100, 100, 9), ('hdeco_ghostfire', 252, 100, 9), ('tsh_alchemist1_u', 9, 128, 0), ('tsh_alchemist2_u', 9, 210, 0), ('hdeco_ghostfire', 262, 250, 9)],
                   chief=('Lord Vesper Ashmoor', 'chiefUndead', ['Death is an appointment. I simply kept walking afterwards.', 'The living forget their debts. We do not forget anything.', 'This court has not raised its voice in three hundred years.']),
                   council=[('Madam Sorrel', 'undf', ['I have read every book here. Twice. There was time.', 'Whisper, please. The ledgers are sleeping.']),
                            ('Sexton Crane', 'undm', ['I dug my own grave. Fine work, if I may say so.', 'Quiet neighbours, the ones downstairs.'])]),
    'halfling': dict(title='Barrel Hall', pal=HONEY, floor=boards, tint=(1.04, 0.92, 0.70), rug=(196, 140, 52),
                     props=[('hdeco_keg', 56, 60, 24), ('hdeco_hearth', 296, 14, 26), ('hdeco_keg', 56, 128, 24), ('barrel', 40, 186, 9), ('barrel', 58, 198, 9), ('stool', 250, 90, 0), ('crates3', 40, 262, 16), ('planter2', 330, 90, 16)],
                     chief=('Mayor Barnaby Thistlefoot', 'chiefHalfling', ['Council first, lunch second. No, wait. The other way round.', 'Every quarrel in the Row ends at this table. Usually before dessert.', 'We may be small, but have you seen our cellar?']),
                     council=[('Brewmistress Dilly', 'half', ['The secret is patience. And honey. Mostly honey.', 'That big barrel is for the winter. This winter. Possibly this week.']),
                              ('Old Perrin', 'halm', ['I vote for pie. I always vote for pie.', 'My goose has a better memory than the clerk.'])]),
    'minotaur': dict(title='Horn Hall', pal=OAK, floor=boards, tint=(0.98, 0.92, 0.82), rug=(44, 84, 130),
                     props=[('hdeco_wheel', 62, 34, 12), ('hdeco_anchor', 290, 34, 14), ('crates1', 34, 110, 18), ('crates0', 34, 150, 18), ('barrel', 32, 192, 9), ('crates2', 326, 110, 18), ('hdeco_anchor', 40, 258, 14)],
                     chief=('Harbour Lord Tauron', 'chiefMinotaur', ['Everything this city eats passed under my horns first.', 'A minotaur never gets lost. We only take longer roads.', 'Lift with the legs. Lead with the head.']),
                     council=[('Brask the Shipwright', 'minm', ['Tar in the seams, pride in the mast.', 'She floats? Then I built her.']),
                              ('Yara Palehorn', 'hurna', ['The river gate opens for the chancellor and for me. Not in that order.', 'Three barges late. Someone will carry crates tonight.'])]),
    'dwarf': dict(title='Anvil Hall', pal=STEEL, floor=tiles(['#4a5668', '#5a687c', '#6c7c92', '#8092a8', '#96a8be'], ['#3e4858', '#4c586a', '#5c6a7e', '#6e7e94', '#8294aa'], 30), tint=(0.92, 0.94, 1.0), rug=(60, 92, 142),
                  props=[('hdeco_gem', 84, 24, 12), ('hdeco_gem', 268, 24, 12), ('hdeco_anvil', 50, 104, 15), ('hdeco_gold', 306, 104, 20), ('tgrind', 46, 172, 16), ('hdeco_gem', 34, 262, 12), ('hdeco_gold', 80, 250, 20)],
                  chief=('Thane Durgan Copperbeard', 'chiefDwarf', ['Stone keeps its promises. So do we.', 'We laid the first course of this wall. The straight part.', 'Touch the gold and you will leave shorter than I am.']),
                  council=[('Runa Hammerfell', 'dwaf', ['Good steel sings. Bad steel complains.', 'I could mend that armour of yours. Or bury it.']),
                           ('Elder Stoin', 'dwas', ['The stones under the city are older than its songs.', 'Dig deep, but knock first.'])]),
}
TORCHES = [(40, 0), (312, 0), (0, 66), (0, 240)]
SEATS = [(112, 156, (1, 0)), (240, 156, (-1, 0))]          # radni po obu stronach stołu


def _paint(pal):
    def f(img, k):
        u, v = k['u'], k['v']
        a = np.where(k['fu'], v, u)
        img[:] = np.where(k['top'][:, None], counter_top(u, v, k['by'], pal, _edge(u, v, (POD[0], POD[1], -20, POD[3]))), panels(a - np.where(k['fu'], 0, POD[0]), k['z'], PH, k['by'], k['fu'], pal, BRASS, 32))
    return f


def _setup(key):
    S = HALLS[key]

    def f(put, st, uc, vc):
        for (a, b) in TORCHES:
            put('torch0', a, b, BASE + TORCH_H, k='torch', big=1)
        put(f'hthrone_{key}', 176, 24, BASE + PH)
        for u in (98, 254):
            put(f'dban_{key}_v', u, 0, BASE + 62)
        if not any(q[0].startswith('tsh_') for q in S['props']):
            put(f'dban_{key}_u', 0, 152, BASE + 62)
        put(f'htable_{key}', 176, 156, block=(40, 24) if key not in ('elf', 'orc', 'halfling') else (33, 33))
        for (nm, u, v, r) in S['props']:
            if nm.endswith('_1') and nm.startswith('candelab'):
                put(nm, u, v, k='anim', big=1, block=(r, r))
            else:
                put(nm, u, v, block=(22, 40) if nm.startswith('tsh_') else (r, r) if r else None)
        for (u, v, _) in SEATS:                                                  # radni stoją na swoich miejscach
            st['walk'] &= ~((np.abs(uc - u) < 8) & (np.abs(vc - v) < 8))
    return f


def hall_info(key):
    S = HALLS[key]
    who = lambda q, u, v, face, h=BASE, **k: dict(name=q[0], city=q[1], u=float(u), v=float(v), h=h, face=list(face), role='talk', lines=q[2], **k)
    return dict(dir=f'thall_{key}', name=S['title'], spawn=[290.0, 250.0], exit=[324.0, 272.0], floor=BASE,
                staff=[who(S['chief'], 176, 56, (0, 1), BASE + PH), *(who(q, u, v, f) for q, (u, v, f) in zip(S['council'], SEATS))])


def _one(i, key):
    S = HALLS[key]
    warm = [(176, 156, 0.30, 90)] if key == 'orc' else [(296, 30, 0.24, 80)] if key == 'halfling' else [(176, 60, 0.10, 90)]
    room(f'thall_{key}', S['title'], U, V, WALL, HI, [], True, _setup(key), [(max(a, 12), max(b, 12), 0.24, 84) for (a, b) in TORCHES] + warm,
         [(146, 206, 80, 262, S['rug'])], 240 + i, blocks=[(*POD, PH)], paint=_paint(S['pal']), floor=S['floor'], wall_tint=S['tint'])


def gen(keys=None):
    for i, key in enumerate(HALLS):
        if not keys or key in keys:
            _one(i, key)
