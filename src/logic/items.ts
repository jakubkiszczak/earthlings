// Przedmioty (20), łup z potworów, ekwipunek i statystyki postaci z ekwipunku. Czysta logika (wg planu prototypu).
import { BALANCE } from '../data/balance';
import { ATTR_NAMES, derived, type AttrId, type Attributes, type ClassId, type Race } from './character';
import type { MobKind, Rng, Weapon } from './combat';
import { FISH, FISH_BY_ID, WOOD, fishEffect } from './crafting';
import { BOAT_CLASSES } from './shipyard';
import { SIEGE_CLASSES } from './siegeworks';
import { baseId, isSoul, SOUL_BY_ID, SOULS, soulsIn, withSouls, type SoulBonus } from '../data/souls';

export type Slot = 'weapon' | 'shield' | 'helm' | 'armor' | 'legs' | 'gloves' | 'boots' | 'ring' | 'ring2' | 'amulet';
export const SLOTS: Slot[] = ['weapon', 'shield', 'helm', 'armor', 'legs', 'gloves', 'boots', 'ring', 'ring2', 'amulet'];
/** miejsce w ekwipunku dla rodzaju przedmiotu: pierścień pasuje do obu miejsc na pierścienie */
export const slotFits = (kind: string, slot: Slot) => kind === slot || (kind === 'ring' && slot === 'ring2');
export const SLOT_NAMES: Record<Slot, string> = {
  weapon: 'Weapon', shield: 'Shield', helm: 'Helmet', armor: 'Armor', legs: 'Legs', gloves: 'Gloves', boots: 'Boots', ring: 'Ring', ring2: 'Ring', amulet: 'Amulet',
};
export const BAG_SIZE = 60;
/** rodzaj przedmiotu poza ekwipunkiem: narzędzie (siekiera – w plecaku) i materiał (drewno, soczewica – licznik jak mikstury) */
export type ItemKind = Slot | 'tool' | 'material';
export const KIND_NAMES: Record<'tool' | 'material', string> = { tool: 'Tool', material: 'Material' };
/** materiały i jedzenie – liczniki (drewno wszystkich rodzajów, soczewica, ryby z łowienia, jedzenie z targu) */
export const MATERIALS: string[] = [...WOOD.map((w) => w.id), 'lentil', 'fish', 'apple', 'potato', 'bread', 'flowers', ...FISH.map((f) => f.id),
  'iron_ore', 'iron_bar', 'nails', 'tar', 'rope', 'canvas', 'wicker', 'oil',
  // quest „The Stone Face”: tytoń fajkowy (Ellie), butelka (Amara), składniki i mikstura uspokajająca
  'tobacco', 'bottle', 'berries', 'toadstool', 'calm_draught',
  // rzadki łup z wampira
  'super_potion',
  // sklep: zwój powrotu do miasta
  'town_scroll', 'tornemia_scroll',
  // sklep i Amara: proszek przenoszący w losowe miejsce mapy
  'flying_powder', 'ale',
  // łup ze skorpiona (zlecenie Bogumiła)
  'scorpion_venom',
  // dusze potworów – wkłada się je w wyposażenie
  ...SOULS.map((s) => s.id)];
/** jedzenie (licznik jak materiały; klik w ekwipunku – zjedz) */
export const isFood = (id: string) => id in BALANCE.food || id in FISH_BY_ID || isSuperPotion(id) || isAle(id);
/** kufel ale: napój z premią i karą na czas (BALANCE.ale) */
export const isAle = (id: string) => id === 'ale';
/** mikstura z wampira: 20% zdrowia i many naraz (leży wśród mikstur, klik – wypij) */
export const isSuperPotion = (id: string) => id === 'super_potion';
/** zwój powrotu do miasta (licznik; klik w ekwipunku – czytaj) */
export const isTownScroll = (id: string) => id === 'town_scroll' || id === 'tornemia_scroll';
/** proszek: od razu przenosi w losowe miejsce bieżącej mapy (licznik; klik w ekwipunku – użyj) */
export const isFlyingPowder = (id: string) => id === 'flying_powder';
export type MaterialId = string;
export const isMaterial = (id: string): id is MaterialId => (MATERIALS as readonly string[]).includes(id);
export const isEquip = (d: ItemDef): d is ItemDef & { slot: Slot } => (SLOTS as string[]).includes(d.slot);

export interface ItemDef {
  id: string; name: string; slot: ItemKind; tier: 1 | 2 | 3;
  /** wymagany poziom */
  level: number;
  /** wymagane atrybuty (własne – bez premii z przedmiotów i posiłków) */
  req?: Partial<Attributes>;
  /** tylko dla klasy / klas (broń, tarcza; laski – czarodziej i uzdrowiciel) */
  cls?: ClassId | ClassId[];
  /** tylko dla rasy (strój i topór minotaura) */
  race?: Race;
  /** broń łowcy to łuk */
  bow?: boolean;
  /** broń czarodzieja to laska (pocisk magii, bez amunicji) */
  staff?: boolean;
  /** broń obuchowa (maczuga, młot) – szkielety są na nią odporne */
  blunt?: boolean;
  min?: number; max?: number;
  /** broń wręcz: zasięg w kaflach (BALANCE.reach) */
  reach?: number;
  armor?: number;
  /** premia do szybkości ruchu (0.05 = +5%) */
  speed?: number;
  dex?: number; luck?: number;
  /** premia do maks. HP (0.1 = +10%) */
  hpPct?: number;
  /** wartość w złocie (sklep: skup 25%) */
  value: number;
  /** element specjalny (pierścień, rękawice, amulet) – inny kolor rzadkości */
  special?: boolean;
  /** przedmiot z zadania – nie wypada z potworów i nie ma go w sklepie */
  quest?: boolean;
  /** opis (narzędzia, materiały) */
  desc?: string;
  /** suma bonusów włożonych dusz */
  soul?: SoulBonus;
}

