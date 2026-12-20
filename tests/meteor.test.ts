// Meteor: Zręczność skraca rzucanie proporcjonalnie, nie krócej niż castMin.
import { expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { meteorCast } from '../src/logic/combat';

it('meteor: im więcej Zręczności, tym krótsze rzucanie', () => {
  const M = BALANCE.skills.meteor;
  expect(meteorCast(10)).toBe(M.cast);
  expect(meteorCast(35)).toBeCloseTo(M.cast / 2, 5);
  expect(meteorCast(60)).toBeLessThan(meteorCast(35));
  expect(meteorCast(1000)).toBe(M.castMin);
  expect(meteorCast(0)).toBe(M.cast);
});
