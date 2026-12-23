// Pokój wspólnego świata: przyjmuje pozy i czat graczy, sprawdza je (src/logic/online.ts) i rozsyła widoczne postacie.
import { Room, ServerError, type AuthContext, type Client } from '@colyseus/core';
import { BALANCE } from '../src/data/balance';
import { healAmount, mobDef } from '../src/logic/combat';
import type { Look } from '../src/logic/character';
import { addLoot } from '../src/logic/guard';
import { rollLoot, type LootRoll } from '../src/logic/items';
import { MobWorld, type Fighter, type WorldMob } from '../src/logic/mobworld';
import { cleanActs, cleanChat, cleanGear, cleanJoin, cleanLevel, cleanPose, cleanSense, globalOf, Presence, type LootMsg, type OnlineMap, type PartyMsg, type Reward, type Sense } from '../src/logic/online';
import { cleanRules, equalAllowed, Parties, splitKill, type Claimant } from '../src/logic/party';
import type { Accounts, Live } from './accounts';
import type { Hub, OnlinePlayer } from './hub';
import type { Moderation } from './moderation';
import type { Oracle } from './oracle';
import type { ServerWorld } from './world';

const O = BALANCE.online;
const now = () => performance.now() / 1000;
/** kod zamknięcia: ta sama postać weszła z innej karty (gra nie łączy się wtedy ponownie) */
export const CLOSE_REPLACED = 4100;
/** kod odmowy: wejście do świata wymaga konta */
export const NEED_ACCOUNT = 4003;
/** kod zamknięcia: rozłączenie przez obsługę gry (blokada, wyrzucenie, przerwa techniczna) – gra pokazuje powód i nie łączy się sama */
export const CLOSE_STAFF = 4105;

export class WorldRoom extends Room {
  private world!: Presence;
  private mobs: MobWorld | null = null;
  private readonly parties = new Parties();
  private readonly senses = new Map<string, Sense>();
  private readonly aidT = new Map<string, number>();
  private readonly stoneT = new Map<string, number>();
  /** łup leżący dla party: części jeszcze niepodniesione */
  private readonly drops = new Map<number, { to: string[]; g: [number, number]; left: Set<number>; until: number; roll: LootRoll }>();
  private accounts: Accounts | null = null;
  private guests = true;
  /** postacie z kont w świecie (sesja → zapis i rozdany łup) */
  private readonly live = new Map<string, Live>();
  private nextDrop = 1;
  private mod: Moderation | null = null;
  private hub: Hub | null = null;

