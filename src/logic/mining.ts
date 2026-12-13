// Górnictwo (czysta logika): złoża rudy żelaza wokół Stilden – naraz `deposits` aktywnych z listy miejsc (ORE_SPOTS),
// wykopane złoże znika, co `respawn` s pojawia się jedno nowe w wolnym miejscu; wydobycie daje 1–3 rudy (50/40/10%).
// Stan: aktywne indeksy miejsc i czas do następnego złoża.
import { BALANCE } from '../data/balance';
import type { Rng } from './combat';

export interface OreField { active: number[]; next: number }

/** pierwsze złoża: `deposits` losowych miejsc (bez powtórzeń) */
export function newOreField(spots: number, rng: Rng): OreField {
  const all = Array.from({ length: spots }, (_, i) => i);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return { active: all.slice(0, Math.min(spots, BALANCE.mining.deposits)), next: BALANCE.mining.respawn };
}

/** wykopanie złoża (indeks miejsca) – znika z aktywnych */
export function mineOut(f: OreField, spot: number): boolean {
  const i = f.active.indexOf(spot);
  if (i < 0) return false;
  f.active.splice(i, 1);
  return true;
}

/** upływ czasu: gdy brakuje złóż, co `respawn` s jedno nowe w miejscu niezajętym (i nie w `avoid` – np. tuż przy bohaterze);
 *  zwraca indeks nowego miejsca albo null */
export function tickOres(f: OreField, dt: number, spots: number, rng: Rng, avoid: (spot: number) => boolean = () => false): number | null {
  if (f.active.length >= BALANCE.mining.deposits) { f.next = BALANCE.mining.respawn; return null; }
  f.next -= dt;
  if (f.next > 0) return null;
  f.next = BALANCE.mining.respawn;
  const free = Array.from({ length: spots }, (_, i) => i).filter((i) => !f.active.includes(i) && !avoid(i));
  if (!free.length) return null;
  const s = free[Math.floor(rng() * free.length)];
  f.active.push(s);
  return s;
}

/** ile rud daje wykopane złoże: 1 (50%), 2 (40%), 3 (10%) */
export function rollOre(rng: Rng): number {
  const [a, b] = BALANCE.mining.yield;
  const r = rng();
  return r < a ? 1 : r < a + b ? 2 : 3;
}

/** wytop w palenisku: ile sztab z posiadanej rudy (po orePerBar) – zwraca [sztaby, zużyta ruda] */
export function smeltable(ore: number, bars = Infinity): [number, number] {
  const n = Math.min(bars, Math.floor(ore / BALANCE.mining.orePerBar));
  return [n, n * BALANCE.mining.orePerBar];
}
