// Mieszkańcy miasta (NPC): stoją przy straganach / fontannie, odwracają się do gracza, po kliknięciu mówią.
import { Container, Sprite, type Text } from 'pixi.js';
import { nameLabel } from '../ui/worldlabel';
import { depthOf, screenDir } from '../world/view';
import { CharSheet } from '../chars/sheet';
import { npcSheet, OCT8 } from '../chars/npcpack';
import type { Vec } from '../logic/combat';
import type { Atlas } from '../render/atlas';
import type { World } from '../world/world';

const OCT_DIR = ['E', 'SE', 'S', 'SE', 'E', 'NE', 'N', 'NE'] as const;
const FLOOR = 48;

export interface FolkDef {
  cx: number; cy: number; u: number; v: number; name: string; kind: 'woman' | 'elder' | 'vendor' | 'guard' | 'fisher' | 'woodcutter'; lines: string[]; face: [number, number]; heal?: boolean;
  /** handel (straganiarka: 'market') */
  shop?: string;
  /** trener rzemiosła (łowienie / ścinanie) */
  train?: 'fishing' | 'woodcutting';
}
interface Walk { route: Vec[]; ri: number; path: Vec[]; wait: number; pause: number; speed: number; dist: number; moving: boolean }
interface Folk { label: Text; def: FolkDef; pos: Vec; face: Vec; c: Container; s: Sprite; sheet: CharSheet; e8: boolean; frame: string; line: number; walk?: Walk; off: Vec }
/** spacer: punkty trasy (lokalnie w komórce mieszkańca), szybkość (jednostki świata / s), postój w punktach (s) */
export interface FolkStroll { route: [number, number][]; speed: number; pause: number }

export class Townfolk {
  readonly folk: Folk[] = [];
  private t = 0;

  constructor(private readonly world: World, atlas: Atlas, layer: Container, defs: FolkDef[]) {
    const C = world.size;
    for (const def of defs) {
      // z paczki NPC: starzec → czarodziej, kobieta → czarodziejka, straganiarka (z karczmarki), strażnik bez hełmu na murze
      const pack = npcSheet(def.kind === 'elder' ? 'czarodziej' : def.kind === 'vendor' ? 'straganiarka' : def.kind === 'guard' ? 'straznik_bez_helmu'
        : def.kind === 'fisher' ? 'rybak' : def.kind === 'woodcutter' ? 'drwal' : 'czarodziejka');
      const sheet = pack ?? new CharSheet({
        race: 'human', cls: 'warrior', hair: def.kind === 'elder' ? 'white' : 'brown', build: 'thin',
        beard: def.kind === 'elder' ? 'long' : 'none', kind: def.kind === 'elder' ? 'elder' : 'woman',
      });
      const c = new Container();
      const sh = atlas.sprite('shadow');
      const s = new Sprite();
      const label = nameLabel(def.name);
      c.addChild(sh, s, label);
      layer.addChild(c);
      this.folk.push({ label, def, pos: [def.cx * C + def.u, def.cy * C + def.v], face: [...def.face] as Vec, c, s, sheet, e8: !!pack, frame: '', line: 0, off: [0, 0] });
    }
  }

  /** spacer mieszkańca po trasie (np. Liwia wokół fontanny) */
  stroll(name: string, s: FolkStroll) {
    const f = this.folk.find((x) => x.def.name === name);
    if (!f) return;
    const C = this.world.size;
    f.walk = { route: s.route.map(([u, v]) => [f.def.cx * C + u, f.def.cy * C + v] as Vec), ri: 0, path: [], wait: 1, pause: s.pause, speed: s.speed, dist: 0, moving: false };
  }

  /** krok spaceru: ścieżka do kolejnego punktu trasy (omija przeszkody), postój w punkcie */
  private walkStep(f: Folk, w: Walk, dt: number) {
    w.moving = false;
    const W = this.world, C = W.size, cx = f.def.cx, cy = f.def.cy;
    if (W.cx !== cx || W.cy !== cy) return;
    if (w.wait > 0) { w.wait -= dt; return; }
    if (!w.path.length) {
      const [tu, tv] = w.route[w.ri];
      w.ri = (w.ri + 1) % w.route.length;
      const path = W.grid.pathTo(f.pos[0] - cx * C, f.pos[1] - cy * C, tu - cx * C, tv - cy * C);
      if (path && path.length) w.path = path.map(([a, b]) => [cx * C + a, cy * C + b] as Vec);
      else { w.wait = 2; return; }
    }
    let sp = w.speed * dt;
    while (sp > 0 && w.path.length) {
      const [tu, tv] = w.path[0];
      const du = tu - f.pos[0], dv = tv - f.pos[1], d = Math.hypot(du, dv);
      if (d > 0.01) f.face = [du, dv];
      if (d <= sp) { f.pos = [tu, tv]; w.path.shift(); sp -= d; w.dist += d; }
      else { f.pos = [f.pos[0] + (du / d) * sp, f.pos[1] + (dv / d) * sp]; w.dist += sp; sp = 0; }
      w.moving = true;
    }
    if (!w.path.length) w.wait = w.pause;
  }

  /** p – pozycja gracza (globalnie): mieszkańcy w pobliżu stają i patrzą na niego */
  update(dt: number, p: Vec) {
    this.t += dt;
    const C = this.world.size;
    for (const f of this.folk) {
      const on = !this.world.inInterior && this.world.isLoaded(Math.floor(f.pos[0] / C), Math.floor(f.pos[1] / C));
      f.c.visible = on;
      if (!on) continue;
      const dx = p[0] - f.pos[0], dy = p[1] - f.pos[1];
      const near = Math.hypot(dx, dy) < 90;
      if (f.walk && !near) this.walkStep(f, f.walk, dt);
      else if (f.walk) f.walk.moving = false;
      if (near) f.face = [dx, dy];
      else if (!f.walk) f.face = [...f.def.face] as Vec;
      // wysokość terenu pod stopami (strażnik stoi na murze); poza siatką chodzenia – poziom gruntu
      const gu = f.pos[0] + f.off[0], gv = f.pos[1] + f.off[1];          // z zejściem w bok przy mijaniu (passing.ts)
      const [x, y] = this.world.toScreenGlobalH(gu, gv, this.world.heightGlobal(f.pos[0], f.pos[1]) || FLOOR);
      f.c.position.set(Math.round(x), Math.round(y));
      f.c.zIndex = Math.round(depthOf(gu - this.world.cx * C, gv - this.world.cy * C)) * 10 + 6;
      const [sdx, sdy] = screenDir(f.face[0], f.face[1]);
      const oct = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
      const dir = f.e8 ? OCT8[oct] : OCT_DIR[oct];
      const name = f.walk?.moving ? `hero_${dir}_walk${Math.floor(f.walk.dist / 6) % 4}` : `hero_${dir}_idle${Math.floor(this.t * 1.3 + f.def.u * 0.01) % 2}`;
      if (name !== f.frame) { f.sheet.setFrame(f.s, name); f.frame = name; }
      f.s.scale.x = !f.e8 && oct >= 3 && oct <= 5 ? -1 : 1;
    }
  }

  /** mieszkaniec pod punktem widoku (do kliknięcia) */
  at(wx: number, wy: number): Folk | null {
    for (const f of this.folk) {
      if (!f.c.visible) continue;
      if (Math.abs(wx - f.c.x) <= 18 && wy <= f.c.y + 2 && wy >= f.c.y - 68) return f;
    }
    return null;
  }

  /** kolejna kwestia mieszkańca */
  speak(f: Folk): string { return f.def.lines[f.line++ % f.def.lines.length]; }
}