  /** accounts – konta i zapis; guests – czy wpuszczać postacie bez konta (testy) */
  onCreate(opts: { map: OnlineMap; mobs?: ServerWorld; oracle?: Oracle; accounts?: Accounts; guests?: boolean; mod?: Moderation; hub?: Hub }) {
    this.accounts = opts.accounts ?? null;
    this.mod = opts.mod ?? null;
    this.hub = opts.hub ?? null;
    if (this.hub) this.hub.room = { online: () => this.onlineList(), kick: (a, m) => this.kickAccount(a, m), announce: (t) => this.broadcast('sys', `[Game team] ${t}`), maintenance: (s, m) => this.maintenance(s, m) };
    if (this.mod) this.mod.onKick = (a, m) => { this.kickAccount(a, m); };
    this.guests = opts.guests ?? !opts.accounts;
    this.maxClients = O.maxPlayers;
    this.autoDispose = false;                       // jeden stały świat, także bez graczy
    this.patchRate = null;                          // bez stanu schema – własne migawki tylko z widocznymi graczami
    this.maxMessagesPerSecond = O.tick * 6;
    this.world = new Presence(opts.map);
    if (opts.mobs) {
      const W = opts.mobs;
      this.mobs = new MobWorld(W.mobs, W.cells, W.dungeons, W.guards, Math.random, W.folk);
      this.mobs.onKill = (m) => this.killed(m);
    }
    this.combatMessages();
    this.partyMessages();

    this.onMessage('pose', (c, raw) => {
      const pose = cleanPose(raw, this.world.map.size);
      if (!pose) return;
      const r = this.world.move(c.sessionId, pose, now());
      if (typeof r === 'object') c.send('fix', r);
    });
    this.onMessage('powder', (c) => this.world.usePowder(c.sessionId, now()));
    this.onMessage('info', (c, raw: { gear?: unknown; level?: unknown; look?: unknown } | null) => {
      const l = this.live.get(c.sessionId), level = cleanLevel(raw?.level);
      this.world.update(c.sessionId, cleanGear(raw?.gear), l ? Math.min(level, this.accounts!.levelCap(l)) : level, raw?.look && typeof raw.look === 'object' ? (raw.look as Partial<Look>) : undefined);
    });
    this.onMessage('chat', (c, msg) => {
      // tekst – czat ogólny; { party, text } – tylko do swojego party
      const o = msg && typeof msg === 'object' ? (msg as { party?: unknown; text?: unknown }) : null;
      const text = cleanChat(o ? o.text : msg), me = this.world.info(c.sessionId);
      if (!text || !me) return;
      if (!this.world.mayChat(c.sessionId, now())) { c.send('sys', 'You are writing too fast. Wait a moment.'); return; }
      const acc = this.live.get(c.sessionId)?.account, muted = acc ? this.mod?.muted(acc) : null;
      if (muted) { c.send('sys', muted); return; }
      if (acc) void this.mod?.chat(acc, me.name, o?.party ? 'party' : 'general', text).catch(() => undefined);
      if (o?.party) {
        const p = this.parties.get(c.sessionId);
        if (!p) { c.send('sys', 'You are not in a party.'); return; }
        for (const id of p.members) if (id !== c.sessionId) this.to(id, 'chat', { id: me.id, name: me.name, text, party: true });
        return;
      }
      this.broadcast('chat', { id: me.id, name: me.name, text }, { except: c });
    });
    // pytanie do Dagastusa: tylko z wnętrza katedry, odpowiedź tylko dla pytającego
    this.onMessage('ask', async (c, raw) => {
      const text = cleanChat(raw), p = this.world.pose(c.sessionId), key = this.world.keyOf(c.sessionId), at = opts.mobs?.cathedral;
      if (!text || !p || !key || !opts.oracle || !at || p.cx !== at.cx || p.cy !== at.cy) return;
      if (!this.world.mayChat(c.sessionId, now())) { c.send('sys', 'You are writing too fast. Wait a moment.'); return; }
      const a = await opts.oracle.answer(key, text);
      if (a) this.to(c.sessionId, 'oracle', a);
    });
    let partyT = 0;
    this.setSimulationInterval((ms) => {
      const dt = Math.min(0.25, ms / 1000);
      this.tickMobs(dt);
      if ((partyT += dt) >= 1) { partyT = 0; this.partyAll(); }
      for (const c of this.clients) {
        const s = this.world.snapshot(c.sessionId);
        if (s.enter.length || s.leave.length || s.poses.length) c.send('snap', s);
      }
    }, 1000 / O.tick);
  }

  /** konto: imię, rasa, klasa, wygląd i poziom pochodzą z bazy, nie od gracza */
  async onAuth(_c: Client, raw: { token?: unknown; char?: unknown } | null, _x: AuthContext): Promise<Live | true> {
    if (this.hub?.closedAt) throw new ServerError(NEED_ACCOUNT, 'The world is closed for maintenance. Try again in a few minutes.');
    if (raw?.token !== undefined && this.accounts) {
      try { return await this.accounts.enter(raw.token, raw.char); } catch (e) { throw new ServerError(NEED_ACCOUNT, (e as { status?: number }).status ? (e as Error).message : 'The server could not load your character.'); }
    }
    if (!this.guests) throw new ServerError(NEED_ACCOUNT, 'Log in to enter the shared world.');
    return true;
  }

  async onJoin(client: Client, raw: unknown, auth?: Live | true) {
    const l = typeof auth === 'object' ? auth : null;
    try { this.admit(client, l ? { ...(raw as object), key: `konto:${l.account}`, name: l.char.name, race: l.char.race, cls: l.char.cls, look: l.char.look, level: l.char.level } : raw); } catch (e) {
      if (l) await this.accounts!.leave(l);
      throw e;
    }
    if (l) {
      this.live.set(client.sessionId, l);
      for (const w of (await this.mod?.warnings(l.account).catch(() => [])) ?? []) client.send('staff', { kind: 'warn', text: w });
    }
    this.hub?.note(this.clients.length);
  }

