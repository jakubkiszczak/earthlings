// Statek piracki z nieumarłym piratem: jeden pływa po morzu wokół Stilden. Pirat nie schodzi ze statku – chodzi po pokładzie
// i strzela magiczną kulą. Statek trzyma się z dala od brzegów i wysepek (BALANCE.pirates.shore). Pirata i statek można zabić
// osobno: bez pirata statek dryfuje, zatopiony zabiera pirata ze sobą. Czysta logika – morze i ląd przez funkcje.
import { BALANCE } from '../data/balance';
import { MOBS, makeMob, type Mob, type MobEvent, type Rng, type Vec } from './combat';

const P = BALANCE.pirates;
const PI2 = Math.PI * 2;

export interface PirateEnv {
  hero: Vec;
  /** bohater żyje i może być celem (nie w budynku, nie w trybie spokojnym) */
  alive: boolean;
  /** największa odległość zauważenia (skradanie, kamuflaż) */
  aggroCap?: number;
  /** tafla morza, po której można pływać */
  sea: (u: number, v: number) => boolean;
  /** ląd albo wysepka (mgła na końcu morza to nie brzeg) */
  shore: (u: number, v: number) => boolean;
  /** losowy punkt w granicach morza */
  anywhere: (rng: Rng) => Vec;
}

const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** czy środek statku może tu być: sam punkt na morzu, a w promieniu r nie ma lądu */
export function openSea(p: Vec, r: number, e: Pick<PirateEnv, 'sea' | 'shore'>): boolean {
  if (!e.sea(p[0], p[1])) return false;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI2, c = Math.cos(a), s = Math.sin(a);
    if (e.shore(p[0] + c * r, p[1] + s * r) || e.shore(p[0] + c * r * 0.5, p[1] + s * r * 0.5)) return false;
  }
  return true;
}

export class PirateShip {
  readonly ship: Mob;
  readonly pirate: Mob;
  /** kurs (rad, układ świata) i miejsce pirata na pokładzie: 0 – rufa, 1 – dziób */
  heading = 0;
  along = 0.5;
  private placed = false;
  private goal: Vec | null = null;
  private walkTo = 0.5;
  private rest = 0;
  /** co ile sekund sternik wybiera kurs; wybrany kurs i czy można płynąć */
  private think = 0;
  private want = 0;
  private go = false;
  private lost = 0;

  constructor(firstId: number, private readonly rng: Rng) {
    this.ship = makeMob(firstId, 'pirate_ship', [0, 0], [0, 0]);
    this.pirate = makeMob(firstId + 1, 'pirate', [0, 0], [0, 0]);
  }

  /** statek w wybranym miejscu (testy) */
  put(p: Vec, heading = 0) { this.placed = true; this.ship.pos = [p[0], p[1]]; this.heading = heading; this.goal = null; this.think = 0; this.board(); }

  update(dt: number, e: PirateEnv, out: MobEvent[]) {
    if (!this.placed && !this.launch(e)) return;
    const S = this.ship, C = this.pirate;
    if (S.state === 'dead') {
      S.deadT += dt;
      if (C.state !== 'dead') { C.hp = 0; C.state = 'dead'; C.deadT = 0; C.atkT = -1; C.burn = 0; }
      C.deadT += dt;
      if (S.deadT > (MOBS.pirate_ship.respawn ?? 0) && this.launch(e)) {
        Object.assign(S, makeMob(S.id, 'pirate_ship', S.cell, S.pos, S.level));
        Object.assign(C, makeMob(C.id, 'pirate', C.cell, C.pos, C.level));
        this.board();
      }
      return;
    }
    S.knock = null; S.state = 'idle';
    S.stun = Math.max(0, S.stun - dt); S.root = Math.max(0, (S.root ?? 0) - dt); S.frozen = Math.max(0, (S.frozen ?? 0) - dt);
    const manned = C.state !== 'dead';
    const cap = Math.min(P.aggro, e.aggroCap ?? Infinity), sees = manned && e.alive && dist(S.pos, e.hero) <= cap;
    this.sail(dt, e, manned && !S.stun && !S.root && !S.frozen, sees);
    if (manned) this.crew(dt, e, sees, out);
    else {
      C.deadT += dt;
      if (C.deadT > (MOBS.pirate.respawn ?? 0)) Object.assign(C, makeMob(C.id, 'pirate', C.cell, C.pos, C.level));
    }
    this.board();
  }

  /** pozycja pirata wynika z miejsca na pokładzie */
  private board() {
    const k = P.deck[0] + (P.deck[1] - P.deck[0]) * this.along;
    this.ship.face = [Math.cos(this.heading), Math.sin(this.heading)];
    this.pirate.pos = [this.ship.pos[0] + this.ship.face[0] * k, this.ship.pos[1] + this.ship.face[1] * k];
  }

