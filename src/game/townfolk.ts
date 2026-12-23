// Mieszkańcy miasta (NPC): stoją przy straganach / fontannie, odwracają się do gracza, po kliknięciu mówią.
import { Container, Graphics, Sprite, type Text } from 'pixi.js';
import { nameLabel } from '../ui/worldlabel';
import { depthOf, screenDir, VIEW } from '../world/view';
import { STYLIST_BENCH } from '../data/structures';
import { packLoaded, packSheet } from '../chars/racepack';
import { crossbowSheet, loftusSheet } from '../chars/cityfolk';
import { CharSheet } from '../chars/sheet';
import { npcSheet, OCT8 } from '../chars/npcpack';
import { minotaurLoaded, minotaurSheet, type MinoLook } from '../chars/minotaur';
import { damageMob, type Mob, type Vec } from '../logic/combat';
import { defenderOf, pickFoe, type DefenderDef } from '../logic/towndefence';
import type { Floaters } from '../ui/floaters';
import type { MobManager } from './mobs';
import type { CraftId } from '../logic/crafting';
import type { Atlas } from '../render/atlas';
import type { World } from '../world/world';

const OCT_DIR = ['E', 'SE', 'S', 'SE', 'E', 'NE', 'N', 'NE'] as const;
const FLOOR = 48;

export interface FolkDef {
  cx: number; cy: number; u: number; v: number; name: string; kind: 'woman' | 'elder' | 'vendor' | 'guard' | 'fisher' | 'woodcutter' | 'smith' | 'captain' | 'angler' | 'stylist' | 'crossbow' | 'loftus'; lines: string[]; face: [number, number]; heal?: boolean;
  /** handel (straganiarka: 'market', kapitan Borro w porcie: 'port') */
  shop?: string;
  /** trener rzemiosła (jednego albo kilku: Golin – górnictwo i kowalstwo, Stephen – łowienie, kapitan Borro – szkutnictwo) */
  train?: CraftId | CraftId[];
}
/** Gorm the Woodcutter: minotaur z toporem (sama podstawa arkuszy), siwiejąca sierść i zielona przepaska drwala */
export const GORM_LOOK: MinoLook = { kit: 'npc', fur: 'grey', horns: 'both', loin: 'green' };
/** stylistka Clara: niziołka z rudym kokiem (gotowy arkusz rasy, bez broni) */
export const CLARA_LOOK = { race: 'halfling', cls: 'bard', gender: 'female', mane: 'bun', maneColor: 'ginger' } as const;
/** walka w obronie miasta: cel, odstęp do ciosu, czas zamachu, droga do potwora (globalnie) */
interface Fight { def: DefenderDef; target: number | null; cd: number; atkT: number; path: Vec[]; pathT: number; pos0: Vec; moving: boolean; dist: number }
/** rzucony pocisk: z ręki do potwora w locie `T` s */
interface Shot { g: Graphics; from: Vec; h0: number; mob: Mob; t: number; T: number; dmg: number; spin: boolean; line: boolean }
const SHOT_T = 0.38, SWING = 0.4;
interface Walk { route: Vec[]; ri: number; path: Vec[]; wait: number; pause: number; speed: number; dist: number; moving: boolean }
interface Folk { label: Text; def: FolkDef; pos: Vec; face: Vec; c: Container; s: Sprite; sheet: CharSheet; e8: boolean; frame: string; line: number; /** ławka pod siedzącą postacią (stylistka) */ bench?: Sprite[]; walk?: Walk; off: Vec
  /** Golin: gest (gładzenie brody, drapanie) – nazwa, czas od początku; do następnego gestu (s) */
  fight?: Fight; fighting: boolean;
  /** wysokość postaci (px) – kliknięcie i dymek */
  tall: number;
  fidget?: { name: string; t: number } | null; fidgetIn?: number }
/** postacie z paczek z własną pętlą idle i jednorazowymi gestami (czasy klatek z npc_<nazwa>.json): idle – n klatek po s
 *  sekund, gesty co every[0]–every[1] s. Golin: gładzenie brody, drapanie; Stephen (wędkarz): pętla czekania na branie,
 *  co kilka pętli branie, wyciągnięcie ryby i ponowny rzut; kapitan Borro: oddech i łopoczące żagielki modelu */
