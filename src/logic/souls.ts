// Dusze w wyposażeniu: wkładanie i wyjmowanie (czysta logika; bonusy liczy items.ts, uczciwość zapisu – guard.ts).
import { BALANCE } from '../data/balance';
import { baseId, isSoul, SOUL_BY_ID, soulsIn, withSouls } from '../data/souls';
import { isEquip, ITEMS, soulSlots, type Inventory, type Slot } from './items';

/** miejsce przedmiotu: założony albo w plecaku */
export type ItemAt = { eq: Slot } | { bag: number };
export const itemAt = (inv: Inventory, at: ItemAt): string | null => ('eq' in at ? inv.eq[at.eq] : inv.bag[at.bag]) ?? null;
const put = (inv: Inventory, at: ItemAt, id: string) => { if ('eq' in at) inv.eq[at.eq] = id; else inv.bag[at.bag] = id; };

/** powód, dla którego duszy nie da się włożyć, albo null */
export function socketError(inv: Inventory, soul: string, at: ItemAt): string | null {
  const id = itemAt(inv, at), d = id ? ITEMS[id] : undefined;
  if (!isSoul(soul) || !(inv.mats[soul] > 0)) return 'You do not have this soul.';
  if (!d || !isEquip(d)) return 'Souls can only be set in weapons, armor and jewelry.';
  const n = soulSlots(d);
  return soulsIn(d.id).length >= n ? `${d.name} has no free soul slot (${n} of ${n} used).` : null;
}
/** wkłada duszę; zwraca nowy identyfikator przedmiotu albo null */
export function socketSoul(inv: Inventory, soul: string, at: ItemAt): string | null {
  if (socketError(inv, soul, at)) return null;
  const old = itemAt(inv, at)!, id = withSouls(baseId(old), [...soulsIn(old), soul]);
  inv.mats[soul]--;
  put(inv, at, id);
  return id;
}
/** wyjęcie jednej duszy za opłatą (Loftus w Tornemii); zwraca błąd albo null */
export function extractSoul(w: { gold: number; inv: Inventory }, soul: string, at: ItemAt): string | null {
  const old = itemAt(w.inv, at), left = old ? soulsIn(old) : [], i = left.indexOf(soul), price = BALANCE.souls.extract;
  if (!old || i < 0) return `There is no ${SOUL_BY_ID[soul]?.name ?? 'such soul'} in this item.`;
  if (w.gold < price) return `You need ${price - w.gold} more gold.`;
  left.splice(i, 1);
  w.gold -= price;
  w.inv.mats[soul]++;
  put(w.inv, at, withSouls(baseId(old), left));
  return null;
}
