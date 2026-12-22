// Wspólne potwory (czysta logika, działa na serwerze): te same zasady co w grze solo (updateMob), ale jeden świat dla wszystkich –
// każdy potwór ma cel wśród graczy, wkład każdego gracza i odrodzenie. Graczom wysyła się tylko potwory w zasięgu wzroku.
import { BALANCE } from '../data/balance';
import { calmZone } from '../data/structures';
import { alertCamp, calmMob, damageMob, leech, mobDef, shamanHeals, updateMob, wakeNextGolem, type DmgType, type Mob, type MobEvent, type MobKind, type Rng, type Vec } from './combat';
import type { MobMap } from './mobmap';
import { defenderOf, Defender, inTown } from './towndefence';
import { respawnSpot, seedCell, seedDungeon, type DungeonSpawn } from './mobspawn';
import { clearLine, navPath } from './nav';

const O = BALANCE.online, K = O.mobs, P = BALANCE.party, G = BALANCE.guards;

/** gracz widziany przez potwory */
export interface Fighter {
  id: string; g: Vec; h: number; alive: boolean; level: number;
  /** najdalsza odległość zauważenia (Kamuflaż – 0); brak – zwykła */
  cap?: number;
  /** leci balonem – atakują go tylko strzelający */
  fly?: boolean;
}
export interface WorldMob extends Mob { tgt?: string; score: Map<string, number>; /** punkty wsparcia już przyznane */ support: Map<string, number>; atkN: number }

/** stan potwora w migawce: id, u, v (globalnie), kąt patrzenia 0–63, zdrowie, flagi, numer ataku, [ogłuszenie, unieruchomienie, zamrożenie, klątwa, podatność na mrok] */
export type MobPose = [number, number, number, number, number, number, number, number[]?];
export const MF = { state: 3, moving: 4, dormant: 8, seated: 16, waking: 32, rising: 64 } as const;
export const STATES = ['idle', 'chase', 'return', 'dead'] as const;
export interface MobIntro { id: number; k: MobKind; l: number; c: [number, number]; h: Vec; v?: string; o?: number; s?: Vec; f?: boolean; d: number; p: MobPose }
export interface MobView { in: MobIntro[]; out: number[]; up: MobPose[] }
/** zdarzenie dla graczy: to – id celu ataku; przy leczeniu – wszyscy w pobliżu */
export interface MobMsg { t: 'attack' | 'shoot' | 'heal'; id: number; dmg: number; dt?: DmgType; poison?: boolean; target?: number }
export interface Fx { stun?: number; root?: number; frozen?: number; curse?: number; darkWeak?: number; knock?: [number, number, number]; pull?: Vec; leech?: boolean }

const r1 = (x: number) => Math.round(x * 10) / 10;
export function poseOf(m: WorldMob): MobPose {
  const f = STATES.indexOf(m.state) | (m.moving ? MF.moving : 0) | (m.dormant ? MF.dormant : 0) | (m.seated ? MF.seated : 0)
    | ((m.wakeT ?? -1) >= 0 ? MF.waking : 0) | ((m.riseT ?? -1) >= 0 ? MF.rising : 0);
  const a = Math.round((Math.atan2(m.face[1], m.face[0]) / (Math.PI * 2)) * 64) & 63, fx = [m.stun, m.root ?? 0, m.frozen ?? 0, m.curse ?? 0, m.darkWeak ?? 0];
  return [m.id, Math.round(m.pos[0]), Math.round(m.pos[1]), a, Math.ceil(m.hp), f, m.atkN, ...(fx.some((x) => x > 0) ? [fx.map(r1)] : [])] as MobPose;
}

export class MobWorld {
  readonly mobs = new Map<number, WorldMob>();
  private nextId = 1000;                             // niżej – lokalne rekiny w grze
  private readonly seen = new Map<string, Map<number, string>>();
  private readonly budget = new Map<string, { n: number; t: number }>();
  private readonly buffs = new Map<string, { by: string; until: number }>();
  private readonly guards: { g: Vec; cd: number; target: number | null }[];
  private readonly folk: Defender[];
  private time = 0;
  private fighters = new Map<string, Fighter>();
  /** zabity potwór z wkładem graczy */
  onKill: (m: WorldMob) => void = () => undefined;