interface PackAnim { n: number; s: number; every?: [number, number]; fidgets?: Record<string, number[]> }
const PACK_ANIM: Partial<Record<FolkDef['kind'], PackAnim>> = {
  smith: { n: 8, s: 0.16, every: [8, 15], fidgets: { beard: [140, 180, 160, 180, 140, 160, 220, 300, 140, 140], scratch: [140, 120, 90, 90, 90, 90, 90, 400, 140, 140] } },
  angler: { n: 6, s: 0.22, every: [4, 8], fidgets: { catch: [120, 140, 120, 140, 140, 160, 160, 220, 220, 400, 140, 100, 100, 160] } },
  captain: { n: 8, s: 0.18 },
};
/** nie odwracają się do gracza (wędkarz trzyma wędkę nad wodą) */
const FIXED_FACE: FolkDef['kind'][] = ['angler', 'stylist', 'crossbow'];
/** spacer: punkty trasy (lokalnie w komórce mieszkańca), szybkość (jednostki świata / s), postój w punktach (s) */
export interface FolkStroll { route: [number, number][]; speed: number; pause: number }

export class Townfolk {
  readonly folk: Folk[] = [];
  private t = 0;

  private readonly shots: Shot[] = [];
  /** potwór dobity przez mieszkańca (gracz dostaje doświadczenie wg zbitego zdrowia) */
  onKill?: (m: Mob) => void;

