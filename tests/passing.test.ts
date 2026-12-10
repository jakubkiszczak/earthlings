import { describe, expect, it } from 'vitest';
import { PASS_MAX, sidestep, type Passer } from '../src/game/passing';

const P = (u: number, v: number, fu: number, fv: number, moving: boolean): Passer => ({ pos: [u, v], face: [fu, fv], off: [0, 0], moving });

describe('mijanie się postaci', () => {
  it('idący naprzeciw siebie schodzą w przeciwne boki, nie zatrzymują się', () => {
    const a = P(0, 0, 1, 0, true), b = P(10, 1, -1, 0, true);
    for (let i = 0; i < 60; i++) sidestep([a, b], 1 / 30);
    expect(Math.abs(a.off[1])).toBeGreaterThan(3);
    expect(Math.sign(a.off[1])).not.toBe(Math.sign(b.off[1]));
    expect(a.pos).toEqual([0, 0]);                           // ścieżka bez zmian – tylko przesunięcie przy rysowaniu
    expect(Math.hypot(...a.off)).toBeLessThanOrEqual(PASS_MAX + 1e-6);
  });

  it('daleko od siebie – bez przesunięcia; stojący posterunek nie odsuwa stojącego', () => {
    const a = P(0, 0, 1, 0, true), b = P(80, 0, -1, 0, true), c = P(200, 0, 0, 1, false), d = P(205, 0, 0, 1, false);
    for (let i = 0; i < 30; i++) sidestep([a, b, c, d], 1 / 30);
    for (const x of [a, b, c, d]) expect(Math.hypot(...x.off)).toBeLessThan(1e-9);
  });

  it('niedozwolone miejsce (inny poziom terenu) – postać zostaje na ścieżce', () => {
    const a = P(0, 0, 1, 0, true), b = P(8, 0, -1, 0, true);
    for (let i = 0; i < 30; i++) sidestep([a, b], 1 / 30, () => false);
    expect(a.off).toEqual([0, 0]);
  });
});
