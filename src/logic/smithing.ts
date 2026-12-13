// Kowalstwo (czysta logika): przepisy przy kowadle i minigierka uderzeń (paczka kuznia_minigra2_uderzenie).
// Suwak krąży po pierścieniu; spacja – uderzenie. Strefy wokół celu: PERFECT (złota) +12, GOOD (zielona) +8, WEAK (żółta) +3,
// MISS (czerwona) 0. Seria trafień rośnie (STREAK), PERFECT przyspiesza suwak, pudło zeruje serię. Każde uderzenie chłodzi
// stal (HEAT) – strefy się zwężają; R rozgrzewa za cenę czasu. Pasek kształtu (SHAPE): uderzeń na przedmiot (gwoździe 8).
// Wynik: > 90% punktów – MASTERWORK, 75–89% FINE, 50–74% COMMON, < 50% CRUDE.
import { BALANCE } from '../data/balance';
import type { Rng } from './combat';

export type Zone = 'perfect' | 'good' | 'weak' | 'miss';
export type Grade = 'masterwork' | 'fine' | 'common' | 'crude';
export const GRADE_NAMES: Record<Grade, string> = { masterwork: 'MASTERWORK', fine: 'FINE', common: 'COMMON', crude: 'CRUDE' };

export interface SmithRecipe { id: string; name: string; lvl: number; bars: number; strikes: number; out: string; qty: (g: Grade) => number }
const S = BALANCE.smithing;
export const SMITH_RECIPES: SmithRecipe[] = [
  { id: 'nails', name: 'Iron Nails', lvl: 1, bars: 1, strikes: 8, out: 'nails', qty: (g) => (g === 'masterwork' ? S.nailsMaster : S.nails) },
];

export interface Forging {
  recipe: SmithRecipe;
  /** położenie suwaka (stopnie, 0 = góra) i środek strefy celu */
  angle: number; target: number;
  /** szybkość suwaka (× podstawowa), żar 1 → minHeat */
  speed: number; heat: number;
  streak: number; best: number; done: number; points: number;
  /** ostatnie uderzenie (do rysowania) */
  last: Zone | null;
  /** rozgrzewanie: pozostały czas (s) */
  reheating: number;
}

export function startForging(recipe: SmithRecipe, rng: Rng): Forging {
  return { recipe, angle: 0, target: 60 + rng() * 240, speed: 1, heat: 1, streak: 0, best: 0, done: 0, points: 0, last: null, reheating: 0 };
}

/** szerokość strefy (stopnie) przy danym żarze: zimna stal – strefy o połowę węższe */
export const zoneWidth = (z: Exclude<Zone, 'miss'>, heat: number) => S.zones[z] * (0.5 + 0.5 * heat);

/** strefa, w której jest suwak */
export function zoneAt(angle: number, target: number, heat: number): Zone {
  const d = Math.abs(((angle - target) % 360 + 540) % 360 - 180);
  if (d <= zoneWidth('perfect', heat) / 2) return 'perfect';
  if (d <= zoneWidth('good', heat) / 2) return 'good';
  if (d <= zoneWidth('weak', heat) / 2) return 'weak';
  return 'miss';
}

/** ruch suwaka (rozgrzewanie wstrzymuje grę) */
export function tickForging(f: Forging, dt: number) {
  if (f.reheating > 0) { f.reheating = Math.max(0, f.reheating - dt); if (!f.reheating) f.heat = 1; return; }
  f.angle = (f.angle + (360 * f.speed * dt) / S.spin) % 360;
}

/** uderzenie (spacja); zwraca strefę albo null (koniec / rozgrzewanie) */
export function strike(f: Forging, rng: Rng): Zone | null {
  if (f.done >= f.recipe.strikes || f.reheating > 0) return null;
  const z = zoneAt(f.angle, f.target, f.heat);
  f.points += S.pts[z];
  f.done++;
  f.last = z;
  if (z === 'miss') f.streak = 0;
  else { f.streak++; f.best = Math.max(f.best, f.streak); }
  if (z === 'perfect') f.speed = Math.min(S.maxSpeed, f.speed + S.speedUp);
  f.heat = Math.max(S.minHeat, f.heat - S.cool);
  f.target = (f.target + 90 + rng() * 180) % 360;               // nowe miejsce strefy, z dala od suwaka
  return z;
}

/** R: rozgrzanie stali (żar do pełna po `reheat` s) */
export function reheat(f: Forging): boolean {
  if (f.reheating > 0 || f.heat >= 1 || f.done >= f.recipe.strikes) return false;
  f.reheating = S.reheat;
  return true;
}

export const forgingDone = (f: Forging) => f.done >= f.recipe.strikes;
/** % maksymalnej liczby punktów (wszystkie uderzenia PERFECT = 100) */
export const forgingScore = (f: Forging) => Math.round((f.points / (f.recipe.strikes * S.pts.perfect)) * 100);
export function gradeOf(pct: number): Grade {
  const g = S.grades;
  return pct > g.masterwork ? 'masterwork' : pct >= g.fine ? 'fine' : pct >= g.common ? 'common' : 'crude';
}
