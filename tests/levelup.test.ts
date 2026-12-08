import { describe, expect, it } from 'vitest';
import { CROUCH, GLOW, levelUpFrame } from '../src/render/levelup';
import meta from '../assets/art/fx/levelup/levelup.json';

describe('animacja awansu (paczka levelup_komplet)', () => {
  it('klatki wg czasów paczki, po końcu -1', () => {
    const fx = { times: meta.frame_times };
    expect(levelUpFrame(fx, 0)).toBe(0);
    expect(levelUpFrame(fx, 0.13)).toBe(1);
    expect(levelUpFrame(fx, 0.12 + 0.16 + 0.2 + 0.01)).toBe(3);      // wybuch
    expect(levelUpFrame(fx, 1.89)).toBe(9);
    expect(levelUpFrame(fx, 1.95)).toBe(-1);
  });
  it('poświata na każdą klatkę, najmocniejsza przy wybuchu; przykucnięcie w skupieniu', () => {
    expect(GLOW).toHaveLength(meta.frames);
    expect(Math.max(...GLOW)).toBe(GLOW[3]);
    expect([...CROUCH]).toEqual([1, 2]);
  });
});

describe('kółko przy kursorze', () => {
  it('pierścień 15×15 domknięty dookoła, kąty od godziny 12', async () => {
    const { RING_PIXELS } = await import('../src/ui/cursorring');
    expect(RING_PIXELS.length).toBeGreaterThan(30);
    const top = RING_PIXELS.find(([x, y]) => x === 7 && y === 1)!;
    expect(top[2]).toBeCloseTo(0, 5);
    const right = RING_PIXELS.find(([x, y]) => x === 13 && y === 7)!;
    expect(right[2]).toBeCloseTo(0.25, 5);
  });
});
