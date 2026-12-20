// Party: lider, zaproszenia, podział expa i łupu, punkty wsparcia, różnica poziomów (src/logic/party.ts).
import { describe, expect, it } from 'vitest';
import { cleanRules, equalAllowed, Parties, splitKill, type Claimant, type Party, type PartyRules } from '../src/logic/party';

const party = (rules: PartyRules, ...members: string[]): Party => ({ id: 1, leader: members[0], members, ...rules });
const who = (id: string, score: number, level: number, p: Party | null, near = true): Claimant => ({ id, score, level, party: p, near });
const exp = (s: ReturnType<typeof splitKill>) => Object.fromEntries(s.exp);

describe('podział nagrody', () => {
  it('equal: po równo bez względu na obrażenia', () => {
    const p = party({ exp: 'equal', loot: 'free' }, 'a', 'b');
    const s = splitKill(100, 1000, [who('a', 1000, 20, p), who('b', 0, 30, p)], () => 0);
    expect(exp(s)).toEqual({ a: 50, b: 50 });
    expect(s.loot).toEqual({ to: ['a', 'b'], shared: true });
  });
  it('equal: różnica 15 poziomów jeszcze tak, 16 – według wkładu', () => {
    expect(equalAllowed([10, 25])).toBe(true);
    expect(equalAllowed([10, 26])).toBe(false);
    const p = party({ exp: 'equal', loot: 'free' }, 'a', 'b');
    expect(exp(splitKill(100, 1000, [who('a', 1000, 10, p), who('b', 0, 26, p)], () => 0))).toEqual({ a: 100 });
  });
  it('share: według wkładu, wsparcie też się liczy; łup dla największego wkładu', () => {
    const p = party({ exp: 'share', loot: 'share' }, 'a', 'b');
    const s = splitKill(100, 1000, [who('a', 1000, 20, p), who('b', 500, 20, p)], () => 0);
    expect(exp(s)).toEqual({ a: 67, b: 33 });
    expect(s.loot).toEqual({ to: ['a'], shared: false });
  });
  it('random: jedna losowa osoba z zasięgu', () => {
    const p = party({ exp: 'equal', loot: 'random' }, 'a', 'b', 'c');
    const all = [who('a', 1000, 20, p), who('b', 0, 20, p), who('c', 0, 20, p, false)];
    expect(splitKill(90, 1000, all, () => 0).loot).toEqual({ to: ['a'], shared: false });
    expect(splitKill(90, 1000, all, () => 0.99).loot).toEqual({ to: ['b'], shared: false });
    expect(exp(splitKill(90, 1000, all, () => 0))).toEqual({ a: 45, b: 45 });
  });
  it('bez party: każdy za swoje obrażenia, część strażników przepada; obcy bez wkładu – nic', () => {
    const s = splitKill(100, 1000, [who('a', 300, 5, null), who('b', 200, 50, null), who('c', 0, 5, null)], () => 0);
    expect(exp(s)).toEqual({ a: 30, b: 20 });
    expect(s.loot!.to).toEqual(['a']);
    expect(splitKill(100, 1000, [who('c', 0, 5, null)], () => 0).loot).toBeNull();
  });
});

it('zakładanie, zaproszenie, lider i odejście', () => {
  const P = new Parties(), rules = cleanRules({ exp: 'cokolwiek', loot: 'random' });
  expect(rules).toEqual({ exp: 'equal', loot: 'random' });
  expect(P.invite('a', 'b', 0)).toMatch(/Create a party/);
  expect(P.create('a', rules)).toBeNull();
  expect(P.invite('a', 'b', 0)).toBeNull();
  expect(P.answer('b', true, 61)).toMatch(/expired/);
  P.invite('a', 'b', 100);
  expect(P.answer('b', true, 110)).toBeNull();
  expect(P.setRules('b', rules)).toMatch(/leader/);
  expect(P.setRules('a', { exp: 'share', loot: 'free' })).toBeNull();
  expect(P.get('b')!.exp).toBe('share');
  for (const x of ['c', 'd', 'e']) { P.invite('a', x, 0); P.answer(x, true, 1); }
  expect(P.invite('a', 'f', 0)).toMatch(/at most 5/);
  P.leave('a');
  expect(P.get('b')!.leader).toBe('b');
  expect(P.kick('b', 'c')).toBeNull();
  expect(P.get('c')).toBeNull();
});
