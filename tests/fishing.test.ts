import { describe, expect, it } from 'vitest';
import { fishChance, fishOdds, rareFactor, rollFish } from '../src/logic/fishing';
import { seeded } from '../src/logic/combat';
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
  it('trafiona minigierka: +10% do szansy złowienia', () => {
    expect(fishChance(5, true)).toBeCloseTo(0.3);
    expect(fishChance(100, true)).toBeCloseTo(0.95);
  });
  it('łowisko ma ryby swojego i niższych poziomów; wyższy poziom i droższy gatunek – rzadszy', () => {
    const odds = fishOdds(3, 5);
    expect(new Set(odds.map((o) => o.fish.lvl))).toEqual(new Set([1, 2, 3]));
    expect(odds.reduce((a, o) => a + o.p, 0)).toBeCloseTo(1);
    const tier = (S: number, L: number, t: number) => fishOdds(S, L).filter((o) => o.fish.lvl === t).reduce((a, o) => a + o.p, 0);
    expect(tier(3, 5, 1)).toBeGreaterThan(tier(3, 5, 2));
    expect(tier(3, 5, 2)).toBeGreaterThan(tier(3, 5, 3));
    // najlepsze łowisko: ryby 10 poziomu 0,4% połowów, rekin ok. 0,04% (Szczęście 5)
    expect(tier(10, 5, 10)).toBeLessThan(0.005);
    const shark = (L: number) => fishOdds(10, L).find((o) => o.fish.id === 'f_shark')!.p;
    expect(shark(5)).toBeLessThan(0.001);
    // Szczęście zwiększa szanse rzadkich ryb (do granicy)
    expect(shark(35)).toBeGreaterThan(shark(5) * 3);
    expect(rareFactor(1000)).toBe(0.75);
    expect(tier(10, 35, 10)).toBeLessThan(0.025);
  });
  it('losowanie gatunku: na łowisku 1 tylko ryby 1 poziomu, na łowisku 5 przeważają niskie', () => {
    const rng = seeded(7);
    for (let i = 0; i < 50; i++) expect(rollFish(1, 5, rng).lvl).toBe(1);
    const n = Array(6).fill(0);
    for (let i = 0; i < 4000; i++) n[rollFish(5, 5, rng).lvl]++;
    expect(n[1]).toBeGreaterThan(n[2]);
    expect(n[2]).toBeGreaterThan(n[5]);
    expect(n[5]).toBeGreaterThan(0);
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
    expect(MARKET.map((o) => o.id)).toEqual(['apple', 'potato', 'fish', 'bread', 'flowers', 'bottle', 'flying_powder']);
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
