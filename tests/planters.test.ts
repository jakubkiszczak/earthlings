import { describe, expect, it } from 'vitest';
import { PlanterState } from '../src/logic/planters';
import { BALANCE } from '../src/data/balance';

describe('kwiaty z donic', () => {
  it('zerwanie opróżnia donicę, odrost po 20 s', () => {
    const s = new PlanterState();
    expect(BALANCE.flowerRegrow).toBe(20);
    expect(s.pick('a')).toBe(true);
    expect(s.isEmpty('a')).toBe(true);
    expect(s.pick('a')).toBe(false);              // pusta – nic do zerwania
    expect(s.isEmpty('b')).toBe(false);
    expect(s.update(19.5)).toEqual([]);
    expect(s.isEmpty('a')).toBe(true);
    expect(s.update(0.5)).toEqual(['a']);
    expect(s.isEmpty('a')).toBe(false);
    expect(s.pick('a')).toBe(true);
  });
});