const I = (d: ItemDef) => d;
const BASE: Record<string, ItemDef> = Object.fromEntries([
  I({ id: 'sword1', name: 'Short Sword', slot: 'weapon', tier: 1, level: 1, cls: ['warrior', 'darkknight', 'paladin'], reach: BALANCE.reach.shortsword, min: 10, max: 10, value: 40 }),
  I({ id: 'sword2', name: 'Soldier\'s Sword', slot: 'weapon', tier: 2, level: 3, cls: ['warrior', 'darkknight', 'paladin'], reach: BALANCE.reach.longsword, min: 14, max: 20, value: 160 }),
  I({ id: 'sword3', name: 'Blade of Dawn', slot: 'weapon', tier: 3, level: 5, cls: ['warrior', 'darkknight', 'paladin'], reach: BALANCE.reach.longsword, min: 22, max: 30, value: 480 }),
  I({ id: 'bow1', name: 'Short Bow', slot: 'weapon', tier: 1, level: 1, cls: 'hunter', bow: true, min: 10, max: 10, value: 40 }),
  I({ id: 'bow2', name: 'Hunting Bow', slot: 'weapon', tier: 2, level: 3, cls: 'hunter', bow: true, min: 14, max: 20, value: 160 }),
  I({ id: 'bow3', name: 'Elven Bow', slot: 'weapon', tier: 3, level: 5, cls: 'hunter', bow: true, min: 22, max: 30, value: 480 }),
  I({ id: 'staff1', name: 'Apprentice Staff', slot: 'weapon', tier: 1, level: 1, cls: ['wizard', 'healer', 'shaman', 'druid', 'necromancer'], staff: true, min: 10, max: 10, value: 40, desc: 'Allows you to cast magic spells.' }),
  I({ id: 'staff2', name: 'Oak Staff', slot: 'weapon', tier: 2, level: 3, cls: ['wizard', 'healer', 'shaman', 'druid', 'necromancer'], staff: true, min: 14, max: 20, value: 160, desc: 'Allows you to cast magic spells.' }),
  I({ id: 'staff3', name: 'Staff of Embers', slot: 'weapon', tier: 3, level: 5, cls: ['wizard', 'healer', 'shaman', 'druid', 'necromancer'], staff: true, min: 22, max: 30, value: 480, desc: 'Allows you to cast magic spells. Fire orb.' }),
  // maczugi uzdrowiciela (broń obuchowa; uzdrowiciel bije też laskami)
  I({ id: 'mace1', name: 'Iron Mace', slot: 'weapon', tier: 1, level: 1, cls: ['healer', 'champion', 'druid'], blunt: true, reach: BALANCE.reach.mace, min: 10, max: 10, value: 40 }),
  I({ id: 'mace2', name: 'Flanged Mace', slot: 'weapon', tier: 2, level: 3, cls: ['healer', 'champion', 'druid'], blunt: true, reach: BALANCE.reach.mace, min: 14, max: 20, value: 160 }),
  I({ id: 'mace3', name: 'Morning Star', slot: 'weapon', tier: 3, level: 5, cls: ['healer', 'champion', 'druid'], blunt: true, reach: BALANCE.reach.mace, min: 22, max: 30, value: 480 }),
  // broń nowych klas (czempion – kastety, zabójca – sztylety, bard – kusze, nekromanta – różdżki, półolbrzym – młot dwuręczny)
  I({ id: 'knuckle1', name: 'Iron Knuckles', slot: 'weapon', tier: 1, level: 1, cls: 'champion', blunt: true, reach: BALANCE.reach.fists, min: 10, max: 10, value: 40, desc: 'Strike with both fists.' }),
  I({ id: 'knuckle2', name: 'Spiked Knuckles', slot: 'weapon', tier: 2, level: 3, cls: 'champion', blunt: true, reach: BALANCE.reach.fists, min: 14, max: 20, value: 160, desc: 'Strike with both fists.' }),
  I({ id: 'knuckle3', name: 'Gilded Knuckles', slot: 'weapon', tier: 3, level: 5, cls: 'champion', blunt: true, reach: BALANCE.reach.fists, min: 22, max: 30, value: 480, desc: 'Strike with both fists.' }),
  I({ id: 'dagger1', name: 'Dagger', slot: 'weapon', tier: 1, level: 1, cls: 'assassin', reach: BALANCE.reach.shortsword, min: 10, max: 10, value: 40 }),
  I({ id: 'dagger2', name: 'Stiletto', slot: 'weapon', tier: 2, level: 3, cls: 'assassin', reach: BALANCE.reach.shortsword, min: 14, max: 20, value: 160 }),
  I({ id: 'dagger3', name: 'Night Fang', slot: 'weapon', tier: 3, level: 5, cls: 'assassin', reach: BALANCE.reach.shortsword, min: 22, max: 30, value: 480 }),
  I({ id: 'xbow1', name: 'Light Crossbow', slot: 'weapon', tier: 1, level: 1, cls: ['bard', 'hunter'], bow: true, min: 10, max: 10, value: 40, desc: 'Shoots arrows.' }),
  I({ id: 'xbow2', name: 'Hunting Crossbow', slot: 'weapon', tier: 2, level: 3, cls: ['bard', 'hunter'], bow: true, min: 14, max: 20, value: 160, desc: 'Shoots arrows.' }),
  I({ id: 'xbow3', name: 'Minstrel\'s Crossbow', slot: 'weapon', tier: 3, level: 5, cls: ['bard', 'hunter'], bow: true, min: 22, max: 30, value: 480, desc: 'Shoots arrows.' }),
  I({ id: 'wand1', name: 'Bone Wand', slot: 'weapon', tier: 1, level: 1, cls: ['necromancer', 'wizard', 'shaman'], staff: true, min: 10, max: 10, value: 40, desc: 'Allows you to cast magic spells.' }),
  I({ id: 'wand2', name: 'Ebony Wand', slot: 'weapon', tier: 2, level: 3, cls: ['necromancer', 'wizard', 'shaman'], staff: true, min: 14, max: 20, value: 160, desc: 'Allows you to cast magic spells.' }),
  I({ id: 'wand3', name: 'Wand of Souls', slot: 'weapon', tier: 3, level: 5, cls: ['necromancer', 'wizard', 'shaman'], staff: true, min: 22, max: 30, value: 480, desc: 'Allows you to cast magic spells.' }),
  I({ id: 'hammer1', name: 'Stone Maul', slot: 'weapon', tier: 1, level: 1, cls: 'halfgiant', blunt: true, reach: BALANCE.reach.longaxe, min: 12, max: 12, value: 40, desc: 'Two-handed.' }),
  I({ id: 'hammer2', name: 'Iron Maul', slot: 'weapon', tier: 2, level: 3, cls: 'halfgiant', blunt: true, reach: BALANCE.reach.longaxe, min: 16, max: 23, value: 170, desc: 'Two-handed.' }),
  I({ id: 'hammer3', name: 'Giant\'s Maul', slot: 'weapon', tier: 3, level: 5, cls: 'halfgiant', blunt: true, reach: BALANCE.reach.longaxe, min: 25, max: 34, value: 500, desc: 'Two-handed.' }),
  I({ id: 'shield1', name: 'Wooden Shield', slot: 'shield', tier: 1, level: 1, cls: ['warrior', 'paladin'], armor: 5, value: 30 }),
  I({ id: 'shield2', name: 'Iron-bound Shield', slot: 'shield', tier: 2, level: 3, cls: ['warrior', 'paladin'], armor: 12, value: 120 }),
  I({ id: 'shield3', name: 'Tower Shield', slot: 'shield', tier: 3, level: 5, cls: ['warrior', 'paladin'], armor: 20, value: 360 }),
  I({ id: 'helm1', name: 'Leather Hood', slot: 'helm', tier: 1, level: 1, armor: 5, value: 30 }),
  I({ id: 'helm2', name: 'Iron Helmet', slot: 'helm', tier: 2, level: 3, armor: 12, value: 120 }),
  I({ id: 'helm3', name: 'Helm of Dawn', slot: 'helm', tier: 3, level: 5, armor: 20, value: 360 }),
  I({ id: 'armor1', name: 'Leather Armor', slot: 'armor', tier: 1, level: 1, armor: 15, value: 50 }),
  I({ id: 'armor2', name: 'Chainmail', slot: 'armor', tier: 2, level: 3, armor: 35, value: 200 }),
  I({ id: 'armor3', name: 'Plate Armor', slot: 'armor', tier: 3, level: 5, armor: 60, value: 600 }),
  I({ id: 'legs1', name: 'Leather Trousers', slot: 'legs', tier: 1, level: 1, armor: 5, value: 35 }),
  I({ id: 'legs2', name: 'Chain Leggings', slot: 'legs', tier: 2, level: 3, armor: 12, value: 140 }),
  I({ id: 'legs3', name: 'Plate Greaves', slot: 'legs', tier: 3, level: 5, armor: 20, value: 420 }),
  I({ id: 'boots1', name: 'Leather Boots', slot: 'boots', tier: 1, level: 1, armor: 5, speed: 0.05, value: 50 }),
  I({ id: 'boots2', name: 'Wanderer\'s Boots', slot: 'boots', tier: 2, level: 3, armor: 10, speed: 0.1, value: 250 }),
  I({ id: 'ring1', name: 'Ring of Fortune', slot: 'ring', tier: 2, level: 2, luck: 5, value: 200, special: true }),
  // nagroda za zadanie Liwii (nie wypada z potworów)
  I({ id: 'ring2', name: "Liwia's Ring", slot: 'ring', tier: 2, level: 1, luck: 3, value: 150, special: true, quest: true }),
  // narzędzia i materiały (ścinanie drzew)
  I({ id: 'axe', name: 'Woodcutter\'s Axe', slot: 'tool', tier: 1, level: 1, value: 60, desc: 'Lets you chop down trees up to level 3. Keep it in your backpack.', quest: true }),
  ...WOOD.map((w) => I({ id: w.id, name: w.name, slot: 'material', tier: 1, level: 1, value: w.value, desc: `Building material (woodcutting level ${w.lvl}).`, quest: true })),
  ...FISH.map((f) => I({ id: f.id, name: f.name, slot: 'material', tier: 1, level: 1, value: f.value, desc: `${fishEffect(f)} (fishing level ${f.lvl})`, quest: true })),
  I({ id: 'lentil', name: 'Lentils', slot: 'material', tier: 1, level: 1, value: 10, desc: 'A handful of lentils found by a tree.', quest: true }),
  // łowienie ryb i targ (jedzenie)
  I({ id: 'rod', name: 'Fishing Rod', slot: 'tool', tier: 1, level: 1, value: 40, desc: 'Lets you fish at fishing spots up to level 3. Keep it in your backpack.', quest: true }),
  I({ id: 'rod2', name: 'Sturdy Fishing Rod', slot: 'tool', tier: 2, level: 1, value: 800, desc: 'Fishing spots up to level 6. Keep it in your backpack.', quest: true }),
  I({ id: 'rod3', name: 'Master Fishing Rod', slot: 'tool', tier: 3, level: 1, value: 5000, desc: 'Fishing spots up to level 10. Keep it in your backpack.', quest: true }),
  I({ id: 'axe2', name: 'Steel Axe', slot: 'tool', tier: 2, level: 1, value: 800, desc: 'Fells trees up to level 6. Keep it in your backpack.', quest: true }),
  I({ id: 'axe3', name: 'Master Axe', slot: 'tool', tier: 3, level: 1, value: 5000, desc: 'Fells trees up to level 10. Keep it in your backpack.', quest: true }),
  // górnictwo, kowalstwo, szkutnictwo: kilofy (narzędzia z plecaka), ruda, sztaby, gwoździe, smoła i liny z portu
  I({ id: 'pick', name: 'Miner\'s Pickaxe', slot: 'tool', tier: 1, level: 1, value: 150, desc: 'Lets you mine ore deposits up to level 3. Keep it in your backpack.', quest: true }),
  I({ id: 'pick2', name: 'Steel Pickaxe', slot: 'tool', tier: 2, level: 1, value: 800, desc: 'Ore deposits up to level 6. Keep it in your backpack.', quest: true }),
  I({ id: 'pick3', name: 'Master Pickaxe', slot: 'tool', tier: 3, level: 1, value: 5000, desc: 'Ore deposits up to level 10. Keep it in your backpack.', quest: true }),
  I({ id: 'iron_ore', name: 'Iron Ore', slot: 'material', tier: 1, level: 1, value: 8, desc: 'Rusty lumps of iron ore. Smelt 4 at the forge hearth into an iron bar.', quest: true }),
  I({ id: 'iron_bar', name: 'Iron Bar', slot: 'material', tier: 1, level: 1, value: 40, desc: 'Smelted iron, ready for the anvil.', quest: true }),
  I({ id: 'nails', name: 'Iron Nails', slot: 'material', tier: 1, level: 1, value: 1, desc: 'Forged at the anvil. Boatbuilders need plenty of them.', quest: true }),
  I({ id: 'tar', name: 'Tar', slot: 'material', tier: 1, level: 1, value: 15, desc: 'Seals the seams of a boat. Sold at the port.', quest: true }),
  I({ id: 'rope', name: 'Rope', slot: 'material', tier: 1, level: 1, value: 8, desc: 'Strong hemp rope. Sold at the port.', quest: true }),
  // materiały z obozów bandytów
  I({ id: 'super_potion', name: 'Super Potion', slot: 'material', tier: 3, level: 1, value: 1000, special: true, desc: `Restores ${BALANCE.superPotion * 100}% of your health and mana at once. A vampire's rarest treasure.`, quest: true }),
  I({ id: 'town_scroll', name: 'Town Scroll', slot: 'material', tier: 2, level: 1, value: BALANCE.townScroll.price, desc: `Unroll it for ${BALANCE.townScroll.time} s and it takes you back to the nearest town. Moving or taking damage interrupts it.`, quest: true }),
  I({ id: 'tornemia_scroll', name: 'Scroll of Tornemia', slot: 'material', tier: 3, level: 1, value: BALANCE.tornemia.scroll, desc: `Unroll it for ${BALANCE.townScroll.time} s and it carries you to Tornemia, the capital of Glastemia. Moving or taking damage interrupts it. A Town Scroll brings you back to Stilden.`, quest: true }),
  I({ id: 'flying_powder', name: 'Flying Powder', slot: 'material', tier: 2, level: 1, value: BALANCE.flyingPowder.price, desc: 'A pinch over your head carries you at once to a random place in the region you are in.', quest: true }),
  I({ id: 'ale', name: 'Mug of Ale', slot: 'material', tier: 1, level: 1, value: BALANCE.jobs.ales.price, desc: `Bogumił's strong ale from the inn. For ${BALANCE.ale.time} s: +${BALANCE.ale.attrs.vit} Vitality, ${BALANCE.ale.attrs.dex} Dexterity and ${BALANCE.ale.dodge}% dodge. The guards of Stilden love it.`, quest: true }),
  I({ id: 'scorpion_venom', name: 'Scorpion Venom', slot: 'material', tier: 2, level: 1, value: 60, desc: 'A small vial of venom milked from the stinger of a giant scorpion. The innkeeper of Stilden is looking for one.', quest: true }),
  I({ id: 'canvas', name: 'Canvas', slot: 'material', tier: 1, level: 1, value: 12, desc: 'A roll of sturdy tent cloth taken from bandits.', quest: true }),
  I({ id: 'wicker', name: 'Wicker', slot: 'material', tier: 1, level: 1, value: 6, desc: 'A bundle of willow rods for weaving.', quest: true }),
  I({ id: 'oil', name: 'Lamp Oil', slot: 'material', tier: 1, level: 1, value: 14, desc: 'A jar of oil. Burns long and hot.', quest: true }),
  // łódź wiosłowa jako zwój (4 klasy jakości ze stoczni): rozwinięcie nad wodą 10 s, tym samym zwojem się ją zwija
  ...BOAT_CLASSES.map((b, i) => I({ id: `rowboat${i + 1}`, name: `${b.name} Rowboat`, slot: 'tool', tier: i < 2 ? 1 : i < 3 ? 2 : 3, level: 1, value: 300 + i * 150,
    desc: `A rowboat rolled up as a scroll (durability ${Math.round(b.durability * 100)}%). Use it at the water's edge to launch it (10 s).`, quest: true })),
  // katapulta z warsztatu oblężniczego (4 klasy jakości)
  ...SIEGE_CLASSES.map((b, i) => I({ id: `catapult${i + 1}`, name: `${b.name} Catapult`, slot: 'tool', tier: i < 2 ? 1 : i < 3 ? 2 : 3, level: 1, value: 800 + i * 400,
    desc: `A catapult from the siege workshop, taken apart for transport (durability ${Math.round(b.durability * 100)}%). Set it up on open ground outside town, push it (WSAD), aim and fire stones. A second player makes it load and roll faster.`, quest: true })),
  // balon bojowy z warsztatu oblężniczego (4 klasy jakości)
  ...SIEGE_CLASSES.map((b, i) => I({ id: `balloon${i + 1}`, name: `${b.name} War Balloon`, slot: 'tool', tier: i < 2 ? 1 : i < 3 ? 2 : 3, level: 1, value: 1500 + i * 700,
    desc: `A war balloon, folded with its wicker basket (flies ${Math.round((BALANCE.balloon.speed[i] - 1) * 100)}% faster than you walk). Inflate it on open ground outside town, press F to take off, WSAD to fly over walls, trees and water, LMB to drop a bomb, F to land.`, quest: true })),
  // skrzynia na wraku statku-widma
  I({ id: 'spyglass', name: 'Spyglass', slot: 'tool', tier: 2, level: 1, value: 300, desc: 'A brass spyglass from a ghost ship. The lenses are still clear.', quest: true }),
  I({ id: 'sea_map', name: 'Unreadable Map', slot: 'tool', tier: 3, level: 1, value: 1, desc: 'A sea-stained map with strange symbols. Maybe Mitrandus can read it.', quest: true, special: true }),
  I({ id: 'fish', name: 'Fish', slot: 'material', tier: 1, level: 1, value: 10, desc: 'Eat it: +20 health and +3 Strength, +3 Vitality for 1 minute.', quest: true }),
  I({ id: 'apple', name: 'Apple', slot: 'material', tier: 1, level: 1, value: 3, desc: 'Eat it: +10 health.', quest: true }),
  I({ id: 'potato', name: 'Potato', slot: 'material', tier: 1, level: 1, value: 2, desc: 'Eat it: +8 health.', quest: true }),
  I({ id: 'bread', name: 'Bread', slot: 'material', tier: 1, level: 1, value: 4, desc: 'Eat it: +15 health.', quest: true }),
  I({ id: 'flowers', name: 'Flowers', slot: 'material', tier: 1, level: 1, value: 6, desc: 'A small bouquet from the market.', quest: true }),
  // quest „The Stone Face”; lutnia to instrument (nie broń) – bard gra, mając ją w plecaku
  I({ id: 'tobacco', name: 'Pipe Tobacco', slot: 'material', tier: 1, level: 1, value: BALANCE.stoneface.tobacco, desc: 'A pouch of fragrant pipe tobacco from Ellie.', quest: true }),
  I({ id: 'bottle', name: 'Empty Bottle', slot: 'material', tier: 1, level: 1, value: 5, desc: 'A small glass bottle for potions.', quest: true }),
  I({ id: 'berries', name: 'Red Berries', slot: 'material', tier: 1, level: 1, value: 3, desc: 'Sour red berries from the forest west of Stilden.', quest: true }),
  I({ id: 'toadstool', name: 'Purple Toadstool', slot: 'material', tier: 1, level: 1, value: 4, desc: 'A purple toadstool from the graveyard. Do not eat it!', quest: true }),
  I({ id: 'calm_draught', name: 'Calming Draught', slot: 'material', tier: 2, level: 1, value: 1, desc: 'Brewed by Mailo. It will calm the coachman\'s mind.', quest: true, special: true }),
  I({ id: 'lute', name: 'Lute', slot: 'tool', tier: 2, level: 1, value: BALANCE.stoneface.lute, desc: 'An instrument, not a weapon: bards play their songs with it from the backpack.', quest: true }),
  // przedmioty minotaura (tylko dla minotaura; minotaur nie nosi zwykłych hełmów, zbroi, spodni, rękawic ani butów).
  // Zmieniają jego wygląd (przebarwienie części stroju wg poziomu – src/chars/minotaur.ts); topór ścina też drzewa.
  I({ id: 'maxe1', name: 'Battle Axe', slot: 'weapon', tier: 1, level: 1, cls: ['warrior', 'paladin'], race: 'minotaur', reach: BALANCE.reach.axe, min: 10, max: 10, value: 40, desc: 'Also fells trees up to level 3.' }),
  I({ id: 'maxe2', name: 'Iron Labrys', slot: 'weapon', tier: 2, level: 3, cls: ['warrior', 'paladin'], race: 'minotaur', reach: BALANCE.reach.longaxe, min: 15, max: 21, value: 170, desc: 'Also fells trees up to level 6.' }),
  I({ id: 'maxe3', name: 'Golden Labrys', slot: 'weapon', tier: 3, level: 5, cls: ['warrior', 'paladin'], race: 'minotaur', reach: BALANCE.reach.longaxe, min: 23, max: 32, value: 500, desc: 'Also fells trees up to level 10.' }),
  I({ id: 'mhelm1', name: 'Horn Caps', slot: 'helm', tier: 1, level: 1, race: 'minotaur', armor: 5, value: 30 }),
  I({ id: 'mhelm2', name: 'Iron Horn Caps', slot: 'helm', tier: 2, level: 3, race: 'minotaur', armor: 12, value: 120 }),
  I({ id: 'mhelm3', name: 'Golden Horn Caps', slot: 'helm', tier: 3, level: 5, race: 'minotaur', armor: 20, value: 360 }),
  I({ id: 'marmor1', name: 'Leather Harness', slot: 'armor', tier: 1, level: 1, race: 'minotaur', armor: 15, value: 50 }),
  I({ id: 'marmor2', name: 'Iron Harness', slot: 'armor', tier: 2, level: 3, race: 'minotaur', armor: 35, value: 200 }),
  I({ id: 'marmor3', name: 'Gilded Harness', slot: 'armor', tier: 3, level: 5, race: 'minotaur', armor: 60, value: 600 }),
  I({ id: 'mlegs1', name: 'Red Loincloth', slot: 'legs', tier: 1, level: 1, race: 'minotaur', armor: 5, value: 35 }),
  I({ id: 'mlegs2', name: 'Warhide Loincloth', slot: 'legs', tier: 2, level: 3, race: 'minotaur', armor: 12, value: 140 }),
  I({ id: 'mlegs3', name: 'Royal Loincloth', slot: 'legs', tier: 3, level: 5, race: 'minotaur', armor: 20, value: 420 }),
  I({ id: 'mgloves1', name: 'Studded Bracers', slot: 'gloves', tier: 1, level: 1, race: 'minotaur', armor: 4, value: 40 }),
  I({ id: 'mgloves2', name: 'Iron Bracers', slot: 'gloves', tier: 2, level: 3, race: 'minotaur', armor: 8, value: 150 }),
  I({ id: 'mgloves3', name: 'Golden Bracers', slot: 'gloves', tier: 3, level: 5, race: 'minotaur', armor: 14, value: 400 }),
  I({ id: 'mboots1', name: 'Leg Wraps', slot: 'boots', tier: 1, level: 1, race: 'minotaur', armor: 5, speed: 0.05, value: 50 }),
  I({ id: 'mboots2', name: 'Iron-shod Hooves', slot: 'boots', tier: 2, level: 3, race: 'minotaur', armor: 10, speed: 0.1, value: 250 }),
  I({ id: 'mboots3', name: 'Golden Hooves', slot: 'boots', tier: 3, level: 5, race: 'minotaur', armor: 16, speed: 0.12, value: 520 }),
  I({ id: 'gloves1', name: 'Archer\'s Gloves', slot: 'gloves', tier: 2, level: 2, dex: 5, value: 180, special: true }),
  I({ id: 'amulet1', name: 'Tower Amulet', slot: 'amulet', tier: 3, level: 4, hpPct: 0.1, value: 400, special: true }),
  ...SOULS.map((s) => I({ id: s.id, name: s.name, slot: 'material', tier: 3, level: 1, value: 1, special: true, quest: true,
    desc: `${soulText(s.weapon) === soulText(s.gear) ? soulText(s.gear) : `In a weapon: ${soulText(s.weapon)}.<br>In other gear: ${soulText(s.gear)}`}.<br>Drag it onto a weapon, armor or jewelry with a free soul slot.` })),
].map((d) => [d.id, d]));

