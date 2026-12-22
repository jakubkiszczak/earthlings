import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BALANCE } from '../src/data/balance';
import { CAMPS, GHOST_DOOR } from '../src/data/structures';
import { fogCrossing, inBank, migratePlace } from '../src/logic/cells';
import { damageMob, dist, EMERGE_TIME, makeMob, mobDef, seeded, updateMob, type MobEvent, type Vec } from '../src/logic/combat';
import { seedCell } from '../src/logic/mobspawn';
import type { RawWorld } from '../src/logic/online';

const raw = JSON.parse(readFileSync('assets/generated/world/world.json', 'utf8')) as Omit<RawWorld, 'cells' | 'interiors'> & { cells: { cx: number; cy: number; biome: string; name: string; isolated?: boolean; frame?: unknown }[]; interiors: Record<string, { door?: { cx: number; cy: number; u: number; v: number } }> };
const open = () => true;

function run(m: ReturnType<typeof makeMob>, hero: (t: number) => Vec, time: number, out: MobEvent[] = [], stop?: () => boolean) {
  const rng = seeded(5);
  for (let t = 0; t < time; t += 0.05) { updateMob(m, 0.05, { pos: hero(t), alive: true }, open, rng, out); if (stop?.()) return t; }
  return time;
}

describe('skorpion', () => {
  it('ma 500 zdrowia i 100 obrażeń, zaczyna zakopany i wtedy jest nietykalny', () => {
    const m = makeMob(1, 'scorpion', [1, 8], [0, 0]);
    expect([mobDef(m).hp, mobDef(m).dmg]).toEqual([500, 100]);
    expect(m.dormant).toBe(true);
    expect(damageMob(m, 9999)).toBe(false);
    expect(m.hp).toBe(500);
  });
  it('podchodzi pod piaskiem i wychodzi tuż przy bohaterze, potem atakuje', () => {
    const m = makeMob(1, 'scorpion', [1, 8], [0, 0]), out: MobEvent[] = [], hero: Vec = [200, 0];
    run(m, () => hero, 10, out, () => !m.dormant);
    expect(m.dormant).toBe(false);
    expect(dist(m.pos, hero)).toBeLessThanOrEqual(BALANCE.mobs.scorpion.burrow.out);
    expect(out).toHaveLength(0);                       // spod piasku nie bije
    run(m, () => hero, EMERGE_TIME + 1, out);
    expect(out.some((e) => e.type === 'attack' && e.dmg === 100)).toBe(true);
  });
  it('gdy bohater ucieka – zakopuje się i goni pod ziemią; gdy zgubi – wraca do domu', () => {
    const m = makeMob(1, 'scorpion', [1, 8], [0, 0]);
    run(m, () => [100, 0], 3, [], () => !m.dormant);
    run(m, (t) => [100 + 96 * t, 0], 6, [], () => !!m.dormant);
    expect(m.dormant).toBe(true);
    expect(m.state).toBe('chase');
    run(m, () => [5000, 0], 20);
    expect(m.state).toBe('idle');
    expect(dist(m.pos, m.home)).toBeLessThan(41);
  });
});

describe('robal', () => {
  it('2000 zdrowia, pełza bardzo wolno, pluje z 10 kafli', () => {
    const m = makeMob(2, 'worm', [1, 8], [0, 0]), out: MobEvent[] = [];
    expect(mobDef(m).hp).toBe(2000);
    expect(mobDef(m).range).toBe(10 * 32);
    expect(mobDef(m).speed).toBeLessThan(BALANCE.mobs.golem.speed);
    run(m, () => [310, 0], 1, out);
    expect(out[0]).toMatchObject({ type: 'shoot', mob: m });
    expect(m.pos).toEqual([0, 0]);
    expect(BALANCE.venomSpit.fly).toBe(2);
    expect(96 * BALANCE.venomSpit.fly).toBeGreaterThan(BALANCE.venomSpit.radius * 3);      // bohater zdąży zejść z celu
  });
});

describe('Open Sea i pustynia', () => {
  it('większy obszar za mgłą: 2 × 3 komórki morza i 2 × 2 pustyni, wyspa ze statkiem poza środkiem', () => {
    const at = (n: string) => raw.cells.filter((c) => c.name === n && !c.frame);
    expect(at('Open Sea')).toHaveLength(6);
    expect(at('Sunscar Desert')).toHaveLength(4);
    for (const c of [...at('Open Sea'), ...at('Sunscar Desert')]) expect(inBank(raw.fogBank, c.cx, c.cy) && c.isolated).toBe(true);
    const d = raw.interiors.ghostship.door!;
    expect([d.cx * 1280 + d.u, d.cy * 1280 + d.v]).toEqual(GHOST_DOOR);
    expect(Math.hypot(GHOST_DOOR[0] - 2 * 1280, GHOST_DOOR[1] - 6.5 * 1280)).toBeGreaterThan(500);
  });
  it('postać zapisana na starej wyspie trafia na nową; nowe zapisy bez zmian', () => {
    const p = migratePlace({ cx: 1, cy: 5, u: 684, v: 592 }, 3, 1280);
    expect([p.cx * 1280 + p.u, p.cy * 1280 + p.v]).toEqual(GHOST_DOOR);
    expect(migratePlace({ cx: 1, cy: 5, u: 684, v: 592 }, 4, 1280)).toEqual({ cx: 1, cy: 5, u: 684, v: 592 });
  });
  it('mgła przenosi tylko z północnego skraju Open Sea', () => {
    const go = (cx: number, cy: number, v: number) => fogCrossing(cx, cy, 600, v, 1280, raw.seaEnd!, raw.fogBank!);
    expect(go(2, 5, 20)).toMatchObject({ cx: 2, cy: 4 });
    expect(go(2, 6, 20)).toBeNull();
    expect(go(3, 4, raw.seaEnd! - 4 * 1280)).toMatchObject({ cx: 2, cy: 5 });
  });
  it('pustynia: skorpiony, robale i trzy obozy bandytów', () => {
    const W = { size: 1280, info: {}, land: () => true };
    let id = 1;
    const mobs = raw.cells.filter((c) => c.biome === 'desert' && !c.frame).flatMap((c) => seedCell(c, W, () => id++));
    const n = (k: string) => mobs.filter((m) => m.kind === k).length;
    expect(n('scorpion')).toBeGreaterThan(20);
    expect(n('worm')).toBeGreaterThan(5);
    expect(n('bandit')).toBe(9);
    expect(CAMPS.filter((c) => c.g[1] > 8 * 1280)).toHaveLength(3);
    for (const m of mobs) if (m.kind !== 'bandit') expect(m.hp).toBe(m.kind === 'worm' ? 2000 : 500);
  });
});
