// Sklep w mieście: kupno strzał i butów, skup przedmiotów i mikstur za 25% wartości. Czysta logika.
import { BALANCE } from '../data/balance';
import type { ClassId } from './character';
import { ITEMS, addToBag, type Inventory, type MaterialId } from './items';

export const SELL_RATE = BALANCE.sellRate;
export const POTION_VALUE = BALANCE.potionValue;
export const ARROW_PACK = BALANCE.arrowPack;

export interface Offer { id: string; name: string; price: number; desc: string; item?: string; arrows?: number; cls?: ClassId; /** materiał / jedzenie (licznik) */ mat?: MaterialId }

export const OFFERS: Offer[] = [
  { id: 'arrows', name: `Arrows ×${ARROW_PACK}`, price: BALANCE.prices.arrows, desc: 'Hunters use 1 arrow per shot.', arrows: ARROW_PACK, cls: 'hunter' },
  { id: 'boots1', name: ITEMS.boots1.name, price: BALANCE.prices.boots1, desc: 'Armor 5, +5% movement speed.', item: 'boots1' },
  { id: 'boots2', name: ITEMS.boots2.name, price: BALANCE.prices.boots2, desc: 'Armor 10, +10% movement speed. Requires level 3.', item: 'boots2' },
  { id: 'axe', name: ITEMS.axe.name, price: BALANCE.prices.axe, desc: 'Lets you chop down trees for wood (keep it in your backpack).', item: 'axe' },
  { id: 'rod', name: ITEMS.rod.name, price: BALANCE.prices.rod, desc: 'Lets you fish at fishing spots up to level 3 (keep it in your backpack).', item: 'rod' },
  { id: 'rod2', name: ITEMS.rod2.name, price: BALANCE.prices.rod2, desc: 'Fishing spots up to level 6.', item: 'rod2' },
  { id: 'rod3', name: ITEMS.rod3.name, price: BALANCE.prices.rod3, desc: 'Fishing spots up to level 10.', item: 'rod3' },
  { id: 'axe2', name: ITEMS.axe2.name, price: BALANCE.prices.axe2, desc: 'Fells trees up to level 6.', item: 'axe2' },
  { id: 'axe3', name: ITEMS.axe3.name, price: BALANCE.prices.axe3, desc: 'Fells trees up to level 10.', item: 'axe3' },
];

/** stragan na targu: jedzenie i kwiaty (liczniki) */
export const MARKET: Offer[] = (Object.keys(BALANCE.market) as (keyof typeof BALANCE.market)[]).map((m) => ({
  id: m, name: ITEMS[m].name, price: BALANCE.market[m], desc: ITEMS[m].desc ?? '', mat: m as MaterialId,
}));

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
