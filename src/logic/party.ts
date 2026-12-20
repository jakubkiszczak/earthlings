// Party i podział nagrody za potwora (czysta logika, działa na serwerze). Lider wybiera podział expa i łupu.
// Wkład = zadane obrażenia + punkty wsparcia (leczenie innych, Błogosławieństwo, osłabianie potwora) – src/logic/mobworld.ts.
import { BALANCE } from '../data/balance';
import type { Rng } from './combat';

const P = BALANCE.party;
/** equal – wszyscy w zasięgu po równo; share – według wkładu */
export type ExpMode = 'equal' | 'share';
/** free – kto pierwszy podniesie; random – losowa osoba; share – największy wkład */
export type LootMode = 'free' | 'random' | 'share';
export interface PartyRules { exp: ExpMode; loot: LootMode }
export interface Party extends PartyRules { id: number; leader: string; members: string[] }

export function cleanRules(raw: unknown): PartyRules {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { exp: o.exp === 'share' ? 'share' : 'equal', loot: o.loot === 'random' || o.loot === 'share' ? o.loot : 'free' };
}

export class Parties {
  private readonly of = new Map<string, Party>();
  private readonly invites = new Map<string, { party: Party; from: string; until: number }>();
  private next = 1;

  get(id: string): Party | null { return this.of.get(id) ?? null; }
  create(id: string, rules: PartyRules): string | null {
    if (this.of.has(id)) return 'You are already in a party.';
    this.of.set(id, { id: this.next++, leader: id, members: [id], ...rules });
    return null;
  }
  setRules(id: string, rules: PartyRules): string | null {
    const p = this.of.get(id);
    if (!p) return 'You are not in a party.';
    if (p.leader !== id) return 'Only the party leader can change the rules.';
    Object.assign(p, rules);
    return null;
  }
  invite(from: string, to: string, now: number): string | null {
    const p = this.of.get(from);
    if (!p) return 'Create a party first.';
    if (p.leader !== from) return 'Only the party leader can invite.';
    if (from === to) return 'You are already in the party.';
    if (this.of.has(to)) return 'This player is already in a party.';
    if (p.members.length >= P.max) return `A party has at most ${P.max} players.`;
    const was = this.invites.get(to);
    if (was && was.until > now && was.party !== p) return 'This player is thinking about another invitation.';
    this.invites.set(to, { party: p, from, until: now + P.invite });
    return null;
  }
  /** odpowiedź na zaproszenie; tekst błędu albo null */
  answer(id: string, yes: boolean, now: number): string | null {
    const i = this.invites.get(id);
    this.invites.delete(id);
    if (!yes) return null;
    if (!i || i.until < now || !this.of.has(i.party.leader) || this.of.get(i.party.leader) !== i.party) return 'The invitation has expired.';
    if (this.of.has(id)) return 'You are already in a party.';
    if (i.party.members.length >= P.max) return 'The party is full.';
    i.party.members.push(id);
    this.of.set(id, i.party);
    return null;
  }
  /** odejście (albo rozłączenie): lider przechodzi na następną osobę; zwraca party, z którego ktoś odszedł */
  leave(id: string): Party | null {
    const p = this.of.get(id);
    this.invites.delete(id);
    if (!p) return null;
    this.of.delete(id);
    p.members = p.members.filter((m) => m !== id);
    if (p.leader === id && p.members.length) p.leader = p.members[0];
    return p;
  }
  kick(leader: string, id: string): string | null {
    const p = this.of.get(leader);
    if (!p || p.leader !== leader) return 'Only the party leader can do that.';
    if (id === leader || !p.members.includes(id)) return 'This player is not in your party.';
    this.leave(id);
    return null;
  }
}

/** czy w grupie można dzielić exp po równo (różnica poziomów) */
export const equalAllowed = (levels: number[]) => levels.length < 2 || Math.max(...levels) - Math.min(...levels) <= P.levelGap;

/** osoba, która może dostać nagrodę: wkład, poziom, party; near – w zasięgu potwora i żywa */
export interface Claimant { id: string; score: number; level: number; party: Party | null; near: boolean }
export interface KillSplit { exp: Map<string, number>; loot: { to: string[]; shared: boolean } | null }

/**
 * Podział: każde party (i każdy bez party) dostaje część expa według wkładu całej grupy, potem dzieli ją po swojemu. Zdrowie zbite
 * przez strażników przepada. Łup bierze grupa o największym wkładzie.
 */
export function splitKill(exp: number, maxHp: number, all: Claimant[], rng: Rng): KillSplit {
  const groups = new Map<string, { party: Party | null; who: Claimant[]; score: number }>();
  for (const c of all) {
    if (!c.party && c.score <= 0) continue;
    const k = c.party ? `p${c.party.id}` : c.id, g = groups.get(k) ?? { party: c.party, who: [], score: 0 };
    g.score += c.score;
    if (c.near || c.score > 0) g.who.push(c);
    groups.set(k, g);
  }
  const list = [...groups.values()].filter((g) => g.score > 0 && g.who.length), out: KillSplit = { exp: new Map(), loot: null };
  if (!list.length) return out;
  const total = Math.max(maxHp, list.reduce((s, g) => s + g.score, 0));
  for (const g of list) {
    const part = (exp * g.score) / total, near = g.who.filter((c) => c.near);
    const equal = g.party?.exp === 'equal' && near.length > 0 && equalAllowed(near.map((c) => c.level));
    for (const c of equal ? near : g.who) {
      const n = Math.round(equal ? part / near.length : (part * c.score) / g.score);
      if (n > 0) out.exp.set(c.id, n);
    }
  }
  const top = list.reduce((a, b) => (b.score > a.score ? b : a)), near = top.who.filter((c) => c.near);
  if (!near.length) return out;
  const best = near.reduce((a, b) => (b.score > a.score ? b : a)), mode = top.party?.loot ?? 'share';
  out.loot = mode === 'free' && near.length > 1 ? { to: near.map((c) => c.id), shared: true }
    : { to: [mode === 'random' ? near[Math.min(near.length - 1, Math.floor(rng() * near.length))].id : best.id], shared: false };
  return out;
}
