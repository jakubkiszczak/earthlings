import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { CLASSES, FURS, HORNS, LOINS, MINO_EYES, SCARS, RACES, RACE_CLASSES, UPCOMING_CLASSES, baseAttributes, canHaveBeard, normalizeLook, defaultLook } from '../src/logic/character';
import { skillsOf, isMinoWarrior } from '../src/logic/combat';
import { toolReach } from '../src/logic/crafting';
import { ITEMS, classOk, equipError, startInventory, twoHanded } from '../src/logic/items';
import { classActions, defaultBinds } from '../src/logic/actions';
import { minoRecolor } from '../src/chars/minotaur';

describe('minotaur', () => {
  it('rasa: premia +3 Siły i +2 Witalności, klasy wojownik i łowca (szaman, druid i paladyn wkrótce), bez brody', () => {
    expect(RACES.minotaur.bonus).toMatchObject({ str: 3, vit: 2 });
    expect(RACE_CLASSES.minotaur).toEqual(['warrior', 'hunter']);
    expect(UPCOMING_CLASSES.minotaur).toEqual(['shaman', 'druid', 'paladin']);
    const a = baseAttributes('minotaur', 'warrior');
    expect(a.str).toBe(CLASSES.warrior.base.str + 3);
    expect(a.vit).toBe(CLASSES.warrior.base.vit + 2);
    expect(canHaveBeard('minotaur', 'male')).toBe(false);
  });

  it('wygląd: 5 kolorów sierści i 7 rodzajów rogów, domyślnie brązowa sierść i oba rogi', () => {
    expect(FURS.map((f) => f.id).sort()).toEqual(['black', 'brown', 'grey', 'spotted', 'white']);
    expect(HORNS).toHaveLength(7);
    const l = normalizeLook('minotaur', defaultLook('minotaur'));
    expect(l).toMatchObject({ fur: 'brown', horns: 'both' });
    expect(normalizeLook('minotaur', { ...l, fur: 'pink', horns: 'filed' })).toMatchObject({ fur: 'brown', horns: 'filed' });
  });

  it('wojownik startuje z toporem bojowym (dwuręczny) i przepaską; łowca – z łukiem', () => {
    const inv = startInventory('warrior', 'minotaur');
    expect(inv.eq.weapon).toBe('maxe1');
    expect(inv.eq.legs).toBe('mlegs1');
    expect(twoHanded(ITEMS.maxe1)).toBe(true);
    expect(startInventory('hunter', 'minotaur').eq.weapon).toBe('bow1');
    expect(startInventory('hunter', 'minotaur').eq.legs).toBe('mlegs1');
  });

  it('wojownik: Silny cios, Powalenie, Rotatoro (50 many, 10 s, 150% w promieniu 2 kafli) i szarża', () => {
    expect(isMinoWarrior('warrior', 'minotaur')).toBe(true);
    expect(isMinoWarrior('hunter', 'minotaur')).toBe(false);
    const ids = skillsOf('warrior', 'minotaur').map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(['power', 'knockdown', 'rotatoro', 'chain', 'flurry']));
    expect(ids).not.toContain('whirl');
    expect(skillsOf('warrior', 'minotaur').find((x) => x.id === 'rotatoro')).toMatchObject({ name: 'Rotatoro', mana: 50, cd: 10 });
    expect(BALANCE.rotatoro).toMatchObject({ radius: 64, mult: 1.5 });
    expect(classActions('warrior', 'minotaur')).toContain('rotatoro');
    expect(classActions('warrior', 'minotaur')).toContain('dash');      // szarża zamiast obrony
    expect(classActions('warrior', 'minotaur')).not.toContain('parry');
    expect(classActions('warrior', 'human')).toContain('dash');
    expect(skillsOf('hunter', 'minotaur')).toEqual(skillsOf('hunter', 'human'));
  });

  it('szarża: 4 kafle, powalenie na 2 s', () => {
    expect(BALANCE.charge.dist).toBe(4 * 32);
    expect(BALANCE.charge.stun).toBe(2);
  });

  it('przedmioty dedykowane: topór tylko dla minotaura-wojownika, strój dla minotaurów; minotaur nie nosi zwykłego stroju', () => {
    expect(classOk(ITEMS.maxe2, 'warrior', 'minotaur')).toBe(true);
    expect(classOk(ITEMS.maxe2, 'hunter', 'minotaur')).toBe(false);
    expect(classOk(ITEMS.maxe2, 'warrior', 'human')).toBe(false);
    for (const id of ['mhelm1', 'marmor3', 'mlegs2', 'mgloves1', 'mboots3']) {
      expect(classOk(ITEMS[id], 'hunter', 'minotaur')).toBe(true);
      expect(classOk(ITEMS[id], 'warrior', 'human')).toBe(false);
    }
    for (const id of ['helm1', 'armor2', 'legs1', 'gloves1', 'boots1', 'sword1', 'shield1']) expect(classOk(ITEMS[id], 'warrior', 'minotaur')).toBe(false);
    expect(classOk(ITEMS.bow1, 'hunter', 'minotaur')).toBe(true);
    expect(equipError(ITEMS.armor1, 1, 'warrior', 'minotaur')).toMatch(/Not for Minotaurs/);
    for (const id of ['ring1', 'amulet1']) expect(classOk(ITEMS[id], 'warrior', 'minotaur')).toBe(true);
  });

  it('topór minotaura ścina drzewa (także założony): zasięg 3 / 6 / 10', () => {
    expect(toolReach(['maxe1'], 'axe')).toBe(3);
    expect(toolReach([null, 'maxe2'], 'axe')).toBe(6);
    expect(toolReach(['maxe3', 'axe'], 'axe')).toBe(10);
    expect(toolReach(['maxe3'], 'rod')).toBe(0);
  });

  it('sierść: przebarwienie kolorów i ciemnych linii; łaciaty – białe futro w czarne łaty', () => {
    const k = (c: number[]) => (c[0] << 16) | (c[1] << 8) | c[2];
    const fur = [152, 96, 62], spot = [152, 96, 64];
    const brown = minoRecolor(false, {}, 'brown');
    expect(brown.get(k(spot))).toEqual(fur);                  // brązowy: łaty jak sierść
    const sp = minoRecolor(false, {}, 'spotted');
    expect(sp.get(k(fur))).toEqual([242, 238, 228]);
    expect(sp.get(k(spot))).toEqual([74, 66, 70]);
    // linia wewnętrzna: kolor × 0,35 + kontur × 0,65
    const inner = (c: number[]) => c.map((v, i) => Math.floor(v * 0.35 + [22, 16, 18][i] * 0.65));
    expect(sp.get(k(inner(fur)))).toEqual(inner([242, 238, 228]));
  });
});

