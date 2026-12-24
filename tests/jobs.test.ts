import { LEADERS, newAlliance } from '../src/logic/alliance';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { CAMPS } from '../src/data/structures';
import { CLASSES, defaultLook, RACES, classAllowed, type ClassId, type Race } from '../src/logic/character';
import { exploredFromSave, exploredToSave, reveal, seenAt, seenInCell } from '../src/logic/explore';
import { audit, newGrants } from '../src/logic/guard';
import { seeded } from '../src/logic/combat';
import { classOk, ITEMS, rareWeapon, rollLoot, startInventory, type Inventory } from '../src/logic/items';
import { gormDialog, innDialog, jobKill, jobReady, jobReward, jobsFromSave, logsToGive, walleDialog } from '../src/logic/jobs';
import { logFromSave, questEntries } from '../src/logic/questlog';
import type { SavedChar } from '../src/logic/save';
import { startSkills } from '../src/logic/skilltree';
import { parseStash } from '../src/logic/stash';
import { newStoneFace } from '../src/logic/stoneface';
import { onTownWall, WALL, wallHit } from '../src/logic/townwall';

const ctx = (have: Record<string, number> = {}, guards = 10) => ({ count: (id: string) => have[id] ?? 0, guards });

describe('zlecenia Walle\'a i Gorma', () => {
  it('wilki i szkielety: licznik tylko w trakcie zlecenia, do 20', () => {
    const s = jobsFromSave(null);
    expect(jobKill(s, 'wolf', [0, 0])).toBeNull();
    s.beasts.stage = 'active';
    for (let i = 0; i < 25; i++) { jobKill(s, 'wolf', [0, 0]); jobKill(s, 'zombie', [0, 0]); }
    expect(s.beasts.n).toEqual({ wolf: 20 });
    expect(jobReady('beasts', s, ctx())).toBe(false);
    for (let i = 0; i < 20; i++) jobKill(s, 'skeleton', [0, 0]);
    expect(jobReady('beasts', s, ctx())).toBe(true);
  });
  it('obóz pada po trzech bandytach; trzeba trzech różnych', () => {
    const s = jobsFromSave(null); s.camps.stage = 'active';
    const kill = (k: number, n: number) => { for (let i = 0; i < n; i++) jobKill(s, 'bandit', [CAMPS[k].g[0] + 40, CAMPS[k].g[1]]); };
    kill(0, 9); kill(1, 3); kill(2, 2);
    expect(jobReady('camps', s, ctx())).toBe(false);
    kill(2, 1);
    expect(jobReady('camps', s, ctx())).toBe(true);
  });
  it('drewno: dowolny rodzaj, oddaje najtańsze', () => {
    const have: Record<string, number> = { wood: 10, oak_wood: 8 };
    expect(logsToGive((id) => have[id] ?? 0)).toEqual({ wood: 10, oak_wood: 5 });
    const s = jobsFromSave(null); s.logs.stage = 'active';
    expect(jobReady('logs', s, ctx(have))).toBe(true);
    expect(gormDialog(s, ctx(have), 'warrior', 'human')!.choices[0].fx).toEqual([{ run: 'job:done:logs' }]);
  });
  it('Walle pokazuje niewykonane zlecenia; rzadka broń pasuje do każdej klasy i rasy', () => {
    const s = jobsFromSave(null);
    expect(walleDialog(s, ctx(), 'warrior', 'human')!.choices).toHaveLength(4);
    for (const id of ['beasts', 'camps', 'ales'] as const) s[id].stage = 'done';
    expect(walleDialog(s, ctx(), 'warrior', 'human')).toBeNull();
    for (const r of Object.keys(RACES) as Race[]) for (const c of Object.keys(CLASSES) as ClassId[]) if (classAllowed(r, c)) {
      const w = ITEMS[rareWeapon(c, r)];
      expect(w.tier).toBe(3); expect(classOk(w, c, r), `${r} ${c}`).toBe(true);
    }
  });
  it('dziennik: wpis z celem na mapie; zapis odporny na śmieci', () => {
    const jobs = jobsFromSave({ jobs: { camps: { stage: 'active', n: { 0: 3, '<x>': 4 } } } });
    const q = questEntries({ liwia: { stage: 'none', kills: 0, need: 10 }, sf: newStoneFace(), mere: { stage: 'active' }, ally: newAlliance(), jobs, cls: 'hunter', race: 'orc', count: () => 0, fishIds: [], guards: [], folk: () => [1, 2], staff: () => [3, 4], graveyard: [0, 0], berries: [], toadstools: [], scroll: [5, 6] });
    expect(q.map((x) => x.id)).toEqual(['meremor', 'camps']);
    expect(q[0].spots).toEqual([{ in: 'crypt2', at: [5, 6] }]);
    expect(q[1].spots).toHaveLength(CAMPS.length - 1);
    expect(logFromSave({ log: { off: ['camps', 'x', 'camps'], nav: 'y' } })).toEqual({ off: ['camps'], nav: null });
  });
  it('strażnik postępu przyznaje nagrody raz', () => {
    const inv = startInventory('warrior');
    const c = { id: 'a', name: 'Anna', race: 'human', cls: 'warrior', look: defaultLook('human'), alloc: { str: 4, dex: 2, agi: 0, vit: 4, ene: 0, luc: 0 }, level: 1, exp: 0, gold: 0, points: 0, pos: null, created: 0, played: 0,
      skills: startSkills('warrior', 'human'), arrows: 0, inv, quests: { jobs: { camps: { stage: 'active', n: {} }, logs: { stage: 'active', n: {} } } } } as unknown as SavedChar;
    const n = structuredClone(c), st = parseStash(null);
    n.gold = 1000; (n.inv as Inventory).bag[0] = 'sword3'; (n.inv as Inventory).bag[1] = 'axe2';
    n.crafting = { woodcutting: { lvl: 1, exp: 300 } };
    n.quests = { jobs: { camps: { stage: 'done', n: {} }, logs: { stage: 'done', n: {} } }, map: { '1,1': 'ff00000000000000', x: 'zz' }, log: { off: ['camps'], nav: null } };
    const g = { ...newGrants(), craft: 0, gather: 0 }, a = audit(c, n, st, null, g, {});
    expect(a.denied).toEqual([]);
    expect((a.char.quests as { map: object }).map).toEqual({ '1,1': 'ff00000000000000' });
    const again = structuredClone(a.char); again.gold = 2000; (again.quests as { jobs: { camps: { stage: string } } }).jobs.camps.stage = 'none';
    const b = audit(a.char, again, st, null, a.grants, {});
    expect(b.char.gold).toBe(1000);
    expect((b.char.quests as { jobs: { camps: { stage: string } } }).jobs.camps.stage).toBe('done');
    // sojusz ras: nagroda za rozdział raz, rozmów nie da się cofnąć
    const all = LEADERS.map((l) => l.race), W = BALANCE.alliance, m = structuredClone(b.char);
    m.quests = { ...(m.quests as object), alliance: { stage: 'reported', met: all } }; m.gold = b.char.gold + W.gold + 5000;
    const d = audit(b.char, m, st, null, b.grants, {});
    expect(d.char.gold).toBe(b.char.gold + W.gold);
    expect((d.char.quests as { alliance: object }).alliance).toEqual({ stage: 'reported', met: all });
    const back = structuredClone(d.char); back.quests = { ...(back.quests as object), alliance: { stage: 'active', met: ['elf'] } }; back.gold += 500;
    const e = audit(d.char, back, st, null, d.grants, {});
    expect([e.char.gold, (e.char.quests as { alliance: { stage: string } }).alliance.stage]).toEqual([d.char.gold, 'reported']);
  });
});

