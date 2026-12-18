// Drzewko umiejętności (nie rzemieślniczych) – PRZYKŁADOWY układ do podglądu okna (N). Docelowe umiejętności każdej klasy
// przyjdą z arkusza autora: wystarczy podmienić listy w SKILL_TREES (kolumna 0–4, próg poziomu, zależności).

import type { ClassId } from '../logic/character';

export interface TreeNode {
  id: string;
  /** nazwa i opis (puste – „wkrótce”) */
  name?: string; desc?: string;
  /** ikona z assets/art/ui/hud/skills (brak – puste miejsce) */
  icon?: string;
  /** wymagany poziom postaci – jeden z TIER_LEVELS (wiersz drzewka) */
  level: number;
  /** kolumna 0–6 (co pół miejsca: 0, 0.5, 1…) */
  col: number;
  /** umiejętności, które trzeba mieć wcześniej */
  needs: string[];
}

/** progi poziomów – wiersze od góry */
export const TIER_LEVELS = [2, 5, 10, 15, 20] as const;
export const TREE_COLS = 6;

/** układ z krótkiego zapisu: [id, próg, kolumna, zależności…] */
const tree = (rows: [string, number, number, ...string[]][]): TreeNode[] => rows.map(([id, level, col, ...needs]) => ({ id, level, col, needs }));

export const SKILL_TREES: Record<ClassId, TreeNode[]> = {
  warrior: tree([
    ['a1', 2, 1], ['b1', 2, 3], ['c1', 2, 5],
    ['a2', 5, 0.5, 'a1'], ['a3', 5, 1.5, 'a1'], ['b2', 5, 3, 'b1'], ['c2', 5, 5, 'c1'],
    ['a4', 10, 1, 'a2', 'a3'], ['b3', 10, 2.5, 'b2'], ['b4', 10, 3.5, 'b2'], ['c3', 10, 5, 'c2'],
    ['a5', 15, 1, 'a4'], ['b5', 15, 3, 'b3', 'b4'], ['c4', 15, 5, 'c3'],
    ['a6', 20, 2, 'a5', 'b5'], ['c5', 20, 4, 'b5', 'c4'],
  ]),
  hunter: tree([
    ['a1', 2, 1], ['b1', 2, 4],
    ['a2', 5, 0, 'a1'], ['a3', 5, 1, 'a1'], ['a4', 5, 2, 'a1'], ['b2', 5, 3.5, 'b1'], ['b3', 5, 4.5, 'b1'],
    ['a5', 10, 0, 'a2'], ['a6', 10, 1.5, 'a3', 'a4'], ['b4', 10, 3.5, 'b2'], ['b5', 10, 5, 'b3'],
    ['a7', 15, 1, 'a5', 'a6'], ['b6', 15, 4, 'b4', 'b5'],
    ['a8', 20, 2.5, 'a7', 'b6'],
  ]),
  wizard: tree([
    ['a1', 2, 0.5], ['b1', 2, 3], ['c1', 2, 5.5],
    ['a2', 5, 0.5, 'a1'], ['b2', 5, 2.5, 'b1'], ['b3', 5, 3.5, 'b1'], ['c2', 5, 5.5, 'c1'],
    ['a3', 10, 0, 'a2'], ['a4', 10, 1, 'a2'], ['b4', 10, 3, 'b2', 'b3'], ['c3', 10, 5, 'c2'], ['c4', 10, 6, 'c2'],
    ['a5', 15, 0.5, 'a3', 'a4'], ['b5', 15, 3, 'b4'], ['c5', 15, 5.5, 'c3', 'c4'],
    ['a6', 20, 0.5, 'a5'], ['b6', 20, 3, 'b5'], ['c6', 20, 5.5, 'c5'],
  ]),
  healer: tree([
    ['a1', 2, 1.5], ['b1', 2, 4.5],
    ['a2', 5, 1, 'a1'], ['a3', 5, 2, 'a1'], ['b2', 5, 4, 'b1'], ['b3', 5, 5, 'b1'],
    ['a4', 10, 1, 'a2'], ['m1', 10, 3, 'a3', 'b2'], ['b4', 10, 5, 'b3'],
    ['a5', 15, 1, 'a4'], ['m2', 15, 3, 'm1'], ['b5', 15, 5, 'b4'],
    ['m3', 20, 3, 'm2'],
  ]),
};
