// Postać: rasy, klasy, atrybuty i wartości pochodne (wg docs/PLAN_PROTOTYPU.md). Czysta logika, bez grafiki.
import { BALANCE } from '../data/balance';

export type Race = 'human' | 'elf' | 'dwarf' | 'minotaur';
export type ClassId = 'warrior' | 'hunter' | 'wizard' | 'healer';
/** kolor włosów i brody: 6 palet z assets/art/sprites/appearance/palettes.json + 24 liczone kodem (paperdoll EXTRA_COLORS) */
export type HairColor = string;
/** kolor skóry: tony ciała człowieka (warm), elfa (fair) albo ciemne (dark – zamiana tonów kodem) */
export type Skin = 'warm' | 'fair' | 'dark';
export type AttrId = 'str' | 'dex' | 'agi' | 'vit' | 'ene' | 'luc';

/** atrybuty; luc – Szczęście (rzadkie przedmioty, trafienia krytyczne, w przyszłości crafting i zadania / rozmowy z NPC) */
export interface Attributes { str: number; dex: number; agi: number; vit: number; ene: number; luc: number }
export type Gender = 'male' | 'female';
/** wygląd postaci gracza (paper doll, items.json → appearance); hair i beard to nazwy fryzury i brody */
export interface Look {
  gender: Gender; skin: Skin; hair: string; hairColor: HairColor; beard: string; beardColor: HairColor;
  /** minotaur: kolor sierści (FURS), rodzaj rogów (HORNS), kolor oczu (MINO_EYES), przepaska na biodrach (LOINS), blizny (SCARS) */
  fur?: string; horns?: string; eyes?: string; loin?: string; scar?: string;
}

export const RACES: Record<Race, { name: string; bonus: Partial<Attributes> }> = {
  human: { name: 'Human', bonus: { str: 2, vit: 2 } },
  elf: { name: 'Elf', bonus: { dex: 2, ene: 2 } },
  dwarf: { name: 'Dwarf', bonus: { str: 1, vit: 3 } },
  minotaur: { name: 'Minotaur', bonus: { str: 3, vit: 2 } },
};

