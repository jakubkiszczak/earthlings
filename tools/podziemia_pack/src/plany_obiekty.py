"""Glastemia – faza 1: pełne plany „Podziemia” (obiekty, moby, światła, skrzynie) + walidacja + podglądy.

Układ kafli bierze z plany.py, dokłada rozstawienie i sprawdza:
  * podstawa obiektu leży na podłodze właściwego poziomu, obiekty blokujące nie nachodzą na siebie,
  * obiekty przyścienne (dir) naprawdę stoją plecami do ściany,
  * dojście z entry z uwzględnieniem blokujących podstaw: exit, przejścia (links), skrzynie, moby,
    każda komnata (poza celowo zamkniętymi kratą / siecią),
  * skrzynie, moby i przejścia nie stoją na kaflach zasłoniętych przez ściany ani wysokie obiekty.
Wynik: plany/*.json, preview/plan_{id}.png, preview/makieta_wstepna_{id}.png (szare bryły).

Konwencje (opis w README):
  at     – środek podstawy w ciągłych współrzędnych kafli (podstawa 1×1 na kaflu (u,v) → [u+.5, v+.5]).
  dir    – 1 (domyślnie): front obiektu w stronę +v, plecy do ściany od strony mniejszego v;
           2: front w stronę +u, plecy do ściany od mniejszego u (widok _2, podstawa [w,d] zamieniona).
  state  – stan startowy obiektu ze stanami (closed/open, full/mined).
"""
import json
import os
import sys
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import plany as P  # noqa: E402

ROOT = os.path.dirname(HERE)

# nazwa → (w, d, blokuje, przyścienny, wysokość bryły w px, kolor bryły na makiecie)
G, B, W_, Y = (150, 146, 156), (120, 110, 100), (150, 170, 190), (235, 200, 60)
PROPS = {
    # grobowiec (SPEC C)
    'schody_w_dol': (2, 3, False, True, 6, (130, 120, 108)),
    'posag_straznika_1': (1, 1, True, False, 88, G), 'posag_straznika_2': (1, 1, True, False, 70, G),
    'kolumna_1': (1, 1, True, False, 150, (170, 166, 176)), 'kolumna_2': (1, 1, True, False, 56, (170, 166, 176)),
    'sarkofag_1': (1, 2, True, False, 28, G), 'sarkofag_2': (1, 2, True, False, 26, G), 'sarkofag_3': (1, 2, True, False, 22, G),
    'sarkofag_pana': (2, 3, True, False, 44, (176, 168, 150)),
    'nisza_kosci_1': (2, 1, True, True, 72, (168, 156, 132)), 'nisza_kosci_2': (2, 1, True, True, 72, (168, 156, 132)),
    'urna_1': (1, 1, True, False, 20, (160, 120, 90)), 'urna_2': (1, 1, True, False, 24, (160, 120, 90)),
    'urna_3': (1, 1, True, False, 10, (160, 120, 90)),
    'kandelabr': (1, 1, True, False, 56, (90, 84, 92)),
    'pochodnia_scienna': (1, 1, False, True, 0, (240, 160, 70)),
    'pajeczyna_rog_1': (1, 1, False, True, 0, (220, 220, 230)), 'pajeczyna_rog_2': (1, 1, False, True, 0, (220, 220, 230)),
    'gruz_1': (1, 1, True, False, 22, B), 'gruz_2': (2, 2, True, False, 32, B), 'gruz_3': (3, 2, True, False, 44, B),
    'krata_zelazna': (2, 1, True, False, 64, (70, 70, 80)),
    'oltarz': (2, 1, True, False, 28, (176, 168, 150)),
    'skrzynia_grobowa': (1, 1, True, False, 18, Y),
    # jaskinia (SPEC C)
    'stalagmit_1': (1, 1, True, False, 30, B), 'stalagmit_2': (1, 1, True, False, 56, B),
    'stalagmit_3': (1, 1, True, False, 90, B), 'stalagmit_4': (2, 2, True, False, 130, B),
    'naciek_1': (1, 1, True, False, 150, (132, 120, 110)), 'naciek_2': (1, 1, True, False, 150, (132, 120, 110)),
    'glaz_jaskinia_1': (1, 1, True, False, 26, (110, 130, 90)), 'glaz_jaskinia_2': (2, 2, True, False, 38, B),
    'glaz_jaskinia_3': (1, 1, True, False, 20, B),
    'krysztaly_1': (1, 1, True, False, 34, (110, 200, 255)), 'krysztaly_2': (1, 1, True, False, 48, (110, 200, 255)),
    'krysztaly_3': (1, 1, True, False, 24, (110, 200, 255)),
    'grzyby_swiecace_1': (1, 1, False, False, 10, (90, 230, 210)), 'grzyby_swiecace_2': (1, 1, False, False, 10, (190, 120, 240)),
    'zyla_rudy_1': (1, 1, True, True, 34, (150, 96, 70)), 'zyla_rudy_2': (1, 1, True, True, 34, (150, 96, 70)),
    'kladka_linowa': (1, 4, False, False, 3, (150, 110, 70)),
    'tory_1': (1, 2, False, False, 2, (120, 90, 60)), 'tory_2': (1, 2, False, False, 2, (120, 90, 60)),
    'wozek_gorniczy': (1, 1, True, False, 26, (140, 100, 70)),
    'oboz_gornika': (2, 2, True, False, 20, (150, 120, 80)),
    'latarnia_gornika': (1, 1, False, False, 30, (240, 170, 70)),
    'pajeczyna_jaskinia_1': (2, 1, True, False, 64, (220, 220, 230)), 'pajeczyna_jaskinia_2': (2, 1, True, False, 64, (220, 220, 230)),
    'kokon_1': (1, 1, True, False, 30, (210, 206, 196)), 'kokon_2': (1, 1, True, False, 22, (210, 206, 196)),
    'kaluza_1': (1, 1, False, False, 0, (80, 120, 150)), 'kaluza_2': (2, 2, False, False, 0, (80, 120, 150)),
    'kosci_zwierzat': (1, 1, False, False, 2, (220, 214, 196)),
    'skrzynia_gornika': (1, 1, True, False, 18, Y),
    # nowe (poza SPEC C – opis w README)
    'wodospad_scienny': (4, 1, False, True, 0, (120, 190, 230)),
    'plaskorzezba_1': (3, 1, False, True, 0, (190, 180, 150)), 'plaskorzezba_2': (3, 1, False, True, 0, (190, 180, 150)),
    'plaskorzezba_3': (3, 1, False, True, 0, (190, 180, 150)),
    'zejscie_w_dol': (3, 2, False, False, 0, (30, 26, 30)),
    'szyb_w_dol': (2, 2, False, False, 0, (30, 26, 30)),
    'drabina_linowa': (1, 1, False, True, 72, (150, 110, 70)),
    'tunel_kopalni': (3, 1, False, True, 0, (120, 86, 56)),
}
NEW_PROPS = ['wodospad_scienny', 'plaskorzezba_1', 'plaskorzezba_2', 'plaskorzezba_3', 'zejscie_w_dol', 'szyb_w_dol',
             'drabina_linowa', 'tunel_kopalni']
