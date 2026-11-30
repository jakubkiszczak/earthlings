import { describe, expect, it } from 'vitest';
import { resisted, seeded, splitDamage } from '../src/logic/combat';
import { BALANCE } from '../src/data/balance';

describe('cios wręcz na kilka celów i odporności', () => {
  it('podział obrażeń: suma 100%, każda część ≥ 1, losowe proporcje', () => {
    const rng = seeded(7);
    for (let i = 0; i < 200; i++) {
      for (const n of [1, 2, 3]) {
        const dmg = 3 + Math.floor(rng() * 60);
        const p = splitDamage(dmg, n, rng);
        expect(p).toHaveLength(n);
        expect(p.reduce((a, b) => a + b, 0)).toBe(dmg);
        for (const x of p) expect(x).toBeGreaterThanOrEqual(1);
      }
    }
    expect(splitDamage(2, 3, rng).reduce((a, b) => a + b, 0)).toBe(2);
    expect(BALANCE.cleaveTargets).toBe(3);
  });

  it('szkielet: −30% od strzał i obuchu, cięcie i magia bez zmian; wilk bez odporności', () => {
    expect(resisted('skeleton', 100, 'arrow')).toBe(70);
    expect(resisted('skeleton', 100, 'blunt')).toBe(70);
    expect(resisted('skeleton', 100, 'slash')).toBe(100);
    expect(resisted('skeleton', 100, 'magic')).toBe(100);
    expect(resisted('wolf', 100, 'arrow')).toBe(100);
    expect(resisted('skeleton', 1, 'arrow')).toBe(1);
  });

  it('skok raz na 5 s', () => { expect(BALANCE.jumpCooldown).toBe(5); });
});
