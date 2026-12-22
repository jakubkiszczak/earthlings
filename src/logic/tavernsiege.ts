// Tavern Siege – karciany pojedynek 1 na 1 o pulę złota (wzorzec gry z wieżą i murem; karty to rzeczy ze świata gry).
// Czysta logika: talia, tura (produkcja → zagranie albo odrzucenie karty), efekty, warunki wygranej, ruch przeciwnika (AI).
import type { Rng } from './combat';

import { BALANCE } from '../data/balance';
export type Res = 'wood' | 'iron' | 'mana';
export const RESOURCES: Res[] = ['wood', 'iron', 'mana'];

export interface Side {
  tower: number; wall: number;
  res: Record<Res, number>;
  /** produkcja na turę (tartak, kuźnia, portal) */
  prod: Record<Res, number>;
  hand: string[];
}

export interface CardDef {
  id: string; name: string; res: Res; cost: number;
  /** krótki opis na karcie (wiersze) */
  lines: string[];
  /** zagraj jeszcze raz (dobierz kartę i zagraj ponownie, bez produkcji) */
  again?: boolean;
  apply(me: Side, foe: Side): void;
}

/** obrażenia: najpierw mur, reszta w wieżę */
export function damage(s: Side, n: number) {
  const w = Math.min(s.wall, n);
  s.wall -= w;
  s.tower = Math.max(0, s.tower - (n - w));
}

export const RULES = {
  startTower: 20, startWall: 10, startRes: 5, startProd: 2, hand: 6,
  winTower: 50, winRes: 100, turnTime: 30,
  /** prowizja karczmy od puli (usuwa złoto z gospodarki) */
  houseCut: 0.05,
};

export const CARDS: Record<string, CardDef> = Object.fromEntries(([
  { id: 'palisade', name: 'Palisade', res: 'wood', cost: 5, lines: ['Wall +8'], apply: (m) => { m.wall += 8; } },
  { id: 'masons', name: 'Masons', res: 'wood', cost: 4, lines: ['Tower +5'], apply: (m) => { m.tower += 5; } },
  { id: 'sawmill', name: 'Sawmill', res: 'wood', cost: 8, lines: ['Wood +1', 'per turn'], apply: (m) => { m.prod.wood++; } },
  { id: 'ladder', name: 'Siege Ladder', res: 'wood', cost: 3, lines: ['Enemy wall -4', 'Play again'], again: true, apply: (_m, f) => { f.wall = Math.max(0, f.wall - 4); } },
  { id: 'catapult', name: 'Catapult', res: 'iron', cost: 6, lines: ['Damage 8'], apply: (_m, f) => damage(f, 8) },
  { id: 'ram', name: 'Battering Ram', res: 'iron', cost: 8, lines: ['Enemy wall -14'], apply: (_m, f) => { f.wall = Math.max(0, f.wall - 14); } },
  { id: 'balloon', name: 'War Balloon', res: 'iron', cost: 10, lines: ['Tower -6', 'Ignores wall'], apply: (_m, f) => { f.tower = Math.max(0, f.tower - 6); } },
  { id: 'minotaur', name: 'Minotaur Charge', res: 'iron', cost: 18, lines: ['Damage 16'], apply: (_m, f) => damage(f, 16) },
  { id: 'forge', name: 'Forge', res: 'iron', cost: 8, lines: ['Iron +1', 'per turn'], apply: (m) => { m.prod.iron++; } },
  { id: 'shaman', name: 'Goblin Shaman', res: 'mana', cost: 7, lines: ['Steal 4 mana'], apply: (m, f) => { const k = Math.min(4, f.res.mana); f.res.mana -= k; m.res.mana += k; } },
  { id: 'portal', name: 'Stone Portal', res: 'mana', cost: 9, lines: ['Mana +1', 'per turn', 'Play again'], again: true, apply: (m) => { m.prod.mana++; } },
  { id: 'bite', name: "Vampire's Bite", res: 'mana', cost: 11, lines: ['Enemy tower -5', 'Your tower +5'], apply: (m, f) => { f.tower = Math.max(0, f.tower - 5); m.tower += 5; } },
  { id: 'levelup', name: 'Level Up!', res: 'mana', cost: 14, lines: ['All production', '+1'], apply: (m) => { for (const r of RESOURCES) m.prod[r]++; } },
  { id: 'brawl', name: 'Tavern Brawl', res: 'iron', cost: 4, lines: ['Both walls -6'], apply: (m, f) => { m.wall = Math.max(0, m.wall - 6); f.wall = Math.max(0, f.wall - 6); } },
  { id: 'ale', name: 'Ale for the Crew', res: 'wood', cost: 2, lines: ['+3 of each', 'resource'], apply: (m) => { for (const r of RESOURCES) m.res[r] += 3; } },
] as CardDef[]).map((c) => [c.id, c]));

