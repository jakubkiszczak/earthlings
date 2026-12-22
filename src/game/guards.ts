// Strażnicy miasta (poz. 20): stoją przed bramami, a gdy potwór podejdzie za blisko – ruszają i go zabijają.
// Nieśmiertelni dla prototypu; potwory ich nie atakują. Zabici przez nich nie dają graczowi doświadczenia.
import { isSeaMob } from '../logic/combat';
import { Container, Sprite, type Text } from 'pixi.js';
import { nameLabel } from '../ui/worldlabel';
import { depthOf, screenDir } from '../world/view';
import { CharSheet } from '../chars/sheet';
import { npcSheet, OCT8 } from '../chars/npcpack';
import { BALANCE } from '../data/balance';
import { damageMob, dist, type Vec } from '../logic/combat';
import type { Atlas } from '../render/atlas';
import type { Floaters } from '../ui/floaters';
import type { World } from '../world/world';
import type { MobManager } from './mobs';
import { HERO_SPEED } from '../entities/actors';

export const GUARD_LEVEL = 10;
const GUARD_RANGE = BALANCE.guards.range;      // potwór bliżej niż tyle od posterunku → atak
const GUARD_SPEED = BALANCE.guards.speed;
/** patrol po ulicach: ćwierć prędkości chodu bohatera (dawna połowa, zwolniona o 50%) */
export const PATROL_SPEED = HERO_SPEED * 0.25;
const GUARD_HIT = BALANCE.guards.hit;            // poziom 10: połowa dawnych obrażeń (poziom 20 – 160)
const GUARD_EVERY = BALANCE.guards.every;
const OCT_DIR = ['E', 'SE', 'S', 'SE', 'E', 'NE', 'N', 'NE'] as const;

interface Patrol { cx: number; cy: number; route: Vec[]; ri: number; path: Vec[]; wait: number }
interface Guard { label: Text; post: Vec; pos: Vec; face: Vec; target: number | null; cd: number; atkT: number; moving: boolean; c: Container; s: Sprite; frame: string; walk: number; patrol?: Patrol; off: Vec }

export class GuardManager {
  readonly guards: Guard[] = [];
  readonly sheet: CharSheet;
  /** arkusz z paczki NPC: 8 kierunków bez odbić */
  private readonly e8: boolean;
  private t = 0;

  /** potwór zabity przez strażnika (gracz dostaje doświadczenie wg zbitego zdrowia) */
  onKill?: (m: import('../logic/combat').Mob) => void;

  constructor(private readonly world: World, atlas: Atlas, layer: Container, private readonly mobs: MobManager, private readonly floaters: Floaters,
    posts: { cx: number; cy: number; u: number; v: number; fu: number; fv: number }[],
    patrols: { cx: number; cy: number; route: [number, number][] }[] = []) {
    const pack = npcSheet('straznik');
    this.e8 = !!pack;
    this.sheet = pack ?? new CharSheet({
      race: 'human', cls: 'warrior', hair: 'black', build: 'stocky', beard: 'short',
      gear: { weapon: 3, shield: 3, armor: 3, helm: 3, boots: 2, gloves: 1 },
    });
    const C = world.size;
    const make = (post: Vec, face: Vec, patrol?: Patrol) => {
      const c = new Container();
      const sh = atlas.sprite('shadow');
      const s = new Sprite();
      const label = nameLabel(`Guard · lvl ${GUARD_LEVEL}`);
      c.addChild(sh, s, label);
      layer.addChild(c);
      this.guards.push({ label, post, pos: [post[0], post[1]], face, target: null, cd: 0, atkT: -1, moving: false, c, s, frame: '', walk: 0, patrol, off: [0, 0] });
    };
    for (const p of posts) make([p.cx * C + p.u, p.cy * C + p.v], [p.fu, p.fv]);
    for (const p of patrols) {
      if (!p.route.length) continue;
      const [u, v] = p.route[0];
      make([p.cx * C + u, p.cy * C + v], [1, 0], { cx: p.cx, cy: p.cy, route: p.route.map(([a, b]) => [a, b] as Vec), ri: 1 % p.route.length, path: [], wait: 0 });
    }
  }

