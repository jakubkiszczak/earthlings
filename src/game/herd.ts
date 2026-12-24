// Zwierzęta na pastwiskach wokół Tornemii (owce, świnie, krowy – tools/tornemia_land.py → world.json → tornemia.pastures):
// skubią trawę, stoją i przechodzą kilka kroków w obrębie ogrodzenia. Sam obraz – nie walczą i nie zagradzają drogi.
import { Container, Sprite } from 'pixi.js';
import { seeded } from '../logic/combat';
import type { Atlas } from '../render/atlas';
import type { TornemiaInfo } from '../types';
import { depthOf, VIEW } from '../world/view';
import type { World } from '../world/world';

const SPEED = { sheep: 9, pig: 11, cow: 8 } as const, GAP = { sheep: 24, pig: 24, cow: 36 } as const;
const DIRS: [number, number][] = [[1, 0], [0, -1], [-1, 0], [0, 1]];
interface Animal { kind: keyof typeof SPEED; g: [number, number]; dir: number; /** co robi, ile jeszcze (s) i zegar klatek */ act: 'stand' | 'graze' | 'walk'; left: number; t: number; box: [number, number, number, number]; s: Sprite; c: Container; frame: string }

export class Herds {
  readonly animals: Animal[] = [];
  private readonly rng = seeded(4711);

  constructor(private readonly world: World, private readonly atlas: Atlas, layer: Container, T: TornemiaInfo) {
    for (const q of T.pastures) {
      const box: Animal['box'] = [q.g[0], q.g[1], q.g[0] + q.w, q.g[1] + q.h];
      for (let i = 0; i < q.n; i++) {
        let g: [number, number] = [0, 0];
        for (let k = 0; k < 40; k++) { g = [box[0] + this.rng() * q.w, box[1] + this.rng() * q.h]; if (this.free(g, box, null, GAP[q.kind])) break; }
        const c = new Container(), s = atlas.sprite(`${q.kind}0_0`), sh = atlas.sprite('shadow');
        if (q.kind === 'cow') sh.scale.set(1.3, 1);
        c.addChild(sh, s);
        c.visible = false;
        layer.addChild(c);
        this.animals.push({ kind: q.kind, g, dir: Math.floor(this.rng() * 4), act: 'graze', left: this.rng() * 6, t: this.rng() * 9, box, s, c, frame: '' });
      }
    }
  }

  /** wolne miejsce w ogrodzeniu, z dala od innych zwierząt tego stada */
  private free(p: [number, number], box: Animal['box'], me: Animal | null, gap: number): boolean {
    if (p[0] < box[0] || p[1] < box[1] || p[0] > box[2] || p[1] > box[3]) return false;
    return this.animals.every((a) => a === me || a.box[0] !== box[0] || a.box[1] !== box[1] || Math.hypot(a.g[0] - p[0], a.g[1] - p[1]) > gap);
  }

  update(dt: number) {
    const W = this.world, C = W.size, on = !W.inInterior && W.inTornemia;
    for (const a of this.animals) {
      const show = on && W.isLoaded(Math.floor(a.g[0] / C), Math.floor(a.g[1] / C));
      a.c.visible = show;
      if (!show) continue;
      a.t += dt;
      if ((a.left -= dt) <= 0) {
        const r = this.rng();
        a.act = r < 0.5 ? 'graze' : r < 0.72 ? 'stand' : 'walk';
        a.left = a.act === 'walk' ? 1.5 + this.rng() * 3 : 3 + this.rng() * 6;
        if (a.act === 'walk') a.dir = Math.floor(this.rng() * 4);
      }
      if (a.act === 'walk') {
        const [du, dv] = DIRS[a.dir], s = SPEED[a.kind] * dt, p: [number, number] = [a.g[0] + du * s, a.g[1] + dv * s];
        // wejście na płot albo na sąsiada: staje (oddalać się wolno zawsze)
        if (this.free(p, a.box, a, GAP[a.kind])) a.g = p; else { a.act = 'stand'; a.left = 0.4 + this.rng(); }
      }
      const f = a.act === 'walk' ? 3 + (Math.floor(a.t * 4) % 2) : a.act === 'graze' ? 1 + (Math.floor(a.t * 1.6) % 2) : 0, name = `${a.kind}${(a.dir + VIEW.r) % 4}_${f}`;
      if (name !== a.frame) { this.atlas.setFrame(a.s, name); a.frame = name; }
      const [x, y] = W.toScreenGlobal(a.g[0], a.g[1]);
      a.c.position.set(Math.round(x), Math.round(y));
      a.c.zIndex = Math.round(depthOf(a.g[0] - W.cx * C, a.g[1] - W.cy * C)) * 10 + 6;
    }
  }
}
