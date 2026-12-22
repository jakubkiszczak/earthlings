import { describe, expect, it } from 'vitest';
import { canUproot, clampThrow, inBlast, throwDamage, throwFrame, throwRange, uprootFrame, uprootStr, uprootTime } from '../src/logic/uproot';

describe('wyrywanie drzew', () => {
  it('tylko półolbrzym', () => { expect(canUproot('halfgiant')).toBe(true); expect(canUproot('orc')).toBe(false); });
  it('Siła i czas rosną z poziomem drzewa', () => {
    expect([1, 2, 5].map(uprootStr)).toEqual([30, 37, 58]);
    expect(uprootTime(1)).toBe(3); expect(uprootTime(2)).toBeCloseTo(3.3); expect(uprootTime(10)).toBeCloseTo(5.7);
  });
  it('zasięg: 6 kafli, +1 za 15 Siły ponad 60', () => {
    expect([30, 60, 74, 75, 90, 99].map((s) => throwRange(s) / 32)).toEqual([6, 6, 6, 7, 8, 8]);
  });
  it('obrażenia 200 + Siła, +10% za poziom drzewa', () => { expect(throwDamage(34, 1)).toBe(234); expect(throwDamage(50, 2)).toBe(275); });
  it('kwadrat 4×4 kafle', () => { expect(inBlast([0, 0], [64, -64])).toBe(true); expect(inBlast([0, 0], [65, 0])).toBe(false); });
  it('cel przycięty do zasięgu', () => { const [u, v] = clampThrow([0, 0], [600, 0], 60); expect([u, v]).toEqual([192, 0]); expect(clampThrow([0, 0], [50, 20], 60)).toEqual([50, 20]); });
  it('klatki', () => { expect(uprootFrame(0.05, 0.1)).toBe(0); expect([1, 2]).toContain(uprootFrame(0.5, 1.5)); expect(uprootFrame(0.95, 2.9)).toBe(3); expect([0.1, 0.2, 0.4, 0.6].map(throwFrame)).toEqual([10, 11, 12, -1]); });
});