TALL = 100            # obiekt od tej wysokości zasłania kafle za sobą jak ściana
INTENDED_BLOCK = {'gruz_1', 'gruz_2', 'gruz_3', 'krata_zelazna', 'pajeczyna_jaskinia_1', 'pajeczyna_jaskinia_2'}


def O(prop, at, note='', dir=1, state=None):
    o = {'prop': prop, 'at': [float(at[0]), float(at[1])]}
    if dir != 1:
        o['dir'] = dir
    if state:
        o['state'] = state
    if note:
        o['note'] = note
    return o


def M(kind, at, n=1, r=1, note=''):
    m = {'kind': kind, 'at': [float(at[0]), float(at[1])], 'n': n, 'r': r}
    if note:
        m['note'] = note
    return m


def L(kind, at, r, note=''):
    x = {'at': [float(at[0]), float(at[1])], 'kind': kind, 'r': r}
    if note:
        x['note'] = note
    return x


def T(at, kind, note):
    return {'at': [float(at[0]), float(at[1])], 'kind': kind, 'note': note}


def torch(at, dir=1, r=3.5, note=''):
    """pochodnia ścienna = obiekt + światło w tym samym miejscu"""
    return [O('pochodnia_scienna', at, note, dir)], [L('torch', at, r)]


# ======================================================================= rozstawienie
def grobowiec():
    o, l = [], []
    o += [O('schody_w_dol', (3.0, 2.5), 'schody z krypty na cmentarzu; gracz pojawia się u ich stóp (E)'),
          O('posag_straznika_1', (6.5, 2.5), 'strażnik po prawej ręce wchodzącego'),
          O('posag_straznika_2', (6.5, 6.5), 'strażnik bez głowy, ukruszony'),
          O('plaskorzezba_1', (12.5, 1.5), 'procesja ku słońcu – tylna ściana przedsionka'),
          O('urna_1', (9.5, 1.5)), O('urna_2', (10.5, 1.5)), O('urna_3', (15.5, 11.5), 'rozbita'),
          O('pajeczyna_rog_1', (1.5, 1.5), 'narożnik u-/v-'),
          # Ossuary Gallery – nisze wzdłuż wysokiej tylnej ściany
          O('nisza_kosci_1', (20.0, 1.5)), O('nisza_kosci_2', (23.0, 1.5)), O('nisza_kosci_1', (30.0, 1.5)),
          O('nisza_kosci_2', (33.0, 1.5)), O('nisza_kosci_1', (36.0, 1.5)),
          O('urna_2', (19.5, 4.5)), O('urna_1', (37.5, 9.5)), O('urna_3', (25.5, 9.5), 'rozbita'),
          O('pajeczyna_rog_2', (38.5, 1.5), 'narożnik przy ścianie u+ – tylko w rogu v-'),
          # Hall of Columns – dwa rzędy kolumn (v=19 i v=32), sarkofagi między nimi
          ]
    for u in (14, 18, 22, 26, 30, 34):
        o.append(O('kolumna_1', (u + .5, 19.5)))
        o.append(O('kolumna_2' if u == 26 else 'kolumna_1', (u + .5, 32.5), 'złamana, kawałek leży obok' if u == 26 else ''))
    for u, k in ((16, 1), (20, 1), (24, 2), (28, 1), (32, 3)):
        o.append(O(f'sarkofag_{k}', (u + .5, 25.0), {2: 'otwarty i pusty', 3: 'wieko zsunięte na ziemię'}.get(k, '')))
    for u in (18, 30):
        o.append(O('sarkofag_1', (u + .5, 28.0)))
    o += [O('plaskorzezba_2', (20.5, 15.5), 'procesja – tylna ściana sali kolumn'),
          O('plaskorzezba_1', (10.5, 17.5), 'procesja – lewa ściana sali (przy wylocie korytarza)', dir=2),
          O('pajeczyna_rog_1', (10.5, 15.5)), O('urna_2', (37.5, 35.5)), O('urna_1', (11.5, 36.5)),
          # West Passage i zawał
          O('gruz_3', (3.5, 28.0), 'zawał zamyka zejście do komory'), O('gruz_1', (5.5, 27.5)), O('gruz_1', (5.5, 28.5)),
          O('pajeczyna_rog_2', (2.5, 13.5)),
          # Buried Chamber
          O('gruz_2', (3.0, 30.0), 'rumowisko po wewnętrznej stronie zawału'),
          O('skrzynia_grobowa', (3.5, 36.5), state='closed'), O('urna_3', (7.5, 37.5), 'rozbita'), O('urna_1', (2.5, 33.5)),
          # Stair Down
          O('zejscie_w_dol', (32.5, 38.0), 'schody w dół do Sunken Halls (link)'),
          ]
    for at, dr in (((5.5, 1.5), 1), ((1.5, 8.5), 2), ((26.5, 1.5), 1), ((38.5, 5.5), 1)):
        pass
    for at, dr, r in (((5.5, 1.5), 1, 4), ((1.5, 8.5), 2, 3.5), ((26.5, 1.5), 1, 4), ((16.5, 1.5), 1, 3.5),
                      ((14.5, 15.5), 1, 4), ((36.5, 15.5), 1, 4), ((10.5, 20.5), 2, 4), ((10.5, 30.5), 2, 4),
                      ((2.5, 19.5), 2, 3.5), ((30.5, 37.5), 2, 3)):
        a, b = torch(at, dr, r); o += a; l += b
    for at in ((24.5, 28.5), (12.5, 25.5), (36.5, 25.5)):
        o.append(O('kandelabr', at, 'świece w środku sali'))
        l.append(L('candle', at, 2.5))
    l += [L('candle', (24.5, 23.5), 1.6, 'świece na otwartym sarkofagu'),
          L('candle', (4.5, 36.5), 1.6, 'ogarki przy skrzyni za zawałem')]
    mobs = [M('skeleton', (28, 6), 3, 2, 'galeria ossuarium'),
            M('skeleton', (20, 22), 2, 2, 'sala kolumn – przy pierwszym rzędzie'),
            M('skeleton', (30, 30), 3, 2, 'sala kolumn – przed zejściem'),
            M('skeleton', (3.5, 22), 1, 1, 'korytarz zachodni'),
            M('skeleton', (6, 33.5), 2, 1, 'komora za zawałem')]
    loot = [T((3.5, 36.5), 'chest', 'skrzynia_grobowa w komorze za zawałem – dojście tylko drzwiami z sali kolumn')]
    return o, mobs, l, loot


