import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { attrBudget, defaultLook, EXP_TO_NEXT, resetAlloc, sumAttrs } from '../src/logic/character';
import { addLoot, audit, newGrants, reachable, totalExp, type Grants } from '../src/logic/guard';
import { startInventory, type Inventory } from '../src/logic/items';
import type { SavedChar } from '../src/logic/save';
import { sellPrice } from '../src/logic/shop';
import { startSkills } from '../src/logic/skilltree';
import { parseStash } from '../src/logic/stash';

const char = (o: Partial<SavedChar> = {}, f?: (i: Inventory) => void): SavedChar => {
  const inv = startInventory('warrior'); f?.(inv);
  return { id: 'a', name: 'Anna', race: 'human', cls: 'warrior', look: defaultLook('human'), alloc: { str: 4, dex: 2, agi: 0, vit: 4, ene: 0, luc: 0 }, level: 1, exp: 0, gold: 0, points: 0, pos: null, created: 0, played: 0,
    skills: startSkills('warrior', 'human'), arrows: 0, ...o, inv };
};
const edit = (c: SavedChar, o: Partial<SavedChar> = {}, f?: (i: Inventory) => void): SavedChar => { const n = structuredClone(c); f?.(n.inv as Inventory); return Object.assign(n, o); };
const none = parseStash(null), chests = { cave1_0: 1 };
const run = (a: SavedChar, b: SavedChar, g: Partial<Grants> = {}) => audit(a, b, none, null, { ...newGrants(), ...g }, chests);
const inv = (c: SavedChar) => c.inv as Inventory;

