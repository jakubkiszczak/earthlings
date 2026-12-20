// Flying Powder: losowe miejsce na bieżącej mapie (komórka świata albo poziom podziemi). Czysta logika bez grafiki.
import type { CellHeight } from './pathfinding';

export interface PowderOptions {
  /** rozmiar siatki (NC × NC) i dozwolona różnica wysokości sąsiednich pól */
  size: number; maxStep?: number;
  /** czy wolno wylądować na polu (np. suchy ląd w granicach komórki) */
  ok: (i: number, j: number) => boolean;
  /** najmniejsza odległość od startu w polach – gdy się nie da, najdalsze z wylosowanych */
  minDist: number;
}

/**
 * Losowe pole, do którego z pola startu da się dojść pieszo lub wpław – nigdy zamknięta kieszeń, dach ani wnętrze muru.
 * Null, gdy nie ma dokąd.
 */
export function powderSpot(cellH: CellHeight, si: number, sj: number, rnd: () => number, o: PowderOptions): [number, number] | null {
  const NC = o.size, step = o.maxStep ?? 8;
  if (!cellH(si, sj)) return null;
  const seen = new Uint8Array(NC * NC), queue = [sj * NC + si], spots: number[] = [];
  seen[queue[0]] = 1;
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q], i = k % NC, j = (k / NC) | 0, h = cellH(i, j);
    if (o.ok(i, j)) spots.push(k);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= NC || nj >= NC) continue;
      const nk = nj * NC + ni, h1 = cellH(ni, nj);
      if (seen[nk] || !h1 || Math.abs(h1 - h) > step) continue;
      seen[nk] = 1;
      queue.push(nk);
    }
  }
  let best: [number, number] | null = null, bd = -1;
  for (let t = 0; t < 40 && spots.length; t++) {
    const k = spots[Math.min(spots.length - 1, Math.floor(rnd() * spots.length))], i = k % NC, j = (k / NC) | 0, d = Math.hypot(i - si, j - sj);
    if (d >= o.minDist) return [i, j];
    if (d > bd) { bd = d; best = [i, j]; }
  }
  return bd > 0 ? best : null;
}
