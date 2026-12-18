import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { isUndead, leech, makeMob, MOBS, resisted, shamanHeals, updateMob, type Mob, type MobEvent, type Vec } from '../src/logic/combat';
import { isSuperPotion, ITEMS, rollChest, rollLoot } from '../src/logic/items';
import { fallDamagePct, planJump, TERRACE } from '../src/logic/jump';
import { clearLine, navPath } from '../src/logic/nav';
import type { InteriorInfo } from '../src/types';

const world = JSON.parse(readFileSync('assets/generated/world/world.json', 'utf8')) as { interiors: Record<string, InteriorInfo> };
const D = (k: string) => world.interiors[k].dungeon!;
const count = (k: string, kind: string) => D(k).mobs.filter((m) => m.kind === kind).length;

describe('potwory podziemi', () => {
  it('statek-widmo: 3 upiory i 3 szkielety', () => {
    expect([count('ghostship', 'wraith'), count('ghostship', 'skeleton'), D('ghostship').mobs.length]).toEqual([3, 3, 6]);
  });

  it('statystyki z zamówienia', () => {
    const s = (k: keyof typeof MOBS) => [MOBS[k].hp, MOBS[k].dmg, MOBS[k].def ?? 0];
    expect(s('vampire')).toEqual([1000, 150, 30]);
    expect(s('wraith')).toEqual([500, 100, 0]);
    expect(s('bat')).toEqual([100, 30, 0]);
    expect(s('goblin')).toEqual([250, 40, 30]);
    expect(s('goblin_sniper')).toEqual([180, 70, 20]);
    expect(s('goblin_shaman').slice(0, 2)).toEqual([150, 50]);
    expect(MOBS.wraith.manaDrain).toBe(0.1);
    expect(BALANCE.shamanFire).toMatchObject({ burnDps: 10, burnTime: 2 });
    expect(MOBS.bat.speed).toBeGreaterThan(Math.max(MOBS.wolf.speed, MOBS.vampire.speed));
    expect(resisted('vampire', 130, 'slash')).toBe(100);
    expect([isUndead('vampire'), isUndead('wraith'), isUndead('goblin')]).toEqual([true, true, false]);
  });

  it('wampir po trafieniu odzyskuje 5% zdrowia, nie ponad maksimum', () => {
    const v = makeMob(1, 'vampire', [0, 0], [0, 0]);
    expect(leech(v)).toBe(0);
    v.hp = 500;
    expect(leech(v)).toBe(50);
    v.hp = 980;
    leech(v);
    expect(v.hp).toBe(1000);
  });

  it('szaman co 3 s leczy najciężej rannego goblina o 50%, siebie nie', () => {
    const s = makeMob(1, 'goblin_shaman', [0, 0], [0, 0]), a = makeMob(2, 'goblin', [0, 0], [40, 0]), b = makeMob(3, 'goblin_sniper', [0, 0], [0, 40]);
    s.hp = 10; a.hp = 50; b.hp = 150;
    const out: MobEvent[] = [];
    shamanHeals([s, a, b], 0.1, out);
    expect(out).toMatchObject([{ type: 'heal', amount: 125 }]);
    expect([s.hp, a.hp, b.hp]).toEqual([10, 175, 150]);
    s.atkT = -1;
    shamanHeals([s, a, b], 2.8, out);
    expect(out).toHaveLength(1);
    shamanHeals([s, a, b], 0.3, out);
    expect(out).toHaveLength(2);
    const far = makeMob(4, 'goblin', [0, 0], [900, 0]);
    far.hp = 1; s.atkT = -1; s.healCd = 0;
    shamanHeals([s, far], 0.1, out);
    expect(far.hp).toBe(1);
  });

  it('Super Potion wypada z wampira z szansą 0,5%, także przy dużym Szczęściu', () => {
    const seq = (r: number) => () => r;
    expect(rollLoot('vampire', 500, seq(0.0051)).mats).toBeUndefined();
    expect(rollLoot('vampire', 0, seq(0.0049)).mats).toEqual(['super_potion']);
    expect(rollLoot('wraith', 0, seq(0.0001)).mats).toBeUndefined();
    expect([isSuperPotion('super_potion'), BALANCE.superPotion]).toEqual([true, 0.2]);
  });

  it('nie zauważa bohatera przez ścianę', () => {
    const m = makeMob(1, 'goblin', [0, 0], [0, 0]);
    const run = (sees: boolean) => { for (let i = 0; i < 10; i++) updateMob(m, 0.05, { pos: [60, 0], alive: true, sees: () => sees }, () => true, () => 0.5, []); return m.state; };
    expect(run(false)).toBe('idle');
    expect(run(true)).toBe('chase');
  });
});

