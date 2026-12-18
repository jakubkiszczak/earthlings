// Stocznia w porcie (czysta logika, paczka 01_minigra_budowa_lodzi): łodzie, koszty, 4 etapy minigierki (wagi), klasa
// łodzi z wyniku. Budowa zawsze się udaje, materiały nie przepadają – umiejętność decyduje o wytrzymałości.
import type { CraftId } from './crafting';

export interface BoatClass { name: string; min: number; durability: number }
/** klasy wg wyniku (% punktów): Flimsy 0–49, Solid 50–74, Sturdy 75–89, Masterwork 90–100 */
export const BOAT_CLASSES: BoatClass[] = [
  { name: 'Flimsy', min: 0, durability: 0.6 }, { name: 'Solid', min: 50, durability: 1 },
  { name: 'Sturdy', min: 75, durability: 1.2 }, { name: 'Masterwork', min: 90, durability: 1.4 },
];
export const boatClassOf = (pct: number) => { let k = 0; BOAT_CLASSES.forEach((c, i) => { if (pct >= c.min) k = i; }); return k; };

export type StageId = 'ribs' | 'planking' | 'tarring' | 'launch';
export interface StageDef { id: StageId; name: string; time: number; weight: number; how: string }
export const STAGES: StageDef[] = [
  { id: 'ribs', name: 'Ribs', time: 12, weight: 0.2, how: 'Hold SPACE to bend the rib, release on green. 6 ribs.' },
  { id: 'planking', name: 'Planking', time: 20, weight: 0.35, how: 'Click when the nail marker is on gold. 8 planks × 3 nails – keep the rhythm.' },
  { id: 'tarring', name: 'Tarring', time: 15, weight: 0.25, how: 'Hold the mouse button and follow the seam with the brush. 4 seams.' },
  { id: 'launch', name: 'Launch', time: 12, weight: 0.2, how: 'The boat is in the water! Click the leaks fast. 10 leaks.' },
];

export interface BoatRecipe { id: string; name: string; lvl: number; gold: number; mats: Record<string, number>; exp: number; out: (cls: number) => string; seats: number }
export const BOATS: BoatRecipe[] = [
  { id: 'rowboat', name: 'Rowboat', lvl: 1, gold: 50, mats: { wood: 20, nails: 60, tar: 2 }, exp: 1000, out: (k) => `rowboat${k + 1}`, seats: 1 },
];
export const SHIP_CRAFT: CraftId = 'shipbuilding';

/** czego brakuje do budowy (pusta lista – można budować) */
export function missing(r: BoatRecipe, have: { gold: number; mats: Record<string, number>; lvl: number }, nameOf: (m: string) => string = (m) => m): string[] {
  const out: string[] = [];
  if (have.lvl < r.lvl) out.push(`Shipbuilding level ${r.lvl}`);
  if (have.gold < r.gold) out.push(`${r.gold - have.gold} gold`);
  for (const [m, n] of Object.entries(r.mats)) if ((have.mats[m] ?? 0) < n) out.push(`${n - (have.mats[m] ?? 0)} ${nameOf(m)}`);
  return out;
}

/** zapłata (złoto i materiały) – po sprawdzeniu `missing` */
export function payFor(r: Pick<BoatRecipe, 'gold' | 'mats'>, w: { gold: number; mats: Record<string, number> }) {
  w.gold -= r.gold;
  for (const [m, n] of Object.entries(r.mats)) w.mats[m] -= n;
}

/** wynik całości: średnia ważona wyników etapów (0–100) */
export const buildScore = (stage: Record<StageId, number>) => Math.round(STAGES.reduce((s, d) => s + d.weight * Math.max(0, Math.min(100, stage[d.id] ?? 0)), 0));
/** PD za budowę: łódź Masterwork – ×1,5 */
export const buildExp = (r: BoatRecipe, cls: number) => Math.round(r.exp * (cls === 3 ? 1.5 : 1));
/** wytrzymałość łodzi ze zwoju (id rowboatN) */
export const boatDurability = (itemId: string) => BOAT_CLASSES[Math.max(0, Math.min(3, Number(itemId.replace(/\D/g, '')) - 1))]?.durability ?? 1;
