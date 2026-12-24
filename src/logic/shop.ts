// Sklep w mieście: kupno strzał i butów, skup przedmiotów i mikstur za 25% wartości. Czysta logika.
import { BALANCE } from '../data/balance';
import type { ClassId } from './character';
import { ITEMS, addToBag, type Inventory, type MaterialId } from './items';

export const SELL_RATE = BALANCE.sellRate;
export const POTION_VALUE = BALANCE.potionValue;
export const ARROW_PACK = BALANCE.arrowPack;

export interface Offer { id: string; name: string; price: number; desc: string; item?: string; arrows?: number; cls?: ClassId; /** materiał / jedzenie (licznik) */ mat?: MaterialId; /** mikstura zdrowia albo many */ pot?: 'hp' | 'mp' }

export const OFFERS: Offer[] = [
  { id: 'arrows', name: `Arrows ×${ARROW_PACK}`, price: BALANCE.prices.arrows, desc: 'Hunters and Bards use 1 arrow per shot.', arrows: ARROW_PACK, cls: 'hunter' },
  { id: 'town_scroll', name: ITEMS.town_scroll.name, price: BALANCE.townScroll.price, desc: ITEMS.town_scroll.desc ?? '', mat: 'town_scroll' },
  { id: 'flying_powder', name: ITEMS.flying_powder.name, price: BALANCE.flyingPowder.price, desc: ITEMS.flying_powder.desc ?? '', mat: 'flying_powder' },
  { id: 'boots1', name: ITEMS.boots1.name, price: BALANCE.prices.boots1, desc: 'Armor 5, +5% movement speed.', item: 'boots1' },
  { id: 'boots2', name: ITEMS.boots2.name, price: BALANCE.prices.boots2, desc: 'Armor 10, +10% movement speed. Requires level 3.', item: 'boots2' },
  { id: 'axe', name: ITEMS.axe.name, price: BALANCE.prices.axe, desc: 'Lets you chop down trees for wood (keep it in your backpack).', item: 'axe' },
  { id: 'rod', name: ITEMS.rod.name, price: BALANCE.prices.rod, desc: 'Lets you fish at fishing spots up to level 3 (keep it in your backpack).', item: 'rod' },
  { id: 'rod2', name: ITEMS.rod2.name, price: BALANCE.prices.rod2, desc: 'Fishing spots up to level 6.', item: 'rod2' },
  { id: 'rod3', name: ITEMS.rod3.name, price: BALANCE.prices.rod3, desc: 'Fishing spots up to level 10.', item: 'rod3' },
  { id: 'axe2', name: ITEMS.axe2.name, price: BALANCE.prices.axe2, desc: 'Fells trees up to level 6.', item: 'axe2' },
  { id: 'axe3', name: ITEMS.axe3.name, price: BALANCE.prices.axe3, desc: 'Fells trees up to level 10.', item: 'axe3' },
  { id: 'pick', name: ITEMS.pick.name, price: BALANCE.prices.pick, desc: 'Lets you mine iron ore around Stilden (keep it in your backpack).', item: 'pick' },
  { id: 'pick2', name: ITEMS.pick2.name, price: BALANCE.prices.pick2, desc: 'Ore deposits up to level 6.', item: 'pick2' },
  { id: 'pick3', name: ITEMS.pick3.name, price: BALANCE.prices.pick3, desc: 'Ore deposits up to level 10.', item: 'pick3' },
];

/** port (kapitan Borro): smoła i liny (liczniki) */
export const PORT: Offer[] = (Object.keys(BALANCE.port) as (keyof typeof BALANCE.port)[]).map((m) => ({
  id: m, name: ITEMS[m].name, price: BALANCE.port[m], desc: ITEMS[m].desc ?? '', mat: m as MaterialId,
}));

/** stragan na targu: jedzenie i kwiaty (liczniki) */
export const MARKET: Offer[] = (Object.keys(BALANCE.market) as (keyof typeof BALANCE.market)[]).map((m) => ({
  id: m, name: ITEMS[m].name, price: BALANCE.market[m], desc: ITEMS[m].desc ?? '', mat: m as MaterialId,
}));

/** bardka Ellie (po kwiatach – quest „The Stone Face”): tytoń fajkowy (licznik) i lutnia */
export const ELLIE: Offer[] = [
  { id: 'tobacco', name: ITEMS.tobacco.name, price: BALANCE.stoneface.tobacco, desc: ITEMS.tobacco.desc ?? '', mat: 'tobacco' },
  { id: 'lute', name: ITEMS.lute.name, price: BALANCE.stoneface.lute, desc: ITEMS.lute.desc ?? '', item: 'lute' },
];

