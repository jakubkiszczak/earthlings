// Umiejętności rzemieślnicze (łowienie ryb, ścinanie drzew, górnictwo, kowalstwo, szkutnictwo, machiny oblężnicze): poziomy 1–10, doświadczenie z wykonywania czynności,
// nauka u trenera (wymagane PD + opłata), gatunki ryb i rodzaje drewna wg poziomu, minigierka (szerokość zielonego pola).
// Czysta logika – stan w zapisie postaci (`crafting`).
import { baseId } from '../data/souls';
import { BALANCE } from '../data/balance';
import { ATTR_NAMES, type AttrId } from './character';

export type CraftId = 'fishing' | 'woodcutting' | 'mining' | 'smithing' | 'shipbuilding' | 'siegecraft';
export const CRAFTS: CraftId[] = ['fishing', 'woodcutting', 'mining', 'smithing', 'shipbuilding', 'siegecraft'];
export const CRAFT_NAMES: Record<CraftId, string> = { fishing: 'Fishing', woodcutting: 'Woodcutting', mining: 'Mining', smithing: 'Smithing', shipbuilding: 'Shipbuilding', siegecraft: 'Siegecraft' };
/** kto uczy rzemiosła (komunikaty, okno K) */
export const CRAFT_TRAINER: Record<CraftId, string> = { fishing: 'Stephen on the pier', woodcutting: 'Gorm the Woodcutter', mining: 'Golin at the forge', smithing: 'Golin at the forge', shipbuilding: 'Captain Borro in the port', siegecraft: 'Golin at the forge' };
export const CRAFT_MAX = 10;

export interface CraftState { lvl: number; exp: number }
export type Crafting = Record<CraftId, CraftState>;

/** PD potrzebne do nauki poziomu L (indeks L − 1; poziom 1 od początku) */
export const CRAFT_EXP = BALANCE.crafting.exp;
/** opłata u trenera za naukę poziomu L: tyle tysięcy złota, ile wynosi poziom */
export const trainFee = (lvl: number) => lvl * BALANCE.crafting.feePerLevel;

export const newCrafting = (): Crafting => Object.fromEntries(CRAFTS.map((id) => [id, { lvl: 1, exp: 0 }])) as Crafting;

/** walidacja zapisu (brak / uszkodzony → poziom 1, 0 PD) */
export function sanitizeCrafting(raw: unknown): Crafting {
  const out = newCrafting();
  if (!raw || typeof raw !== 'object') return out;
  for (const id of CRAFTS) {
    const s = (raw as Record<string, Partial<CraftState>>)[id];
    if (!s) continue;
    out[id].lvl = Number.isInteger(s.lvl) ? Math.min(CRAFT_MAX, Math.max(1, s.lvl!)) : 1;
    out[id].exp = Number.isFinite(s.exp) ? Math.max(0, Math.floor(s.exp!)) : 0;
  }
  return out;
}

/** PD za wykonanie czynności (złowienie / próba, ścięte drzewo) */
export function gainCraftExp(c: Crafting, id: CraftId, n: number = BALANCE.crafting.expPerAction): number {
  c[id].exp += n;
  return n;
}

/** PD za czynność rzemieślniczą (połów, ścięte drzewo, wydobycie, wykucie…): podstawa × wymagany poziom
 *  (łowiska, drzewa, złoża, przedmiotu), ×3 po trafieniu w zielone pole minigierki */
export function craftActionExp(lvl: number, green: boolean): number {
  const L = Math.min(CRAFT_MAX, Math.max(1, Math.floor(lvl)));
  return BALANCE.crafting.expPerAction * L * (green ? BALANCE.crafting.greenExpMul : 1);
}

/** tempo ścinania / kopania: im wyższy poziom umiejętności ponad poziom drzewa albo złoża, tym szybciej (1 = zwykłe) */
export const gatherSpeed = (skill: number, level: number) => 1 + BALANCE.crafting.speedPerLevel * Math.max(0, skill - level);

/** postęp do następnego poziomu: [obecne PD ponad próg poziomu, potrzebne do następnego] (poziom 10 – pełny) */
export function craftProgress(s: CraftState): [number, number] {
  if (s.lvl >= CRAFT_MAX) return [1, 1];
  const lo = CRAFT_EXP[s.lvl - 1], hi = CRAFT_EXP[s.lvl];
  return [Math.min(hi - lo, Math.max(0, s.exp - lo)), hi - lo];
}

/** czy można się uczyć następnego poziomu (PD) – opłatę sprawdza trener */
export const canTrain = (s: CraftState) => s.lvl < CRAFT_MAX && s.exp >= CRAFT_EXP[s.lvl];

