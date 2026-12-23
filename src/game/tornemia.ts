// Ruchome części Tornemii: kraty w bramach (podnoszą się, gdy ktoś podchodzi, i opadają za nim), łodzie handlowe na rzece
// i przy pomostach portu, strumienie wielkiej fontanny. Sam obraz po stronie gry – niczego nie blokują.
import { Container, Graphics, Sprite } from 'pixi.js';
import { bargeAlpha, riverAt } from '../logic/barges';
import type { Atlas } from '../render/atlas';
import type { TornemiaInfo } from '../types';
import { depthOf, VIEW } from '../world/view';
import type { World } from '../world/world';

const BASE = 48, GATE_H = 104, LIFT = 84, LIFT_SPEED = 60, NEAR = 170, HALF = 50;
const SPEED = 20, LANE = 62, BARGES = 3;
interface Gate { g: [number, number]; axis: 'u' | 'v'; box: Container; s: Sprite; mask: Graphics; lift: number }
interface Barge { s: Sprite; kind: number; /** położenie wzdłuż rzeki (v) i kierunek */ v: number; dir: 1 | -1 }

export class TornemiaLife {
  private readonly gates: Gate[];
  private readonly barges: Barge[] = [];
  private readonly moored: { s: Sprite; kind: number; g: [number, number] }[];
  private readonly jets = new Graphics();
  /** odcinek rzeki w murach (v globalne) */
  private readonly run: [number, number];

  constructor(private readonly world: World, private readonly atlas: Atlas, layer: Container, private readonly T: TornemiaInfo) {
    this.gates = T.gates.map(([u, v, axis]) => {
      const box = new Container(), s = atlas.sprite('portc_p'), mask = new Graphics();
      box.addChild(s, mask);
      s.mask = mask;
      box.visible = false;
      layer.addChild(box);
      return { g: [u, v], axis, box, s, mask, lift: 0 };
    });
    const dy = Math.sqrt(Math.max(0, (T.radius - 50) ** 2 - (riverAt(T.river, T.center[1]) - T.center[0]) ** 2));
    this.run = [T.center[1] - dy, T.center[1] + dy];
    for (let i = 0; i < BARGES * 2; i++) {
      const s = atlas.sprite('barge0_0');
      layer.addChild(s);
      this.barges.push({ s, kind: i % 3, v: this.run[0] + ((i + 0.5) / (BARGES * 2)) * (this.run[1] - this.run[0]), dir: i % 2 ? 1 : -1 });
    }
    // zacumowane między pomostami, dziobem do brzegu
    this.moored = T.jetties.slice(1).map(([u, v], i) => {
      const s = atlas.sprite('barge0_0');
      layer.addChild(s);
      return { s, kind: 2 - i, g: [u - 72, (v + T.jetties[i][1]) / 2] as [number, number] };
    });
    layer.addChild(this.jets);
  }

  private loaded(g: readonly [number, number]) { const C = this.world.size; return this.world.isLoaded(Math.floor(g[0] / C), Math.floor(g[1] / C)); }
  private depth(u: number, v: number) { const C = this.world.size; return Math.round(depthOf(u - this.world.cx * C, v - this.world.cy * C)) * 10; }

  /** people – postacie, przed którymi otwierają się bramy (globalnie) */
  update(t: number, dt: number, people: [number, number][]) {
    const on = !this.world.inInterior && this.world.inTornemia;
    for (const q of this.gates) this.gate(q, on && this.loaded(q.g), dt, people);
    const h = (this.world.info.streamH ?? 34);
    const boat = (s: Sprite, kind: number, turn: number, u: number, v: number, a: number, ph: number) => {
      s.visible = on && a > 0 && this.loaded([u, v]);
      if (!s.visible) return;
      this.atlas.setFrame(s, `barge${kind}_${(turn + VIEW.r) % 4}`);
      const [x, y] = this.world.toScreenGlobalH(u, v, h);
      s.position.set(Math.round(x), Math.round(y) + Math.round(Math.sin(t * 1.3 + ph)));
      s.alpha = a;
      s.zIndex = this.depth(u, v) + 5;
    };
    this.barges.forEach((b, i) => {
      b.v += b.dir * SPEED * dt;
      if (b.v > this.run[1]) b.v = this.run[0]; else if (b.v < this.run[0]) b.v = this.run[1];
      // dziób modelu: +u przy obrocie 0; z prądem (+v) i pod prąd (−v) osobnymi torami
      boat(b.s, b.kind, b.dir > 0 ? 3 : 1, riverAt(this.T.river, b.v) + b.dir * LANE, b.v, bargeAlpha(b.v, this.T.bridges, ...this.run), i * 1.9);
    });
    this.moored.forEach((m, i) => boat(m.s, m.kind, 2, ...m.g, 1, i * 2.7));
    this.spray(on && this.loaded(this.T.fountain), t);
  }

  private gate(q: Gate, on: boolean, dt: number, people: [number, number][]) {
    q.box.visible = on;
    if (!on) return;
    const open = people.some(([u, v]) => Math.hypot(u - q.g[0], v - q.g[1]) < NEAR);
    q.lift = Math.max(0, Math.min(LIFT, q.lift + (open ? 1 : -1) * LIFT_SPEED * dt));
    // krata stoi w poprzek drogi: wzdłuż osi p albo q widoku
    const p = (q.axis === 'v') === (VIEW.r % 2 === 0);
    this.atlas.setFrame(q.s, p ? 'portc_p' : 'portc_q');
    q.s.position.set(0, -Math.round(q.lift));
    const s = p ? 1 : -1, L = HALF, y = (x: number, z: number) => (s * x) / 2 - z;
    q.mask.clear().poly([-L, y(-L, GATE_H), L, y(L, GATE_H), L, y(L, -12), -L, y(-L, -12)]).fill(0xffffff);
    const [x, y0] = this.world.toScreenGlobalH(q.g[0], q.g[1], BASE);
    q.box.position.set(Math.round(x), Math.round(y0));
    q.box.zIndex = this.depth(q.g[0], q.g[1]) + 4;
  }

  /** osiem łuków wody z górnej misy do dolnej i słup pośrodku (krople 2×2) */
  private spray(on: boolean, t: number) {
    const g = this.jets.clear(), [fu, fv] = this.T.fountain;
    g.visible = on;
    if (!on) return;
    const [x0, y0] = this.world.toScreenGlobalH(fu, fv, BASE);
    g.position.set(Math.round(x0), Math.round(y0));
    g.zIndex = this.depth(fu, fv) + 900;
    const dot = (a: number, r: number, z: number, c: number) => { const du = Math.cos(a) * r, dv = Math.sin(a) * r; g.rect(Math.round(du - dv), Math.round((du + dv) / 2 - z), 2, 2).fill(c); };
    for (let i = 0; i < 12; i++) for (let j = 0; j < 9; j++) {
      const k = (t * 0.8 + j / 9 + i * 0.37) % 1;
      dot((i / 12) * Math.PI * 2, 6 + k * 74, 104 + 96 * k * (1 - k) - 88 * k * k, j % 3 ? 0x9ad8ff : 0xe8f8ff);
    }
    for (let j = 0; j < 10; j++) { const k = (t * 1.6 + j / 10) % 1; dot(j * 2.4, 2, 102 + 34 * k, j % 2 ? 0xe8f8ff : 0xb8e6ff); }
  }
}
