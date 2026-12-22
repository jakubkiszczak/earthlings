// Rekiny: stała liczba (BALANCE.sharks.count) pływa po całym morzu. Gdy bohater płynie wpław, po losowym czasie podpływa do
// niego najbliższy rekin, krąży wokół i gryzie co biteEvery s. Czysta logika – tafla morza przez funkcję `sea`.
import { BALANCE } from '../data/balance';
import { CORPSE_TIME, MOBS, makeMob, type Mob, type Rng, type Vec } from './combat';

const S = BALANCE.sharks;

export interface SharkEnv {
  /** pozycja bohatera (globalnie) i czy płynie wpław po morzu (żywy, bez łodzi) */
  hero: Vec; swimming: boolean;
  /** czy punkt to tafla morza, po której rekin może pływać */
  sea: (u: number, v: number) => boolean;
  /** losowy punkt w granicach morza (sprawdzany przez `sea`) */
  anywhere: (rng: Rng) => Vec;
}

const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** po ilu sekundach od wejścia do wody (albo śmierci poprzedniego rekina) podpływa rekin */
export const huntDelay = (rng: Rng) => S.wait[0] + rng() * (S.wait[1] - S.wait[0]);

export class SharkPack {
  readonly sharks: Mob[];
  /** rekin, który poluje na bohatera */
  hunter: Mob | null = null;
  /** czas do podpłynięcia (s); null – bohater nie płynie wpław */
  wait: number | null = null;
  private bite = 0;
  private angle = 0;
  /** cel rejsu i czas opływania przeszkody po drodze do niego */
  private readonly to = new Map<Mob, { p: Vec; slide: number }>();
  private placed = false;

  constructor(firstId: number, private readonly rng: Rng) {
    this.sharks = Array.from({ length: S.count }, (_, i) => makeMob(firstId + i, 'shark', [0, 0], [0, 0]));
  }

  /** rekiny rozpływają się od nowa po morzu, na którym jest bohater (przeprawa przez mgłę) */
  scatter() { this.placed = false; this.hunter = null; this.wait = null; }

  /** zwraca true, gdy rekin właśnie ugryzł bohatera */
  update(dt: number, e: SharkEnv): boolean {
    if (!this.placed) { this.placed = true; for (const m of this.sharks) this.place(m, e); }
    for (const m of this.sharks) this.roam(m, dt, e);
    if (!e.swimming) { this.hunter = null; this.wait = null; return false; }
    if (this.hunter?.state === 'dead') { this.hunter = null; this.wait = null; }
    if (this.wait == null) this.wait = huntDelay(this.rng);
    if (!this.hunter) {
      this.wait -= dt;
      if (this.wait > 0) return false;
      this.hunter = this.pickHunter(e);
      this.bite = 0;
      if (!this.hunter) return false;
    }
    return this.hunt(this.hunter, dt, e);
  }

  /** nowe losowe miejsce na morzu, z dala od bohatera */
  private place(m: Mob, e: SharkEnv) {
    this.to.delete(m);
    for (let i = 0; i < 60; i++) {
      const p = e.anywhere(this.rng);
      if (e.sea(p[0], p[1]) && dist(p, e.hero) > S.far) { m.pos = p; return; }
    }
  }

  /** najbliższy żywy rekin; gdy jest daleko – wypływa z głębiny w odległości `from` (poza ekranem), żeby zdążyć */
  private pickHunter(e: SharkEnv): Mob | null {
    const m = this.sharks.filter((x) => x.state !== 'dead').sort((a, b) => dist(a.pos, e.hero) - dist(b.pos, e.hero))[0];
    if (!m) return null;
    if (dist(m.pos, e.hero) > S.far) {
      const a0 = this.rng() * Math.PI * 2;
      search: for (const r of [S.from, S.from * 0.75, S.from * 0.5]) for (let k = 0; k < 16; k++) {
        const a = a0 + (k * Math.PI) / 8, p: Vec = [e.hero[0] + Math.cos(a) * r, e.hero[1] + Math.sin(a) * r];
        if (e.sea(p[0], p[1])) { m.pos = p; break search; }
      }
    }
    this.to.delete(m);
    return m;
  }

  private hunt(m: Mob, dt: number, e: SharkEnv): boolean {
    this.bite = Math.max(0, this.bite - dt);
    if (m.stun > 0) return false;
    const near = dist(m.pos, e.hero) <= S.biteRange;
    // przy bohaterze krąży, dalej – płynie prosto na niego
    this.angle += dt * 1.4;
    const goal: Vec = near ? [e.hero[0] + Math.cos(this.angle) * S.circle, e.hero[1] + Math.sin(this.angle) * S.circle] : e.hero;
    this.swim(m, goal, S.chase * dt, e.sea);
    if (dist(m.pos, e.hero) > S.biteRange || this.bite > 0) return false;
    this.bite = MOBS.shark.atkEvery;
    m.face = [e.hero[0] - m.pos[0], e.hero[1] - m.pos[1]];
    return true;
  }

  /** czas po śmierci i odrodzenie; rekin, który nie poluje, płynie od punktu do punktu po całym morzu */
  private roam(m: Mob, dt: number, e: SharkEnv) {
    if (m.state === 'dead') {
      m.deadT += dt;
      if (m.deadT > (MOBS.shark.respawn ?? CORPSE_TIME)) { Object.assign(m, makeMob(m.id, 'shark', m.cell, m.pos, m.level)); this.place(m, e); }
      return;
    }
    m.state = 'idle';
    m.knock = null;
    m.stun = Math.max(0, m.stun - dt);
    if (m === this.hunter || m.stun > 0) return;
    if (!e.sea(m.pos[0], m.pos[1])) { this.place(m, e); return; }    // np. komórka się wczytała i jest tu wysepka
    let t = this.to.get(m);
    if (!t || dist(m.pos, t.p) < 12) {
      for (let i = 0; i < 12; i++) { const p = e.anywhere(this.rng); if (e.sea(p[0], p[1])) { t = { p, slide: 0 }; break; } }
      if (!t) return;
      this.to.set(m, t);
    }
    const off = this.swim(m, t.p, MOBS.shark.speed * dt, e.sea);
    if (off) t.slide += dt;
    if (off == null || t.slide > 12) this.to.delete(m);      // zatoka albo brzeg bez przejścia – nowy cel
  }

  /** krok w stronę celu; brzeg i wysepki opływa bokiem; zwraca odchylenie od kursu (0 – prosto), null – nie ma dokąd */
  private swim(m: Mob, t: Vec, step: number, sea: SharkEnv['sea']): number | null {
    const du = t[0] - m.pos[0], dv = t[1] - m.pos[1], l = Math.hypot(du, dv);
    if (l < 0.5) return 0;
    const a0 = Math.atan2(dv, du), k = Math.min(step, l);
    for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const c = Math.cos(a0 + off), s = Math.sin(a0 + off);
      if (!sea(m.pos[0] + c * (k + 12), m.pos[1] + s * (k + 12))) continue;
      m.pos = [m.pos[0] + c * k, m.pos[1] + s * k];
      m.face = [c, s];
      m.moving = true;
      return off;
    }
    m.moving = false;
    return null;
  }
}