def grobowiec_2():
    o, l = [], []
    o += [O('schody_w_dol', (3.0, 2.5), 'te same schody od dołu: prowadzą na poziom 1 (link stairs_up)'),
          O('pajeczyna_rog_1', (1.5, 1.5)),
          O('wodospad_scienny', (12.0, 5.5), 'woda z kamiennej rynny w tylnej ścianie spada do niecki'),
          O('plaskorzezba_3', (1.5, 14.5), 'łódź na falach – lewa ściana zalanej krypty', dir=2),
          O('plaskorzezba_3', (21.5, 5.5), 'łódź – tylna ściana zalanej krypty'),
          O('sarkofag_3', (6.5, 12.0), 'zatopiony, wieko w wodzie'), O('sarkofag_1', (16.5, 12.0), 'zatopiony'),
          O('kolumna_1', (8.5, 16.5)), O('kolumna_2', (23.5, 13.5), 'złamana, kawałek w wodzie'),
          O('kolumna_1', (14.5, 21.5)),
          O('urna_3', (22.5, 7.5), 'rozbita'), O('urna_1', (25.5, 23.5)), O('urna_2', (2.5, 23.5)),
          # Mourners' Passage
          O('urna_1', (34.5, 23.5)), O('pajeczyna_rog_2', (27.5, 9.5)),
          # Lord's Tomb
          O('plaskorzezba_3', (27.5, 26.5), 'łódź – tylna ściana komnaty grobowej'),
          O('oltarz', (30.0, 30.5), 'ołtarz ze świecami i całunem, u wezgłowia'),
          O('sarkofag_pana', (30.0, 33.5), state='closed'),
          O('kandelabr', (25.5, 30.5)), O('kandelabr', (34.5, 30.5)), O('kandelabr', (25.5, 36.5)), O('kandelabr', (34.5, 36.5)),
          O('skrzynia_grobowa', (32.5, 36.5), 'skarb pana rodu', state='closed'),
          O('sarkofag_1', (16.5, 30.0)), O('sarkofag_1', (20.5, 30.0)), O('urna_2', (37.5, 37.5)),
          O('pajeczyna_rog_1', (14.5, 26.5)),
          # krata i katakumby za nią
          O('krata_zelazna', (6.0, 30.5), 'zamknięta – na później (klucz_grobowca)', state='closed'),
          O('nisza_kosci_1', (3.0, 31.5)), O('nisza_kosci_2', (10.0, 31.5)),
          O('sarkofag_1', (3.5, 35.0)), O('sarkofag_2', (9.5, 35.0), 'otwarty i pusty'), O('urna_1', (11.5, 37.5)),
          ]
    for at, dr, r in (((5.5, 1.5), 1, 3.5), ((19.5, 5.5), 1, 4), ((1.5, 9.5), 2, 4), ((1.5, 19.5), 2, 4),
                      ((31.5, 9.5), 1, 3.5), ((31.5, 18.5), 2, 3.5), ((16.5, 26.5), 1, 4), ((37.5, 26.5), 1, 4),
                      ((5.5, 26.5), 2, 3)):
        a, b = torch(at, dr, r); o += a; l += b
    l += [L('candle', (25.5, 30.5), 1.6), L('candle', (34.5, 30.5), 1.6), L('candle', (25.5, 36.5), 1.6),
          L('candle', (34.5, 36.5), 1.6), L('candle', (30.0, 30.5), 1.6, 'świece na ołtarzu'),
          L('candle', (6.5, 33.5), 1.6, 'świeca za kratą – żeby było widać katakumby')]
    mobs = [M('zombie', (12, 14), 3, 3, 'wolne zombie w wodzie'), M('zombie', (21, 21), 2, 2),
            M('skeleton', (32.5, 16), 2, 1, 'korytarz żałobników'),
            M('skeleton', (20, 34), 3, 2, 'straż komnaty grobowej'), M('zombie', (36, 27.5), 1, 1)]
    loot = [T((32.5, 36.5), 'chest', 'skrzynia_grobowa na podwyższeniu przy sarkofagu pana')]
    return o, mobs, l, loot


