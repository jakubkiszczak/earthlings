// Umiejętności z arkusza autora, które nie mają osi czasu w paczkach czarów: rzucane z paskiem (Ściana ognia, Lodowa strzała,
// Meteor, Mroczna tarcza, Klątwa), wojownika (Rzut łańcuchem, Piękna seria), łowcy (Deszcz strzał, Paraliżująca i Przebijająca
// strzała, Kamuflaż), Chodzenie po wodzie i Ostrze cieni. Efekty rysowane kodem. Liczby: BALANCE.skills.
import { Graphics } from 'pixi.js';
import { sfx } from '../audio/sfx';
import { BALANCE } from '../data/balance';
import type { SkillDef, SkillId } from '../data/skills';
import {
  castTime, dexTime, firewallCast, meteorCast, firewallTime, freezeTime, isHeavy, isSmall, mobResist, shadowBladeDamage, TILE, type Mob, type Vec,
} from '../logic/combat';
import { DIRS8 } from '../chars/paperdoll';
import { depthOf, screenDir } from '../world/view';
import type { PlayerCombat } from './combat';
import { disguiseFor } from './disguise';
import { Arcana } from './arcana';

const S = BALANCE.skills;
const ARROW = 420;
const TOP = 1e9;

/** czar z paskiem postępu: postać stoi, trafienie przerywa; na koniec done(aim) */
interface Chant { def: SkillDef; t: number; need: number; aim: Vec; track: number; color: number; mark: Vec | null; done: (aim: Vec) => void }
interface Orb { kind: 'paralyse' | 'pierce' | 'ice'; pos: Vec; h: number; dir: Vec; left: number; target: number | null; dmg: number; hit: Set<number>; g: Graphics; age: number; over: boolean }
interface Wall { tiles: Vec[]; axis: Vec; t: number; dmg: number; hitAt: Map<number, number>; gs: Graphics[]; seed: number }
interface Rain { at: Vec; t: number; dmg: number; g: Graphics }
interface Rock { at: Vec; t: number; dmg: number; g: Graphics; boom: number }

export class NewSkills {
  private chant: Chant | null = null;
  private flurry: { next: number; k: number; age: number; step: number } | null = null;
  private chain: { mob: Mob; from: Vec; t: number; done: boolean } | null = null;
  private readonly orbs: Orb[] = [];
  private readonly walls: Wall[] = [];
  private readonly rains: Rain[] = [];
  private readonly rocks: Rock[] = [];
  private readonly fx: Graphics;
  private readonly aura: Graphics;
  private readonly statusG = new Map<number, Graphics>();
  private sweepT = -1;
  private t = 0;
  /** Kamuflaż, Chodzenie po wodzie (włączone) i Mroczna tarcza (pozostałe s) */
  camo = false;
  waterWalk = false;
  /** bohater stoi teraz nad wodą (ustawia gra co klatkę) */
  onWater = false;
  darkT = 0;
  /** nowe czary czarodzieja, żywiołaki i Headshot (src/game/arcana.ts) */
  readonly arc: Arcana;

  constructor(private readonly c: PlayerCombat) {
    this.fx = this.layer(TOP - 1);
    this.aura = this.layer(0);
    c.d.mobs.barrier = (from, to, m) => this.blocked(from, to, m);
    this.arc = new Arcana(c, this);
  }

  private layer(z: number) { const g = new Graphics(); g.zIndex = z; this.c.d.layer.addChild(g); return g; }
  private say(text: string, color: string, dy = 78) { const h = this.c.d.hero; this.c.d.floaters.add(h.sx, h.sy - dy, text, color); }
  private screen(p: Vec): [number, number] { const [x, y] = this.c.d.world.toScreenGlobal(p[0], p[1]); return [Math.round(x), Math.round(y)]; }
  private depth(p: Vec) { const w = this.c.d.world; return Math.round(depthOf(p[0] - w.cx * w.size, p[1] - w.cy * w.size)) * 10; }

  /** trwa czynność, przy której nie można zacząć innej */
  get busy() { return !!this.chant || !!this.flurry || !!this.chain; }
  get casting() { return !!this.chant; }
  get comboing() { return !!this.flurry; }
  /** postęp rzucania 0–1 (kółko przy kursorze) */
  get progress(): number | null { return this.chant ? Math.min(1, this.chant.t / this.chant.need) : null; }

  /** odnowienie zależne od Zręczności (Deszcz strzał, Paraliżująca strzała) */
  cooldown(s: SkillDef): number {
    const dex = this.c.inv.stats.attrs.dex;
    if (s.id === 'shower') return dexTime(S.shower.cooldown, dex, S.shower.atDex, S.shower.perDex, S.shower.min);
    if (s.id === 'paralyse') return dexTime(S.paralyse.cooldown, dex, S.paralyse.atDex, S.paralyse.perDex, S.paralyse.min);
    return s.cd;
  }