/** bonus duszy słownie */
export function soulText(b: SoulBonus): string {
  return [...Object.entries(b.attrs ?? {}).map(([k, n]) => `+${n} ${ATTR_NAMES[k as AttrId]}`),
    b.poisonDmg ? `+${b.poisonDmg} poison damage` : '', b.poisonRes ? `+${b.poisonRes}% poison resistance` : ''].filter(Boolean).join(', ');
}
/** sloty na dusze: wg poziomu przedmiotu, broń dwuręczna o jeden więcej */
export const soulSlots = (d: ItemDef) => (isEquip(d) ? Math.min(BALANCE.souls.max, BALANCE.souls.slots[d.tier - 1] + (d.slot === 'weapon' && twoHanded(d) ? BALANCE.souls.twoHanded : 0)) : 0);

/** definicja przedmiotu z duszami: przedmiot podstawowy + suma bonusów (undefined – niepoprawny zapis) */
const socketed = new Map<string, ItemDef>();
function withSoulsDef(id: string): ItemDef | undefined {
  const got = socketed.get(id);
  if (got) return got;
  const base = baseId(id), souls = soulsIn(id), d = Object.hasOwn(BASE, base) ? BASE[base] : undefined;
  if (!d || !souls.length || souls.length > soulSlots(d) || !souls.every(isSoul) || withSouls(base, souls) !== id) return undefined;
  const sum: SoulBonus = { attrs: {} };
  for (const s of souls) {
    const b = SOUL_BY_ID[s][d.slot === 'weapon' ? 'weapon' : 'gear'];
    for (const [k, n] of Object.entries(b.attrs ?? {}) as [AttrId, number][]) sum.attrs![k] = (sum.attrs![k] ?? 0) + n;
    sum.poisonDmg = (sum.poisonDmg ?? 0) + (b.poisonDmg ?? 0);
    sum.poisonRes = (sum.poisonRes ?? 0) + (b.poisonRes ?? 0);
  }
  const out = { ...d, id, soul: sum };
  socketed.set(id, out);
  return out;
}
/** Wszystkie przedmioty. Odczyt po identyfikatorze z duszami (`sword3+soul_wolf`) też działa, dlatego kod gry nie musi
 *  o duszach wiedzieć; wyliczanie (Object.values) daje tylko przedmioty podstawowe. */