/**
 * stała talia meczu o pieniądze (obie strony tak samo – bez pay-to-win): tanie karty po 3, średnie po 2, drogie po 1
 */
export const DECK: string[] = [
  ...Array(3).fill(['palisade', 'masons', 'ladder', 'catapult', 'ale', 'brawl']).flat(),
  ...Array(2).fill(['sawmill', 'ram', 'forge', 'shaman', 'portal', 'balloon', 'bite']).flat(),
  'minotaur', 'levelup',
];

export interface Game {
  sides: [Side, Side];
  /** 0 – gracz, 1 – przeciwnik */
  turn: 0 | 1;
  /** stos dobierania (wspólny – każda strona ma własny, tej samej zawartości) */
  piles: [string[], string[]];
  winner: 0 | 1 | null;
  /** ostatnie zagranie (do wyświetlenia): kto, karta, czy odrzucona */
  last: { who: 0 | 1; card: string; discarded: boolean } | null;
  turnNo: number;
}

const shuffle = (a: string[], rng: Rng) => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

const newSide = (): Side => ({
  tower: RULES.startTower, wall: RULES.startWall,
  res: { wood: RULES.startRes, iron: RULES.startRes, mana: RULES.startRes },
  prod: { wood: RULES.startProd, iron: RULES.startProd, mana: RULES.startProd },
  hand: [],
});

function draw(g: Game, who: 0 | 1) {
  const pile = g.piles[who];
  if (!pile.length) pile.push(...shuffle([...DECK], Math.random));
  g.sides[who].hand.push(pile.pop()!);
}

/** nowy mecz: tasowanie, po 6 kart, zaczyna gracz (produkcja na początku jego tury) */
export function newGame(rng: Rng, first: 0 | 1 = 0): Game {
  const g: Game = { sides: [newSide(), newSide()], turn: first, piles: [shuffle([...DECK], rng), shuffle([...DECK], rng)], winner: null, last: null, turnNo: 0 };
  for (const w of [0, 1] as const) for (let i = 0; i < RULES.hand; i++) draw(g, w);
  startTurn(g);
  return g;
}

/** początek tury: produkcja */
export function startTurn(g: Game) {
  const s = g.sides[g.turn];
  for (const r of RESOURCES) s.res[r] += s.prod[r];
  g.turnNo++;
  checkWin(g);
}

export const canPlay = (s: Side, id: string) => s.res[CARDS[id].res] >= CARDS[id].cost;

/** sprawdzenie wygranej: wieża 50 albo 100 zasobu – wygrana; wieża 0 – przegrana */
export function checkWin(g: Game): 0 | 1 | null {
  if (g.winner != null) return g.winner;
  for (const w of [0, 1] as const) {
    const me = g.sides[w], foe = g.sides[1 - w];
    if (foe.tower <= 0 || me.tower >= RULES.winTower || RESOURCES.some((r) => me.res[r] >= RULES.winRes)) { g.winner = w; return w; }
  }
  return null;
}