def jaskinia():
    o, l = [], []
    o += [O('glaz_jaskinia_1', (6.5, 4.5), 'głaz z mchem przy wylocie'), O('stalagmit_1', (11.5, 3.5)),
          O('glaz_jaskinia_2', (14.0, 11.0)), O('kosci_zwierzat', (8.5, 12.5), 'kozica górska'),
          O('kaluza_1', (12.5, 6.5)), O('stalagmit_2', (3.5, 9.5)), O('glaz_jaskinia_3', (16.5, 8.5)),
          # Winding Gallery
          O('stalagmit_3', (19.5, 5.5)), O('naciek_1', (21.5, 7.5)), O('stalagmit_1', (22.5, 5.5)),
          O('stalagmit_2', (24.5, 11.5)), O('naciek_2', (29.5, 12.5)), O('grzyby_swiecace_1', (23.5, 14.5)),
          O('stalagmit_1', (26.5, 16.5)), O('kosci_zwierzat', (22.5, 18.5), 'nietoperz'),
          # Dripstone Bend
          O('naciek_1', (11.5, 23.5)), O('stalagmit_3', (14.5, 25.5)), O('naciek_2', (9.5, 25.5)),
          O('stalagmit_2', (12.5, 29.5)), O('grzyby_swiecace_2', (11.5, 31.5)), O('kaluza_1', (14.5, 34.5)),
          # Still Pool
          O('stalagmit_4', (35.0, 25.0)), O('stalagmit_2', (19.5, 26.5)), O('glaz_jaskinia_3', (36.5, 31.5)),
          O('kaluza_2', (31.0, 35.0)), O('grzyby_swiecace_1', (17.5, 31.5)), O('stalagmit_1', (24.5, 22.5)),
          O('kosci_zwierzat', (19.5, 35.5)),
          # Shaft Down
          O('szyb_w_dol', (32.0, 38.0), 'szyb z kołowrotem; zejście na poziom 2 (link)'),
          O('latarnia_gornika', (29.5, 36.5), 'latarnia górników przy szybie'),
          ]
    l += [L('daylight', (4.0, 2.5), 6, 'światło dnia z otworu wejścia'),
          L('fungus', (23.5, 14.5), 2.5), L('fungus', (11.5, 31.5), 2.5), L('fungus', (17.5, 31.5), 2.5),
          L('torch', (29.5, 36.5), 3.5, 'latarnia_gornika')]
    mobs = [M('bat', (10, 8), 3, 3, 'nietoperze pod stropem wylotu'),
            M('spider_cave', (26, 12.5), 2, 1, 'na wyższym dnie galerii'),
            M('bat', (13, 31), 2, 2), M('spider_cave', (22, 33), 2, 2, 'brzeg jeziorka')]
    return o, mobs, l, []