export const ITEMS: Record<string, ItemDef> = new Proxy(BASE, {
  get: (t, k) => (typeof k === 'string' && k.includes('+') ? withSoulsDef(k) : Reflect.get(t, k)),
  has: (t, k) => (typeof k === 'string' && k.includes('+') ? !!withSoulsDef(k) : Reflect.has(t, k)),
});

/** nazwa klasy w liczbie mnogiej (wymagania przedmiotów) */
export const CLASS_PLURAL: Record<ClassId, string> = {
  warrior: 'Warriors', hunter: 'Hunters', wizard: 'Wizards', healer: 'Healers', darkknight: 'Dark Knights', shaman: 'Shamans', champion: 'Champions',
  bard: 'Bards', assassin: 'Assassins', necromancer: 'Necromancers', paladin: 'Paladins', druid: 'Druids', halfgiant: 'Half-Giants',
};
/** minotaur nosi tylko swój strój i topór: zwykłe hełmy, zbroje, spodnie, rękawice, buty, tarcze i broń wręcz
 *  nie pasują na rogi, kark i kopyta (łuki – tak) */
const MINO_SLOTS: ItemKind[] = ['helm', 'armor', 'legs', 'gloves', 'boots', 'shield'];
const notForMino = (d: ItemDef) => !d.race && (MINO_SLOTS.includes(d.slot) || (d.slot === 'weapon' && !d.bow && !d.staff));   // łuk i laska (szaman, druid) – tak
const raceOk = (d: ItemDef, race: Race) => (d.race ? d.race === race : !(race === 'minotaur' && notForMino(d)));
/** czy postać (klasa, rasa) może założyć przedmiot */
export const classOk = (d: ItemDef, cls: ClassId, race: Race = 'human') =>
  raceOk(d, race) && (!d.cls || (Array.isArray(d.cls) ? d.cls.includes(cls) : d.cls === cls));
