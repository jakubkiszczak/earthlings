// Ścinanie drzew: z siekierą w plecaku bohater podchodzi do drzewa i rąbie je przez 10 s (pasek „HP” drzewa nad nim maleje).
// Ścięte drzewo przewraca się i znika, zostaje pieniek; po 60 s odrasta w tym samym miejscu. Z drzewa wypada drewno (100%)
// i soczewica (25%). Stan (które drzewa leżą i do kiedy) – po id drzewa, więc przetrwa przebudowę komórki i obrót widoku.
import { Container, Graphics } from 'pixi.js';
import { BALANCE } from '../data/balance';
import type { TreeRef, World } from '../world/world';

const FALL_TIME = 0.9;
/** tyle sekund czekamy na drzewo, gdy po obrocie widoku jego komórka jeszcze się wczytuje */
const REBUILD = 20;

interface Felled { until: number; /** wyrwane – dół zamiast pieńka */ hole?: boolean }
const STUMP = 'stump';

export class TreeManager {
  private t = 0;
  private readonly down = new Map<string, Felled>();
  private readonly falling: { tree: TreeRef; t: number; dir: number }[] = [];
  /** drzewo, które bohater rąbie, i postęp 0–1 */
  chopping: { tree: TreeRef; p: number; /** ile sekund drzewa nie ma na ekranie */ gone?: number } | null = null;
  private readonly bar = new Graphics();
  private readonly growing = new Set<TreeRef>();
  /** do testów */
  get downCount() { return this.down.size; }

  constructor(private readonly world: World, private readonly layer: Container) {
    world.onTrees = (list) => { for (const tr of list) this.restore(tr); };
    for (const tr of world.treeRefs()) this.restore(tr);
    this.bar.zIndex = 1e7;
  }

  /** po przebudowie komórki: drzewo ścięte → sam pieniek */
  private restore(tr: TreeRef) {
    const f = this.down.get(tr.id);
    if (f && f.until > this.t) this.setDown(tr, true);
  }

  /** ścięte: grafiki drzewa ukryte, pieniek (dziecko kontenera drzewa – przesuwa się i chowa razem z nim) */
  private setDown(tr: TreeRef, on: boolean) {
    const o = tr.obj;
    if (o.destroyed) return;
    let stump = o.children.find((c) => c.label === STUMP) as Graphics | undefined;
    if (on && stump) { stump.destroy(); stump = undefined; }           // poprzednio mogło być ścięte, teraz wyrwane (albo odwrotnie)
    if (on && this.down.get(tr.id)?.hole) {
      stump = new Graphics()
        .ellipse(0, 0, 13, 6).fill(0x5a3c22)
        .ellipse(0, 0, 9, 4).fill(0x24150c)
        .rect(-15, -2, 4, 3).fill(0x7a5230).rect(10, 1, 5, 3).fill(0x7a5230).rect(-6, 4, 3, 2).fill(0x7a5230).rect(3, -6, 4, 2).fill(0x6a4628);
      stump.label = STUMP;
      o.addChild(stump);
    } else if (on) {
      stump = new Graphics()
        .ellipse(0, 0, 8, 4).fill(0x3a2412)
        .rect(-6, -5, 12, 5).fill(0x6c4422)
        .ellipse(0, -5, 6, 3).fill(0xc89a5c)
        .ellipse(0, -5, 3, 1.5).fill(0x9c6c38);
      stump.label = STUMP;
      o.addChild(stump);
    }
    for (const c of o.children) c.visible = c.label === STUMP ? on : !on;
    o.rotation = 0; o.alpha = 1;
  }

  /** to samo drzewo po przebudowie widoku (obrót tworzy grafiki komórek od nowa, stare – ukryte – czekają w koszu na usunięcie);
   *  null – komórka jeszcze się wczytuje */
  live(tr: TreeRef): TreeRef | null {
    const ok = (x: TreeRef) => !x.obj.destroyed && x.obj.visible;
    return ok(tr) ? tr : this.world.treeRefs().find((x) => x.id === tr.id && ok(x)) ?? null;
  }

  isDown(tr: TreeRef) { return (this.down.get(tr.id)?.until ?? 0) > this.t; }

  /** drzew w mieście nie wolno ścinać */
  choppable(tr: TreeRef): boolean {
    const C = this.world.size, cx = Math.floor(tr.gu / C), cy = Math.floor(tr.gv / C);
    return this.world.info.cells.find((c) => c.cx === cx && c.cy === cy)?.biome !== 'town';
  }

