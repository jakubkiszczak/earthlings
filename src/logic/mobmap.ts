// Mapa świata dla potworów na serwerze: siatki chodzenia wszystkich komórek naraz (gra ma wczytane tylko sąsiednie – src/world/world.ts,
// te same zasady). Czysta logika; pliki wczytuje server/world.ts.
import type { SpawnInfo, SpawnMap } from './mobspawn';

export interface CellGrid { NC: number; CELL: number; OFF: number; /** RGBA: kanał 0 – wysokość + 1, kanał 1 – czy nie zasłania widoku */ px: Uint8ClampedArray; decks: number[][] }
/** pomosty niższe niż ten próg to mosty nad strumieniem (wyżej – mury nad bramami) */
const BRIDGE_MAX = 120;

export class MobMap implements SpawnMap {
  private readonly wet: Set<number>;
  constructor(readonly size: number, readonly info: SpawnInfo, private readonly grids: Map<string, CellGrid>, waterHeights: number[]) {
    this.wet = new Set(waterHeights.map((h) => h + 1));
  }
  private h(g: CellGrid, u: number, v: number, ch = 0) {
    const i = Math.floor((u + g.OFF) / g.CELL), j = Math.floor((v + g.OFF) / g.CELL);
    return i < 0 || j < 0 || i >= g.NC || j >= g.NC ? 0 : g.px[(j * g.NC + i) * 4 + ch];
  }
  private at(gu: number, gv: number): { g: CellGrid; u: number; v: number } | null {
    const C = this.size, cx = Math.floor(gu / C), cy = Math.floor(gv / C), g = this.grids.get(`${cx},${cy}`);
    return g ? { g, u: gu - cx * C, v: gv - cy * C } : null;
  }
  private bridge(l: { g: CellGrid; u: number; v: number }) {
    return l.g.decks.find((d) => d[4] < BRIDGE_MAX && l.u >= d[0] && l.u < d[1] && l.v >= d[2] && l.v < d[3]);
  }
  land(cx: number, cy: number, u: number, v: number): boolean {
    const g = this.grids.get(`${cx},${cy}`), h = g ? this.h(g, u, v) : 0;
    return h > 0 && !this.wet.has(h);
  }
  /** gdzie mogą chodzić potwory: ląd i mosty nad strumieniem */
  walk = (gu: number, gv: number): boolean => {
    const l = this.at(gu, gv), h = l ? this.h(l.g, l.u, l.v) : 0;
    return !!l && ((h > 0 && !this.wet.has(h)) || !!this.bridge(l));
  };
  height = (gu: number, gv: number): number => {
    const l = this.at(gu, gv);
    return l ? this.bridge(l)?.[4] ?? Math.max(0, this.h(l.g, l.u, l.v) - 1) : 0;
  };
  sight = (gu: number, gv: number): boolean => { const l = this.at(gu, gv); return !!l && this.h(l.g, l.u, l.v, 1) > 0; };
}
