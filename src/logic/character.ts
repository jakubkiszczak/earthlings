// Postać: rasy, klasy, atrybuty i wartości pochodne (wg docs/PLAN_PROTOTYPU.md). Czysta logika, bez grafiki.
import { BALANCE } from '../data/balance';

export type Race = 'human' | 'elf' | 'dwarf' | 'minotaur' | 'orc' | 'undead' | 'halfling' | 'halfgiant';
export type ClassId = 'warrior' | 'hunter' | 'wizard' | 'healer' | 'darkknight'
  | 'shaman' | 'champion' | 'bard' | 'assassin' | 'necromancer' | 'paladin' | 'druid' | 'halfgiant';
/** klasy zapowiedziane (dziś żadna – wszystkie są grywalne); typ zostaje dla kreatora */
export type LockedClassId = never;
/** sposób walki klasy z gry (atak podstawowy, ruch specjalny, broń w dłoni): nowe klasy walczą jak jedna z pierwszych pięciu,
 *  póki nie dostaną własnych umiejętności (arkusz autora: „Umiejętności” – do uzupełnienia) */
export type Kit = 'warrior' | 'hunter' | 'wizard' | 'healer' | 'darkknight';
export const KIT: Record<ClassId, Kit> = {
  warrior: 'warrior', hunter: 'hunter', wizard: 'wizard', healer: 'healer', darkknight: 'darkknight',
  champion: 'warrior', paladin: 'warrior', assassin: 'warrior', halfgiant: 'warrior',   // wręcz, przewrót
  bard: 'hunter',                                                                       // kusza, odskok
  shaman: 'wizard', necromancer: 'wizard',                                              // pocisk magii z laski / różdżki, teleport
  druid: 'healer',                                                                      // laska wręcz (Siła), odskok
};
export const kitOf = (cls: ClassId): Kit => KIT[cls] ?? 'warrior';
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
  /** półolbrzym: wersja (barbarzynca, kolos, wodz – GIANT_KINDS w src/chars/racepack.ts) */
  kind?: string;
  /** ork: fryzura (ORC_HAIR; 'class' – dotychczasowa, wrysowana w strój klasy) i jej kolor (ORC_HAIR_COLORS) */
  mane?: string; maneColor?: string;
}

/** premie ras z arkusza autora (Zwinności arkusz nie ma – bez premii) */
export const RACES: Record<Race, { name: string; bonus: Partial<Attributes>; trait?: string }> = {
  human: { name: 'Human', bonus: { str: 1, dex: 1, vit: 1, ene: 1, luc: 1 } },
  elf: { name: 'Elf', bonus: { dex: 3, ene: 2 } },
  dwarf: { name: 'Dwarf', bonus: { str: 2, vit: 2, luc: 1 } },
  minotaur: { name: 'Minotaur', bonus: { str: 3, vit: 2 } },
  orc: { name: 'Orc', bonus: { str: 2, vit: 3 }, trait: 'Battle rage: below 30% health an orc deals 30% more damage and attacks 20% faster.' },
  undead: { name: 'Undead', bonus: { vit: 3, ene: 2 }, trait: 'Never drowns and resists 10% of dark magic, but a healer\'s Heal does not work on the undead.' },
  halfling: { name: 'Halfling', bonus: { dex: 3, ene: 1, luc: 1 }, trait: 'Small and quiet: monsters notice a halfling only from 5 tiles away.' },
  halfgiant: { name: 'Half-Giant', bonus: { str: 4, vit: 1 }, trait: 'Immune to stuns and resists 3% of all magic, but cannot swim and takes two seats in a boat.' },
};
/** rasy z gotowymi arkuszami klatek z paczki postaci (src/chars/racepack.ts): bez fryzur, brody i koloru skóry;
 *  krasnolud od paczki „rasa × klasa” v1 ma własne ciało z silnika 3D (wcześniej: człowiek z krępą sylwetką) */
export const isPackRace = (r: Race) => r === 'orc' || r === 'undead' || r === 'halfling' || r === 'halfgiant' || r === 'dwarf';

