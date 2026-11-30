import { describe, expect, it } from 'vitest';
import { classAllowed, RACE_CLASSES, baseAttributes, defaultLook } from '../src/logic/character';
import { healAmount, isUndead, SKILLS } from '../src/logic/combat';
import { equipError, ITEMS, startInventory } from '../src/logic/items';
import { classActions } from '../src/logic/actions';

describe('krasnolud', () => {
  it('klasy: wojownik, czarodziej, uzdrowiciel (bez łowcy)', () => {
    expect(RACE_CLASSES.dwarf).toEqual(['warrior', 'wizard', 'healer']);
    expect(classAllowed('dwarf', 'hunter')).toBe(false);
    expect(classAllowed('elf', 'healer')).toBe(true);
    expect(baseAttributes('dwarf', 'warrior').vit).toBe(23);
  });
  it('mężczyzna domyślnie z długą brodą', () => {
    expect(defaultLook('dwarf', 'male').beard).toBe('long');
    expect(defaultLook('dwarf', 'female').beard).toBe('none');
  });
});

describe('uzdrowiciel', () => {
  it('umiejętności: Leczenie i Błogosławieństwo siły; unik na kółku', () => {
    expect(SKILLS.healer.map((s) => s.id)).toEqual(['heal', 'bless']);
    expect(classActions('healer')).toContain('dash');
  });
  it('Leczenie: 30 + Energia; nieumarli to szkielet i zombie', () => {
    expect(healAmount(20)).toBe(50);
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
