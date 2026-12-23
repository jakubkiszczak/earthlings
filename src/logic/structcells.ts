// Pola siatki chodzenia zmienione przez budowle stawiane kodem (src/data/structures.ts): kolizja, pomost molo, polany obozów,
// kadłub statku-widma. Czysta logika wspólna dla gry (src/game/structures.ts) i serwera (server/world.ts).
import { GHOST, rotModel, STYLIST_BENCH, type StructDef } from '../data/structures';

/** wysokość + 1 zwykłego gruntu i pomostu budowli */
export const LAND = 49;
export interface Footprint { block: [number, number][]; deck: [number, number][] }
export interface PatchGrid { cellH(ci: number, cj: number): number; setCell(ci: number, cj: number, h: number): void }

export function structPatch(built: { def: StructDef; meta: Footprint }[], size: number): (cx: number, cy: number, g: PatchGrid) => void {
  const cells = new Map<string, [number, number, number][]>(), clears: [number, number, number][] = [];
  const put = (gu: number, gv: number, h: number) => {
    const cx = Math.floor(gu / size), cy = Math.floor(gv / size), k = `${cx},${cy}`;
    // pole siatki komórki: (u + OFF) / CELL; OFF = 128, CELL = 4 we wszystkich komórkach świata
    const ci = Math.floor((gu - cx * size + 128) / 4), cj = Math.floor((gv - cy * size + 128) / 4);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push([ci, cj, h]);
  };
  for (const { def, meta } of built) {
    const [gu, gv] = def.g;
    // pole (x, y) modelu = [x, x + 1) × [y, y + 1) wokseli; po obrocie – środek pola (x + 0,5, y + 0,5)
    const at = (x: number, y: number): [number, number] => { const [du, dv] = rotModel(x + 0.5, y + 0.5, def.side); return [gu + du, gv + dv]; };
    for (const [x, y] of meta.block) { const [u, v] = at(x, y); put(u - 1, v - 1, 0); }
    for (const [x, y] of meta.deck) { const [u, v] = at(x, y); put(u - 1, v - 1, LAND + (def.lift ?? 0)); }
    if (def.clear) clears.push([gu, gv, def.clear]);
  }
  // statek: elipsa kadłuba nie do przepłynięcia
  const [hu, hv] = GHOST.half;
  for (let a = -hu; a <= hu; a += 4) for (let b = -hv; b <= hv; b += 4) if ((a / hu) ** 2 + (b / hv) ** 2 <= 1) put(GHOST.g[0] + a, GHOST.g[1] + b, 0);
  // ławka stylistki przy domu
  for (let a = -STYLIST_BENCH.half[0]; a <= STYLIST_BENCH.half[0]; a += 4) for (let b = -STYLIST_BENCH.half[1]; b <= STYLIST_BENCH.half[1]; b += 4) put(STYLIST_BENCH.g[0] + a, STYLIST_BENCH.g[1] + b, 0);
  return (cx, cy, g) => {
    // place obozów: pola zajęte przez ukryte drzewa i kamienie znów przechodnie
    for (const [gu, gv, r] of clears) {
      const u = gu - cx * size, v = gv - cy * size;
      if (u + r < 0 || v + r < 0 || u - r > size || v - r > size) continue;
      for (let a = -r; a < r; a += 4) for (let b = -r; b < r; b += 4) {
        if (a * a + b * b > r * r) continue;
        const ci = Math.floor((u + a + 128) / 4), cj = Math.floor((v + b + 128) / 4);
        if (g.cellH(ci, cj) === 0) g.setCell(ci, cj, LAND);
      }
    }
    for (const [ci, cj, h] of cells.get(`${cx},${cy}`) ?? []) g.setCell(ci, cj, h);
  };
}
