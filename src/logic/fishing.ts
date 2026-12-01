// Łowienie ryb – czysta logika (szansa ze Szczęścia).
import { BALANCE } from '../data/balance';

/** szansa złowienia ryby: 20% przy startowym Szczęściu (5), +1% za każdy punkt Szczęścia */
export function fishChance(luck: number): number {
  const f = BALANCE.fishing;
  return Math.min(f.max, Math.max(f.min, f.base + f.perLuck * (luck - f.fromLuck))) / 100;
}
