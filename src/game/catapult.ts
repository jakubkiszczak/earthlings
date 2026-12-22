// Katapulta w świecie (paczka 04_maszyny_obleznicze, assets/art/siege/): widok maszyny (8 kierunków bez odbić), lecący kamień,
// krąg celu, ładowanie i wrak. Zasady – src/logic/catapult.ts; sterowanie składa gra (src/main.ts).
import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { assetUrl } from '../assets';
import { dirFromVector } from '../chars/paperdoll';
import { BALANCE } from '../data/balance';
import { loadTime, wearOf, type Catapult, type Stone } from '../logic/catapult';
import type { Vec } from '../logic/combat';
import { depthOf, screenDir } from '../world/view';
import type { World } from '../world/world';
import type { Atlas } from '../render/atlas';
import { uprootedTree } from './uproot';

const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
interface Meta { cell: [number, number]; feet_anchor: [number, number]; frames: number; frame_times: number[]; animations: Record<'idle' | 'move' | 'attack' | 'death', number[]> }
/** to, co widać: miejsce, kąt, klatka */
export interface SiegeLook { g: Vec; a: number; k: number }

let meta: Meta | null = null;
const sheets: Partial<Record<string, Texture[]>> = {};
let loading: Promise<void> | null = null;
/** arkusze wczytywane dopiero przy pierwszej katapulcie w świecie */
export function loadSiege(): Promise<void> {
  loading ??= (async () => {
    const m = (await (await fetch(assetUrl('art/siege/katapulta.json'))).json()) as Meta;
    await Promise.all(DIRS.map(async (d) => {
      const img = new Image();
      img.src = assetUrl(`art/siege/mob_katapulta_${d}.png`);
      await img.decode();
      const t = Texture.from(img), [W, H] = m.cell;
      t.source.scaleMode = 'nearest';
      sheets[d] = Array.from({ length: m.frames }, (_, k) => new Texture({ source: t.source, frame: new Rectangle(k * W, 0, W, H) }));
    }));
    meta = m;
  })().catch((e) => { console.warn('Katapulta niedostępna', e); loading = null; });
  return loading;
}

/** sprite jednej maszyny (własnej albo innego gracza) */
export class SiegeView {
  readonly s = new Sprite();
  private readonly shadow = new Graphics();
  constructor(private readonly world: World) {
    this.shadow.ellipse(0, 0, 62, 26).fill({ color: 0x000000, alpha: 0.22 });
    this.s.visible = this.shadow.visible = false;
  }
  draw(l: SiegeLook | null, alpha = 1) {
    const W = this.world, on = !!l && !!meta && !W.inInterior && W.isLoaded(Math.floor(l.g[0] / W.size), Math.floor(l.g[1] / W.size));
    this.s.visible = this.shadow.visible = on;
    if (!on || !l || !meta) return;
    if (this.s.parent !== W.layer) W.layer.addChild(this.shadow, this.s);
    const [dx, dy] = screenDir(Math.cos(l.a), Math.sin(l.a)), t = sheets[dirFromVector(dx, dy)]?.[l.k];
    if (t && this.s.texture !== t) this.s.texture = t;
    this.s.anchor.set(meta.feet_anchor[0] / meta.cell[0], meta.feet_anchor[1] / meta.cell[1]);
    const [x, y] = W.toScreenGlobal(l.g[0], l.g[1]), z = Math.round(depthOf(l.g[0] - W.cx * W.size, l.g[1] - W.cy * W.size)) * 10;
    this.s.position.set(Math.round(x), Math.round(y));
    this.shadow.position.copyFrom(this.s.position);
    this.s.zIndex = z + 5; this.shadow.zIndex = z - 40;
    this.s.alpha = alpha; this.shadow.alpha = alpha;
  }
  destroy() { this.s.destroy(); this.shadow.destroy(); }
}

