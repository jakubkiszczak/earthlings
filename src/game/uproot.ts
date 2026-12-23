// Półolbrzym i drzewa: wyrywanie (szarpanie pnia, dźwignięcie), drzewo trzymane nad głową, celownik i rzut.
// Zasady – src/logic/uproot.ts; postać ma osobny arkusz klatek *_tree (tools/racepack/render_giant.py).
import { Container, Graphics } from 'pixi.js';
import { BALANCE } from '../data/balance';
import type { Hero } from '../entities/actors';
import type { Vec } from '../logic/combat';
import { LIFT_FROM, throwFrame, THROW_T, uprootFrame, uprootTime } from '../logic/uproot';
import type { Atlas } from '../render/atlas';
import type { TreeRef, World } from '../world/world';
import type { TreeManager } from './trees';

/** wysokość dłoni nad stopami (px) z drzewem nad głową; miejsce chwytu na drzewie (część wysokości od korzeni) */
export const HANDS = 86;
const HOLD_AT = 0.3;

/** drzewo z bryłą korzeni, środek w miejscu chwytu, położone poziomo (korzenie po lewej) */
export function uprootedTree(atlas: Atlas, look: string[]): Container {
  const out = new Container(), t = new Container();
  let top = 0;
  for (const n of look) if (atlas.has(n)) { t.addChild(atlas.sprite(n)); const f = atlas.frame(n); top = Math.max(top, f[5]); }
  const g = new Graphics();                                           // korzenie i ziemia
  g.ellipse(0, 1, 11, 6).fill(0x3a2412).ellipse(0, 0, 9, 4).fill(0x6a4628);
  for (const [x, y, w, h] of [[-12, 2, 3, 6], [-7, 4, 3, 8], [-1, 5, 2, 9], [4, 4, 3, 7], [9, 2, 3, 5]]) g.rect(x, y, w, h).fill(0x4a2e18).rect(x, y, 1, h).fill(0x8a5e36);
  t.addChild(g);
  t.position.set(-top * HOLD_AT, 0);
  t.rotation = Math.PI / 2;
  out.addChild(t);
  return out;
}

export class Uproot {
  /** wyrywanie w toku */
  pull: { tree: TreeRef; lvl: number; t: number; T: number } | null = null;
  /** drzewo nad głową */
  held: { look: string[]; lvl: number } | null = null;
  private thr: { t: number; go: () => void } | null = null;
  private lift = 0;
  private gone = 0;
  private sprite: Container | null = null;
  private readonly bar = new Graphics();
  private readonly ring = new Graphics();

  constructor(private readonly world: World, private readonly atlas: Atlas, private readonly hero: Hero, private readonly trees: TreeManager) {
    this.bar.zIndex = 1e7;
  }
  get busy() { return !!this.pull || !!this.held || !!this.thr; }
  /** drzewo już oderwane od ziemi – ruch nie przerywa */
  get lifting() { return !!this.pull && this.pull.t / this.pull.T >= LIFT_FROM; }

  start(tree: TreeRef, lvl: number) { this.pull = { tree, lvl, t: 0, T: uprootTime(lvl) }; }
  cancel() {
    if (this.pull && !this.pull.tree.obj.destroyed) this.pull.tree.obj.rotation = 0;
    this.pull = null;
    this.bar.clear(); this.bar.removeFromParent();
    if (!this.held && !this.thr) { this.hero.carry = null; this.drop(); }
  }
  /** drzewo znika z rąk (odłożone, śmierć, wejście do budynku) */
  drop() {
    this.held = null; this.thr = null; this.lift = 0;
    this.sprite?.destroy({ children: true }); this.sprite = null;
    this.ring.clear(); this.ring.removeFromParent();
    if (!this.pull) this.hero.carry = null;
  }
  /** rzut: go – chwila wypuszczenia */
  toss(go: (held: { look: string[]; lvl: number }) => void) {
    const h = this.held;
    if (!h || this.thr) return;
    this.thr = { t: 0, go: () => go(h) };
  }
  get throwing() { return !!this.thr; }