  /** ponowne użycie wyłącza umiejętność ciągłą; zwraca, czy to zrobiło */
  toggleOff(id: SkillId): boolean {
    if (id === 'flurry' && this.flurry) { this.stopFlurry(); return true; }
    if (id === 'camouflage' && this.camo) { this.reveal(); return true; }
    if (id === 'waterwalk' && this.waterWalk) { this.waterWalk = false; this.say('the spell fades', '#9ad0ff', 70); return true; }
    return false;
  }

  /**
   * użycie umiejętności; undefined – to nie umiejętność z tego modułu, false – nie udało się zacząć (bez kosztu), true – zaczęta
   * (manę i odnowienie odejmuje PlayerCombat)
   */
  use(s: SkillDef, aim: Vec): boolean | undefined {
    const c = this.c, dex = c.inv.stats.attrs.dex;
    switch (s.id) {
      case 'chain': return this.throwChain(aim);
      case 'flurry': this.flurry = { next: 0, k: 0, age: 0, step: 0.3 }; c.d.hero.path = []; this.say(`${s.name}!`, '#fff1c4'); sfx.play('skill'); return true;
      case 'shower': {
        if (!this.needArrows(S.shower.arrows)) return false;
        c.faceAim(aim); c.d.hero.attack(false, true); c.spendArrows(S.shower.arrows);
        this.rains.push({ at: c.clampAim(aim, c.range), t: 0, dmg: c.roll() * S.shower.mult * c.rankMul('shower', S.shower.rank), g: this.layer(TOP - 2) });
        this.say(`${s.name}!`, '#fff1c4'); sfx.play('bow');
        return true;
      }
      case 'paralyse': case 'pierce': {
        if (!this.needArrows(1)) return false;
        const m = c.aimMob(aim, false);
        c.faceAim(aim); c.d.hero.attack(false, true); c.spendArrows(1);
        this.orb(s.id, m && s.id === 'pierce' ? m.pos : aim, s.id === 'paralyse' ? m : null, s.id === 'pierce' ? c.roll() * S.pierce.mult * c.rankMul('pierce', S.pierce.rank) : 0, c.range + 24);
        this.say(`${s.name}!`, s.id === 'paralyse' ? '#c8e8ff' : '#fff1c4'); sfx.play(s.id === 'paralyse' ? 'magic' : 'bow');
        return true;
      }
      case 'camouflage': this.hide(); return true;
      case 'waterwalk':
        this.waterWalk = true; c.d.hero.attack(); c.d.hero.glow(); c.d.effects.ring(0x7ac0ff); this.say(`${s.name}!`, '#9ad0ff'); sfx.play('mshield');
        return true;
      case 'firewall': this.sing(s, aim, firewallCast(dex), S.firewall.range, 0xff8a3a, (at) => this.raiseWall(at)); return true;
      case 'meteor': this.sing(s, aim, meteorCast(dex), S.meteor.range, 0xff5a2a, (at) => {
        this.rocks.push({ at, t: 0, boom: -1, dmg: (c.weaponRoll() * S.meteor.mult + c.inv.stats.attrs.ene * S.meteor.intMul) * c.rankMul('meteor', S.meteor.rank), g: this.layer(TOP - 2) });
        sfx.play('fire');
      }); return true;
      case 'icearrow': this.sing(s, aim, castTime(S.icearrow.cast, dex), 0, 0x8ad8ff, () => {
        const at = c.d.aim?.() ?? aim, m = c.aimMob(at, false);
        this.orb('ice', at, m, (c.weaponRoll() + c.inv.stats.attrs.ene * S.icearrow.intMul) * c.rankMul('icearrow', S.icearrow.rank), c.range + 24);
        sfx.play('magic');
      }); return true;
      case 'darkshield': this.sing(s, aim, castTime(S.darkshield.cast, dex), 0, 0x9a5ae0, () => { this.darkT = S.darkshield.time; c.d.effects.ring(0x7a3ac8); sfx.play('mshield'); }); return true;
      case 'curse': {
        if (!c.aimMob(aim, false, S.curse.range)) { c.d.hud.float('No target', '#c8bca4'); return false; }
        this.sing(s, aim, castTime(S.curse.cast, dex), 0, 0x9a5ae0, () => {
          const m = c.aimMob(c.d.aim?.() ?? aim, false, S.curse.range) ?? c.aimMob(aim, false, S.curse.range);
          if (!m) { c.d.hud.float('The curse finds no one', '#c8a8ff'); return; }
          m.curse = S.curse.time + c.extra('curse') * S.curse.rank;
          if (m.state === 'idle') m.state = 'chase';
          const [x, y] = this.screen(m.pos); c.d.floaters.add(x, y - 60, 'cursed!', '#c89aff'); sfx.play('magic');
        });
        return true;
      }
      case 'shadowblade': {
        c.faceAim(aim); c.d.hero.attack(false); c.d.hero.glow(); this.sweepT = 0;
        this.say(`${s.name}!`, '#c89aff'); sfx.play('skill');
        const m = c.aimMob(aim, true);
        if (!m) { sfx.play('swing'); return true; }
        c.hit(m, Math.round(shadowBladeDamage(c.roll(), c.dmgAttrs.str) * c.rankMul('shadowblade', S.shadowblade.rank)), { melee: true, sure: true, type: 'dark' });
        if (m.state !== 'dead') m.darkWeak = S.shadowblade.weakTime;
        return true;
      }
      default: return this.arc.use(s, aim);
    }
  }

