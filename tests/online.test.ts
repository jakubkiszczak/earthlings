import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { cleanChat, cleanGear, cleanJoin, cleanPose, onlineMap, Presence, type JoinOptions, type Place, type Pose, type RawWorld } from '../src/logic/online';
import { dirOfOct, worldOct } from '../src/world/view';

const raw = JSON.parse(readFileSync('assets/generated/world/world.json', 'utf8')) as RawWorld;
const map = onlineMap(raw), O = BALANCE.online;
const pose = (p: Partial<Pose> = {}): Pose => ({ t: 0, cx: 1, cy: 1, u: 540, v: 732, h: 48, z: 0, f: 0, a: 'idle', k: 0, boat: false, up: false, hp: 1, ...p });
const join = (name: string, p: Partial<Pose> = {}): JoinOptions => {
  const r = cleanJoin({ key: `key-${name}-1234`, name, race: 'human', cls: 'warrior', look: {}, gear: {}, level: 3, pose: pose(p) }, map.size);
  if ('error' in r) throw new Error(r.error);
  return r.ok;
};
const at = (p: Place): Partial<Pose> => ({ cx: p.cx, cy: p.cy, u: p.u, v: p.v });

describe('wspólny świat – dane od gracza', () => {
  it('odrzuca uszkodzoną pozę', () => {
    expect(cleanPose(pose(), map.size)).toEqual(pose());
    for (const bad of [null, 5, {}, pose({ u: NaN }), pose({ u: 1e9 }), pose({ f: 9 }), pose({ f: 1.5 }), pose({ a: '../x' }), pose({ hp: 2 }), { ...pose(), v: '3' }]) expect(cleanPose(bad, map.size)).toBeNull();
  });
  it('wejście: imię, rasa i klasa, wygląd z dozwolonych wartości', () => {
    const base = { key: 'abcdefgh1', name: 'Kuba', race: 'human', cls: 'warrior', look: { hair: '../../etc' }, gear: { weapon: 99, armor: 2 }, level: 1e9, pose: pose() };
    const ok = cleanJoin(base, map.size);
    expect('ok' in ok && ok.ok.look.hair).not.toContain('..');
    expect('ok' in ok && [ok.ok.gear.weapon, ok.ok.gear.armor, ok.ok.level]).toEqual([0, 2, 1]);
    for (const bad of [{ name: '<b>x</b>' }, { name: 'ab' }, { race: 'toString' }, { race: 'elf', cls: 'necromancer' }, { key: 'x' }, { pose: null }]) expect('error' in cleanJoin({ ...base, ...bad }, map.size)).toBe(true);
  });
  it('czat: jedna linia, limit długości, pusty odrzucony', () => {
    expect(cleanChat('  hej\n\u202e świecie\u0000 ')).toBe('hej świecie');
    expect([...cleanChat('😀'.repeat(400))!].length).toBe(O.chat.max);
    expect(cleanChat(' \n ')).toBeNull();
    expect(cleanChat({})).toBeNull();
    expect(cleanGear({ wkind: 'laser' }).wkind).toBeUndefined();
  });
});