def jaskinia_2():
    o, l = [], []
    o += [O('drabina_linowa', (4.5, 2.5), 'drabina z szybu w stropie (link shaft_up)'),
          O('stalagmit_2', (8.5, 3.5)), O('glaz_jaskinia_2', (12.0, 9.0)), O('stalagmit_3', (25.5, 3.5)),
          O('stalagmit_1', (30.5, 5.5)), O('naciek_1', (34.5, 8.5)), O('stalagmit_4', (6.0, 9.0)),
          O('kosci_zwierzat', (24.5, 12.5)),
          O('kladka_linowa', (20.5, 17.0), 'kafle pod kładką są w planie podłogą (.), generator rysuje pod nimi otchłań'),
          O('latarnia_gornika', (19.5, 13.5), 'przy słupku kładki'), O('latarnia_gornika', (21.5, 19.5), 'drugi koniec kładki'),
          # Crystal Hollow
          O('krysztaly_2', (12.5, 26.5)), O('krysztaly_1', (17.5, 23.5)), O('krysztaly_3', (24.5, 25.5)),
          O('krysztaly_2', (28.5, 30.5)), O('krysztaly_1', (9.5, 31.5)), O('krysztaly_3', (22.5, 35.5)),
          O('krysztaly_1', (31.5, 26.5)), O('grzyby_swiecace_1', (15.5, 31.5)), O('grzyby_swiecace_2', (26.5, 34.5)),
          O('stalagmit_2', (19.5, 30.5)), O('naciek_2', (14.5, 35.5)),
          # Spider Nest – sieć zamyka wejście (2 kafle szerokości: v=34 i v=35)
          O('pajeczyna_jaskinia_1', (35.0, 34.5), 'gęsta sieć – zamyka gniazdo (do przecięcia)'),
          O('pajeczyna_jaskinia_2', (35.0, 35.5)),
          O('kokon_1', (36.5, 24.5)), O('kokon_2', (38.5, 28.5)), O('kokon_1', (38.5, 32.5)),
          O('skrzynia_gornika', (37.5, 26.5), 'zgubiona skrzynia górnika w gnieździe', state='closed'),
          # Old Mine Tunnel
          O('tunel_kopalni', (1.5, 32.5), 'obudowany wylot tunelu górników (link tunnel)', dir=2),
          O('latarnia_gornika', (4.5, 31.5)),
          ]
    l += [L('torch', (19.5, 13.5), 3.5), L('torch', (21.5, 19.5), 3.5), L('torch', (4.5, 31.5), 3),
          L('fungus', (10.5, 4.5), 2.5, 'grzyby na skale przy szybie'),
          L('crystal', (12.5, 26.5), 3.5), L('crystal', (17.5, 23.5), 3), L('crystal', (24.5, 25.5), 3),
          L('crystal', (28.5, 30.5), 3.5), L('crystal', (9.5, 31.5), 3), L('crystal', (22.5, 35.5), 3),
          L('crystal', (31.5, 26.5), 3), L('fungus', (15.5, 31.5), 2.5), L('fungus', (26.5, 34.5), 2.5),
          L('fungus', (37.5, 30.5), 2, 'słaba poświata w gnieździe')]
    o.append(O('grzyby_swiecace_2', (37.5, 30.5)))
    o.append(O('grzyby_swiecace_1', (10.5, 4.5)))
    mobs = [M('bat', (22, 9), 3, 3, 'nad brzegiem przepaści'), M('spider_cave', (30, 9), 2, 2),
            M('spider_crystal', (20, 28), 3, 2), M('spider_crystal', (28, 33), 2, 2),
            M('spider_cave', (37.5, 30), 3, 1, 'gniazdo'), M('spider_venom', (37.5, 34), 1, 1, 'matka gniazda')]
    loot = [T((37.5, 26.5), 'chest', 'skrzynia_gornika w gnieździe pająków – za siecią')]
    return o, mobs, l, loot