/** klasy dostępne dla rasy (krasnolud: wojownik, czarodziej, uzdrowiciel) */
export const RACE_CLASSES: Record<Race, ClassId[]> = {
  human: ['warrior', 'hunter', 'wizard', 'healer'],
  elf: ['warrior', 'hunter', 'wizard', 'healer'],
  dwarf: ['warrior', 'wizard', 'healer'],
  minotaur: ['warrior', 'hunter'],
};
/** klasy zapowiedziane (w kreatorze widoczne, ale jeszcze niedostępne) */
export const UPCOMING_CLASSES: Partial<Record<Race, string[]>> = { minotaur: ['Druid', 'Shaman'] };
/** minotaur: kolory sierści i rodzaje rogów (arkusze i nakładki rogów – src/chars/minotaur.ts) */
export const FURS: { id: string; name: string; swatch: string }[] = [
  { id: 'brown', name: 'Brown', swatch: '#98603e' }, { id: 'black', name: 'Black', swatch: '#3a3238' }, { id: 'white', name: 'White', swatch: '#f0ece2' },
  { id: 'spotted', name: 'Spotted', swatch: 'linear-gradient(135deg,#f0ece2 0 45%,#2a2428 45% 70%,#f0ece2 70%)' }, { id: 'grey', name: 'Grey', swatch: '#8e8c94' },
];
export const HORNS: { id: string; name: string }[] = [
  { id: 'both', name: 'Both horns' }, { id: 'broken', name: 'One horn broken' }, { id: 'straight', name: 'Straight' }, { id: 'curved', name: 'Curved' },
  { id: 'up', name: 'Pointing up' }, { id: 'down', name: 'Pointing down' }, { id: 'filed', name: 'Filed down' },
];
/** minotaur: kolor oczu – tęczówka i jej cień (domyślnie samiec czerwone, samica różowe – jak w generatorze) */
export const MINO_EYES: { id: string; name: string; swatch: string; iris: [number, number, number]; dark: [number, number, number] }[] = [
  { id: 'red', name: 'Red', swatch: '#d62822', iris: [214, 40, 34], dark: [120, 18, 20] },
  { id: 'pink', name: 'Pink', swatch: '#ee70b0', iris: [238, 112, 176], dark: [170, 60, 124] },
  { id: 'amber', name: 'Amber', swatch: '#f0a020', iris: [240, 160, 32], dark: [150, 84, 16] },
  { id: 'green', name: 'Green', swatch: '#4ac04a', iris: [74, 192, 74], dark: [26, 104, 40] },
  { id: 'blue', name: 'Blue', swatch: '#3a9ae8', iris: [58, 154, 232], dark: [24, 72, 150] },
  { id: 'violet', name: 'Violet', swatch: '#a05ae8', iris: [160, 90, 232], dark: [84, 40, 140] },
];
/** minotaur: przepaska na biodrach (u samicy też opaska na piersi) – kolor własny, póki nie ma lepszych spodni */
export const LOINS: { id: string; name: string; swatch: string }[] = [
  { id: 'red', name: 'Red', swatch: '#c8423a' }, { id: 'linen', name: 'Linen', swatch: '#c4b088' }, { id: 'blue', name: 'Blue', swatch: '#3a5ab0' },
  { id: 'green', name: 'Green', swatch: '#3a7a3e' }, { id: 'black', name: 'Black', swatch: '#36302e' }, { id: 'purple', name: 'Purple', swatch: '#8a46b8' },
];
/** minotaur: blizny – 5 rodzajów (nakładki scars_<id>_*.png z tools/minotaur/build_game.py) */
export const SCARS: { id: string; name: string }[] = [
  { id: 'none', name: 'No scars' }, { id: 'chest', name: 'Claw marks' }, { id: 'eye', name: 'Across the eye' },
  { id: 'cheek', name: 'Cheek slashes' }, { id: 'shoulder', name: 'Shoulder cuts' }, { id: 'cross', name: 'Cross on the chest' },
];
export const classAllowed = (race: Race, cls: ClassId) => RACE_CLASSES[race].includes(cls);

export const CLASSES: Record<ClassId, { name: string; base: Attributes }> = {
  warrior: { name: 'Warrior', base: { str: 20, dex: 10, agi: 10, vit: 20, ene: 10, luc: 5 } },
  hunter: { name: 'Hunter', base: { str: 10, dex: 20, agi: 20, vit: 15, ene: 15, luc: 5 } },
  wizard: { name: 'Wizard', base: { str: 10, dex: 10, agi: 10, vit: 15, ene: 25, luc: 5 } },
  healer: { name: 'Healer', base: { str: 15, dex: 10, agi: 10, vit: 20, ene: 20, luc: 5 } },
};

export const ATTRS: { id: AttrId; name: string; hint: string }[] = [
  { id: 'str', name: 'Strength', hint: 'melee damage' },
  { id: 'dex', name: 'Dexterity', hint: 'bow damage, hit chance, casting speed' },
  { id: 'agi', name: 'Agility', hint: 'attack speed, dodge' },
  { id: 'vit', name: 'Vitality', hint: 'health points' },
  { id: 'ene', name: 'Intelligence', hint: 'mana, its regeneration and spell damage' },
  { id: 'luc', name: 'Luck', hint: 'rare items, critical hits, crafting, quests' },
];

/** nazwy atrybutów w grze */
export const ATTR_NAMES = Object.fromEntries(ATTRS.map((a) => [a.id, a.name])) as Record<AttrId, string>;

