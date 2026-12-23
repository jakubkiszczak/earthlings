// Drzewko umiejętności: rangi, punkty, nauka i odcinki linii zależności. Czysta logika (dane: src/data/skills.ts).
import { BALANCE } from '../data/balance';
import { BRANCHES, PASSIVES, TIER_LEVELS, treeOf, type NodeId, type TreeNode } from '../data/skills';
import type { ClassId, Race } from './character';

/** poznane rangi (brak – nieznana) */
export type Ranks = Partial<Record<NodeId, number>>;
export interface SkillState { ranks: Ranks; points: number }
export const MAX_RANK = BALANCE.maxRank;
export const rankOf = (r: Ranks, id: NodeId) => r[id] ?? 0;
/** rangi ponad pierwszą (premia = liczba × premia za rangę) */
export const extraRanks = (r: Ranks, id: NodeId) => Math.max(0, rankOf(r, id) - 1);

/** nowa postać: umiejętność startowa na randze 1, punkty za poziomy ponad pierwszy */
export function startSkills(cls: ClassId, race: Race, level = 1): SkillState {
  const ranks: Ranks = {};
  for (const n of treeOf(cls, race)) if (n.start) ranks[n.id] = 1;
  return { ranks, points: (level - 1) * BALANCE.skillPointsPerLevel };
}
/** umiejętności, które klasy miały przed drzewkiem – dawne postacie zachowują je na randze 1 */
const LEGACY: NodeId[] = ['power', 'knockdown', 'parry', 'rotatoro', 'double', 'push', 'firebolt', 'shield', 'quake', 'heal', 'bless'];

/** stan z zapisu: nieznane umiejętności i złe liczby znikają, startowa zawsze jest; zapis sprzed drzewka → dawne umiejętności
 *  na randze 1 i komplet punktów za poziomy */
export function sanitizeSkills(raw: unknown, cls: ClassId, race: Race, level: number): SkillState {
  const st = startSkills(cls, race, level), tree = treeOf(cls, race);
  if (!raw || typeof raw !== 'object') {
    for (const n of tree) if (LEGACY.includes(n.id)) st.ranks[n.id] = 1;
    return st;
  }
  const o = raw as { ranks?: Record<string, unknown>; points?: unknown };
  for (const n of tree) {
    const v = o.ranks?.[n.id];
    if (!n.soon && Number.isInteger(v) && (v as number) > 0) st.ranks[n.id] = Math.min(MAX_RANK, v as number);
  }
  st.points = Number.isInteger(o.points) && (o.points as number) >= 0 ? Math.min(o.points as number, BALANCE.maxLevel * BALANCE.skillPointsPerLevel) : 0;
  return st;
}

/** learned – poznana, open – do nauki (poziom i zależności), locked – jeszcze nie */
export type NodeState = 'learned' | 'open' | 'locked';
const unlocked = (n: TreeNode, level: number, r: Ranks) => !n.soon && level >= n.level && n.needs.every((k) => rankOf(r, k.id) >= k.rank);
export function nodeState(n: TreeNode, level: number, r: Ranks): NodeState {
  return rankOf(r, n.id) > 0 ? 'learned' : unlocked(n, level, r) ? 'open' : 'locked';
}
export const canLearn = (n: TreeNode, level: number, s: SkillState) => s.points > 0 && rankOf(s.ranks, n.id) < MAX_RANK && unlocked(n, level, s.ranks);

/** wydanie punktu na umiejętność (nauka albo następna ranga); zwraca, czy się udało */
export function learn(id: NodeId, level: number, s: SkillState, cls: ClassId, race: Race): boolean {
  const n = treeOf(cls, race).find((x) => x.id === id);
  if (!n || !canLearn(n, level, s)) return false;
  s.ranks[id] = rankOf(s.ranks, id) + 1;
  s.points--;
  return true;
}

/** błędy układu (puste – poprawny): miejsce spoza siatki, zajęte, nieznana zależność albo nie z wyższego wiersza, zła ranga */
export function treeErrors(tree: TreeNode[]): string[] {
  const out: string[] = [], by = new Map(tree.map((n) => [n.id, n]));
  if (by.size !== tree.length) out.push('duplicate id');
  // drzewko puste (nowa klasa bez umiejętności) albo z samą pasywną – poprawne; inaczej dokładnie jedna umiejętność startowa
  if (tree.some((n) => !(PASSIVES as readonly string[]).includes(n.id)) && tree.filter((n) => n.start).length !== 1) out.push('one start skill expected');
  for (const n of tree) {
    if (!(n.row in TIER_LEVELS) || n.branch < 0 || n.branch >= BRANCHES) out.push(`${n.id}: outside the grid`);
    for (const k of n.needs) {
      const p = by.get(k.id);
      if (!p) out.push(`${n.id}: unknown ${k.id}`); else if (p.row >= n.row) out.push(`${n.id}: ${k.id} is not above`);
      if (k.rank < 1 || k.rank > MAX_RANK) out.push(`${n.id}: rank ${k.rank}`);
    }
    for (const m of tree) if (m !== n && m.row === n.row && m.branch === n.branch && m.place === n.place) out.push(`${n.id}: overlaps ${m.id}`);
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
