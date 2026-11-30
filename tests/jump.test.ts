import { describe, expect, it } from 'vitest';
import { createJump, jumpFrame, jumpStats, requestJump, stepJump, type JumpEvent } from '../src/logic/jump';
import { jumpDistance } from '../src/logic/actions';

// test z paczki glastemia_skok (jump.test.mjs) przeniesiony do Vitest
describe('skok', () => {
  const dt = 1 / 60;
  it('pełny cykl: zdarzenia, wszystkie klatki, szczyt i czas zgodne z jumpStats', () => {
    const s = createJump();
    expect(jumpFrame(s)).toBe(-1);
    expect(requestJump(s)).toBe(true);
    expect(requestJump(s)).toBe(false);
    const seen = new Set<number>(), events: JumpEvent[] = [];
    let peak = 0, t = 0;
    while (t < 2) {
      events.push(...stepJump(s, dt)); seen.add(jumpFrame(s)); peak = Math.max(peak, s.z); t += dt;
      if (s.phase === 'ground' && events.includes('done')) break;
    }
    expect(events).toEqual(['takeoff', 'apex', 'landed', 'done']);
    for (const f of [0, 1, 2, 3, 4, 5, 6]) expect(seen.has(f)).toBe(true);
    expect(s.z).toBe(0);
    const st = jumpStats();
    expect(Math.abs(peak - st.peak)).toBeLessThan(3);
    expect(Math.abs(t - st.total)).toBeLessThan(0.08);
  });

  it('odnowienie, duże dt bez przebicia ziemi, bufor skoku', () => {
    const s = createJump();
    requestJump(s);
    for (let i = 0; i < 200 && !(s.phase === 'ground' && s.cooldown > 0); i++) stepJump(s, dt);
    expect(requestJump(s)).toBe(false);
    for (let i = 0; i < 20; i++) stepJump(s, dt);
    expect(requestJump(s)).toBe(true);
    const b = createJump(); requestJump(b);
    for (let i = 0; i < 40; i++) { stepJump(b, 0.05); expect(b.z).toBeGreaterThanOrEqual(0); }
    const c = createJump(); requestJump(c);
    let pressed = false, again = false;
    for (let i = 0; i < 200; i++) {
      const e = stepJump(c, dt);
      if (!pressed && c.phase === 'air' && c.vz < -150) { requestJump(c); pressed = true; }
      if (pressed && e.includes('done') && c.phase === 'anticipation') again = true;
    }
    expect(again).toBe(true);
  });

  it('odległość: 3 kafle do 30 Zręczności, +1 kafel za każde pełne 15 powyżej', () => {
    expect(jumpDistance(10)).toBe(96);
    expect(jumpDistance(30)).toBe(96);
    expect(jumpDistance(44)).toBe(96);
    expect(jumpDistance(45)).toBe(128);
    expect(jumpDistance(60)).toBe(160);
  });
});
