// Zwój powrotu do miasta: otwiera się BALANCE.townScroll.time s (przerywa ruch, akcja i utrata zdrowia), potem przenosi do
// najbliższego miasta. Czysta logika – na razie jest jedno miasto (Stilden), kolejne wystarczy dopisać do listy.
export interface Town { name: string; /** punkt odniesienia do odległości (globalne teksele) */ g: [number, number]; /** miejsce pojawienia się */ at: { cx: number; cy: number; u: number; v: number } }

export function nearestTown(towns: Town[], from: [number, number]): Town | null {
  let best: Town | null = null, bd = Infinity;
  for (const t of towns) { const d = Math.hypot(t.g[0] - from[0], t.g[1] - from[1]); if (d < bd) { bd = d; best = t; } }
  return best;
}