/** klasy dostępne dla rasy (tabela „rasa × klasa” z arkusza; reszta w LOCKED_CLASSES) */
export const RACE_CLASSES: Record<Race, ClassId[]> = {
  human: ['warrior', 'hunter', 'wizard', 'healer', 'champion', 'bard', 'assassin', 'paladin'],
  elf: ['warrior', 'hunter', 'wizard', 'healer', 'darkknight', 'bard', 'assassin', 'druid'],
  dwarf: ['warrior', 'wizard', 'shaman', 'healer', 'champion', 'paladin'],
  minotaur: ['warrior', 'hunter', 'shaman', 'paladin', 'druid'],
  orc: ['warrior', 'hunter', 'shaman', 'champion', 'assassin', 'druid'],
  undead: ['warrior', 'wizard', 'shaman', 'darkknight', 'assassin', 'necromancer'],
  halfling: ['wizard', 'healer', 'bard', 'assassin', 'necromancer'],
  halfgiant: ['halfgiant'],
};
/** klasy zapowiedziane (w kreatorze widoczne, ale jeszcze niedostępne) – obecnie brak */
export const UPCOMING_CLASSES: Record<Race, LockedClassId[]> = { human: [], elf: [], dwarf: [], minotaur: [], orc: [], undead: [], halfling: [], halfgiant: [] };
/** ork: fryzury (nakładki tools/racepack/orc_hair.py) i kolory włosów */
export const ORC_HAIR: { id: string; name: string }[] = [
  { id: 'class', name: 'War braid' }, { id: 'crest', name: 'Mohawk' }, { id: 'topknot', name: 'Topknot' }, { id: 'ponytail', name: 'High ponytail' },
  { id: 'braids', name: 'Twin braids' }, { id: 'dreads', name: 'Dreadlocks' }, { id: 'mane', name: 'Wild mane' }, { id: 'crop', name: 'Cropped' },
  { id: 'loose', name: 'Long and loose' }, { id: 'knots', name: 'Horn knots' }, { id: 'spikes', name: 'Spikes' },
];
export const ORC_HAIR_COLORS: { id: string; name: string; swatch: string }[] = [
  { id: 'black', name: 'Black', swatch: '#2c2a34' }, { id: 'gray', name: 'Grey', swatch: '#76767f' }, { id: 'white', name: 'White', swatch: '#ece9e2' }, { id: 'ginger', name: 'Ginger', swatch: '#b25022' },
];
/** rasy z gotowych arkuszy, którym można zmienić fryzurę: 'class' – wrysowana w strój klasy; pierwszy kolor – domyślny
 *  (niziołek, nieumarły: tools/racepack/race_hair.py) */
export const RACE_HAIR: Partial<Record<Race, { styles: { id: string; name: string }[]; colors: { id: string; name: string; swatch: string }[] }>> = {
  orc: { styles: ORC_HAIR, colors: ORC_HAIR_COLORS },
  halfling: {
    styles: [{ id: 'class', name: 'Side fringe' }, { id: 'curls', name: 'Curls' }, { id: 'tousled', name: 'Tousled' }, { id: 'bob', name: 'Bob' }, { id: 'bun', name: 'Bun' },
      { id: 'braids', name: 'Twin braids' }, { id: 'loose', name: 'Long and loose' }],
    colors: [{ id: 'straw', name: 'Straw blond', swatch: '#deb868' }, { id: 'brown', name: 'Brown', swatch: '#7a4e2c' }, { id: 'chestnut', name: 'Chestnut', swatch: '#8a3e2a' },
      { id: 'ginger', name: 'Ginger', swatch: '#b25022' }, { id: 'black', name: 'Black', swatch: '#2c2a34' }, { id: 'white', name: 'White', swatch: '#ece9e2' }],
  },
  undead: {
    styles: [{ id: 'class', name: 'Grave-worn' }, { id: 'wisps', name: 'Last wisps' }, { id: 'crest', name: 'Mohawk' }, { id: 'topknot', name: 'Topknot' }, { id: 'ponytail', name: 'High ponytail' },
      { id: 'braids', name: 'Twin braids' }, { id: 'dreads', name: 'Dreadlocks' }, { id: 'mane', name: 'Wild mane' }, { id: 'loose', name: 'Long and loose' }],
    colors: [{ id: 'black', name: 'Black', swatch: '#2c2a34' }, { id: 'gray', name: 'Grey', swatch: '#76767f' }, { id: 'white', name: 'White', swatch: '#ece9e2' }],
  },
};
/** rasy, którym stylistka może zmienić włosy (krasnolud i półolbrzym mają je wrysowane, minotaur – sierść) */
export const canRestyle = (r: Race) => !!RACE_HAIR[r] || r === 'human' || r === 'elf';
/** wygląd po wizycie u stylistki: z nowego wyglądu wchodzą tylko włosy (reszta zostaje); broda w kolorze włosów zmienia się z nimi */
export function restyle(race: Race, old: Look, next: Partial<Look>): Look {
  if (!canRestyle(race)) return old;
  if (RACE_HAIR[race]) return normalizeLook(race, { ...old, mane: next.mane ?? old.mane, maneColor: next.maneColor ?? old.maneColor });
  const hairColor = next.hairColor ?? old.hairColor;
  return normalizeLook(race, { ...old, hair: next.hair ?? old.hair, hairColor, beardColor: old.beardColor === old.hairColor ? hairColor : old.beardColor });
}
export const sameHair = (a: Look, b: Look) => a.hair === b.hair && a.hairColor === b.hairColor && a.mane === b.mane && a.maneColor === b.maneColor;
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