  private clearAt(p: Vec, a: number, e: PirateEnv) {
    const c = Math.cos(a), s = Math.sin(a);
    return openSea(p, P.shore + P.beam, e) && !e.shore(p[0] + c * (P.half + P.shore), p[1] + s * (P.half + P.shore)) && e.sea(p[0] + c * P.half, p[1] + s * P.half);
  }

  private launch(e: PirateEnv): boolean {
    for (let i = 0; i < 40; i++) {
      const p = e.anywhere(this.rng), a = this.rng() * PI2;
      if (dist(p, e.hero) < P.far || !this.clearAt(p, a, e)) continue;
      this.put(p, a);
      return true;
    }
    return false;
  }

  private sail(dt: number, e: PirateEnv, able: boolean, sees: boolean) {
    const S = this.ship;
    S.moving = false;
    if (!able) return;
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.4;
      if (sees && dist(S.pos, e.hero) > P.keep) this.goal = [e.hero[0], e.hero[1]];
      else if (sees) this.goal = null;
      else if (!this.goal || dist(S.pos, this.goal) < 60 || this.lost > 10) {
        this.lost = 0;
        this.goal = null;
        for (let i = 0; i < 12 && !this.goal; i++) { const p = e.anywhere(this.rng); if (openSea(p, P.shore + P.beam, e)) this.goal = p; }
      }
      this.go = false;
      if (this.goal) {
        const a0 = Math.atan2(this.goal[1] - S.pos[1], this.goal[0] - S.pos[0]);
        for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
          const a = a0 + off, p: Vec = [S.pos[0] + Math.cos(a) * 24, S.pos[1] + Math.sin(a) * 24];
          if (!this.clearAt(p, a, e)) continue;
          this.want = a; this.go = true;
          break;
        }
      }
      if (!this.go) this.lost += 4;
    }
    if (!this.go) return;
    this.lost += dt * (Math.abs(wrap(this.want - Math.atan2((this.goal?.[1] ?? 0) - S.pos[1], (this.goal?.[0] ?? 0) - S.pos[0]))) > 0.6 ? 1 : 0);
    const turn = wrap(this.want - this.heading);
    this.heading = wrap(this.heading + Math.sign(turn) * Math.min(Math.abs(turn), P.turn * dt));
    // w ostrym zakręcie prawie stoi; płynie tylko tam, gdzie od brzegu zostaje odstęp
    const v = MOBS.pirate_ship.speed * Math.max(0, Math.cos(turn)) * ((S.slow ?? 0) > 0 ? 0.6 : 1) * dt;
    const n: Vec = [S.pos[0] + Math.cos(this.heading) * v, S.pos[1] + Math.sin(this.heading) * v];
    if (v > 0 && this.clearAt(n, this.heading, e)) { S.pos = n; S.moving = true; }
  }

  private crew(dt: number, e: PirateEnv, sees: boolean, out: MobEvent[]) {
    const C = this.pirate, D = MOBS.pirate;
    C.knock = null; C.moving = false;
    C.stun = Math.max(0, C.stun - dt); C.root = Math.max(0, (C.root ?? 0) - dt); C.frozen = Math.max(0, (C.frozen ?? 0) - dt); C.slow = Math.max(0, (C.slow ?? 0) - dt);
    C.atkCd = Math.max(0, C.atkCd - dt * (C.slow > 0 ? 0.6 : 1));
    C.state = sees ? 'chase' : 'idle';
    if (C.stun > 0 || C.frozen > 0) { C.atkT = -1; C.hitDue = false; return; }
    const to: Vec = [e.hero[0] - C.pos[0], e.hero[1] - C.pos[1]], near = sees && Math.hypot(...to) <= D.range;
    if (C.atkT >= 0) {
      C.atkT += dt;
      if (sees) C.face = to;
      if (C.hitDue && C.atkT >= (D.hitAt ?? 0)) { C.hitDue = false; if (e.alive) out.push({ type: 'shoot', mob: C, dmg: D.dmg }); }
      if (C.atkT > (D.atkAnim ?? 0.7)) C.atkT = -1;
      return;
    }
    if (near && C.atkCd <= 0) { C.atkT = 0; C.hitDue = true; C.atkCd = D.atkEvery; C.face = to; return; }
    if (C.root > 0) return;
    // spacer po pokładzie; gdy widzi bohatera – na koniec pokładu bliższy niemu
    if (sees) this.walkTo = Math.cos(this.heading) * (e.hero[0] - this.ship.pos[0]) + Math.sin(this.heading) * (e.hero[1] - this.ship.pos[1]) > 0 ? 1 : 0;
    else if ((this.rest -= dt) <= 0) { this.rest = 3 + this.rng() * 5; this.walkTo = this.rng(); }
    const len = P.deck[1] - P.deck[0], d = (this.walkTo - this.along) * len, step = Math.min(Math.abs(d), D.speed * dt);
    if (Math.abs(d) < 1) { if (near) C.face = to; return; }
    this.along += (Math.sign(d) * step) / len;
    C.face = [Math.cos(this.heading) * Math.sign(d), Math.sin(this.heading) * Math.sign(d)];
    C.moving = true;
  }
}