export const GENDERS: { id: Gender; name: string }[] = [{ id: 'male', name: 'Male' }, { id: 'female', name: 'Female' }];
export const SKINS: { id: Skin; name: string; swatch: string }[] = [
  { id: 'warm', name: 'Tanned', swatch: '#da945c' }, { id: 'fair', name: 'Fair', swatch: '#f6d4aa' }, { id: 'dark', name: 'Dark', swatch: '#6a3e24' },
];
/** fryzury: 4 z paczki na płeć (items.json → appearance.hair_styles), łysa i odmiany „<baza>:<odmiana>” (paperdoll modHair) – po 30 */
const BASE_HAIR: Record<Gender, [string, string][]> = {
  male: [['short', 'Short'], ['buzz', 'Buzz cut'], ['long', 'Long'], ['ponytail', 'Ponytail']],
  female: [['long', 'Long'], ['ponytail', 'Ponytail'], ['bob', 'Bob'], ['bun', 'Bun']],
};
const MOD_NAME: Record<string, (b: string) => string> = {
  curly: (b) => `Curly ${b.toLowerCase()}`, spiky: (b) => `Spiky ${b.toLowerCase()}`, mohawk: (b) => `Mohawk (${b.toLowerCase()})`,
  undercut: (b) => `Undercut ${b.toLowerCase()}`, fringe: (b) => `${b} with bangs`, swept: (b) => `${b}, side-swept`,
};
const hairList = (g: Gender) => [
  ...BASE_HAIR[g].map(([id, name]) => ({ id, name })),
  ...Object.keys(MOD_NAME).flatMap((m) => BASE_HAIR[g].map(([id, name]) => ({ id: `${id}:${m}`, name: MOD_NAME[m](name) }))),
  { id: 'long:crop', name: 'Shoulder-length' },
  { id: 'bald', name: 'Bald' },
];
export const HAIR_STYLES: Record<Gender, { id: string; name: string }[]> = { male: hairList('male'), female: hairList('female') };
/** 30 kolorów włosów i brody (pierwsze 6 – palety z paczki) */
export const HAIR_COLORS: { id: HairColor; name: string; swatch: string }[] = [
  { id: 'brown', name: 'Brown', swatch: '#a5532a' }, { id: 'black', name: 'Black', swatch: '#444254' },
  { id: 'blond', name: 'Blond', swatch: '#deb460' }, { id: 'red', name: 'Red', swatch: '#c65a28' },
  { id: 'platinum', name: 'Platinum', swatch: '#d4ceb6' }, { id: 'gray', name: 'Grey', swatch: '#a2a2a8' },
  { id: 'auburn', name: 'Auburn', swatch: '#8a3a22' }, { id: 'chestnut', name: 'Chestnut', swatch: '#7a4a2a' }, { id: 'copper', name: 'Copper', swatch: '#c06a30' },
  { id: 'strawberry', name: 'Strawberry blond', swatch: '#e0905a' }, { id: 'golden', name: 'Golden', swatch: '#e8b440' }, { id: 'honey', name: 'Honey', swatch: '#c8903a' },
  { id: 'ash', name: 'Ash blond', swatch: '#b8ae96' }, { id: 'sandy', name: 'Sandy', swatch: '#c8a878' }, { id: 'darkbrown', name: 'Dark brown', swatch: '#5a3624' },
  { id: 'chocolate', name: 'Chocolate', swatch: '#4a2c1e' }, { id: 'mahogany', name: 'Mahogany', swatch: '#6a2a22' }, { id: 'raven', name: 'Raven', swatch: '#2a3044' },
  { id: 'silver', name: 'Silver', swatch: '#c0c4cc' }, { id: 'white', name: 'White', swatch: '#ecece8' }, { id: 'ginger', name: 'Ginger', swatch: '#d86a28' },
  { id: 'crimson', name: 'Crimson', swatch: '#a8202a' }, { id: 'burgundy', name: 'Burgundy', swatch: '#6a1a2c' }, { id: 'violet', name: 'Violet', swatch: '#7a4ab0' },
  { id: 'plum', name: 'Plum', swatch: '#5a2a5a' }, { id: 'blue', name: 'Blue', swatch: '#3a5aa8' }, { id: 'teal', name: 'Teal', swatch: '#2a8a8a' },
  { id: 'emerald', name: 'Emerald', swatch: '#2a8a4a' }, { id: 'pink', name: 'Pink', swatch: '#e07aa8' }, { id: 'lilac', name: 'Lilac', swatch: '#b49ad8' },
];
/** opis klasy w kreatorze: jak się nią gra i czego się spodziewać */
export const CLASS_INFO: Record<ClassId, string> = {
  warrior: 'A sturdy front-line fighter with sword and shield. Walk up to your enemies and cut through up to three of them with each swing; Power Strike doubles the damage and Knockdown stuns. Parry blocks blows and arrows on its own. Lots of health – the easiest class to start with.',
  hunter: 'A ranged archer who keeps monsters at a distance. Aim with the cursor, shoot from afar and dodge away when they get close; Double Shot and the pushing arrow control the fight. Arrows run out – buy more in the shop. Rewards good movement.',
  wizard: 'A spellcaster with a staff and little health. Magic bolts hit from afar, Firebolt falls from the sky where you aim, Earthquake knocks small monsters down and Magic Shield absorbs damage. You stand still while casting and a hit interrupts the spell – keep your distance.',
  healer: 'A support fighter with a mace (or a staff). Heal yourself, burn the undead with the same spell and bless yourself with extra Strength. Tough enough to fight up close, strongest against skeletons and zombies.',
};
/** opis klasy w kreatorze: minotaur-wojownik walczy toporem dwuręcznym i szarżuje zamiast parować */
export const classInfo = (race: Race, cls: ClassId) => (race === 'minotaur' && cls === 'warrior'
  ? 'A huge brawler with a two-handed battle axe. Each swing cuts through up to three enemies; Power Strike doubles the damage, Knockdown stuns and Rotatoro spins you three times, hitting everything within 2 tiles on every turn. Charge rams into monsters and knocks them down. Lots of health and Strength.'
  : race === 'minotaur' && cls === 'hunter'
    ? `${CLASS_INFO.hunter} Minotaurs wear their own gear – no human armour.`
    : CLASS_INFO[cls]);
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
  return { str: b.str + (r.str ?? 0), dex: b.dex + (r.dex ?? 0), agi: b.agi + (r.agi ?? 0), vit: b.vit + (r.vit ?? 0), ene: b.ene + (r.ene ?? 0), luc: b.luc + (r.luc ?? 0) };
}