  constructor(readonly map: MobMap, cells: { cx: number; cy: number; biome: string }[], dungeons: { cx: number; cy: number; d: DungeonSpawn }[], guards: Vec[], private readonly rng: Rng, folk: { kind: string; g: Vec }[] = []) {
    const id = () => this.nextId++;
    const add = (l: Mob[]) => { for (const m of l) this.mobs.set(m.id, Object.assign(m, { score: new Map<string, number>(), support: new Map<string, number>(), atkN: 0 })); };
    for (const c of cells) add(seedCell(c, map, id));
    for (const x of dungeons) add(seedDungeon(x.d, x.cx, x.cy, map.size, id));
    this.guards = guards.map((g) => ({ g, cd: 0, target: null }));
    this.folk = folk.flatMap((f) => { const d = defenderOf(f.kind); return d ? [new Defender(d, f.g)] : []; });
  }

  private inside(m: Mob) { return m.cell[0] >= 100; }

  /** kogo goni potwór: największy wkład w zasięgu, potem dotychczasowy cel, potem najbliższy */
  private target(m: WorldMob): Fighter | null {
    const ranged = !!mobDef(m).ranged, ok = (f?: Fighter) => (f?.alive && f.cap !== 0 && (ranged || !f.fly) && Math.hypot(f.g[0] - m.pos[0], f.g[1] - m.pos[1]) <= BALANCE.mobLeash + 40 ? f : null);
    let best: Fighter | null = null, top = 0;
    for (const [id, s] of m.score) { const f = ok(this.fighters.get(id)); if (f && s > top) { top = s; best = f; } }
    if (best) return best;
    if (m.state === 'chase' && m.tgt) { const f = ok(this.fighters.get(m.tgt)); if (f) return f; }
    let near = Infinity;
    for (const f of this.fighters.values()) {
      if (!f.alive || (f.fly && !ranged)) continue;
      const d = Math.hypot(f.g[0] - m.pos[0], f.g[1] - m.pos[1]);
      if (d < near) { near = d; best = f; }
    }
    return best;
  }

  /** krok świata; zwraca zdarzenia: [odbiorca albo null – wszyscy w pobliżu, wiadomość] */
  tick(dt: number, list: Fighter[]): [string | null, MobMsg][] {
    this.time += dt;
    this.fighters = new Map(list.map((f) => [f.id, f]));
    const out: [string | null, MobMsg][] = [], live: WorldMob[] = [];
    for (const m of this.mobs.values()) {
      if (list.some((f) => Math.abs(f.g[0] - m.pos[0]) < K.active && Math.abs(f.g[1] - m.pos[1]) < K.active)) live.push(m);
      else if (m.state === 'dead') this.step(m, dt, null, out);
      else if (m.state !== 'idle') { calmMob(m); this.calm(m); }                // wszyscy odeszli
    }
    let paths = 4;
    const nav = (a: Vec, b: Vec) => (paths-- > 0 ? navPath(a, b, this.map.walk) : undefined);
    for (const m of live) {
      const f = this.target(m);
      for (let k = 0; k < 2; k++) this.step(m, dt / 2, f, out, nav);             // dwa półkroki: odrzut nie przeskoczy ściany
      if (f && m.state === 'chase') m.tgt = f.id;
    }
    const awake = list.filter((f) => f.alive && f.cap !== 0);
    const bandits = live.filter((m) => m.kind === 'bandit'), golems = live.filter((m) => m.kind === 'golem');
    for (const f of awake) {
      if (bandits.length) alertCamp(bandits, f.g, f.fly);
      if (golems.length && !f.fly) wakeNextGolem(golems, f.g);
    }
    const ev: MobEvent[] = [];
    shamanHeals(live.filter((m) => m.kind.startsWith('goblin')), dt, ev);
    for (const e of ev) if (e.type === 'heal') { (e.mob as WorldMob).atkN++; out.push([null, { t: 'heal', id: e.mob.id, target: e.target.id, dmg: e.amount }]); }
    this.guard(dt, live);
    // mieszkańcy bronią miasta
    const raid = live.filter((m) => inTown(m.pos));
    for (const f of this.folk) { const m = f.step(dt, raid); if (m) this.hurt(m, f.def.dmg); }
    return out;
  }

