// Odkrywanie mapy świata (M) chodzeniem: komórka świata dzieli się na 8×8 pól po 160 tekseli, pole odsłania się, gdy postać podejdzie.
// Zapis: quests.map = { "cx,cy": 16 znaków szesnastkowych (64 pola) }. Czysta logika.
export const CHIP = 160;
const N = 8, C = CHIP * N;
export type Explored = Map<string, Uint8Array>;

export function exploredFromSave(q: unknown): Explored {
  const out: Explored = new Map(), o = q && typeof q === 'object' ? (q as Record<string, unknown>).map : null;
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o).slice(0, 120)) {
    if (/^-?\d{1,2},-?\d{1,2}$/.test(k) && typeof v === 'string' && /^[0-9a-f]{16}$/.test(v)) out.set(k, Uint8Array.from({ length: N }, (_, i) => parseInt(v.slice(i * 2, i * 2 + 2), 16)));
  }
  return out;
}
export const exploredToSave = (e: Explored): Record<string, string> =>
  Object.fromEntries([...e].map(([k, a]) => [k, [...a].map((b) => b.toString(16).padStart(2, '0')).join('')]));

/** pole o numerach globalnych (i, j) */
export function chipSeen(e: Explored, i: number, j: number): boolean {
  const cx = Math.floor(i / N), cy = Math.floor(j / N), a = e.get(`${cx},${cy}`);
  return !!a && ((a[j - cy * N] >> (i - cx * N)) & 1) === 1;
}
export const seenAt = (e: Explored, g: readonly [number, number]) => chipSeen(e, Math.floor(g[0] / CHIP), Math.floor(g[1] / CHIP));
/** ile pól komórki odkryto (0–64) */
export const seenInCell = (e: Explored, cx: number, cy: number) => [...(e.get(`${cx},${cy}`) ?? [])].reduce((s, b) => { for (; b; b &= b - 1) s++; return s; }, 0);

/** odsłonięcie okolicy; true – przybyło pole */
export function reveal(e: Explored, gu: number, gv: number, r: number): boolean {
  let more = false;
  for (let j = Math.floor((gv - r) / CHIP); j <= Math.floor((gv + r) / CHIP); j++) for (let i = Math.floor((gu - r) / CHIP); i <= Math.floor((gu + r) / CHIP); i++) {
    if (Math.hypot((i + 0.5) * CHIP - gu, (j + 0.5) * CHIP - gv) > r || chipSeen(e, i, j)) continue;
    const cx = Math.floor(i / N), cy = Math.floor(j / N), k = `${cx},${cy}`;
    let a = e.get(k);
    if (!a) e.set(k, (a = new Uint8Array(N)));
    a[j - cy * N] |= 1 << (i - cx * N);
    more = true;
  }
  return more;
}
export const CELL_SIZE = C;
