// Droga potwora omijająca przeszkody (woda – przez mosty, ściany, korytarze podziemi): A* na węzłach co NODE tekseli
// w oknie wokół potwora i celu, potem wyprostowanie. Czysta logika; przechodniość podaje gra (walk – punkt globalny).
import type { Vec } from './combat';

export type Walk = (gu: number, gv: number) => boolean;
/** odstęp węzłów (teksele) – węższy niż najwęższy most (34) i korytarz (32) */
export const NODE = 16;
const MARGIN = 14;
const MAX_SIDE = 96;

/** czy po prostej między punktami da się przejść (próbki co 5 tekseli, z zapasem po bokach) */
export function clearLine(a: Vec, b: Vec, walk: Walk, side = 4): boolean {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  if (l < 1) return true;
  const nx = (-dy / l) * side, ny = (dx / l) * side;
  for (let s = 5; s < l; s += 5) {
    const x = a[0] + (dx / l) * s, y = a[1] + (dy / l) * s;
    if (!walk(x, y) || !walk(x + nx, y + ny) || !walk(x - nx, y - ny)) return false;
  }
  return true;
}

/** punkty drogi (bez startu) z `from` do `to`; null – nie ma drogi w oknie */
export function navPath(from: Vec, to: Vec, walk: Walk): Vec[] | null {
  const i0 = Math.floor(Math.min(from[0], to[0]) / NODE) - MARGIN, j0 = Math.floor(Math.min(from[1], to[1]) / NODE) - MARGIN;
  const W = Math.floor(Math.max(from[0], to[0]) / NODE) + MARGIN - i0 + 1, H = Math.floor(Math.max(from[1], to[1]) / NODE) + MARGIN - j0 + 1;
  if (W > MAX_SIDE || H > MAX_SIDE) return null;
  const n = W * H, seen = new Int8Array(n);                       // 0 – nieznany, 1 – wolny, −1 – zajęty
  const px = (i: number) => (i + i0) * NODE + NODE / 2, py = (j: number) => (j + j0) * NODE + NODE / 2;
  const free = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= W || j >= H) return false;
    const k = j * W + i;
    if (!seen[k]) seen[k] = walk(px(i), py(j)) ? 1 : -1;
    return seen[k] > 0;
  };
  /** najbliższy wolny węzeł, do którego z punktu p prowadzi prosta (cel: wystarczy wolny) */
  const near = (p: Vec, line: boolean): number => {
    const ci = Math.floor(p[0] / NODE) - i0, cj = Math.floor(p[1] / NODE) - j0;
    let best = -1, bd = 1e9;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const i = ci + di, j = cj + dj;
      if (!free(i, j)) continue;
      const d = Math.hypot(px(i) - p[0], py(j) - p[1]) + (line && !clearLine(p, [px(i), py(j)], walk, 0) ? 200 : 0);
      if (d < bd) { bd = d; best = j * W + i; }
    }
    return best;
  };
  const s = near(from, true), t = near(to, false);
  if (s < 0 || t < 0) return null;
  const ti = t % W, tj = (t / W) | 0;
  const g = new Float32Array(n).fill(1e9), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  // kolejka priorytetowa: kubełki po całkowitym koszcie (koszty rosną, więc wystarcza przesuwany wskaźnik)
  const buckets: number[][] = [];
  const h = (i: number, j: number) => { const dx = Math.abs(i - ti), dy = Math.abs(j - tj); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const push = (k: number, f: number) => { const b = Math.floor(f * 2); (buckets[b] ??= []).push(k); };
  g[s] = 0;
  push(s, h(s % W, (s / W) | 0));
  for (let b = 0; b < buckets.length; b++) {
    const list = buckets[b];
    while (list?.length) {
      const k = list.pop()!;
      if (done[k]) continue;
      done[k] = 1;
      if (k === t) {
        const pts: Vec[] = [];
        for (let c = k; c !== -1; c = prev[c]) pts.push([px(c % W), py((c / W) | 0)]);
        pts.reverse();
        return straighten(from, pts, walk);
      }
      const i = k % W, j = (k / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if ((!di && !dj) || !free(i + di, j + dj)) continue;
        if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue;         // bez ścinania narożników
        const nk = (j + dj) * W + i + di, ng = g[k] + (di && dj ? 1.414 : 1);
        if (done[nk] || ng >= g[nk]) continue;
        if (!walk((px(i) + px(i + di)) / 2, (py(j) + py(j + dj)) / 2)) continue;
        g[nk] = ng; prev[nk] = k;
        push(nk, ng + h(i + di, j + dj));
      }
    }
  }
  return null;
}

/** usuwa zbędne punkty: z bieżącego idzie do najdalszego widocznego po prostej */
function straighten(from: Vec, pts: Vec[], walk: Walk): Vec[] {
  const out: Vec[] = [];
  let cur = from, i = 0;
  while (i < pts.length) {
    let j = Math.min(pts.length - 1, i + 10);
    while (j > i && !clearLine(cur, pts[j], walk)) j--;
    out.push(pts[j]);
    cur = pts[j];
    i = j + 1;
  }
  return out;
}
