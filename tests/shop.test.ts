import { describe, expect, it } from 'vitest';
import { BAG_SIZE, ITEMS, startInventory } from '../src/logic/items';
import { TRADE_SLOTS, buy, canAddToTrade, potionSellPrice, sellBag, sellPotion, sellPrice, sellTrade, tradeTotal, type Wallet } from '../src/logic/shop';

const wallet = (gold: number, cls: 'warrior' | 'hunter' = 'hunter'): Wallet => ({ gold, arrows: 0, inv: startInventory(cls), cls });

describe('sklep', () => {
  it('kupno strzał: 100 za 10 zł, tylko łowca', () => {
    const w = wallet(25);
    expect(buy(w, 'arrows')).toBeNull();
    expect([w.gold, w.arrows]).toEqual([15, 100]);
    expect(buy(wallet(100, 'warrior'), 'arrows')).toMatch(/hunters only/);
  });

  it('kupno butów do plecaka, brak złota, pełny plecak', () => {
    const w = wallet(60, 'warrior');
    expect(buy(w, 'boots1')).toBeNull();
    expect(w.gold).toBe(10);
    expect(w.inv.bag).toContain('boots1');
    expect(buy(w, 'boots2')).toMatch(/need 240 more gold/);
    const full = wallet(500);
    full.inv.bag = Array(BAG_SIZE).fill('helm1');
    expect(buy(full, 'boots1')).toMatch(/backpack is full/);
    expect(full.gold).toBe(500);
  });

  it('skup za 25% wartości', () => {
    expect(sellPrice('armor3')).toBe(Math.floor(ITEMS.armor3.value / 4));
    const w = wallet(0);
    w.inv.bag[2] = 'sword2';
    expect(sellBag(w, 2)).toBe(40);
    expect(w.inv.bag[2]).toBeNull();
    expect(w.gold).toBe(40);
    expect(sellBag(w, 2)).toBe(0);
  });

  it('skup mikstur', () => {
    const w = wallet(0);
    w.inv.hpPot = 1;
    expect(sellPotion(w, 'hp')).toBe(potionSellPrice());
    expect(sellPotion(w, 'hp')).toBe(0);
    expect(w.inv.hpPot).toBe(0);
  });
});

describe('okno handlu (sprzedaż przeciąganiem)', () => {
  it('dokłada tylko istniejące przedmioty i sztuki, suma i sprzedaż wszystkiego', () => {
    const inv = startInventory('warrior'); inv.bag.fill(null); inv.hpPot = 0; inv.mpPot = 0;
    inv.bag[0] = 'armor3';
    inv.hpPot = 2;
    inv.mats.wood = 1;
    const t: string[] = [];
    for (const k of ['bag:0', 'bag:0', 'bag:1', 'pot:hp', 'pot:hp', 'pot:hp', 'mat:wood', 'mat:wood']) if (canAddToTrade(inv, t, k)) t.push(k);
    expect(t).toEqual(['bag:0', 'pot:hp', 'pot:hp', 'mat:wood']);
    const total = tradeTotal(inv, t);
    expect(total).toBe(sellPrice('armor3') + 2 * potionSellPrice() + sellPrice('wood'));
    const w = { gold: 0, arrows: 0, inv, cls: 'warrior' as const };
    expect(sellTrade(w, t)).toBe(total);
    expect(w.gold).toBe(total);
    expect(inv.bag[0]).toBeNull();
    expect(inv.hpPot).toBe(0);
    expect(inv.mats.wood).toBe(0);
  });
  it('najwyżej TRADE_SLOTS rodzajów (stos zajmuje jedno miejsce)', () => {
    const inv = startInventory('warrior'); inv.bag.fill(null); inv.hpPot = 0; inv.mpPot = 0;
    inv.mats.wood = 99;
    const t: string[] = [];
    for (let i = 0; i < 30; i++) if (canAddToTrade(inv, t, 'mat:wood')) t.push('mat:wood');
    expect(t.length).toBe(30);
    for (let i = 0; i < TRADE_SLOTS + 5; i++) { inv.bag[i] = 'boots1'; if (canAddToTrade(inv, t, `bag:${i}`)) t.push(`bag:${i}`); }
    expect(new Set(t).size).toBe(TRADE_SLOTS);
  });
});

describe('koszyk (kupno przeciąganiem)', () => {
  it('kupuje wszystko naraz, sprawdza złoto na całość i miejsce', async () => {
    const { buyCart, cartTotal, canAddToCart, CART_SLOTS, OFFERS } = await import('../src/logic/shop');
    const w = wallet(10_000), inv = w.inv, before = inv.bag.filter(Boolean);
    const cart = ['boots1', 'rod', 'arrows'];
    expect(cartTotal(cart)).toBe(cart.reduce((s, id) => s + OFFERS.find((o) => o.id === id)!.price, 0));
    const r = buyCart(w, cart);
    expect(r).toEqual({ bought: [0, 1, 2], err: null });
    expect(w.gold).toBe(10_000 - cartTotal(cart));
    expect(inv.bag.filter(Boolean)).toEqual([...before, 'boots1', 'rod']);
    expect(w.arrows).toBe(OFFERS.find((o) => o.id === 'arrows')!.arrows);
    const poor = wallet(1, 'warrior');
    expect(buyCart(poor, ['boots1']).bought).toEqual([]);
    expect(poor.gold).toBe(1);
    const full = OFFERS.slice(0, CART_SLOTS).map((o) => o.id);
    expect(canAddToCart(full, full[0])).toBe(true);
    expect(canAddToCart(Array(99).fill('arrows'), 'arrows')).toBe(false);
    expect(canAddToCart([], 'nope')).toBe(false);
  });
});