def jaskinia_3():
    o, l = [], []
    o += [O('tunel_kopalni', (36.5, 1.5), 'wylot tunelu z poziomu 2 (link tunnel)'),
          O('latarnia_gornika', (34.5, 4.5)),
          O('zyla_rudy_2', (5.5, 9.5), 'na półce (poziom 3) – widać, nie da się wejść', state='full'),
          ]
    # tory: wzdłuż v=14 (dir 2: odcinki 2×1) od u=8 do u=31, zakręt i w dół wzdłuż u=8 do v=29
    for u in range(9, 31, 2):
        o.append(O('tory_1', (u + 1.0, 14.5), dir=2))
    o.append(O('tory_2', (8.5, 15.0), 'zakręt'))
    for v in range(16, 30, 2):
        o.append(O('tory_1', (8.5, v + 1.0)))
    o += [O('wozek_gorniczy', (20.5, 14.5), 'wózek z rudą na torach'),
          O('zyla_rudy_1', (4.5, 18.5), dir=2, state='full'), O('zyla_rudy_2', (4.5, 25.5), dir=2, state='mined'),
          O('zyla_rudy_1', (19.5, 23.5), 'na froncie filara', state='full'), O('zyla_rudy_2', (24.5, 19.5), 'na froncie filara', dir=2, state='full'),
          O('zyla_rudy_1', (20.5, 7.5), state='mined'),
          O('glaz_jaskinia_3', (30.5, 10.5)), O('stalagmit_1', (12.5, 27.5)), O('glaz_jaskinia_2', (32.0, 22.0)),
          O('kaluza_2', (27.0, 27.0)), O('kosci_zwierzat', (14.5, 11.5)),
          # Miner's Camp
          O('oboz_gornika', (9.0, 35.0), 'legowisko, zgaszone ognisko, plecak, kilof'),
          O('latarnia_gornika', (12.5, 33.5)), O('skrzynia_gornika', (5.5, 33.5), state='closed'),
          # Ore Drift
          O('zyla_rudy_1', (29.5, 35.5), 'bogata żyła', dir=2, state='full'), O('zyla_rudy_2', (29.5, 36.5), dir=2, state='full'),
          O('skrzynia_gornika', (32.5, 36.5), 'skrzynia górnika na końcu chodnika', state='closed'),
          O('latarnia_gornika', (34.5, 34.5)),
          ]
    l += [L('torch', (34.5, 4.5), 3.5), L('torch', (12.5, 12.5), 4, 'latarnia na haku przy torach'),
          L('torch', (28.5, 24.5), 4, 'latarnia na haku'), L('torch', (12.5, 33.5), 3.5), L('torch', (34.5, 34.5), 3),
          L('fungus', (6.5, 22.5), 2.5)]
    o += [O('latarnia_gornika', (12.5, 12.5), 'na haku przy torach'), O('latarnia_gornika', (28.5, 24.5)),
          O('grzyby_swiecace_1', (6.5, 22.5))]
    mobs = [M('bat', (10, 24), 3, 3), M('spider_venom', (29, 27), 2, 2), M('spider_cave', (27, 11), 2, 2),
            M('spider_cave', (31, 34.5), 1, 1, 'chodnik rudy')]
    loot = [T((5.5, 33.5), 'chest', 'skrzynia_gornika w opuszczonym obozie'),
            T((32.5, 36.5), 'chest', 'skrzynia_gornika na końcu chodnika rudy')]
    return o, mobs, l, loot