describe('poziomy podziemi', () => {
  it('dokładnie 3 wampiry, wszystkie na 2. poziomie katakumb; w jaskini gobliny i nietoperze', () => {
    expect([count('crypt1', 'vampire'), count('crypt2', 'vampire')]).toEqual([0, 3]);
    for (const k of ['cave1', 'cave2', 'cave3']) expect(D(k).mobs.every((m) => m.kind === 'bat' || m.kind.startsWith('goblin'))).toBe(true);
    for (const k of ['crypt1', 'crypt2']) expect(D(k).mobs.every((m) => ['vampire', 'wraith', 'bat'].includes(m.kind))).toBe(true);
  });

  it('wejścia: katakumby z cmentarza, jaskinia spod Stormhornu, głębsze poziomy z poziomu wyżej', () => {
    const I = world.interiors;
    expect(I.crypt1.door).toMatchObject({ cx: -1, cy: 3 });
    expect(I.cave1.door).toMatchObject({ cx: 3, cy: 0 });
    expect([I.crypt2.parent, I.cave2.parent, I.cave3.parent]).toEqual(['crypt1', 'cave1', 'cave2']);
    expect(Object.keys(I).slice(0, 4)).toEqual(['shop', 'tavern', 'tavern_up', 'ghostship']);
  });

  it('skrzynia: im głębiej, tym więcej złota; przedmiot tieru 2 albo 3', () => {
    const lo = rollChest(1, () => 0.9), hi = rollChest(3, () => 0.1);
    expect(ITEMS[lo.item].tier).toBe(2);
    expect(ITEMS[hi.item].tier).toBe(3);
    expect(hi.gold).toBeGreaterThan(lo.gold);
  });
});

describe('tarasy', () => {
  it('w górę o jeden taras, w dół dowolnie, przed przeszkodą stop', () => {
    const step = (h: number) => (u: number) => (u < 20 ? 48 : h);
    expect(planJump([0, 0], [1, 0], 40, 48, step(72), 24)).toEqual({ to: [40, 0], dh: 24 });
    expect(planJump([0, 0], [1, 0], 40, 48, step(96), 24)).toEqual({ to: [16, 0], dh: 0 });
    expect(planJump([0, 0], [1, 0], 40, 120, (u) => (u < 20 ? 120 : 24), 24).dh).toBe(-96);
    expect(planJump([0, 0], [1, 0], 40, 48, (u) => (u < 20 ? 48 : null), 24).to).toEqual([16, 0]);
  });

  it('upadek: dwa tarasy bez obrażeń, potem 10% za taras', () => {
    const f = (n: number) => fallDamagePct(n * TERRACE, BALANCE.terrain.fall);
    expect([f(1), f(2), f(3), f(5)]).toEqual([0, 0, 0.1, 0.3].map((x) => expect.closeTo(x)));
  });
});

describe('droga potworów przez most', () => {
  // rzeka 0 ≤ v < 100, most 34 teksele szeroki przy u = 200
  const walk = (u: number, v: number) => v < 0 || v >= 100 || Math.abs(u - 200) < 17;

  it('znajduje most i dochodzi do bohatera na drugim brzegu', () => {
    const path = navPath([0, -60], [0, 160], walk)!;
    let a: Vec = [0, -60];
    for (const p of path) { expect(clearLine(a, p, walk, 0)).toBe(true); a = p; }
    const m: Mob = makeMob(1, 'wolf', [0, 0], [0, -60]);
    m.state = 'chase';
    for (let i = 0; i < 400 && Math.hypot(m.pos[0], m.pos[1] - 160) > 40; i++) updateMob(m, 0.05, { pos: [0, 160], alive: true }, walk, () => 0.5, [], undefined, undefined, (f, t) => navPath(f, t, walk));
    expect(Math.hypot(m.pos[0], m.pos[1] - 160)).toBeLessThanOrEqual(40);
  });
});