/** wymaganie słownie: „Wizards and Healers only”, „Minotaur Warriors only”, „Not for Minotaurs” */
export const classReq = (d: ItemDef, race: Race = 'human') => {
  const cl = d.cls ? (Array.isArray(d.cls) ? d.cls : [d.cls]).map((c) => CLASS_PLURAL[c]).join(' and ') : '';
  if (d.race) return `${d.race === 'minotaur' ? 'Minotaur' : d.race} ${cl || 'characters'} only`.replace('Minotaur characters', 'Minotaurs');
  if (race === 'minotaur' && notForMino(d)) return 'Not for Minotaurs';
  return cl ? `${cl} only` : '';
};

export const RARITY_COLOR = (d: ItemDef) => (d.special ? '#a86af0' : d.tier === 3 ? '#4a8af0' : d.tier === 2 ? '#4ac04a' : '#b8b0a0');

/** opis przedmiotu do podpowiedzi (HTML) */
export function describe(d: ItemDef, level: number, cls: ClassId, race: Race = 'human', attrs?: Attributes): string {
  const lines: string[] = [`<b style="color:${RARITY_COLOR(d)}">${d.name}</b>`, `<span class="t-dim">${isEquip(d) ? SLOT_NAMES[d.slot] : isSuperPotion(d.id) ? 'Potion' : isTownScroll(d.id) ? 'Scroll' : isFlyingPowder(d.id) ? 'Powder' : isSoul(d.id) ? 'Monster soul' : isFood(d.id) ? 'Food' : KIND_NAMES[d.slot as 'tool' | 'material']}${d.bow ? ' (bow)' : d.staff ? ' (staff)' : d.blunt ? ' (blunt)' : ''}</span>`];
  if (d.desc) lines.push(`<span class="t-dim">${d.desc}</span>`);
  if (d.slot === 'weapon' && twoHanded(d)) lines.push('<span class="t-dim">Two-handed (no shield)</span>');
  if (d.min != null) lines.push(d.min === d.max ? `+${d.min} damage` : `Damage ${d.min}–${d.max}`);
  if (d.slot === 'weapon' && d.reach) lines.push(`Reach: ${d.reach} ${d.reach === 1 ? 'tile' : 'tiles'}`);
  if (d.armor) lines.push(`Armor ${d.armor}`);
  if (d.speed) lines.push(`+${Math.round(d.speed * 100)}% movement speed`);
  if (d.dex) lines.push(`+${d.dex} Dexterity`);
  if (d.luck) lines.push(`+${d.luck} Luck`);
  if (d.hpPct) lines.push(`+${Math.round(d.hpPct * 100)}% max health`);
  const slots = soulSlots(d), souls = soulsIn(d.id);
  if (slots) {
    lines.push(`<span class="t-dim">Soul slots: ${souls.length} of ${slots} used</span>`);
    for (const s of souls) lines.push(`<span style="color:${SOUL_BY_ID[s].color[1]}">${SOUL_BY_ID[s].name}: ${soulText(SOUL_BY_ID[s][d.slot === 'weapon' ? 'weapon' : 'gear'])}</span>`);
  }
  const req: string[] = [];
  if (d.level > 1) req.push(`<span style="color:${level >= d.level ? '#c8bca4' : '#ff8a7a'}">Requires level ${d.level}</span>`);
  for (const [k, n] of Object.entries(d.req ?? {}) as [AttrId, number][]) req.push(`<span style="color:${!attrs || attrs[k] >= n ? '#c8bca4' : '#ff8a7a'}">Requires ${n} ${ATTR_NAMES[k]}</span>`);
  const cr = classReq(d, race);
  if (cr) req.push(`<span style="color:${classOk(d, cls, race) ? '#c8bca4' : '#ff8a7a'}">${cr}</span>`);
  return [...lines, ...req, `<span class="t-dim">Value: ${d.value} gold</span>`].join('<br>');
}

