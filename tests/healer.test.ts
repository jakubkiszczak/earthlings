import { describe, expect, it } from 'vitest';
import { CLASSES, classAllowed, RACE_CLASSES, baseAttributes, defaultLook } from '../src/logic/character';
import { healAmount, isUndead, skillsOf } from '../src/logic/combat';
import { equipError, ITEMS, startInventory } from '../src/logic/items';
import { classActions } from '../src/logic/actions';

describe('krasnolud', () => {
  it('klasy z arkusza (bez łowcy)', () => {
    expect(RACE_CLASSES.dwarf).toEqual(['warrior', 'wizard', 'shaman', 'healer', 'champion', 'paladin']);
    expect(classAllowed('dwarf', 'hunter')).toBe(false);
    expect(classAllowed('elf', 'healer')).toBe(true);
    expect(baseAttributes('dwarf', 'warrior').vit).toBe(CLASSES.warrior.base.vit + 2);
  });
  it('mężczyzna domyślnie z długą brodą', () => {
    expect(defaultLook('dwarf', 'male').beard).toBe('long');
    expect(defaultLook('dwarf', 'female').beard).toBe('none');
  });
});

describe('uzdrowiciel', () => {
  it('umiejętności: Leczenie i Błogosławieństwo siły; unik na kółku', () => {
    expect(skillsOf('healer', 'human').map((s) => s.id)).toEqual(['heal', 'bless']);
    expect(classActions('healer')).toContain('dash');
  });
  it('Leczenie: 30, +2% za każdy punkt Inteligencji ponad 20; nieumarli to szkielet i zombie', () => {
    expect(healAmount(20)).toBe(30);
    expect(healAmount(30)).toBe(36);
    expect(healAmount(70)).toBe(60);
    expect(isUndead('skeleton')).toBe(true);
    expect(isUndead('zombie')).toBe(true);
    expect(isUndead('wolf')).toBe(false);
  });
  it('start z maczugą; może używać lasek, nie mieczy', () => {
    expect(startInventory('healer').eq.weapon).toBe('mace1');
    expect(ITEMS.mace1.blunt).toBe(true);
    expect(equipError(ITEMS.staff1, 1, 'healer')).toBeNull();
    expect(equipError(ITEMS.staff1, 1, 'wizard')).toBeNull();
    expect(equipError(ITEMS.sword1, 1, 'healer')).not.toBeNull();
    expect(equipError(ITEMS.mace1, 1, 'wizard')).not.toBeNull();
  });
});

describe('broń dwuręczna', () => {
  it('laska zdejmuje tarczę do plecaka; do laski nie da się założyć tarczy', async () => {
    const { equipFromBag, startInventory: si } = await import('../src/logic/items');
    const inv = si('healer');
    inv.eq.shield = 'shield1';
    inv.bag[0] = 'staff1';
    expect(equipFromBag(inv, 0, 1, 'healer')).toBeNull();
    expect(inv.eq.weapon).toBe('staff1');
    expect(inv.eq.shield).toBeNull();
    expect(inv.bag).toContain('shield1');
    const i2 = inv.bag.indexOf('shield1');
    expect(equipFromBag(inv, i2, 1, 'warrior')).toMatch(/two-handed/);
  });
});

describe('Leczenie – opis', () => {
  it('nie leczy żywych potworów', () => {
    expect(skillsOf('healer', 'human')[0].desc).toMatch(/never healed/);
  });
});