  private needArrows(n: number) { if (this.c.arrows >= n) return true; this.c.d.hud.float('No arrows', '#ffb08a'); return false; }

  // ---------------------------------------------------------------- rzucanie z paskiem
  sing(def: SkillDef, aim: Vec, need: number, track: number, color: number, done: (aim: Vec) => void) {
    const c = this.c;
    c.stand(); c.faceAim(aim); c.d.hero.path = [];
    this.chant = { def, t: 0, need: Math.max(0.1, need), aim, track, color, mark: track ? c.clampAim(aim, track) : null, done };
    this.say(`${def.name}…`, '#' + color.toString(16).padStart(6, '0'));
  }
  private updateChant(dt: number) {
    const q = this.chant, c = this.c, h = c.d.hero;
    if (!q) return;
    q.t += dt;
    h.rooted = true; h.path = [];
    // punkt trafienia idzie za kursorem przez całe rzucanie
    // Ściana ognia: miejsce wybrane kliknięciem, potem tylko ładowanie (arkusz, grudzień 2026)
    if (q.track && q.def.id !== 'firewall') { q.mark = c.clampAim(c.d.aim?.() ?? q.aim, q.track); c.faceAim(q.mark); }
    else if (q.def.id !== 'darkshield' && c.d.aim) c.faceAim(c.d.aim());
    const left = q.need - q.t;
    h.castFrame = left > 0.25 ? (Math.floor(q.t * 3) & 1 ? 'pow1' : 'pow0') : 'pow2';
    if (q.t < q.need) return;
    this.chant = null; h.castFrame = null; h.rooted = false;
    q.done(q.mark ?? q.aim);
  }

  /** przerwanie rzucania (trafienie, śmierć, teleport) */
  interrupt(): boolean {
    if (!this.chant) return false;
    this.chant = null; this.c.d.hero.castFrame = null; this.c.d.hero.rooted = false;
    this.say('interrupted', '#c8bca4', 70);
    return true;
  }

  // ---------------------------------------------------------------- wojownik: Piękna seria i Rzut łańcuchem
  stopFlurry() {
    if (!this.flurry) return;
    this.flurry = null;
    const h = this.c.d.hero; h.castFrame = null; h.rooted = false;
    this.c.startCooldown('flurry');
  }
  /** cięcia: z lewej, z prawej, znad głowy, pchnięcie, obrót – w kółko, każde to osobny cios */
  private updateFlurry(dt: number) {
    const F = this.flurry, c = this.c, h = c.d.hero;
    if (!F) return;
    c.mana -= (S.flurry.manaPerMin / 60) * dt;
    if (c.mana <= 0) { c.mana = 0; this.stopFlurry(); return; }
    h.rooted = true; h.path = [];
    const aim = c.d.aim?.() ?? c.heroPos();
    F.next -= dt; F.age += dt;
    if (F.next <= 0) {
      F.step = Math.max(S.flurry.minEvery, c.attackEvery * S.flurry.every);
      F.next += F.step; F.age = 0; F.k++;
      c.faceAim(aim);
      if (!c.cleave(aim, Math.round(c.roll() * c.rankMul('flurry', S.flurry.rank)))) sfx.play('swing');
    }
    const p = Math.min(0.999, F.age / Math.min(F.step, 0.45)), kind = (F.k - 1) % 5;
    if (kind === 4 && p < 0.95) { c.faceAim(aim); h.dir = DIRS8[(DIRS8.indexOf(h.dir as (typeof DIRS8)[number]) + Math.floor(p * 8)) % 8]; h.castFrame = 'atk1'; }
    else if (kind === 2) h.castFrame = `pow${Math.min(2, Math.floor(p * 3))}`;
    else if (kind === 3) h.castFrame = p < 0.3 ? 'atk0' : 'atk1';
    else h.castFrame = kind === 0 ? (p < 0.4 ? 'pow0' : 'atk1') : p < 0.4 ? 'atk0' : 'pow2';
  }

