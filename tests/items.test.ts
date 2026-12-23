import { describe, expect, it } from 'vitest';
import { meleeReach, seeded } from '../src/logic/combat';
import {
  BAG_SIZE, ITEMS, addToBag, describe as describe_, computeStats, equipError, equipFromBag, rollLoot, sanitizeInventory, startInventory, unequip,
} from '../src/logic/items';

const base = { str: 22, dex: 10, agi: 0, vit: 22, ene: 10, luc: 0 };

describe('przedmioty', () => {
  it('jest 26 przedmiotów (w tym 3 laski i 3 maczugi) + pierścień Liwii, 3 siekiery, 3 wędki, 10 rodzajów drewna, soczewica, 5 rodzajów jedzenia/kwiatów 30 gatunków ryb , Super Potion i 4 katapulty i 4 balony; każdy z wartością', () => {
    expect(Object.keys(ITEMS)).toHaveLength(158);      // + jad skorpiona, ale; + bronie nowych klas: kastety, sztylety, kusze, różdżki, młoty (po 3)      // + zwój powrotu do miasta      // + quest kamiennej twarzy: tytoń, butelka, jagody, muchomor, mikstura, lutnia      // + kilofy (3), ruda, sztaba, gwoździe, smoła, lina, łodzie (4 + 1), luneta, mapa;      // + 18 przedmiotów minotaura
    expect(ITEMS.ring2).toMatchObject({ luck: 3, quest: true });
    for (const d of Object.values(ITEMS)) expect(d.value).toBeGreaterThan(0);
  });

  it('wymagania klasy i poziomu', () => {
    expect(equipError(ITEMS.bow1, 1, 'warrior')).toMatch(/Hunters only/);
    expect(equipError(ITEMS.sword3, 3, 'warrior')).toMatch(/level 5/);
    expect(equipError(ITEMS.helm1, 1, 'hunter')).toBeNull();
  });
});

describe('ekwipunek', () => {
  it('start: wojownik z krótkim mieczem, łowca z krótkim łukiem', () => {
    expect(startInventory('warrior').eq.weapon).toBe('sword1');
    expect(startInventory('hunter').eq.weapon).toBe('bow1');
    expect(startInventory('hunter').bag).toHaveLength(BAG_SIZE);
  });

  it('zakładanie z plecaka zamienia z założonym, zdejmowanie wraca do plecaka', () => {
    const inv = startInventory('warrior');
    addToBag(inv, 'sword2');
    expect(equipFromBag(inv, 0, 3, 'warrior')).toBeNull();
    expect(inv.eq.weapon).toBe('sword2');
    expect(inv.bag[0]).toBe('sword1');
    expect(unequip(inv, 'weapon')).toBeNull();
    expect(inv.eq.weapon).toBeNull();
    expect(inv.bag.filter(Boolean).sort()).toEqual(['sword1', 'sword2']);
  });

  it('pełny plecak', () => {
    const inv = startInventory('warrior');
    for (let i = 0; i < BAG_SIZE; i++) expect(addToBag(inv, 'helm1')).toBe(true);
    expect(addToBag(inv, 'helm1')).toBe(false);
    expect(unequip(inv, 'weapon')).toMatch(/backpack is full/);
  });

  it('statystyki: pancerz, Zręczność z rękawic, Szczęście, +10% HP, szybkość z butów, broń', () => {
    const inv = startInventory('warrior');
    Object.assign(inv.eq, { armor: 'armor2', helm: 'helm1', shield: 'shield1', boots: 'boots2', gloves: 'gloves1', ring: 'ring1', amulet: 'amulet1' });
    const s = computeStats(base, inv);
    expect(s.armor).toBe(35 + 5 + 5 + 10);
    expect(s.attrs.dex).toBe(15);
    expect(s.luck).toBe(5);
    expect(s.hpMax).toBe(Math.round((100 + 220) * 1.1));
    expect(s.speed).toBeCloseTo(1.1);
    expect(s.weapon).toMatchObject({ min: 10, max: 10 });
    inv.eq.weapon = null;
    expect(computeStats(base, inv).weapon).toMatchObject({ min: 0, max: 0, fists: true });
  });

  it('Zręczność: do 30 bez zmian szybkości, potem +3% za każde 10', () => {
    const inv = startInventory('hunter');
    expect(computeStats({ ...base, dex: 30 }, inv).speed).toBeCloseTo(1);
    expect(computeStats({ ...base, dex: 39 }, inv).speed).toBeCloseTo(1);
    expect(computeStats({ ...base, dex: 40 }, inv).speed).toBeCloseTo(1.03);
    expect(computeStats({ ...base, dex: 60 }, inv).speed).toBeCloseTo(1.09);
    inv.eq.boots = 'boots1';
    expect(computeStats({ ...base, dex: 40 }, inv).speed).toBeCloseTo(1.08);
  });

  it('zapis: nieznane i błędne przedmioty są pomijane', () => {
    const inv = sanitizeInventory({ eq: { weapon: 'sword2', helm: 'sword1', ring: 'xyz' }, bag: ['armor1', 'zlo', null], hpPot: 3, mpPot: -1 }, 'warrior');
    expect(inv.eq.weapon).toBe('sword2');
    expect(inv.eq.helm).toBeNull();
    expect(inv.eq.ring).toBeNull();
    expect(inv.bag.slice(0, 3)).toEqual(['armor1', null, null]);
    expect([inv.hpPot, inv.mpPot]).toEqual([3, 0]);
    expect(sanitizeInventory(null, 'hunter').eq.weapon).toBe('bow1');
  });
});

