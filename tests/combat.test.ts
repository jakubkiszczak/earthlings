import { describe, expect, it } from 'vitest';
import {
  MOBS, RESPAWN, afterArmor, bowRange, hpRegen, damageMob, damageRange, deathPenalty, gainExp, makeMob, pickKind, playerDamage,
  seeded, spawnPoints, stepToward, updateMob, type MobEvent, type Vec,
} from '../src/logic/combat';
import { EXP_TO_NEXT, MAX_LEVEL } from '../src/logic/character';

const open = () => true;
const fixed = (x: number) => () => x;

describe('potwory – statystyki z planu', () => {
  it('HP, obrażenia i exp', () => {
    expect([MOBS.skeleton.hp, MOBS.skeleton.dmg, MOBS.skeleton.exp]).toEqual([130, 50, 200]);   // +30% HP
    expect([MOBS.zombie.hp, MOBS.zombie.dmg, MOBS.zombie.exp]).toEqual([300, 140, 400]);
    expect([MOBS.wolf.hp, MOBS.wolf.dmg, MOBS.wolf.exp]).toEqual([104, 30, 50]);   // +30% HP
  });
});

describe('AI potwora', () => {
  it('zauważa gracza, goni i atakuje w zasięgu z odstępem', () => {
    const m = makeMob(1, 'wolf', [0, 0], [0, 0]);
    const ev: MobEvent[] = [];
    const player = { pos: [100, 0] as Vec, alive: true };
    updateMob(m, 0.1, player, open, fixed(0.5), ev);
    expect(m.state).toBe('chase');
    for (let i = 0; i < 40; i++) updateMob(m, 0.1, player, open, fixed(0.5), ev);
    expect(m.pos[0]).toBeGreaterThan(70);
    const attacks = ev.filter((e) => e.type === 'attack');
    expect(attacks.length).toBeGreaterThanOrEqual(1);
    expect(attacks[0]).toMatchObject({ dmg: 30 });
    // odstęp między atakami
    const n0 = attacks.length;
    for (let i = 0; i < 5; i++) updateMob(m, 0.1, player, open, fixed(0.5), ev);
    expect(ev.filter((e) => e.type === 'attack').length - n0).toBeLessThanOrEqual(1);
  });

  it('nie atakuje gracza na murze (duża różnica wysokości), po chwili wraca', () => {
    const m = makeMob(1, 'wolf', [0, 0], [0, 0]);
    const ev: MobEvent[] = [];
    const h = (u: number) => (u > 50 ? 168 : 48);              // mur od u = 50
    const player = { pos: [60, 0] as Vec, alive: true, h: 168 };
    updateMob(m, 0.1, player, open, fixed(0.5), ev, h);
    expect(m.state).toBe('idle');                              // nie zauważa gracza na murze
    m.state = 'chase';                                         // np. trafiony strzałą z muru
    m.pos = [40, 0];
    for (let i = 0; i < 35; i++) updateMob(m, 0.1, player, open, fixed(0.5), ev, h);
    expect(ev.filter((e) => e.type === 'attack').length).toBe(0);
    expect(['return', 'idle']).toContain(m.state);              // zrezygnował z pościgu
    // ten sam poziom – atakuje
    const m2 = makeMob(2, 'wolf', [0, 0], [0, 0]);
    for (let i = 0; i < 10; i++) updateMob(m2, 0.1, { pos: [20, 0] as Vec, alive: true, h: 48 }, open, fixed(0.5), ev, h);
    expect(ev.filter((e) => e.type === 'attack').length).toBeGreaterThan(0);
  });

  it('goni gracza bez ograniczenia odległości, po jego śmierci leczy się i zostaje na miejscu', () => {
    const m = makeMob(1, 'skeleton', [0, 0], [0, 0]);
    m.state = 'chase';
    m.pos = [3000, 0];
    m.hp = 20;
    const ev: MobEvent[] = [];
    updateMob(m, 0.1, { pos: [3200, 0], alive: true }, open, fixed(0.5), ev);
    expect(m.state).toBe('chase');
    expect(m.pos[0]).toBeGreaterThan(3000);
    updateMob(m, 0.1, { pos: [3200, 0], alive: false }, open, fixed(0.5), ev);
    expect(m.state).toBe('idle');                              // zrezygnował z pościgu – zostaje na miejscu
    expect(m.hp).toBe(MOBS.skeleton.hp);
    expect(m.pos[0]).toBeGreaterThan(2900);
  });

  it('powalony nie rusza się i nie atakuje', () => {
    const m = makeMob(1, 'zombie', [0, 0], [0, 0]);
    m.state = 'chase'; m.stun = 3;
    const ev: MobEvent[] = [];
    for (let i = 0; i < 25; i++) updateMob(m, 0.1, { pos: [10, 0], alive: true }, open, fixed(0.5), ev);
    expect(ev).toHaveLength(0);
    expect(m.pos).toEqual([0, 0]);
  });

  it('odrzut zatrzymuje się na przeszkodzie', () => {
    const m = makeMob(1, 'wolf', [0, 0], [0, 0]);
    m.knock = { dir: [1, 0], left: 320 };
    const wall = (u: number) => u < 100;
    for (let i = 0; i < 20; i++) updateMob(m, 0.05, { pos: [-500, 0], alive: true }, wall, fixed(0.5), []);
    expect(m.pos[0]).toBeLessThan(100);
    expect(m.pos[0]).toBeGreaterThan(60);
    expect(m.knock).toBeNull();
  });

  it('martwy odradza się po 15 s z pełnym HP w punkcie startu', () => {
    const m = makeMob(1, 'wolf', [0, 0], [5, 5]);
    m.pos = [40, 40];
    expect(damageMob(m, 500)).toBe(true);
    const ev: MobEvent[] = [];
    for (let t = 0; t < RESPAWN - 0.2; t += 0.1) updateMob(m, 0.1, { pos: [0, 0], alive: true }, open, fixed(0.5), ev);
    expect(m.state).toBe('dead');
    updateMob(m, 0.3, { pos: [0, 0], alive: true }, open, fixed(0.5), ev);
    expect(m.state).toBe('idle');
    expect(m.hp).toBe(104);
    expect(m.pos).toEqual([5, 5]);
    expect(ev.some((e) => e.type === 'respawn')).toBe(true);
  });

  it('ślizga się wzdłuż ściany', () => {
    const p: Vec = [0, 0];
    const walk = (u: number, w: number) => !(u > 5 && w < 5);
    expect(stepToward(p, [20, 20], 10, walk)).toBe(true);
  });
});