/** atrybuty bazowe klas z arkusza; Zwinność startowa = Zręczność klasy (arkusz ma tylko DEX) */
const base = (str: number, dex: number, vit: number, ene: number, luc: number): Attributes => ({ str, dex, agi: dex, vit, ene, luc });
export const CLASSES: Record<ClassId, { name: string; base: Attributes }> = {
  warrior: { name: 'Warrior', base: base(14, 10, 13, 8, 5) },
  hunter: { name: 'Hunter', base: base(8, 16, 11, 10, 5) },
  wizard: { name: 'Wizard', base: base(7, 9, 9, 20, 5) },
  healer: { name: 'Healer', base: base(12, 6, 12, 15, 5) },
  darkknight: { name: 'Dark Knight', base: base(14, 8, 14, 12, 2) },
  shaman: { name: 'Shaman', base: base(9, 11, 11, 14, 5) },
  champion: { name: 'Champion', base: base(12, 15, 11, 8, 4) },
  bard: { name: 'Bard', base: base(8, 13, 12, 10, 7) },
  assassin: { name: 'Assassin', base: base(9, 16, 10, 9, 6) },
  necromancer: { name: 'Necromancer', base: base(7, 8, 14, 20, 1) },
  paladin: { name: 'Paladin', base: base(14, 5, 14, 12, 5) },
  druid: { name: 'Druid', base: base(7, 9, 13, 16, 5) },
  halfgiant: { name: 'Half-Giant', base: base(30, 8, 30, 1, 1) },
};
/** klasy zapowiedziane – obecnie brak (typ dla kreatora) */
export const LOCKED_CLASSES = {} as Record<LockedClassId, { name: string; base: Attributes; info: string }>;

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
/** fryzury: 4 z paczki na płeć (items.json → appearance.hair_styles), łysa i odmiany „<baza>:<odmiana>” (chars/hairstyle.ts) – po 30 */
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
  warrior: 'A sturdy front-line fighter with sword and shield. Walk up to your enemies and cut through up to three of them with each swing; Power Strike doubles the damage. Learn to knock enemies down, pull them in with a chain, whirl through a crowd and parry blows. Lots of health – the easiest class to start with.',
  hunter: 'A ranged archer who keeps monsters at a distance. Aim with the cursor, shoot from afar and dodge away when they get close; Double Shot comes first; later learn to push enemies away, rain arrows, paralyse and hide in plain sight. Arrows run out – buy more in the shop. Rewards good movement.',
  wizard: 'A spellcaster with a staff and little health. Magic bolts hit from afar, Firebolt falls from the sky where you aim; later learn Earthquake, Magic Shield, walls of fire, ice and meteors. You stand still while casting and a hit interrupts the spell – keep your distance.',
  darkknight: 'A heavy fighter who lives for the attack, not the defence. No shield – only a heavy blade and dark magic: Shadow Blade cuts deep and weakens the victim, Dark Shield turns some blows into health and Curse saps the strength of an enemy. Slips through the shadows with a dark Teleport.',
  shaman: 'A master of many kinds of magic: heals and steals life, plants totems and bends monsters to their will. In danger, leaves behind a double that draws the enemies away. Its own skills are coming soon – for now it fights with its basic attack and a Teleport.',
  champion: 'Trained for close combat. Fast and powerful blows with knuckles or maces, also with a weapon in each hand. Its own skills are coming soon – for now it fights with its basic attack and a Roll.',
  bard: 'Fights with a bow or a crossbow, but the real weapon is music: songs that strengthen allies and melodies that hypnotize enemies. Its own skills are coming soon – for now it fights with its basic attack and a Dash.',
  assassin: 'Gets close unseen – monsters notice an assassin only from 4 tiles – and strikes very fast with daggers or katars. Can vanish for a moment. Its own skills are coming soon – for now it fights with its basic attack and a Roll.',
  necromancer: 'A wielder of black magic who raises an army of dark minions and throws deadly curses. Its own skills are coming soon – for now it fights with its basic attack and a Teleport.',
  paladin: 'A holy knight, slow but very hard to kill. Gives up their own health for a higher cause and charges behind a raised shield. Its own skills are coming soon – for now it fights with its basic attack and a Roll.',
  druid: 'One with nature: calls a treant to fight at their side and turns into a werewolf. Its own skills are coming soon – for now it fights with its basic attack and a Dash.',
  halfgiant: 'A strongman, not a thinker. Tears trees out of the ground and throws them – and rocks – at enemies and walls. Knows no magic and sinks like a stone. Its own skills are coming soon – for now it fights with its basic attack and a Roll.',
  healer: 'A support fighter with a mace (or a staff). Heal yourself, burn the undead with the same spell and bless yourself with extra Strength. Tough enough to fight up close, strongest against skeletons and zombies.',
};
/** opis klasy w kreatorze: minotaur-wojownik walczy toporem dwuręcznym i szarżuje zamiast parować */
export const classInfo = (race: Race, cls: ClassId) => (race === 'minotaur' && cls === 'warrior'
  ? 'A huge brawler with a two-handed battle axe. Each swing cuts through up to three enemies; Power Strike doubles the damage, and Rotatoro (from level 10) spins you three times, hitting everything within 2 tiles on every turn. Charge rams into monsters and knocks them down. Lots of health and Strength.'
  : race === 'minotaur' && cls === 'hunter'
    ? `${CLASS_INFO.hunter} Minotaurs wear their own gear – no human armour.`
    : CLASS_INFO[cls]);