// ------------------------------------------------------------------ ekwipunek
export interface Inventory {
  eq: Record<Slot, string | null>;
  bag: (string | null)[];
  hpPot: number;
  mpPot: number;
  /** materiały (licznik, jak mikstury) */
  mats: Record<MaterialId, number>;
}

/** broń startowa klasy (arkusz autora: „Klasy – szczegóły”) */
export const CLASS_WEAPON: Record<ClassId, string> = {
  warrior: 'sword1', darkknight: 'sword1', paladin: 'sword1', hunter: 'bow1', bard: 'xbow1', healer: 'mace1', champion: 'knuckle1',
  assassin: 'dagger1', wizard: 'staff1', shaman: 'staff1', druid: 'staff1', necromancer: 'wand1', halfgiant: 'hammer1',
};
/** rzadka broń (najwyższy poziom) dopasowana do klasy i rasy – skrzynia na wraku, nagroda Walle'a */
export const rareWeapon = (cls: ClassId, race: Race) => (race === 'minotaur' && (cls === 'warrior' || cls === 'paladin') ? 'maxe3' : CLASS_WEAPON[cls].replace(/1$/, '3'));
export function startInventory(cls: ClassId, race: Race = 'human'): Inventory {
  const eq = Object.fromEntries(SLOTS.map((s) => [s, null])) as Record<Slot, string | null>;
  eq.weapon = race === 'minotaur' && (cls === 'warrior' || cls === 'paladin') ? 'maxe1' : CLASS_WEAPON[cls];
  if (cls === 'paladin' && race !== 'minotaur') eq.shield = 'shield1';
  if (race === 'minotaur') eq.legs = 'mlegs1';      // przepaska – jak w paczce grafik
  return { eq, bag: Array(BAG_SIZE).fill(null), hpPot: 0, mpPot: 0, mats: Object.fromEntries(MATERIALS.map((m) => [m, 0])) as Record<MaterialId, number> };
}