/** karczmarz Bogumił: ale (zlecenie Walle'a – po kuflu dla każdego strażnika) */
export const INN: Offer[] = [{ id: 'ale', name: ITEMS.ale.name, price: BALANCE.jobs.ales.price, desc: ITEMS.ale.desc ?? '', mat: 'ale' }];

// ------------------------------------------------------------------ sklepy w Tornemii (interiors[].stock)
const T = BALANCE.tornemia;
/** wyposażenie danych miejsc, wszystkie poziomy: droższe im lepsze (bez przedmiotów z zadań) */
const gear = (slots: string[]): Offer[] => Object.values(ITEMS).filter((d) => slots.includes(d.slot) && !d.quest && !d.id.includes('+') && [1, 2, 3].includes(d.tier))
  .map((d) => ({ id: d.id, name: d.name, price: d.value * T.markup[d.tier - 1], desc: [d.min != null ? `Damage ${d.min}–${d.max}` : '', d.armor ? `Armor ${d.armor}` : '', d.level > 1 ? `requires level ${d.level}` : ''].filter(Boolean).join(', '), item: d.id }));
const goods = (id: string, price: number): Offer => ({ id, name: ITEMS[id].name, price, desc: ITEMS[id].desc ?? '', mat: id });
export const STOCK: Record<'weapons' | 'armour' | 'jewels' | 'alchemist', Offer[]> = {
  weapons: [OFFERS[0], ...gear(['weapon'])],
  armour: gear(['armor', 'helm', 'shield', 'legs', 'boots']),
  jewels: gear(['ring', 'amulet', 'gloves']),
  alchemist: [
    { id: 'hpPot', name: 'Health Potion', price: T.potion, desc: 'Restores 15% health.', pot: 'hp' },
    { id: 'mpPot', name: 'Mana Potion', price: T.potion, desc: 'Restores 15% mana.', pot: 'mp' },
    goods('town_scroll', BALANCE.townScroll.price), goods('tornemia_scroll', T.scroll), goods('flying_powder', BALANCE.flyingPowder.price),
  ],
};

const fromMarket = (...ids: string[]) => MARKET.filter((o) => ids.includes(o.id)), fromShop = (...ids: string[]) => OFFERS.filter((o) => ids.includes(o.id));
/** stragany na targu w Tornemii (FolkDef.shop); ceny jak na targu, w porcie i w sklepach */
export const STALLS: Record<string, Offer[]> = {
  fruit: fromMarket('apple', 'potato'),
  fish: [...fromMarket('fish'), ...fromShop('rod', 'rod2', 'rod3')],
  bakery: fromMarket('bread'),
  cloth: [...fromShop('boots1', 'boots2'), ...PORT.filter((o) => o.id === 'rope')],
  herbs: [...STOCK.alchemist.filter((o) => o.pot), ...fromMarket('flying_powder')],
  pottery: fromMarket('bottle', 'flowers'),
  tools: fromShop('axe', 'axe2', 'axe3', 'pick', 'pick2', 'pick3'),
};

export interface Wallet { gold: number; arrows: number; inv: Inventory; cls: ClassId }

/** kupno; zwraca błąd albo null (portfel zmieniony) */
export function buy(w: Wallet, offerId: string, offers: Offer[] = OFFERS): string | null {
  const o = offers.find((x) => x.id === offerId);
  if (!o) return 'No such item for sale.';
  if (o.cls && o.cls !== w.cls) return 'You don\'t need this (hunters only).';
  if (w.gold < o.price) return `You need ${o.price - w.gold} more gold.`;
  if (o.item && !addToBag(w.inv, o.item)) return 'Your backpack is full.';
  if (o.arrows) w.arrows += o.arrows;
  if (o.mat) w.inv.mats[o.mat]++;
  if (o.pot === 'hp') w.inv.hpPot++; else if (o.pot) w.inv.mpPot++;
  w.gold -= o.price;
  return null;
}

export const sellPrice = (itemId: string) => Math.max(1, Math.floor(ITEMS[itemId].value * SELL_RATE));
export const potionSellPrice = () => Math.floor(POTION_VALUE * SELL_RATE);

/** sprzedaż przedmiotu z plecaka; zwraca uzyskane złoto albo 0 */
export function sellBag(w: Wallet, bagIndex: number): number {
  const id = w.inv.bag[bagIndex];
  if (!id) return 0;
  const p = sellPrice(id);
  w.inv.bag[bagIndex] = null;
  w.gold += p;
  return p;
}

/** sprzedaż jednej mikstury */
export function sellPotion(w: Wallet, kind: 'hp' | 'mp'): number {
  if (kind === 'hp' ? w.inv.hpPot <= 0 : w.inv.mpPot <= 0) return 0;
  if (kind === 'hp') w.inv.hpPot--; else w.inv.mpPot--;
  const p = potionSellPrice();
  w.gold += p;
  return p;
}