/** brody (tylko człowiek-mężczyzna) */
export const BEARDS: { id: string; name: string }[] = [
  { id: 'none', name: 'No beard' }, { id: 'stubble', name: 'Stubble' }, { id: 'medium', name: 'Medium' },
  { id: 'long', name: 'Long beard' }, { id: 'mustache', name: 'Moustache' },
  // odmiany rysowane kodem (src/chars/hairstyle.ts)
  { id: 'medium:goatee', name: 'Goatee' }, { id: 'medium:chops', name: 'Mutton chops' }, { id: 'mustache:horseshoe', name: 'Horseshoe moustache' },
  { id: 'long:full', name: 'Full beard' }, { id: 'long:braided', name: 'Braided beard' }, { id: 'long:forked', name: 'Forked beard' },
];

/** punkty do rozdzielenia przy tworzeniu postaci */
export const START_POINTS = BALANCE.startPoints;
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

export interface Derived { hp: number; mana: number; manaRegen: number }
export const ATTR_MAX = BALANCE.attrMax;

/** część krzywej poziomu (1. poziom – 0, 99. – 1; tabele w balance.ts są dla poziomu 99, na 100. wychodzi minimalnie więcej) */
export const levelCurve = (level: number, pow: number) => (Math.max(0, Math.min(MAX_LEVEL, level) - 1) / 98) ** pow;

