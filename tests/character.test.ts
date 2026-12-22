import { describe, expect, it } from 'vitest';
import { addAttrs, baseAttributes, derived, nameError, normalizeLook, validAllocation } from '../src/logic/character';
import { MAX_CHARS, SaveStore, parseSave, serializeSave, type SavedChar } from '../src/logic/save';

describe('atrybuty', () => {
  it('baza = klasa + bonus rasy', () => {
    expect(baseAttributes('human', 'warrior')).toEqual({ str: 15, dex: 11, agi: 10, vit: 14, ene: 9, luc: 6 });
    expect(baseAttributes('elf', 'hunter')).toEqual({ str: 8, dex: 19, agi: 16, vit: 11, ene: 12, luc: 5 });
  });

  it('przykład z planu: wojownik-człowiek z 5 pkt w Witalności → 290 HP', () => {
    const a = addAttrs(baseAttributes('human', 'warrior'), { str: 0, dex: 0, agi: 0, vit: 5, ene: 0, luc: 0 });
    expect(derived(a, 'warrior').hp).toBe(290);
  });

  it('rozdział punktów', () => {
    expect(validAllocation({ str: 4, dex: 3, agi: 0, vit: 3, ene: 0, luc: 0 }, 10)).toBe(true);
    expect(validAllocation({ str: 11, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 }, 10)).toBe(false);
    expect(validAllocation({ str: -1, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 }, 10)).toBe(false);
    expect(validAllocation({ str: 1.5, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 }, 10)).toBe(false);
  });
});

describe('nazwa i wygląd', () => {
  it('waliduje nazwę', () => {
    expect(nameError('Bo')).toMatch(/3 characters/);
    expect(nameError('Łucja z Lasu')).toBeNull();
    expect(nameError('a'.repeat(17))).toMatch(/16/);
    expect(nameError('zły<script>')).toMatch(/Only letters/);
    expect(nameError('dwie  spacje')).toMatch(/Only letters/);
    expect(nameError('Aren', ['aren'])).toMatch(/already/);
  });

  it('elfy i kobiety nie mają brody; fryzura z listy danej płci', () => {
    const m = { gender: 'male', skin: 'warm', hair: 'long', hairColor: 'red', beard: 'medium', beardColor: 'gray' } as const;
    expect(normalizeLook('human', m)).toEqual(m);
    expect(normalizeLook('elf', m).beard).toBe('none');
    expect(normalizeLook('human', { ...m, gender: 'female' }).beard).toBe('none');
    expect(normalizeLook('human', { ...m, gender: 'female', hair: 'buzz' }).hair).toBe('long');
    expect(normalizeLook('elf', { gender: 'female' }).skin).toBe('fair');
  });

  it('stary zapis wyglądu (kolor w polu hair, budowa ciała) zamieniany na nowy', () => {
    expect(normalizeLook('human', { hair: 'white', build: 'thin', beard: 'short' } as never))
      .toEqual({ gender: 'male', skin: 'warm', hair: 'short', hairColor: 'platinum', beard: 'medium', beardColor: 'platinum' });
  });
});

const char = (id: string, name = 'Aren'): SavedChar => ({
  id, name, race: 'human', cls: 'warrior', look: { gender: 'male', skin: 'warm', hair: 'short', hairColor: 'brown', beard: 'none', beardColor: 'brown' },
  alloc: { str: 5, dex: 0, agi: 0, vit: 5, ene: 0, luc: 0 }, level: 1, exp: 0, gold: 0, pos: null, created: 1, played: 1,
});

describe('zapis', () => {
  it('odczyt pustego i uszkodzonego zapisu daje pustą listę', () => {
    expect(parseSave(null).chars).toEqual([]);
    expect(parseSave('{nie json').chars).toEqual([]);
    expect(parseSave(JSON.stringify({ version: 99, chars: [char('a')] })).chars).toEqual([]);
  });

  it('pomija niepoprawne postacie', () => {
    const bad = { ...char('b'), race: 'ork' };
    const s = parseSave(JSON.stringify({ version: 1, chars: [char('a'), bad] }));
    expect(s.chars.map((c) => c.id)).toEqual(['a']);
  });

  it('zapisuje, aktualizuje, ogranicza do 9 postaci i usuwa', () => {
    const mem = new Map<string, string>();
    const st = new SaveStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) });
    for (let i = 0; i < MAX_CHARS; i++) expect(st.upsert(char(`c${i}`, `Postac${i}`))).toBe(true);
    expect(MAX_CHARS).toBe(9);
    expect(st.upsert(char('cX'))).toBe(false);
    expect(st.upsert({ ...char('c1', 'Postac1'), gold: 50 })).toBe(true);
    expect(st.list().find((c) => c.id === 'c1')!.gold).toBe(50);
    st.remove('c0');
    expect(st.list().map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']);
    expect(parseSave(serializeSave(st.load())).chars).toHaveLength(8);
  });

  it('bez dostępu do pamięci przeglądarki nie wybucha', () => {
    const st = new SaveStore({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(st.list()).toEqual([]);
    expect(st.upsert(char('x'))).toBe(false);
  });
});

describe('mana Czarodzieja', () => {
  it('rośnie z poziomem i Inteligencją: ok. 3000 na 99 poziomie przy 99 INT, na 1. poziomie jak u innych', () => {
    const a = { ...baseAttributes('human', 'wizard'), ene: 99 };
    expect(Math.abs(derived(a, 'wizard', 99).mana - 3000)).toBeLessThanOrEqual(5);
    expect(derived(a, 'wizard', 1).mana).toBe(derived(a, 'healer', 1).mana);
    expect(derived(a, 'healer', 99).mana).toBe(515);
  });
});
