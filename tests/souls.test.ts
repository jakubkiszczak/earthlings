import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { SOULS, withSouls } from '../src/data/souls';
import { baseAttributes, defaultLook } from '../src/logic/character';
import { audit, newGrants } from '../src/logic/guard';
import { computeStats, describe as tip, equipFromBag, isMaterial, ITEMS, rollLoot, sanitizeInventory, soulSlots, startInventory, unequip, type Inventory } from '../src/logic/items';
import type { SavedChar } from '../src/logic/save';
import { startSkills } from '../src/logic/skilltree';
import { buy, sellBag, sellMaterial, sellPrice } from '../src/logic/shop';
import { extractSoul, socketError, socketSoul } from '../src/logic/souls';
import { parseStash } from '../src/logic/stash';
import { toolReach } from '../src/logic/crafting';

const hero = () => baseAttributes('human', 'warrior');
const inv = (f: (i: Inventory) => void = () => undefined) => { const i = startInventory('warrior'); f(i); return i; };

describe('dusze potworów', () => {
  it('bonusy z listy autora', () => {
    const got = (id: string, gear: 'weapon' | 'helm') => {
      const i = inv((x) => { x.eq.weapon = 'sword3'; x.eq.helm = 'helm3'; x.mats[id] = 1; }), a = computeStats(hero(), i);
      expect(socketSoul(i, id, { eq: gear })).toBeTruthy();
      expect(i.mats[id]).toBe(0);
      const b = computeStats(hero(), i);
      return { agi: b.attrs.agi - a.attrs.agi, vit: b.attrs.vit - a.attrs.vit, luc: b.luck - a.luck, hp: b.hpMax > a.hpMax, dmg: b.poisonDmg, res: b.poisonRes };
    };
    expect(got('soul_wolf', 'helm')).toMatchObject({ agi: 2, vit: 0 });
    expect(got('soul_skeleton', 'weapon')).toMatchObject({ vit: 2, hp: true });
    expect(got('soul_zombie', 'weapon')).toMatchObject({ res: 10, dmg: 0 });
    expect(got('soul_vampire', 'helm')).toMatchObject({ vit: 5 });
    expect(got('soul_bandit', 'helm')).toMatchObject({ luc: 2 });
    expect(got('soul_scorpion', 'weapon')).toMatchObject({ dmg: 10, res: 0 });
    expect(got('soul_scorpion', 'helm')).toMatchObject({ dmg: 0, res: 10 });
  });

  it('sloty: 1, 2, 3 wg poziomu, broń dwuręczna o jeden więcej, najwyżej 4', () => {
    expect(['sword1', 'sword2', 'sword3', 'staff1', 'bow3', 'maxe3', 'axe', 'apple'].map((id) => soulSlots(ITEMS[id]))).toEqual([1, 2, 3, 2, 4, 4, 0, 0]);
    const i = inv((x) => { x.mats.soul_wolf = 3; x.bag[0] = 'axe'; });
    expect(socketSoul(i, 'soul_wolf', { eq: 'weapon' })).toBe('sword1+soul_wolf');
    expect(socketError(i, 'soul_wolf', { eq: 'weapon' })).toContain('no free soul slot');
    expect(socketError(i, 'soul_wolf', { bag: 0 })).toBeTruthy();
    expect(socketError(i, 'soul_zombie', { eq: 'weapon' })).toBeTruthy();
    expect(i.mats.soul_wolf).toBe(2);
  });

  it('dusza należy do egzemplarza: przeżywa zdjęcie, założenie i zapis, a zmyślony zapis odpada', () => {
    const i = inv((x) => { x.mats.soul_wolf = 1; });
    socketSoul(i, 'soul_wolf', { eq: 'weapon' });
    unequip(i, 'weapon');
    expect(i.bag[0]).toBe('sword1+soul_wolf');
    expect(equipFromBag(i, 0, 1, 'warrior')).toBeNull();
    const back = sanitizeInventory(JSON.parse(JSON.stringify(i)), 'warrior');
    expect(back.eq.weapon).toBe('sword1+soul_wolf');
    expect(tip(ITEMS[back.eq.weapon!], 1, 'warrior')).toContain('Wolf Soul: +2 Agility');
    for (const bad of ['sword1+soul_wolf+soul_wolf', 'sword1+soul_dragon', 'sword1+', 'axe+soul_wolf', 'nic+soul_wolf', 'sword3+soul_wolf+soul_bandit']) expect(bad in ITEMS, bad).toBe(false);
    expect(parseStash(JSON.stringify({ items: ['sword1+soul_wolf', 'sword1+soul_x'] })).items.slice(0, 2)).toEqual(['sword1+soul_wolf', null]);
    expect(toolReach(['maxe2+soul_wolf'], 'axe')).toBe(6);
  });

  it('szansa 0,05% niezależnie od Szczęścia; każda dusza kosztuje w sklepie 1 złoto', () => {
    expect(BALANCE.souls.chance).toBe(0.0005);
    for (const s of SOULS) {
      expect(isMaterial(s.id)).toBe(true);
      expect(sellPrice(s.id)).toBe(1);
      const last = (v: number) => { let n = 0; const count = () => { n++; return 0.99; }; rollLoot(s.mob, 999, count); const at = n; n = 0; return rollLoot(s.mob, 999, () => (++n === at ? v : 0.99)); };
      expect(last(0.00049).mats).toContain(s.id);
      expect(last(0.0005).mats ?? []).not.toContain(s.id);
    }
    const w = { gold: 0, arrows: 0, cls: 'warrior' as const, inv: inv((x) => { x.mats.soul_wolf = 1; x.bag[0] = 'sword2+soul_wolf'; }) };
    expect(sellMaterial(w, 'soul_wolf')).toBe(1);
    expect(sellBag(w, 0)).toBe(sellPrice('sword2'));
    expect(buy(w, 'soul_wolf')).toBeTruthy();
  });

  it('wyjęcie kosztuje 10 000 złota i oddaje duszę', () => {
    const w = { gold: 9_999, inv: inv((x) => { x.eq.weapon = 'sword3+soul_bandit+soul_wolf'; }) };
    expect(extractSoul(w, 'soul_wolf', { eq: 'weapon' })).toBe('You need 1 more gold.');
    w.gold = 10_500;
    expect(extractSoul(w, 'soul_vampire', { eq: 'weapon' })).toBeTruthy();
    expect(extractSoul(w, 'soul_wolf', { eq: 'weapon' })).toBeNull();
    expect(w).toMatchObject({ gold: 500, inv: { eq: { weapon: 'sword3+soul_bandit' }, mats: { soul_wolf: 1 } } });
  });
});