/** powód, dla którego nie można założyć przedmiotu, albo null */
export function equipError(d: ItemDef, level: number, cls: ClassId, race: Race = 'human', attrs?: Attributes): string | null {
  if (!classOk(d, cls, race)) return `${classReq(d, race)}.`;
  if (level < d.level) return `Requires level ${d.level}.`;
  for (const [k, n] of Object.entries(d.req ?? {}) as [AttrId, number][]) if (attrs && attrs[k] < n) return `Requires ${n} ${ATTR_NAMES[k]}.`;
  return null;
}

export function addToBag(inv: Inventory, id: string): boolean {
  const i = inv.bag.indexOf(null);
  if (i < 0) return false;
  inv.bag[i] = id;
  return true;
}

/** załóż przedmiot z plecaka (zamiana z założonym); zwraca błąd albo null */
export function equipFromBag(inv: Inventory, bagIndex: number, level: number, cls: ClassId, race: Race = 'human', attrs?: Attributes): string | null {
  const id = inv.bag[bagIndex];
  const d = id ? ITEMS[id] : undefined;
  if (!d) return 'Empty slot.';
  if (!isEquip(d)) return d.slot === 'tool' ? 'Tools work from your backpack – no need to equip them.' : 'This cannot be equipped.';
  const e = equipError(d, level, cls, race, attrs);
  if (e) return e;
  // broń dwuręczna (laska, łuk) i tarcza wykluczają się
  const w = inv.eq.weapon ? ITEMS[inv.eq.weapon] : null;
  if (d.slot === 'shield' && w && twoHanded(w)) return `${w.name} is two-handed – no shield with it.`;
  if (d.slot === 'weapon' && twoHanded(d) && inv.eq.shield) {
    const free = inv.bag.findIndex((x, i) => !x && i !== bagIndex);
    if (free < 0) return 'Your backpack is full (the shield must go there – this weapon is two-handed).';
    inv.bag[free] = inv.eq.shield; inv.eq.shield = null;
  }
  // pierścień: wolne miejsce (pierwsze albo drugie), przy obu zajętych zamiana z pierwszym
  const slot: Slot = d.slot === 'ring' && inv.eq.ring && !inv.eq.ring2 ? 'ring2' : d.slot;
  inv.bag[bagIndex] = inv.eq[slot];
  inv.eq[slot] = d.id;
  return null;
}

/** broń dwuręczna: laska, łuk i topór minotaura (bez tarczy) */
export const twoHanded = (d: ItemDef) => !!(d.staff || d.bow || d.id.startsWith('maxe'));

/** zdejmij przedmiot do plecaka */
export function unequip(inv: Inventory, slot: Slot): string | null {
  if (!inv.eq[slot]) return null;
  if (!addToBag(inv, inv.eq[slot]!)) return 'Your backpack is full.';
  inv.eq[slot] = null;
  return null;
}

/** założone przedmioty, których wymagań postać już nie spełnia */
export const unfitItems = (inv: Inventory, level: number, cls: ClassId, race: Race, attrs: Attributes): Slot[] =>
  SLOTS.filter((s) => inv.eq[s] && equipError(ITEMS[inv.eq[s]!], level, cls, race, attrs));
/** zdejmuje je do plecaka (dopóki jest miejsce); zwraca zdjęte */
export function dropUnfit(inv: Inventory, level: number, cls: ClassId, race: Race, attrs: Attributes): string[] {
  const off: string[] = [];
  for (const s of unfitItems(inv, level, cls, race, attrs)) { const id = inv.eq[s]!; if (addToBag(inv, id)) { inv.eq[s] = null; off.push(id); } }
  return off;
}

/** walidacja zapisanego ekwipunku: nieznane przedmioty znikają, rozmiary poprawione */
export function sanitizeInventory(raw: unknown, cls: ClassId, race: Race = 'human'): Inventory {
  const inv = startInventory(cls, race);
  if (!raw || typeof raw !== 'object') return inv;
  const r = raw as Partial<Inventory>;
  const ok = (x: unknown): x is string => typeof x === 'string' && x in ITEMS;
  if (r.eq && typeof r.eq === 'object') for (const s of SLOTS) {
    const v = (r.eq as Record<string, unknown>)[s];
    inv.eq[s] = ok(v) && slotFits(ITEMS[v].slot, s) ? v : null;
  }
  if (Array.isArray(r.bag)) for (let i = 0; i < BAG_SIZE; i++) inv.bag[i] = ok(r.bag[i]) ? r.bag[i] : null;
  inv.hpPot = Number.isInteger(r.hpPot) && r.hpPot! >= 0 ? r.hpPot! : 0;
  inv.mpPot = Number.isInteger(r.mpPot) && r.mpPot! >= 0 ? r.mpPot! : 0;
  const m = (r.mats ?? {}) as Record<string, unknown>;
  for (const k of MATERIALS) inv.mats[k] = Number.isInteger(m[k]) && (m[k] as number) >= 0 ? (m[k] as number) : 0;
  for (let i = 0; i < BAG_SIZE; i++) if (inv.bag[i] && isMaterial(inv.bag[i]!)) inv.bag[i] = null;
  return inv;
}

