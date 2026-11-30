import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { critChance, fireboltDamage } from '../src/logic/combat';
import { casterEnd, casterFrameAt, projectileRow, type SpellsMeta } from '../src/game/spells';
import { BALANCE } from '../src/data/balance';
import { parseSave } from '../src/logic/save';
import { baseAttributes } from '../src/logic/character';

const meta = JSON.parse(readFileSync('assets/art/fx/spells/spells.json', 'utf8')) as SpellsMeta;

describe('czary czarodzieja (paczka)', () => {
  it('Firebolt: 4 s rzucania, 30 + 50% od ognia, podpalenie 3 s × 10, 25 many', () => {
    expect(BALANCE.firebolt.castTime).toBe(4);
    expect(fireboltDamage()).toBe(45);
    expect(BALANCE.firebolt.burnTime * BALANCE.firebolt.burnDps).toBe(30);
    expect(BALANCE.firebolt.mana).toBe(25);
  });
  it('oś czasu: magiczny pocisk – zamach (6), wymach (13), potem stanie', () => {
    const sp = meta.spells.magic_bolt;
    expect(casterFrameAt(sp, 0.1)).toBe(6);
    expect(casterFrameAt(sp, 0.9)).toBe(13);
    expect(casterFrameAt(sp, 1.4)).toBe('idle');
    expect(casterEnd(meta.spells.magic_shield)).toBeCloseTo(1.15);
  });
  it('wiersz pocisku: 0 = wschód, zgodnie z ruchem wskazówek co 22,5°', () => {
    expect(projectileRow(1, 0)).toBe(0);
    expect(projectileRow(0, 1)).toBe(4);
    expect(projectileRow(-1, 0)).toBe(8);
    expect(projectileRow(0, -1)).toBe(12);
  });
});

describe('Szczęście (atrybut)', () => {
  it('krytyk: 0,5% za punkt, maks. 50%', () => {
    expect(critChance(5)).toBe(2.5);
    expect(critChance(40)).toBe(20);
    expect(critChance(500)).toBe(50);
  });
  it('każda klasa zaczyna z 5 Szczęścia; stary zapis bez Szczęścia – 0 rozdzielonych punktów', () => {
    expect(baseAttributes('human', 'wizard').luc).toBe(5);
    const old = { version: 1, chars: [{ id: 'a', name: 'Old', race: 'human', cls: 'warrior', look: {}, alloc: { str: 1, dex: 2, vit: 3, ene: 4 }, level: 1, exp: 0, gold: 0, pos: null, created: 0, played: 0 }] };
    expect(parseSave(JSON.stringify(old)).chars[0].alloc).toEqual({ str: 1, dex: 2, vit: 3, ene: 4, luc: 0 });
  });
});
