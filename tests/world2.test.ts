import { describe, expect, it } from 'vitest';
import { FOG_CROSS, fogCrossing, migrateCell } from '../src/logic/cells';
import { nodeState, treeErrors } from '../src/logic/skilltree';
import { SKILL_TREES, TIER_LEVELS } from '../src/data/skilltree';

describe('zapis sprzed powiększenia morza', () => {
  it('Fog Bank 1,4 → 1,5; nowy zapis bez zmian; stary układ 3×3 przesunięty', () => {
    expect(migrateCell(1, 4, 2)).toEqual([1, 5]);
    expect(migrateCell(1, 4, 3)).toEqual([1, 4]);
    expect(migrateCell(1, 3, 2)).toEqual([1, 3]);
    expect(migrateCell(130, 100, 2)).toEqual([130, 100]);
    expect(migrateCell(2, 1, undefined)).toEqual([3, 1]);
  });
});
describe('przeprawa przez mgłę', () => {
  const S = 1280, END = 5860, bank = { cx: 1, cy: 5 };
  const go = (cx: number, cy: number, u: number, v: number) => fogCrossing(cx, cy, u, v, S, END, bank);
  it('z otwartego morza do Fog Bank i z powrotem, bez odbijania tam i z powrotem', () => {
    expect(go(1, 4, 640, 200)).toBeNull();
    const a = go(1, 4, 640, END - 4 * S - 10)!;
    expect(a).toMatchObject({ cx: 1, cy: 5 });
    expect(a.v).toBeGreaterThan(FOG_CROSS);
    expect(go(a.cx, a.cy, a.u, a.v)).toBeNull();
    const b = go(1, 5, 640, 10)!;
    expect(b).toMatchObject({ cx: 1, cy: 4 });
    expect(go(b.cx, b.cy, b.u, b.v)).toBeNull();
  });
  it('z bocznej komórki morza ląduje w obrębie Fog Bank', () => {
    const a = go(-1, 4, 300, END - 4 * S - 5)!;
    expect(a.u).toBeGreaterThan(100);
    expect(a.u).toBeLessThan(S - 100);
  });
});
describe('drzewko umiejętności', () => {
  it('drzewka klas są poprawne; korzenie dostępne od 2. poziomu', () => {
    for (const t of Object.values(SKILL_TREES)) {
      expect(treeErrors(t, TIER_LEVELS)).toEqual([]);
      const root = t.find((n) => n.level === 2)!;
      expect(nodeState(root, 1, new Set())).not.toBe(nodeState(root, 2, new Set()));
    }
  });
});
