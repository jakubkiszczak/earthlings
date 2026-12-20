import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { seeded } from '../src/logic/combat';
import { startInventory } from '../src/logic/items';
import { cleanJoin, onlineMap, Presence, type Pose, type RawWorld } from '../src/logic/online';
import { powderSpot } from '../src/logic/powder';
import { buy, MARKET, OFFERS } from '../src/logic/shop';

// # ściana, . trawa, ~ woda; prawy dolny róg odcięty
const MAP = ['..........', '..........', '..~~......', '..~~......', '..........', '.......###', '.......#..', '.......#..'];
const N = 10, h = (i: number, j: number) => ({ '.': 49, '~': 45, '#': 0 })[MAP[j]?.[i] ?? '#'] ?? 0;

describe('Flying Powder', () => {
  it('ląduje tylko tam, dokąd da się dojść, na suchym i nie za blisko', () => {
    const r = seeded(3), ok = (i: number, j: number) => h(i, j) === 49, seen = new Set<string>();
    for (let k = 0; k < 400; k++) {
      const p = powderSpot(h, 0, 0, r, { size: N, ok, minDist: 4 })!;
      expect(ok(p[0], p[1])).toBe(true);
      expect(p[0] >= 8 && p[1] >= 6).toBe(false);
      expect(Math.hypot(...p)).toBeGreaterThanOrEqual(4);
      seen.add(p.join());
    }
    expect(seen.size).toBeGreaterThan(30);
  });
  it('w ciasnym miejscu wybiera najdalsze, bez wyjścia – null', () => {
    const r = seeded(1), p = powderSpot(h, 8, 6, r, { size: N, ok: () => true, minDist: 50 })!;
    expect(p[0] >= 8 && p[1] >= 6).toBe(true);
    expect(powderSpot(h, 7, 6, r, { size: N, ok: () => true, minDist: 1 })).toBeNull();
    expect(powderSpot(h, 0, 0, r, { size: N, ok: () => false, minDist: 1 })).toBeNull();
  });
  it('do kupienia u Mailo i u Amary w tej samej cenie', () => {
    const price = BALANCE.flyingPowder.price;
    for (const offers of [OFFERS, MARKET]) {
      const w = { gold: price, arrows: 0, inv: startInventory('warrior'), cls: 'warrior' as const };
      expect(buy(w, 'flying_powder', offers)).toBeNull();
      expect([w.gold, w.inv.mats.flying_powder]).toEqual([0, 1]);
    }
  });
  it('serwer przyjmuje jeden zapowiedziany skok w obrębie komórki', () => {
    const map = onlineMap(JSON.parse(readFileSync('assets/generated/world/world.json', 'utf8')) as RawWorld);
    const pose = (p: Partial<Pose>): Pose => ({ t: 0, cx: 1, cy: 1, u: 200, v: 200, h: 48, z: 0, f: 0, a: 'idle', k: 0, boat: false, up: false, hp: 1, ...p });
    const j = cleanJoin({ key: 'key-powder-1', name: 'Anna', race: 'human', cls: 'warrior', look: {}, gear: {}, level: 3, pose: pose({}) }, map.size);
    if ('error' in j) throw new Error(j.error);
    const w = new Presence(map), far = pose({ u: 1150, v: 1150 });
    w.join('a', j.ok, 0);
    expect(w.move('a', far, 0.1)).not.toBe('ok');
    w.usePowder('a', 1);
    expect(w.move('a', { ...far, cx: 2 }, 1.1)).not.toBe('ok');         // inna komórka – nie
    expect(w.move('a', far, 1.2)).toBe('ok');
    expect(w.move('a', pose({}), 1.3)).not.toBe('ok');                   // drugi skok bez proszku
    w.usePowder('a', 1.4);                                               // za szybko
    expect(w.move('a', pose({}), 1.5)).not.toBe('ok');
  });
});
