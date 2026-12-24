// Strażnik postępu (czysta logika, używa go serwer): porównuje poprzedni zapis postaci z nowym i przyznaje tylko to, co da się
// wyjaśnić – łup i doświadczenie rozdane przez serwer, zakupy, sprzedaż, rzemiosło, nagrody za zadania i skrzynie (raz na postać),
// zbieractwo i gry w karczmie w tempie możliwym do osiągnięcia. Nadwyżka jest obcinana, reszta zapisu wchodzi bez zmian.
// To górna granica, nie symulacja: uczciwa gra zawsze się w niej mieści.
import { BALANCE } from '../data/balance';
import { addAttrs, attrBudget, baseAttributes, EXP_TO_NEXT, fitAllocation, freePoints, MAX_LEVEL, restyle, sameHair, sumAttrs, type AttrId } from './character';
import { gainExp } from './combat';
import { CRAFT_EXP, CRAFTS, craftActionExp, CRAFT_MAX, FISH_BY_ID, sanitizeCrafting, trainFee, WOOD } from './crafting';
import { addToBag, equipError, isEquip, isMaterial, ITEMS, MATERIALS, rareWeapon, sanitizeInventory, SLOTS, type Inventory, type LootRoll } from './items';
import { exploredFromSave, exploredToSave } from './explore';
import { allianceFromSave, LEADERS } from './alliance';
import { JOB_IDS, jobReward, jobsFromSave } from './jobs';
import { meremorFromSave } from './meremor';
import { logFromSave } from './questlog';
import type { SavedChar } from './save';
import { baseId, isSoul, soulsIn, withSouls } from '../data/souls';
import { BOATS } from './shipyard';
import { ELLIE, INN, MARKET, OFFERS, PORT, STOCK, potionSellPrice, sellPrice } from './shop';
import { MACHINES } from './siegeworks';
import { sanitizeSkills } from './skilltree';
import { SMITH_RECIPES } from './smithing';
import type { Stash } from './stash';
import { DRAUGHT, stoneFaceFromSave } from './stoneface';
import { maxStake, payout } from './tavernsiege';

const G = BALANCE.guard;

/** to, co serwer rozdał postaci i czego jeszcze nie było w zapisie */
export interface Grants {
  exp: number; gold: number; hp: number; mp: number;
  items: Record<string, number>;
  /** materiały wydane wcześniej (zapłata za budowę idzie w osobnym zapisie niż gotowa łódź) */
  spent: Record<string, number>;
  /** złoto wydane bez towaru (stawka w karczmie) */
  staked: number;
  /** niewykorzystany czas gry (s): zbieractwo, rekiny, statek piracki, karczma, rzemiosło */
  gather: number; hunt: number; pirate: number; play: number; craft: number;
}
export const newGrants = (): Grants => ({ exp: 0, gold: 0, hp: 0, mp: 0, items: {}, spent: {}, staked: 0, gather: G.start, hunt: 0, pirate: 0, play: G.start, craft: G.start });

/** upływ czasu gry (postać w świecie) */
export function addTime(g: Grants, dt: number) {
  for (const k of ['gather', 'hunt', 'pirate', 'play', 'craft'] as const) g[k] = Math.min(G.bank, (g[k] ?? 0) + dt);
}
/** część łupu z potwora w kolejności z ziemi (src/game/loot.ts): złoto, mikstury, przedmiot, materiały; null – cały łup */
export function addLoot(g: Grants, r: LootRoll, part: number | null = null) {
  const parts: (() => void)[] = [() => { g.gold += r.gold; }];
  const item = (id: string) => () => { g.items[id] = (g.items[id] ?? 0) + 1; };
  if (r.hpPot) parts.push(() => { g.hp++; });
  if (r.mpPot) parts.push(() => { g.mp++; });
  if (r.item) parts.push(item(r.item));
  for (const id of r.mats ?? []) parts.push(item(id));
  if (part === null) for (const f of parts) f(); else parts[part]?.();
}

