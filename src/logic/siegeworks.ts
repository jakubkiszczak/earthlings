// Warsztat oblężniczy w Stilden (czysta logika, paczka 02_minigra_warsztat_oblezniczy): machiny i koszty, 3 etapy budowy
// (wagi), napięcie lin, próbny strzał. Klasy jakości i zapłata jak w stoczni (src/logic/shipyard.ts): budowa zawsze się udaje,
// umiejętność decyduje o wytrzymałości. Liczby: BALANCE.siegeworks.
import { BALANCE } from '../data/balance';
import { BOAT_CLASSES } from './shipyard';

export type SiegeStage = 'frame' | 'torsion' | 'shot';
export const SIEGE_STAGES: { id: SiegeStage; name: string; time: number; weight: number }[] = [
  { id: 'frame', name: 'The frame', time: 20, weight: 0.3 },
  { id: 'torsion', name: 'Winding the torsion', time: 20, weight: 0.4 },
  { id: 'shot', name: 'Test shot', time: 20, weight: 0.3 },
];
export interface SiegeRecipe { id: string; name: string; lvl: number; gold: number; mats: Record<string, number>; exp: number; out: (cls: number) => string }
const K = BALANCE.siegeworks;
export const MACHINES: SiegeRecipe[] = [
  { id: 'catapult', name: 'Catapult', lvl: 1, gold: K.catapult.gold, mats: { ...K.catapult.mats }, exp: K.catapult.exp, out: (k) => `catapult${k + 1}` },
  { id: 'balloon', name: 'War Balloon', lvl: 1, gold: K.balloon.gold, mats: { ...K.balloon.mats }, exp: K.balloon.exp, out: (k) => `balloon${k + 1}` },
];
/** machiny z paczki, których jeszcze nie da się zbudować */
export const MACHINES_SOON = ['Siege Ladder', 'Battering Ram'];
export const SIEGE_CLASSES = BOAT_CLASSES;

export function siegeMissing(r: SiegeRecipe, have: { gold: number; mats: Record<string, number>; lvl: number }, nameOf: (m: string) => string = (m) => m): string[] {
  const out: string[] = [];
  if (have.lvl < r.lvl) out.push(`Siegecraft level ${r.lvl}`);
  if (have.gold < r.gold) out.push(`${r.gold - have.gold} gold`);
  for (const [m, n] of Object.entries(r.mats)) if ((have.mats[m] ?? 0) < n) out.push(`${n - (have.mats[m] ?? 0)} ${nameOf(m)}`);
  return out;
}
export const siegeScore = (s: Record<SiegeStage, number>) => Math.round(SIEGE_STAGES.reduce((a, d) => a + d.weight * Math.max(0, Math.min(100, s[d.id] ?? 0)), 0));
export const siegeExp = (r: SiegeRecipe, cls: number) => Math.round(r.exp * (cls === 3 ? 1.5 : 1));

/** etap 1: wynik belki odłożonej d pikseli od obrysu (null – za daleko, belka wraca na stos); każda pomyłka −15 */
export function beamScore(d: number, misses: number): number | null {
  if (d > K.snap) return null;
  return Math.max(0, Math.round(100 - Math.max(0, d - 4) * 6 - misses * 15));
}

/** etap 2: jedno szarpnięcie korbą przy napięciu t (0–1): nowe napięcie, punkty obrotu (null – za luźno, obrót się nie liczy) */
export function windTap(t: number): { t: number; score: number | null; snap: boolean } {
  const n = t + K.tap;
  if (n > K.green[1]) return { t: 0.3, score: 0, snap: true };
  if (n >= K.green[0]) return { t: n, score: 100, snap: false };
  return { t: n, score: n >= K.yellow ? 60 : null, snap: false };
}

/** etap 3: zasięg strzału (px) dla kąta (stopnie) i siły (0–1) – rzut ukośny, najdalej przy 45° */
export const shotRange = (deg: number, power: number) => K.maxRange * power * power * Math.sin((2 * deg * Math.PI) / 180);
export const shotScore = (off: number) => Math.max(0, Math.round(100 - Math.max(0, Math.abs(off) - 5) * 2.2));
