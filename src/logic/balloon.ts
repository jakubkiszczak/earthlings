// Balon bojowy (czysta logika): pompowanie z plecaka, wznoszenie, lot nad przeszkodami, lądowanie, bomby. Liczby: BALANCE.balloon.
import { BALANCE } from '../data/balance';
import type { Ground } from './catapult';
import type { Vec } from './combat';

const K = BALANCE.balloon;
export const isBalloon = (id: string | null | undefined): id is string => !!id && /^balloon[1-4]$/.test(id);
export const balloonClass = (id: string) => Math.max(0, Math.min(3, Number(id.replace(/\D/g, '')) - 1 || 0));
export const flySpeed = (cls: number) => K.speed[cls];
export const bombDamage = (level: number, d: number) => (d > K.bomb.radius ? 0 : Math.round((K.bomb.dmg + K.bomb.dmgPerLevel * level) * (1 - 0.5 * (d / K.bomb.radius))));

export type BalloonState = 'ground' | 'rise' | 'fly' | 'land';
export interface Balloon { item: string; cls: number; g: Vec; state: BalloonState; /** 0 – na ziemi, 1 – pełna wysokość */ k: number; bombCd: number; /** wytrzymałość powłoki */ hp: number }
export const balloonHp = (item: string) => K.hp[balloonClass(item)];
/** bombCd – ile jeszcze do następnej bomby (złożenie balonu nie skraca przerwy) */
export const newBalloon = (item: string, g: Vec, bombCd = 0): Balloon => ({ item, cls: balloonClass(item), g: [g[0], g[1]], state: 'ground', k: 0, bombCd, hp: balloonHp(item) });
/** strzał w powłokę; true – balon spada */
export function hitBalloon(b: Balloon, dmg: number): boolean { b.hp = Math.max(0, b.hp - Math.max(1, Math.round(dmg))); return b.hp <= 0; }
export const airborne = (b: Balloon | null) => !!b && b.state !== 'ground';
export function takeOff(b: Balloon) { if (b.state === 'ground') { b.state = 'rise'; b.bombCd = Math.max(1, b.bombCd); } }
export function startLanding(b: Balloon) { if (b.state === 'fly') b.state = 'land'; }
/** krok; 'up' – wzniósł się, 'down' – stanął na ziemi */
export function stepBalloon(b: Balloon, dt: number): 'up' | 'down' | null {
  b.bombCd = Math.max(0, b.bombCd - dt);
  if (b.state === 'rise' && (b.k = Math.min(1, b.k + dt / K.rise)) >= 1) { b.state = 'fly'; return 'up'; }
  if (b.state === 'land' && (b.k = Math.max(0, b.k - dt / K.rise)) <= 0) { b.state = 'ground'; return 'down'; }
  return null;
}
/** wysokość (px) – łagodny start i koniec */
export const altitude = (b: Balloon) => K.alt * b.k * b.k * (3 - 2 * b.k);
/** kosz zmieści się na ziemi: środek i 8 punktów wokół suche i na podobnej wysokości */
export function canLand(g: Vec, ground: Ground): boolean {
  const h = ground(g[0], g[1]);
  if (h === null) return false;
  for (let i = 0; i < 8; i++) {
    const q = ground(g[0] + Math.cos((i * Math.PI) / 4) * K.base, g[1] + Math.sin((i * Math.PI) / 4) * K.base);
    if (q === null || Math.abs(q - h) > K.slope) return false;
  }
  return true;
}
/** wolne miejsce na ziemi obok kosza (bohater wysiada) */
export function besideBasket(g: Vec, ground: Ground, a0 = Math.PI / 4): Vec {
  const h = ground(g[0], g[1]);
  for (const r of [K.base + 14, K.base + 26, K.base]) for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const a = a0 + (k * Math.PI) / 4, p: Vec = [g[0] + Math.cos(a) * r, g[1] + Math.sin(a) * r], q = ground(p[0], p[1]);
    if (q !== null && h !== null && Math.abs(q - h) <= K.slope) return p;
  }
  return [g[0], g[1]];
}
/** klatki arkusza: 0–3 zawis, 4–7 lot, 8–11 start (lądowanie wstecz) */
export function balloonFrame(b: Balloon, moving: boolean, t: number): number {
  if (b.state === 'ground') return 8;
  if (b.state !== 'fly') return 8 + Math.min(3, Math.floor(b.k * 4));
  return moving ? 4 + (Math.floor(t / 0.14) % 4) : Math.floor(t / 0.18) % 4;
}
