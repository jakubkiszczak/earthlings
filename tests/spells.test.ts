import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { critChance, expShare, fireboltDamage, teleportDist } from '../src/logic/combat';
import { casterEnd, casterFrameAt, projectileRow, type SpellsMeta } from '../src/game/spells';
import { BALANCE } from '../src/data/balance';
import { parseSave } from '../src/logic/save';
import { baseAttributes } from '../src/logic/character';

const meta = JSON.parse(readFileSync('assets/art/fx/spells/spells.json', 'utf8')) as SpellsMeta;

describe('czary czarodzieja (paczka)', () => {
  it('Firebolt: 4 s rzucania, 50 + 50% od ognia, podpalenie 3 s × 10, 25 many', () => {
    expect(BALANCE.firebolt.castTime).toBe(4);
    expect(fireboltDamage()).toBe(75);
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
    expect(parseSave(JSON.stringify(old)).chars[0].alloc).toEqual({ str: 1, dex: 2, agi: 2, vit: 3, ene: 4, luc: 0 });
  });
});

describe('teleport i doświadczenie', () => {
  it('teleport: +2% za każde 10 Inteligencji, od 20', () => {
    expect(teleportDist(15)).toBe(96);
    expect(teleportDist(20)).toBe(98);
    expect(teleportDist(30)).toBe(100);
    expect(teleportDist(60)).toBe(106);
  });
  it('dobity przez kogoś innego: doświadczenie wg zbitego zdrowia', () => {
    expect(expShare(50, 52, 104)).toBe(25);
    expect(expShare(50, 104, 104)).toBe(50);
    expect(expShare(50, 500, 104)).toBe(50);
    expect(expShare(50, 0, 104)).toBe(0);
  });
});

describe('Trzęsienie ziemi i zasięg Firebolta', () => {
  it('Trzęsienie: 40 many, 1 s, 3 kafle, powala małe (wilk) na 2 s, 10 od ziemi, odnowienie 10 s', async () => {
    const { isSmall, SKILLS } = await import('../src/logic/combat');
    expect(BALANCE.quake).toMatchObject({ mana: 40, castTime: 1, radius: 96, stun: 2, dmg: 10, cooldown: 10 });
    expect(isSmall('wolf')).toBe(true);
    expect(isSmall('skeleton')).toBe(false);
    expect(isSmall('zombie')).toBe(false);
    expect(SKILLS.wizard.map((s) => s.id)).toContain('quake');
  });
  it('Firebolt: 8 kafli, +1 kafel za każde kolejne 15 Inteligencji', async () => {
    const { fireboltRange } = await import('../src/logic/combat');
    expect(fireboltRange(25)).toBe(8 * 32);
    expect(fireboltRange(39)).toBe(8 * 32);
    expect(fireboltRange(40)).toBe(9 * 32);
    expect(fireboltRange(55)).toBe(10 * 32);
  });
  it('stary zapis czarodzieja dostaje Trzęsienie na klawisz 3', async () => {
    const { sanitizeBinds } = await import('../src/logic/actions');
    expect(sanitizeBinds({ LMB: 'attack', '1': 'firebolt', '2': 'shield' }, 'wizard')['3']).toBe('quake');
  });
});
