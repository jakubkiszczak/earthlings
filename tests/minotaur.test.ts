import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { CLASSES, RACES, RACE_CLASSES, baseAttributes, canHaveBeard } from '../src/logic/character';
import { SKILLS, START_WEAPON, damageRange } from '../src/logic/combat';
import { toolReach } from '../src/logic/crafting';
import { ITEMS, classOk, equipError, startInventory, twoHanded } from '../src/logic/items';
import { classActions } from '../src/logic/actions';

describe('minotaur', () => {
  it('rasa i klasa: premia +3 Siły i +2 Witalności, tylko klasa Minotaur, bez brody', () => {
    expect(RACES.minotaur.bonus).toMatchObject({ str: 3, vit: 2 });
    expect(RACE_CLASSES.minotaur).toEqual(['minotaur']);
    const a = baseAttributes('minotaur', 'minotaur');
    expect(a.str).toBe(CLASSES.minotaur.base.str + 3);
    expect(a.vit).toBe(CLASSES.minotaur.base.vit + 2);
    expect(canHaveBeard('minotaur', 'male')).toBe(false);
  });

  it('startuje z toporem bojowym (dwuręczny) i przepaską; obrażenia z Siły', () => {
    const inv = startInventory('minotaur');
    expect(inv.eq.weapon).toBe('maxe1');
    expect(inv.eq.legs).toBe('mlegs1');
    expect(twoHanded(ITEMS.maxe1)).toBe(true);
    expect(START_WEAPON.minotaur.name).toBe('Battle Axe');
    const [lo] = damageRange('minotaur', { str: 30, dex: 10, vit: 20, ene: 10, luc: 0 }, START_WEAPON.minotaur);
    expect(lo).toBe(10 + 15);
  });

  it('Rotatoro: 50 many, odnowienie 10 s, 150% obrażeń w promieniu 2 kafli', () => {
    const s = SKILLS.minotaur.find((x) => x.id === 'rotatoro')!;
    expect(s).toMatchObject({ name: 'Rotatoro', mana: 50, cd: 10 });
    expect(BALANCE.rotatoro).toMatchObject({ radius: 64, mult: 1.5 });
    expect(classActions('minotaur')).toContain('rotatoro');
    expect(classActions('minotaur')).toContain('dash');       // szarża zamiast uniku
  });

  it('szarża: 4 kafle, powalenie na 2 s', () => {
    expect(BALANCE.charge.dist).toBe(4 * 32);
    expect(BALANCE.charge.stun).toBe(2);
  });

  it('przedmioty dedykowane: tylko minotaur je nosi, minotaur nie nosi zwykłego stroju', () => {
    for (const id of ['maxe2', 'mhelm1', 'marmor3', 'mlegs2', 'mgloves1', 'mboots3']) {
      expect(classOk(ITEMS[id], 'minotaur')).toBe(true);
      expect(classOk(ITEMS[id], 'warrior')).toBe(false);
    }
    for (const id of ['helm1', 'armor2', 'legs1', 'gloves1', 'boots1', 'sword1', 'shield1']) expect(classOk(ITEMS[id], 'minotaur')).toBe(false);
    expect(equipError(ITEMS.armor1, 1, 'minotaur')).toMatch(/Not for Minotaurs/);
    for (const id of ['ring1', 'amulet1']) expect(classOk(ITEMS[id], 'minotaur')).toBe(true);
  });

  it('topór minotaura ścina drzewa (także założony): zasięg 3 / 6 / 10', () => {
    expect(toolReach(['maxe1'], 'axe')).toBe(3);
    expect(toolReach([null, 'maxe2'], 'axe')).toBe(6);
    expect(toolReach(['maxe3', 'axe'], 'axe')).toBe(10);
    expect(toolReach(['maxe3'], 'rod')).toBe(0);
  });
});

describe('minotaur – przypisania', () => {
  it('domyślne klawisze z jedną umiejętnością', async () => {
    const { defaultBinds } = await import('../src/logic/actions');
    const b = defaultBinds('minotaur');
    expect(b.RMB).toBe('rotatoro');
    expect(b['1']).toBe('rotatoro');
  });
});
