// Drzewko umiejętności: stan węzłów i odcinki linii zależności. Czysta logika (dane: src/data/skilltree.ts).
import type { TreeNode } from '../data/skilltree';

/** learned – opanowana, open – próg poziomu i zależności spełnione, locked – jeszcze nie */
export type NodeState = 'learned' | 'open' | 'locked';

export function nodeState(n: TreeNode, level: number, learned: ReadonlySet<string>): NodeState {
  if (learned.has(n.id)) return 'learned';
  return level >= n.level && n.needs.every((k) => learned.has(k)) ? 'open' : 'locked';
}

/** błędy układu (puste – poprawny): próg spoza listy, nieznana zależność albo z tego samego / wyższego progu, zajęte miejsce */
export function treeErrors(tree: TreeNode[], tiers: readonly number[]): string[] {
  const out: string[] = [], by = new Map(tree.map((n) => [n.id, n]));
  if (by.size !== tree.length) out.push('duplicate id');
  for (const n of tree) {
    if (!tiers.includes(n.level)) out.push(`${n.id}: level ${n.level}`);
    for (const k of n.needs) { const p = by.get(k); if (!p) out.push(`${n.id}: unknown ${k}`); else if (p.level >= n.level) out.push(`${n.id}: ${k} is not above`); }
    for (const m of tree) if (m !== n && m.level === n.level && Math.abs(m.col - n.col) < 1) out.push(`${n.id}: overlaps ${m.id}`);
  }
  return out;
}

/** linia łamana od spodu rodzica (x0, y0) do góry dziecka (x1, y1): pion – poziom w połowie – pion; prostokąty [x, y, w, h] grubości t */
export function elbow(x0: number, y0: number, x1: number, y1: number, t = 3): [number, number, number, number][] {
  const h = Math.floor(t / 2), my = Math.round((y0 + y1) / 2);
  if (x0 === x1) return [[x0 - h, y0, t, y1 - y0]];
  const l = Math.min(x0, x1), r = Math.max(x0, x1);
  return [[x0 - h, y0, t, my - y0], [l - h, my - h, r - l + t, t], [x1 - h, my, t, y1 - my]];
}
