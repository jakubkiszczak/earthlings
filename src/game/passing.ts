// Mijanie się postaci (strażnicy, mieszkańcy): gdy dwie podchodzą blisko, idąca schodzi miękko w bok
// (prostopadle do kierunku marszu, po swojej stronie), stojąca lekko się odsuwa – nikt nikogo nie blokuje
// ani nie zatrzymuje, ścieżki (A*) się nie zmieniają; przesunięcie `off` dodaje się do pozycji przy rysowaniu.
import type { Vec } from '../logic/combat';

export interface Passer { pos: Vec; face: Vec; off: Vec; moving: boolean }

/** promień, od którego postacie zaczynają się mijać (jednostki świata) */
export const PASS_R = 26;
/** największe zejście w bok */
export const PASS_MAX = 13;

/**
 * nowe przesunięcia `off` (wygładzone); ok(gu, gv) – czy punkt nadaje się do stania (np. ten sam poziom terenu),
 * inaczej postać zostaje na ścieżce
 */
export function sidestep(list: Passer[], dt: number, ok: (p: Passer, gu: number, gv: number) => boolean = () => true) {
  const k = Math.min(1, dt * 3);
  for (const a of list) {
    let tx = 0, ty = 0;
    for (const b of list) {
      if (b === a) continue;
      const dx = a.pos[0] - b.pos[0], dy = a.pos[1] - b.pos[1], d = Math.hypot(dx, dy);
      if (d >= PASS_R) continue;
      const w = 1 - d / PASS_R;
      if (a.moving) {
        const fl = Math.hypot(a.face[0], a.face[1]) || 1;
        const px = -a.face[1] / fl, py = a.face[0] / fl;            // w bok od kierunku marszu
        const s = dx * px + dy * py < 0 ? -1 : 1;                   // po tej stronie, po której już jest
        tx += px * s * w * PASS_MAX; ty += py * s * w * PASS_MAX;
      } else if (b.moving && d > 1e-3) {
        tx += (dx / d) * w * PASS_MAX * 0.5; ty += (dy / d) * w * PASS_MAX * 0.5;
      }
    }
    const l = Math.hypot(tx, ty);
    if (l > PASS_MAX) { tx *= PASS_MAX / l; ty *= PASS_MAX / l; }
    if ((tx || ty) && !ok(a, a.pos[0] + tx, a.pos[1] + ty)) { tx = 0; ty = 0; }
    a.off[0] += (tx - a.off[0]) * k;
    a.off[1] += (ty - a.off[1]) * k;
  }
}