/** pocisk w locie (kamień, bomba z balonu, wyrwane drzewo) i wybuch ziemi po upadku */
export class StoneFx {
  private readonly g = new Graphics();
  private readonly list: { s: Stone; hit: (at: Vec) => void; done: boolean; tree?: Container }[] = [];
  /** atlas – klatki drzew (tylko dla lecących drzew) */
  constructor(private readonly world: World, private readonly atlas?: Atlas) {}
  add(s: Stone, hit: (at: Vec) => void) { this.list.push({ s, hit, done: false }); }
  get flying() { return this.list.some((x) => !x.done); }
  update(dt: number) {
    const W = this.world, g = this.g.clear(), K = BALANCE.catapult;
    if (!this.list.length) { g.removeFromParent(); return; }
    if (g.parent !== W.layer) W.layer.addChild(g);
    g.zIndex = 1e9 - 3;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const { s, hit } = this.list[i];
      s.t += dt;
      const delay = s.kind ? 0 : K.delay;
      if (s.t < delay) continue;                                     // ramię dopiero uderza w belkę
      const p = Math.min(1, (s.t - delay) / (s.time - delay));
      if (p < 1) {
        const u = s.from[0] + (s.to[0] - s.from[0]) * p, v = s.from[1] + (s.to[1] - s.from[1]) * p;
        const [x, y] = W.toScreenGlobal(u, v), d = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
        if (s.kind === 'tree') {
          if (!this.list[i].tree && this.atlas) this.list[i].tree = uprootedTree(this.atlas, s.look ?? []);
          const T = this.list[i].tree, a = W.toScreenGlobal(s.from[0], s.from[1]), b = W.toScreenGlobal(s.to[0], s.to[1]);
          g.ellipse(Math.round(x), Math.round(y), 26, 11).fill({ color: 0x000000, alpha: 0.3 });
          if (T) {
            if (T.parent !== W.layer) W.layer.addChild(T);
            T.zIndex = 1e9 - 2;
            T.position.set(Math.round(x), Math.round(y - 78 * (1 - p) - Math.sin(p * Math.PI) * (26 + d * 0.22)));
            T.rotation = (b[0] < a[0] ? -1 : 1) * p * Math.PI * 2;
          }
          continue;
        }
        if (s.kind === 'bomb') {
          const X = Math.round(x), Y = Math.round(y), z = Math.round((BALANCE.balloon.alt + 24) * (1 - p * p));
          g.ellipse(X, Y, 4 + p * 4, 2 + p * 2).fill({ color: 0x000000, alpha: 0.35 });
          g.circle(X, Y - z, 7).fill(0x14110f).circle(X, Y - z, 6).fill(0x3c3a44).rect(X - 4, Y - z - 4, 3, 3).fill(0x8a8894).rect(X - 1, Y - z - 10, 2, 4).fill(0xc8a050).rect(X - 1, Y - z - 12, 2, 2).fill(p % 0.2 < 0.1 ? 0xffe27a : 0xff8a3a);
          continue;
        }
        const X = Math.round(x), Y = Math.round(y), z = Math.round(70 * (1 - p) + Math.sin(p * Math.PI) * d * 0.4);
        g.ellipse(X, Y, 7, 3).fill({ color: 0x000000, alpha: 0.3 });
        g.circle(X, Y - z, 7).fill(0x3a3640).circle(X, Y - z, 6).fill(0x8a8690).rect(X - 4, Y - z - 4, 4, 3).fill(0xc8c4cc);
        continue;
      }
      if (!this.list[i].done) { this.list[i].done = true; this.list[i].tree?.destroy({ children: true }); this.list[i].tree = undefined; hit(s.to); }
      const q = (s.t - s.time) / 0.6;
      if (q >= 1) { this.list.splice(i, 1); continue; }
      const [x, y] = W.toScreenGlobal(s.to[0], s.to[1]);
      for (let k = 0; k < 26; k++) {                                 // pierścień kurzu i odłamki
        const an = k * 2.4, r = K.radius * (0.35 + 0.65 * q) * (0.6 + ((k * 37) % 10) / 25), h = k % 2 ? Math.sin(q * Math.PI) * (14 + (k % 5) * 6) : 0;
        const c = s.kind === 'tree' ? (k % 3 ? 0x4e8a34 : 0x8a5a30) : s.kind === 'bomb' ? (k % 3 ? 0xffb040 : 0x4a4650) : k % 2 ? 0x6a6470 : 0xb89a70;
        const n = k % 2 ? 3 : 4;
        g.rect(Math.round(x + Math.cos(an) * r), Math.round(y + Math.sin(an) * r * 0.5 - h), n, n).fill({ color: c, alpha: 1 - q });
      }
    }
  }
}