/** całe doświadczenie postaci od poziomu 1 */
export function totalExp(level: number, exp: number): number {
  let n = exp;
  for (let l = 1; l < Math.min(level, MAX_LEVEL); l++) n += EXP_TO_NEXT[l];
  return n;
}
/** statek piracki (liczy go klient): za każdy pełny czas odrodzenia – PD za pirata i statek oraz złoto */
const PIRATE = { exp: BALANCE.mobs.pirate.exp + BALANCE.mobs.pirate_ship.exp, gold: BALANCE.pirates.gold };
const raids = (g: Grants) => Math.floor((g.pirate ?? 0) / G.pirate);

/** najwyższy poziom, jaki postać może teraz mieć (zapis + rozdane doświadczenie) – widzą go inni gracze i party */
export function reachable(c: Pick<SavedChar, 'level' | 'exp'>, g: Grants): number {
  const p = { level: c.level, exp: c.exp };
  gainExp(p, g.exp + Math.floor(g.hunt / G.shark) * BALANCE.mobs.shark.exp + raids(g) * PIRATE.exp);
  return p.level;
}

const PRICE: Record<string, number> = {};
for (const o of [...OFFERS, ...PORT, ...MARKET, ...ELLIE, ...INN, ...Object.values(STOCK).flat()]) {
  const id = o.arrows ? 'arrows' : o.pot ? `${o.pot}Pot` : o.item ?? o.mat;
  if (id) PRICE[id] = Math.min(PRICE[id] ?? Infinity, o.arrows ? o.price / o.arrows : o.price);
}
const GATHER: Record<string, number> = { iron_ore: G.iron_ore, lentil: G.lentil, flowers: G.flowers, berries: G.berries, toadstool: G.toadstool,
  ...Object.fromEntries(WOOD.map((w) => [w.id, G.wood])), ...Object.fromEntries(Object.keys(FISH_BY_ID).map((id) => [id, G.fish])) };
const WOOD_LVL = Object.fromEntries(WOOD.map((w) => [w.id, w.lvl]));

/** przepisy: co z czego powstaje (od najbardziej złożonych) */
const RECIPES: { out: string; n: number; from: Record<string, number>; exp?: number }[] = [
  ...BOATS.flatMap((b) => [0, 1, 2, 3].map((k) => ({ out: b.out(k), n: 1, from: b.mats, exp: b.exp * 1.5 }))),
  ...MACHINES.flatMap((b) => [0, 1, 2, 3].map((k) => ({ out: b.out(k), n: 1, from: b.mats, exp: b.exp * 1.5 }))),
  { out: 'calm_draught', n: 1, from: Object.fromEntries(DRAUGHT.map((id) => [id, 1])) },
  ...SMITH_RECIPES.map((r) => ({ out: r.out, n: r.qty('masterwork'), from: { iron_bar: r.bars } })),
  { out: 'iron_bar', n: 1, from: { iron_ore: BALANCE.mining.orePerBar } },
];
const ORDER = RECIPES.map((r) => r.out);
type Count = Record<string, number>;
const add = (c: Count, id: string, n: number) => { c[id] = (c[id] ?? 0) + n; };
function count(inv: Inventory, stash: Stash, arrows: number): Count {
  const c: Count = { hpPot: inv.hpPot, mpPot: inv.mpPot, arrows };
  for (const id of [...Object.values(inv.eq), ...inv.bag, ...stash.items]) if (id) for (const part of id.split('+')) add(c, part, 1);     // przedmiot i jego dusze osobno
  for (const m of MATERIALS) add(c, m, inv.mats[m]);
  return c;
}
/** dusze siedzące w przedmiotach: `przedmiot+dusza` → ile */
function sockets(inv: Inventory, stash: Stash): Count {
  const c: Count = {};
  for (const id of [...Object.values(inv.eq), ...inv.bag, ...stash.items]) if (id) for (const s of soulsIn(id)) add(c, `${baseId(id)}+${s}`, 1);
  return c;
}
/** ile dusz wyjęto: zniknęły z przedmiotu, ale nie razem z nim (sprzedany przedmiot zabiera dusze ze sobą) */
function extracted(was: Count, now: Count, have: Count, wish: Count, granted: Count): number {
  const out: Count = {};
  for (const k of Object.keys(was)) if (was[k] > (now[k] ?? 0)) add(out, soulsIn(k)[0], was[k] - (now[k] ?? 0));
  return Object.entries(out).reduce((n, [s, k]) => n + Math.max(0, k - Math.max(0, (have[s] ?? 0) + (granted[s] ?? 0) - (wish[s] ?? 0))), 0);
}
const worth = (id: string) => (id === 'arrows' ? 0 : id === 'hpPot' || id === 'mpPot' ? potionSellPrice() : sellPrice(id));

