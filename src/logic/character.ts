// Postać: rasy, klasy, atrybuty i wartości pochodne (wg docs/PLAN_PROTOTYPU.md). Czysta logika, bez grafiki.
import { BALANCE } from '../data/balance';

export type Race = 'human' | 'elf' | 'dwarf';
export type ClassId = 'warrior' | 'hunter' | 'wizard' | 'healer';
/** kolor włosów i brody (palety z assets/art/sprites/appearance/palettes.json) */
export type HairColor = 'brown' | 'black' | 'blond' | 'red' | 'platinum' | 'gray';
/** kolor skóry z grafik paczki: tony ciała człowieka albo elfa */
export type Skin = 'warm' | 'fair';
export type AttrId = 'str' | 'dex' | 'vit' | 'ene' | 'luc';

/** atrybuty; luc – Szczęście (rzadkie przedmioty, trafienia krytyczne, w przyszłości crafting i zadania / rozmowy z NPC) */
export interface Attributes { str: number; dex: number; vit: number; ene: number; luc: number }
export type Gender = 'male' | 'female';
/** wygląd postaci gracza (paper doll, items.json → appearance); hair i beard to nazwy fryzury i brody */
export interface Look { gender: Gender; skin: Skin; hair: string; hairColor: HairColor; beard: string; beardColor: HairColor }

export const RACES: Record<Race, { name: string; bonus: Partial<Attributes> }> = {
  human: { name: 'Human', bonus: { str: 2, vit: 2 } },
  elf: { name: 'Elf', bonus: { dex: 2, ene: 2 } },
  dwarf: { name: 'Dwarf', bonus: { str: 1, vit: 3 } },
};

/** klasy dostępne dla rasy (krasnolud: wojownik, czarodziej, uzdrowiciel) */
export const RACE_CLASSES: Record<Race, ClassId[]> = {
  human: ['warrior', 'hunter', 'wizard', 'healer'],
  elf: ['warrior', 'hunter', 'wizard', 'healer'],
  dwarf: ['warrior', 'wizard', 'healer'],
};
export const classAllowed = (race: Race, cls: ClassId) => RACE_CLASSES[race].includes(cls);

export const CLASSES: Record<ClassId, { name: string; base: Attributes }> = {
  warrior: { name: 'Warrior', base: { str: 20, dex: 10, vit: 20, ene: 10, luc: 5 } },
  hunter: { name: 'Hunter', base: { str: 10, dex: 20, vit: 15, ene: 15, luc: 5 } },
  wizard: { name: 'Wizard', base: { str: 10, dex: 10, vit: 15, ene: 25, luc: 5 } },
  healer: { name: 'Healer', base: { str: 15, dex: 10, vit: 20, ene: 20, luc: 5 } },
};

export const ATTRS: { id: AttrId; name: string; hint: string }[] = [
  { id: 'str', name: 'Strength', hint: 'melee damage' },
  { id: 'dex', name: 'Dexterity', hint: 'bow damage, dodge' },
  { id: 'vit', name: 'Vitality', hint: 'health points' },
  { id: 'ene', name: 'Intelligence', hint: 'mana, its regeneration and spell damage' },
  { id: 'luc', name: 'Luck', hint: 'rare items, critical hits, crafting, quests' },
];

export const GENDERS: { id: Gender; name: string }[] = [{ id: 'male', name: 'Male' }, { id: 'female', name: 'Female' }];
export const SKINS: { id: Skin; name: string; swatch: string }[] = [
  { id: 'warm', name: 'Tanned', swatch: '#da945c' }, { id: 'fair', name: 'Fair', swatch: '#f6d4aa' },
];
/** fryzury z paczki (kolejność i nazwy plików jak w items.json → appearance.hair_styles) */
export const HAIR_STYLES: Record<Gender, { id: string; name: string }[]> = {
  male: [{ id: 'short', name: 'Short' }, { id: 'buzz', name: 'Buzz cut' }, { id: 'long', name: 'Long' }, { id: 'ponytail', name: 'Ponytail' }],
  female: [{ id: 'long', name: 'Long' }, { id: 'ponytail', name: 'Ponytail' }, { id: 'bob', name: 'Bob' }, { id: 'bun', name: 'Bun' }],
};
export const HAIR_COLORS: { id: HairColor; name: string; swatch: string }[] = [
  { id: 'brown', name: 'Brown', swatch: '#a5532a' }, { id: 'black', name: 'Black', swatch: '#444254' },
  { id: 'blond', name: 'Blond', swatch: '#deb460' }, { id: 'red', name: 'Red', swatch: '#c65a28' },
  { id: 'platinum', name: 'Platinum', swatch: '#d4ceb6' }, { id: 'gray', name: 'Grey', swatch: '#a2a2a8' },
];
/** brody (tylko człowiek-mężczyzna) */
export const BEARDS: { id: string; name: string }[] = [
  { id: 'none', name: 'No beard' }, { id: 'stubble', name: 'Stubble' }, { id: 'medium', name: 'Medium' },
  { id: 'long', name: 'Long beard' }, { id: 'mustache', name: 'Moustache' },
];