describe('strażnik postępu', () => {
  it('bez zmian nic nie obcina', () => { const c = char({ gold: 50 }); const r = run(c, c); expect(r.denied).toEqual([]); expect(r.char).toMatchObject({ level: 1, gold: 50, exp: 0 }); });

  it('doświadczenie i złoto tylko rozdane przez serwer; nadwyżka obcięta', () => {
    const c = char(), g = newGrants(); g.hunt = 0;
    addLoot(g, { gold: 7, hpPot: true, mpPot: false, item: 'sword2', mats: ['bread'] }); g.exp = 40;
    const ok = audit(c, edit(c, { exp: 40, gold: 7 }, (i) => { i.hpPot = 1; i.bag[0] = 'sword2'; i.mats.bread = 1; }), none, null, g, chests);
    expect(ok.denied).toEqual([]);
    expect(ok.grants).toMatchObject({ exp: 0, gold: 0, hp: 0, items: {} });
    // drugi raz to samo już nie przejdzie
    const again = audit(ok.char, edit(ok.char, { exp: 80, gold: 900 }, (i) => { i.bag[1] = 'sword2'; i.hpPot = 9; }), none, null, ok.grants, chests);
    expect(again.char).toMatchObject({ exp: 40, gold: 7 });
    expect(inv(again.char).bag.filter((x) => x === 'sword2')).toHaveLength(1);
    expect(inv(again.char).hpPot).toBe(1);
  });

  it('podrobiony poziom, punkty i umiejętności wracają do stanu z serwera', () => {
    const c = char(), r = run(c, edit(c, { level: 50, exp: 5, points: 400, skills: { ranks: {}, points: 90 }, alloc: { str: 90, dex: 2, agi: 0, vit: 4, ene: 0, luc: 0 } }), { hunt: 0 });
    expect(r.char.level).toBe(1);
    expect(r.char.alloc).toEqual(c.alloc);
    expect(r.char.points).toBe(0);
    expect((r.char.skills as { points: number }).points).toBe(0);
  });

  it('awans z rozdanego doświadczenia daje punkty', () => {
    const c = char(), need = EXP_TO_NEXT[1], g = { ...newGrants(), exp: need, hunt: 0 };
    expect(reachable(c, g)).toBe(2);
    const r = audit(c, edit(c, { level: 2, exp: 0, points: attrBudget('human', 'warrior', 2) - 10, skills: { ranks: (c.skills as { ranks: object }).ranks, points: BALANCE.skillPointsPerLevel } }), none, null, g, chests);
    expect(r.denied).toEqual([]);
    expect(r.char).toMatchObject({ level: 2, points: attrBudget('human', 'warrior', 2) - 10 });
    expect(totalExp(2, 0)).toBe(need);
  });

  it('fryzura u stylistki: tylko włosy i tylko za 300 złota', () => {
    const c = char({ gold: 500 }), look = { ...c.look, hairColor: 'red' as const };
    const ok = run(c, edit(c, { look, gold: 200 }));
    expect(ok.denied).toEqual([]);
    expect(ok.char.look).toMatchObject({ hairColor: 'red', skin: c.look.skin });
    expect(ok.char.gold).toBe(200);
    // zmiana bez zapłaty: serwer sam pobiera opłatę; bez złota – dawna fryzura
    expect(run(c, edit(c, { look })).char).toMatchObject({ gold: 200, look: { hairColor: 'red' } });
    const poor = char({ gold: 100 }), no = run(poor, edit(poor, { look }));
    expect(no.denied).toContain('hairstyle');
    expect(no.char.look).toEqual(poor.look);
    // reszta wyglądu nie do zmiany
    expect(run(c, edit(c, { look: { ...c.look, gender: 'female', skin: 'pale' } as unknown as typeof c.look })).char.look).toEqual(c.look);
  });

  it('reset atrybutów i umiejętności kosztuje 3000 złota; bez złota zostaje poprzedni rozdział', () => {
    const sk = { ranks: { power: 3 }, points: 27 }, c = char({ level: 30, gold: BALANCE.respec.price, skills: sk });
    const alloc = resetAlloc('human', 'warrior'), fresh = { alloc, skills: { ranks: { power: 1 }, points: 29 } };
    const ok = run(c, edit(c, { ...fresh, gold: 0 }));
    expect(ok.denied).toEqual([]);
    expect(ok.char.alloc).toEqual(alloc);
    expect(ok.char.gold).toBe(0);
    expect(ok.char.points).toBe(attrBudget('human', 'warrior', 30) - sumAttrs(alloc));
    expect(run(c, edit(c, fresh)).char.gold).toBe(0);                          // „darmowy” reset i tak kosztuje
    const poor = char({ level: 30, gold: 0, skills: sk }), no = run(poor, edit(poor, fresh));
    expect(no.denied).toContain('respec');
    expect(no.char.alloc).toEqual(poor.alloc);
    expect(no.char.skills).toMatchObject({ ranks: { power: 3 } });
  });

  it('sklep: zakup kosztuje, sprzedaż płaci tyle, ile w sklepie', () => {
    const c = char({ gold: BALANCE.prices.axe });
    expect(run(c, edit(c, { gold: 0 }, (i) => { i.bag[0] = 'axe'; })).denied).toEqual([]);
    expect(run(c, edit(c, {}, (i) => { i.bag[0] = 'axe'; })).char.gold).toBe(0);                  // towar bez zapłaty
    const s = char({}, (i) => { i.bag[0] = 'armor3'; }), p = sellPrice('armor3');
    expect(run(s, edit(s, { gold: p }, (i) => { i.bag[0] = null; })).denied).toEqual([]);
    expect(run(s, edit(s, { gold: p + 500 }, (i) => { i.bag[0] = null; })).char.gold).toBe(p);
  });

  it('skrzynia przy fontannie: przełożenie nie tworzy ani nie gubi rzeczy', () => {
    const c = char({}, (i) => { i.bag[0] = 'armor3'; }), st = parseStash(null); st.items[0] = 'armor3';
    const moved = audit(c, edit(c, {}, (i) => { i.bag[0] = null; }), none, st, newGrants(), chests);
    expect(moved.denied).toEqual([]);
    expect(moved.stash.items[0]).toBe('armor3');
    expect(audit(c, c, none, st, newGrants(), chests).denied).toHaveLength(1);                    // kopia
  });

  it('nagroda za zadanie i skrzynię tylko raz; skończonego zadania nie da się cofnąć', () => {
    const c = char({ quests: { liwia: { stage: 'book', kills: 10 } } });
    const a = run(c, edit(c, { exp: 0, gold: 100, quests: { liwia: { stage: 'done', kills: 10 } } }, (i) => { i.bag[0] = 'ring2'; }));
    expect(a.denied).toEqual([]);
    const back = run(a.char, edit(a.char, { quests: { liwia: { stage: 'book', kills: 10 } } }));
    expect((back.char.quests as { liwia: { stage: string } }).liwia.stage).toBe('done');
    const ch = run(c, edit(c, { gold: 400, quests: { chests: ['cave1_0', 'zmyślona'] } }, (i) => { i.bag[0] = 'sword3'; i.hpPot = 2; i.mpPot = 2; }));
    expect(ch.denied).toEqual([]);
    expect((ch.char.quests as { chests: string[] }).chests).toEqual(['cave1_0']);
    expect(run(ch.char, edit(ch.char, { gold: 800 })).char.gold).toBe(400);
  });

  it('rzemiosło: łódź z materiałów wydanych w poprzednim zapisie, gwoździe ze sztab', () => {
    const c = char({ gold: 50 }, (i) => { i.mats.wood = 20; i.mats.nails = 60; i.mats.tar = 2; });
    const paid = run(c, edit(c, { gold: 0 }, (i) => { i.mats.wood = i.mats.nails = i.mats.tar = 0; }));
    const built = audit(paid.char, edit(paid.char, {}, (i) => { i.bag[0] = 'rowboat4'; }), none, null, paid.grants, chests);
    expect(built.denied).toEqual([]);
    expect(audit(built.char, edit(built.char, {}, (i) => { i.bag[1] = 'rowboat4'; }), none, null, built.grants, chests).denied).toHaveLength(1);
    // rozbita łódź przepada – nie wraca z niczego
    const sunk = audit(built.char, edit(built.char, {}, (i) => { i.bag[0] = null; }), none, null, built.grants, chests);
    expect(audit(sunk.char, edit(sunk.char, {}, (i) => { i.bag[0] = 'rowboat4'; }), none, null, sunk.grants, chests).denied).toHaveLength(1);
    const b = char({}, (i) => { i.mats.iron_bar = 1; });
    expect(run(b, edit(b, {}, (i) => { i.mats.iron_bar = 0; i.mats.nails = 60; })).denied).toEqual([]);
    expect(inv(run(b, edit(b, {}, (i) => { i.mats.nails = 60; })).char).mats.iron_bar).toBe(0);   // sztaba musi zniknąć
  });

  it('zbieractwo w tempie gry i do poziomu umiejętności', () => {
    const c = char(), many = edit(c, {}, (i) => { i.mats.wood = 1000; i.mats.f_shark = 1; }), r = run(c, many, { gather: 100 });
    expect(inv(r.char).mats.wood).toBe(Math.floor(100 / BALANCE.guard.wood));
    expect(inv(r.char).mats.f_shark).toBe(0);
  });

  it('gra w karczmie: wygrana do podwójnej stawki minus udział karczmy', () => {
    const c = char({ gold: 100, tavern: { games: 0, wins: 0, losses: 0 } }), paid = run(c, edit(c, { gold: 75 }));   // stawka 25 (najwyższa ze Striderem)
    const won = (gold: number) => audit(paid.char, edit(paid.char, { gold, tavern: { games: 1, wins: 1, losses: 0 } }), none, null, paid.grants, chests);
    expect(won(120).char.gold).toBeGreaterThan(100);
    expect(won(5000).char.gold).toBeLessThanOrEqual(125);
  });
});
