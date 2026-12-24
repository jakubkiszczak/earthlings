// Pomosty nad siatką chodzenia (meta.json → decks): płaskie [u0, u1, v0, v1, wysokość] – mury nad bramami i mosty nad strumieniem –
// oraz łukowate mosty Tornemii [u0, u1, v0, v1, szczyt, oś łuku u, pół-długość, grunt]: wysokość maleje od środka, w siatce pod nimi jest woda.
export type Deck = number[];
/** pomosty niższe niż ten próg to mosty nad wodą (wyżej – mury nad bramami) */
export const GATE_DECK_MIN = 120;

/** łukowaty most: chodzi się po nim jak po terenie (zwykła głębia), a pod nim przepływa */
export const isArched = (d: Deck): boolean => d.length > 5;
/** most nad wodą (nie mur nad bramą) */
export const isBridge = (d: Deck): boolean => isArched(d) || d[4] < GATE_DECK_MIN;
/** wysokość pomostu w punkcie u (tak samo jak br_top w tools/tornemia.py: stopnie co 2) */
export function deckH(d: Deck, u: number): number {
  if (!isArched(d)) return d[4];
  const [, , , , top, c, half, base] = d;
  return base + Math.max(0, Math.floor(((top - base) * (1 - ((u - c) / half) ** 2)) / 2) * 2);
}
/** pomost w punkcie, z wysokością w tym miejscu pod [4]; null – brak */
export function deckIn(decks: readonly Deck[] | undefined, u: number, v: number): Deck | null {
  for (const d of decks ?? []) if (u >= d[0] && u < d[1] && v >= d[2] && v < d[3]) return isArched(d) ? [d[0], d[1], d[2], d[3], deckH(d, u), ...d.slice(5)] : d;
  return null;
}