const QUEST = { liwia: { gold: 100, item: 'ring2', exp: 300 } };
const STAGES = { liwia: ['none', 'active', 'book', 'done'], stoneface: ['none', 'active', 'town'], meremor: ['none', 'active', 'scroll', 'done'] };
interface Reward { exp: number; gold: number; items: Count; /** skrzynie: dowolny przedmiot poziomu 2–3 */ wild: number; /** PD ścinania (Gorm) */ woodcutting: number }

/** zadania: skończonych nie da się cofnąć (ani oddać drugi raz); nagroda za to, co właśnie się skończyło */
function quests(prev: unknown, next: unknown, cls: SavedChar['cls'], race: SavedChar['race'], chests: Record<string, number>): { q: Record<string, unknown>; r: Reward } {
  const P = (prev && typeof prev === 'object' ? prev : {}) as Record<string, any>, N = (next && typeof next === 'object' ? next : {}) as Record<string, any>;
  const r: Reward = { exp: 0, gold: 0, items: {}, wild: 0, woodcutting: 0 };
  const rank = (k: keyof typeof STAGES, o: unknown) => Math.max(0, STAGES[k].indexOf((o as { stage?: string } | undefined)?.stage ?? 'none'));
  const later = (k: keyof typeof STAGES) => (rank(k, N[k]) >= rank(k, P[k]) ? N[k] : P[k]);
  const q: Record<string, unknown> = { siege: N.siege };
  const kills = Number.isFinite(N.liwia?.kills) ? Math.max(0, Math.floor(N.liwia.kills)) : 0;
  q.liwia = rank('liwia', N.liwia) >= rank('liwia', P.liwia) ? { stage: STAGES.liwia[rank('liwia', N.liwia)], kills } : P.liwia;
  if (rank('liwia', q.liwia) === 3 && rank('liwia', P.liwia) < 3) { r.exp += QUEST.liwia.exp; r.gold += QUEST.liwia.gold; add(r.items, QUEST.liwia.item, 1); }
  q.meremor = meremorFromSave({ meremor: later('meremor') });
  if (rank('meremor', q.meremor) === 3 && rank('meremor', P.meremor) < 3) { r.exp += BALANCE.meremor.exp; r.gold += BALANCE.meremor.gold; add(r.items, 'town_scroll', BALANCE.meremor.scrolls); }
  const a = stoneFaceFromSave(P), b = stoneFaceFromSave({ stoneface: later('stoneface') }), S = BALANCE.stoneface;
  b.parcel = Math.max(a.parcel, b.parcel) as typeof b.parcel;
  b.coach = Math.max(a.coach, b.coach) as typeof b.coach;
  if (b.parcel === 2 && a.parcel < 2) { r.gold += S.parcelGold; r.exp += S.parcelExp; }
  if (b.coach === 2 && a.coach < 2) { r.gold += S.cureGold; r.exp += S.cureExp; }
  q.stoneface = b;
  // sojusz siedmiu ras: rozmów i oddanego rozdziału nie da się cofnąć; nagroda za każdą nową rozmowę i za powrót do Odrica
  const u0 = allianceFromSave(P), u1 = allianceFromSave(N), steps = ['none', 'active', 'reported'], W = BALANCE.alliance;
  const met = LEADERS.map((l) => l.race).filter((x) => u0.met.includes(x) || u1.met.includes(x));
  q.alliance = { stage: steps[Math.max(steps.indexOf(u0.stage), steps.indexOf(u1.stage))], met };
  r.exp += W.talkExp * (met.length - u0.met.length);
  if (u1.stage === 'reported' && u0.stage !== 'reported') { r.exp += W.exp; r.gold += W.gold; }
  q.ghost = { chest: !!P.ghost?.chest || !!N.ghost?.chest, map: !!P.ghost?.map || !!N.ghost?.map };
  if (N.ghost?.chest && !P.ghost?.chest) {
    r.gold += 1000;
    for (const id of ['spyglass', 'sea_map']) add(r.items, id, 1);
    add(r.items, rareWeapon(cls, race), 1);
  }
  // zlecenia Walle'a i Gorma: skończone zostaje skończone, nagroda raz; dziennik i odkryta mapa – tylko poprawny zapis
  const j0 = jobsFromSave(P), j1 = jobsFromSave(N), at = ['none', 'active', 'done'];
  for (const id of JOB_IDS) {
    if (at.indexOf(j1[id].stage) < at.indexOf(j0[id].stage)) j1[id] = j0[id];
    if (j1[id].stage !== 'done' || j0[id].stage === 'done') continue;
    const w = jobReward(id, cls, race);
    r.exp += w.exp; r.gold += w.gold; r.woodcutting += w.woodcutting;
    for (const [k, n] of Object.entries(w.items)) add(r.items, k, n);
  }
  q.jobs = j1;
  q.log = logFromSave(N);
  q.map = exploredToSave(exploredFromSave(N));
  const had = new Set<string>(Array.isArray(P.chests) ? P.chests : []), now = new Set<string>(had);
  for (const id of Array.isArray(N.chests) ? N.chests : []) {
    if (typeof id !== 'string' || now.has(id) || !Object.hasOwn(chests, id)) continue;
    now.add(id);
    const C = BALANCE.dungeonChest, L = chests[id];
    r.gold += C.gold * (L + 1);
    r.wild++;
    add(r.items, 'hpPot', C.potions + L);
    add(r.items, 'mpPot', C.potions + L);
  }
  q.chests = [...now];
  return { q, r };
}