/** nauka u trenera; zwraca błąd albo null (poziom +1, złoto pobrane) */
export function train(c: Crafting, id: CraftId, wallet: { gold: number }): string | null {
  const s = c[id];
  if (s.lvl >= CRAFT_MAX) return `You have mastered ${CRAFT_NAMES[id]}.`;
  const need = CRAFT_EXP[s.lvl];
  if (s.exp < need) return `You need ${need - s.exp} more ${CRAFT_NAMES[id]} experience.`;
  const fee = trainFee(s.lvl + 1);
  if (wallet.gold < fee) return `Training costs ${fee} gold – you need ${fee - wallet.gold} more.`;
  wallet.gold -= fee;
  s.lvl++;
  return null;
}

/** minigierka: szerokość zielonego pola (stopnie) – im niższy poziom, tym węższe */
export const greenArc = (lvl: number) => BALANCE.crafting.arcMin + (BALANCE.crafting.arcMax - BALANCE.crafting.arcMin) * (Math.min(CRAFT_MAX, lvl) - 1) / (CRAFT_MAX - 1);
/** czy znacznik (kąt, stopnie) jest w zielonym polu o środku center */
export function inGreen(angle: number, center: number, arc: number): boolean {
  const d = Math.abs(((angle - center) % 360 + 540) % 360 - 180);
  return d <= arc / 2;
}

// ------------------------------------------------------------------ ryby (3 gatunki na poziom)
export interface FishDef {
  id: string; name: string; lvl: number;
  /** przywraca zdrowie albo manę */
  hp?: number; mana?: number;
  /** premia do atrybutów na czas (s) */
  attrs?: Partial<Record<AttrId, number>>; time?: number;
  value: number;
}
const ATTR_ALL: AttrId[] = ['str', 'dex', 'agi', 'vit', 'ene', 'luc'];
const pick = (n: number, ...ids: AttrId[]) => Object.fromEntries(ids.map((a) => [a, n])) as Partial<Record<AttrId, number>>;
/** [poziom, przywrócenie HP / many, premia atrybutu, czas premii, wartość] */
const TIER: [number, number, number, number, number][] = [
  [1, 10, 0, 0, 4], [2, 30, 0, 0, 12], [3, 60, 3, 90, 30], [4, 100, 4, 90, 60], [5, 150, 5, 120, 110],
  [6, 200, 6, 120, 180], [7, 260, 8, 150, 280], [8, 330, 10, 150, 420], [9, 410, 12, 180, 650], [10, 500, 15, 180, 1000],
];
/** gatunki: nazwa, co przywraca, które atrybuty wzmacnia (od 3 poziomu) */
const SPECIES: [string, string, 'hp' | 'mana', AttrId[]][][] = [
  [['bleak', 'Bleak', 'hp', []], ['roach', 'Roach', 'mana', []], ['pumpkinseed', 'Pumpkinseed Sunfish', 'hp', []]],
  [['rudd', 'Rudd', 'hp', []], ['perch', 'Perch', 'mana', []], ['prussian_carp', 'Prussian Carp', 'hp', []]],
  [['bream', 'Bream', 'hp', ['str']], ['white_bream', 'White Bream', 'mana', ['ene']], ['bullhead', 'Black Bullhead', 'hp', ['vit']]],
  [['pike', 'Pike', 'hp', ['dex']], ['mackerel', 'Mackerel', 'mana', ['ene']], ['tilapia', 'Tilapia', 'hp', ['vit']]],
  [['tench', 'Tench', 'hp', ['vit']], ['chub', 'Chub', 'hp', ['str']], ['ide', 'Ide', 'mana', ['luc']]],
  [['zander', 'Zander', 'hp', ['str', 'dex']], ['asp', 'Asp', 'mana', ['dex', 'ene']], ['barbel', 'Barbel', 'hp', ['vit', 'str']]],
  [['carp', 'Carp', 'hp', ['vit', 'luc']], ['trout', 'Trout', 'mana', ['dex', 'ene']], ['grayling', 'Grayling', 'hp', ['str', 'dex']]],
  [['wels', 'Wels Catfish', 'hp', ['str', 'vit']], ['salmon', 'Salmon', 'mana', ['ene', 'vit']], ['huchen', 'Huchen', 'hp', ['dex', 'luc']]],
  [['tarpon', 'Tarpon', 'hp', ['str', 'dex', 'vit']], ['halibut', 'Halibut', 'mana', ['vit', 'ene', 'luc']], ['sailfish', 'Sailfish', 'hp', ['dex', 'ene', 'luc']]],
  [['marlin', 'Marlin', 'hp', ['str', 'dex', 'vit']], ['giant_tuna', 'Giant Tuna', 'mana', ['vit', 'ene', 'luc', 'str']], ['shark', 'Shark', 'hp', ATTR_ALL]],
];
export const FISH: FishDef[] = SPECIES.flatMap((row, i) => row.map(([id, name, res, at]) => {
  const [lvl, amt, bonus, time, value] = TIER[i];
  const d: FishDef = { id: `f_${id}`, name, lvl, value: id === 'shark' ? value * 12 : id === 'giant_tuna' ? value * 3 : value };
  if (res === 'hp') d.hp = amt; else d.mana = amt;
  if (bonus && at.length) { d.attrs = pick(bonus, ...at); d.time = time; }
  return d;
}));
export const FISH_BY_ID: Record<string, FishDef> = Object.fromEntries(FISH.map((f) => [f.id, f]));
export const fishOfLevel = (lvl: number) => FISH.filter((f) => f.lvl === lvl);

