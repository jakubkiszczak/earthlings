import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { steel } from '../src/chars/racepack';
import { BALANCE } from '../src/data/balance';
import { SKILL_TREES, treeOf } from '../src/data/skills';
import { autoBind, defaultBinds } from '../src/logic/actions';
import { CLASS_INFO, CLASSES, isPackRace, RACE_CLASSES, RACES, UPCOMING_CLASSES, type ClassId, type Race } from '../src/logic/character';
import * as L from '../src/logic/combat';
import { canLearn, learn, MAX_RANK, nodeState, sanitizeSkills, startSkills, treeErrors } from '../src/logic/skilltree';
import { equipError, ITEMS, startInventory } from '../src/logic/items';

const races = Object.keys(RACES) as Race[];
const pairs = races.flatMap((r) => RACE_CLASSES[r].map((c): [Race, ClassId] => [r, c]));

describe('rasy i klasy z arkusza', () => {
  it('osiem ras; premie rasowe dają po 5 punktów; 45 par rasa × klasa jak w arkuszu, wszystkie grywalne', () => {
    expect(races).toHaveLength(8);
    for (const r of races) {
      expect(Object.values(RACES[r].bonus).reduce((a, b) => a + b, 0)).toBe(5);
      expect(UPCOMING_CLASSES[r]).toEqual([]);
    }
    expect(pairs).toHaveLength(45);
    for (const c of Object.keys(CLASSES) as ClassId[]) { expect(CLASS_INFO[c].length).toBeGreaterThan(20); expect(startInventory(c).eq.weapon).toBeTruthy(); }
    expect(startInventory('paladin').eq.shield).toBe('shield1');
    expect(startInventory('paladin', 'minotaur').eq.weapon).toBe('maxe1');
    expect(startInventory('druid', 'minotaur').eq.weapon).toBe('staff1');
    for (const [r, c] of pairs) expect(equipError(ITEMS[startInventory(c, r).eq.weapon!], 1, c, r), `${r} ${c}`).toBeNull();
  });
  it('startowa Zwinność = Zręczność klasy', () => { for (const c of Object.values(CLASSES)) expect(c.base.agi).toBe(c.base.dex); });
  it('każda klasa rasy z paczki ma arkusze postaci (także zapowiedziane)', () => {
    for (const r of races.filter(isPackRace)) for (const g of ['m', 'f']) {
      for (const c of [...RACE_CLASSES[r], ...UPCOMING_CLASSES[r]]) {
        const n = r === 'halfgiant' ? 'halfgiant_kolos' : `${r}_${c}_${g}`;
        expect(existsSync(`assets/art/hero_races/${n}.png`), n).toBe(true);
      }
      // krasnolud z paczki v1 nie ma klatek łowienia i ścinania (stoi – actors.ts has())
      if (r !== 'dwarf' && r !== 'halfgiant') for (const c of RACE_CLASSES[r]) expect(existsSync(`assets/art/hero_races/${r}_${c}_${g}_act.png`), `${r}_${c}_${g}_act`).toBe(true);
    }
  });
  it('stal broni: tier 1 bez zmian, 3 – złota, drewno bez zmian', () => {
    expect(steel(150, 160, 174, 1)).toEqual([150, 160, 174]);
    const [r, , b] = steel(150, 160, 174, 3);
    expect(r - b).toBeGreaterThan(60);
    expect(steel(138, 92, 52, 3)).toEqual([138, 92, 52]);
  });
});