// ------------------------------------------------------------------ statystyki z ekwipunku
export interface Stats {
  attrs: Attributes;
  luck: number;
  armor: number;
  weapon: Weapon;
  bow: boolean;
  staff: boolean;
  hpMax: number;
  manaMax: number;
  manaRegen: number;
  speed: number;
  /** z dusz: obrażenia od trucizny przy ataku bronią, odporność na truciznę (%) */
  poisonDmg: number;
  poisonRes: number;
}

/** pięści: bez obrażeń broni – cios to tylko Siła (damageRange, playerDamage) */
const FISTS: Weapon = { name: 'Fists', min: 0, max: 0, blunt: true, reach: BALANCE.reach.fists, fists: true };

/** szybkość ruchu ze Zręczności: do 30 bez zmian, potem +3% za każde pełne 10 punktów */
export const dexSpeed = (dex: number) => Math.floor(Math.max(0, dex - 30) / 10) * 0.03;

export function computeStats(base: Attributes, inv: Inventory, cls: ClassId = 'warrior', level = 1): Stats {
  const items = SLOTS.map((s) => inv.eq[s]).filter((x): x is string => !!x).map((id) => ITEMS[id]);
  // Szczęście z przedmiotów (pierścienie) dodaje się do atrybutu
  const attrs = { ...base, dex: base.dex + items.reduce((a, d) => a + (d.dex ?? 0), 0), luc: (base.luc ?? 0) + items.reduce((a, d) => a + (d.luck ?? 0), 0) };
  for (const d of items) for (const [k, n] of Object.entries(d.soul?.attrs ?? {}) as [AttrId, number][]) attrs[k] += n;
  const dv = derived(attrs, cls, level);
  const w = inv.eq.weapon ? ITEMS[inv.eq.weapon] : null;
  return {
    attrs,
    luck: attrs.luc,
    armor: items.reduce((a, d) => a + (d.armor ?? 0), 0),
    weapon: w ? { name: w.name, min: w.min!, max: w.max!, blunt: w.blunt, reach: w.bow || w.staff ? undefined : w.reach ?? 1 } : FISTS,
    bow: !!w?.bow,
    staff: !!w?.staff,
    hpMax: Math.round(dv.hp * (1 + items.reduce((a, d) => a + (d.hpPct ?? 0), 0))),
    manaMax: dv.mana,
    manaRegen: dv.manaRegen,
    speed: 1 + items.reduce((a, d) => a + (d.speed ?? 0), 0) + dexSpeed(attrs.dex),
    poisonDmg: items.reduce((a, d) => a + (d.soul?.poisonDmg ?? 0), 0),
    poisonRes: items.reduce((a, d) => a + (d.soul?.poisonRes ?? 0), 0),
  };
}

// ------------------------------------------------------------------ łup
export const POTION_PCT = BALANCE.potionPct;
export const HP_POT_CHANCE = BALANCE.hpPotChance;
export const MP_POT_CHANCE = BALANCE.mpPotChance;
export const ITEM_CHANCE: Record<MobKind, number> = BALANCE.itemChance;
/** wagi poziomów przedmiotów (1, 2, 3) wg potwora */
const TIER_WEIGHTS: Record<MobKind, [number, number, number]> = { shark: [1, 0, 0], pirate: [1, 0, 0], pirate_ship: [1, 0, 0], butterfly: [1, 0, 0], wolf: [0.8, 0.18, 0.02], skeleton: [0.55, 0.37, 0.08], zombie: [0.35, 0.45, 0.2], spider: [0.35, 0.45, 0.2], golem: [0.1, 0.5, 0.4], vampire: [0.05, 0.4, 0.55], wraith: [0.2, 0.5, 0.3], bat: [0.8, 0.18, 0.02], goblin: [0.35, 0.45, 0.2], goblin_sniper: [0.35, 0.45, 0.2], goblin_shaman: [0.35, 0.45, 0.2], bandit: [0.35, 0.45, 0.2], scorpion: [0.2, 0.5, 0.3], worm: [0.05, 0.45, 0.5] };

export interface LootRoll { gold: number; hpPot: boolean; mpPot: boolean; item: string | null; /** materiały (bandyci) */ mats?: string[] }

/** łup z potwora; Szczęście: +2% złota i +2% szansy na przedmiot za punkt */
/** skrzynia w podziemiach: złoto i mikstury rosną z poziomem, przedmiot tieru 2 (płytko) albo 3 (od 2. poziomu częściej) */
export function rollChest(level: number, rng: Rng): { gold: number; potions: number; item: string } {
  const C = BALANCE.dungeonChest;
  const tier = rng() < C.tier3[Math.min(level, C.tier3.length) - 1] ? 3 : 2;
  const pool = Object.values(ITEMS).filter((d) => d.tier === tier && !d.quest);
  return { gold: C.gold * level + Math.floor(rng() * C.gold), potions: C.potions + level, item: pool[Math.floor(rng() * pool.length)].id };
}

export function rollLoot(kind: MobKind, luck: number, rng: Rng): LootRoll {
  if (kind === 'butterfly') {                                          // sam pyłek ze skrzydeł
    const mats = Object.entries(BALANCE.butterflyLoot).filter(([, p]) => rng() < p).map(([id]) => id);
    return { gold: 0, hpPot: false, mpPot: false, item: null, ...(mats.length ? { mats } : {}) };
  }
  const lk = 1 + BALANCE.luckPerPoint * luck;
  const gold = Math.max(1, Math.round((1 + Math.floor(rng() * BALANCE.goldMax)) * lk));
  const hpPot = rng() < HP_POT_CHANCE;
  const mpPot = rng() < MP_POT_CHANCE;
  let item: string | null = null;
  if (rng() < ITEM_CHANCE[kind] * lk) {
    const w = TIER_WEIGHTS[kind], r = rng();
    const tier = r < w[0] ? 1 : r < w[0] + w[1] ? 2 : 3;
    const pool = Object.values(ITEMS).filter((d) => d.tier === tier && !d.quest);
    item = pool[Math.floor(rng() * pool.length)].id;
  }
  const mats = kind === 'bandit' ? Object.entries(BALANCE.banditLoot).filter(([, p]) => rng() < p * lk)
    .map(([id]) => id) : kind === 'vampire' || kind === 'scorpion' ? Object.entries(kind === 'vampire' ? BALANCE.vampireLoot : BALANCE.scorpionLoot).filter(([, p]) => rng() < p).map(([id]) => id) : [];
  const soul = SOULS.find((s) => s.mob === kind);
  if (soul && rng() < BALANCE.souls.chance) mats.push(soul.id);
  return { gold, hpPot, mpPot, item, ...(mats.length ? { mats } : {}) };
}