  /** drzewo do ścięcia pod punktem warstwy świata (pień i dolna część korony), żywe, poza miastem */
  at(wx: number, wy: number): TreeRef | null {
    let best: TreeRef | null = null;
    for (const tr of this.world.treeRefs()) {
      if (!tr.obj.visible || this.isDown(tr) || tr.obj.destroyed || !this.choppable(tr)) continue;   // ścięte (pieniek) – nie
      const dx = wx - tr.obj.x, dy = wy - tr.obj.y;
      const hw = Math.max(10, (tr.bx1 - tr.bx0) * 0.3);
      if (Math.abs(dx) <= hw && dy <= 4 && dy >= tr.by0 * 0.85 && (!best || tr.obj.zIndex > best.obj.zIndex)) best = tr;
    }
    return best;
  }

  /** tempo rąbania (minigierka trafiona – ×2) */
  speed = 1;
  /** tempo z poziomu umiejętności (gatherSpeed) */
  rate = 1;
  start(tr: TreeRef, rate = 1) { this.rate = rate; this.chopping = { tree: tr, p: 0 }; this.speed = 1; }
  cancel() { this.chopping = null; this.bar.clear(); this.bar.removeFromParent(); }

  /** rąbanie: zwraca ścięte drzewo (gdy pasek doszedł do zera) */
  chop(dt: number): TreeRef | null {
    const c = this.chopping;
    if (!c) return null;
    const now = this.live(c.tree);
    if (this.isDown(c.tree)) { this.cancel(); return null; }
    if (!now) { c.gone = (c.gone ?? 0) + dt; if (c.gone > REBUILD) this.cancel(); return null; }
    c.tree = now; c.gone = 0;
    c.p = Math.min(1, c.p + (dt * this.speed * this.rate) / BALANCE.chopTime);
    // pasek nad drzewem: zielony maleje, liczba sekund
    const o = c.tree.obj, w = 30, top = Math.max(-150, c.tree.by0) - 8;
    if (this.bar.parent !== this.layer) this.layer.addChild(this.bar);
    this.bar.position.set(Math.round(o.x), Math.round(o.y + top));
    this.bar.clear()
      .rect(-w / 2 - 1, -1, w + 2, 6).fill(0x0a0706)
      .rect(-w / 2, 0, w, 4).fill(0x3a1a12)
      .rect(-w / 2, 0, Math.round(w * (1 - c.p)), 4).fill(0x6cc84a)
      .rect(-w / 2, 0, Math.round(w * (1 - c.p)), 1).fill(0xb8f090);
    if (c.p < 1) return null;
    const tr = c.tree;
    this.cancel();
    this.fell(tr);
    return tr;
  }

  /** kamień z katapulty: ścina wszystkie żywe drzewa (poza miastem) w promieniu r od punktu (u, v świata); zwraca ich liczbę */
  blast(u: number, v: number, r: number): number {
    let n = 0;
    for (const tr of this.world.treeRefs()) {
      if (!tr.obj.visible || tr.obj.destroyed || this.isDown(tr) || !this.choppable(tr) || Math.hypot(tr.gu - u, tr.gv - v) > r) continue;
      if (this.chopping?.tree.id === tr.id) this.cancel();
      this.fell(tr); n++;
    }
    return n;
  }

  private fell(tr: TreeRef) {
    const f: Felled = { until: this.t + FALL_TIME + BALANCE.treeRespawn };
    this.down.set(tr.id, f);
    this.falling.push({ tree: tr, t: 0, dir: Math.random() < 0.5 ? -1 : 1 });
  }

  /** drzewo wyrwane z korzeniami (półolbrzym): znika od razu, zostaje dół po korzeniach; odrasta jak ścięte */
  uproot(tr: TreeRef) {
    if (this.chopping?.tree.id === tr.id) this.cancel();
    this.down.set(tr.id, { until: this.t + BALANCE.treeRespawn, hole: true });
    this.setDown(tr, true);
  }

  update(dt: number) {
    this.t += dt;
    // przewracanie: obrót wokół podstawy z przyspieszeniem, na końcu zanika
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const fl = this.falling[i];
      fl.t += dt;
      const o = fl.tree.obj;
      if (o.destroyed) { this.falling.splice(i, 1); continue; }
      const k = Math.min(1, fl.t / FALL_TIME);
      o.rotation = fl.dir * (Math.PI / 2) * k * k;
      o.alpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      if (k >= 1) {
        this.falling.splice(i, 1);
        this.setDown(fl.tree, true);
      }
    }
    // odrost: drzewo wraca w tym samym miejscu (wyłania się w 1 s)
    for (const [id, f] of this.down) {
      if (f.until > this.t) continue;
      this.down.delete(id);
      for (const tr of this.world.treeRefs()) if (tr.id === id && !tr.obj.destroyed) { this.setDown(tr, false); tr.obj.alpha = 0; this.growing.add(tr); }
    }
    for (const tr of this.growing) {
      if (tr.obj.destroyed) { this.growing.delete(tr); continue; }
      tr.obj.alpha = Math.min(1, tr.obj.alpha + dt);
      if (tr.obj.alpha >= 1) this.growing.delete(tr);
    }
  }
}
