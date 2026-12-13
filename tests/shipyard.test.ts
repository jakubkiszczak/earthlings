import { describe, expect, it } from 'vitest';
import { BOATS, BOAT_CLASSES, STAGES, boatClassOf, boatDurability, buildExp, buildScore, missing, payFor } from '../src/logic/shipyard';

const row = BOATS[0];

describe('stocznia', () => {
  it('łódź wiosłowa: 50 złota, 20 drewna, 60 gwoździ, 2 smoły, 1000 PD', () => {
    expect(row.gold).toBe(50);
    expect(row.mats).toEqual({ wood: 20, nails: 60, tar: 2 });
    expect(row.exp).toBe(1000);
  });
  it('4 etapy, wagi 20/35/25/20, ok. 60 s', () => {
    expect(STAGES.map((s) => s.weight)).toEqual([0.2, 0.35, 0.25, 0.2]);
    expect(STAGES.reduce((s, x) => s + x.time, 0)).toBe(59);
  });
  it('braki i zapłata', () => {
    const have = { gold: 40, mats: { wood: 20, nails: 10, tar: 2 }, lvl: 1 };
    expect(missing(row, have).length).toBe(2);
    const w = { gold: 100, mats: { wood: 25, nails: 60, tar: 2 } as Record<string, number> };
    payFor(row, w);
    expect(w).toEqual({ gold: 50, mats: { wood: 5, nails: 0, tar: 0 } });
  });
  it('klasy: Flimsy 0–49, Solid 50–74, Sturdy 75–89, Masterwork 90+; wytrzymałość', () => {
    expect([0, 49, 50, 74, 75, 89, 90, 100].map(boatClassOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(BOAT_CLASSES.map((c) => c.durability)).toEqual([0.6, 1, 1.2, 1.4]);
    expect(buildScore({ ribs: 100, planking: 100, tarring: 100, launch: 100 })).toBe(100);
    expect(buildScore({ ribs: 0, planking: 100, tarring: 0, launch: 0 })).toBe(35);
    expect(row.out(3)).toBe('rowboat4');
    expect(boatDurability('rowboat1')).toBe(0.6);
    expect(buildExp(row, 3)).toBe(1500);
    expect(buildExp(row, 1)).toBe(1000);
  });
});
