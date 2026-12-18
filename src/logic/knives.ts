// Tavern Knives – rzucanie nożami do tarczy, pojedynek 1 na 1 o pulę złota (paczka 04_karczma_tavern_knives_noze).
// Czysta logika: 3 rundy po 3 noże na przemian, strefy 10/25/50/100, jabłko +75, wybicie noża rywala +25, piwo przed rundą
// (mnożnik punktów za szersze kołysanie), dogrywka po jednym nożu. Stawki i prowizja jak w Tavern Siege. Liczby: BALANCE.knives.
import { BALANCE } from '../data/balance';
import type { Rng } from './combat';

const K = BALANCE.knives;
/** środek i promień tarczy, jabłko na kołku (piksele okna 400×225) */
export const TARGET = { x: 200, y: 104, r: 61 }, APPLE = { x: 322, y: 112, r: 8 };
export const ROUNDS = 3, KNIVES = 3;
export type Who = 0 | 1;
export interface Knife { x: number; y: number; who: Who }
export interface Throw { x: number; y: number; kind: 'hit' | 'miss' | 'bounce' | 'apple'; base: number; split: boolean; pts: number }
export interface KnivesGame {
  round: number;
  /** ile rzutów już w tej rundzie (0–5) */
  thrown: number;
  /** punkty: [gracz, rywal][runda] */
  scores: [number[], number[]];
  knives: Knife[];
  ale: [number, number];
  apple: boolean;
  playoff: boolean;
  /** dogrywka: punkty pierwszego rzucającego w bieżącej parze */
  duel: number[];
  winner: Who | null;
  best: number;
}

export const newKnives = (): KnivesGame => ({ round: 0, thrown: 0, scores: [[0, 0, 0], [0, 0, 0]], knives: [], ale: [0, 0], apple: true, playoff: false, duel: [], winner: null, best: 0 });
export const total = (g: KnivesGame, w: Who) => g.scores[w].reduce((a, b) => a + b, 0);
/** kto teraz rzuca: rundy 1 i 3 zaczyna gracz, drugą – rywal; dogrywkę gracz */
export const turnOf = (g: KnivesGame): Who => ((g.thrown + (g.playoff ? 0 : g.round)) % 2) as Who;
export const aleMul = (mugs: number) => K.ale[mugs].mul;
/** rozpiętość kołysania celownika (px): piwo poszerza, Zręczność zwęża najwyżej o 15% */
export const swayAmp = (mugs: number, dex: number) => K.ale[mugs].sway * (1 - Math.min(K.dexMax, Math.max(0, dex - 5) * K.dexPer));
/** celownik na ósemce wokół punktu, w który mierzy gracz */
export const swayAt = (t: number, amp: number): [number, number] => [amp * Math.sin(t * 1.3), amp * 0.7 * Math.sin(t * 2.6 + 0.6)];

export function zonePoints(x: number, y: number): number {
  const d = Math.hypot(x - TARGET.x, y - TARGET.y);
  return d < 12 ? 100 : d < 30 ? 50 : d < 46 ? 25 : d < TARGET.r ? 10 : 0;
}

/** rzut: słaby (przed zielonym polem) ląduje niżej, za mocny odbija się; trafienie w nóż rywala wybija go z tarczy */
export function throwKnife(g: KnivesGame, aim: [number, number], power: number): Throw {
  const who = turnOf(g), x = aim[0], y = aim[1] + Math.max(0, K.green[0] - power) * K.drop;
  let r: Throw = { x, y, kind: 'miss', base: 0, split: false, pts: 0 };
  if (power > K.green[1]) r.kind = 'bounce';
  else if (g.apple && Math.hypot(x - APPLE.x, y - APPLE.y) <= APPLE.r) { r = { ...r, kind: 'apple', base: K.apple }; g.apple = false; }
  else {
    const base = zonePoints(x, y);
    if (base) {
      const i = g.knives.findIndex((k) => k.who !== who && Math.hypot(k.x - x, k.y - y) <= K.splitR);
      if (i >= 0) g.knives.splice(i, 1);
      r = { ...r, kind: 'hit', base, split: i >= 0 };
      g.knives.push({ x, y, who });
    }
  }
  r.pts = Math.round(r.base * aleMul(g.ale[who])) + (r.split ? K.split : 0);
  if (who === 0) g.best = Math.max(g.best, r.pts);
  if (g.playoff) {
    g.duel.push(r.pts);
    if (g.duel.length === 2) {
      if (g.duel[0] !== g.duel[1]) g.winner = g.duel[0] > g.duel[1] ? 0 : 1;
      g.duel = [];
      if (g.winner === null) { g.knives = []; g.apple = true; }
    }
  } else g.scores[who][g.round] += r.pts;
  g.thrown++;
  return r;
}

/** koniec rundy? (po 6 rzutach) */
export const roundOver = (g: KnivesGame) => !g.playoff && g.thrown >= KNIVES * 2;
/** następna runda albo rozstrzygnięcie (remis → dogrywka) */
export function nextRound(g: KnivesGame) {
  g.thrown = 0; g.knives = []; g.ale = [0, 0]; g.apple = true;
  if (g.round < ROUNDS - 1) { g.round++; return; }
  const a = total(g, 0), b = total(g, 1);
  if (a === b) g.playoff = true; else g.winner = a > b ? 0 : 1;
}

/** rywal: ile piwa (goni wynik) i rzut – rozrzut zależny od poziomu 1–10 i piwa */
export function rivalAle(g: KnivesGame, rng: Rng): number {
  const behind = total(g, 0) - total(g, 1);
  return behind > 150 ? 2 : behind > 40 ? 1 : rng() < 0.25 ? 1 : 0;
}
export function rivalThrow(g: KnivesGame, level: number, rng: Rng): { aim: [number, number]; power: number } {
  const sig = (K.rivalSigma - K.rivalPerLevel * level) * (1 + 0.22 * g.ale[1]);
  const r = sig * Math.sqrt(-2 * Math.log(Math.max(1e-6, rng()))), a = rng() * Math.PI * 2;
  const slip = rng();
  return { aim: [TARGET.x + r * Math.cos(a), TARGET.y + r * Math.sin(a)], power: slip < 0.05 ? 0.9 : slip < 0.2 ? K.green[0] - 0.1 : (K.green[0] + K.green[1]) / 2 };
}
