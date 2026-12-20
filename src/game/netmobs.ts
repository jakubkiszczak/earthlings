// Potwory ze wspólnego serwera po stronie gry: ruch wygładzony między migawkami, zdrowie z przewidywaniem własnych ciosów
// i zbieranie czynów bohatera (ciosy, ogłuszenia, klątwy…) do wysłania. AI liczy serwer (src/logic/mobworld.ts).
import { ATTACK_ANIM, makeMob, mobDef, type Mob, type Vec } from '../logic/combat';
import { MF, STATES, type Fx, type MobIntro, type MobPose, type MobView } from '../logic/mobworld';
import type { Acts } from '../logic/online';

const DELAY = 0.2;
const GAP = 0.25;
const SNAP = 160;
const KEYS = ['stun', 'root', 'frozen', 'curse', 'darkWeak'] as const;

interface Net { m: Mob; shots: { t: number; g: Vec; face: Vec }[]; hp: number; atkN: number; pend: { n: number; t: number }[]; known: number[]; state: Mob['state']; pullT: number; drag: boolean }

export class NetMobs {
  readonly all = new Map<number, Net>();
  private acts: Acts = { hits: [], fx: [] };
  private t = 0;
  private off = Infinity;
  private sendT = 0;
  constructor(private readonly mobs: Map<number, Mob>, private readonly send: (a: Acts) => void) {}

  private add(i: MobIntro) {
    const m = makeMob(i.id, i.k, i.c, i.h, i.l);
    m.variant = i.v; m.fixed = i.f; m.order = i.o; m.deadT = i.d;
    if (i.s) { m.seatFace = i.s; m.sitT = 1; }
    const n: Net = { m, shots: [], hp: i.p[4], atkN: i.p[6], pend: [], known: [0, 0, 0, 0, 0], state: 'idle', pullT: 0, drag: false };
    this.all.set(i.id, n);
    this.mobs.set(i.id, m);
    m.pos = [i.p[1], i.p[2]];
    this.pose(n, i.p, this.t);
  }
  private drop(id: number) { this.all.delete(id); this.mobs.delete(id); }
  clear() { for (const id of [...this.all.keys()]) this.drop(id); this.acts = { hits: [], fx: [] }; }

  private pose(n: Net, p: MobPose, t: number) {
    const m = n.m, a = (p[3] / 64) * Math.PI * 2, f = p[5], was = m.state, last = n.shots.at(-1), face: Vec = [Math.cos(a), Math.sin(a)];
    if (last && t - last.t > GAP) n.shots.push({ ...last, t: t - 0.1 });
    n.shots.push({ t, g: [p[1], p[2]], face });
    if (n.shots.length > 12) n.shots.shift();
    // zdrowie z serwera: zbite punkty zdejmują najstarsze własne ciosy, które jeszcze nie wróciły
    let gone = n.hp - p[4];
    while (gone > 0 && n.pend.length) { const q = n.pend[0], k = Math.min(gone, q.n); q.n -= k; gone -= k; if (q.n <= 0) n.pend.shift(); }
    n.hp = p[4];
    m.state = n.state = STATES[f & 3];
    m.moving = !!(f & MF.moving);
    m.dormant = !!(f & MF.dormant);
    const seated = !!(f & MF.seated);
    if (seated && !m.seated) m.sitT = 0;
    m.seated = seated;
    m.wakeT = f & MF.waking ? Math.max(0, m.wakeT ?? 0) : -1;
    m.riseT = f & MF.rising ? Math.max(0, m.riseT ?? 0) : -1;
    if (p[6] !== n.atkN) { n.atkN = p[6]; m.atkT = 0; }
    if (m.state === 'dead' && was !== 'dead') { m.deadT = 0; m.atkT = -1; m.burn = 0; n.pend = []; }
    if (m.state !== 'dead' && was === 'dead') { n.shots = [{ t, g: [p[1], p[2]], face }]; m.pos = [p[1], p[2]]; }
    KEYS.forEach((k, i) => { m[k] = p[7]?.[i] ?? 0; n.known[i] = m[k]!; });
  }