/** własna maszyna gracza */
export class Siege {
  cat: Catapult | null = null;
  /** bohater stoi przy maszynie */
  manned = false;
  /** ile osób przy maszynie (2 – pomaga inny gracz) */
  crew = 1;
  private readonly view: SiegeView;
  private readonly ui = new Graphics();
  readonly stones: StoneFx;
  private atkT = -1;
  private moveT = 0;
  private deadT = -1;
  private grave: SiegeLook | null = null;
  readonly layer = new Container();
  constructor(private readonly world: World) { this.view = new SiegeView(world); this.stones = new StoneFx(world); }

  /** klatka animacji dla bieżącego stanu */
  private frame(moving: boolean): number {
    const m = meta;
    if (!m) return 0;
    const seq = (ids: number[], t: number) => { for (const k of ids) { t -= m.frame_times[k]; if (t < 0) return k; } return -1; };
    if (this.atkT >= 0) { const k = seq(m.animations.attack, this.atkT); if (k >= 0) return k; this.atkT = -1; }
    if (moving) { const mv = m.animations.move, T = mv.reduce((a, k) => a + m.frame_times[k], 0); return seq(mv, (this.moveT * 0.7) % T); }
    return 0;
  }
  fire(s: Stone, hit: (at: Vec) => void) { this.atkT = 0; this.stones.add(s, hit); }
  /** rozpad maszyny: wrak płonie i znika */
  wreck() {
    if (!this.cat) return;
    this.grave = { g: this.cat.g, a: this.cat.a, k: 11 };
    this.deadT = 0;
    this.cat = null; this.manned = false;
  }
  pack() { this.cat = null; this.manned = false; }

  look: SiegeLook | null = null;
  /** widok co klatkę; aim – cel pod kursorem, gdy bohater obsługuje maszynę; ok – czy strzał w ten cel jest możliwy */
  update(dt: number, moving: boolean, aim: Vec | null, ok: boolean) {
    const c = this.cat, W = this.world, g = this.ui.clear();
    if (this.atkT >= 0) this.atkT += dt;
    if (moving) this.moveT += dt;
    this.look = c ? { g: c.g, a: c.a, k: this.frame(moving) } : null;
    if (this.grave && meta) {
      this.deadT += dt;
      let t = this.deadT, k = 14;
      for (const f of meta.animations.death) { t -= meta.frame_times[f]; if (t < 0) { k = f; break; } }
      this.grave.k = k;
      if (this.deadT > 6) this.grave = null;
    }
    this.view.draw(this.look ?? this.grave, this.look ? 1 : Math.min(1, 6 - this.deadT));
    this.stones.update(dt);
    if (!c || !this.view.s.visible) { g.removeFromParent(); return; }
    if (g.parent !== W.layer) W.layer.addChild(g);
    g.zIndex = 1e9 - 4;
    const [x, y] = W.toScreenGlobal(c.g[0], c.g[1]), X = Math.round(x), Y = Math.round(y) - 112;
    // paski nad maszyną: wytrzymałość i naładowanie
    g.rect(X - 25, Y, 50, 5).fill(0x0a0706).rect(X - 24, Y + 1, Math.round(48 * (1 - wearOf(c))), 3).fill(0xc88a3a);
    if (this.manned) g.rect(X - 25, Y + 6, 50, 5).fill(0x0a0706).rect(X - 24, Y + 7, Math.round(48 * Math.min(1, c.load)), 3).fill(c.load >= 1 ? 0x7ae05a : 0xe8d06a);
    if (!aim) return;
    const [ax, ay] = W.toScreenGlobal(aim[0], aim[1]), R = BALANCE.catapult.radius, col = ok ? (c.load >= 1 ? 0xff5a3a : 0xe8d06a) : 0x8a8690;
    for (let i = 0; i < 48; i++) {
      if (i % 4 === 3) continue;
      const w = (i / 48) * Math.PI * 2;
      g.rect(Math.round(ax + Math.cos(w) * R * 1.2), Math.round(ay + Math.sin(w) * R * 0.6), 3, 2).fill({ color: col, alpha: 0.9 });
    }
    g.rect(Math.round(ax) - 5, Math.round(ay), 11, 1).rect(Math.round(ax), Math.round(ay) - 3, 1, 7).fill(col);
  }
  /** ładowanie – tylko z obsługą */
  reload(dt: number) { if (this.cat && this.manned) this.cat.load = Math.min(1, this.cat.load + dt / loadTime(this.crew)); }
}
