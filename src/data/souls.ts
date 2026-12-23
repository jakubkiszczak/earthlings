// Dusze potworów: z którego potwora, jaki bonus. Liczby (szansa, sloty, opłata) w balance.ts → souls.
import type { AttrId } from '../logic/character';
import type { MobKind } from '../logic/combat';

export interface SoulBonus { attrs?: Partial<Record<AttrId, number>>; /** obrażenia od trucizny przy każdym ataku bronią */ poisonDmg?: number; /** odporność na truciznę (punkty procentowe) */ poisonRes?: number }
export interface SoulDef {
  /** identyfikator przedmiotu (materiał w plecaku) */
  id: string; mob: MobKind; name: string; color: [string, string, string];
  /** bonus zależnie od miejsca: broń albo reszta wyposażenia */
  weapon: SoulBonus; gear: SoulBonus;
}
const same = (b: SoulBonus) => ({ weapon: b, gear: b });
/** kolory ikony: jasny, główny, ciemny */
export const SOULS: SoulDef[] = [
  { id: 'soul_wolf', mob: 'wolf', name: 'Wolf Soul', color: ['#e8f0ff', '#8fb0d8', '#4a6690'], ...same({ attrs: { agi: 2 } }) },
  { id: 'soul_skeleton', mob: 'skeleton', name: 'Skeleton Soul', color: ['#ffffff', '#d8d0b8', '#8a8068'], ...same({ attrs: { vit: 2 } }) },
  { id: 'soul_zombie', mob: 'zombie', name: 'Zombie Soul', color: ['#e4ffd0', '#7fb85a', '#3f6a30'], ...same({ poisonRes: 10 }) },
  { id: 'soul_vampire', mob: 'vampire', name: 'Vampire Soul', color: ['#ffd8dc', '#d0344a', '#701828'], ...same({ attrs: { vit: 5 } }) },
  { id: 'soul_bandit', mob: 'bandit', name: 'Bandit Soul', color: ['#fff4c0', '#e0a83a', '#8a5a1a'], ...same({ attrs: { luc: 2 } }) },
  { id: 'soul_scorpion', mob: 'scorpion', name: 'Scorpion Soul', color: ['#f0d8ff', '#a45ad8', '#5a2a80'], weapon: { poisonDmg: 10 }, gear: { poisonRes: 10 } },
];
export const SOUL_BY_ID: Record<string, SoulDef> = Object.fromEntries(SOULS.map((s) => [s.id, s]));
export const isSoul = (id: string) => Object.hasOwn(SOUL_BY_ID, id);

/** Przedmiot z duszami to dalej jeden napis: `sword3+soul_vampire+soul_wolf` (dusze posortowane). */
export const baseId = (id: string) => { const i = id.indexOf('+'); return i < 0 ? id : id.slice(0, i); };
export const soulsIn = (id: string) => id.split('+').slice(1);
export const withSouls = (base: string, souls: string[]) => [base, ...[...souls].sort()].join('+');