describe('minotaur – przypisania', () => {
  it('domyślne klawisze wojownika: umiejętność startowa, reszta po nauce', () => {
    const b = defaultBinds('warrior', 'minotaur');
    expect(b.RMB).toBe('power');
    expect(Object.values(b)).not.toContain('rotatoro');
  });
  it('wygląd: oczy, przepaska i blizny – domyślne wg płci, nieznane wartości poprawiane', () => {
    expect(normalizeLook('minotaur', { gender: 'male' })).toMatchObject({ eyes: 'red', loin: 'red', scar: 'chest' });
    expect(normalizeLook('minotaur', { gender: 'female' })).toMatchObject({ eyes: 'pink', loin: 'red', scar: 'none' });
    expect(normalizeLook('minotaur', { gender: 'male', eyes: 'blue', loin: 'black', scar: 'eye' })).toMatchObject({ eyes: 'blue', loin: 'black', scar: 'eye' });
    expect(normalizeLook('minotaur', { gender: 'male', eyes: 'x', loin: 'x', scar: 'x' })).toMatchObject({ eyes: 'red', loin: 'red', scar: 'chest' });
    expect(normalizeLook('human', { gender: 'male' }).scar).toBeUndefined();
    expect(SCARS.filter((x) => x.id !== 'none')).toHaveLength(5);
    expect(MINO_EYES.length).toBeGreaterThanOrEqual(5);
    expect(LOINS.length).toBeGreaterThanOrEqual(5);
  });

  it('przebarwienie: kolor oczu zamienia tęczówkę i cień z PNG', () => {
    const blue = MINO_EYES.find((e) => e.id === 'blue')!;
    const k = (c: number[]) => (c[0] << 16) | (c[1] << 8) | c[2];
    const m = minoRecolor(false, {}, 'brown', { eyes: { iris: blue.iris, dark: blue.dark } });
    expect(m.get(k([214, 40, 34]))).toEqual(blue.iris);
    expect(m.get(k([120, 18, 20]))).toEqual(blue.dark);
    const f = minoRecolor(true, {}, 'brown', { eyes: { iris: blue.iris, dark: blue.dark } });
    expect(f.get(k([238, 112, 176]))).toEqual(blue.iris);
  });
});
