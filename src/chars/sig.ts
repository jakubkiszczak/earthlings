// Znaki klas człowieka i elfa (paczka „rasa × klasa” v1): warstwy stroju nakładane na paper doll – tył pod ciałem, przód nad ciałem
// i butami, pod brodą, włosami, hełmem i bronią. Pliki assets/art/hero_sig/ składa tools/racepack/build_sig.py:
// <rasa>_<klasa>_<m|f>_<back|front>.png – 8 wierszy (S, SE, E, NE, N, NW, W, SW) × 19 klatek (0–14 arkusz anim, 15–18 strzał).
import { assetUrl, loadImage, readPixels } from '../assets';
import type { Dir8, Img, Sheet } from './paperdoll';

const ROWS: Dir8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
const CW = 42, CH = 63, ANIM = 15, SHOOT = 4;
/** klasy ze znakiem (wszystkie klasy tych ras) */
const SIG: Record<string, string[]> = {
  human: ['warrior', 'hunter', 'wizard', 'healer', 'champion', 'bard', 'assassin', 'paladin'],
  elf: ['warrior', 'hunter', 'wizard', 'healer', 'darkknight', 'bard', 'assassin', 'druid'],
};
export interface ClassSig { strip(d: Dir8, sheet: Sheet, part: 'back' | 'front'): Img | null }

const g = (gender?: string) => (gender === 'female' ? 'f' : 'm');
const names = (race?: string, cls?: string, gender?: string) =>
  race && cls && SIG[race]?.includes(cls) ? (['back', 'front'] as const).map((p) => `${race}_${cls}_${g(gender)}_${p}`) : [];

const files = new Map<string, Promise<Img>>(), ready = new Map<string, Img>(), strips = new Map<string, Img>();
function file(n: string): Promise<Img> {
  let p = files.get(n);
  if (!p) {
    p = loadImage(assetUrl(`art/hero_sig/${n}.png`)).then((im) => { const r = { w: im.width, h: im.height, px: new Uint8ClampedArray(readPixels(im)) }; ready.set(n, r); return r; });
    files.set(n, p);
    p.catch(() => files.delete(n));
  }
  return p;
}
export const loadSig = (race?: string, cls?: string, gender?: string) => Promise.all(names(race, cls, gender).map(file)).then(() => undefined);
export const sigLoaded = (race?: string, cls?: string, gender?: string) => names(race, cls, gender).every((n) => ready.has(n));

/** znak postaci (pliki muszą być wczytane – loadSig); undefined – rasa / klasa bez znaku */
export function classSig(race?: string, cls?: string, gender?: string): ClassSig | undefined {
  const [nb, nf] = names(race, cls, gender);
  if (!nb || !ready.has(nb) || !ready.has(nf)) return undefined;
  return {
    strip(d, sheet, part) {
      const n = part === 'back' ? nb : nf, key = `${n}|${d}|${sheet}`;
      let s = strips.get(key);
      if (!s) {
        const im = ready.get(n)!, row = ROWS.indexOf(d), x0 = sheet === 'shoot' ? ANIM * CW : 0, w = (sheet === 'shoot' ? SHOOT : ANIM) * CW;
        const px = new Uint8ClampedArray(w * CH * 4);
        for (let y = 0; y < CH; y++) { const o = ((row * CH + y) * im.w + x0) * 4; px.set(im.px.subarray(o, o + w * 4), y * w * 4); }
        s = { w, h: CH, px }; strips.set(key, s);
      }
      return s;
    },
  };
}