  private step(m: WorldMob, dt: number, f: Fighter | null, out: [string | null, MobMsg][], nav?: (a: Vec, b: Vec) => Vec[] | null | undefined) {
    const ev: MobEvent[] = [], M = this.map, dungeon = this.inside(m), was = m.atkT;
    const pos: Vec = f ? f.g : [-1e6, -1e6];
    updateMob(m, dt, { pos, alive: !!f, h: f?.h, aggroCap: f?.cap, flying: f?.fly, sees: dungeon && f ? (from) => clearLine(from, pos, M.sight, 0) : undefined },
      M.walk, this.rng, ev, M.height, dungeon ? undefined : calmZone, nav);
    if (m.atkT >= 0 && (was < 0 || m.atkT < was)) m.atkN++;
    for (const e of ev) {
      if (e.type === 'respawn') {
        this.calm(m);
        const p = m.fixed ? null : respawnSpot(m, M, [...this.fighters.values()].map((x) => x.g), this.rng);
        if (p) { m.home = [p[0], p[1]]; m.pos = [p[0], p[1]]; }
      } else if (f && (e.type === 'attack' || e.type === 'shoot')) {
        out.push([f.id, { t: e.type, id: m.id, dmg: e.dmg, ...(e.type === 'attack' ? { dt: e.dmgType, poison: e.poison } : {}) }]);
      }
    }
    if (m.state !== 'chase' && m.state !== 'dead' && m.score.size && m.hp >= mobDef(m).hp) this.calm(m);
  }
  private calm(m: WorldMob) { m.score.clear(); m.support.clear(); m.tgt = undefined; }

  /** strażnicy miasta biją potwory przy posterunkach – zdrowie zbite przez nich nie daje nikomu doświadczenia */
  private guard(dt: number, live: WorldMob[]) {
    for (const g of this.guards) {
      const d = (m: WorldMob) => Math.hypot(m.pos[0] - g.g[0], m.pos[1] - g.g[1]);
      let m = g.target != null ? this.mobs.get(g.target) : undefined;
      if (!m || m.state === 'dead' || d(m) > G.range * 1.3) {
        m = live.filter((x) => x.state !== 'dead' && !x.dormant && d(x) < G.range).sort((a, b) => d(a) - d(b))[0];
        g.target = m?.id ?? null;
        g.cd = m ? d(m) / G.speed : 0;
      }
      if (!m || (g.cd -= dt) > 0) continue;
      g.cd = G.every;
      this.hurt(m, G.hit);
    }
  }
  private hurt(m: WorldMob, dmg: number) { if (damageMob(m, dmg)) { this.onKill(m); this.calm(m); } }

  /** cel w zasięgu gracza */
  private reach(id: string, mob: number): { m: WorldMob; f: Fighter } | null {
    const m = this.mobs.get(mob), f = this.fighters.get(id);
    return m && f?.alive && m.state !== 'dead' && !m.dormant && Math.hypot(m.pos[0] - f.g[0], m.pos[1] - f.g[1]) <= K.reach ? { m, f } : null;
  }
  private give(m: WorldMob, id: string, n: number) { if (n > 0) m.score.set(id, (m.score.get(id) ?? 0) + n); }
  private giveSupport(m: WorldMob, id: string, n: number) {
    const had = m.support.get(id) ?? 0, add = Math.min(n, mobDef(m).hp * P.supportMax - had);
    if (add <= 0) return;
    m.support.set(id, had + add);
    this.give(m, id, add);
  }

  /** obrażenia od gracza, przycięte do możliwych na jego poziomie; 0 – samo zaczepienie (pudło) */
  hit(id: string, mob: number, dmg: number) {
    const x = this.reach(id, mob);
    if (!x || !Number.isFinite(dmg) || dmg < 0) return;
    const { m, f } = x, cap = K.hit.base + K.hit.perLevel * f.level, b = this.budget.get(id) ?? { n: cap * K.hit.rate, t: this.time };
    b.n = Math.min(cap * K.hit.rate, b.n + cap * K.hit.rate * (this.time - b.t));
    b.t = this.time;
    const n = Math.round(Math.min(dmg, cap, b.n));
    b.n -= n;
    this.budget.set(id, b);
    const eff = Math.min(n, m.hp);
    this.give(m, id, eff);
    const buff = this.buffs.get(id);
    if (buff && buff.until > this.time) this.giveSupport(m, buff.by, eff * P.buff);
    m.tgt ??= id;
    this.hurt(m, n);
  }