export const addAttrs = (a: Attributes, b: Attributes): Attributes =>
  ({ str: a.str + b.str, dex: a.dex + b.dex, agi: a.agi + b.agi, vit: a.vit + b.vit, ene: a.ene + b.ene, luc: a.luc + b.luc });

export const sumAttrs = (a: Attributes) => a.str + a.dex + a.agi + a.vit + a.ene + a.luc;

export interface Derived { hp: number; mana: number; manaRegen: number; dodge: number }

/** wartości pochodne z atrybutów (formuły z planu) */
export function derived(a: Attributes): Derived {
  return {
    hp: 100 + 10 * a.vit,
    mana: 20 + 5 * a.ene,
    manaRegen: 1 + a.ene / 20,
    dodge: Math.min(BALANCE.dodge.max, a.agi * BALANCE.dodge.perAgi),
  };
}

/** czy rozdział punktów jest poprawny: nieujemne, suma ≤ dostępne */
export function validAllocation(alloc: Attributes, available: number): boolean {
  const v = [alloc.str, alloc.dex, alloc.agi, alloc.vit, alloc.ene, alloc.luc];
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
export const canHaveBeard = (race: Race, gender: Gender) => race !== 'elf' && race !== 'minotaur' && gender === 'male';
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
  const skin: Skin = look.skin === 'warm' || look.skin === 'fair' || look.skin === 'dark' ? look.skin : d.skin;
  const out: Look = { gender, skin, hair, hairColor, beard, beardColor: isColor(look.beardColor) ? look.beardColor : hairColor };
  if (race === 'minotaur') {
    out.fur = FURS.some((f) => f.id === look.fur) ? (look.fur as string) : 'brown';
    out.horns = HORNS.some((h) => h.id === look.horns) ? (look.horns as string) : 'both';
    out.eyes = MINO_EYES.some((e) => e.id === look.eyes) ? (look.eyes as string) : gender === 'female' ? 'pink' : 'red';
    out.loin = LOINS.some((l) => l.id === look.loin) ? (look.loin as string) : 'red';
    // dawne postacie: samiec miał zawsze pazury na piersi
    out.scar = SCARS.some((x) => x.id === look.scar) ? (look.scar as string) : gender === 'female' ? 'none' : 'chest';
  }
  return out;
}
