// Zbieractwo do questu „The Stone Face” (czysta logika): fioletowe muchomory na cmentarzysku – naraz najwyżej
// BALANCE.stoneface.toadMax z listy miejsc, zebrany znika, co toadRespawn s pojawia się nowy w wolnym miejscu;
// krzaki z czerwonymi jagodami w lesie – zawsze stoją, po zerwaniu jagody odrastają po berryRegrow s.
import { BALANCE } from '../data/balance';
import type { Rng } from './combat';

export interface ForageState {
  /** aktywne miejsca muchomorów i czas do następnego */
  toads: number[]; toadNext: number;
  /** krzak (indeks) → sekundy do odrośnięcia jagód */
  picked: Map<number, number>;
}

/** pierwsze muchomory: toadMax losowych miejsc (bez powtórzeń) */
export function newForage(toadSpots: number, rng: Rng): ForageState {
  const all = Array.from({ length: toadSpots }, (_, i) => i);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return { toads: all.slice(0, Math.min(toadSpots, BALANCE.stoneface.toadMax)), toadNext: BALANCE.stoneface.toadRespawn, picked: new Map() };
}

/** zebranie muchomora (indeks miejsca); false – go tam nie ma */
export function pickToad(f: ForageState, spot: number): boolean {
  const i = f.toads.indexOf(spot);
  if (i < 0) return false;
  f.toads.splice(i, 1);
  return true;
}

/** zerwanie jagód z krzaka; false – krzak jest pusty */
export function pickBerries(f: ForageState, bush: number): boolean {
  if (f.picked.has(bush)) return false;
  f.picked.set(bush, BALANCE.stoneface.berryRegrow);
  return true;
}

/** upływ czasu: odrost jagód; brakujący muchomor co toadRespawn s w wolnym miejscu (nie w `avoid`, np. przy graczu) */
export function tickForage(f: ForageState, dt: number, toadSpots: number, rng: Rng, avoid: (spot: number) => boolean = () => false) {
  for (const [b, t] of f.picked) { if (t - dt <= 0) f.picked.delete(b); else f.picked.set(b, t - dt); }
  if (f.toads.length >= BALANCE.stoneface.toadMax) { f.toadNext = BALANCE.stoneface.toadRespawn; return; }
  f.toadNext -= dt;
  if (f.toadNext > 0) return;
  f.toadNext = BALANCE.stoneface.toadRespawn;
  const free = Array.from({ length: toadSpots }, (_, i) => i).filter((i) => !f.toads.includes(i) && !avoid(i));
  if (free.length) f.toads.push(free[Math.floor(rng() * free.length)]);
}
