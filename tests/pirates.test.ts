import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { defaultLook, normalizeLook, ORC_HAIR, ORC_HAIR_COLORS } from '../src/logic/character';
import { damageMob, isSeaMob, MOBS, resisted, seeded, type MobEvent, type Vec } from '../src/logic/combat';
import { addTime, audit, newGrants, reachable } from '../src/logic/guard';
import { PirateShip, type PirateEnv } from '../src/logic/pirates';
import type { SavedChar } from '../src/logic/save';
import { parseStash } from '../src/logic/stash';

// morze 5000 × 1400 z lądem na północy (v < 0) i wysepką
const island: [number, number, number] = [2500, 600, 60];
const land = (u: number, v: number) => v < 0 || Math.hypot(u - island[0], v - island[1]) < island[2];
const env = (hero: Vec, alive = true): PirateEnv => ({
  hero, alive, shore: land, sea: (u, v) => u > 0 && u < 5000 && v < 1400 && !land(u, v), anywhere: (rng) => [rng() * 5000, rng() * 1400],
});

describe('statek piracki', () => {
  it('liczby z opisu', () => {
    expect(MOBS.pirate).toMatchObject({ hp: 350, def: 10, dmg: 150, atkEvery: 6, range: 6 * 32, respawn: 180 });
    expect(MOBS.pirate_ship).toMatchObject({ hp: 500, def: 30, respawn: 180 });
    expect(BALANCE.pirates.shore).toBe(4 * 32);
    for (const k of ['pirate', 'pirate_ship'] as const) {
      expect(isSeaMob(k)).toBe(true);
      const plain = resisted(k, 1000, 'magic');
      expect(resisted(k, 1000, 'water') / plain).toBeCloseTo(0.6, 1);
      expect(resisted(k, 1000, 'fire') / plain).toBeCloseTo(2, 1);
    }
  });
  it('pływa po morzu i nie zbliża się do brzegu na mniej niż 4 kratki', () => {
    const S = new PirateShip(1, seeded(3)), e = env([-9000, -9000]), seen = new Set<number>();
    for (let i = 0; i < 20000; i++) {
      S.update(0.05, e, []);
      const [u, v] = S.ship.pos;
      if (v < 128 || Math.hypot(u - island[0], v - island[1]) < 128 + island[2]) throw new Error(`za blisko brzegu: ${u}, ${v}`);
      seen.add(Math.floor(u / 1000));
      expect(Math.hypot(S.pirate.pos[0] - u, S.pirate.pos[1] - v)).toBeLessThan(80);       // pirat nie schodzi z pokładu
    }
    expect(seen.size).toBeGreaterThan(2);
  });
  it('strzela raz na 6 s i tylko do 6 kratek', () => {
    const S = new PirateShip(1, seeded(4)), out: MobEvent[] = [];
    S.put([1000, 400]);
    for (let i = 0; i < 600; i++) S.update(0.05, env([1000, 300]), out);
    expect(out.filter((e) => e.type === 'shoot').length).toBeGreaterThanOrEqual(4);
    expect(out.filter((e) => e.type === 'shoot').length).toBeLessThanOrEqual(6);
    const far: MobEvent[] = [], T = new PirateShip(1, seeded(4));
    T.put([1000, 700]); for (let i = 0; i < 1200; i++) T.update(0.05, env([1000, -400]), far);
    expect(far).toHaveLength(0);
  });
  it('zatopiony zabiera pirata, oboje wracają po 3 minutach; bez pirata statek stoi', () => {
    const S = new PirateShip(1, seeded(6)), e = env([-9000, -9000]);
    S.put([1000, 700]); damageMob(S.pirate, 9999); S.update(0.1, e, []);
    const at = [...S.ship.pos]; for (let i = 0; i < 50; i++) S.update(0.1, e, []);
    expect(S.ship.pos).toEqual(at); expect(S.ship.state).not.toBe('dead');
    const T = new PirateShip(1, seeded(6)); T.put([1000, 700]); damageMob(T.ship, 9999); T.update(0.1, e, []);
    expect(T.pirate.state).toBe('dead');
    for (let i = 0; i < 1780; i++) T.update(0.1, e, []);
    expect(T.ship.state).toBe('dead');
    for (let i = 0; i < 40; i++) T.update(0.1, e, []);
    expect([T.ship.hp, T.pirate.hp]).toEqual([500, 350]);
  });
  it('strażnik postępu: jedna wyprawa na 3 minuty', () => {
    const c = { id: 'a', name: 'Anna', race: 'human', cls: 'warrior', look: defaultLook('human'), alloc: { str: 0, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 }, level: 40, exp: 0, gold: 0, points: 0, pos: null, created: 0 } as unknown as SavedChar;
    const n = structuredClone(c); n.exp = 1000; n.gold = 300;
    const g = { ...newGrants(), pirate: 180 }, st = parseStash(null), a = audit(c, n, st, null, g, {});
    expect(a.denied).toEqual([]); expect([a.char.exp, a.char.gold, a.grants.pirate]).toEqual([1000, 300, 0]);
    const m = structuredClone(a.char); m.exp = 2000; m.gold = 600;
    expect(audit(a.char, m, st, null, a.grants, {}).char.gold).toBe(300);
    const old = newGrants() as Partial<ReturnType<typeof newGrants>>; delete old.pirate;             // zapis sprzed statku
    addTime(old as ReturnType<typeof newGrants>, 200); expect(old.pirate).toBe(200); expect(reachable(c, old as ReturnType<typeof newGrants>)).toBe(40);
  });
});

describe('fryzury orka', () => {
  it('10 nowych stylów, 4 kolory, zapis odporny na śmieci', () => {
    expect(ORC_HAIR.filter((h) => h.id !== 'class')).toHaveLength(10);
    expect(ORC_HAIR_COLORS.map((c) => c.id).sort()).toEqual(['black', 'ginger', 'gray', 'white']);
    expect(normalizeLook('orc', { mane: 'dreads', maneColor: 'ginger' })).toMatchObject({ mane: 'dreads', maneColor: 'ginger' });
    expect(normalizeLook('orc', { mane: '../x', maneColor: 'pink' })).toMatchObject({ mane: 'class', maneColor: 'black' });
    expect(normalizeLook('human', { mane: 'dreads' }).mane).toBeUndefined();
  });
});