/** punkty do rozdzielenia przy tworzeniu postaci */
export const START_POINTS = BALANCE.startPoints;
/** punkty za każdy awans */
export const POINTS_PER_LEVEL = BALANCE.pointsPerLevel;
export const MAX_LEVEL = BALANCE.maxLevel;
/** exp potrzebny na awans z poziomu n na n+1 (indeks = n) */
export const EXP_TO_NEXT: readonly number[] = BALANCE.expToNext;

/** atrybuty bazowe: klasa + bonus rasy (bez rozdzielonych punktów) */
export function baseAttributes(race: Race, cls: ClassId): Attributes {
  const b = CLASSES[cls].base, r = RACES[race].bonus;
  return { str: b.str + (r.str ?? 0), dex: b.dex + (r.dex ?? 0), vit: b.vit + (r.vit ?? 0), ene: b.ene + (r.ene ?? 0), luc: b.luc + (r.luc ?? 0) };
}

export const addAttrs = (a: Attributes, b: Attributes): Attributes =>
  ({ str: a.str + b.str, dex: a.dex + b.dex, vit: a.vit + b.vit, ene: a.ene + b.ene, luc: a.luc + b.luc });

export const sumAttrs = (a: Attributes) => a.str + a.dex + a.vit + a.ene + a.luc;

export interface Derived { hp: number; mana: number; manaRegen: number; dodge: number }

/** wartości pochodne z atrybutów (formuły z planu) */
export function derived(a: Attributes): Derived {
  return {
    hp: 100 + 10 * a.vit,
    mana: 20 + 5 * a.ene,
    manaRegen: 1 + a.ene / 20,
    dodge: Math.min(25, a.dex * 0.5),
  };
}

/** czy rozdział punktów jest poprawny: nieujemne, suma ≤ dostępne */
export function validAllocation(alloc: Attributes, available: number): boolean {
  const v = [alloc.str, alloc.dex, alloc.vit, alloc.ene, alloc.luc];
  return v.every((x) => Number.isInteger(x) && x >= 0) && sumAttrs(alloc) <= available;
}

/** nazwa: 3–16 znaków, litery (także polskie), cyfry i pojedyncze spacje; zwraca błąd albo null */
export function nameError(name: string, taken: string[] = []): string | null {
  const n = name.trim();
  if (n.length < 3) return 'The name must be at least 3 characters long.';
  if (n.length > 16) return 'The name can be at most 16 characters long.';
  if (!/^[\p{L}\d]+( [\p{L}\d]+)*$/u.test(n)) return 'Only letters, digits and single spaces are allowed.';
  if (taken.some((t) => t.toLowerCase() === n.toLowerCase())) return 'You already have a character with this name.';
  return null;
}

const OLD_COLOR: Record<string, HairColor> = { black: 'black', white: 'platinum', blond: 'blond', brown: 'brown', bald: 'brown' };
const OLD_BEARD: Record<string, string> = { short: 'medium', long: 'long', mustache: 'mustache', none: 'none' };
export const canHaveBeard = (race: Race, gender: Gender) => race !== 'elf' && gender === 'male';
export const defaultLook = (race: Race, gender: Gender = 'male'): Look =>
  ({ gender, skin: race === 'elf' ? 'fair' : 'warm', hair: HAIR_STYLES[gender][0].id, hairColor: 'brown', beard: race === 'dwarf' && gender === 'male' ? 'long' : 'none', beardColor: 'brown' });

/** wygląd zgodny z rasą i płcią: elfy i kobiety bez brody, fryzura z listy danej płci; zapis w starym formacie
 *  (kolor włosów w polu hair, budowa ciała) zamieniany na nowy */
export function normalizeLook(race: Race, look0: Partial<Look> | object): Look {
  const look = look0 as Partial<Look> & Record<string, unknown>;
  const gender: Gender = look.gender === 'female' ? 'female' : 'male';
  const d = defaultLook(race, gender);
  const isColor = (c: unknown): c is HairColor => HAIR_COLORS.some((h) => h.id === c);
  const old = !('hairColor' in look) && typeof look.hair === 'string' && look.hair in OLD_COLOR;
  const hairColor = old ? OLD_COLOR[look.hair as string] : isColor(look.hairColor) ? look.hairColor : d.hairColor;
  const hair = !old && HAIR_STYLES[gender].some((h) => h.id === look.hair) ? (look.hair as string) : d.hair;
  const beardId = old ? OLD_BEARD[look.beard as string] ?? 'none' : (look.beard as string);
  const beard = canHaveBeard(race, gender) && BEARDS.some((b) => b.id === beardId) ? beardId : 'none';
  const skin: Skin = look.skin === 'warm' || look.skin === 'fair' ? look.skin : d.skin;
  return { gender, skin, hair, hairColor, beard, beardColor: isColor(look.beardColor) ? look.beardColor : hairColor };
}