describe('łup', () => {
  it('złoto 1–20, mikstury ok. 20% i 15%, przedmioty rzadko', () => {
    const rng = seeded(42);
    let gold = 0, hp = 0, mp = 0, items = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const l = rollLoot('skeleton', 0, rng);
      expect(l.gold).toBeGreaterThanOrEqual(1);
      expect(l.gold).toBeLessThanOrEqual(20);
      gold += l.gold; hp += +l.hpPot; mp += +l.mpPot; items += +!!l.item;
    }
    expect(gold / N).toBeGreaterThan(9.5);
    expect(gold / N).toBeLessThan(11.5);
    expect(hp / N).toBeCloseTo(0.2, 1);
    expect(mp / N).toBeCloseTo(0.15, 1);
    expect(items / N).toBeCloseTo(0.04, 1);
  });

  it('Szczęście zwiększa złoto', () => {
    const a = rollLoot('wolf', 0, () => 0.999), b = rollLoot('wolf', 10, () => 0.999);
    expect(b.gold).toBeGreaterThan(a.gold);
  });
});

describe('narzędzia i materiały', () => {
  it('siekiery nie da się założyć, materiały to liczniki (nie zajmują plecaka)', () => {
    const inv = startInventory('warrior');
    addToBag(inv, 'axe');
    expect(equipFromBag(inv, 0, 1, 'warrior')).toMatch(/Tools/);
    expect(inv.mats).toMatchObject({ wood: 0, oak_wood: 0, lentil: 0, fish: 0, apple: 0, f_bleak: 0, f_shark: 0 });
    expect(Object.keys(inv.mats)).toHaveLength(10 + 6 + 30 + 5 + 8 + 1 + 1 + 1 + 1 + 1 + 1 + 6);   // + ruda, sztaba, gwoździe, smoła, lina; tytoń, butelka, jagody, muchomor, mikstura; 6 dusz
    const s = sanitizeInventory({ ...inv, bag: ['wood', 'axe'], mats: { wood: 3, lentil: -1 } }, 'warrior');
    expect(s.bag[0]).toBeNull();
    expect(s.bag[1]).toBe('axe');
    expect(s.mats).toMatchObject({ wood: 3, lentil: 0, fish: 0 });
  });
});

describe('zasięg broni wręcz', () => {
  it('krótki miecz 1 kafel, długi miecz 2, topór 1, długi topór 2; pięści 1 – w tekselach 34 / 66', () => {
    expect([ITEMS.sword1.reach, ITEMS.sword2.reach, ITEMS.sword3.reach]).toEqual([1, 2, 2]);
    expect([ITEMS.maxe1.reach, ITEMS.maxe2.reach, ITEMS.mace1.reach]).toEqual([1, 2, 1]);
    expect(meleeReach(null)).toBe(34);
    expect(meleeReach({ reach: 2 })).toBe(66);
    expect(meleeReach({ reach: 3 })).toBe(98);
    expect(describe_(ITEMS.sword2, 3, 'warrior')).toMatch(/Reach: 2 tiles/);
  });
});
