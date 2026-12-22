import { describe, expect, it } from 'vitest';
import { attackInterval, healAmount, hitChance, makeMob, mobAgi, mobDef, mobDex, MOBS, resisted, rollLevel, seeded, updateMob, zoneLevels, type MobKind } from '../src/logic/combat';
import { ATTR_MAX, capAllocation, CLASSES, LOCKED_CLASSES, maxHp, MAX_LEVEL, type ClassId, type LockedClassId } from '../src/logic/character';
import { parseSave } from '../src/logic/save';

const near = (x: number, y: number) => expect(Math.abs(x - y)).toBeLessThanOrEqual(y * 0.01);

describe('zdrowie z klasy, poziomu i Witalności', () => {
  it('liczby podane przez autora (poziom 99)', () => {
    near(maxHp('warrior', 99, 99), 17000);
    near(maxHp('paladin', 99, 99), 20000);
    near(maxHp('wizard', 99, CLASSES.wizard.base.vit), 5000);
    near(maxHp('wizard', 99, 99), 8000);
    near(maxHp('hunter', 99, CLASSES.hunter.base.vit), 6500);
    near(maxHp('hunter', 99, 99), 9500);
  });
  it('każda klasa: start jak dotąd (100 + 10 × Witalność), potem zawsze w górę – z poziomem i z Witalnością', () => {
    for (const c of [...Object.keys(CLASSES), ...Object.keys(LOCKED_CLASSES)] as (ClassId | LockedClassId)[]) {
      expect(maxHp(c, 1, 14)).toBe(240);
      for (let l = 2; l <= MAX_LEVEL; l++) {
        expect(maxHp(c, l, 20)).toBeGreaterThan(maxHp(c, l - 1, 20));
        expect(maxHp(c, l, 21)).toBeGreaterThan(maxHp(c, l, 20));
      }
    }
  });
  it('Leczenie rośnie razem ze zdrowiem', () => {
    expect(healAmount(20, 1)).toBe(30);
    expect(healAmount(99, 99) / maxHp('healer', 99, 99)).toBeGreaterThan(0.08);
  });
});

describe('atrybuty 1–99', () => {
  it('nadmiar ponad 99 wraca do rozdania', () => {
    const r = capAllocation('human', 'warrior', { str: 200, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 });
    expect(15 + r.alloc.str).toBe(ATTR_MAX);
    expect(r.refund).toBe(200 - r.alloc.str);
  });
  it('stary zapis: poziom 100 → 99, nadmiar atrybutu w wolnych punktach', () => {
    const c = { id: 'x', name: 'Stary', race: 'human', cls: 'warrior', look: {}, alloc: { str: 100, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 }, level: 100, exp: 0, gold: 0, pos: null, created: 1, played: 1, points: 3 };
    const [o] = parseSave(JSON.stringify({ version: 1, chars: [c] })).chars;
    expect([o.level, o.alloc.str, o.points]).toEqual([99, 84, 3 + 16]);
  });
});

describe('szybkość ataku i trafienia', () => {
  it('Zwinność 99: 3 ataki na sekundę; trafia ją Zręczność 40 – 15%, 70 – 60%, 99 – 90%', () => {
    expect(1 / attackInterval(99)).toBeCloseTo(3, 1);
    expect([40, 70, 99].map((d) => Math.round(hitChance(d, 99)))).toEqual([15, 60, 90]);
  });
  it('szansa nie spada ze Zręcznością, nie rośnie ze Zwinnością i mieści się w 5–98%', () => {
    for (let d = 1; d <= 130; d++) {
      expect(hitChance(d, 50)).toBeGreaterThanOrEqual(hitChance(d - 1, 50));
      expect(hitChance(50, d)).toBeLessThanOrEqual(hitChance(50, d - 1));
      expect(hitChance(d, 50)).toBeGreaterThanOrEqual(5);
      expect(hitChance(d, 50)).toBeLessThanOrEqual(98);
    }
  });
});

describe('poziomy potworów', () => {
  it('na własnym poziomie – statystyki z balance.ts; wyżej wszystko rośnie', () => {
    for (const k of Object.keys(MOBS) as MobKind[]) {
      expect(mobDef({ kind: k })).toMatchObject({ hp: MOBS[k].hp, dmg: MOBS[k].dmg, exp: MOBS[k].exp });
      const a = mobDef({ kind: k, level: 50 }), b = mobDef({ kind: k, level: 90 });
      for (const f of ['hp', 'dmg', 'exp'] as const) {
        if (f === 'dmg' && (MOBS[k].fixedDmg || !MOBS[k].dmg)) expect(b.dmg).toBe(MOBS[k].dmg);           // nietoperz: stałe obrażenia
        else expect(b[f]).toBeGreaterThan(a[f]);
      }
      expect(mobDex({ kind: k, level: 90 })).toBeGreaterThan(mobDex({ kind: k, level: 20 }));
      expect(mobAgi({ kind: k, level: 90 })).toBeGreaterThan(mobAgi({ kind: k, level: 20 }));
    }
  });
  it('potwór rodzi się z pełnym zdrowiem swojego poziomu i po odrodzeniu go zachowuje', () => {
    const m = makeMob(1, 'wraith', [0, 0], [0, 0], 90), hp = mobDef(m).hp;
    expect(m.hp).toBe(hp);
    expect(hp).toBeGreaterThan(MOBS.wraith.hp);
    m.hp = 0; m.state = 'dead'; m.deadT = 1e6;
    updateMob(m, 0.1, { pos: [9999, 9999], alive: true }, () => true, seeded(1), []);
    expect([m.state, m.level, m.hp]).toEqual(['idle', 90, hp]);
  });
  it('krainy: przy mieście poziomy 1–3, statek-widmo najtrudniejszy, losowanie w zakresie', () => {
    expect(zoneLevels('meadow')).toEqual([1, 3]);
    expect(zoneLevels('desert')[0]).toBeGreaterThan(zoneLevels('river', 1, 3)[1]);
    expect(zoneLevels('ship1')[1]).toBeLessThanOrEqual(MAX_LEVEL);
    const r = seeded(5), z = zoneLevels('crypt2');
    for (let i = 0; i < 200; i++) { const l = rollLevel(z, r); expect(l).toBeGreaterThanOrEqual(z[0]); expect(l).toBeLessThanOrEqual(z[1]); }
  });
  it('pancerz i odporności nie zależą od poziomu', () => expect(resisted('golem', 150, 'slash')).toBe(100));
});