  private throwChain(aim: Vec): boolean {
    const c = this.c, m = c.aimMob(aim, false, S.chain.range);
    if (!m) { c.d.hud.float('No target', '#c8bca4'); return false; }
    if (isHeavy(m.kind) || m.dormant) { c.d.hud.float(`${c.mobName(m)} is too heavy`, '#ffb08a'); return false; }
    c.faceAim(m.pos); c.d.hero.path = [];
    c.d.hero.attack(true);
    this.chain = { mob: m, from: [m.pos[0], m.pos[1]], t: -0.2, done: false };
    this.say('Chain Throw!', '#fff1c4'); sfx.play('skill');
    return true;
  }
  private updateChain(dt: number) {
    const K = this.chain, c = this.c, h = c.d.hero;
    if (!K) return;
    const m = K.mob, end = () => { m.dragged = false; h.rooted = false; h.castFrame = null; this.chain = null; };
    if (c.dead || m.state === 'dead') { end(); return; }
    K.t += dt;
    h.rooted = true;
    if (K.t < 0) return;                                  // łańcuch leci
    if (!m.dragged) { m.dragged = true; m.path = undefined; m.knock = null; m.seated = false; if (m.state !== 'chase') m.state = 'chase'; K.from = [m.pos[0], m.pos[1]]; }
    const p = c.heroPos(), dx = K.from[0] - p[0], dy = K.from[1] - p[1], l = Math.hypot(dx, dy) || 1, stop = Math.min(l, 24);
    const k = Math.min(1, K.t / S.chain.pull), d = l + (stop - l) * k, to: Vec = [p[0] + (dx / l) * d, p[1] + (dy / l) * d];
    if (c.d.world.mobWalk(to[0], to[1])) { m.pos[0] = to[0]; m.pos[1] = to[1]; }
    m.face = [-dx, -dy];
    if (k < 1) return;
    end();
    if (Math.hypot(m.pos[0] - p[0], m.pos[1] - p[1]) > 48) return;          // zaczepił się po drodze (ściana, woda)
    c.faceAim(m.pos); h.attack(false);
    c.hit(m, Math.round(S.chain.dmg * c.rankMul('chain', S.chain.rank)), { melee: true, sure: true, type: 'blunt' });
    if ((m.state as string) !== 'dead') { m.stun = Math.max(m.stun, S.chain.stun); const [x, y] = this.screen(m.pos); c.d.floaters.add(x, y - 66, 'stunned!', '#b0b0ff'); }
  }

  // ---------------------------------------------------------------- łowca: Kamuflaż, kule i deszcz strzał
  private hide() {
    this.camo = true;
    const w = this.c.d.world, cell = w.cellAt(w.cx, w.cy);
    this.c.d.hero.disguise = disguiseFor(w.inDungeon ? 'dungeon' : cell?.biome ?? 'meadow');
    this.c.setTarget(null);
    this.say('hidden', '#a8e08a'); sfx.play('dodge');
  }
  reveal() {
    if (!this.camo) return;
    this.camo = false;
    this.c.d.hero.disguise = null;
    this.c.startCooldown('camouflage');
    this.say('revealed', '#c8bca4', 70);
  }

