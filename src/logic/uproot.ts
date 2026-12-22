// Półolbrzym wyrywa drzewa z korzeniami i nimi rzuca (czysta logika). Drzew nie ścina. Liczby: BALANCE.uproot.
import { BALANCE } from '../data/balance';
import type { Vec } from './combat';

const K = BALANCE.uproot;
const TILE = 32;
export const canUproot = (race: string) => race === 'halfgiant';
/** Siła potrzebna do wyrwania drzewa danego poziomu */
export const uprootStr = (lvl: number) => K.str + K.strPerLevel * (Math.max(1, lvl) - 1);
const perLevel = (lvl: number) => 1 + K.perLevel * (Math.max(1, lvl) - 1);
/** czas wyrywania (s) */
export const uprootTime = (lvl: number) => K.time * perLevel(lvl);
/** zasięg rzutu (teksele): 6 kafli, +1 za każde pełne 15 Siły ponad 60 */
export const throwRange = (str: number) => (K.range + Math.max(0, Math.floor((str - K.rangeFrom) / K.rangePer))) * TILE;
export const throwDamage = (str: number, lvl: number) => Math.round((K.dmg + Math.max(0, str)) * perLevel(lvl));
/** czy punkt leży w kwadracie rażenia 4×4 kafle wokół miejsca upadku */
export const inBlast = (at: Vec, p: Vec) => Math.max(Math.abs(p[0] - at[0]), Math.abs(p[1] - at[1])) <= (K.area * TILE) / 2;
/** cel przycięty do zasięgu */
export function clampThrow(from: Vec, aim: Vec, str: number): Vec {
  const du = aim[0] - from[0], dv = aim[1] - from[1], l = Math.hypot(du, dv), r = throwRange(str);
  return l <= r ? [aim[0], aim[1]] : [from[0] + (du / l) * r, from[1] + (dv / l) * r];
}
/** klatka arkusza *_tree w czasie wyrywania: p – postęp 0–1, t – czas (s); 0 chwyt, 1–2 szarpanie, 3 dźwignięcie */
export const LIFT_FROM = 0.86;
export const uprootFrame = (p: number, t: number) => (p < 0.12 ? 0 : p >= LIFT_FROM ? 3 : 1 + (Math.floor(t / 0.28) % 2));
/** rzut: zamach, wypuszczenie, wykończenie – granice czasu (s); drzewo wylatuje na początku klatki 11 */
export const THROW_T = [0.16, 0.3, 0.5] as const;
export const throwFrame = (t: number) => (t < THROW_T[0] ? 10 : t < THROW_T[1] ? 11 : t < THROW_T[2] ? 12 : -1);