  /** co klatkę; aim – cel (już przycięty do zasięgu); zwraca wyrwane drzewo */
  update(dt: number, t: number, aim: Vec | null): { tree: TreeRef; lvl: number } | null {
    const H = this.hero;
    let done: { tree: TreeRef; lvl: number } | null = null;
    if (this.pull) {
      const P = this.pull, was = P.t / P.T;
      if (was < LIFT_FROM) {                                          // obrót widoku przebudowuje drzewa – szukamy tego samego
        const now = this.trees.live(P.tree);
        this.gone = now ? 0 : this.gone + dt;
        if (!now) { if (this.gone > 20) this.cancel(); return null; }
        P.tree = now;
        if (this.trees.isDown(now)) { this.cancel(); return null; }
      }
      const o = P.tree.obj;
      P.t += dt;
      const p = Math.min(1, P.t / P.T);
      H.carry = uprootFrame(p, P.t);
      if (p < LIFT_FROM) {
        o.rotation = H.carry === 0 ? 0 : Math.sin(P.t * 11) * (0.02 + 0.05 * p);          // pień się kiwa coraz mocniej
        const w = 30, top = Math.max(-150, P.tree.by0) - 8;
        if (this.bar.parent !== this.world.layer) this.world.layer.addChild(this.bar);
        this.bar.position.set(Math.round(o.x), Math.round(o.y + top));
        this.bar.clear().rect(-w / 2 - 1, -1, w + 2, 6).fill(0x0a0706).rect(-w / 2, 0, w, 4).fill(0x3a2412)
          .rect(-w / 2, 0, Math.round((w * p) / LIFT_FROM), 4).fill(0xd89a3a).rect(-w / 2, 0, Math.round((w * p) / LIFT_FROM), 1).fill(0xffd884);
      } else {
        if (was < LIFT_FROM) {
          o.rotation = 0;
          this.trees.uproot(P.tree);
          this.bar.clear(); this.bar.removeFromParent();
          this.sprite = uprootedTree(this.atlas, P.tree.look);
          H.view.addChildAt(this.sprite, 1);                          // nad cieniem (children[0]), za plecami: korona nie zasłania postaci
        }
        this.lift = (p - LIFT_FROM) / (1 - LIFT_FROM);
      }
      if (p >= 1) { done = { tree: P.tree, lvl: P.lvl }; this.held = { look: P.tree.look, lvl: P.lvl }; this.pull = null; H.carry = 'hold'; this.lift = 1; }
    }
    if (this.thr) {
      const was = this.thr.t;
      this.thr.t += dt;
      const f = throwFrame(this.thr.t);
      if (was < THROW_T[0] && this.thr.t >= THROW_T[0]) { this.sprite?.destroy({ children: true }); this.sprite = null; this.held = null; this.thr.go(); }
      if (f < 0) { this.thr = null; H.carry = null; } else H.carry = f;
    }
    if (this.sprite) {
      const west = H.dir.endsWith('W'), back = this.thr ? (west ? 14 : H.dir.endsWith('E') ? -14 : 0) : 0, k = this.lift;
      // dźwiganie: z pionu przy ziemi do poziomu nad głową; korona po stronie pleców
      this.sprite.scale.x = 1;
      this.sprite.rotation = (west ? 0 : Math.PI) - (west ? 1 : -1) * (1 - k) * (Math.PI / 2);
      this.sprite.position.set(back, Math.round(-HANDS * k - 26 * (1 - k)) + (H.moving && Math.floor(t * 7) % 2 ? 1 : 0));
    }
    const g = this.ring.clear();
    if (this.held && aim && !this.thr) {
      const W = this.world, r = (BALANCE.uproot.area * 32) / 2;
      if (g.parent !== W.layer) W.layer.addChild(g);
      g.zIndex = 1e9 - 4;
      const h = W.heightGlobal(aim[0], aim[1]), pts = [[-r, -r], [r, -r], [r, r], [-r, r]].flatMap(([a, b]) => W.toScreenGlobalH(aim[0] + a, aim[1] + b, h));
      g.poly(pts).fill({ color: 0xff8a3a, alpha: 0.14 }).stroke({ width: 1, color: 0xffc070, alpha: 0.9 });
      const [x, y] = W.toScreenGlobalH(aim[0], aim[1], h);
      g.rect(Math.round(x) - 4, Math.round(y), 9, 1).fill(0xfff0c0).rect(Math.round(x), Math.round(y) - 3, 1, 7).fill(0xfff0c0);
    } else if (g.parent) g.removeFromParent();
    return done;
  }
}