  /** efekt umiejętności: ogłuszenie, klątwa, odrzut, przyciągnięcie… – czas przycięty; osłabianie liczy się jako wsparcie */
  fx(id: string, mob: number, e: Fx) {
    const x = this.reach(id, mob);
    if (!x) return;
    const { m, f } = x, M = K.fx, hp = mobDef(m).hp, t = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);
    let weak = 0;
    const set = (k: 'stun' | 'root' | 'frozen' | 'curse' | 'darkWeak') => { const v = t(e[k], M[k]), old = m[k] ?? 0; if (v > old) { weak += v - old; m[k] = v; } };
    set('stun'); set('root'); set('frozen'); set('curse'); set('darkWeak');
    if (m.frozen) { m.atkT = -1; m.hitDue = false; }
    if (Array.isArray(e.knock)) {
      const l = Math.hypot(e.knock[0], e.knock[1]), d = t(e.knock[2], M.knock);
      if (Number.isFinite(l) && l > 0 && d > 0) m.knock = { dir: [e.knock[0] / l, e.knock[1] / l], left: d };
    }
    if (Array.isArray(e.pull)) {
      const p: Vec = [Number(e.pull[0]), Number(e.pull[1])];
      if (p.every(Number.isFinite) && Math.hypot(p[0] - f.g[0], p[1] - f.g[1]) <= 60 && Math.hypot(p[0] - m.pos[0], p[1] - m.pos[1]) <= M.pull && this.map.walk(p[0], p[1])) { m.pos = p; m.path = undefined; }
    }
    if (e.leech && m.tgt === id) leech(m);
    if (weak > 0) { this.giveSupport(m, id, weak * P.weaken * hp); m.tgt ??= id; if (m.state === 'idle') m.state = 'chase'; }
  }

  /** wyleczenie kogoś: punkty wsparcia przy potworach, z którymi leczony walczy */
  healed(by: string, who: string, amount: number) {
    if (by === who || amount <= 0) return;
    const foes = [...this.mobs.values()].filter((m) => m.state === 'chase' && (m.tgt === who || m.score.has(who)));
    for (const m of foes) this.giveSupport(m, by, (amount * P.heal) / foes.length);
  }
  buffed(by: string, who: string, time: number) { if (by !== who) this.buffs.set(who, { by, until: this.time + time }); }

  forget(id: string) {
    this.seen.delete(id); this.budget.delete(id); this.buffs.delete(id);
    for (const m of this.mobs.values()) { m.score.delete(id); if (m.tgt === id) m.tgt = undefined; }
  }

  /** co zmieniło się dla gracza stojącego w g od poprzedniego taktu */
  view(id: string, g: Vec): MobView {
    let S = this.seen.get(id);
    if (!S) this.seen.set(id, (S = new Map()));
    const out: MobView = { in: [], out: [], up: [] };
    for (const m of this.mobs.values()) {
      const had = S.get(m.id), d = Math.hypot(m.pos[0] - g[0], m.pos[1] - g[1]);
      if (d > O.sight + (had === undefined ? 0 : O.sightKeep)) { if (had !== undefined) { S.delete(m.id); out.out.push(m.id); } continue; }
      const p = poseOf(m), key = p.slice(0, 7).join() + (p[7] ? p[7].map((x) => (x > 0 ? 1 : 0)).join('') : '');
      if (had === undefined) out.in.push({ id: m.id, k: m.kind, l: m.level, c: m.cell, h: m.home, v: m.variant, o: m.order, s: m.seatFace, f: m.fixed, d: r1(m.deadT), p });
      else if (had !== key) out.up.push(p);
      S.set(m.id, key);
    }
    return out;
  }
}