  // ---------------------------------------------------------------- panel superadmina
  private onlineList(): OnlinePlayer[] {
    return this.clients.flatMap((c) => {
      const i = this.world.info(c.sessionId), p = this.world.pose(c.sessionId), l = this.live.get(c.sessionId);
      if (!i || !p) return [];
      const party = this.parties.get(c.sessionId);
      return [{ session: c.sessionId, account: l?.account ?? null, char: l?.char.id ?? null, name: i.name, level: i.level, cls: i.cls, race: i.race, cell: [p.cx, p.cy] as [number, number],
        party: party ? this.world.info(party.leader)?.name ?? null : null }];
    });
  }
  /** rozłączenie wszystkich postaci konta z powodem; zwraca liczbę rozłączonych */
  private kickAccount(account: string, message: string): number {
    let n = 0;
    for (const c of [...this.clients]) {
      if (this.live.get(c.sessionId)?.account !== account) continue;
      c.send('staff', { kind: 'kick', text: message });
      setTimeout(() => c.leave(CLOSE_STAFF), 300);
      n++;
    }
    return n;
  }
  /** przerwa techniczna: nowe wejścia od razu zamknięte, odliczanie na czacie, na końcu wszyscy rozłączeni (gra zapisuje postać przy rozłączeniu) */
  private maintenance(seconds: number, message: string) {
    if (!this.hub) return;
    const hub = this.hub;
    hub.closedAt = Date.now();
    const s = Math.max(0, Math.round(seconds));
    this.broadcast('sys', `[Game team] Maintenance in ${s} s. ${message}`.trim());
    for (const left of [60, 30, 10]) if (left < s) this.clock.setTimeout(() => this.broadcast('sys', `[Game team] Maintenance in ${left} s.`), (s - left) * 1000);
    this.clock.setTimeout(() => {
      for (const c of [...this.clients]) { c.send('staff', { kind: 'maintenance', text: 'The world is closed for maintenance. Your character is saved.' }); setTimeout(() => c.leave(CLOSE_STAFF), 300); }
    }, s * 1000);
  }
  private admit(client: Client, raw: unknown) {
    const j = cleanJoin(raw, this.world.map.size);
    if ('error' in j) throw new ServerError(4001, j.error);
    if (!this.world.exists(j.ok.pose)) throw new ServerError(4001, 'This place does not exist in the shared world.');
    const clash = this.world.conflict(j.ok);
    if (clash === 'taken') throw new ServerError(4002, 'A character with this name is already in the world.');
    if (clash) {
      this.world.leave(clash.replace);
      this.gone(clash.replace);
      this.clients.find((c) => c.sessionId === clash.replace)?.leave(CLOSE_REPLACED);
    }
    this.world.join(client.sessionId, j.ok, now());
    this.senses.set(client.sessionId, cleanSense(null));
    client.send('hello', { online: this.world.count, id: client.sessionId, mobs: !!this.mobs });
    if (!clash) this.broadcast('sys', `${j.ok.name} enters the world.`, { except: client });
  }

  async onLeave(client: Client) {
    const l = this.live.get(client.sessionId);
    this.live.delete(client.sessionId);
    this.out(client);
    if (l) await this.accounts!.leave(l);
  }
  private out(client: Client) {
    const me = this.world.info(client.sessionId);
    if (!me) return;                                // zastąpione połączenie – postać nadal jest w świecie
    this.world.leave(client.sessionId);
    this.gone(client.sessionId);
    this.broadcast('sys', `${me.name} leaves the world.`);
  }

  private to(id: string, type: string, msg: unknown) { this.clients.find((c) => c.sessionId === id)?.send(type, msg); }
  private at(id: string): [number, number] | null { const p = this.world.pose(id); return p ? globalOf(p, this.world.map.size) : null; }
  private gone(id: string) {
    this.mobs?.forget(id);
    this.senses.delete(id); this.aidT.delete(id); this.stoneT.delete(id);
    const p = this.parties.leave(id);
    if (p) for (const m of p.members) this.partyOne(m);
  }