/** zagranie (discard = odrzucenie) karty z ręki strony na turze; zwraca false, gdy nie wolno */
export function play(g: Game, index: number, discard = false): boolean {
  if (g.winner != null) return false;
  const who = g.turn, me = g.sides[who], foe = g.sides[1 - who];
  const id = me.hand[index];
  if (!id) return false;
  const c = CARDS[id];
  if (!discard && !canPlay(me, id)) return false;
  me.hand.splice(index, 1);
  if (!discard) { me.res[c.res] -= c.cost; c.apply(me, foe); }
  g.last = { who, card: id, discarded: discard };
  draw(g, who);
  if (checkWin(g) != null) return true;
  if (!discard && c.again) return true;                  // ta sama strona gra dalej (bez produkcji)
  g.turn = (1 - who) as 0 | 1;
  startTurn(g);
  return true;
}

// ------------------------------------------------------------------ przeciwnik (AI)
/** wartość stanu dla strony who (większa – lepiej) */
function value(g: Game, who: 0 | 1): number {
  const me = g.sides[who], foe = g.sides[1 - who];
  if (g.winner === who) return 1e6;
  if (g.winner === 1 - who) return -1e6;
  const res = (s: Side) => s.res.wood + s.res.iron + s.res.mana;
  const prod = (s: Side) => s.prod.wood + s.prod.iron + s.prod.mana;
  return (me.tower - foe.tower) * 3 + (me.wall - foe.wall) * 1.2 + (prod(me) - prod(foe)) * 6 + (res(me) - res(foe)) * 0.25
    + (foe.tower < 12 ? (12 - foe.tower) * 4 : 0) - (me.tower < 12 ? (12 - me.tower) * 4 : 0);
}

const clone = (g: Game): Game => ({ ...g, sides: g.sides.map((s) => ({ ...s, res: { ...s.res }, prod: { ...s.prod }, hand: [...s.hand] })) as [Side, Side], piles: [[...g.piles[0]], [...g.piles[1]]], last: g.last });

/**
 * ruch przeciwnika na poziomie level (1–10): ocenia każde zagranie i odrzucenie, do oceny dodaje szum tym większy,
 * im niższy poziom (poziom 4 – rozsądne, ale nie najlepsze zagrania). Zwraca indeks karty i czy odrzucić.
 */
export function aiMove(g: Game, rng: Rng, level = 4): { index: number; discard: boolean } {
  const who = g.turn, hand = g.sides[who].hand;
  const noise = (10 - Math.max(1, Math.min(10, level))) * 4;
  let best = { index: 0, discard: true }, bestV = -Infinity;
  hand.forEach((id, i) => {
    for (const discard of [false, true]) {
      if (!discard && !canPlay(g.sides[who], id)) continue;
      const t = clone(g);
      play(t, i, discard);
      const v = value(t, who) + (discard ? -CARDS[id].cost * 0.3 - 2 : 0) + (rng() - 0.5) * 2 * noise;
      if (v > bestV) { bestV = v; best = { index: i, discard }; }
    }
  });
  return best;
}

// ------------------------------------------------------------------ zakład
/** wygrana z puli: 2 × stawka minus prowizja karczmy */
export const payout = (stake: number) => Math.floor(stake * 2 * (1 - RULES.houseCut));
/** dostępne stawki: przeciw Striderowi do 25, między graczami do 1000 złota (BALANCE.stakes) */
export const STAKES = [5, 10, 25, 50, 100, 250, 500, 1000];
export type Rival = keyof typeof BALANCE.stakes;
export const maxStake = (vs: Rival = 'npc') => BALANCE.stakes[vs];
export const stakesFor = (gold: number, vs: Rival = 'npc') => STAKES.filter((s) => s <= maxStake(vs) && s <= gold);

/** statystyki gier karczemnych postaci (do rankingu) */
export interface TavernStats { games: number; wins: number; losses: number }
export const winRate = (s: TavernStats) => (s.games ? Math.round((s.wins / s.games) * 100) : 0);
