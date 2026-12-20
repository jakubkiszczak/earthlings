import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { clampShot, crewAt, crewSpot, facing, fits, isCatapult, loadTime, newCatapult, pushSpeed, rolls, shoot, stoneDamage, turned, wearOf } from '../src/logic/catapult';
import { seeded } from '../src/logic/combat';

const K = BALANCE.catapult;
describe('katapulta w polu', () => {
  it('wytrzymałość z klasy jakości, zużycie wraca po złożeniu i rozstawieniu', () => {
    expect(['catapult1', 'catapult4', 'catapult5', 'rowboat1', null].map((x) => isCatapult(x))).toEqual([true, true, false, false, false]);
    const hp = [1, 2, 3, 4].map((k) => newCatapult(`catapult${k}`, [0, 0], 0).hpMax);
    expect(hp).toEqual([240, 400, 480, 560]);
    const c = newCatapult('catapult2', [0, 0], 0);
    c.hp = 300;
    expect(newCatapult('catapult2', [5, 5], 1, wearOf(c)).hp).toBe(300);
  });
  it('strzał: dopiero po załadowaniu i w stronę dziobu, zużywa maszynę, kamień ląduje w zasięgu', () => {
    const c = newCatapult('catapult1', [1000, 1000], 0), r = seeded(4);
    expect(shoot(c, [1400, 1000], r)).toBeNull();
    c.load = 1;
    expect(facing(c, [1000, 1400])).toBe(false);
    expect(shoot(c, [1000, 1400], r)).toBeNull();
    const s = shoot(c, [9000, 1000], r)!;
    expect(Math.hypot(s.to[0] - 1620, s.to[1] - 1000)).toBeLessThanOrEqual(K.spread[0]);
    expect([c.load, c.hp]).toEqual([0, c.hpMax - K.shotWear]);
    expect(clampShot(c, [1010, 1000])).toEqual([1000 + K.range.min, 1000]);
  });
  it('lepsza klasa strzela celniej', () => {
    const avg = (item: string) => { const r = seeded(9); let d = 0; for (let i = 0; i < 300; i++) { const c = newCatapult(item, [0, 0], 0); c.load = 1; const s = shoot(c, [600, 0], r)!; d += Math.hypot(s.to[0] - 600, s.to[1]); } return d / 300; };
    expect(avg('catapult4')).toBeLessThan(avg('catapult1') / 2);
  });
  it('we dwoje szybciej się ładuje i pcha', () => {
    expect(loadTime(2)).toBeLessThan(loadTime(1));
    expect(pushSpeed(2)).toBeGreaterThan(pushSpeed(1));
  });
  it('obrót krótszą drogą, obsługa stoi za maszyną', () => {
    expect(turned(3, -3, 0.01)).toBeGreaterThan(3);
    expect(turned(0, 0.01, 1)).toBeCloseTo(0.01);
    expect(crewSpot({ g: [100, 100], a: 0 })).toEqual([100 - K.rear, 100 - K.side]);
  });
  it('staje tylko na równym, wolnym gruncie', () => {
    expect(fits([0, 0], 0, () => 48)).toBe(true);
    expect(fits([0, 0], 0, (u) => (u > 30 ? null : 48))).toBe(false);
    expect(fits([0, 0], 0, (u) => (u > 30 ? 72 : 48))).toBe(false);
  });
  it('obrażenia rosną z poziomem, na skraju połowa, dalej nic', () => {
    expect(stoneDamage(1, 0)).toBe(K.dmg);
    expect(stoneDamage(50, 0)).toBeGreaterThan(stoneDamage(10, 0));
    expect(stoneDamage(1, K.radius)).toBe(K.dmg / 2);
    expect(stoneDamage(99, K.radius + 1)).toBe(0);
  });
});

it('ciasne miejsce: strzelec staje bliżej, obrót i pchanie działają; bez miejsca – nie', () => {
  const tree = (u: number) => (u < -50 ? null : 48);
  expect(fits([0, 0], 0, tree)).toBe(false);
  const p = crewAt([0, 0], 0, tree)!;
  expect(p[0]).toBeGreaterThanOrEqual(-50);
  expect(rolls([0, 0], 0, tree)).toBe(true);
  expect(crewAt([0, 0], 0, (u) => (u < -5 ? null : 48))).toBeNull();
  expect(rolls([0, 0], 0, (u) => (u > 30 ? 96 : 48))).toBe(false);
});