  // ---------------------------------------------------------------- potwory i walka
  private tickMobs(dt: number) {
    const M = this.mobs;
    if (!M) return;
    const list: Fighter[] = [];
    for (const c of this.clients) {
      const p = this.world.pose(c.sessionId), i = this.world.info(c.sessionId);
      if (p && i) list.push({ id: c.sessionId, g: globalOf(p, this.world.map.size), h: p.h, alive: p.hp > 0, level: i.level, cap: this.senses.get(c.sessionId)?.cap, fly: p.bl?.[5] === 1 });
    }
    for (const [to, msg] of M.tick(dt, list)) {
      if (to) { this.to(to, 'mobev', msg); continue; }
      const m = M.mobs.get(msg.id);
      for (const f of list) if (m && Math.hypot(f.g[0] - m.pos[0], f.g[1] - m.pos[1]) < O.sight) this.to(f.id, 'mobev', msg);
    }
    const t = now();
    for (const f of list) {
      const v = M.view(f.id, f.g);
      if (v.in.length || v.out.length || v.up.length) this.to(f.id, 'mobs', { ...v, t });
    }
    for (const [id, d] of this.drops) if (d.until < t || !d.left.size) this.drops.delete(id);
  }

  private combatMessages() {
    this.onMessage('sense', (c, raw) => { if (this.world.info(c.sessionId)) this.senses.set(c.sessionId, cleanSense(raw)); });
    this.onMessage('act', (c, raw) => {
      const a = cleanActs(raw);
      for (const [id, e] of a.fx) this.mobs?.fx(c.sessionId, id, e);
      for (const [id, n] of a.hits) this.mobs?.hit(c.sessionId, id, n);
    });
    // Leczenie albo Błogosławieństwo na innego gracza; siła nie większa niż możliwa na poziomie rzucającego
    this.onMessage('aid', (c, raw: { to?: unknown; kind?: unknown; n?: unknown } | null) => {
      const by = this.world.info(c.sessionId), who = typeof raw?.to === 'string' ? raw.to : '', target = this.world.info(who), t = now();
      const a = this.at(c.sessionId), b = this.at(who), n = typeof raw?.n === 'number' && Number.isFinite(raw.n) ? Math.max(0, raw.n) : 0;
      if (!by || !target || !a || !b || who === c.sessionId || by.cls !== 'healer' || Math.hypot(a[0] - b[0], a[1] - b[1]) > O.aid.range || t - (this.aidT.get(c.sessionId) ?? -9) < O.aid.every) return;
      const hp = this.world.pose(who)!.hp;
      if (hp <= 0) return;
      this.aidT.set(c.sessionId, t);
      if (raw!.kind === 'heal') {
        const amount = Math.round(Math.min(n, healAmount(300, by.level) * 2));
        this.mobs?.healed(c.sessionId, who, Math.min(amount, (1 - hp) * (this.senses.get(who)?.hpMax ?? 100)));
        this.to(who, 'aid', { from: by.name, kind: 'heal', n: amount });
      } else if (raw!.kind === 'bless') {
        this.mobs?.buffed(c.sessionId, who, BALANCE.bless.time);
        this.to(who, 'aid', { from: by.name, kind: 'bless', n: Math.min(n, 0.5) });
      }
    });
    // kamień z katapulty: widzą go gracze w pobliżu (obrażenia liczy strzelec – wiadomość act)
    this.onMessage('stone', (c, raw) => {
      const g = this.at(c.sessionId), t = now();
      if (!g || !Array.isArray(raw) || !(raw.length === 5 || (raw.length === 6 && typeof raw[5] === 'string' && /^(bomb|tree:[\w,]{1,80})$/.test(raw[5]))) || !raw.slice(0, 5).every((x) => typeof x === 'number' && Number.isFinite(x)) || t - (this.stoneT.get(c.sessionId) ?? -9) < 1) return;
      if (Math.hypot(raw[0] - g[0], raw[1] - g[1]) > 300 || Math.hypot(raw[2] - raw[0], raw[3] - raw[1]) > 900 || raw[4] < 0.1 || raw[4] > 5) return;
      this.stoneT.set(c.sessionId, t);
      for (const o of this.clients) { const q = o === c ? null : this.at(o.sessionId); if (q && Math.hypot(q[0] - g[0], q[1] - g[1]) < O.sight) o.send('stone', raw); }
    });
    this.onMessage('take', (c, raw) => {
      if (!Array.isArray(raw)) return;
      const d = this.drops.get(raw[0] as number), g = this.at(c.sessionId);
      if (!d || !g || !d.to.includes(c.sessionId) || Math.hypot(g[0] - d.g[0], g[1] - d.g[1]) > 120 || !d.left.delete(raw[1] as number)) return;
      const l = this.live.get(c.sessionId);
      if (l) addLoot(l.grants, d.roll, raw[1] as number);
      for (const id of d.to) this.to(id, 'took', { id: raw[0], part: raw[1], by: c.sessionId });
    });
  }

