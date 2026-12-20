import { describe, expect, it } from 'vitest';
import { MOBS, resisted, seeded, type Vec } from '../src/logic/combat';
import { huntDelay, SharkPack, type SharkEnv } from '../src/logic/sharks';

const ISLAND: [number, number, number] = [2000, 1000, 100];
/** morze 4000 × 2000 z wysepką */
const env = (hero: Vec, swimming: boolean): SharkEnv => ({
  hero, swimming,
  sea: (u, v) => u > 0 && v > 0 && u < 4000 && v < 2000 && Math.hypot(u - ISLAND[0], v - ISLAND[1]) > ISLAND[2],
  anywhere: (r) => [r() * 4000, r() * 2000],
});

describe('rekiny', () => {
  it('6 rekinów: 300 HP, pancerz 10, 50 obrażeń co 5 s', () => {
    expect(new SharkPack(1, seeded(1)).sharks).toHaveLength(6);
    expect(MOBS.shark).toMatchObject({ hp: 300, def: 10, dmg: 50, atkEvery: 5 });
    expect(resisted('shark', 110, 'arrow')).toBe(100);
  });

  it('pływają po całym morzu, nigdy po lądzie, i bez pływaka nie polują', () => {
    const P = new SharkPack(1, seeded(7)), e = env([-9999, -9999], false);
    const seen = new Set<string>();
    for (let i = 0; i < 10 * 900; i++) {
      expect(P.update(0.1, e)).toBe(false);
      for (const m of P.sharks) { if (!e.sea(m.pos[0], m.pos[1])) throw new Error(`rekin na lądzie ${m.pos}`); seen.add(`${Math.floor(m.pos[0] / 1000)},${Math.floor(m.pos[1] / 1000)}`); }
    }
    expect(P.hunter).toBeNull();
    expect(seen.size).toBe(8);                       // każdy kwadrat 1000 × 1000 morza odwiedzony
  });

  it('czas podpłynięcia losowy 10–25 s', () => {
    const r = seeded(3), t = Array.from({ length: 300 }, () => huntDelay(r));
    expect(Math.min(...t)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...t)).toBeLessThanOrEqual(25);
    expect(Math.max(...t) - Math.min(...t)).toBeGreaterThan(12);
  });

  it('do pływaka podpływa jeden rekin, gryzie od razu, potem co 5 s; wyjście z wody kończy polowanie', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const P = new SharkPack(1, seeded(seed)), hero: Vec = [600, 60], bites: number[] = [];
      for (let t = 0; t < 60; t += 0.05) if (P.update(0.05, env(hero, true))) bites.push(t);
      expect(bites[0]).toBeGreaterThan(10);
      expect(bites[0]).toBeLessThan(25 + 5);         // czas oczekiwania + dopłynięcie
      for (let i = 1; i < bites.length; i++) expect(bites[i] - bites[i - 1]).toBeCloseTo(5, 0);
      expect(bites.length).toBeGreaterThanOrEqual(6);
      P.update(0.05, env(hero, false));
      expect(P.hunter).toBeNull();
      expect(P.wait).toBeNull();
    }
  });

  it('zabity rekin wraca po czasie odrodzenia z pełnym zdrowiem', () => {
    const P = new SharkPack(1, seeded(9)), m = P.sharks[0], e = env([0, 0], false);
    P.update(0.1, e);
    m.hp = 0; m.state = 'dead'; m.deadT = 0;
    for (let t = 0; t < 179; t += 0.5) P.update(0.5, e);
    expect(m.state).toBe('dead');
    for (let t = 0; t < 3; t += 0.5) P.update(0.5, e);
    expect(m.state).toBe('idle');
    expect(m.hp).toBe(300);
  });
});
