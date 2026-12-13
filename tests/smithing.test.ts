import { describe, expect, it } from 'vitest';
import { SMITH_RECIPES, forgingDone, forgingScore, gradeOf, reheat, startForging, strike, tickForging, zoneAt, zoneWidth } from '../src/logic/smithing';
import { BALANCE } from '../src/data/balance';

const nails = SMITH_RECIPES.find((r) => r.id === 'nails')!;
const rng = () => 0.5;

describe('kowalstwo – minigierka uderzeń', () => {
  it('gwoździe: 1 sztaba, 8 uderzeń, 50 sztuk (60 na MASTERWORK)', () => {
    expect(nails.bars).toBe(1);
    expect(nails.strikes).toBe(8);
    expect(nails.qty('common')).toBe(50);
    expect(nails.qty('masterwork')).toBe(60);
  });
  it('strefy: PERFECT w środku, potem GOOD, WEAK, MISS; stygnięcie zwęża strefy', () => {
    expect(zoneAt(100, 100, 1)).toBe('perfect');
    expect(zoneAt(100 + BALANCE.smithing.zones.perfect / 2 + 2, 100, 1)).toBe('good');
    expect(zoneAt(100 + BALANCE.smithing.zones.good / 2 + 2, 100, 1)).toBe('weak');
    expect(zoneAt(280, 100, 1)).toBe('miss');
    expect(zoneWidth('good', 0.4)).toBeLessThan(zoneWidth('good', 1));
  });
  it('same trafienia PERFECT → 100% i MASTERWORK, seria rośnie; pudło zeruje serię', () => {
    const f = startForging(nails, rng);
    while (!forgingDone(f)) { f.angle = f.target; f.heat = 1; strike(f, rng); }
    expect(forgingScore(f)).toBe(100);
    expect(gradeOf(forgingScore(f))).toBe('masterwork');
    expect(f.best).toBe(8);
    const g = startForging(nails, rng);
    g.angle = g.target; strike(g, rng);
    g.angle = (g.target + 180) % 360; strike(g, rng);
    expect(g.streak).toBe(0);
  });
  it('oceny: >90 MASTERWORK, 75–89 FINE, 50–74 COMMON, <50 CRUDE', () => {
    expect(gradeOf(95)).toBe('masterwork');
    expect(gradeOf(80)).toBe('fine');
    expect(gradeOf(60)).toBe('common');
    expect(gradeOf(30)).toBe('crude');
  });
  it('stal stygnie z każdym uderzeniem, R rozgrzewa', () => {
    const f = startForging(nails, rng);
    strike(f, rng); strike(f, rng);
    expect(f.heat).toBeLessThan(1);
    expect(reheat(f)).toBe(true);
    tickForging(f, BALANCE.smithing.reheat + 0.1);
    expect(f.heat).toBe(1);
  });
});
