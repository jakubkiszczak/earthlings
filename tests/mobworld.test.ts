// Wspólne potwory na serwerze: prawdziwa mapa, cel, wkład, wsparcie, limity obrażeń, śmierć i odrodzenie, widoczność.
import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { mobDef, seeded } from '../src/logic/combat';
import { MobWorld, type Fighter, type WorldMob } from '../src/logic/mobworld';
import { loadWorld } from '../server/world';

const W = loadWorld(new URL('../', import.meta.url));
let w: MobWorld, killed: WorldMob[];
const wolf = () => [...w.mobs.values()].find((m) => m.kind === 'wolf' && m.cell[0] === 1 && m.cell[1] === 2)!;
const fighter = (id: string, g: [number, number], o: Partial<Fighter> = {}): Fighter => ({ id, g, h: W.mobs.height(...g), alive: true, level: 10, ...o });
beforeEach(() => { w = new MobWorld(W.mobs, W.cells, W.dungeons, W.guards, seeded(5)); killed = []; w.onKill = (m) => killed.push({ ...m, score: new Map(m.score) }); });

describe('świat potworów', () => {
  it('obsadza wszystkie krainy i podziemia; potwory stoją na przechodnim gruncie', () => {
    const all = [...w.mobs.values()], cells = new Set(all.map((m) => m.cell.join()));
    expect(all.length).toBeGreaterThan(500);
    expect(cells.size).toBeGreaterThan(25);
    expect(all.filter((m) => m.kind === 'vampire').length).toBeGreaterThan(0);
    expect(all.filter((m) => !m.seatFace && !m.fixed && !W.mobs.walk(m.pos[0], m.pos[1])).map((m) => m.kind)).toEqual([]);
  });
  it('goni i atakuje gracza, a Kamuflażu nie widzi', () => {
    const m = wolf(), at: [number, number] = [m.pos[0] + 30, m.pos[1]];
    for (let i = 0; i < 30; i++) w.tick(0.1, [fighter('a', at, { cap: 0 })]);
    expect(m.state).not.toBe('chase');
    const ev = []; m.pos = [...m.home];
    for (let i = 0; i < 60; i++) ev.push(...w.tick(0.1, [fighter('a', at)]));
    expect(ev.some(([to, e]) => to === 'a' && e.t === 'attack' && e.id === m.id)).toBe(true);
  });
  it('wkład dwóch graczy, śmierć raz, odrodzenie', () => {
    const m = wolf(), hp = mobDef(m).hp, f = [fighter('a', [...m.pos]), fighter('b', [...m.pos])];
    w.tick(0.1, f);
    w.hit('a', m.id, Math.round(hp * 0.7)); w.hit('b', m.id, hp * 5); w.hit('b', m.id, 50);
    expect(killed).toHaveLength(1);
    expect(killed[0].score.get('a')).toBe(Math.round(hp * 0.7));
    expect(killed[0].score.get('a')! + killed[0].score.get('b')!).toBe(hp);
    expect(m.state).toBe('dead');
    for (let i = 0; i < 700 && m.state === 'dead'; i++) w.tick(0.1, []);
    expect(m.state).toBe('idle');
    expect(m.hp).toBe(hp);
  });
  it('nie przyjmuje ciosów z daleka, od martwych i ponad limit', () => {
    const m = wolf(); m.hp = 1e9;
    w.tick(0.1, [fighter('daleko', [m.pos[0] + 2000, m.pos[1]]), fighter('martwy', [...m.pos], { alive: false }), fighter('a', [...m.pos])]);
    m.hp = 1e9;
    w.hit('daleko', m.id, 10); w.hit('martwy', m.id, 10); w.hit('nikt', m.id, 10); w.hit('a', m.id, NaN); w.hit('a', m.id, -5);
    expect(m.hp).toBe(1e9);
    for (let i = 0; i < 100; i++) w.hit('a', m.id, 1e6);
    const { base, perLevel, rate } = BALANCE.online.mobs.hit;
    expect(1e9 - m.hp).toBe((base + perLevel * 10) * rate);
  });
  it('wsparcie: leczenie, Błogosławieństwo i klątwa dają punkty z górnym limitem', () => {
    const m = wolf(), hp = mobDef(m).hp;
    for (const o of [...w.mobs.values()]) if (o !== m) w.mobs.delete(o.id);          // punkty za leczenie dzielą się na walczące potwory – tu jeden
    const f = ['a', 'h', 'x'].map((id) => fighter(id, [...m.pos]));
    w.tick(0.1, f);
    w.hit('a', m.id, 10);
    w.healed('h', 'a', 15);
    expect(m.score.get('h')).toBe(15);
    w.healed('a', 'a', 99);
    expect(m.score.get('a')).toBe(10);
    w.buffed('h', 'a', 60); w.hit('a', m.id, 10);
    expect(m.score.get('h')).toBeCloseTo(15 + 10 * BALANCE.party.buff);
    w.fx('x', m.id, { curse: 10 });
    expect(m.curse).toBe(10);
    expect(m.score.get('x')).toBeCloseTo(10 * BALANCE.party.weaken * hp);
    const before = m.score.get('x');
    w.fx('x', m.id, { curse: 10 });                                          // odnowienie tego samego nic nie dodaje
    expect(m.score.get('x')).toBe(before);
    w.healed('h', 'a', 1e6);
    expect(m.score.get('h')).toBeCloseTo(hp * BALANCE.party.supportMax);
    w.fx('a', m.id, { knock: [NaN, 1, 50], pull: ['x', 1] as never, stun: Infinity });
    expect(m.knock).toBeNull();
    expect(m.stun).toBe(0);
  });
  it('widok: pojawienie, zmiany, zniknięcie; bez zmian – nic', () => {
    const m = wolf(), v = w.view('a', [...m.pos]);
    expect(v.in.some((x) => x.id === m.id && x.k === 'wolf')).toBe(true);
    expect(w.view('a', [...m.pos])).toEqual({ in: [], out: [], up: [] });
    m.hp -= 5;
    expect(w.view('a', [...m.pos]).up.map((p) => p[0])).toEqual([m.id]);
    expect(w.view('a', [m.pos[0] + 5000, m.pos[1]]).out).toContain(m.id);
  });
});
