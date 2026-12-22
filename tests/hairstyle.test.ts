import { describe, expect, it } from 'vitest';
import { BEARD_MODS, beardPixels, drawShapes, hairShapes, validBeard } from '../src/chars/hairstyle';
import { DIRS8, type AnchorFrame, type Img } from '../src/chars/paperdoll';
import { BEARDS, HAIR_STYLES, normalizeLook } from '../src/logic/character';

const base = ['#5e2318', '#863e23', '#a5532a', '#b9622f', '#cd7a40', '#351310'];
const empty = (): Img => ({ w: 42, h: 63, px: new Uint8ClampedArray(42 * 63 * 4) });
const frames = [{ head: { x: 21, y: 10, angle: 0 } }] as unknown as AnchorFrame[];
const count = (i: Img) => { let n = 0; for (let k = 3; k < i.px.length; k += 4) if (i.px[k]) n++; return n; };
const draw = (s: string, d: (typeof DIRS8)[number], part: 'front' | 'back', only?: 'under') => count(drawShapes(empty(), hairShapes(s).caps, frames, d, part, base, [42, 63], only));

describe('fryzury i brody rysowane kodem', () => {
  it('każda odmiana z listy dokłada własny kształt', () => {
    for (const g of ['male', 'female'] as const) for (const h of HAIR_STYLES[g]) if (h.id.includes(':')) expect(hairShapes(h.id).caps.length, h.id).toBeGreaterThan(2);
  });
  it('kitka z przodu jest za głową, z tyłu – na wierzchu', () => {
    expect(draw('ponytail', 'S', 'back')).toBeGreaterThan(draw('ponytail', 'S', 'front'));
    expect(draw('ponytail', 'N', 'front')).toBeGreaterThan(draw('ponytail', 'N', 'back'));
  });
  it('pod hełmem znikają kolce i grzebień', () => { expect(draw('short:spiky', 'S', 'front', 'under')).toBe(0); expect(draw('buzz:mohawk', 'E', 'front')).toBeGreaterThan(20); });
  it('tylko barwy palety (żeby kolor włosów dał się podmienić)', () => {
    const im = drawShapes(empty(), hairShapes('long:curly').caps, frames, 'SE', 'front', base, [42, 63]), ok = new Set(base);
    for (let k = 0; k < im.px.length; k += 4) if (im.px[k + 3]) expect(ok.has('#' + [0, 1, 2].map((c) => im.px[k + c].toString(16).padStart(2, '0')).join(''))).toBe(true);
  });
  it('z boku zarost trzyma się twarzy (nie wystaje przed nos), z tyłu go nie widać', () => {
    const xs = (id: string, d: 'E' | 'W') => [...beardPixels(id, d).keys()].map((k) => Number(k.split(',')[0]));
    for (const b of BEARDS) if (!/none|stubble/.test(b.id)) {
      expect(Math.max(...xs(b.id, 'E')), b.id).toBeLessThanOrEqual(10);
      expect(Math.min(...xs(b.id, 'W')), b.id).toBeGreaterThanOrEqual(-10);
      expect(beardPixels(b.id, 'N').size).toBe(0);
    }
  });
  it('brody: lista zgodna z odmianami, zapis wyglądu je zachowuje', () => {
    const styles = ['none', 'stubble', 'medium', 'long', 'mustache'];
    for (const b of BEARDS) { expect(validBeard(b.id, styles), b.id).toBe(true); if (!/none|stubble/.test(b.id)) for (const d of ['S', 'SE', 'E', 'W', 'SW'] as const) expect(beardPixels(b.id, d).size, `${b.id} ${d}`).toBeGreaterThan(8); }
    expect(BEARDS.filter((b) => b.id.includes(':')).length).toBe(Object.values(BEARD_MODS).flat().length);
    expect(validBeard('long:nope', styles)).toBe(false);
    expect(normalizeLook('human', { gender: 'male', skin: 'warm', hair: 'short', hairColor: 'red', beard: 'long:braided', beardColor: 'red' }).beard).toBe('long:braided');
  });
});