describe('drzewko', () => {
  it.each(pairs)('%s %s: poprawny układ, jedna umiejętność startowa, wszystko da się poznać', (race, cls) => {
    const tree = treeOf(cls, race);
    expect(treeErrors(tree)).toEqual([]);
    if (tree.some((n) => n.start)) expect(L.skillsOf(cls, race)[0].id).toBe(tree.find((n) => n.start)!.id); else expect(L.skillsOf(cls, race)).toEqual([]);
    const s = startSkills(cls, race);
    expect(s.points).toBe(0);
    s.points = 1000;
    for (let i = 0; i < 100; i++) for (const n of tree) learn(n.id, 100, s, cls, race);
    for (const n of tree) expect(s.ranks[n.id] ?? 0, n.id).toBe(n.soon ? 0 : MAX_RANK);
  });
  it('każda klasa ma cztery gałęzie', () => { for (const t of Object.values(SKILL_TREES)) expect(t.branches).toHaveLength(4); });
  it('nauka: wymaga punktu, poziomu i poprzednich umiejętności', () => {
    const s = startSkills('wizard', 'human'), meteor = treeOf('wizard', 'human').find((n) => n.id === 'meteor')!;
    s.points = 1;
    expect(nodeState(meteor, 1, s.ranks)).toBe('locked');
    expect(canLearn(meteor, 100, s)).toBe(false);
    expect(learn('firebolt', 1, s, 'wizard', 'human')).toBe(true);
    expect(s).toEqual({ ranks: { firebolt: 2 }, points: 0 });
    expect(learn('firebolt', 1, s, 'wizard', 'human')).toBe(false);
  });
  it('dawny zapis: dotychczasowe umiejętności na randze 1 i punkt za każdy kolejny poziom; nowy zapis bez zmian', () => {
    const s = sanitizeSkills(undefined, 'wizard', 'human', 8);
    expect(s).toEqual({ ranks: { firebolt: 1, shield: 1, quake: 1 }, points: 7 });
    expect(sanitizeSkills(JSON.parse(JSON.stringify(s)), 'wizard', 'human', 8)).toEqual(s);
    expect(sanitizeSkills({ ranks: { firebolt: 99, power: 3, meteor: -1 }, points: -4 }, 'wizard', 'human', 2)).toEqual({ ranks: { firebolt: MAX_RANK }, points: 0 });
  });
  it('nowa umiejętność trafia na pierwszy wolny klawisz, raz', () => {
    const b = defaultBinds('hunter');
    expect(autoBind(b, 'shower')).toBe('2');
    expect(autoBind(b, 'shower')).toBeNull();
    expect(b['1']).toBe('double');
  });
});

describe('liczby z arkusza', () => {
  it('mroczny rycerz: Ostrze cieni 150% + 10 za każde 5 Siły', () => { expect(L.shadowBladeDamage(40, 22)).toBe(100); });
  it('szał orka poniżej 30% zdrowia', () => {
    expect(L.orcRage('orc', 29, 100)).toBe(true);
    expect(L.orcRage('orc', 31, 100)).toBe(false);
    expect(L.orcRage('human', 1, 100)).toBe(false);
  });
  it('odrzut: 4 kafle, +1 za każde 10 Zręczności ponad 40', () => {
    expect(L.knockback(40, 0)).toBe(4 * 32);
    expect(L.knockback(60, 1)).toBe(7 * 32);
  });
  it('zamrożenie: 10 s, przy 50% odporności na wodę 2 s', () => {
    expect(L.freezeTime(0)).toBe(10);
    expect(L.freezeTime(0.5)).toBeCloseTo(2);
  });
  it('odporności ras w oknie ekwipunku', () => { expect(L.raceResist('undead').dark).toBe(10); expect(L.raceResist('halfgiant').fire).toBe(3); expect(L.raceResist('human').dark).toBe(0); });
});

describe('potwory pod wpływem umiejętności', () => {
  const wolf = (at: L.Vec) => { const m = L.makeMob(1, 'wolf', [...at], [...at]); m.state = 'chase'; return m; };
  const step = (m: L.Mob, sense: Partial<{ aggroCap: number }> = {}, pos: L.Vec = [0, 0]) => { const ev: L.MobEvent[] = []; for (let i = 0; i < 20; i++) L.updateMob(m, 0.05, { pos, alive: true, ...sense }, () => true, () => 0.5, ev); return ev; };
  it('paraliż: nie rusza się, ale gryzie w zasięgu', () => {
    const far = wolf([150, 0]); far.root = 10;
    step(far);
    expect(far.pos).toEqual([150, 0]);
    const near = wolf([14, 0]); near.root = 10;
    const ev: L.MobEvent[] = [];
    for (let i = 0; i < 80; i++) L.updateMob(near, 0.05, { pos: [0, 0], alive: true }, () => true, () => 0.1, ev);
    expect(ev.length).toBeGreaterThan(0);
  });
  it('zamrożenie: stoi i nie atakuje', () => {
    const m = wolf([14, 0]); m.frozen = 5;
    expect(step(m)).toEqual([]);
    expect(m.pos).toEqual([14, 0]);
  });
  it('kamuflaż: potwór przestaje gonić; niziołka zauważa dopiero z 5 kafli', () => {
    const m = wolf([100, 0]);
    step(m, { aggroCap: 0 });
    expect(m.state).not.toBe('chase');
    const idle = (cap?: number) => { const k = L.makeMob(2, 'bandit', [190, 0], [190, 0]); step(k, cap == null ? {} : { aggroCap: cap }); return k.state; };
    expect(idle(BALANCE.races.halflingAggro)).toBe('idle');
  });
  it('klątwa i osłabienie na mrok zwiększają obrażenia', () => {
    const m = wolf([0, 0]), base = L.resisted('wolf', 100, 'dark', m);
    m.darkWeak = 3;
    expect(L.resisted('wolf', 100, 'dark', m)).toBeGreaterThan(base);
  });
});