/** zdrowie: klasa, poziom i Witalność (BALANCE.hp) */
export function maxHp(cls: ClassId | LockedClassId, level: number, vit: number): number {
  const H = BALANCE.hp, [lo, hi] = H.at99[cls], v0 = (cls in CLASSES ? CLASSES[cls as ClassId] : LOCKED_CLASSES[cls as LockedClassId]).base.vit;
  // na poziomie 99: start + A + B·Wit = lo przy Witalności klasy i hi przy ATTR_MAX
  const perVit = (hi - lo) / (ATTR_MAX - v0) - H.perVit, flat = lo - H.base - (H.perVit + perVit) * v0;
  return Math.round(H.base + H.perVit * vit + levelCurve(level, H.pow) * (flat + perVit * vit));
}

/** wartości pochodne z atrybutów, klasy i poziomu */
export function derived(a: Attributes, cls: ClassId | LockedClassId, level = 1): Derived {
  return {
    hp: maxHp(cls, level, a.vit),
    mana: Math.round(20 + 5 * a.ene + (cls === 'wizard' ? BALANCE.wizardMana * a.ene * (level - 1) : 0)),
    manaRegen: 1 + a.ene / 20,
  };
}

/** czy rozdział punktów jest poprawny: nieujemne, suma ≤ dostępne */
export function validAllocation(alloc: Attributes, available: number): boolean {
  const v = [alloc.str, alloc.dex, alloc.agi, alloc.vit, alloc.ene, alloc.luc];
  return v.every((x) => Number.isInteger(x) && x >= 0) && sumAttrs(alloc) <= available;
}

const ATTR_KEYS: AttrId[] = ['str', 'dex', 'agi', 'vit', 'ene', 'luc'];
/** wszystkie punkty atrybutów do poziomu level (z rozdanymi przy tworzeniu). Na najwyższym poziomie starczają dokładnie na
 *  BALANCE.attrGoal (99 / 99 / 60) w trzech najmocniejszych atrybutach klasy i rasy; po drodze przybywa ich równo */
export function attrBudget(race: Race, cls: ClassId, level: number): number {
  const top = Object.values(baseAttributes(race, cls)).sort((a, b) => b - a).slice(0, BALANCE.attrGoal.length);
  const all = BALANCE.attrGoal.reduce((s, g, i) => s + Math.max(0, g - top[i]), 0);
  return START_POINTS + Math.round(((all - START_POINTS) * (Math.max(1, Math.min(MAX_LEVEL, level)) - 1)) / (MAX_LEVEL - 1));
}
/** punkty, których postać jeszcze nie rozdała */
export const freePoints = (race: Race, cls: ClassId, level: number, alloc: Attributes) => Math.max(0, attrBudget(race, cls, level) - sumAttrs(alloc));
/** po resecie każdy atrybut ma 1: punkty bazowe klasy i rasy też wracają do rozdania (ujemne wartości) */
export const resetAlloc = (race: Race, cls: ClassId): Attributes => {
  const b = baseAttributes(race, cls);
  return Object.fromEntries(ATTR_KEYS.map((k) => [k, 1 - b[k]])) as unknown as Attributes;
};
/** poprawny rozdział: każdy atrybut 1–99, a gdy rozdano więcej, niż daje poziom (zapisy sprzed zmiany puli), wszystko wraca do rozdania */
export function fitAllocation(race: Race, cls: ClassId, level: number, alloc: Attributes): { alloc: Attributes; points: number } {
  const b = baseAttributes(race, cls);
  let out = Object.fromEntries(ATTR_KEYS.map((k) => [k, Math.max(1 - b[k], Math.min(ATTR_MAX - b[k], Math.floor(alloc[k]) || 0))])) as unknown as Attributes;
  if (sumAttrs(out) > attrBudget(race, cls, level)) out = { str: 0, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 };
  return { alloc: out, points: freePoints(race, cls, level, out) };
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
export const canHaveBeard = (race: Race, gender: Gender) => race !== 'elf' && race !== 'minotaur' && !isPackRace(race) && gender === 'male';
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
  const own = RACE_HAIR[race];
  if (own) {
    out.mane = own.styles.some((h) => h.id === look.mane) ? (look.mane as string) : 'class';
    out.maneColor = own.colors.some((h) => h.id === look.maneColor) ? (look.maneColor as string) : own.colors[0].id;
  }
  if (race === 'halfgiant') out.kind = ['barbarzynca', 'kolos', 'wodz'].includes(look.kind as string) ? (look.kind as string) : 'barbarzynca';
  return out;
}
