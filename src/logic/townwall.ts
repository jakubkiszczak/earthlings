// Mur Stilden jako przeszkoda dla strzał, pocisków i czarów (czysta logika). Mur to kwadrat czterech odcinków z bramą pośrodku każdego
// (te same liczby co TOWN_WALL, WALL_W, GATE i WALL_H w tools/worldgen.py – pilnuje ich test). Przez bramę można strzelać, a kto stoi na murze
// albo leci balonem, strzela ponad nim w obie strony.
import type { Vec } from './combat';

/** oś muru (globalne teksele), pół-szerokość, środek i pół-szerokość bramy, wysokość chodnika na murze */
export const WALL = { a0: 1336, a1: 2504, half: 28, mid: 1920, gate: 44, top: 48 + 120 } as const;

type Box = [u0: number, u1: number, v0: number, v1: number];
const { a0, a1, half: H, mid, gate } = WALL;
const SPANS: [number, number][] = [[a0 - H, mid - gate], [mid + gate, a1 + H]];
const BOXES: Box[] = [a0, a1].flatMap((w) => SPANS.flatMap(([s, e]): Box[] => [[w - H, w + H, s, e], [s, e, w - H, w + H]]));

/** odcinek a→b wchodzi w mur: część drogi (0–1) do pierwszego muru, null – droga wolna */
export function wallHit(a: Vec, b: Vec): number | null {
  let best: number | null = null;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (const [u0, u1, v0, v1] of BOXES) {
    let t0 = 0, t1 = 1;
    for (const [k, lo, hi] of [[0, u0, u1], [1, v0, v1]] as const) {
      if (Math.abs(d[k]) < 1e-9) { if (a[k] < lo || a[k] > hi) t1 = -1; continue; }
      const p = (lo - a[k]) / d[k], q = (hi - a[k]) / d[k];
      t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    if (t0 <= t1 && (best === null || t0 < best)) best = t0;
  }
  return best;
}

/** czy punkt leży w pasie muru (z basztami i wieżami) */
export const inWallBand = (p: Vec): boolean => {
  const r = 46, near = (x: number) => Math.min(Math.abs(x - a0), Math.abs(x - a1)) <= r, within = (x: number) => x >= a0 - r && x <= a1 + r;
  return (near(p[0]) && within(p[1])) || (near(p[1]) && within(p[0]));
};
/** czy ktoś na wysokości h w punkcie p stoi na murze (chodnik, baszty, pomost nad bramą) */
export const onTownWall = (p: Vec, h: number): boolean => h >= WALL.top - 4 && inWallBand(p);
