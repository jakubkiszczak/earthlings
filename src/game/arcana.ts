// Nowe czary czarodzieja z arkusza autora (grudzień 2026): Spowolnienie, Łańcuch piorunów, Icenova, Ognista kula, Potężny wicher,
// Implozja, Portal i przywołanie żywiołaków (ziemia, woda, ogień, powietrze – paczka glastemia_zywiolaki_v1), oraz Headshot łowcy.
// Rzucanie z paskiem – NewSkills.sing; efekty rysowane kodem; żywiołaki – arkusze 136×176 (stopy 68,151), 8 wierszy kierunków.
// Liczby: BALANCE.skills (slow…headshot) i BALANCE.elementals.
import { Container, Graphics, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { assetUrl, loadImage } from '../assets';
import { sfx } from '../audio/sfx';
import { DIRS8, dirFromVector, type Dir8 } from '../chars/paperdoll';
import { BALANCE } from '../data/balance';
import type { SkillDef, SkillId } from '../data/skills';
import { afterArmor, dexTime, isHeavy, provoke, stepToward, type DmgType, type Mob, type PlayerSense, type Vec } from '../logic/combat';
import { depthOf, screenDir } from '../world/view';
import type { PlayerCombat } from './combat';
import type { NewSkills } from './newskills';

const S = BALANCE.skills, E = BALANCE.elementals;
const TOP = 1e9;
const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ------------------------------------------------------------------ arkusze żywiołaków
export type Elem = 'earth' | 'water' | 'fire' | 'air';
type Anim = 'idle' | 'summon' | 'move' | 'attack' | 'death';
const ANIMS: Anim[] = ['idle', 'summon', 'move', 'attack', 'death'];
/** klatki i czas klatki (s) – zywiolaki.json */
const FR: Record<Anim, { n: number; s: number }> = { idle: { n: 8, s: 0.14 }, summon: { n: 10, s: 0.11 }, move: { n: 8, s: 0.12 }, attack: { n: 8, s: 0.1 }, death: { n: 10, s: 0.12 } };
/** klatki trafienia w ataku (woda – dwa ciosy) */
const HIT: Record<Elem, number[]> = { earth: [5], air: [5], water: [2, 6], fire: [6] };
const CW = 136, CH = 176, FX = 68, FY = 151;
const DMG: Record<Elem, DmgType> = { earth: 'earth', water: 'water', fire: 'fire', air: 'magic' };
const TINT: Record<Elem, number> = { earth: 0xc8a060, water: 0x6ac0ff, fire: 0xff7a2a, air: 0xd8f0ff };

const sources = new Map<string, ImageSource>(), loading = new Map<Elem, Promise<void>>(), texs = new Map<string, Texture>();
/** wczytanie 5 arkuszy żywiołaka (przy pierwszym rzucaniu – zdąży w trakcie 10 s) */
export function loadElemental(e: Elem): Promise<void> {
  let p = loading.get(e);
  if (!p) {
    p = Promise.all(ANIMS.map((a) => loadImage(assetUrl(`art/elementals/elemental_${e}_${a}.png`))
      .then((img) => { sources.set(`${e}_${a}`, new ImageSource({ resource: img, scaleMode: 'nearest' })); }))).then(() => undefined);
    loading.set(e, p);
    p.catch(() => loading.delete(e));
  }
  return p;
}
function frame(e: Elem, a: Anim, d: Dir8, f: number): Texture | null {
  const key = `${e}_${a}|${d}|${f}`;
  let t = texs.get(key);
  if (!t) {
    const src = sources.get(`${e}_${a}`);
    if (!src) return null;
    t = new Texture({ source: src, frame: new Rectangle(f * CW, DIRS8.indexOf(d) * CH, CW, CH) });
    texs.set(key, t);
  }
  return t;
}

interface Pet {
  id: number; el: Elem; pos: Vec; hp: number; max: number; def: number; dmg: number; every: number; range: number; speed: number;
  life: number; anim: Anim; t: number; dir: Dir8; cd: number; target: number | null; done: Set<number>; healT: number; stuckT: number;
  slot: number; view: Container; spr: Sprite; bar: Graphics;
}
/** pocisk żywiołaka (kula ognia, podmuch) – tylko obraz, obrażenia już zadane */
interface Shot { from: Vec; to: Vec; t: number; el: Elem }

// ------------------------------------------------------------------ efekty czarów
interface Bolt { pts: Vec[]; t: number }
interface Zap { at: number; id: number; dmg: number; quiet: boolean }
interface Nova { at: Vec; t: number; dmg: number; hit: Set<number> }
interface Ball { pos: Vec; dir: Vec; left: number; dmg: number; hit: Set<number>; trail: { p: Vec; t: number }[]; t: number }
interface Gust { at: Vec; dir: Vec; t: number }
interface Implode { id: number; at: Vec; t: number; dmg: number }
interface Mud { id: number; t: number }
interface Gate { at: Vec; t: number; armed: boolean }

export class Arcana {
  private readonly pets: Pet[] = [];
  private readonly shots: Shot[] = [];
  private readonly bolts: Bolt[] = [];
  private readonly zaps: Zap[] = [];
  private readonly novas: Nova[] = [];
  private readonly balls: Ball[] = [];
  private readonly gusts: Gust[] = [];
  private readonly implodes: Implode[] = [];
  private readonly muds: Mud[] = [];
  private gate: Gate | null = null;
  private readonly fx: Graphics;
  private readonly ground: Graphics;
  private readonly gateG: Graphics;
  private readonly status = new Map<number, Graphics>();
  private nextId = 1;
  private t = 0;
  /** przeniesienie przez Portal do najbliższego miasta (ustawia gra) */
  onPortal: (() => void) | null = null;

  constructor(private readonly c: PlayerCombat, private readonly ns: NewSkills) {
    this.fx = this.layer(TOP - 2);
    this.ground = this.layer(1);
    this.gateG = this.layer(1);
    this.gateG.blendMode = 'add';
    c.d.mobs.decoy = (m) => this.decoy(m);
    c.d.mobs.onDecoyHit = (m, dmg) => this.petHurt(m, dmg);
  }

  private layer(z: number) { const g = new Graphics(); g.zIndex = z; this.c.d.layer.addChild(g); return g; }
  private screen(p: Vec): [number, number] { const [x, y] = this.c.d.world.toScreenGlobal(p[0], p[1]); return [Math.round(x), Math.round(y)]; }
  private depth(p: Vec) { const w = this.c.d.world; return Math.round(depthOf(p[0] - w.cx * w.size, p[1] - w.cy * w.size)) * 10; }
  private say(text: string, color: string, dy = 78) { const h = this.c.d.hero; this.c.d.floaters.add(h.sx, h.sy - dy, text, color); }
  private float(p: Vec, text: string, color: string, dy = 60) { const [x, y] = this.screen(p); this.c.d.floaters.add(x, y - dy, text, color); }
  private get int() { return this.c.inv.stats.attrs.ene; }
  private get dex() { return this.c.inv.stats.attrs.dex; }
  private alive(m: Mob | undefined | null): m is Mob { return !!m && m.state !== 'dead' && !m.dormant; }

  /** premia żywiołaka powietrza (szybkość i unik bohatera), 0 – brak */
  get airBuff(): number { return this.pets.some((p) => p.el === 'air' && p.anim !== 'death') ? E.air.buff : 0; }

  /**
   * użycie umiejętności; undefined – nie stąd, false – nie udało się zacząć (bez kosztu), true – zaczęta
   */
  use(s: SkillDef, aim: Vec): boolean | undefined {
    const c = this.c, ns = this.ns;
    switch (s.id) {
      case 'slow': {
        const rank = c.tree.ranks.slow ?? 1;
        if (rank >= S.slow.areaRank) {
          const at = c.clampAim(aim, S.slow.range);
          c.faceAim(at); c.d.hero.attack(); sfx.play('quake');
          let n = 0;
          for (const m of c.d.mobs.alive()) if (Math.abs(m.pos[0] - at[0]) <= S.slow.area && Math.abs(m.pos[1] - at[1]) <= S.slow.area && c.clear(at, m.pos)) { this.slowMob(m, S.slow.areaTime); n++; }
          this.say(`${s.name}!`, '#d8b878');
          if (!n) c.d.hud.float('No one in the area', '#c8bca4');
          return true;
        }
        const m = c.aimMob(aim, false, S.slow.range);
        if (!m) { c.d.hud.float('No target', '#c8bca4'); return false; }
        c.faceAim(m.pos); c.d.hero.attack(); sfx.play('quake');
        this.slowMob(m, S.slow.time + c.extra('slow') * S.slow.rank);
        this.say(`${s.name}!`, '#d8b878');
        return true;
      }
      case 'chainlight': {
        const m0 = c.aimMob(aim, false, S.chainlight.range);
        if (!m0) { c.d.hud.float('Pick a monster first', '#c8bca4'); return false; }
        const C = S.chainlight;
        ns.sing(s, m0.pos, dexTime(C.cast, this.dex, C.atDex, C.perDex, C.min), 0, 0x9ac8ff, () => this.chain(m0));
        return true;
      }
      case 'icenova': {
        c.d.hero.attack(); c.d.hero.glow(); sfx.play('magic');
        const I = S.icenova;
        this.novas.push({ at: c.heroPos(), t: 0, hit: new Set(), dmg: Math.round((c.weaponRoll() * I.mult + this.int * I.intMul) * c.rankMul('icenova', I.rank)) });
        this.say(`${s.name}!`, '#a8e8ff');
        return true;
      }
      case 'fireball': {
        const F = S.fireball;
        ns.sing(s, aim, dexTime(F.cast, this.dex, F.atDex, F.perDex, F.min), 0, 0xff8a3a, (at) => {
          const p = c.heroPos(), to = c.d.aim?.() ?? at, dx = to[0] - p[0], dy = to[1] - p[1], l = Math.hypot(dx, dy) || 1;
          this.balls.push({ pos: [p[0] + (dx / l) * 12, p[1] + (dy / l) * 12], dir: [dx / l, dy / l], left: F.dist, hit: new Set(), trail: [], t: 0,
            dmg: Math.round((c.weaponRoll() * F.mult + this.int * F.intMul) * c.rankMul('fireball', F.rank)) });
          c.d.hero.attack(); sfx.play('fire');
        });
        return true;
      }
      case 'gale': ns.sing(s, aim, S.gale.cast, 0, 0xd8f0ff, () => this.blow(c.d.aim?.() ?? aim)); return true;
      case 'implosion': {
        const m = c.aimMob(aim, false, S.implosion.range);
        if (!m) { c.d.hud.float('Pick a monster first', '#c8bca4'); return false; }
        const I = S.implosion;
        ns.sing(s, m.pos, I.cast, 0, 0xc8a060, () => {
          if (!this.alive(c.d.mobs.mobs.get(m.id))) { c.d.hud.float('The target is gone', '#c8bca4'); return; }
          this.implodes.push({ id: m.id, at: [m.pos[0], m.pos[1]], t: 0, dmg: Math.round((c.weaponRoll() * I.mult + this.int * I.intMul) * c.rankMul('implosion', I.rank)) });
          sfx.play('magic');
        });
        return true;
      }
      case 'portal': {
        if (c.d.world.inInterior || c.d.world.inDungeon) { c.d.hud.float('No portal can open here', '#c8bca4'); return false; }
        const P = S.portal, need = Math.max(P.min, dexTime(P.cast, this.dex, P.atDex, P.perDex, P.min) - 0.2 * c.extra('portal'));
        ns.sing(s, aim, need, 0, 0x5aa0ff, () => {
          const p = c.heroPos(), to = c.d.aim?.() ?? aim, dx = to[0] - p[0], dy = to[1] - p[1], l = Math.hypot(dx, dy) || 1;
          let at: Vec = [p[0] + (dx / l) * P.gap, p[1] + (dy / l) * P.gap];
          if (!c.d.world.mobWalk(at[0], at[1])) at = [p[0] + P.gap * 0.7, p[1] + P.gap * 0.7];
          this.gate = { at, t: 0, armed: false };
          if (!sfx.sample('teleport_blink', 0.8, 0, true)) sfx.play('magic');
          this.say('The portal opens', '#9ad0ff', 70);
        });
        return true;
      }
      case 'earthelem': case 'waterelem': case 'fireelem': case 'airelem': {
        const el = s.id.replace('elem', '') as Elem;
        void loadElemental(el);
        ns.sing(s, c.heroPos(), E.cast, 0, TINT[el], () => this.summon(el));
        return true;
      }
      case 'headshot': {
        if (c.arrows < 1) { c.d.hud.float('No arrows', '#ffb08a'); return false; }
        ns.sing(s, aim, S.headshot.cast, 0, 0xffe27a, (at) => this.headshot(c.d.aim?.() ?? at));
        return true;
      }
      default: return undefined;
    }
  }

  // ---------------------------------------------------------------- pojedyncze czary
  private slowMob(m: Mob, time: number) {
    m.slow = Math.max(m.slow ?? 0, time);
    provoke(m);
    this.muds.push({ id: m.id, t: 0 });
    this.float(m.pos, 'slowed!', '#d8b878', 66);
  }

  /** piorun: pierwszy wybrany, dalej najbliżsi bohatera (w zasięgu), każdy słabiej */
  private chain(first: Mob) {
    const c = this.c, C = S.chainlight, p = c.heroPos();
    const m0 = this.alive(c.d.mobs.mobs.get(first.id)) ? first : c.aimMob(c.d.aim?.() ?? first.pos, false, C.range);
    if (!m0) { c.d.hud.float('The lightning finds no one', '#c8bca4'); return; }
    const rest = c.d.mobs.alive().filter((m) => m !== m0 && dist(m.pos, p) <= C.range && c.clear(p, m.pos)).sort((a, b) => dist(a.pos, p) - dist(b.pos, p));
    const chain = [m0, ...rest].slice(0, C.fall.length);
    const base = (c.weaponRoll() * C.mult + this.int * C.intMul) * c.rankMul('chainlight', C.rank);
    const pts: Vec[] = [p];
    chain.forEach((m, i) => { pts.push([m.pos[0], m.pos[1]]); this.zaps.push({ at: this.t + i * C.hop, id: m.id, dmg: Math.round(base * C.fall[i]), quiet: i > 0 }); });
    this.bolts.push({ pts, t: 0 });
    c.d.hero.attack(); sfx.play('magic');
  }

  private blow(aim: Vec) {
    const c = this.c, G = S.gale, p = c.heroPos(), dx = aim[0] - p[0], dy = aim[1] - p[1], l = Math.hypot(dx, dy) || 1, u: Vec = [dx / l, dy / l];
    c.d.hero.attack(); sfx.play('dash');
    this.gusts.push({ at: p, dir: u, t: 0 });
    let n = 0;
    for (const m of c.d.mobs.alive()) {
      const rx = m.pos[0] - p[0], ry = m.pos[1] - p[1], along = rx * u[0] + ry * u[1], side = Math.abs(-rx * u[1] + ry * u[0]);
      if (along < -8 || along > G.len || side > G.half || isHeavy(m.kind) || !c.clear(p, m.pos)) continue;
      m.knock = { dir: [u[0], u[1]], left: G.push + c.extra('gale') * G.rank };
      provoke(m);
      if (n++ < 4) this.float(m.pos, 'blown away!', '#e8f4ff', 64);
    }
  }

  private headshot(aim: Vec) {
    const c = this.c, H = S.headshot, m = c.aimMob(aim, false);
    c.faceAim(m ? m.pos : aim); c.d.hero.attack(false, true); c.spendArrows(1); sfx.play('bow');
    if (!m) { c.d.hud.float('Nothing to aim at', '#c8bca4'); return; }
    const p = c.heroPos();
    this.shots.push({ from: p, to: [m.pos[0], m.pos[1]], t: 0, el: 'air' });
    const chance = Math.min(H.max, H.chance + Math.max(0, Math.floor((this.dex - H.fromDex) / 10)) * H.perTen + c.extra('headshot') * H.rank);
    if (Math.random() >= chance) { this.float(m.pos, 'missed!', '#c8bca4', 70); provoke(m); return; }
    this.float(m.pos, 'HEADSHOT!', '#ffcf3a', 82);
    c.hit(m, Math.round(c.roll() * H.mult), { type: 'arrow', sure: true });
  }

  // ---------------------------------------------------------------- żywiołaki
  /** przywołanie bez rzucania (testy) */
  summonNow(el: Elem | 'off') { if (el === 'off') { for (const q of this.pets) this.kill(q); return; } void loadElemental(el).then(() => this.summon(el)); }
  private summon(el: Elem) {
    const c = this.c, k = 1 + c.extra(`${el}elem` as SkillId) * E.perRank, d = E[el], p = c.heroPos();
    // jeden żywiołak naraz – nowy zastępuje poprzedniego
    for (const q of this.pets) this.kill(q);
    const slot = this.pets.filter((q) => q.anim !== 'death').length;
    const pos = this.near(p, slot);
    const view = new Container(), spr = new Sprite(), bar = new Graphics();
    spr.anchor.set(FX / CW, FY / CH);
    view.addChild(spr, bar);
    c.d.layer.addChild(view);
    const max = Math.round(d.hp * k);
    this.pets.push({ id: this.nextId++, el, pos, hp: max, max, def: Math.round(d.def * k), dmg: Math.round(d.dmg * k), every: d.every, range: d.range, speed: d.speed,
      life: d.life * k, anim: 'summon', t: 0, dir: 'S', cd: 0.5, target: null, done: new Set(), healT: el === 'water' ? 3 : 0, stuckT: 0, slot, view, spr, bar });
    c.d.effects.ring(TINT[el]);
    sfx.play(el === 'fire' ? 'fire' : el === 'earth' ? 'quake' : 'magic');
    this.say(`${el[0].toUpperCase() + el.slice(1)} Elemental!`, '#' + TINT[el].toString(16).padStart(6, '0'));
  }
  /** miejsce przy bohaterze dla żywiołaka nr slot (z boku albo z tyłu) */
  private near(p: Vec, slot: number): Vec {
    const a = [2.4, -0.8, 0.8, 3.9][slot % 4];
    return [p[0] + Math.cos(a) * E.follow, p[1] + Math.sin(a) * E.follow];
  }
  private kill(q: Pet) { if (q.anim === 'death') return; q.anim = 'death'; q.t = 0; q.target = null; sfx.play(q.el === 'fire' ? 'fire' : 'hit'); }

  private decoy(m: Mob): PlayerSense | null {
    const q = this.pets.find((x) => x.id === m.decoy && x.anim !== 'death' && x.anim !== 'summon');
    return q ? { pos: q.pos, alive: true } : null;
  }
  private petHurt(m: Mob, dmg: number) {
    const q = this.pets.find((x) => x.id === m.decoy && x.anim !== 'death');
    if (!q) return;
    const n = afterArmor(dmg, q.def);
    q.hp -= n;
    this.float(q.pos, `-${n}`, '#ff7a6a', 104);
    if (q.hp <= 0) { q.hp = 0; this.kill(q); this.say('Your elemental falls', '#c8bca4', 70); }
  }

  private updatePets(dt: number) {
    const c = this.c, hero = c.heroPos(), world = c.d.world;
    for (let i = this.pets.length - 1; i >= 0; i--) {
      const q = this.pets[i];
      q.t += dt;
      if (q.anim === 'death') {
        const end = FR.death.n * FR.death.s;
        q.view.alpha = q.t < end + 1.5 ? 1 : Math.max(0, 1 - (q.t - end - 1.5));
        if (q.t > end + 2.5) { q.view.destroy({ children: true }); this.pets.splice(i, 1); continue; }
        this.drawPet(q);
        continue;
      }
      if (c.dead) { this.kill(q); continue; }
      q.life -= dt;
      if (q.life <= 0) { this.kill(q); this.say('The elemental fades', '#c8bca4', 70); continue; }
      if (q.anim === 'summon') { if (q.t >= FR.summon.n * FR.summon.s) { q.anim = 'idle'; q.t = 0; } this.drawPet(q); continue; }
      q.cd = Math.max(0, q.cd - dt);
      // woda: leczy bohatera
      if (q.el === 'water' && (q.healT -= dt) <= 0 && (c.hp < c.hpMax - 50 || c.mana < c.manaMax - 50)) {
        q.healT = E.water.healEvery;
        const k = q.max / E.water.hp, hp = Math.round(E.water.heal * k), mp = Math.round(E.water.mana * k);
        c.hp = Math.min(c.hpMax, c.hp + hp); c.mana = Math.min(c.manaMax, c.mana + mp);
        this.say(`+${hp}`, '#8ae07a', 40); this.say(`+${mp}`, '#8ab0ff', 54);
        c.d.effects.ring(0x6ac0ff); sfx.play('heal');
      }
      // daleko od bohatera (teleport, wejście do lochu) – dołącza od razu
      if (dist(q.pos, hero) > E.catchUp) { q.pos = this.near(hero, q.slot); q.target = null; }
      // cel: potwór przy bohaterze – najpierw ten, który go goni
      let m = q.target != null ? c.d.mobs.mobs.get(q.target) : undefined;
      if (!this.alive(m) || dist(m.pos, hero) > E.guard * 1.5) {
        m = undefined; q.target = null;
        let best = Infinity;
        for (const x of c.d.mobs.alive()) {
          if (dist(x.pos, hero) > E.guard) continue;
          const score = dist(x.pos, q.pos) - (x.state === 'chase' ? 200 : 0);
          if (score < best) { best = score; m = x; }
        }
        if (m) q.target = m.id;
      }
      if (q.anim === 'attack') {
        const f = Math.floor(q.t / FR.attack.s);
        for (const hf of HIT[q.el]) if (f >= hf && !q.done.has(hf)) { q.done.add(hf); if (this.alive(m)) this.strike(q, m, HIT[q.el].length); }
        if (q.t >= FR.attack.n * FR.attack.s) { q.anim = 'idle'; q.t = 0; }
        this.drawPet(q);
        continue;
      }
      let goal: Vec | null = null;
      if (this.alive(m)) {
        this.face(q, m.pos);
        if (dist(q.pos, m.pos) > q.range || !c.clear(q.pos, m.pos)) goal = m.pos;
        else if (q.cd <= 0) { q.anim = 'attack'; q.t = 0; q.done.clear(); q.cd = q.every; this.drawPet(q); continue; }
      } else {
        const g = this.near(hero, q.slot);
        if (dist(q.pos, g) > 14) goal = g;
      }
      if (goal) {
        const fly = q.el === 'air' || q.el === 'fire', walk = fly ? () => true : world.mobWalk;
        const stop = goal === m?.pos ? q.range * 0.8 : 0, l = dist(q.pos, goal), step = Math.min(q.speed * (l > 160 ? 1.6 : 1) * dt, Math.max(0, l - stop));
        const moved = step > 0 && stepToward(q.pos, goal, step, walk);
        this.face(q, goal);
        q.stuckT = moved ? 0 : q.stuckT + dt;
        if (q.stuckT > 1.5) { q.pos = this.near(hero, q.slot); q.stuckT = 0; }
        if (q.anim !== 'move') { q.anim = 'move'; q.t = 0; }
      } else if (q.anim !== 'idle') { q.anim = 'idle'; q.t = 0; }
      this.drawPet(q);
    }
  }
  private face(q: Pet, to: Vec) {
    const [sx, sy] = screenDir(to[0] - q.pos[0], to[1] - q.pos[1]);
    if (Math.hypot(sx, sy) > 0.5) q.dir = dirFromVector(sx, sy);
  }
  /** cios żywiołaka; parts – na ile ciosów dzieli się atak (woda: dwa) */
  private strike(q: Pet, m: Mob, parts: number) {
    const c = this.c, dmg = Math.round(q.dmg / parts);
    const targets = [m];
    if (q.el === 'fire') for (const x of c.d.mobs.alive()) if (targets.length < E.fire.targets && x !== m && dist(x.pos, m.pos) <= E.fire.splash) targets.push(x);
    targets.forEach((x, k) => {
      if (q.el === 'fire' || q.el === 'air') this.shots.push({ from: [q.pos[0], q.pos[1]], to: [x.pos[0], x.pos[1]], t: 0, el: q.el });
      c.hit(x, dmg, { type: DMG[q.el], sure: true, quiet: true, ignite: q.el === 'fire' && k === 0 });
      if (x.state !== 'dead') { x.decoy = q.id; provoke(x); }
    });
    sfx.play(q.el === 'fire' ? 'fire' : q.el === 'earth' ? 'quake' : q.el === 'water' ? 'hit' : 'dash');
  }

  private drawPet(q: Pet) {
    const a = FR[q.anim], f = q.anim === 'idle' || q.anim === 'move' ? Math.floor(q.t / a.s) % a.n : Math.min(a.n - 1, Math.floor(q.t / a.s));
    const tex = frame(q.el, q.anim, q.dir, f);
    q.spr.visible = !!tex;
    if (tex) q.spr.texture = tex;
    const [x, y] = this.screen(q.pos);
    q.view.position.set(x, y);
    q.view.zIndex = (this.c.d.world.deckZ(q.pos[0], q.pos[1]) ?? this.depth(q.pos) + 6);
    const b = q.bar.clear();
    if (q.anim === 'death' || q.anim === 'summon') return;
    const W = 30, k = q.hp / q.max, lk = Math.max(0, q.life / (E[q.el].life * (q.max / E[q.el].hp)));
    const top = q.el === 'air' ? -128 : -112;
    b.rect(-W / 2 - 1, top, W + 2, 6).fill({ color: 0x0c0a10, alpha: 0.8 }).rect(-W / 2, top + 1, Math.round(W * k), 2).fill(TINT[q.el]).rect(-W / 2, top + 3, Math.round(W * lk), 1).fill(0xe8e0c8);
  }

  // ---------------------------------------------------------------- klatka
  update(dt: number) {
    const c = this.c;
    this.t += dt;
    if (c.dead) { this.gate = null; for (const q of this.pets) this.kill(q); }
    this.updatePets(dt);
    // łańcuch piorunów: trafienia po kolei
    for (let i = this.zaps.length - 1; i >= 0; i--) {
      const z = this.zaps[i];
      if (this.t < z.at) continue;
      this.zaps.splice(i, 1);
      const m = c.d.mobs.mobs.get(z.id);
      if (this.alive(m)) c.hit(m, z.dmg, { type: 'magic', sure: true, quiet: z.quiet });
    }
    // icenova: krąg rośnie i zamraża
    const I = S.icenova;
    for (let i = this.novas.length - 1; i >= 0; i--) {
      const n = this.novas[i];
      n.t += dt;
      const r = Math.min(1, n.t / I.grow) * I.radius;
      for (const m of c.d.mobs.alive()) {
        if (n.hit.has(m.id) || dist(m.pos, n.at) > r || !c.clear(n.at, m.pos)) continue;
        n.hit.add(m.id);
        c.hit(m, n.dmg, { type: 'water', sure: true, quiet: n.hit.size > 1 });
        if (m.state !== 'dead') { m.frozen = Math.max(m.frozen ?? 0, I.freeze); m.atkT = -1; m.hitDue = false; }
      }
      if (n.t > I.grow + 0.5) this.novas.splice(i, 1);
    }
    // ognista kula toczy się
    const F = S.fireball;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i], step = F.speed * dt;
      b.t += dt;
      if (b.left > 0) {
        const nx = b.pos[0] + b.dir[0] * step, ny = b.pos[1] + b.dir[1] * step;
        if (!c.d.world.mobWalk(nx, ny) || !c.clear(b.pos, [nx, ny])) b.left = 0;
        else { b.pos = [nx, ny]; b.left -= step; b.trail.push({ p: [nx, ny], t: 0 }); }
        for (const m of c.d.mobs.alive()) if (!b.hit.has(m.id) && dist(m.pos, b.pos) <= F.half) { b.hit.add(m.id); c.hit(m, b.dmg, { type: 'fire', ignite: true, sure: true, quiet: b.hit.size > 1 }); }
      }
      for (const tr of b.trail) tr.t += dt;
      b.trail = b.trail.filter((tr) => tr.t < F.trail);
      if (b.left <= 0 && !b.trail.length) this.balls.splice(i, 1);
    }
    // implozja: energia się zbiera, potem wybuch
    const IM = S.implosion;
    for (let i = this.implodes.length - 1; i >= 0; i--) {
      const k = this.implodes[i], m = c.d.mobs.mobs.get(k.id), t0 = k.t;
      k.t += dt;
      if (this.alive(m)) k.at = [m.pos[0], m.pos[1]];
      if (t0 < IM.gather && k.t >= IM.gather) {
        sfx.play('quake'); c.d.shake?.(0.4, 3);
        if (this.alive(m)) c.hit(m, k.dmg, { type: 'earth', sure: true });
      }
      if (k.t > IM.gather + IM.burst) this.implodes.splice(i, 1);
    }
    for (const g of this.gusts) g.t += dt;
    for (let i = this.gusts.length - 1; i >= 0; i--) if (this.gusts[i].t > 0.6) this.gusts.splice(i, 1);
    for (const b of this.bolts) b.t += dt;
    for (let i = this.bolts.length - 1; i >= 0; i--) if (this.bolts[i].t > 0.2 + S.chainlight.hop * (this.bolts[i].pts.length - 1)) this.bolts.splice(i, 1);
    for (const s of this.shots) s.t += dt;
    for (let i = this.shots.length - 1; i >= 0; i--) if (this.shots[i].t > 0.25) this.shots.splice(i, 1);
    for (const m of this.muds) m.t += dt;
    for (let i = this.muds.length - 1; i >= 0; i--) if (this.muds[i].t > 1) this.muds.splice(i, 1);
    this.updateGate(dt);
    this.draw();
  }

  private updateGate(dt: number) {
    const g = this.gate, c = this.c;
    if (!g) { this.gateG.clear(); return; }
    g.t += dt;
    const d = dist(c.heroPos(), g.at);
    if (d > S.portal.radius + 12) g.armed = true;
    if (g.t > S.portal.time || c.d.world.inInterior) { this.gate = null; this.gateG.clear(); return; }
    if (g.armed && d <= S.portal.radius) { this.gate = null; this.gateG.clear(); this.onPortal?.(); return; }
    const [x, y] = this.screen(g.at), G = this.gateG.clear(), p = (Math.sin(this.t * 4) + 1) / 2;
    G.zIndex = this.depth(g.at) + 4;
    G.ellipse(x, y, 18, 9).fill({ color: 0x1a5cff, alpha: 0.3 + 0.1 * p }).ellipse(x, y, 13, 6.5).fill({ color: 0x3a8aff, alpha: 0.4 }).ellipse(x, y, 7, 3.5).fill({ color: 0x9adcff, alpha: 0.5 + 0.2 * p });
    for (let k = 0; k < 14; k++) {                       // wirujące iskry i słup światła
      const a = this.t * 3 + k * 0.45, r = 16 - (k % 4) * 2, up = ((this.t * 30 + k * 9) % 46);
      G.rect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.5 - up), 2, 2).fill({ color: k % 3 ? 0x8ad0ff : 0xe8f8ff, alpha: 1 - up / 46 });
    }
    G.rect(x - 1, y - 40, 3, 40).fill({ color: 0x9adcff, alpha: 0.25 + 0.15 * p });
  }

  private draw() {
    const g = this.fx.clear(), gr = this.ground.clear(), c = this.c;
    // pioruny: łamana między celami, odsłaniana po kolei
    for (const b of this.bolts) {
      const shown = Math.min(b.pts.length - 1, Math.floor(b.t / S.chainlight.hop) + 1), fade = Math.max(0, 1 - Math.max(0, b.t - S.chainlight.hop * (b.pts.length - 2)) / 0.3);
      for (let i = 0; i < shown; i++) {
        const [x0, y0] = this.screen(b.pts[i]), [x1, y1] = this.screen(b.pts[i + 1]), a0 = y0 - (i ? 30 : 40), a1 = y1 - 30, n = 8;
        let px = x0, py = a0;
        for (let j = 1; j <= n; j++) {
          const jit = j === n ? 0 : (((j * 7 + Math.floor(this.t * 40) + i * 3) % 7) - 3) * 2.2, nx = x0 + ((x1 - x0) * j) / n + jit, ny = a0 + ((a1 - a0) * j) / n - jit * 0.5;
          g.moveTo(px, py).lineTo(nx, ny).stroke({ width: 3, color: 0x3a6ae8, alpha: 0.5 * fade }).moveTo(px, py).lineTo(nx, ny).stroke({ width: 1, color: 0xf0f8ff, alpha: fade });
          px = nx; py = ny;
        }
      }
    }
    // pociski żywiołaków i strzała Headshot
    for (const s of this.shots) {
      const k = Math.min(1, s.t / 0.18), [x0, y0] = this.screen(s.from), [x1, y1] = this.screen(s.to), x = x0 + (x1 - x0) * k, y = y0 - 50 + (y1 - 30 - (y0 - 50)) * k;
      if (s.el === 'fire') { g.circle(x, y, 6).fill({ color: 0xe04a1a, alpha: 0.9 }).circle(x, y, 4).fill(0xffb03a).circle(x, y, 2).fill(0xfff0a0); continue; }
      for (let j = 0; j < 6; j++) g.rect(Math.round(x - ((x1 - x0) / 40) * j), Math.round(y - ((y1 - y0 + 20) / 40) * j), 3, 1).fill({ color: 0xf0f8ff, alpha: 1 - j * 0.15 });
    }
    // icenova
    for (const n of this.novas) {
      const r = Math.min(1, n.t / S.icenova.grow) * S.icenova.radius, fade = n.t < S.icenova.grow ? 1 : Math.max(0, 1 - (n.t - S.icenova.grow) / 0.5);
      const pt = (a: number, rr: number) => this.screen([n.at[0] + Math.cos(a) * rr, n.at[1] + Math.sin(a) * rr]);
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2, [x, y] = pt(a, r), h = 4 + ((k * 7) % 6);
        gr.rect(x - 1, y - h, 3, h).fill({ color: 0x8ad0f0, alpha: 0.85 * fade }).rect(x - 1, y - h, 1, h).fill({ color: 0xe8faff, alpha: fade });
        const [ix, iy] = pt(a + 0.08, r * 0.8); gr.rect(ix, iy, 2, 1).fill({ color: 0xd8f4ff, alpha: 0.6 * fade });
      }
    }
    // ognista kula i płomienie za nią
    for (const b of this.balls) {
      for (const tr of b.trail) { if ((tr.p[0] + tr.p[1]) % 3 > 1.4) continue; const [x, y] = this.screen(tr.p), h = Math.round((1 - tr.t / S.fireball.trail) * (8 + ((tr.p[0] * 7) % 6))); gr.rect(x - 1, y - h, 3, h).fill({ color: 0xf07a20, alpha: 0.85 }).rect(x, y - Math.round(h * 0.6), 1, Math.round(h * 0.6)).fill(0xffe080); }
      if (b.left <= 0) continue;
      const [x, y] = this.screen(b.pos), cy = y - 14, sp = b.t * 14;
      g.circle(x, cy, 15).fill({ color: 0xa8301a, alpha: 0.5 }).circle(x, cy, 12).fill(0xe04a1a).circle(x, cy, 8).fill(0xff9a3a).circle(x - 2, cy - 2, 4).fill(0xfff0a0);
      for (let k = 0; k < 8; k++) { const a = sp + k * 0.785; g.rect(Math.round(x + Math.cos(a) * 11), Math.round(cy + Math.sin(a) * 11), 2, 2).fill(0xffd060); }
    }
    // wicher: smugi wiatru
    for (const w of this.gusts) {
      const k = w.t / 0.6;
      for (let j = 0; j < 14; j++) {
        const along = (k * S.gale.len * 1.2 + j * 17) % S.gale.len, side = ((j * 37) % (S.gale.half * 2)) - S.gale.half;
        const p0: Vec = [w.at[0] + w.dir[0] * along - w.dir[1] * side, w.at[1] + w.dir[1] * along + w.dir[0] * side], p1: Vec = [p0[0] + w.dir[0] * 22, p0[1] + w.dir[1] * 22];
        const [x0, y0] = this.screen(p0), [x1, y1] = this.screen(p1);
        g.moveTo(x0, y0 - 14 - (j % 4) * 6).lineTo(x1, y1 - 14 - (j % 4) * 6).stroke({ width: 1, color: 0xf0f8ff, alpha: 0.75 * (1 - k) });
      }
    }
    // implozja: drobiny lecą do środka, potem rozbłysk
    const IM = S.implosion;
    for (const k of this.implodes) {
      const [x, y] = this.screen(k.at), cy = y - 34;
      if (k.t < IM.gather) {
        const p = k.t / IM.gather;
        for (let j = 0; j < 24; j++) { const a = j * 0.9 + k.t * 3, r = (1 - ((p + j / 24) % 1)) * 46; g.rect(Math.round(x + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.7), 2, 2).fill(j % 3 ? 0xc8a060 : 0xffe0a0); }
        g.circle(x, cy, 2 + p * 5).fill(0x3a2a18).circle(x, cy, 1 + p * 3).fill(0xffc860);
      } else {
        const p = (k.t - IM.gather) / IM.burst;
        g.circle(x, cy, 8 + p * 40).stroke({ width: 2, color: 0xffc860, alpha: 1 - p }).circle(x, cy, Math.max(1, 10 - p * 10)).fill({ color: 0xfff0c0, alpha: 1 - p });
        for (let j = 0; j < 16; j++) { const a = j * 0.39, r = 6 + p * 50; g.rect(Math.round(x + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.7), 3, 2).fill({ color: j % 2 ? 0x8a6a48 : 0xc8a060, alpha: 1 - p }); }
      }
    }
    // ruchome piaski pod spowolnionymi
    for (const d of this.muds) {
      const m = c.d.mobs.mobs.get(d.id);
      if (!m) continue;
      const [x, y] = this.screen(m.pos), k = d.t, r = 8 + Math.min(1, k * 3) * 10, a = 1 - Math.max(0, k - 0.6) / 0.4;
      gr.ellipse(x, y, r + 4, (r + 4) / 2).fill({ color: 0x4a3a22, alpha: 0.55 * a }).ellipse(x, y, r, r / 2).fill({ color: 0x7a5e36, alpha: 0.7 * a });
      for (let j = 0; j < 6; j++) { const an = k * 5 + j * 1.05; gr.rect(Math.round(x + Math.cos(an) * r * 0.7), Math.round(y + Math.sin(an) * r * 0.35), 2, 1).fill({ color: 0xc8a870, alpha: a }); }
    }
    this.drawStatus();
  }

  /** znak spowolnienia nad potworem (brązowe krople) */
  private drawStatus() {
    const c = this.c, seen = new Set<number>();
    for (const m of c.d.mobs.alive()) {
      if (!((m.slow ?? 0) > 0)) continue;
      const v = c.d.mobs.view(m.id);
      if (!v) continue;
      seen.add(m.id);
      let g = this.status.get(m.id);
      if (!g) { g = this.layer(0); this.status.set(m.id, g); }
      g.clear(); g.zIndex = v.c.zIndex - 1;
      const [x, y] = this.screen(m.pos);
      g.ellipse(x, y, 13, 6).fill({ color: 0x5a4428, alpha: 0.5 });
      for (let k = 0; k < 5; k++) { const s = (this.t * 0.7 + k / 5) % 1; g.rect(Math.round(x - 10 + k * 5), Math.round(y - 2 - (1 - s) * 6), 2, 2).fill({ color: 0x8a6a3a, alpha: s }); }
    }
    for (const [id, g] of this.status) if (!seen.has(id)) { g.destroy(); this.status.delete(id); }
  }

  /** śmierć bohatera / wyjście z gry */
  stopAll() { this.gate = null; for (const q of this.pets) this.kill(q); }
  /** żywiołaki (testy) */
  petState() { return this.pets.map((q) => ({ el: q.el, anim: q.anim, hp: q.hp, max: q.max, life: Math.round(q.life), pos: [Math.round(q.pos[0]), Math.round(q.pos[1])] })); }
  get portalOpen() { return !!this.gate; }
}