  /** potwór zabity: podział doświadczenia i łupu (src/logic/party.ts) */
  private killed(m: WorldMob) {
    const def = mobDef(m), all: Claimant[] = [], g: [number, number] = [Math.round(m.pos[0]), Math.round(m.pos[1])];
    for (const c of this.clients) {
      const id = c.sessionId, i = this.world.info(id), q = this.at(id);
      if (!i || !q) continue;
      const near = Math.hypot(q[0] - g[0], q[1] - g[1]) <= BALANCE.party.range && this.world.pose(id)!.hp > 0;
      all.push({ id, score: m.score.get(id) ?? 0, level: i.level, party: this.parties.get(id), near });
    }
    const s = splitKill(def.exp, def.hp, all, Math.random);
    for (const [id, exp] of s.exp) { const l = this.live.get(id); if (l) l.grants.exp += exp; }
    for (const [id, exp] of s.exp) this.to(id, 'reward', { mob: m.id, kind: m.kind, g, exp } satisfies Reward);
    if (!s.loot) return;
    const luck = Math.max(0, ...s.loot.to.map((id) => this.senses.get(id)?.luck ?? 0)), roll = rollLoot(m.kind, luck, Math.random), id = this.nextDrop++;
    if (s.loot.shared) this.drops.set(id, { to: s.loot.to, g, left: new Set(Array.from({ length: 1 + +roll.hpPot + +roll.mpPot + +!!roll.item + (roll.mats?.length ?? 0) }, (_, k) => k)), until: now() + 120, roll });
    else for (const to of s.loot.to) { const l = this.live.get(to); if (l) addLoot(l.grants, roll); }
    for (const to of s.loot.to) this.to(to, 'loot', { id, g, roll, shared: s.loot.shared } satisfies LootMsg);
  }

  // ---------------------------------------------------------------- party
  private partyMessages() {
    this.onMessage('party', (c, raw: { op?: unknown; rules?: unknown; to?: unknown; yes?: unknown } | null) => {
      const me = this.world.info(c.sessionId), P = this.parties, t = now();
      if (!me || !raw) return;
      const to = typeof raw.to === 'string' ? raw.to : '';
      let err: string | null = null;
      const tell = (ids: string[], text: string) => { for (const id of ids) this.to(id, 'sys', text); };
      if (raw.op === 'create') err = P.create(me.id, cleanRules(raw.rules));
      else if (raw.op === 'rules') { err = P.setRules(me.id, cleanRules(raw.rules)); if (!err) tell(P.get(me.id)!.members, 'The party rules have changed.'); }
      else if (raw.op === 'invite') {
        err = this.world.info(to) ? P.invite(me.id, to, t) : 'This player is not here.';
        if (!err) { const p = P.get(me.id)!; this.to(to, 'invite', { from: me.name, exp: p.exp, loot: p.loot }); c.send('sys', `You invited ${this.world.info(to)!.name} to the party.`); }
      } else if (raw.op === 'answer') {
        err = P.answer(me.id, raw.yes === true, t);
        if (!err && raw.yes === true) tell(P.get(me.id)!.members, `${me.name} joins the party.`);
      } else if (raw.op === 'leave') {
        const p = P.leave(me.id);
        if (p) { tell(p.members, `${me.name} leaves the party.`); c.send('sys', 'You leave the party.'); for (const id of p.members) this.partyOne(id); }
      } else if (raw.op === 'kick') {
        err = P.kick(me.id, to);
        if (!err) { this.to(to, 'sys', 'You were removed from the party.'); this.partyOne(to); }
      }
      if (err) c.send('sys', err);
      for (const id of P.get(me.id)?.members ?? [me.id]) this.partyOne(id);
    });
  }
  private partyOne(id: string) {
    const p = this.parties.get(id);
    if (!p) { this.to(id, 'party', null); return; }
    const members = p.members.flatMap((m) => { const i = this.world.info(m); return i ? [{ id: m, name: i.name, level: i.level, cls: i.cls, hp: this.world.pose(m)?.hp ?? 0 }] : []; });
    this.to(id, 'party', { leader: p.leader, exp: p.exp, loot: p.loot, members, gap: !equalAllowed(members.map((m) => m.level)) } satisfies PartyMsg);
  }
  private partyAll() { for (const c of this.clients) if (this.parties.get(c.sessionId)) this.partyOne(c.sessionId); }
}
