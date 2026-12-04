// Portret do HUD: przybliżona twarz bohatera wycięta z jego klatki w grze (paper doll z wyglądem i ekwipunkiem, np. hełmem),
// bez ilustracji. Wycinek od czoła do brody, liczony od kotwicy stóp klatki „przodem” (S).
import type { CharSheet } from './sheet';

const CROP = 15;           // bok wycinka (piksele klatki) – sama głowa
const SCALE = 2;           // powiększenie całkowite ×2 → 30 px, obraz 29 px = koło portretu w HUD (1:1 w pikselach natywnych)
const OUT = 29;
const CHIN = 31;           // broda: tyle pikseli nad stopami (klatki paper doll)

export function faceOf(sheet: CharSheet): string {
  const name = sheet.has('hero_S_idle0') ? 'hero_S_idle0' : sheet.has('hero_SE_idle0') ? 'hero_SE_idle0' : null;
  if (!name) return '';
  // twarz w stałym miejscu względem kotwicy (stopy, środek postaci) – niezależnie od fryzury i nakrycia głowy
  const [, , w, h, ax, ay] = sheet.frame(name);
  // arkusz może mieć własny kadr twarzy (minotaur: większa głowa nad wyższym tułowiem)
  const F = (sheet as { face?: { chin: number; crop: number } }).face, C = F?.crop ?? CROP, chin = F?.chin ?? CHIN;
  const x0 = Math.max(0, Math.min(w - C, Math.round(ax) - (C >> 1))), y0 = Math.max(0, Math.min(h - C, Math.round(ay) - chin - C + 2));
  const out = document.createElement('canvas');
  out.width = out.height = OUT;
  const oc = out.getContext('2d')!;
  // tło: ciepły gradient (jak dawne portrety), potem twarz
  const gr = oc.createRadialGradient(out.width / 2, out.height * 0.45, 2, out.width / 2, out.height / 2, out.width * 0.7);
  gr.addColorStop(0, '#5a4636'); gr.addColorStop(1, '#1c1410');
  oc.fillStyle = gr;
  oc.fillRect(0, 0, out.width, out.height);
  sheet.drawTo(oc, name, 0, 0, SCALE, [x0, y0, C, C]);     // ostatni wiersz i kolumna (30. piksel) poza obrazem
  return out.toDataURL();
}