FILL = {'grobowiec': grobowiec, 'grobowiec_2': grobowiec_2, 'jaskinia': jaskinia, 'jaskinia_2': jaskinia_2,
        'jaskinia_3': jaskinia_3}

# komnaty celowo zamknięte w fazie 1 (widać je, ale wejście blokuje obiekt)
LOCKED = {'grobowiec_2': {'Sealed Catacombs'}}


# ======================================================================= geometria
def foot(o):
    w, d = PROPS[o['prop']][:2]
    if o.get('dir', 1) == 2:
        w, d = d, w
    u0, v0 = o['at'][0] - w / 2, o['at'][1] - d / 2
    assert abs(u0 - round(u0)) < 1e-6 and abs(v0 - round(v0)) < 1e-6, (o, 'środek nie pasuje do podstawy')
    u0, v0 = int(round(u0)), int(round(v0))
    return [(u, v) for v in range(v0, v0 + d) for u in range(u0, u0 + w)], (u0, v0, w, d)


def lvl(c):
    return int(c) if c in '123' else 0


def validate(js):
    rows = js['rows']; W, H = js['size']; tag = js['id']
    E, Wn = [], []
    at = lambda u, v: rows[v][u] if 0 <= u < W and 0 <= v < H else '#'
    blocked = {}
    gates = set()   # sieć pająków: blokuje, dopóki gracz jej nie przetnie – dla dojścia traktowana jak brama
    for o in js['objects']:
        p = o['prop']
        if p not in PROPS:
            E.append(f'{tag}: nieznany obiekt {p}'); continue
        w, d, blk, wall = PROPS[p][:4]
        tiles, (u0, v0, ww, dd) = foot(o)
        ok_ch = '_.' if p == 'kladka_linowa' else ('w~.' if p == 'wodospad_scienny' else '.123/~E')
        lv = {lvl(at(u, v)) for u, v in tiles if at(u, v) != '/'}
        for u, v in tiles:
            if at(u, v) not in ok_ch:
                E.append(f'{tag}: {p} {o["at"]} – kafel ({u},{v}) = {at(u, v)!r}')
        if len(lv) > 1:
            E.append(f'{tag}: {p} {o["at"]} stoi na dwóch poziomach')
        if wall:
            if 'pajeczyna_rog' in p:
                u, v = tiles[0]
                if not (at(u - 1, v) == '#' or at(u, v - 1) == '#'):
                    E.append(f'{tag}: {p} {o["at"]} nie stoi przy ścianie')
            elif o.get('dir', 1) == 1:
                if any(at(u, v0 - 1) != '#' for u in range(u0, u0 + ww)):
                    E.append(f'{tag}: {p} {o["at"]} (dir 1) – brak ściany za plecami (v={v0 - 1})')
            else:
                if any(at(u0 - 1, v) != '#' for v in range(v0, v0 + dd)):
                    E.append(f'{tag}: {p} {o["at"]} (dir 2) – brak ściany za plecami (u={u0 - 1})')
        if blk:
            for t in tiles:
                if p.startswith('pajeczyna_jaskinia'):
                    gates.add(t); continue
                if t in blocked:
                    E.append(f'{tag}: {p} {o["at"]} nachodzi na {blocked[t]}')
                blocked[t] = p
    # dojście z blokującymi obiektami
    WALK = '.123/~E'
    start = (int(js['entry'][0]), int(js['entry'][1]))
    seen = {start}; q = deque([start])
    while q:
        u, v = q.popleft()
        a = at(u, v)
        for du, dv in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nu, nv = u + du, v + dv
            b = at(nu, nv)
            if (nu, nv) in seen or b not in WALK or (nu, nv) in blocked:
                continue
            if a != '/' and b != '/' and lvl(a) != lvl(b):
                continue
            seen.add((nu, nv)); q.append((nu, nv))

    def reach_adj(u, v):
        return any((u + a, v + b) in seen for a, b in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)))
    ex = tuple(js['exit'])
    if ex not in seen:
        E.append(f'{tag}: exit {ex} niedostępny')
    for k in js['links']:
        if not reach_adj(*k['at']):
            E.append(f'{tag}: przejście {k["kind"]} {k["at"]} niedostępne')
    for x in js['loot']:
        u, v = int(x['at'][0]), int(x['at'][1])
        if not reach_adj(u, v):
            E.append(f'{tag}: skrzynia {x["at"]} niedostępna (z obiektami)')
    for m in js['mobs']:
        u, v = int(m['at'][0]), int(m['at'][1])
        if (u, v) not in seen:
            E.append(f'{tag}: mob {m["kind"]} {m["at"]} poza dostępnym obszarem / na obiekcie')
    for r in js['rooms']:
        u0, v0, u1, v1 = r['rect']
        ok = any((u, v) in seen for u in range(u0, u1 + 1) for v in range(v0, v1 + 1))
        if not ok and r['name'] not in LOCKED.get(tag, ()):
            E.append(f'{tag}: komnata {r["name"]} niedostępna z obiektami')
    # zasłanianie: ściany + wysokie obiekty
    occ = P.occlusion(js)
    tall = {t for o in js['objects'] if PROPS[o['prop']][4] >= TALL for t in foot(o)[0]}

    def hidden(u, v):
        if occ[v][u] == 2:
            return 'ściana'
        if any((u + a, v + a) in tall for a in (1, 2)):
            return 'wysoki obiekt'
        return None
    for name, items in (('skrzynia', js['loot']), ('mob', js['mobs']), ('przejście', js['links'])):
        for x in items:
            u, v = int(x['at'][0]), int(x['at'][1])
            h = hidden(u, v)
            if h:
                E.append(f'{tag}: {name} {x["at"]} zasłonięty ({h})')
            elif occ[v][u] == 1:
                Wn.append(f'{tag}: {name} {x["at"]} częściowo zasłonięty')
    for o in js['objects']:
        p = o['prop']
        if p in ('sarkofag_pana', 'krata_zelazna', 'kladka_linowa', 'oltarz', 'wodospad_scienny') or p.startswith('plaskorzezba'):
            hid = [t for t in foot(o)[0] if hidden(*t)]
            if hid:
                Wn.append(f'{tag}: kluczowy obiekt {p} {o["at"]} – zasłonięte kafle {hid}')
    # światła w komnatach
    for r in js['rooms']:
        u0, v0, u1, v1 = r['rect']
        if not any(u0 - 1 <= x['at'][0] <= u1 + 2 and v0 - 1 <= x['at'][1] <= v1 + 2 for x in js['lights']):
            Wn.append(f'{tag}: komnata {r["name"]} bez światła')
    free = sum(c in WALK for r in rows for c in r) - len(seen)
    return E, Wn, seen, blocked, free


