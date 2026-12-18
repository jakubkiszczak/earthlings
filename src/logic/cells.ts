// Siatka komórek świata (5×5, komórki −1…3; Stilden 1,1): przejścia przez krawędzie. Czysta logika, bez grafiki.

export interface CellStep { dx: number; dy: number }

/**
 * Czy punkt (u, v) w lokalnych współrzędnych komórki wyszedł poza nią, i w którą stronę.
 * Zwraca przesunięcie do sąsiada (dx, dy ∈ {-1, 0, 1}) albo null, gdy punkt jest w komórce
 * lub sąsiad leżałby poza światem.
 */
export function cellStep(cx: number, cy: number, u: number, v: number, size: number, grid: number,
  exists?: (cx: number, cy: number) => boolean): CellStep | null {
  const dx = u < 0 ? -1 : u >= size ? 1 : 0;
  const dy = v < 0 ? -1 : v >= size ? 1 : 0;
  if (!dx && !dy) return null;
  const nx = cx + dx, ny = cy + dy;
  // świat podaje, które komórki istnieją (exists); bez tego – kwadrat 0…grid−1
  if (exists ? !exists(nx, ny) : nx < 0 || ny < 0 || nx >= grid || ny >= grid) return null;
  return { dx, dy };
}

/** Przeliczenie lokalnych współrzędnych na komórkę sąsiada. */
export function toNeighbor(u: number, v: number, step: CellStep, size: number): [number, number] {
  return [u - step.dx * size, v - step.dy * size];
}

/** Pozycja na minimapie: globalne (0..grid) z komórki i lokalnych współrzędnych. */
export function globalPos(cx: number, cy: number, u: number, v: number, size: number): [number, number] {
  return [cx + u / size, cy + v / size];
}

/** Powiększenie mapy (3×3 → 5×5): krainy odsunęły się od miasta o jedną komórkę. Numer komórki ze starego zapisu → nowy. */
export function movedCell(c: number): number {
  return c < 1 ? c - 1 : c > 1 ? c + 1 : c;
}

/** wersja układu komórek w zapisie postaci (`map`): 2 – mapa 5×5, 3 – drugi rząd morza (Fog Bank przesunięty z 1,4 na 1,5) */
export const MAP_VERSION = 3;
/** komórka ze starego zapisu → bieżący układ (wnętrza, cx ≥ 100, bez zmian) */
export function migrateCell(cx: number, cy: number, map: number | undefined): [number, number] {
  if (cx >= 100) return [cx, cy];
  if (!map) [cx, cy] = [movedCell(cx), movedCell(cy)];
  if ((map ?? 0) < 3 && cx === 1 && cy === 4) cy = 5;
  return [cx, cy];
}

/** margines (teksele) od końca morza, przy którym łódź wpływa w mgłę i przepływa na drugą stronę */
export const FOG_CROSS = 56;
/**
 * Przeprawa przez mgłę: z otwartego morza (gv przy `seaEnd`) do Fog Bank i z jego północnego skraju z powrotem.
 * Zwraca cel (komórka i lokalne u, v) albo null.
 */
export function fogCrossing(cx: number, cy: number, u: number, v: number, size: number, seaEnd: number, bank: { cx: number; cy: number }): { cx: number; cy: number; u: number; v: number } | null {
  const pad = 180, clampU = (x: number) => Math.min(size - pad, Math.max(pad, x));
  if (cx === bank.cx && cy === bank.cy) return v < FOG_CROSS ? { cx: bank.cx, cy: Math.floor((seaEnd - 1) / size), u: clampU(u), v: seaEnd - Math.floor((seaEnd - 1) / size) * size - FOG_CROSS - 70 } : null;
  return cy * size + v > seaEnd - FOG_CROSS ? { cx: bank.cx, cy: bank.cy, u: clampU((cx - bank.cx) * size + u), v: FOG_CROSS + 70 } : null;
}