/** sprzedaż jednej sztuki materiału (drewno, soczewica) */
export function sellMaterial(w: Wallet, id: MaterialId): number {
  if (!(w.inv.mats[id] > 0)) return 0;
  w.inv.mats[id]--;
  const p = sellPrice(id);
  w.gold += p;
  return p;
}

// ------------------------------------------------------------------ sprzedaż przeciąganiem (okno handlu)
/** wpis w oknie handlu: `bag:i` – przedmiot z plecaka, `pot:hp|mp` – mikstura, `mat:<id>` – materiał (1 sztuka) */
export const TRADE_SLOTS = 18;

/** ile sztuk danego klucza leży już w oknie handlu */
const inTrade = (trade: string[], key: string) => trade.filter((k) => k === key).length;

/** czy klucz da się dołożyć do okna handlu (przedmiot istnieje, stos ma jeszcze wolne sztuki, jest miejsce) */
export function canAddToTrade(inv: Inventory, trade: string[], key: string): boolean {
  // miejsca liczone po rodzajach (stos mikstur / ryb zajmuje jedno miejsce)
  if (!trade.includes(key) && new Set(trade).size >= TRADE_SLOTS) return false;
  const [k, v] = key.split(':');
  if (k === 'bag') return !!inv.bag[Number(v)] && !trade.includes(key);
  if (k === 'pot') return (v === 'hp' ? inv.hpPot : v === 'mp' ? inv.mpPot : 0) > inTrade(trade, key);
  if (k === 'mat') return (inv.mats[v as MaterialId] ?? 0) > inTrade(trade, key);
  return false;
}

/** cena jednego wpisu okna handlu */
export function tradePrice(inv: Inventory, key: string): number {
  const [k, v] = key.split(':');
  if (k === 'bag') { const id = inv.bag[Number(v)]; return id ? sellPrice(id) : 0; }
  if (k === 'pot') return potionSellPrice();
  if (k === 'mat') return sellPrice(v);
  return 0;
}

/** suma za całe okno handlu */
export const tradeTotal = (inv: Inventory, trade: string[]) => trade.reduce((s, k) => s + tradePrice(inv, k), 0);

/** sprzedaż wszystkiego z okna handlu; zwraca uzyskane złoto (wpisy, których już nie ma, są pomijane) */
export function sellTrade(w: Wallet, trade: string[]): number {
  let got = 0;
  for (const key of trade) {
    const [k, v] = key.split(':');
    got += k === 'bag' ? sellBag(w, Number(v)) : k === 'pot' ? sellPotion(w, v as 'hp' | 'mp') : k === 'mat' ? sellMaterial(w, v as MaterialId) : 0;
  }
  return got;
}

// ------------------------------------------------------------------ kupno przeciąganiem (koszyk)
/** koszyk: id ofert (1 sztuka / paczka strzał na wpis); miejsca liczone po rodzajach, do CART_MAX sztuk jednego rodzaju */
export const CART_SLOTS = 12;
export const CART_MAX = 99;

/** czy ofertę da się dołożyć do koszyka (istnieje, jest miejsce, nie przekracza CART_MAX sztuk) */
export function canAddToCart(cart: string[], id: string, offers: Offer[] = OFFERS): boolean {
  if (!offers.some((o) => o.id === id)) return false;
  if (cart.includes(id)) return cart.filter((k) => k === id).length < CART_MAX;
  return new Set(cart).size < CART_SLOTS;
}

/** czy towar można kupić w ilości (strzały, jedzenie – nie przedmioty ekwipunku) */
export const stackOffer = (o: Offer) => !o.item;

/** wpisy pogrupowane po kluczu, w kolejności pierwszego wystąpienia: [klucz, liczba] */
export function groupKeys(keys: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m];
}

/** suma ceny koszyka */
export const cartTotal = (cart: string[], offers: Offer[] = OFFERS) =>
  cart.reduce((s, id) => s + (offers.find((o) => o.id === id)?.price ?? 0), 0);

/**
 * kupno całego koszyka: najpierw sprawdzenie złota na całość, potem kolejno; przy pełnym plecaku reszta zostaje
 * w koszyku. Zwraca kupione wpisy (indeksy koszyka) i ewentualny błąd.
 */
export function buyCart(w: Wallet, cart: string[], offers: Offer[] = OFFERS): { bought: number[]; err: string | null } {
  if (!cart.length) return { bought: [], err: 'The basket is empty.' };
  const total = cartTotal(cart, offers);
  if (w.gold < total) return { bought: [], err: `You need ${total - w.gold} more gold.` };
  const bought: number[] = [];
  for (let i = 0; i < cart.length; i++) {
    const err = buy(w, cart[i], offers);
    if (err) return { bought, err };
    bought.push(i);
  }
  return { bought, err: null };
}
