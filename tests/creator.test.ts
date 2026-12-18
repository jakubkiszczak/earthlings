import { describe, expect, it } from 'vitest';
import { CLASS_INFO, HAIR_COLORS, HAIR_STYLES, SKINS, normalizeLook } from '../src/logic/character';
import { DELETE_DELAY, SaveStore, type SavedChar } from '../src/logic/save';
import { EXTRA_COLORS, hairBase, hairMod, paletteFrom } from '../src/chars/paperdoll';
import { formatLeft } from '../src/logic/account';

describe('kreator: wygląd', () => {
  it('po 30 fryzur na płeć (w tym łysa), 30 kolorów włosów i brody, ciemna skóra', () => {
    expect(HAIR_STYLES.male).toHaveLength(30);
    expect(HAIR_STYLES.female).toHaveLength(30);
    expect(HAIR_STYLES.male.some((h) => h.id === 'bald')).toBe(true);
    expect(new Set(HAIR_STYLES.male.map((h) => h.id)).size).toBe(30);
    expect(HAIR_COLORS).toHaveLength(30);
    for (const c of HAIR_COLORS.slice(6)) expect(EXTRA_COLORS[c.id]).toBeDefined();
    expect(SKINS.map((s) => s.id)).toContain('dark');
  });
  it('fryzury pochodne: baza z paczki + odmiana; łysa bez warstw', () => {
    expect(hairBase('long:curly')).toBe('long');
    expect(hairMod('long:curly')).toBe('curly');
    expect(hairBase('bald')).toBeNull();
    expect(paletteFrom('#3a5aa8')).toHaveLength(6);
  });
  it('zapis: nowe fryzury, kolory i skóra przechodzą walidację', () => {
    const l = normalizeLook('human', { gender: 'male', skin: 'dark', hair: 'buzz:mohawk', hairColor: 'teal', beard: 'long', beardColor: 'silver' });
    expect(l).toMatchObject({ skin: 'dark', hair: 'buzz:mohawk', hairColor: 'teal', beardColor: 'silver' });
    expect(normalizeLook('elf', { gender: 'female', hair: 'bob:fringe' }).hair).toBe('bob:fringe');
    expect(normalizeLook('elf', { gender: 'female', hair: 'short:curly' }).hair).toBe('long');      // fryzura innej płci
  });
  it('opis każdej klasy', () => {
    for (const t of Object.values(CLASS_INFO)) expect(t.length).toBeGreaterThan(100);
  });
});

describe('usuwanie postaci po 4 h', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  const ch = (id: string): SavedChar => ({ id, name: 'X' + id, race: 'human', cls: 'warrior', look: normalizeLook('human', {}), alloc: { str: 0, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 }, level: 1, exp: 0, gold: 9, pos: null, created: 1, played: 1 });
  it('zaplanowanie, anulowanie, usunięcie po terminie', () => {
    const st = new SaveStore(mem());
    st.upsert(ch('a')); st.upsert(ch('b'));
    expect(st.scheduleDelete('a', 1000)).toBe(true);
    expect(st.list().find((c) => c.id === 'a')!.deleteAt).toBe(1000 + DELETE_DELAY);
    expect(st.purge(1000 + DELETE_DELAY - 1)).toEqual([]);
    st.cancelDelete('a');
    expect(st.list().find((c) => c.id === 'a')!.deleteAt).toBeUndefined();
    st.scheduleDelete('a', 0);
    expect(st.purge(DELETE_DELAY)).toEqual(['Xa']);
    expect(st.list().map((c) => c.id)).toEqual(['b']);
  });
  it('licznik', () => {
    expect(DELETE_DELAY).toBe(4 * 3600 * 1000);
    expect(formatLeft(DELETE_DELAY)).toBe('4 h 00 min 00 s');
    expect(formatLeft(61_500)).toBe('0 h 01 min 02 s');
  });
});
