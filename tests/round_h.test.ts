import { describe, expect, it } from 'vitest';
import { attackInterval, castCut, castTime, makeMob, MOB_LEASH, updateMob, type MobEvent, type Vec } from '../src/logic/combat';
import { ITEMS, equipFromBag, sanitizeInventory, startInventory, computeStats } from '../src/logic/items';
import { baseAttributes } from '../src/logic/character';

describe('szybkość ataku ze Zwinności', () => {
  it('10 Zwinności – 1 atak na 3 s, 99 – 3 ataki na sekundę i szybciej się nie da', () => {
    expect(attackInterval(10)).toBe(3);
    expect(attackInterval(20)).toBeCloseTo(2.7, 2);
    expect(attackInterval(50)).toBeCloseTo(1.8, 2);
    expect(1 / attackInterval(99)).toBeCloseTo(3, 1);
    expect(1 / attackInterval(500)).toBeCloseTo(3, 1);
  });
});

describe('rzucanie czarów a Zręczność', () => {
  it('każde pełne 10 ponad 10 skraca o 0,5 s, najwyżej do 25% czasu', () => {
    expect(castCut(10)).toBe(0);
    expect(castCut(19)).toBe(0);
    expect(castCut(20)).toBe(0.5);
    expect(castTime(4, 30)).toBe(3);
    expect(castTime(1, 20)).toBe(0.5);
    expect(castTime(1, 60)).toBe(0.25);
  });
});

describe('drugi pierścień', () => {
  it('pierścień idzie na wolne miejsce, oba miejsca zapisują się', () => {
    const inv = startInventory('warrior');
    inv.bag[0] = 'ring1'; inv.bag[1] = 'ring2';
    expect(equipFromBag(inv, 0, 5, 'warrior')).toBeNull();
    expect(equipFromBag(inv, 1, 5, 'warrior')).toBeNull();
    expect(inv.eq.ring).toBe('ring1');
    expect(inv.eq.ring2).toBe('ring2');
    const s = computeStats(baseAttributes('human', 'warrior'), inv);
    expect(s.luck).toBe(6 + ITEMS.ring1.luck! + ITEMS.ring2.luck!);
    const back = sanitizeInventory(JSON.parse(JSON.stringify(inv)), 'warrior');
    expect(back.eq.ring2).toBe('ring2');
    expect(sanitizeInventory({ eq: { ring2: 'sword1' } }, 'warrior').eq.ring2).toBeNull();
  });
});

describe('pościg potwora', () => {
  it('przestaje gonić, gdy bohater ucieknie dalej niż 15 kafli', () => {
    expect(MOB_LEASH).toBe(480);
    const m = makeMob(1, 'wolf', [0, 0], [0, 0]);
    const ev: MobEvent[] = [];
    const player = { pos: [100, 0] as Vec, alive: true };
    updateMob(m, 0.1, player, () => true, () => 0.5, ev);
    expect(m.state).toBe('chase');
    player.pos = [400, 0];
    updateMob(m, 0.1, player, () => true, () => 0.5, ev);
    expect(m.state).toBe('chase');            // 400 < 15 kafli – dalej goni
    player.pos = [m.pos[0] + 500, 0];
    updateMob(m, 0.1, player, () => true, () => 0.5, ev);
    expect(m.state).toBe('return');
  });
});
