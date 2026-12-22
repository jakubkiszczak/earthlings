// Obrona Stilden: gdy potwór wejdzie za mury, mieszkańcy z nim walczą – każdy na swój sposób (włócznie z muru, topór, młot,
// zaklęcia, jabłka ze straganu). Liczby: BALANCE.townDefence. Czysta logika: gra solo liczy ją w src/game/townfolk.ts
// (z ruchem po drodze), online obrażenia zadaje serwer (MobWorld), a gra tylko pokazuje walkę.
import { BALANCE } from '../data/balance';
import type { Mob, Vec } from './combat';
import { isSeaMob } from './combat';

const C = 1280, WALL = 56;
/** wnętrze murów miasta (komórka 1,1), teksele świata */
export const TOWN_AREA = { u0: C + WALL, v0: C + WALL, u1: 2 * C - WALL, v1: 2 * C - WALL };
export const inTown = (p: Vec) => p[0] > TOWN_AREA.u0 && p[0] < TOWN_AREA.u1 && p[1] > TOWN_AREA.v0 && p[1] < TOWN_AREA.v1;

export interface DefenderDef {
  /** odległość od swojego miejsca, z której rusza do walki, i zasięg ciosu / rzutu (teksele) */
  notice: number; reach: number;
  dmg: number; every: number; speed: number;
  /** rzuca z daleka i zostaje na miejscu */
  shot?: 'spear' | 'bolt' | 'spark' | 'apple';
}
export type DefenderKind = keyof typeof BALANCE.townDefence;
export const defenderOf = (kind: string): DefenderDef | null => (BALANCE.townDefence as Record<string, DefenderDef>)[kind] ?? null;

const gap = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** cel obrońcy: dotychczasowy, dopóki żyje w mieście i nie odszedł daleko; inaczej najbliższy potwór w mieście */
export function pickFoe<T extends Mob>(def: DefenderDef, home: Vec, foes: Iterable<T>, cur: number | null): T | null {
  let best: T | null = null, bd = def.notice;
  for (const m of foes) {
    if (m.state === 'dead' || m.dormant || isSeaMob(m.kind) || !inTown(m.pos)) continue;
    const d = gap(m.pos, home);
    if (m.id === cur && d <= def.notice * 1.3) return m;
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}

/** obrońca po stronie serwera: bez chodzenia – pierwszy cios po czasie dojścia do potwora */
export class Defender {
  target: number | null = null;
  private cd = 0;
  constructor(readonly def: DefenderDef, readonly home: Vec) {}
  step<T extends Mob>(dt: number, foes: Iterable<T>): T | null {
    const m = pickFoe(this.def, this.home, foes, this.target);
    if (!m) { this.target = null; return null; }
    if (m.id !== this.target) { this.target = m.id; this.cd = this.def.shot ? 0.4 : Math.max(0, gap(m.pos, this.home) - this.def.reach) / this.def.speed; }
    if ((this.cd -= dt) > 0) return null;
    this.cd = this.def.every;
    return m;
  }
}