  /** patrol: idź po trasie (A* między kolejnymi punktami), tylko gdy komórka patrolu jest bieżącą */
  private patrolStep(g: Guard, p: Patrol, dt: number) {
    const w = this.world, C = w.size;
    if (w.cx !== p.cx || w.cy !== p.cy) return;
    if (p.wait > 0) { p.wait -= dt; return; }
    if (!p.path.length) {
      const lu = g.pos[0] - p.cx * C, lv = g.pos[1] - p.cy * C;
      for (let k = 0; k < p.route.length && !p.path.length; k++) {
        const [tu, tv] = p.route[p.ri];
        p.ri = (p.ri + 1) % p.route.length;
        const path = w.grid.pathTo(lu, lv, tu, tv);
        if (path && path.length) p.path = path.map(([a, b]) => [p.cx * C + a, p.cy * C + b] as Vec);
      }
      if (!p.path.length) { p.wait = 2; return; }
    }
    let sp = PATROL_SPEED * dt;
    while (sp > 0 && p.path.length) {
      const [tu, tv] = p.path[0];
      const du = tu - g.pos[0], dv = tv - g.pos[1], d = Math.hypot(du, dv);
      if (d > 0.01) g.face = [du, dv];
      if (d <= sp) { g.pos[0] = tu; g.pos[1] = tv; p.path.shift(); sp -= d; g.walk += d; }
      else { g.pos[0] += (du / d) * sp; g.pos[1] += (dv / d) * sp; g.walk += sp; sp = 0; }
      g.moving = true;
    }
  }

  /** strażnik pod punktem widoku (podświetlenie nazwy) */
  at(wx: number, wy: number): Guard | null {
    for (const g of this.guards) if (g.c.visible && Math.abs(wx - g.c.x) <= 18 && wy <= g.c.y + 2 && wy >= g.c.y - 68) return g;
    return null;
  }

  private active(g: Guard) {
    const C = this.world.size;
    return !this.world.inInterior && this.world.isLoaded(Math.floor(g.pos[0] / C), Math.floor(g.pos[1] / C));
  }

  update(dt: number) {
    this.t += dt;
    for (const g of this.guards) {
      const on = this.active(g);
      g.c.visible = on;
      if (!on) continue;
      g.cd = Math.max(0, g.cd - dt);
      if (g.atkT >= 0) { g.atkT += dt; if (g.atkT > 0.35) g.atkT = -1; }
      g.moving = false;
      // cel: najbliższy żywy potwór w promieniu posterunku
      if (g.patrol && g.target == null) g.post = [g.pos[0], g.pos[1]];
      let m = g.target != null ? this.mobs.mobs.get(g.target) : undefined;
      if (!m || m.state === 'dead' || dist(m.pos, g.post) > GUARD_RANGE * 1.3) {
        m = undefined;
        g.target = null;
        let best: number = GUARD_RANGE;
        for (const x of this.mobs.alive()) { if (isSeaMob(x.kind)) continue; const d = dist(x.pos, g.post); if (d < best) { best = d; m = x; } }
        if (m) g.target = m.id;
      }
      if (!m && g.patrol) { this.patrolStep(g, g.patrol, dt); this.render(g); continue; }
      const goal: Vec = m ? m.pos : g.post;
      const d = dist(g.pos, goal);
      const reach = m ? 30 : 2;
      if (d > reach) {
        const step = Math.min(d - reach + 0.01, GUARD_SPEED * dt);
        g.pos[0] += ((goal[0] - g.pos[0]) / d) * step;
        g.pos[1] += ((goal[1] - g.pos[1]) / d) * step;
        g.moving = true;
        g.walk += step;
        g.face = [goal[0] - g.pos[0], goal[1] - g.pos[1]];
      } else if (m) {
        g.face = [m.pos[0] - g.pos[0], m.pos[1] - g.pos[1]];
        if (g.cd <= 0) {
          g.cd = GUARD_EVERY;
          g.atkT = 0;
          const [x, y] = this.world.toScreenGlobal(m.pos[0], m.pos[1]);
          this.floaters.add(x, y - (m.kind === 'wolf' ? 22 : 44), String(GUARD_HIT), '#b8f0a0', true);
          if (!this.mobs.net && damageMob(m, GUARD_HIT)) {      // online obrażenia strażników liczy serwer
            g.target = null; this.onKill?.(m); }
        }
      }
      this.render(g);
    }
  }

  private render(g: Guard) {
    // pozycja z zejściem w bok przy mijaniu innych postaci (src/game/passing.ts)
    const gu = g.pos[0] + g.off[0], gv = g.pos[1] + g.off[1];
    const [x, y] = this.world.toScreenGlobal(gu, gv);
    g.c.position.set(x, y);
    const C = this.world.size;
    g.c.zIndex = Math.round(depthOf(gu - this.world.cx * C, gv - this.world.cy * C)) * 10 + 6;
    const [sdx, sdy] = screenDir(g.face[0], g.face[1]);
    const oct = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
    const act = g.atkT >= 0 ? (g.atkT < 0.14 ? 'atk0' : 'atk1') : g.moving ? `walk${Math.floor(g.walk / 7) % 4}` : `idle${Math.floor(this.t * 1.5) % 2}`;
    const name = `hero_${this.e8 ? OCT8[oct] : OCT_DIR[oct]}_${act}`;
    if (name !== g.frame) { this.sheet.setFrame(g.s, name); g.frame = name; }
    g.s.scale.x = !this.e8 && oct >= 3 && oct <= 5 ? -1 : 1;
  }
}