describe('gracz', () => {
  it('obrażenia: broń + Siła wręcz (wojownik), broń + Zręczność na odległość (łowca)', () => {
    const a = { str: 22, dex: 10, agi: 0, vit: 22, ene: 10, luc: 0 };
    expect(damageRange('warrior', a, { name: '', min: 8, max: 12 })).toEqual([30, 34]);
    expect(damageRange('hunter', a, { name: '', min: 8, max: 12 })).toEqual([18, 22]);
    expect(damageRange('healer', a, { name: '', min: 8, max: 12 })).toEqual([30, 34]);
    expect(playerDamage('warrior', a, { name: '', min: 8, max: 12 }, fixed(0))).toBe(30);
    expect(playerDamage('warrior', a, { name: '', min: 8, max: 12 }, fixed(0.999))).toBe(34);
  });

  it('bez broni (pięści): obrażenia tylko z Siły, dla każdej klasy', () => {
    const a = { str: 22, dex: 40, agi: 0, vit: 22, ene: 40, luc: 0 }, fists = { name: 'Fists', min: 0, max: 0, fists: true };
    for (const c of ['warrior', 'hunter', 'wizard', 'healer'] as const) expect(damageRange(c, a, fists)).toEqual([22, 22]);
  });

  it('pancerz zmniejsza obrażenia', () => {
    expect(afterArmor(100, 0)).toBe(100);
    expect(afterArmor(100, 100)).toBe(50);
  });

  it('exp i awans wg tabeli, maks. poziom 99', () => {
    const p = { level: 1, exp: 0, points: 0 };
    expect(gainExp(p, 89)).toBe(0);
    expect(gainExp(p, 1)).toBe(1);
    expect(p).toEqual({ level: 2, exp: 0, points: 5 });
    // wilki z łąki (poziom 1: 45 exp): 2 na 2. poziom, 6 na 3., 20 na 4., 50 na 5.
    expect(EXP_TO_NEXT.slice(1, 5).map((e) => e / 45)).toEqual([2, 6, 20, 50]);
    expect(gainExp(p, 270 + 900 + 2250)).toBe(3);
    expect(p.level).toBe(5);
    expect(EXP_TO_NEXT.length).toBe(MAX_LEVEL);                         // indeksy 1–98, poziom 99 bez progu
    for (let l = 2; l < MAX_LEVEL; l++) expect(EXP_TO_NEXT[l]).toBeGreaterThan(EXP_TO_NEXT[l - 1]);
    for (let l = 7; l < MAX_LEVEL; l++) expect(EXP_TO_NEXT[l] - EXP_TO_NEXT[l - 1]).toBeGreaterThanOrEqual(EXP_TO_NEXT[l - 1] - EXP_TO_NEXT[l - 2]);
    const rest = EXP_TO_NEXT.slice(5).reduce((a, b) => a + b, 0);
    expect(gainExp(p, rest + 50000)).toBe(94);
    expect(p.level).toBe(99);
    expect(p.exp).toBe(0);
    expect(gainExp(p, 100)).toBe(0);
  });

  it('zasięg łuku: 180 tekseli (8 kafli − 30%), +1 kafel za każde 10 Zręczności powyżej 20', () => {
    expect(bowRange(20)).toBe(180);
    expect(bowRange(29)).toBe(180);
    expect(bowRange(30)).toBe(212);
    expect(bowRange(45)).toBe(244);
    expect(bowRange(10)).toBe(180);
  });

  it('odnawianie zdrowia: 30 HP/min za każde pełne 10 Witalności', () => {
    expect(hpRegen(9) * 60).toBe(0);
    expect(hpRegen(22) * 60).toBe(60);
    expect(hpRegen(30) * 60).toBe(90);
  });

  it('kara za śmierć: 10% złota', () => {
    expect(deathPenalty(155)).toBe(15);
  });
});