describe('dusze a strażnik zapisu', () => {
  const char = (gold: number, f: (i: Inventory) => void): SavedChar => ({
    id: 'a', name: 'Anna', race: 'human', cls: 'warrior', look: defaultLook('human'), alloc: { str: 0, dex: 0, agi: 0, vit: 0, ene: 0, luc: 0 }, level: 30, exp: 0, gold, points: 0, pos: null, created: 0, played: 0,
    skills: startSkills('warrior', 'human'), arrows: 0, inv: inv(f) });
  const edit = (c: SavedChar, gold: number, f: (i: Inventory) => void): SavedChar => { const n = structuredClone(c); n.gold = gold; f(n.inv as Inventory); return n; };
  const st = () => parseStash(null), run = (a: SavedChar, b: SavedChar, g = newGrants()) => audit(a, b, st(), st(), g, {});
  const I = (c: SavedChar) => c.inv as Inventory;

  it('dusza z łupu, włożenie za darmo, wymyślona odpada', () => {
    const c = char(0, () => undefined), g = newGrants(); g.items.soul_wolf = 1;
    expect(run(c, edit(c, 0, (i) => { i.mats.soul_wolf = 1; }), g).denied).toEqual([]);
    expect(run(c, edit(c, 0, (i) => { i.eq.weapon = 'sword1+soul_wolf'; }), g).denied).toEqual([]);
    const fake = run(c, edit(c, 0, (i) => { i.eq.weapon = 'sword1+soul_wolf'; }));
    expect(fake.denied).toEqual(['soul_wolf ×1']);
    expect(I(fake.char).eq.weapon).toBe('sword1');
    const loose = char(0, (i) => { i.mats.soul_wolf = 1; }), twice = run(loose, edit(loose, 0, (i) => { i.eq.weapon = 'sword1+soul_wolf'; }));
    expect(twice.denied).toEqual(['soul_wolf ×1']);
    expect(I(twice.char)).toMatchObject({ eq: { weapon: 'sword1+soul_wolf' }, mats: { soul_wolf: 0 } });     // zostaje jedna
  });

  it('wyjęcie: serwer pobiera 10 000 złota, bez złota nic się nie rusza', () => {
    const own = (i: Inventory) => { i.bag[0] = 'sword3+soul_vampire+soul_wolf'; }, out = (i: Inventory) => { i.bag[0] = 'sword3+soul_wolf'; i.mats.soul_vampire = 1; };
    const rich = char(12_000, own);
    expect(run(rich, edit(rich, 2_000, out))).toMatchObject({ denied: [], char: { gold: 2_000 } });
    expect(run(rich, edit(rich, 12_000, out)).char.gold).toBe(2_000);
    const poor = char(500, own), no = run(poor, edit(poor, 500, out));
    expect(no.denied).toContain('soul');
    expect(I(no.char).bag[0]).toBe('sword3+soul_vampire+soul_wolf');
    expect(I(no.char).mats.soul_vampire).toBe(0);
    // przełożenie prosto do innego przedmiotu to też wyjęcie
    const two = char(500, (i) => { own(i); i.bag[1] = 'helm3'; });
    expect(run(two, edit(two, 500, (i) => { i.bag[0] = 'sword3+soul_wolf'; i.bag[1] = 'helm3+soul_vampire'; })).denied).toContain('soul');
  });

  it('sprzedaż przedmiotu z duszą i przeniesienie go do skrzyni nic nie kosztują', () => {
    const c = char(500, (i) => { i.bag[0] = withSouls('sword3', ['soul_wolf']); }), p = sellPrice('sword3');
    expect(run(c, edit(c, 500 + p, (i) => { i.bag[0] = null; }))).toMatchObject({ denied: [], char: { gold: 500 + p } });
    const s = st(); s.items[0] = 'sword3+soul_wolf';
    expect(audit(c, edit(c, 500, (i) => { i.bag[0] = null; }), st(), s, newGrants(), {})).toMatchObject({ denied: [], char: { gold: 500 } });
  });
});