export interface Audit { char: SavedChar; stash: Stash; grants: Grants; /** co obcięto (do dziennika i komunikatu) */ denied: string[] }

/** chests – skrzynie w podziemiach: id → poziom podziemi; stashNext null – skrzynia przy fontannie bez zmian */
export function audit(prev: SavedChar, next: SavedChar, stashPrev: Stash, stashNext: Stash | null, grants: Grants, chests: Record<string, number>): Audit {
  const g: Grants = structuredClone(grants), denied: string[] = [], { race, cls } = prev;
  const stash: Stash = { items: [...(stashNext ?? stashPrev).items] };
  const pInv = sanitizeInventory(prev.inv, cls, race), inv0 = sanitizeInventory(next.inv ?? prev.inv, cls, race);
  let inv = inv0;
  const arrows0 = prev.arrows ?? BALANCE.startArrows, int = (x: unknown) => (Number.isFinite(x) ? Math.max(0, Math.floor(x as number)) : 0);
  let arrows = next.arrows === undefined ? arrows0 : int(next.arrows);
  const { q, r } = quests(prev.quests, next.quests, cls, race, chests);

  // ---------------------------------------------------------------- poziom, punkty atrybutów, umiejętności
  const t0 = totalExp(prev.level, prev.exp), want = totalExp(next.level, int(next.exp));
  const hunted = Math.floor(g.hunt / G.shark) * BALANCE.mobs.shark.exp, raid = raids(g);
  const got = Math.max(0, Math.min(want - t0, r.exp + g.exp + hunted + raid * PIRATE.exp));
  if (want - t0 > got) denied.push(`exp ${want - t0 - got}`);
  const over = Math.max(0, got - r.exp), fromMobs = Math.min(g.exp, over);
  g.exp -= fromMobs;
  const fromSharks = Math.min(hunted, over - fromMobs);
  g.hunt -= Math.ceil(fromSharks / BALANCE.mobs.shark.exp) * G.shark;
  const sunk = Math.ceil((over - fromMobs - fromSharks) / PIRATE.exp);   // tyle wypraw potrzeba na resztę PD
  const p = { level: prev.level, exp: prev.exp };
  gainExp(p, got);
  const ups = p.level - prev.level;

  // ---------------------------------------------------------------- przedmioty: ile mogło przybyć i za co
  const have = count(pInv, stashPrev, arrows0), wish0 = count(inv, stash, arrows);
  let wish = wish0;
  for (const [id, n] of Object.entries(r.items)) add(have, id, n);
  g.items.hpPot = g.hp; g.items.mpPot = g.mp;
  let wild = r.wild, cost = 0;
  const tv0 = (prev.tavern ?? {}) as Count, tv1 = (next.tavern ?? {}) as Count;
  const games = Math.min(Math.max(0, int(tv1.games) - int(tv0.games)), Math.floor(g.play / G.game)), wins = Math.min(games, Math.max(0, int(tv1.wins) - int(tv0.wins)));
  g.play -= games * G.game;
  const won = Math.min(wins * payout(maxStake()), payout(g.staked));
  const surplus = () => Object.keys(have).reduce((s, id) => s + Math.max(0, have[id] - (wish[id] ?? 0)) * worth(id), 0);
  const pool = () => Object.entries(g.items).reduce((s, [id, n]) => s + n * worth(id), 0);
  const purse = () => prev.gold + r.gold + g.gold + raid * PIRATE.gold + won + surplus() + pool() - cost;

  // ---------------------------------------------------------------- atrybuty i umiejętności: tyle punktów, ile daje poziom;
  // odebranie sobie punktu albo rangi to reset u Dagastusa – kosztuje (bez złota zostaje poprzedni rozdział)
  const was = fitAllocation(race, cls, prev.level, prev.alloc).alloc;
  let alloc = fitAllocation(race, cls, p.level, { ...was, ...next.alloc }).alloc;
  if (sumAttrs({ ...was, ...next.alloc }) > attrBudget(race, cls, p.level)) { alloc = was; denied.push('attribute points'); }
  const skSum = (s: { ranks: object; points: number }) => Object.values(s.ranks).reduce((a: number, b) => a + (b as number), 0) + s.points;
  const sk0 = sanitizeSkills(prev.skills, cls, race, prev.level), skLimit = skSum(sk0) + ups * BALANCE.skillPointsPerLevel;
  const kept = { ranks: sk0.ranks, points: sk0.points + ups * BALANCE.skillPointsPerLevel };
  let skills = sanitizeSkills(next.skills ?? prev.skills, cls, race, p.level);
  if (skSum(skills) > skLimit) { skills = kept; denied.push('skill points'); }
  const forgot = (Object.keys(sk0.ranks) as (keyof typeof sk0.ranks)[]).some((k) => (skills.ranks[k] ?? 0) < (sk0.ranks[k] ?? 0));
  if (forgot || (Object.keys(was) as AttrId[]).some((k) => alloc[k] < was[k])) {
    if (purse() >= BALANCE.respec.price) cost += BALANCE.respec.price;
    else { alloc = was; skills = kept; denied.push('respec'); }
  }
  // nowa fryzura u stylistki (z nowego wyglądu wchodzą tylko włosy)
  let look = prev.look;
  const cut = restyle(race, prev.look, next.look ?? {});
  if (!sameHair(cut, prev.look)) {
    if (purse() >= BALANCE.stylist.price) { cost += BALANCE.stylist.price; look = cut; } else denied.push('hairstyle');
  }
  const points = freePoints(race, cls, p.level, alloc), attrs = addAttrs(baseAttributes(race, cls), alloc);

  // wyjęcie duszy z przedmiotu kosztuje; bez złota rzeczy zostają tam, gdzie były
  const pulled = extracted(sockets(pInv, stashPrev), sockets(inv, stash), have, wish, g.items) * BALANCE.souls.extract;
  if (pulled > 0) {
    if (purse() >= pulled) cost += pulled;
    else { inv = structuredClone(pInv); stash.items = [...stashPrev.items]; wish = count(inv, stash, arrows); denied.push('soul'); }
  }

  const crafting = sanitizeCrafting(next.crafting ?? prev.crafting), craft0 = sanitizeCrafting(prev.crafting);
  let craftBonus = 0;
  const missing = Object.keys(wish).filter((id) => wish[id] > (have[id] ?? 0));
  const ids = [...ORDER, ...missing.filter((id) => !ORDER.includes(id))];
  for (const id of ids) {
    let need = (wish[id] ?? 0) - (have[id] ?? 0);
    if (!(need > 0)) continue;
    const take = (n: number) => { add(have, id, n); need -= n; };
    const free = Math.min(need, g.items[id] ?? 0);
    if (free > 0) { g.items[id] -= free; take(free); }
    const d = ITEMS[id];
    if (need > 0 && wild > 0 && d && isEquip(d) && d.tier >= 2 && !d.quest) { const n = Math.min(need, wild); wild -= n; take(n); }
    const rec = RECIPES.find((x) => x.out === id);
    if (need > 0 && rec) {
      const stock = (m: string) => (g.spent[m] ?? 0) + (have[m] ?? 0) + (g.items[m] ?? 0);
      const times = Math.min(Math.ceil(need / rec.n), ...Object.entries(rec.from).map(([m, n]) => Math.floor(stock(m) / n)));
      for (const [m, n] of Object.entries(rec.from)) {
        let left = n * times;
        for (const s of [g.spent, have, g.items]) { const k = Math.min(left, s[m] ?? 0); if (k > 0) { s[m] -= k; left -= k; } }
      }
      craftBonus += (rec.exp ?? 0) * times;
      if (times > 0) take(Math.min(need, times * rec.n));
    }
    const sec = GATHER[id], lvl = FISH_BY_ID[id]?.lvl ?? WOOD_LVL[id] ?? 1, skill = FISH_BY_ID[id] ? craft0.fishing.lvl : WOOD_LVL[id] ? craft0.woodcutting.lvl : 1;
    if (need > 0 && sec && skill >= lvl) { const n = Math.min(need, Math.floor(g.gather / sec)); g.gather -= n * sec; take(n); }
    if (need > 0 && PRICE[id] !== undefined) { const n = Math.min(need, Math.max(0, Math.floor(purse() / PRICE[id] + 1e-6))); cost += n * PRICE[id]; take(n); }
    if (need <= 0) continue;
    denied.push(`${id} ×${need}`);
    wish[id] -= need;
    if (id === 'hpPot') inv.hpPot -= need;
    else if (id === 'mpPot') inv.mpPot -= need;
    else if (id === 'arrows') arrows -= need;
    else if (isMaterial(id)) {
      const n = Math.min(need, inv.mats[id]);
      inv.mats[id] -= n; need -= n;
      if (isSoul(id)) {                                                       // reszta siedzi w przedmiotach
        const strip = (x: string | null) => {
          while (x && need > 0 && soulsIn(x).includes(id)) { const s = soulsIn(x); s.splice(s.indexOf(id), 1); x = withSouls(baseId(x), s); need--; }
          return x;
        };
        for (const list of [inv.bag, stash.items]) for (let i = list.length - 1; i >= 0; i--) list[i] = strip(list[i]);
        for (const s of SLOTS) inv.eq[s] = strip(inv.eq[s]);
      }
    } else for (const list of [inv.bag, stash.items]) for (let i = list.length - 1; i >= 0 && need > 0; i--) if (list[i] && baseId(list[i]!) === id) { list[i] = null; need--; }
    if (d && !isMaterial(id)) for (const s of SLOTS) if (need > 0 && inv.eq[s] && baseId(inv.eq[s]!) === id) { inv.eq[s] = null; need--; }
  }

  // ---------------------------------------------------------------- rzemiosło: nauka kosztuje, doświadczenie w tempie czynności
  for (const id of CRAFTS) {
    const a = craft0[id], b = crafting[id];
    b.lvl = Math.max(a.lvl, b.lvl);
    const build = id === 'shipbuilding' || id === 'siegecraft', per = craftActionExp(Math.min(CRAFT_MAX, a.lvl), true);
    const max = build ? craftBonus : Math.floor(g.craft / G.craft) * per, gain = Math.max(0, Math.min(b.exp - a.exp, max + (id === 'woodcutting' ? r.woodcutting : 0)));
    if (b.exp - a.exp > gain) denied.push(`${id} exp`);
    if (!build) g.craft -= Math.ceil(Math.max(0, gain - (id === 'woodcutting' ? r.woodcutting : 0)) / per) * G.craft;
    b.exp = a.exp + gain;
    while (b.lvl > a.lvl && b.exp < CRAFT_EXP[b.lvl - 1]) { b.lvl--; denied.push(`${id} level`); }
    for (let l = a.lvl + 1; l <= b.lvl; l++) cost += trainFee(l);
  }

  // ---------------------------------------------------------------- złoto
  let gold = int(next.gold);
  const most = Math.max(0, Math.floor(purse() + 1e-6));
  if (gold > most) { denied.push(`gold ${gold - most}`); gold = most; }
  let due = gold - (prev.gold + r.gold - cost);                   // ile trzeba wyjaśnić sprzedażą, łupem i wygraną
  let plunder = 0;
  if (due > 0) {
    const w = Math.min(due, won); due -= w; g.staked = Math.max(0, g.staked - w / 1.5);
    due -= Math.min(due, surplus());
    const l = Math.min(due, g.gold); due -= l; g.gold -= l;
    const b = Math.min(due, raid * PIRATE.gold); due -= b; plunder = Math.ceil(b / PIRATE.gold);
    for (const id of Object.keys(g.items).sort((a, b) => worth(b) - worth(a))) while (due > 0.5 && g.items[id] > 0) { g.items[id]--; due -= worth(id); }
    if (due < 0) g.gold += Math.floor(-due);                      // reszta ze sprzedaży zostaje na łup leżący na ziemi
  } else {
    g.staked = Math.min(20_000, g.staked - due);
    for (const id of Object.keys(have)) {
      const rest = have[id] - (wish[id] ?? 0);
      if (rest <= 0) continue;
      if (isMaterial(id)) g.spent[id] = Math.min(500, (g.spent[id] ?? 0) + rest);
    }
  }
  g.pirate = Math.max(0, (g.pirate ?? 0) - Math.max(sunk, plunder) * G.pirate);
  g.hp = g.items.hpPot; g.mp = g.items.mpPot;
  delete g.items.hpPot; delete g.items.mpPot;
  for (const m of [g.items, g.spent]) for (const k of Object.keys(m)) if (!(m[k] > 0)) delete m[k];

  // założone rzeczy muszą pasować do klasy i poziomu
  for (const s of SLOTS) { const id = inv.eq[s]; if (id && equipError(ITEMS[id], p.level, cls, race, attrs) && addToBag(inv, id)) { inv.eq[s] = null; denied.push(`equip ${id}`); } }

  const pos = next.pos && [next.pos.cx, next.pos.cy, next.pos.u, next.pos.v].every(Number.isFinite) ? next.pos : prev.pos;
  const char: SavedChar = { ...prev, look, pos, level: p.level, exp: p.exp, alloc, points, skills, gold, arrows, inv, quests: q as SavedChar['quests'], crafting,
    tavern: { games: int(tv0.games) + games, wins: int(tv0.wins) + wins, losses: int(tv0.losses) + games - wins } as SavedChar['tavern'],
    ...(next.map !== undefined ? { map: next.map } : {}), ...(next.binds ? { binds: next.binds } : {}) };
  return { char, stash, grants: g, denied };
}