  constructor(private readonly world: World, atlas: Atlas, private readonly layer: Container, private readonly mobs: MobManager, private readonly floaters: Floaters, defs: FolkDef[]) {
    const C = world.size;
    /** arkusze z paczki składane raz na rodzaj postaci */
    const packs = new Map<string, CharSheet | null>(), packOf = (n: Parameters<typeof npcSheet>[0]) => { if (!packs.has(n)) packs.set(n, npcSheet(n)); return packs.get(n)!; };
    for (const def of defs) {
      // z paczki NPC: starzec → czarodziej, kobieta → czarodziejka, straganiarka (z karczmarki), Walle – ork w zbroi strażnika; drwal Gorm – minotaur
      const mino = def.kind === 'woodcutter' && minotaurLoaded(false, GORM_LOOK) ? minotaurSheet(false, { weapon: 1 }, GORM_LOOK) : null;
      const clara = def.kind === 'stylist' && packLoaded(CLARA_LOOK, true) ? packSheet(CLARA_LOOK, { weapon: 0 }) : null;
      const city = def.kind === 'crossbow' ? crossbowSheet() ?? packOf('straznik') : def.kind === 'loftus' ? loftusSheet() : null;
      const pack = mino ?? clara ?? city ?? packOf(def.kind === 'elder' || def.kind === 'loftus' ? 'czarodziej' : def.kind === 'vendor' ? 'straganiarka' : def.kind === 'guard' ? 'walle'
        : def.kind === 'fisher' ? 'rybak' : def.kind === 'smith' ? 'golin'
          : def.kind === 'captain' ? 'kapitan' : def.kind === 'angler' ? 'wedkarz' : 'czarodziejka');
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
      this.folk.push({ label, def, pos: [def.cx * C + def.u, def.cy * C + def.v], face: [...def.face] as Vec, c, s, sheet, e8: !!pack, frame: '', line: 0, off: [0, 0],
        fighting: false, tall: mino || def.kind === 'guard' ? 80 : 66 });
      if (def.kind === 'stylist') {
        const b = [atlas.sprite('bench_r0'), atlas.sprite('bench_r1')];
        for (const x of b) layer.addChild(x);
        sh.visible = false;
        this.folk[this.folk.length - 1].bench = b;
      }
      const d = def.cx === 1 && def.cy === 1 ? defenderOf(def.kind) : null, f = this.folk[this.folk.length - 1];
      if (d) f.fight = { def: d, target: null, cd: 0, atkT: -1, path: [], pathT: 0, pos0: [f.pos[0], f.pos[1]], moving: false, dist: 0 };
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
    this.shotStep(dt);
    const C = this.world.size;
    for (const f of this.folk) {
      const on = !this.world.inInterior && this.world.isLoaded(Math.floor(f.pos[0] / C), Math.floor(f.pos[1] / C));
      f.c.visible = on;
      if (f.bench && !on) for (const b of f.bench) b.visible = false;
      if (!on) continue;
      const dx = p[0] - f.pos[0], dy = p[1] - f.pos[1];
      const fight = !!f.fight && this.fightStep(f, f.fight, dt);
      f.fighting = fight;
      const near = !fight && Math.hypot(dx, dy) < 90 && !FIXED_FACE.includes(f.def.kind);
      if (fight) { if (f.walk) { f.walk.moving = false; f.walk.path = []; f.walk.wait = 1; } }
      else if (f.walk && !near) this.walkStep(f, f.walk, dt);
      else if (f.walk) f.walk.moving = false;
      if (fight) { /* patrzy na potwora albo na drogę */ }
      else if (near) f.face = [dx, dy];
      else if (!f.walk) f.face = [...f.def.face] as Vec;
      // wysokość terenu pod stopami (strażnik stoi na murze); poza siatką chodzenia – poziom gruntu
      const gu = f.pos[0] + f.off[0], gv = f.pos[1] + f.off[1];          // z zejściem w bok przy mijaniu (passing.ts)
      const [x, y] = this.world.toScreenGlobalH(gu, gv, this.world.heightGlobal(f.pos[0], f.pos[1]) || FLOOR);
      f.c.position.set(Math.round(x), Math.round(y));
      f.c.zIndex = Math.round(depthOf(gu - this.world.cx * C, gv - this.world.cy * C)) * 10 + 6;
      if (f.bench) {
        const [bu, bv] = STYLIST_BENCH.g, [bx, by] = this.world.toScreenGlobalH(bu, bv, FLOOR), k = VIEW.r % 2;
        const z = Math.round(depthOf(bu - this.world.cx * C, bv - this.world.cy * C)) * 10 + 5;
        f.bench.forEach((b, i) => { b.visible = i === k; b.position.set(Math.round(bx), Math.round(by)); b.zIndex = z; });
        f.c.position.y = Math.round(this.world.toScreenGlobalH(gu, gv, FLOOR)[1]) - STYLIST_BENCH.lift;
        f.c.zIndex = z + 1;
      }
      const [sdx, sdy] = screenDir(f.face[0], f.face[1]);
      const oct = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
      const dir = f.e8 ? OCT8[oct] : OCT_DIR[oct];
      const F = f.fight, swing = F && F.atkT >= 0 ? (F.atkT < SWING * 0.45 ? 'atk0' : 'atk1') : '';
      const name = f.bench && f.sheet.has(`hero_${dir}_sit0`) ? `hero_${dir}_sit${Math.floor(this.t * 1.2) % 2}` : F && swing && f.sheet.has(`hero_${dir}_${swing}`) ? `hero_${dir}_${swing}`
        : F?.moving ? `hero_${dir}_walk${Math.floor(F.dist / 7) % 4}` : f.walk?.moving ? `hero_${dir}_walk${Math.floor(f.walk.dist / 6) % 4}`
        : PACK_ANIM[f.def.kind] && f.e8 ? this.packFrame(f, PACK_ANIM[f.def.kind]!, dir, dt) : `hero_${dir}_idle${Math.floor(this.t * 1.3 + f.def.u * 0.01) % 2}`;
      // bez klatek ciosu (Golin): krótkie doskoczenie do potwora
      const hop = F && swing && !f.sheet.has(`hero_${dir}_${swing}`) ? Math.sin((F.atkT / SWING) * Math.PI) * 5 : 0, hl = Math.hypot(sdx, sdy) || 1;
      f.s.position.set(Math.round((sdx / hl) * hop), Math.round((sdy / hl) * hop));
      if (name !== f.frame) { f.sheet.setFrame(f.s, name); f.frame = name; }
      f.s.scale.x = !f.e8 && oct >= 3 && oct <= 5 ? -1 : 1;
    }
  }

  /** krok do punktu po drodze z siatki miasta; false – brak drogi albo już na miejscu */
  private go(f: Folk, F: Fight, to: Vec, dt: number): boolean {
    const W = this.world, C = W.size, cx = f.def.cx, cy = f.def.cy;
    if (W.cx !== cx || W.cy !== cy) return false;
    F.pathT -= dt;
    if (F.pathT <= 0 || !F.path.length) {
      if (F.pathT > 0) return false;
      F.pathT = 0.6;
      const p = W.grid.pathTo(f.pos[0] - cx * C, f.pos[1] - cy * C, to[0] - cx * C, to[1] - cy * C);
      F.path = (p ?? []).map(([a, b]) => [cx * C + a, cy * C + b] as Vec);
    }
    let sp = F.def.speed * dt;
    const s0 = sp;
    while (sp > 0 && F.path.length) {
      const [tu, tv] = F.path[0], du = tu - f.pos[0], dv = tv - f.pos[1], d = Math.hypot(du, dv);
      if (d > 0.01) f.face = [du, dv];
      if (d <= sp) { f.pos = [tu, tv]; F.path.shift(); sp -= d; } else { f.pos = [f.pos[0] + (du / d) * sp, f.pos[1] + (dv / d) * sp]; sp = 0; }
    }
    F.dist += s0 - sp;
    F.moving = sp < s0;
    return F.moving;
  }

  /** obrona miasta: do potwora, cios albo rzut; po walce powrót na miejsce. true – zajęty walką */
  private fightStep(f: Folk, F: Fight, dt: number): boolean {
    F.moving = false;
    F.cd = Math.max(0, F.cd - dt);
    if (F.atkT >= 0) { F.atkT += dt; if (F.atkT > SWING) F.atkT = -1; }
    const m = this.world.inInterior ? null : pickFoe(F.def, F.pos0, this.mobs.alive(), F.target);
    if (!m) {
      if (F.target != null) { F.target = null; F.path = []; F.pathT = 0; }
      if (F.atkT >= 0) return true;
      // spacerujący wracają na trasę sami, reszta – na swoje miejsce
      if (f.walk || Math.hypot(f.pos[0] - F.pos0[0], f.pos[1] - F.pos0[1]) < 3) return false;
      return this.go(f, F, F.pos0, dt);
    }
    F.target = m.id;
    const du = m.pos[0] - f.pos[0], dv = m.pos[1] - f.pos[1], d = Math.hypot(du, dv);
    if (d > F.def.reach && F.atkT < 0 && F.def.speed > 0) { this.go(f, F, m.pos, dt); return true; }
    f.face = [du, dv];
    F.path = []; F.pathT = 0;
    if (F.cd > 0 || d > F.def.reach) return true;
    F.cd = F.def.every;
    F.atkT = 0;
    if (F.def.shot) this.shoot(f, m, F.def);
    else this.strike(m, F.def.dmg);
    return true;
  }

  private strike(m: Mob, dmg: number) {
    if (m.state === 'dead') return;
    const [x, y] = this.world.toScreenGlobal(m.pos[0], m.pos[1]);
    this.floaters.add(x, y - (m.kind === 'wolf' ? 22 : 44), String(dmg), '#b8f0a0', true);
    if (!this.mobs.net && damageMob(m, dmg)) this.onKill?.(m);      // online obrażenia liczy serwer
  }

  private shoot(f: Folk, m: Mob, def: DefenderDef) {
    const g = new Graphics();
    if (def.shot === 'spear') g.rect(-13, -1, 22, 2).fill(0x8a5e36).rect(9, -2, 5, 4).fill(0xc8d0dc).rect(14, -1, 3, 2).fill(0xf4f8fc);
    else if (def.shot === 'apple') g.rect(-3, -2, 6, 5).fill(0xc83a32).rect(-2, -3, 4, 7).fill(0xc83a32).rect(-2, -2, 2, 2).fill(0xf08a78).rect(0, -5, 1, 2).fill(0x5a3a22);
    else {
      const [a, b] = def.shot === 'bolt' ? [0x5a7cf0, 0xd8e4ff] : [0xe078c8, 0xffe0f6];
      g.rect(-5, -3, 10, 6).fill({ color: a, alpha: 0.6 }).rect(-3, -5, 6, 10).fill({ color: a, alpha: 0.6 }).rect(-2, -2, 4, 4).fill(b);
    }
    this.layer.addChild(g);
    this.shots.push({ g, from: [f.pos[0], f.pos[1]], h0: (this.world.heightGlobal(f.pos[0], f.pos[1]) || FLOOR) + 42, mob: m, t: -SWING * 0.4, T: SHOT_T, dmg: def.dmg, spin: def.shot === 'apple', line: def.shot === 'spear' });
    g.visible = false;
  }

  private shotStep(dt: number) {
    const C = this.world.size;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], k = (s.t += dt) / s.T;
      if (k >= 1 || this.world.inInterior) { s.g.destroy(); this.shots.splice(i, 1); this.strike(s.mob, s.dmg); continue; }
      s.g.visible = k >= 0;
      if (k < 0) continue;
      const at = (q: number): [number, number] => {
        const u = s.from[0] + (s.mob.pos[0] - s.from[0]) * q, v = s.from[1] + (s.mob.pos[1] - s.from[1]) * q;
        const h1 = (this.world.heightGlobal(s.mob.pos[0], s.mob.pos[1]) || FLOOR) + 18;
        return this.world.toScreenGlobalH(u, v, s.h0 + (h1 - s.h0) * q + (s.line || s.spin ? 26 * 4 * q * (1 - q) : 0));
      };
      const [x, y] = at(k), [x2, y2] = at(Math.min(1, k + 0.05));
      s.g.position.set(Math.round(x), Math.round(y));
      if (s.line) s.g.rotation = Math.atan2(y2 - y, x2 - x);
      else if (s.spin) s.g.rotation = Math.floor(k * 8) * Math.PI / 4;
      const u = s.from[0] + (s.mob.pos[0] - s.from[0]) * k, v = s.from[1] + (s.mob.pos[1] - s.from[1]) * k;
      s.g.zIndex = Math.round(depthOf(u - this.world.cx * C, v - this.world.cy * C)) * 10 + 60;
    }
  }

  /** pętla idle z paczki, co pewien czas jednorazowy gest (zaczyna się i kończy w pozie idle) */
  private packFrame(f: Folk, A: PackAnim, dir: string, dt: number): string {
    const names = Object.keys(A.fidgets ?? {});
    if (names.length && A.every) {
      const [a, b] = A.every;
      if (f.fidgetIn === undefined) f.fidgetIn = a + Math.random() * (b - a);
      if (!f.fidget) {
        f.fidgetIn -= dt;
        if (f.fidgetIn <= 0) { f.fidget = { name: names[Math.floor(Math.random() * names.length)], t: 0 }; f.fidgetIn = a + Math.random() * (b - a); }
      }
    }
    if (f.fidget) {
      const ms = A.fidgets![f.fidget.name];
      f.fidget.t += dt * 1000;
      let acc = 0;
      for (let k = 0; k < ms.length; k++) { acc += ms[k]; if (f.fidget.t < acc) return `hero_${dir}_${f.fidget.name}${k}`; }
      f.fidget = null;
    }
    return `hero_${dir}_idle${Math.floor(this.t / A.s + f.def.u * 0.01) % A.n}`;
  }

  /** mieszkaniec pod punktem widoku (do kliknięcia) */
  at(wx: number, wy: number): Folk | null {
    for (const f of this.folk) {
      if (!f.c.visible) continue;
      if (Math.abs(wx - f.c.x) <= 18 && wy <= f.c.y + 2 && wy >= f.c.y - f.tall - 2) return f;
    }
    return null;
  }

  /** kolejna kwestia mieszkańca */
  speak(f: Folk): string { return f.def.lines[f.line++ % f.def.lines.length]; }
}