/** opis efektu ryby (tooltip) */
export function fishEffect(f: FishDef): string {
  const parts = [f.hp ? `+${f.hp} health` : `+${f.mana} mana`];
  if (f.attrs) {
    const keys = Object.keys(f.attrs) as AttrId[];
    parts.push(`${keys.length === ATTR_ALL.length ? 'all attributes' : keys.map((k) => ATTR_NAMES[k]).join(', ')} +${f.attrs[keys[0]]} for ${Math.round(f.time! / 60 * 10) / 10} min`);
  }
  return `Eat it: ${parts.join('; ')}.`;
}

// ------------------------------------------------------------------ drewno (rodzaj wg poziomu drzewa)
export interface WoodDef { id: string; name: string; lvl: number; value: number }
const WOODS: [string, string][] = [['wood', 'Pine Wood'], ['oak_wood', 'Oak Wood'], ['ash_wood', 'Ash Wood'], ['maple_wood', 'Maple Wood'], ['yew_wood', 'Yew Wood'],
  ['ironwood', 'Ironwood'], ['ebony_wood', 'Ebony'], ['silverleaf_wood', 'Silverleaf Wood'], ['dragonwood', 'Dragonwood'], ['elderheart_wood', 'Elderheart Wood']];
export const WOOD: WoodDef[] = WOODS.map(([id, name], i) => ({ id, name, lvl: i + 1, value: [4, 12, 30, 60, 110, 180, 280, 420, 650, 1000][i] }));
/** drzewa w świecie: generator, sosna, jabłoń – poziom 1 (sosnowe drewno); dąb z paczki – poziom 2 (dębowe) */
export const TREE_LEVEL: Record<string, number> = { tree: 1, pine: 1, apple: 1, oak: 2 };
export const treeKindOf = (sprite: string) => (sprite.startsWith('ptree_dab') ? 'oak' : sprite.startsWith('ptree_sosna') ? 'pine' : sprite.startsWith('ptree_jablon') ? 'apple' : 'tree');

// ------------------------------------------------------------------ narzędzia: wędki i siekiery (do jakiego poziomu łowiska / drzewa)
export const TOOL_REACH: Record<string, number> = { rod: 3, rod2: 6, rod3: 10, axe: 3, axe2: 6, axe3: 10, maxe1: 3, maxe2: 6, maxe3: 10, pick: 3, pick2: 6, pick3: 10 };
/** najwyższy poziom łowiska / drzewa, na który pozwalają narzędzia z plecaka (0 – brak narzędzia);
 *  topór minotaura (maxe*) ścina drzewa także założony – gra dokłada broń do listy */
export function toolReach(bag: (string | null)[], kind: 'rod' | 'axe' | 'pick'): number {
  let r = 0;
  for (const id of bag) if (id && (id.startsWith(kind) || id.startsWith('m' + kind))) r = Math.max(r, TOOL_REACH[baseId(id)] ?? 0);
  return r;
}

// ------------------------------------------------------------------ co odblokowuje poziom (drzewko w oknie K)
/** rudy wg poziomu górnictwa (w prototypie tylko żelazo – poziom 1) */
export const ORES = [{ id: 'iron_ore', name: 'Iron Ore', lvl: 1 }];
/** opis poziomu L rzemiosła w drzewku */
export function tierText(id: CraftId, L: number): string {
  switch (id) {
    case 'fishing': return fishOfLevel(L).map((f) => f.name).join(', ');
    case 'woodcutting': return WOOD[L - 1].name;
    case 'mining': return ORES.find((o) => o.lvl === L)?.name ?? 'New ores – coming soon';
    case 'smithing': return L === 1 ? 'Iron Nails (1 bar → 50 nails)' : 'New recipes – coming soon';
    case 'shipbuilding': return L === 1 ? 'Rowboat' : 'Bigger boats – coming soon';
    case 'siegecraft': return L === 1 ? 'Catapult, War Balloon' : 'New siege engines – coming soon';
  }
}
