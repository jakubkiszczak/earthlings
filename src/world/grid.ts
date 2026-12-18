// Siatka chodzenia (walk.png), mapa wyboru (pick.png) i przeliczanie świat ↔ ekran.
import { findPath, nearestWalkable, smoothPath } from '../logic/pathfinding';
import type { CellMeta } from '../types';
import { rotLocal } from './view';

/** zasięg przejścia bramy w poprzek pomostu (teksele) */
const GATE_ZONE = 56;
/** pomost nad bramą (wysokość muru) – niższe pomosty to mosty nad strumieniem */
const GATE_DECK_MIN = 120;

export class WorldGrid {
  /** wartości siatki (wysokość + 1) oznaczające wodę do pływania: morze, strumień (ustawia World) */
  static swim = new Set<number>();
  /** czy pole siatki to woda do pływania */
  static isSwim = (h: number) => WorldGrid.swim.has(h);
  private readonly walk: Uint8ClampedArray;
  private readonly pick: Uint8ClampedArray;

  /** piksele walk.png i pick.png (odczytane w workerze przy wczytywaniu komórki) */
  constructor(private readonly M: CellMeta, walk: Uint8ClampedArray, pick: Uint8ClampedArray) {
    this.walk = walk;
    this.pick = pick;
  }

  /** wysokość komórki + 1; 0 = nieprzechodnia */
  cellH = (ci: number, cj: number): number => {
    const NC = this.M.NC;
    return ci < 0 || cj < 0 || ci >= NC || cj >= NC ? 0 : this.walk[(cj * NC + ci) * 4];
  };

  /** czy pole nie zasłania widoku (drugi kanał walk.png; w zwykłych komórkach to samo co przechodniość) */
  sightAt(u: number, v: number): boolean {
    const [ci, cj] = this.cellOf(u, v), NC = this.M.NC;
    return ci >= 0 && cj >= 0 && ci < NC && cj < NC && this.walk[(cj * NC + ci) * 4 + 1] > 0;
  }

  /** zmiana pola siatki (budowle stawiane przez kod: kolizja, pomost molo) – wartość = wysokość + 1, 0 = nieprzechodnie */
  setCell(ci: number, cj: number, h: number) {
    const NC = this.M.NC;
    if (ci >= 0 && cj >= 0 && ci < NC && cj < NC) this.walk[(cj * NC + ci) * 4] = h;
  }

  cellOf(u: number, v: number): [number, number] {
    const { OFF, CELL } = this.M;
    return [Math.floor((u + OFF) / CELL), Math.floor((v + OFF) / CELL)];
  }

  cellCenter(i: number, j: number): [number, number] {
    const { OFF, CELL } = this.M;
    return [i * CELL + CELL / 2 - OFF, j * CELL + CELL / 2 - OFF];
  }

  /** wszystkie pomosty komórki: [u0, u1, v0, v1, h] */
  decks(): number[][] { return this.M.decks ?? []; }

  /** pomost nad przejściem (np. nad bramą) w (u, v): [u0, u1, v0, v1, h] albo null */
  deckAt(u: number, v: number): number[] | null {
    for (const d of this.M.decks ?? []) if (u >= d[0] && u < d[1] && v >= d[2] && v < d[3]) return d;
    return null;
  }

  /**
   * bohater na pomoście nad bramą (upper) – rysowany nad murem i basztami; w przejściu pod pomostem zwykła głębia:
   * boki bramy i łuk zasłaniają go jak każdy mur (kontur Xray), strażnicy przed bramą też są przed nim
   */
  inGateZone(u: number, v: number, upper = false): boolean {
    if (!upper) return false;
    for (const d of this.M.decks ?? []) {
      if (d[4] < GATE_DECK_MIN) continue;                       // mosty nad strumieniem – zwykła głębia
      const alongU = d[1] - d[0] > d[3] - d[2], eu = alongU ? 0 : GATE_ZONE, ev = alongU ? GATE_ZONE : 0;
      if (u >= d[0] - eu && u < d[1] + eu && v >= d[2] - ev && v < d[3] + ev) return true;
    }
    return false;
  }

  /** wysokość + 1 dla bohatera (0 = nieprzechodnia): na pomoście (upper) – wysokość pomostu, inaczej siatka */
  heroCellH(u: number, v: number, upper: boolean): number {
    const d = upper ? this.deckAt(u, v) : null;
    return d ? d[4] + 1 : this.cellH(...this.cellOf(u, v));
  }

  /** głębia pomostu = najbliższy widzowi narożnik (bohater na pomoście rysowany za nią) */
  deckDepth(d: number[], depth: (u: number, v: number) => number): number {
    return Math.max(depth(d[0], d[2]), depth(d[0], d[3]), depth(d[1], d[2]), depth(d[1], d[3]));
  }

  heightAt(u: number, v: number): number {
    const h = this.cellH(...this.cellOf(u, v));
    return h ? h - 1 : 0;
  }

  /** współrzędne świata (u, v) → piksele obrazu świata */
  toScreen(u: number, v: number, exact = false): [number, number] {
    return this.toScreenAt(u, v, this.heightAt(u, v), exact);
  }

  /** jak toScreen, ale z podaną wysokością (dla punktów poza siatką chodzenia) */
  toScreenAt(u: number, v: number, h: number, exact = false): [number, number] {
    const [p, q] = rotLocal(u, v, this.M.size, this.M.rot ?? 0);      // obraz komórki w bieżącym widoku
    const y = (p + q) / 2;
    return [p - q + this.M.X0, (exact ? y : Math.floor(y)) - h + this.M.Y0];
  }

  /** piksel obrazu świata → punkt (u, v) z mapy wyboru, albo null (puste tło) */
  pickAt(wx: number, wy: number): [number, number] | null {
    const { W, H, OFF } = this.M;
    if (wx < 0 || wy < 0 || wx >= W || wy >= H) return null;
    const o = (wy * W + wx) * 4;
    const val = (this.pick[o] << 16) | (this.pick[o + 1] << 8) | this.pick[o + 2];
    if (val === 0xffffff) return null;
    return [(val >> 11) - OFF, (val & 2047) - OFF];
  }

  /** ścieżka (w punktach świata, bez punktu startu) z (u, v) do celu (tu, tv) */
  pathTo(u: number, v: number, tu: number, tv: number): [number, number][] | null {
    const H = this.pathH;
    const target = nearestWalkable(H, ...this.cellOf(tu, tv));
    if (!target) return null;
    // start z najbliższej przechodniej komórki (np. postać zapisana w miejscu, gdzie teraz stoi donica)
    const start = nearestWalkable(H, ...this.cellOf(u, v));
    if (!start) return null;
    const p = findPath(H, start[0], start[1], target[0], target[1], { size: this.M.NC });
    return p ? smoothPath(H, p).slice(1).map(([i, j]) => this.cellCenter(i, j)) : null;
  }

  /** wysokość do ścieżek: woda pod mostem nad strumieniem liczy się jak pomost (ścieżka prowadzi przez most) */
  private readonly pathH = (ci: number, cj: number): number => {
    const h = this.cellH(ci, cj);
    if (!WorldGrid.isSwim(h)) return h;
    const d = this.deckAt(...this.cellCenter(ci, cj));
    return d && d[4] < GATE_DECK_MIN ? d[4] + 1 : h;
  }
}