def build():
    plans = P.main(write_json=False)
    out = {}
    for pid, (js, route) in plans.items():
        o, m, l, t = FILL[pid]()
        js['objects'], js['mobs'], js['lights'], js['loot'] = o, m, l, t
        js['note'] = ('Faza 1. Rozszerzenia formatu: level, links, objects[].dir, objects[].state – opis w README. '
                      'Kafle pod kładką linową są w rows podłogą (.), generator rysuje pod nimi otchłań.')
        out[pid] = (js, route)
    return out


if __name__ == '__main__':
    res = build()
    allE = []
    for pid, (js, route) in res.items():
        E, Wn, seen, blocked, free = validate(js)
        allE += E
        for e in E:
            print('ERROR', e)
        for w in Wn:
            print('WARN ', w)
        print(f'{pid}: obiektów {len(js["objects"])}, grup mobów {len(js["mobs"])}, świateł {len(js["lights"])}, '
              f'skrzyń {len(js["loot"])}, kafli odciętych (z obiektami) {free}')
    if '--write' in sys.argv and not allE:
        for pid, (js, route) in res.items():
            with open(os.path.join(ROOT, 'plany', f'{pid}.json'), 'w', encoding='utf-8') as f:
                json.dump(js, f, ensure_ascii=False, indent=1)
        print('zapisano plany/*.json')
