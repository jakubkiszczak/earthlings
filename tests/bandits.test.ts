import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { calmZone, CAMPS, CAMP_SEATS, campPoint } from '../src/data/structures';
import { alertCamp, calmMob, damageMob, makeBandit, mobDef, MOBS, resisted, RISE_TIME, updateMob, type Mob, type MobEvent, type Vec } from '../src/logic/combat';
import { ITEMS, MATERIALS, rollLoot } from '../src/logic/items';

const free = () => true;
const rng = () => 0.5;
const tick = (m: Mob, t: number, player: Vec, out: MobEvent[] = [], walk: (u: number, v: number) => boolean = free, dt = 0.05) => {
  for (let s = 0; s < t; s += dt) updateMob(m, dt, { pos: player, alive: true }, walk, rng, out);
  return out;
};
const club = () => makeBandit(1, [2, 0], [0, 0], [0, 30], 0, false);
const archer = () => makeBandit(2, [2, 0], [0, 0], [0, 30], 0, true);

describe('obozy bandytów', () => {
  it('doświadczenie: bandyta 300, szkielet 200, pająk 350', () => {
    expect([MOBS.bandit.exp, mobDef(archer()).exp, MOBS.skeleton.exp, MOBS.spider.exp]).toEqual([300, 300, 200, 350]);
  });

  it('300 HP, 70 obrażeń, pancerz 5, zauważa z 8 kafli, odrodzenie 3 min, najwyżej 20 kafli od obozu', () => {
    const b = MOBS.bandit;
    expect([b.hp, b.dmg, b.def, b.aggro / 32, b.respawn, b.camp! / 32]).toEqual([300, 70, 5, 8, 180, 20]);
    expect(resisted('bandit', 105, 'slash')).toBe(100);
  });

  it('siedzi przy ogniu twarzą do niego, dopóki bohater jest daleko', () => {
    const b = club();
    tick(b, 20, [300, 0]);
    expect(b).toMatchObject({ state: 'idle', seated: true, pos: [0, 0], face: [0, 30] });
  });

  it('zauważa bohatera, najpierw wstaje, potem rusza', () => {
    const b = club();
    tick(b, 0.1, [200, 0]);
    expect(b.state).toBe('chase');
    expect(b.seated).toBe(false);
    expect(b.pos).toEqual([0, 0]);
    tick(b, RISE_TIME + 0.5, [200, 0]);
    expect(b.pos[0]).toBeGreaterThan(5);
  });

  it('maczuga: obrażenia w chwili uderzenia; łucznik strzela z dystansu, strzała wylatuje po hitAt', () => {
    const a = archer(), out: MobEvent[] = [];
    tick(a, RISE_TIME + 0.4, [150, 0], out);
    expect(out).toEqual([]);
    tick(a, 0.7, [150, 0], out);
    expect(out).toMatchObject([{ type: 'shoot', dmg: 70 }]);
    expect(a.pos).toEqual([0, 0]);                                // strzela z miejsca
    const hits = tick(club(), 1.2, [20, 0]);
    expect(hits).toMatchObject([{ type: 'attack', dmg: 70 }]);
  });

  it('ponad 20 kafli od obozu przestaje gonić, wraca do ognia i siada', () => {
    const b = club();
    b.state = 'chase'; b.seated = false; b.pos = [650, 0];
    tick(b, 0.1, [700, 0]);
    expect(b.state).toBe('return');
    tick(b, 15, [2000, 0]);
    expect(b).toMatchObject({ state: 'idle', seated: true, pos: [0, 0], hp: 300, face: [0, 30] });
  });

  it('gdy jeden rusza, wstaje cały obóz (inny obóz nie)', () => {
    const a = club(), b = archer(), far = makeBandit(3, [2, 1], [0, 0], [0, 30], 1, false);
    damageMob(a, 10);
    alertCamp([a, b, far], [300, 0]);
    expect([b.state, far.state]).toEqual(['chase', 'idle']);
  });

  it('obchodzi przeszkodę stojącą na drodze do bohatera', () => {
    const b = club();
    const wall = (u: number, v: number) => !(u > 40 && u < 60 && v > -50 && v < 50);
    const out = tick(b, 25, [100, 0], [], wall);
    expect(out.some((e) => e.type === 'attack')).toBe(true);
  });

  it('odradza się w obozie przy ogniu, z tym samym uzbrojeniem; po śmierci bohatera wraca do ognia', () => {
    const a = archer();
    damageMob(a, 1e6);
    const out = tick(a, 181, [5000, 0], [], free, 0.5);
    expect(out.some((e) => e.type === 'respawn')).toBe(true);
    expect(a).toMatchObject({ variant: 'archer', seated: true, fixed: true, campId: 0, pos: [0, 0] });
    a.state = 'chase'; a.seated = false; a.pos = [100, 0];
    calmMob(a);
    expect(a.state).toBe('return');
  });

  it('łup: materiały z obozu (sztabka żelaza 25%), każdy jest przedmiotem z licznikiem', () => {
    expect(BALANCE.banditLoot.iron_bar).toBe(0.25);
    for (const id of Object.keys(BALANCE.banditLoot)) { expect(MATERIALS).toContain(id); expect(ITEMS[id].slot).toBe('material'); }
    expect(rollLoot('bandit', 0, () => 0.01).mats).toEqual(Object.keys(BALANCE.banditLoot));
    expect(rollLoot('bandit', 0, () => 0.99).mats).toBeUndefined();
    expect(rollLoot('wolf', 0, () => 0.01).mats).toBeUndefined();
  });

  it('dziewięć obozów (pierwsze dwa: Dark Forest i Hills, trzy ostatnie na pustyni), trzech bandytów, inne potwory trzymają się z dala', () => {
    expect(CAMPS.map((c) => [Math.floor(c.g[0] / 1280), Math.floor(c.g[1] / 1280)])).toEqual([[3, -1], [3, 1], [2, -1], [0, 0], [-1, 2], [2, 3], [1, 8], [2, 8], [2, 9]]);
    expect(CAMP_SEATS.length).toBe(3);
    for (const c of CAMPS) { expect(calmZone(...campPoint(c, 'fire'))).toBe(true); expect(calmZone(c.g[0] + 260, c.g[1])).toBe(false); }
  });
});
