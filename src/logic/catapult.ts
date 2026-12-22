// Katapulta w polu (czysta logika): stawianie z plecaka, pchanie, obracanie, ładowanie, strzał, wytrzymałość.
// Jedna osoba robi wszystko; druga przy maszynie przyspiesza ładowanie i pchanie. Liczby: BALANCE.catapult.
import { BALANCE } from '../data/balance';
import type { Vec } from './combat';
import { BOAT_CLASSES } from './shipyard';

const K = BALANCE.catapult;
export const isCatapult = (id: string | null | undefined): id is string => !!id && /^catapult[1-4]$/.test(id);
/** klasa jakości z przedmiotu catapult1..4: 0 – Flimsy … 3 – Masterwork */
export const catapultClass = (id: string) => Math.max(0, Math.min(3, Number(id.replace(/\D/g, '')) - 1 || 0));

export interface Catapult {
  item: string; cls: number;
  /** środek maszyny (globalne teksele) i kierunek dziobu (rad, układ świata) */
  g: Vec; a: number;
  hp: number; hpMax: number;
  /** naładowanie 0–1 */
  load: number;
}
export interface Stone { from: Vec; to: Vec; t: number; time: number;
  /** co leci: kamień (domyślnie), bomba z balonu, wyrwane drzewo (look – klatki atlasu) */ kind?: 'bomb' | 'tree'; look?: string[] }

/** wear – zużycie z zapisu (0 – nowa, 1 – zniszczona) */
export function newCatapult(item: string, g: Vec, a: number, wear = 0): Catapult {
  const cls = catapultClass(item), hpMax = Math.round(K.hp * BOAT_CLASSES[cls].durability);
  return { item, cls, g: [g[0], g[1]], a, hpMax, hp: Math.max(1, Math.round(hpMax * (1 - Math.max(0, Math.min(1, wear))))), load: 0 };
}
export const wearOf = (c: Catapult) => 1 - c.hp / c.hpMax;

/** miejsce obsługi przy tylnej belce: 0 – strzelec, 1 – pomocnik */
export function crewSpot(c: Pick<Catapult, 'g' | 'a'>, slot = 0, rear: number = K.rear): Vec {
  const x = Math.cos(c.a), y = Math.sin(c.a), s = slot ? K.side : -K.side;
  return [c.g[0] - x * rear - y * s, c.g[1] - y * rear + x * s];
}
/** czy pomocnik stoi przy maszynie */
export const helps = (c: Pick<Catapult, 'g' | 'a'>, p: Vec) => Math.hypot(p[0] - c.g[0], p[1] - c.g[1]) <= K.reach + 20;
export const loadTime = (crew: number) => K.load / (crew > 1 ? K.helpLoad : 1);
export const pushSpeed = (crew: number) => K.push * (crew > 1 ? K.helpPush : 1);

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** obrót w stronę kąta to, najwyżej K.turn rad/s */
export function turned(a: number, to: number, dt: number): number {
  const d = wrap(to - a), m = K.turn * dt;
  return Math.abs(d) <= m ? wrap(to) : wrap(a + Math.sign(d) * m);
}

/** wysokość gruntu w punkcie; null – nie da się tu stać (woda, mur, drzewo, miasto) */
export type Ground = (u: number, v: number) => number | null;
/** czy maszyna z obsługą zmieści się w miejscu g: koła, dziób i miejsce strzelca na podobnej wysokości */
export function fits(g: Vec, a: number, ground: Ground): boolean {
  const h = ground(g[0], g[1]);
  if (h === null) return false;
  const x = Math.cos(a), y = Math.sin(a);
  const pts: Vec[] = [crewSpot({ g, a })];
  for (const f of [-38, 0, 38]) for (const s of [-18, 18]) pts.push([g[0] + x * f - y * s, g[1] + y * f + x * s]);
  return pts.every(([u, v]) => { const q = ground(u, v); return q !== null && Math.abs(q - h) <= K.slope; });
}

/** najdalsze wolne miejsce strzelca za maszyną (ciasno – staje bliżej); null – nie ma gdzie stanąć */
export function crewAt(g: Vec, a: number, ground: Ground): Vec | null {
  const h = ground(g[0], g[1]);
  for (const r of K.rears) { const p = crewSpot({ g, a }, 0, r), q = ground(p[0], p[1]); if (h !== null && q !== null && Math.abs(q - h) <= K.crewSlope) return p; }
  return null;
}
/** czy maszynę da się wtoczyć w miejsce g: środek i dziób na podobnej wysokości, z tyłu miejsce dla strzelca */
export function rolls(g: Vec, a: number, ground: Ground): boolean {
  const h = ground(g[0], g[1]), x = Math.cos(a), y = Math.sin(a);
  if (h === null || !crewAt(g, a, ground)) return false;
  return [[38, 0], [26, 14], [26, -14]].every(([f, s]) => { const q = ground(g[0] + x * f - y * s, g[1] + y * f + x * s); return q !== null && Math.abs(q - h) <= K.slope; });
}

/** cel strzału: w kierunku dziobu nie dalej niż range.max i nie bliżej niż range.min */
export function clampShot(c: Pick<Catapult, 'g'>, aim: Vec): Vec {
  const dx = aim[0] - c.g[0], dy = aim[1] - c.g[1], d = Math.hypot(dx, dy) || 1, r = Math.max(K.range.min, Math.min(K.range.max, d));
  return [c.g[0] + (dx / d) * r, c.g[1] + (dy / d) * r];
}
/** czy dziób patrzy na cel (można strzelać) */
export const facing = (c: Pick<Catapult, 'g' | 'a'>, aim: Vec) => Math.abs(wrap(Math.atan2(aim[1] - c.g[1], aim[0] - c.g[0]) - c.a)) <= K.arc;

/** strzał: kamień leci do celu z rozrzutem klasy (większym na większą odległość), machina się zużywa */
export function shoot(c: Catapult, aim: Vec, rnd: () => number): Stone | null {
  if (c.load < 1 || !facing(c, aim)) return null;
  const to = clampShot(c, aim), d = Math.hypot(to[0] - c.g[0], to[1] - c.g[1]);
  const r = K.spread[c.cls] * (d / K.range.max) * Math.sqrt(rnd()), w = rnd() * Math.PI * 2;
  c.load = 0;
  c.hp = Math.max(0, c.hp - K.shotWear);
  return { from: [c.g[0], c.g[1]], to: [to[0] + Math.cos(w) * r, to[1] + Math.sin(w) * r], t: 0, time: K.delay + d / K.stoneSpeed };
}

/** obrażenia kamienia: rosną z poziomem strzelca; pełne w środku, na skraju promienia połowa; 0 – poza zasięgiem */
export function stoneDamage(level: number, dist: number): number {
  if (dist > K.radius) return 0;
  return Math.round((K.dmg + K.dmgPerLevel * (level - 1)) * (1 - 0.5 * (dist / K.radius)));
}