describe('rozmieszczenie', () => {
  it('30 punktów z odstępami, tylko w przechodnim terenie', () => {
    const walk = (u: number, _v: number) => !(u > 500 && u < 700);
    const pts = spawnPoints(1280, 30, walk, seeded(3));
    expect(pts).toHaveLength(30);
    for (const p of pts) expect(walk(p[0], p[1])).toBe(true);
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1])).toBeGreaterThanOrEqual(56);
  });

  it('typy wg biomu, miasto bez potworów', () => {
    expect(pickKind('cemetery', 0.1)).toBe('zombie');
    expect(pickKind('meadow', 0.1)).toBe('wolf');
    expect(pickKind('town', 0.1)).toBeNull();
  });
});

describe('czarodziej', () => {
  it('laska na start, obrażenia z Energii, zasięg laski i Tarcza magii pochłania połowę', async () => {
    const { startInventory, computeStats } = await import('../src/logic/items');
    const { baseAttributes } = await import('../src/logic/character');
    const L = await import('../src/logic/combat');
    const inv = startInventory('wizard');
    expect(inv.eq.weapon).toBe('staff1');
    const a = baseAttributes('elf', 'wizard');
    expect(a.ene).toBe(22);
    const st = computeStats(a, inv);
    expect(st.staff).toBe(true);
    expect(L.damageRange('wizard', a, st.weapon)).toEqual([10 + 11, 10 + 11]);
    expect(L.staffRange(25)).toBe(L.STAFF_RANGE);
    expect(L.STAFF_RANGE).toBe(208);                                 // 160 × 1,3
    expect(L.staffRange(35)).toBe(L.STAFF_RANGE + Math.round(L.TILE * 1.3));
    expect(L.afterShield(100)).toBe(50);
    expect(L.afterShield(1)).toBe(1);
    expect(L.skillsOf('wizard', 'human').map((s) => s.id)).toEqual(expect.arrayContaining(['firebolt', 'shield', 'quake', 'firewall', 'meteor', 'waterwalk', 'icearrow']));
    expect(L.MAGIC_SHIELD_TIME).toBe(30);
  });
});