  private orb(kind: Orb['kind'], aim: Vec, m: Mob | null, dmg: number, left: number) {
    const p = this.c.heroPos(), dx = aim[0] - p[0], dy = aim[1] - p[1], l = Math.hypot(dx, dy) || 1;
    this.orbs.push({ kind, pos: [p[0], p[1]], h: this.c.d.world.heightGlobal(p[0], p[1]), dir: [dx / l, dy / l], left, target: m ? m.id : null, dmg: Math.round(dmg), hit: new Set(), g: this.layer(TOP - 2), age: 0, over: this.c.above });
  }
  private updateOrbs(dt: number) {
    const c = this.c;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i], step = ARROW * (o.kind === 'paralyse' ? S.paralyse.speed : o.kind === 'ice' ? 1.4 : 1) * dt;
      o.age += dt;
      const was: Vec = [o.pos[0], o.pos[1]];
      const t = o.target != null ? c.d.mobs.mobs.get(o.target) : undefined;
      if (t && t.state !== 'dead') { const dx = t.pos[0] - o.pos[0], dy = t.pos[1] - o.pos[1], l = Math.hypot(dx, dy) || 1; o.dir = [dx / l, dy / l]; }
      o.pos[0] += o.dir[0] * step; o.pos[1] += o.dir[1] * step; o.left -= step;
      let gone = o.left <= 0 || (!o.over && !c.clear(was, o.pos));
      for (const m of gone ? [] : [...c.d.mobs.alive()]) {
        if (o.hit.has(m.id) || Math.hypot(m.pos[0] - o.pos[0], m.pos[1] - o.pos[1]) > Math.max(12, step)) continue;
        o.hit.add(m.id);
        this.orbHit(o, m);
        if (o.kind !== 'pierce') { gone = true; break; }
      }
      if (gone) { o.g.destroy(); this.orbs.splice(i, 1); continue; }
      const [x, y] = c.d.world.toScreenGlobalH(o.pos[0], o.pos[1], o.h), [sx, sy] = screenDir(o.dir[0], o.dir[1]), sl = Math.hypot(sx, sy) || 1;
      this.drawOrb(o, Math.round(x), Math.round(y - 22), sx / sl, sy / sl);
    }
  }
  private orbHit(o: Orb, m: Mob) {
    const c = this.c, [x, y] = this.screen(m.pos);
    if (o.kind === 'pierce') { c.hit(m, o.dmg, { type: 'arrow', quiet: o.hit.size > 1 }); return; }
    if (o.kind === 'paralyse') {
      if (m.dormant) return;
      m.root = S.paralyse.root + c.extra('paralyse') * S.paralyse.rank;
      if (m.state === 'idle') m.state = 'chase';
      c.d.floaters.add(x, y - 60, 'paralysed!', '#c8e8ff'); sfx.play('magic');
      return;
    }
    c.hit(m, o.dmg, { type: 'water' });
    const f = freezeTime(mobResist(m.kind, 'water', m));
    if (m.state !== 'dead' && !m.dormant && f > 0) { m.frozen = f; m.atkT = -1; m.hitDue = false; c.d.floaters.add(x, y - 70, 'frozen!', '#a8e8ff'); }
  }
  private drawOrb(o: Orb, x: number, y: number, ux: number, uy: number) {
    const g = o.g.clear(), f = Math.floor(o.age * 18);
    if (o.kind === 'pierce') {
      for (let k = 1; k < 12; k++) g.rect(Math.round(x - ux * k * 2), Math.round(y - uy * k * 2), 2, 1).fill({ color: k < 5 ? 0xfff6d0 : 0xffc860, alpha: 1 - k * 0.08 });
      g.rect(x - 1, y - 1, 3, 3).fill(0xffffff);
      return;
    }
    if (o.kind === 'ice') {
      for (let k = 0; k < 16; k++) {                       // lodowy piorun: łamana smuga z odpryskami
        const j = ((k * 7 + f) % 5) - 2, px = Math.round(x - ux * k * 2 - uy * j), py = Math.round(y - uy * k * 2 + ux * j);
        g.rect(px, py, k < 4 ? 3 : 2, k < 4 ? 3 : 2).fill({ color: k < 3 ? 0xffffff : k < 9 ? 0xa8e8ff : 0x4a9ae0, alpha: 1 - k * 0.055 });
      }
      return;
    }
    for (const [r, col] of [[6, 0x3a6ae8], [4, 0x9ad0ff], [2, 0xffffff]] as const) g.circle(x, y, r).fill({ color: col, alpha: r === 6 ? 0.6 : 1 });
    for (let k = 0; k < 6; k++) {                          // wyładowania wokół kuli
      const a = k * 1.05 + f * 0.9, r = 7 + ((k * 5 + f) % 4);
      g.rect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 2, 1).fill(0xe8f4ff);
      g.rect(Math.round(x + Math.cos(a + 0.3) * (r - 3)), Math.round(y + Math.sin(a + 0.3) * (r - 3)), 1, 2).fill(0x9ad0ff);
    }
  }

  private updateRains(dt: number) {
    const R = S.shower, c = this.c;
    for (let i = this.rains.length - 1; i >= 0; i--) {
      const r = this.rains[i], t0 = r.t;
      r.t += dt;
      if (t0 < R.fall && r.t >= R.fall) {
        sfx.play('hit');
        let n = 0;
        for (const m of [...c.d.mobs.alive()]) if (Math.abs(m.pos[0] - r.at[0]) <= R.half && Math.abs(m.pos[1] - r.at[1]) <= R.half && c.clear(r.at, m.pos)) c.hit(m, Math.round(r.dmg), { type: 'arrow', sure: true, quiet: n++ > 0 });
      }
      if (r.t > R.fall + 0.8) { r.g.destroy(); this.rains.splice(i, 1); continue; }
      const g = r.g.clear();
      g.zIndex = r.t < R.fall ? TOP - 2 : this.depth(r.at) + 5;
      for (let k = 0; k < 26; k++) {
        const a: Vec = [r.at[0] + (((k * 37) % 100) / 50 - 1) * (R.half - 4), r.at[1] + (((k * 61) % 100) / 50 - 1) * (R.half - 4)];
        const [x, y] = this.screen(a), q = (R.fall - r.t) * 520 - (k % 5) * 14, up = Math.max(0, q), fade = r.t > R.fall + 0.4 ? 1 - (r.t - R.fall - 0.4) / 0.4 : 1;
        if (up > 300) continue;
        g.rect(x, Math.round(y - up - 11), 1, 10).fill({ color: 0xe8dcc0, alpha: fade }).rect(x - 1, Math.round(y - up - 13), 3, 3).fill({ color: 0xe04a3a, alpha: fade });
      }
    }
  }

  // ---------------------------------------------------------------- czarodziej: Ściana ognia i Meteor
  private raiseWall(at: Vec) {
    const c = this.c, p = c.heroPos(), dx = at[0] - p[0], dy = at[1] - p[1];
    // ściana w poprzek kierunku rzutu, wzdłuż osi kafli
    const axis: Vec = Math.abs(dx) > Math.abs(dy) ? [0, 1] : [1, 0], mid: Vec = [(Math.floor(at[0] / TILE) + 0.5) * TILE, (Math.floor(at[1] / TILE) + 0.5) * TILE];
    const tiles = [-1, 0, 1].map((k): Vec => [mid[0] + axis[0] * k * TILE, mid[1] + axis[1] * k * TILE]);
    const dmg = Math.round((c.weaponRoll() + c.inv.stats.attrs.ene * S.firewall.intMul) * c.rankMul('firewall', S.firewall.rank));
    this.walls.push({ tiles, axis, t: firewallTime(c.inv.stats.attrs.ene), dmg, hitAt: new Map(), gs: tiles.map((t) => this.layer(this.depth(t) + 6)), seed: Math.floor(at[0] + at[1]) });
    sfx.play('fire');
  }
  private inside = (w: Wall, p: Vec, pad: number) => w.tiles.some((t) => Math.abs(p[0] - t[0]) <= TILE / 2 + pad && Math.abs(p[1] - t[1]) <= TILE / 2 + pad);
  /** czy ogień zamyka potworowi drogę (odporne na ogień w 60% przechodzą; stojący już w ogniu może z niego wyjść) */
  private blocked(from: Vec, to: Vec, m: Mob) {
    if (!this.walls.length || mobResist(m.kind, 'fire', m) >= S.firewall.pass) return false;
    return this.walls.some((w) => this.inside(w, to, 2) && !this.inside(w, from, 2));
  }
  private updateWalls(dt: number) {
    const c = this.c, F = S.firewall;
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.t -= dt;
      if (w.t <= 0) { w.gs.forEach((g) => g.destroy()); this.walls.splice(i, 1); continue; }
      for (const m of [...c.d.mobs.alive()]) {
        if (m.dormant || !this.inside(w, m.pos, 8) || (w.hitAt.get(m.id) ?? -9) > this.t - F.every) continue;
        w.hitAt.set(m.id, this.t);
        c.hit(m, w.dmg, { type: 'fire', quiet: true });
        if (m.state === 'dead' || mobResist(m.kind, 'fire', m) >= F.pass) continue;
        // odpycha o kafel na tę stronę, po której stoi
        const n: Vec = w.axis[0] ? [0, 1] : [1, 0], side = Math.sign((m.pos[0] - w.tiles[1][0]) * n[0] + (m.pos[1] - w.tiles[1][1]) * n[1]) || 1;
        m.knock = { dir: [n[0] * side, n[1] * side], left: F.push };
      }
      w.tiles.forEach((tile, k) => {
        const g = w.gs[k].clear(), grow = Math.min(1, w.t * 2);
        for (let j = 0; j < 9; j++) {
          const o = (j - 4) * 3.6, [x, y] = this.screen([tile[0] + w.axis[0] * o + ((j * 5) % 3) * 4 - 4, tile[1] + w.axis[1] * o + ((j * 7) % 3) * 4 - 4]);
          const hgt = Math.round((15 + 9 * Math.sin(this.t * 9 + j * 2.1 + k + w.seed)) * grow) + 6;
          for (const [pw, ph, col] of [[7, 1, 0xc83a1a], [5, 0.78, 0xf07a20], [3, 0.5, 0xffc840], [1, 0.28, 0xfff6c0]] as const) g.rect(x - (pw >> 1), y - Math.round(hgt * ph), pw, Math.round(hgt * ph)).fill({ color: col, alpha: 0.92 });
          const s = (this.t * 1.4 + j * 0.13) % 1;
          g.rect(x + ((j * 3) % 5) - 2, Math.round(y - hgt - s * 16), 1, 1).fill({ color: 0xffd060, alpha: 1 - s });
        }
      });
    }
  }

  private updateRocks(dt: number) {
    const FALL = 0.7, AFTER = 0.8;
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i], g = r.g.clear(), [x, y] = this.screen(r.at);
      r.t += dt;
      if (r.t < FALL) {
        const k = 1 - r.t / FALL, mx = Math.round(x - 190 * k), my = Math.round(y - 420 * k - 10);
        for (let j = 16; j >= 1; j--) {                    // ognisty ogon
          const w = Math.max(3, 24 - j * 1.4), wob = Math.sin(r.t * 40 + j) * 2;
          g.rect(Math.round(mx - j * 4.4 + wob - w / 2), Math.round(my - j * 9.6 - w / 2), Math.round(w), Math.round(w)).fill({ color: j > 11 ? 0xa8301a : j > 6 ? 0xe8602a : j > 2 ? 0xf8a040 : 0xffe080, alpha: 1 - j * 0.05 });
        }
        for (let yy = -14; yy <= 14; yy += 2) { const hw = Math.round(Math.sqrt(14 * 14 - yy * yy)); g.rect(mx - hw, my + yy, hw * 2, 2).fill(yy < -4 ? 0x8a6a58 : yy < 6 ? 0x5e463c : 0x3a2a28); }
        for (const [ox, oy] of [[-7, -5], [4, -8], [6, 3], [-4, 6], [-10, 2]]) g.rect(mx + ox, my + oy, 3, 2).fill(0xff9a3a);
        continue;
      }
      if (r.boom < 0) { r.boom = r.t; this.impact(r); }
      const k = (r.t - r.boom) / AFTER;
      if (k >= 1) { r.g.destroy(); this.rocks.splice(i, 1); continue; }
      g.ellipse(x, y, 10 + 70 * k, 5 + 35 * k).stroke({ width: 2, color: 0xffb040, alpha: 1 - k });
      if (k < 0.35) g.circle(x, y - 8, 12 + k * 60).fill({ color: 0xffe080, alpha: 0.7 - k * 2 });
      for (let j = 0; j < 22; j++) {                       // odłamki lecą po łuku
        const a = j * 2.4, d = (30 + (j * 29) % 120) * k, up = Math.sin(Math.min(1, k * 1.2) * Math.PI) * (20 + (j % 5) * 9), s = 2 + (j % 3);
        g.rect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.5 - up), s, s).fill({ color: j % 3 ? 0x5e463c : 0xff9a3a, alpha: 1 - k * 0.7 });
      }
    }
  }
  private impact(r: Rock) {
    const M = S.meteor, c = this.c;
    sfx.play('quake'); c.d.shake?.(0.8, 4);
    let n = 0;
    for (const m of [...c.d.mobs.alive()]) {
      const d = Math.hypot(m.pos[0] - r.at[0], m.pos[1] - r.at[1]);
      if (d > M.radius || m.dormant || !c.clear(r.at, m.pos)) continue;
      const core = d <= M.hit;
      c.hit(m, Math.round(r.dmg * (core ? 1 : M.shard)), { type: 'fire', ignite: core, quiet: n++ > 0 });
      if (m.state !== 'dead' && isSmall(m.kind)) { m.stun = Math.max(m.stun, M.stun); const [x, y] = this.screen(m.pos); c.d.floaters.add(x, y - 70, 'knocked down!', '#b0b0ff'); }
    }
  }

  // ---------------------------------------------------------------- klatka
  update(dt: number) {
    const c = this.c;
    this.t += dt;
    if (c.dead) this.stopAll();
    else {
      this.updateChant(dt);
      this.updateFlurry(dt);
      if (this.camo) { c.mana -= Math.max(1, S.camouflage.manaPerSec - c.extra('camouflage') * S.camouflage.rank) * dt; if (c.mana <= 0) { c.mana = 0; this.reveal(); } }
      if (this.waterWalk && this.onWater) {
        c.mana -= (S.waterwalk.manaPerMin / 60) * (1 - c.extra('waterwalk') * S.waterwalk.rank) * dt;
        if (c.mana <= 0) { c.mana = 0; this.waterWalk = false; this.say('the spell fades', '#9ad0ff', 70); }
      }
      if (this.darkT > 0) { this.darkT = Math.max(0, this.darkT - dt); if (!this.darkT) this.say('the shadows fade', '#c89aff', 70); }
    }
    this.updateChain(dt);
    this.updateOrbs(dt);
    this.updateRains(dt);
    this.updateWalls(dt);
    this.updateRocks(dt);
    this.arc.update(dt);
    this.drawOver(dt);
    this.drawStatus();
  }

  /** śmierć: koniec wszystkiego, co trwa na bohaterze */
  stopAll() {
    if (this.chant || this.flurry) { this.chant = null; this.flurry = null; this.c.d.hero.castFrame = null; this.c.d.hero.rooted = false; }
    this.camo = false; this.waterWalk = false; this.darkT = 0;
    this.c.d.hero.disguise = null;
    this.arc.stopAll();
  }

  /** pasek rzucania, znacznik celu, łańcuch, cień ostrza, aura Mrocznej tarczy i kręgi na wodzie */
  private drawOver(dt: number) {
    const g = this.fx.clear(), a = this.aura.clear(), h = this.c.d.hero, x = Math.round(h.sx), y = Math.round(h.sy), q = this.chant;
    if (q) {
      const W = 36, p = Math.min(1, q.t / q.need);
      g.rect(x - W / 2 - 1, y + 5, W + 2, 6).fill({ color: 0x0c0a10, alpha: 0.85 }).rect(x - W / 2, y + 6, Math.round(W * p), 4).fill(q.color);
      g.rect(x - W / 2, y + 6, Math.round(W * p), 1).fill({ color: 0xffffff, alpha: 0.45 });
      for (let k = 0; k < 5; k++) { const an = this.t * 4 + k * 1.26; g.rect(Math.round(x + Math.cos(an) * 13), Math.round(y - 46 + Math.sin(an) * 8 - p * 10), 2, 2).fill({ color: q.color, alpha: 0.5 + p * 0.5 }); }
      if (q.mark) {
        if (q.def.id === 'firewall') {
          const pp = this.c.heroPos(), ax: Vec = Math.abs(q.mark[0] - pp[0]) > Math.abs(q.mark[1] - pp[1]) ? [0, 1] : [1, 0], m: Vec = [Math.floor(q.mark[0] / TILE) * TILE, Math.floor(q.mark[1] / TILE) * TILE];
          const a0: Vec = [m[0] - ax[0] * TILE, m[1] - ax[1] * TILE], b: Vec = [m[0] + TILE + ax[0] * TILE, m[1] + TILE + ax[1] * TILE];
          g.poly([...this.screen(a0), ...this.screen([b[0], a0[1]]), ...this.screen(b), ...this.screen([a0[0], b[1]])]).fill({ color: 0xff6a2a, alpha: 0.2 }).stroke({ width: 1, color: 0xff9a4a });
        } else { const [mx, my] = this.screen(q.mark); g.ellipse(mx, my, 40 + Math.sin(this.t * 6) * 2, 20).fill({ color: 0xff3a1a, alpha: 0.14 + 0.2 * p }).stroke({ width: 1, color: 0xff7a3a }); }
      }
    }
    if (this.rains.length) for (const r of this.rains) if (r.t < S.shower.fall) {
      const H = S.shower.half, pt = (u: number, v: number) => this.screen([r.at[0] + u, r.at[1] + v]);
      g.poly([...pt(-H, -H), ...pt(H, -H), ...pt(H, H), ...pt(-H, H)]).stroke({ width: 1, color: 0xffd84a, alpha: 0.8 });
    }
    const K = this.chain;
    if (K) {
      const [mx, my] = this.screen(K.mob.pos), k = K.t < 0 ? 1 + K.t / 0.2 : 1, ex = x + (mx - x) * k, ey = y - 30 + (my - 20 - (y - 30)) * k, n = Math.max(2, Math.round(Math.hypot(ex - x, ey - y + 30) / 4));
      for (let j = 0; j <= n; j++) g.rect(Math.round(x + ((ex - x) * j) / n) - 1, Math.round(y - 30 + ((ey - y + 30) * j) / n) - (j & 1), j & 1 ? 3 : 2, 2).fill(j & 1 ? 0xc8ccd6 : 0x6a7080);
    }
    if (this.sweepT >= 0) {
      this.sweepT += dt;
      const k = this.sweepT / 0.35;
      if (k >= 1) this.sweepT = -1;
      else {
        const [sx, sy] = screenDir(h.faceVec[0], h.faceVec[1]), mid = Math.atan2(sy, sx);
        for (let j = 0; j < 26; j++) { const t = j / 25; if (t > k * 1.6) break; const an = mid - 1.3 + 2.6 * t, r = 24 + (j % 3) * 3; g.rect(Math.round(x + Math.cos(an) * r) - 2, Math.round(y - 26 + Math.sin(an) * r * 0.6) - 2, 4, 4).fill({ color: j % 3 ? 0x1c1028 : 0x8a4ad8, alpha: (1 - k) * 0.9 }); }
      }
    }
    a.zIndex = h.view.zIndex + 1;
    if (this.darkT > 0 && !(this.darkT < 3 && Math.floor(this.t * 6) & 1)) for (let k = 0; k < 22; k++) {
      const s = (this.t * 0.5 + k / 22) % 1, an = k * 2.4 + this.t * 1.6, r = 16 + 4 * Math.sin(this.t * 2 + k);
      a.rect(Math.round(x + Math.cos(an) * r), Math.round(y - 4 - s * 56 + Math.sin(an) * 5), 2 + (k % 2), 3).fill({ color: k % 3 ? 0x3a1a5a : 0x9a5ae0, alpha: 0.75 * (1 - s) });
    }
    if (this.waterWalk && this.onWater) for (let k = 0; k < 2; k++) { const s = (this.t * 0.8 + k * 0.5) % 1; a.ellipse(x, y, 8 + s * 14, 4 + s * 7).stroke({ width: 1, color: 0xd8f0ff, alpha: 0.8 * (1 - s) }); }
  }

  /** znaki na potworach: pioruny paraliżu, lód, klątwa */
  private drawStatus() {
    const c = this.c, seen = new Set<number>();
    for (const m of c.d.mobs.alive()) {
      if (!((m.root ?? 0) > 0 || (m.frozen ?? 0) > 0 || (m.curse ?? 0) > 0 || (m.darkWeak ?? 0) > 0)) continue;
      const v = c.d.mobs.view(m.id);
      if (!v) continue;
      seen.add(m.id);
      let g = this.statusG.get(m.id);
      if (!g) { g = this.layer(0); this.statusG.set(m.id, g); }
      g.clear(); g.zIndex = v.c.zIndex + 1;
      const [x, y] = this.screen(m.pos), f = Math.floor(this.t * 12);
      if ((m.root ?? 0) > 0) for (let k = 0; k < 8; k++) { const a = k * 0.8 + f * 0.7, r = 12 + ((k + f) % 4); g.rect(Math.round(x + Math.cos(a) * r), Math.round(y - 3 + Math.sin(a) * r * 0.5 - ((k * 3 + f) % 8)), k & 1 ? 3 : 1, k & 1 ? 1 : 3).fill(k & 1 ? 0xe8f4ff : 0x7ab4ff); }
      if ((m.frozen ?? 0) > 0) for (let k = 0; k < 9; k++) { const px = x - 14 + k * 3.5, hh = 7 + ((k * 5) % 9); g.rect(Math.round(px), y - hh + 3, 3, hh).fill({ color: 0x8ad0f0, alpha: 0.85 }).rect(Math.round(px), y - hh + 3, 1, hh).fill(0xe8faff); }
      if ((m.curse ?? 0) > 0 || (m.darkWeak ?? 0) > 0) for (let k = 0; k < 6; k++) { const a = this.t * 2 + k * 1.05; g.rect(Math.round(x + Math.cos(a) * 13), Math.round(y - 50 + Math.sin(a) * 5), 2, 3).fill((m.curse ?? 0) > 0 ? 0xa86af0 : 0x5a2a8a); }
    }
    for (const [id, g] of this.statusG) if (!seen.has(id)) { g.destroy(); this.statusG.delete(id); }
  }
}
