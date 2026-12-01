import { describe, expect, it } from 'vitest';
import { fishChance } from '../src/logic/fishing';
import { BALANCE } from '../src/data/balance';
import { MARKET, OFFERS, buy } from '../src/logic/shop';
import { ITEMS, isFood, startInventory } from '../src/logic/items';
import { FISH_CATCH, FISH_ESCAPE, fishTimeline } from '../src/chars/fishing';

describe('łowienie ryb', () => {
  it('szansa: 20% przy startowym Szczęściu (5), +1% za punkt', () => {
    expect(fishChance(5)).toBeCloseTo(0.2);
    expect(fishChance(15)).toBeCloseTo(0.3);
    expect(fishChance(0)).toBeCloseTo(0.15);
    expect(fishChance(500)).toBeCloseTo(0.95);
  });
  it('łowienie trwa ok. 6 s (złowiona i uciekła)', () => {
    expect(BALANCE.fishing.time).toBe(6);
    expect(fishTimeline(FISH_CATCH)).toBeCloseTo(6, 1);
    expect(Math.abs(fishTimeline(FISH_ESCAPE) - 6)).toBeLessThan(0.5);
  });
  it('ryba: +20 HP, +3 Siły i +3 Witalności na minutę', () => {
    expect(BALANCE.food.fish).toEqual({ hp: 20, str: 3, vit: 3, time: 60 });
    expect(isFood('fish')).toBe(true);
    expect(isFood('flowers')).toBe(false);
  });
});

describe('wędka i stragan', () => {
  it('wędka w sklepie Bronka, na straganie jabłka, ziemniaki, ryby, chleb, kwiaty', () => {
    expect(OFFERS.find((o) => o.id === 'rod')?.item).toBe('rod');
    expect(ITEMS.rod.slot).toBe('tool');
    expect(MARKET.map((o) => o.id)).toEqual(['apple', 'potato', 'fish', 'bread', 'flowers']);
  });
  it('kupno na straganie trafia do licznika', () => {
    const w = { gold: 100, arrows: 0, inv: startInventory('warrior'), cls: 'warrior' as const };
    expect(buy(w, 'bread', MARKET)).toBeNull();
    expect(w.inv.mats.bread).toBe(1);
    expect(w.gold).toBe(100 - BALANCE.market.bread);
    expect(buy(w, 'rod')).toBeNull();
    expect(w.inv.bag).toContain('rod');
  });
});
