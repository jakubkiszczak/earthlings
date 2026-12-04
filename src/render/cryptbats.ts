// Nietoperze nad wieżą krypty (jak w animacji z paczki krypta_animacja_klatki): kilka małych sylwetek krąży wokół
// płomienia wieży i macha skrzydłami. Pozycja wieży: world.json → crypt.tower (globalnie, h – wysokość płomienia).
import { Graphics, type Container } from 'pixi.js';
import type { World } from '../world/world';

const BATS = [
  { r: 34, ry: 12, w: 0.9, ph: 0, dy: -18 },
  { r: 52, ry: 18, w: -0.6, ph: 2.1, dy: -30 },
  { r: 26, ry: 10, w: 1.3, ph: 4.0, dy: -8 },
  { r: 70, ry: 22, w: 0.45, ph: 5.2, dy: -42 },
];

export class CryptBats {
  private readonly g = new Graphics();
  private t = 0;

  constructor(layer: Container, private readonly world: World, private readonly tower: { u: number; v: number; h: number }) {
    this.g.zIndex = 1e8;                     // w powietrzu nad wieżą – ponad budynkami i postaciami
    layer.addChild(this.g);
  }

  update(dt: number) {
    this.t += dt;
    const w = this.world, C = w.size, T = this.tower;
    const on = !w.inInterior && w.isLoaded(Math.floor(T.u / C), Math.floor(T.v / C));
    this.g.visible = on;
    if (!on) return;
    const [x, y] = w.toScreenGlobalH(T.u, T.v, T.h);
    const g = this.g;
    g.position.set(Math.round(x), Math.round(y));
    g.clear();
    BATS.forEach((b, i) => {
      const a = this.t * b.w + b.ph;
      // ósemka zamiast koła – lot mniej regularny
      const bx = Math.round(Math.cos(a) * b.r + Math.sin(a * 2.3) * 6);
      const by = Math.round(Math.sin(a) * b.ry + b.dy + Math.sin(a * 3.1 + i) * 4);
      const up = Math.floor(this.t * 9 + i * 1.7) % 2 === 0;
      const body = 0x2c2038, wing = 0x54426a;
      g.rect(bx - 1, by - 1, 2, 2).fill(body);
      if (up) {
        g.rect(bx - 4, by - 3, 3, 1).fill(wing); g.rect(bx - 2, by - 2, 1, 1).fill(wing);
        g.rect(bx + 2, by - 3, 3, 1).fill(wing); g.rect(bx + 1, by - 2, 1, 1).fill(wing);
      } else {
        g.rect(bx - 4, by, 3, 1).fill(wing); g.rect(bx - 5, by + 1, 1, 1).fill(wing);
        g.rect(bx + 2, by, 3, 1).fill(wing); g.rect(bx + 5, by + 1, 1, 1).fill(wing);
      }
      g.rect(bx - 1, by - 2, 1, 1).fill(body); g.rect(bx + 1, by - 2, 1, 1).fill(body);   // uszy
    });
  }
}
