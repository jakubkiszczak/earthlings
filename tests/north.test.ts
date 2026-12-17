import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { cellStep } from '../src/logic/cells';
import {
  damageMob, GOLEM_WAKE_TIME, makeMob, MOBS, resisted, updateMob, wakeNextGolem, type Mob, type MobEvent, type Vec,
} from '../src/logic/combat';

const walk = () => true;
const rng = () => 0.5;
/** pięć posągów w rzędzie co 100 tekseli, kolejność 0..4 */
const statues = (): Mob[] => [0, 1, 2, 3, 4].map((i) => { const m = makeMob(i + 1, 'golem', [1, -3], [i * 100, 0]); m.order = i; return m; });
const tick = (m: Mob, t: number, player: Vec, out: MobEvent[] = [], dt = 0.05) => {
  for (let s = 0; s < t; s += dt) updateMob(m, dt, { pos: player, alive: true }, walk, rng, out);
  return out;
};

describe('golemy Przesmyku Cieni', () => {
  it('statystyki ze specyfikacji: 500 HP, 100 obrażeń, pancerz 50, odporność 50% na ogień i strzały, odrodzenie 150 s', () => {
    const g = MOBS.golem;
    expect([g.hp, g.dmg, g.def, g.respawn, g.wake]).toEqual([500, 100, 50, 150, 160]);
    expect(g.speed).toBeLessThan(MOBS.zombie.speed);
    expect(resisted('golem', 100, 'slash')).toBe(67);           // 100 × 100 / 150
    expect(resisted('golem', 100, 'fire')).toBe(33);            // −50%, potem pancerz
    expect(resisted('golem', 100, 'arrow')).toBe(33);
  });

  it('posąg jest nietykalny i nie atakuje', () => {
    const [g] = statues();
    expect(g.dormant).toBe(true);
    expect(damageMob(g, 999)).toBe(false);
    expect(g.hp).toBe(500);
    expect(tick(g, 3, [g.pos[0] + 20, 0])).toEqual([]);
  });

  it('budzą się po kolei, jeden naraz, gdy bohater podejdzie na 5 kafli', () => {
    const gs = statues();
    expect(wakeNextGolem(gs, [1000, 1000])).toBeNull();          // za daleko
    // bohater przy trzecim i czwartym – budzi się pierwszy w kolejności z tych w zasięgu
    expect(wakeNextGolem(gs, [280, 0])?.order).toBe(2);
    expect(wakeNextGolem(gs, [280, 0])).toBeNull();              // jeden już walczy
    const g = gs[2];
    tick(g, GOLEM_WAKE_TIME + 0.1, [280, 0]);
    expect(g.state).toBe('chase');
    damageMob(g, 1e6);
    expect(g.state).toBe('dead');
    expect(wakeNextGolem(gs, [280, 0])?.order).toBe(3);          // następny w zasięgu
  });

  it('atak: obrażenia w chwili uderzenia pięściami (hitAt), nie na początku zamachu', () => {
    const [g] = statues();
    wakeNextGolem([g], [10, 0]);
    const out: MobEvent[] = [];
    tick(g, GOLEM_WAKE_TIME + 0.06, [10, 0], out);
    expect(g.atkT).toBeGreaterThanOrEqual(0);
    expect(out.length).toBe(0);
    tick(g, MOBS.golem.hitAt!, [10, 0], out);
    expect(out[0]).toMatchObject({ type: 'attack', dmg: 100 });
  });

  it('odskok przed uderzeniem: pudło', () => {
    const [g] = statues();
    wakeNextGolem([g], [10, 0]);
    const out: MobEvent[] = [];
    tick(g, GOLEM_WAKE_TIME + 0.06, [10, 0], out);
    tick(g, MOBS.golem.hitAt!, [300, 0], out);                  // bohater daleko w chwili ciosu
    expect(out.filter((e) => e.type === 'attack')).toEqual([]);
  });

  it('odradza się po 2,5 minuty jako posąg na swoim cokole', () => {
    const [g] = statues();
    g.order = 3;
    damageMob(Object.assign(g, { dormant: false }), 1e6);
    const out = tick(g, 149, [5000, 0], [], 0.5);
    expect(g.state).toBe('dead');
    tick(g, 1.5, [5000, 0], out, 0.5);
    expect(out.some((e) => e.type === 'respawn')).toBe(true);
    expect(g).toMatchObject({ state: 'idle', dormant: true, hp: 500, order: 3, pos: [0, 0] });
  });

  it('po ucieczce bohatera wraca na cokół i znów jest posągiem', () => {
    const [g] = statues();
    wakeNextGolem([g], [10, 0]);
    tick(g, GOLEM_WAKE_TIME + 0.1, [10, 0]);
    g.pos = [60, 0];
    tick(g, 10, [5000, 0]);                                     // bohater uciekł dalej niż smycz
    expect(g.dormant).toBe(true);
  });
});

describe('pająki Spider Hollows', () => {
  it('200 HP, 60 obrażeń, ugryzienie zatruwa', () => {
    expect([MOBS.spider.hp, MOBS.spider.dmg, MOBS.spider.poison]).toEqual([200, 60, true]);
    const s = makeMob(1, 'spider', [1, -2], [0, 0]);
    s.state = 'chase';
    const out = tick(s, 1, [10, 0]);
    expect(out.find((e) => e.type === 'attack')).toMatchObject({ dmg: 60, poison: true });
    expect(BALANCE.poison.dps * BALANCE.poison.time).toBeGreaterThan(0);
  });

  it('odradza się w swoim legowisku (stałe miejsce)', () => {
    const s = makeMob(1, 'spider', [1, -2], [40, 40]);
    s.fixed = true; s.variant = 'venom';
    damageMob(s, 1e6);
    const out = tick(s, BALANCE.respawn + 1, [5000, 0], [], 0.5);
    expect(out.some((e) => e.type === 'respawn')).toBe(true);
    expect(s).toMatchObject({ fixed: true, variant: 'venom', pos: [40, 40] });
  });
});

describe('przejścia do komórek spoza kwadratu świata', () => {
  it('z Meadows (1,-1) na północ do Spider Hollows (1,-2), gdy świat ją zna', () => {
    const has = (x: number, y: number) => (x >= -1 && x < 4 && y >= -1 && y < 4) || (x === 1 && (y === -2 || y === -3));
    expect(cellStep(1, -1, 600, -1, 1280, 3)).toBeNull();
    expect(cellStep(1, -1, 600, -1, 1280, 3, has)).toEqual({ dx: 0, dy: -1 });
    expect(cellStep(1, -2, 600, -1, 1280, 3, has)).toEqual({ dx: 0, dy: -1 });
    expect(cellStep(1, -3, 600, -1, 1280, 3, has)).toBeNull();
    expect(cellStep(1, -2, -1, 600, 1280, 3, has)).toBeNull();     // obok – poza światem
  });
});
