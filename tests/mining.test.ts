import { describe, expect, it } from 'vitest';
import { mineOut, newOreField, rollOre, smeltable, tickOres } from '../src/logic/mining';
import { BALANCE } from '../src/data/balance';
import { seeded } from '../src/logic/combat';

describe('górnictwo', () => {
  it('pole złóż: 20 aktywnych z różnych miejsc, wykopane znika, nowe po 2 min w wolnym miejscu', () => {
    const rng = seeded(7);
    const f = newOreField(48, rng);
    expect(f.active).toHaveLength(BALANCE.mining.deposits);
    expect(new Set(f.active).size).toBe(f.active.length);
    const s = f.active[0];
    expect(mineOut(f, s)).toBe(true);
    expect(f.active).not.toContain(s);
    expect(mineOut(f, s)).toBe(false);
    expect(tickOres(f, BALANCE.mining.respawn - 1, 48, rng)).toBeNull();
    const n = tickOres(f, 2, 48, rng);
    expect(n).not.toBeNull();
    expect(f.active).toHaveLength(BALANCE.mining.deposits);
  });
  it('wydobycie: 1 (50%), 2 (40%), 3 (10%)', () => {
    const rng = seeded(3), c = [0, 0, 0, 0];
    for (let i = 0; i < 10000; i++) c[rollOre(rng)]++;
    expect(c[0]).toBe(0);
    expect(c[1] / 10000).toBeCloseTo(0.5, 1);
    expect(c[2] / 10000).toBeCloseTo(0.4, 1);
    expect(c[3] / 10000).toBeCloseTo(0.1, 1);
  });
  it('wytop: 4 rudy = 1 sztaba', () => {
    expect(smeltable(3)).toEqual([0, 0]);
    expect(smeltable(9)).toEqual([2, 8]);
    expect(smeltable(9, 1)).toEqual([1, 4]);
  });
});
