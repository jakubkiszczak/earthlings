import { describe, expect, it } from 'vitest';
import {
  CRAFT_EXP, FISH, FISH_BY_ID, WOOD, canTrain, craftActionExp, craftProgress, fishOfLevel, gainCraftExp, greenArc, inGreen, newCrafting, sanitizeCrafting, toolReach, train, trainFee,
} from '../src/logic/crafting';

describe('rzemiosło: poziomy i nauka', () => {
  it('progi PD jak w projekcie, opłata = poziom × 1000 złota', () => {
    expect(CRAFT_EXP).toEqual([0, 300, 800, 1800, 3300, 5000, 7500, 10000, 15000, 30000]);
    expect(trainFee(2)).toBe(2000);
    expect(trainFee(10)).toBe(10000);
  });
  it('PD za czynność, nauka dopiero po zebraniu PD i z opłatą', () => {
    const c = newCrafting();
    for (let i = 0; i < 29; i++) gainCraftExp(c, 'fishing');
    expect(c.fishing.exp).toBe(290);
    expect(canTrain(c.fishing)).toBe(false);
    expect(train(c, 'fishing', { gold: 9999 })).toMatch(/more Fishing experience/);
    gainCraftExp(c, 'fishing');
    const w = { gold: 1500 };
    expect(train(c, 'fishing', w)).toMatch(/costs 2000 gold/);
    w.gold = 2500;
    expect(train(c, 'fishing', w)).toBeNull();
    expect(c.fishing.lvl).toBe(2);
    expect(w.gold).toBe(500);
    expect(craftProgress(c.fishing)).toEqual([0, 500]);
    expect(c.woodcutting.lvl).toBe(1);
  });
  it('zapis: uszkodzone dane → poziom 1', () => {
    expect(sanitizeCrafting(null)).toEqual(newCrafting());
    expect(sanitizeCrafting({ fishing: { lvl: 99, exp: -5 } }).fishing).toEqual({ lvl: 10, exp: 0 });
  });
});

describe('ryby i drewno', () => {
  it('3 gatunki na każdy z 10 poziomów; korzyści rosną z poziomem', () => {
    expect(FISH).toHaveLength(30);
    expect(fishOfLevel(1).map((f) => f.name)).toEqual(['Bleak', 'Roach', 'Pumpkinseed Sunfish']);
    expect(FISH_BY_ID.f_bleak.hp).toBe(10);
    expect(FISH_BY_ID.f_roach.mana).toBe(10);
    expect(FISH_BY_ID.f_perch.mana).toBe(30);
    expect(FISH_BY_ID.f_bream.hp).toBe(60);
    expect(Object.values(FISH_BY_ID.f_bream.attrs!)).toEqual([3]);
    expect(FISH_BY_ID.f_shark.attrs).toEqual({ str: 15, dex: 15, agi: 15, vit: 15, ene: 15, luc: 15 });
    expect(FISH_BY_ID.f_shark.time).toBe(180);
    expect(FISH_BY_ID.f_shark.value).toBeGreaterThan(10000);
    expect(fishOfLevel(1).every((f) => !f.attrs)).toBe(true);
  });
  it('10 rodzajów drewna; narzędzia sięgają do poziomu 3 / 6 / 10', () => {
    expect(WOOD).toHaveLength(10);
    expect(WOOD[1].id).toBe('oak_wood');
    expect(toolReach(['rod', null], 'rod')).toBe(3);
    expect(toolReach(['axe', 'axe3'], 'axe')).toBe(10);
    expect(toolReach([], 'rod')).toBe(0);
  });
});

describe('minigierka', () => {
  it('zielone pole węższe na niskim poziomie', () => {
    expect(greenArc(1)).toBeLessThan(greenArc(10));
    expect(greenArc(1)).toBe(24);
    expect(inGreen(100, 100, 24)).toBe(true);
    expect(inGreen(113, 100, 24)).toBe(false);
    expect(inGreen(355, 5, 24)).toBe(true);
  });
});

describe('PD za czynność rzemieślniczą', () => {
  it('rośnie z wymaganym poziomem i ×3 za zielone pole', () => {
    expect(craftActionExp(1, false)).toBe(10);
    expect(craftActionExp(2, false)).toBe(20);
    expect(craftActionExp(1, true)).toBe(30);
    expect(craftActionExp(5, true)).toBe(150);
    expect(craftActionExp(99, false)).toBe(100);
  });
});