  /** wiadomość z serwera; t – zegar serwera */
  apply(v: MobView & { t: number }) {
    this.off = Math.min(this.off + 0.002, this.t - v.t);
    const t = v.t + this.off;
    for (const id of v.out) this.drop(id);
    for (const i of v.in) { if (this.all.has(i.id)) this.drop(i.id); this.add(i); }
    for (const p of v.up) { const n = this.all.get(p[0]); if (n) this.pose(n, p, t); }
  }

  /** ruch i czasy animacji; potem stan „znany serwerowi”, z którym flush() porówna zmiany zrobione przez walkę bohatera */
  update(dt: number) {
    this.t += dt;
    const at = this.t - DELAY;
    for (const n of this.all.values()) {
      const m = n.m, S = n.shots;
      while (S.length > 1 && S[1].t <= at) S.shift();
      const a = S[0], b = S[1];
      if (a && !m.dragged) {
        const k = b && at > a.t && Math.hypot(b.g[0] - a.g[0], b.g[1] - a.g[1]) < SNAP ? (at - a.t) / (b.t - a.t) : 0;
        m.pos = [a.g[0] + (k ? (b.g[0] - a.g[0]) * k : 0), a.g[1] + (k ? (b.g[1] - a.g[1]) * k : 0)];
        m.face = k > 0.5 ? b.face : a.face;
      }
      if (m.state === 'dead') { m.deadT += dt; m.hp = 0; continue; }
      if (m.atkT >= 0 && (m.atkT += dt) > (mobDef(m).atkAnim ?? ATTACK_ANIM)) m.atkT = -1;
      if (m.seated) m.sitT = (m.sitT ?? 0) + dt;
      if ((m.wakeT ?? -1) >= 0) m.wakeT! += dt;
      if ((m.riseT ?? -1) >= 0) m.riseT! += dt;
      KEYS.forEach((k, i) => { m[k] = Math.max(0, (m[k] ?? 0) - dt); n.known[i] = m[k]!; });
      n.pend = n.pend.filter((q) => this.t - q.t < 0.6);
      m.hp = Math.max(1, n.hp - n.pend.reduce((s, q) => s + q.n, 0));
      m.knock = null;
      m.state = n.state;
    }
  }

  /** cios bohatera: zdrowie spada od razu, o śmierci decyduje serwer */
  hit(m: Mob, dmg: number) {
    const n = this.all.get(m.id);
    if (!n || m.state === 'dead' || m.dormant) return;
    this.acts.hits.push([m.id, dmg]);
    n.pend.push({ n: dmg, t: this.t });
    m.hp = Math.max(1, m.hp - dmg);
  }
  leech(m: Mob) { this.acts.fx.push([m.id, { leech: true }]); }

  /** co klatkę po walce: zmiany stanu potworów zrobione przez umiejętności → wiadomość do serwera (najwyżej 20 na sekundę) */
  flush(dt: number) {
    for (const n of this.all.values()) {
      const m = n.m, fx: Fx = {};
      let any = false;
      KEYS.forEach((k, i) => { const v = m[k] ?? 0; if (v > n.known[i] + 0.05) { fx[k] = v; n.known[i] = v; any = true; } });
      if (m.knock) { fx.knock = [m.knock.dir[0], m.knock.dir[1], m.knock.left]; m.knock = null; any = true; }
      n.pullT -= dt;
      if (m.dragged ? n.pullT <= 0 : n.drag) { fx.pull = [m.pos[0], m.pos[1]]; n.pullT = 0.1; any = true; }
      if (n.drag && !m.dragged) n.shots = [{ t: this.t - DELAY, g: [m.pos[0], m.pos[1]], face: m.face }];
      n.drag = !!m.dragged;
      if (any) this.acts.fx.push([m.id, fx]);
      else if (n.state === 'idle' && m.state === 'chase') this.acts.hits.push([m.id, 0]);      // pudło zaczepia
      m.state = n.state;
    }
    this.sendT -= dt;
    if (this.sendT > 0 || (!this.acts.hits.length && !this.acts.fx.length)) return;
    this.sendT = 0.05;
    this.send({ hits: this.acts.hits.splice(0, 60), fx: this.acts.fx.splice(0, 60) });
  }
}