describe('wspólny świat – ruch', () => {
  it('przyjmuje zwykły ruch, cofa przeskok', () => {
    const w = new Presence(map);
    w.join('a', join('Anna'), 0);
    for (let i = 1; i <= 100; i++) expect(w.move('a', pose({ u: 540 + i * 12 - (i > 50 ? (i - 50) * 24 : 0) }), i / 10)).toBe('ok');
    const here = w.pose('a')!;
    expect(w.move('a', pose({ u: 100, v: 100, cx: 3 }), 10.1)).toEqual({ cx: here.cx, cy: here.cy, u: here.u, v: here.v });
    expect(w.move('a', pose({ u: 100, v: 100, cx: 3 }), 10.2)).toBe('ignored');
    expect(w.pose('a')).toEqual(here);
  });
  it('długi bezruch nie daje prawa do dowolnego przeskoku', () => {
    const w = new Presence(map);
    w.join('a', join('Anna'), 0);
    expect(w.move('a', pose({ cx: 2 }), 3600)).not.toBe('ok');
  });
  it('przejście przez krawędź komórki jest ciągłe', () => {
    const w = new Presence(map);
    w.join('a', join('Anna', { u: 1275 }), 0);
    expect(w.move('a', pose({ cx: 2, u: 5 }), 0.1)).toBe('ok');
    expect(w.move('a', pose({ cx: 50, u: 5 }), 0.2)).not.toBe('ok');
  });
  it('wszystkie portale działają w obie strony, z daleka nie', () => {
    const doors = map.passages.filter((p) => p.from);
    expect(doors.length).toBe(Object.keys(raw.interiors!).length * 2);
    for (const p of doors) {
      const w = new Presence(map);
      w.join('a', join('Anna', at(p.from!)), 0);
      expect(w.move('a', pose(at(p.to)), 0.1)).toBe('ok');
    }
    const w = new Presence(map), shop = map.passages.find((p) => p.to.cx === 100)!;
    w.join('a', join('Anna', { cx: 3, cy: 3 }), 0);
    expect(w.move('a', pose(at(shop.to)), 1)).not.toBe('ok');
    expect(w.move('a', pose(at(raw.respawn!)), 1.1)).toBe('ok');          // odrodzenie i zwój – zewsząd
  });
  it('mgła na końcu morza: tam i z powrotem', () => {
    const w = new Presence(map), y = raw.seaEnd! - 60, cy = Math.floor(y / map.size);
    w.join('a', join('Anna', { cx: 1, cy, u: 600, v: y - cy * map.size, boat: true }), 0);
    expect(w.move('a', pose({ ...raw.fogBank!, u: 600, v: 126 }), 0.1)).toBe('ok');
    expect(w.move('a', pose({ cx: 1, cy, u: 600, v: y - cy * map.size - 60 }), 0.2)).toBe('ok');
  });
  it('Open Sea i pustynia to jeden ciągły obszar, a na przybrzeżne morze nie da się z niego przeskoczyć', () => {
    const w = new Presence(map);
    w.join('a', join('Anna', { cx: 1, cy: 7, u: 640, v: 1270, boat: true }), 0);
    expect(w.move('a', pose({ cx: 1, cy: 8, u: 640, v: 5 }), 0.1)).toBe('ok');
    expect(w.move('a', pose({ cx: 1, cy: 4, u: 600, v: 600 }), 0.2)).not.toBe('ok');
  });
});

describe('wspólny świat – kto kogo widzi', () => {
  it('pojawia się w zasięgu, znika poza nim i po wyjściu', () => {
    const w = new Presence(map);
    w.join('a', join('Anna'), 0);
    w.join('b', join('Bartek', { u: 600 }), 0);
    const s = w.snapshot('a');
    expect(s.enter.map((i) => i.name)).toEqual(['Bartek']);
    expect(JSON.stringify(s)).not.toContain('key-');                        // tajny klucz postaci nie wychodzi do innych
    expect(w.snapshot('a').enter).toEqual([]);
    expect(w.snapshot('a').poses).toHaveLength(1);
    w.update('b', cleanGear({ armor: 2 }), 4);
    expect(w.snapshot('a').enter[0]).toMatchObject({ level: 4, gear: { armor: 2 } });
    w.leave('b');
    expect(w.snapshot('a')).toEqual({ enter: [], leave: ['b'], poses: [] });
    w.join('c', join('Celina', { cx: 3, cy: 3 }), 0);
    expect(w.snapshot('a').enter).toEqual([]);
  });
  it('gracz we wnętrzu nie widzi gracza na ulicy', () => {
    const w = new Presence(map);
    w.join('a', join('Anna'), 0);
    w.join('b', join('Bartek', { cx: 100, cy: 100, u: 262, v: 196 }), 0);
    w.join('c', join('Celina', { cx: 100, cy: 100, u: 262, v: 196 }), 0);
    expect(w.snapshot('a').enter).toEqual([]);
    expect(w.snapshot('b').enter.map((i) => i.name)).toEqual(['Celina']);
  });
  it('zajęte imię i ta sama postać z drugiej karty', () => {
    const w = new Presence(map);
    w.join('a', join('Anna'), 0);
    expect(w.conflict({ ...join('ANNA'), key: 'inny-klucz' })).toBe('taken');
    expect(w.conflict(join('Anna'))).toEqual({ replace: 'a' });
    expect(w.conflict(join('Ola'))).toBeNull();
  });
  it('limit czatu', () => {
    const w = new Presence(map);
    w.join('a', join('Anna'), 0);
    expect(Array.from({ length: 6 }, () => w.mayChat('a', 0)).filter(Boolean)).toHaveLength(O.chat.burst);
    expect(w.mayChat('a', O.chat.every + 0.01)).toBe(true);
  });
});

it('kierunek postaci: świat ↔ ekran w każdym obrocie widoku', () => {
  for (let r = 0; r < 4; r++) for (const d of ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']) expect(dirOfOct(worldOct(d, r), r)).toBe(d);
  expect(dirOfOct(worldOct('SE', 0), 1)).not.toBe('SE');
});