describe('nalewka Bogumiła', () => {
  it('zlecenie, jad ze skorpiona i nagroda', () => {
    const s = jobsFromSave(null);
    expect(innDialog(s, ctx(), 'warrior', 'human')!.choices.some((c) => JSON.stringify(c).includes('job:trade'))).toBe(true);
    s.venom.stage = 'active';
    expect(jobReady('venom', s, ctx())).toBe(false);
    expect(jobReady('venom', s, ctx({ scorpion_venom: 1 }))).toBe(true);
    s.venom.stage = 'done';
    expect(innDialog(s, ctx(), 'warrior', 'human')).toBeNull();
    const w = jobReward('venom', 'warrior', 'human');
    expect([w.gold, w.exp, w.items]).toEqual([2500, 2000, { ale: 10 }]);
  });
  it('jad wypada tylko ze skorpiona, ok. 5% razy', () => {
    let n = 0; const rng = seeded(5);
    for (let i = 0; i < 20000; i++) { if (rollLoot('scorpion', 0, rng).mats?.includes('scorpion_venom')) n++; if (rollLoot('worm', 0, rng).mats?.includes('scorpion_venom')) n = -1e9; }
    expect(n / 20000).toBeGreaterThan(0.04); expect(n / 20000).toBeLessThan(0.06);
  });
  it('ale: liczby z zamówienia', () => { expect(BALANCE.ale).toEqual({ time: 60, attrs: { vit: 10, dex: -10 }, dodge: -20 }); });
});

describe('odkrywanie mapy', () => {
  it('odsłania okolicę i przechodzi przez zapis', () => {
    const e = exploredFromSave(null);
    expect(reveal(e, -300, 640, 420)).toBe(true);
    expect(reveal(e, -300, 640, 420)).toBe(false);
    expect(seenAt(e, [-300, 640])).toBe(true); expect(seenAt(e, [900, 640])).toBe(false);
    const b = exploredFromSave({ map: exploredToSave(e) });
    expect(seenInCell(b, -1, 0)).toBe(seenInCell(e, -1, 0)); expect(seenAt(b, [-300, 640])).toBe(true);
  });
});

describe('mur Stilden a strzały', () => {
  it('mur zasłania, brama przepuszcza, na murze stoi się wysoko', () => {
    expect(wallHit([1580, 1400], [1580, 1250])).not.toBeNull();
    expect(wallHit([1920, 1400], [1920, 1250])).toBeNull();
    expect(wallHit([1580, 1500], [1700, 1500])).toBeNull();
    expect(onTownWall([1580, 1336], WALL.top)).toBe(true); expect(onTownWall([1580, 1336], 48)).toBe(false); expect(onTownWall([1900, 1700], 200)).toBe(false);
  });
  it('wymiary muru zgodne z generatorem świata', () => {
    const w = readFileSync('tools/worldgen.py', 'utf8');
    expect(w).toMatch(/TOWN_WALL = \(C \+ 56, 2 \* C - 56\)/);
    expect(WALL.a0).toBe(1280 + 56); expect(WALL.a1).toBe(2560 - 56);
  });
  it('oaza tam, gdzie w generatorze pustyni', () => {
    const m = /OASIS = \(([\d.]+), ([\d.]+)/.exec(readFileSync('tools/desert.py', 'utf8'))!;
    expect(BALANCE.oasis.g).toEqual([Number(m[1]), Number(m[2])]);
  });
});
