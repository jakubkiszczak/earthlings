import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { beamScore, MACHINES, shotRange, shotScore, SIEGE_STAGES, siegeExp, siegeMissing, siegeScore, windTap } from '../src/logic/siegeworks';
import { APPLE, newKnives, nextRound, rivalThrow, roundOver, swayAmp, TARGET, throwKnife, total, turnOf, zonePoints } from '../src/logic/knives';
import { ITEMS } from '../src/logic/items';
import { seeded } from '../src/logic/combat';

describe('warsztat oblężniczy', () => {
  const cat = MACHINES[0];
  it('katapulta: koszt z balansu, braki, klasy i przedmioty', () => {
    expect(siegeMissing(cat, { gold: 400, mats: { ...BALANCE.siegeworks.catapult.mats }, lvl: 1 })).toEqual([]);
    expect(siegeMissing(cat, { gold: 0, mats: {}, lvl: 1 }).length).toBe(1 + Object.keys(cat.mats).length);
    for (let k = 0; k < 4; k++) expect(ITEMS[cat.out(k)]).toBeTruthy();
    expect(siegeExp(cat, 3)).toBe(cat.exp * 1.5);
  });
  it('etapy: wagi sumują się do 1, pełny wynik 100', () => {
    expect(SIEGE_STAGES.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1);
    expect(siegeScore({ frame: 100, torsion: 100, shot: 100 })).toBe(100);
    expect(siegeScore({ frame: 0, torsion: 100, shot: 0 })).toBe(40);
  });
  it('belka: blisko obrysu 100, dalej mniej, za daleko – wraca', () => {
    expect(beamScore(2, 0)).toBe(100);
    expect(beamScore(10, 0)!).toBeLessThan(100);
    expect(beamScore(2, 1)).toBe(85);
    expect(beamScore(40, 0)).toBeNull();
  });
  it('liny: luźno – obrót się nie liczy, zielone 100, za mocno – pęka', () => {
    expect(windTap(0).score).toBeNull();
    expect(windTap(0.6)).toMatchObject({ score: 100, snap: false });
    expect(windTap(0.85)).toMatchObject({ score: 0, snap: true });
  });
  it('strzał: najdalej przy 45°, trafienie 100', () => {
    expect(shotRange(45, 1)).toBeGreaterThan(shotRange(30, 1));
    expect(shotRange(45, 0.5)).toBeLessThan(shotRange(45, 1));
    expect(shotScore(0)).toBe(100);
    expect(shotScore(90)).toBe(0);
  });
});

describe('Tavern Knives', () => {
  const hit = (g: ReturnType<typeof newKnives>, dx = 0, p = 0.7) => throwKnife(g, [TARGET.x + dx, TARGET.y], p);
  it('strefy tarczy', () => expect([0, 20, 40, 55, 70].map((d) => zonePoints(TARGET.x + d, TARGET.y))).toEqual([100, 50, 25, 10, 0]));
  it('słaby rzut ląduje niżej, za mocny się odbija, jabłko +75 tylko raz', () => {
    const g = newKnives();
    expect(hit(g, 0, 0.3).y).toBeGreaterThan(TARGET.y);
    expect(hit(g, 0, 0.95)).toMatchObject({ kind: 'bounce', pts: 0 });
    expect(throwKnife(g, [APPLE.x, APPLE.y], 0.7)).toMatchObject({ kind: 'apple', pts: 75 });
    expect(throwKnife(g, [APPLE.x, APPLE.y], 0.7).pts).toBe(0);
  });
  it('piwo mnoży punkty, wybicie noża rywala +25 bez mnożnika', () => {
    const g = newKnives();
    g.ale = [2, 0];
    expect(hit(g).pts).toBe(200);
    expect(hit(g)).toMatchObject({ split: true, pts: 125 });
    expect(g.knives).toHaveLength(1);
  });
  it('3 rundy po 6 rzutów na przemian, drugą zaczyna rywal; remis → dogrywka', () => {
    const g = newKnives();
    for (let r = 0; r < 3; r++) {
      expect(turnOf(g)).toBe(r === 1 ? 1 : 0);
      for (let k = 0; k < 6; k++) hit(g, 40 + (k % 2 ? 0 : -80));
      expect(roundOver(g)).toBe(true);
      const tie = total(g, 0) - total(g, 1);
      if (r === 2 && tie) g.scores[1][2] += tie;
      nextRound(g);
    }
    expect(g.playoff).toBe(true);
    hit(g, 0); hit(g, 20);
    expect(g.winner).toBe(0);
  });
  it('kołysanie: piwo poszerza, Zręczność zwęża najwyżej o 15%', () => {
    expect(swayAmp(3, 5)).toBeGreaterThan(swayAmp(0, 5));
    expect(swayAmp(0, 999)).toBeCloseTo(swayAmp(0, 5) * 0.85);
  });
  it('rywal: średnio 25–60 punktów za nóż', () => {
    const rng = seeded(5);
    let s = 0;
    for (let i = 0; i < 3000; i++) { const g = newKnives(); g.thrown = 1; const r = rivalThrow(g, 4, rng); s += throwKnife(g, r.aim, r.power).pts; }
    expect(s / 3000).toBeGreaterThan(25);
    expect(s / 3000).toBeLessThan(60);
  });
});
