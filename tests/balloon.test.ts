import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { airborne, altitude, balloonClass, balloonFrame, besideBasket, bombDamage, canLand, flySpeed, isBalloon, newBalloon, startLanding, stepBalloon, takeOff } from '../src/logic/balloon';
const HERO_SPEED = 96;   // jak w entities/actors.ts

describe('balon bojowy', () => {
  it('przedmiot i klasa', () => { expect(isBalloon('balloon3')).toBe(true); expect(isBalloon('balloon9')).toBe(false); expect(balloonClass('balloon4')).toBe(3); });
  it('start, lot, lądowanie', () => {
    const b = newBalloon('balloon2', [100, 100]);
    expect(airborne(b)).toBe(false); expect(balloonFrame(b, false, 0)).toBe(8);
    takeOff(b); expect(airborne(b)).toBe(true);
    let ev = null; for (let i = 0; i < 100 && !ev; i++) ev = stepBalloon(b, 0.05);
    expect(ev).toBe('up'); expect(altitude(b)).toBe(BALANCE.balloon.alt); expect(balloonFrame(b, true, 0)).toBe(4);
    startLanding(b); ev = null; for (let i = 0; i < 100 && !ev; i++) ev = stepBalloon(b, 0.05);
    expect(ev).toBe('down'); expect(altitude(b)).toBe(0); expect(b.state).toBe('ground');
  });
  it('ląduje tylko na suchym, równym miejscu', () => {
    expect(canLand([0, 0], () => 48)).toBe(true);
    expect(canLand([0, 0], (u) => (u > 30 ? null : 48))).toBe(false);
    expect(canLand([0, 0], (u) => (u > 30 ? 72 : 48))).toBe(false);
    const p = besideBasket([0, 0], (u) => (u > 20 ? null : 48)); expect(p[0]).toBeLessThanOrEqual(20); expect(Math.hypot(...p)).toBeGreaterThanOrEqual(39.9);
  });
  it('szybszy od marszu, ale w limicie serwera', () => { for (const c of [0, 1, 2, 3]) { expect(flySpeed(c)).toBeGreaterThan(1); expect(flySpeed(c) * HERO_SPEED).toBeLessThan(BALANCE.online.maxSpeed); } });
  it('bomba słabnie z odległością', () => { expect(bombDamage(10, 0)).toBe(180); expect(bombDamage(10, 64)).toBe(90); expect(bombDamage(10, 65)).toBe(0); });
});
