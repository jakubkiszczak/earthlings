// Walka gracza: cel i auto-atak (wręcz / łuk), umiejętności, pociski, obrażenia od potworów, exp, śmierć.
import { BALANCE } from '../data/balance';
import { Container, Graphics } from 'pixi.js';
import { sfx } from '../audio/sfx';
import type { Hero } from '../entities/actors';
import { EXP_TO_NEXT, MAX_LEVEL, type ClassId } from '../logic/character';
import {
  DASH_CD, DASH_DIST, DASH_IFRAMES, DASH_TIME, SIT_REGEN, KNOCKBACK, MELEE_RANGE, MOBS, PLAYER_ATTACK_EVERY, SKILLS, STUN_TIME, MAGIC_SHIELD_TIME, bowRange, staffRange, hpRegen, afterShield,
  afterArmor, damageMob, dist, gainExp, playerDamage, seeded, type Mob, type MobEvent, type Progress, type SkillId, type Vec,
} from '../logic/combat';
import type { SavedChar } from '../logic/save';
import type { Effects } from '../render/effects';
import type { HudApi, SlotDef } from '../types';
import type { Floaters } from '../ui/floaters';
import { ICONS, ICON_SIT } from '../ui/icons';
import type { World } from '../world/world';
import type { MobManager } from './mobs';
import type { InventoryController } from './inventory';

/** sekundy w wodzie bez utraty zdrowia */
export const SWIM_SAFE = 20;
export const START_ARROWS = BALANCE.startArrows;
const ARROW_SPEED = 420;
const DEATH_DELAY = 2.5;

/** pocisk: strzała, pocisk magii albo kula ognia (fire) */
interface Projectile { pos: Vec; from: Vec; h0: number; target: number; dmg: number; push: boolean; delay: number; g: Graphics; kind: 'arrow' | 'magic' | 'fire' }

export interface CombatDeps {
  world: World; hero: Hero; mobs: MobManager; hud: HudApi; floaters: Floaters; effects: Effects; layer: Container;
  icons: Record<string, string>;
  /** idź do punktu (lokalne współrzędne bieżącej komórki) */
  moveTo(u: number, v: number): boolean;
  /** po śmierci: przeniesienie do miasta */
  onDeath(): void;
  onLevelUp(): void;
  /** zabity potwór (łup) */
  onKill(m: Mob): void;
}

export class PlayerCombat {
  readonly cls: ClassId;
  hp: number;
  mana: number;
  arrows: number;
  readonly progress: Progress;
  private potCd = 0;
  target: number | null = null;
  dead = false;
  /** w wodzie: bez ataków i umiejętności; po SWIM_SAFE s traci 1% zdrowia na sekundę */
  swimming = false;
  swimT = 0;
  private drainT = 0;
  private deadT = 0;
  private atkCd = 0;
  private readonly cds: [number, number] = [0, 0];
  private queued: SkillId | null = null;
  /** siedzenie: szybsza regeneracja, bez ataku */
  sitting = false;
  /** Tarcza magii czarodzieja: pozostałe sekundy */
  shieldT = 0;
  private shieldG: Graphics | null = null;
  private dashCd = 0;
  private invuln = 0;
  private dash: { from: Vec; to: Vec; t: number } | null = null;
  private repath = 0;
  private readonly shots: Projectile[] = [];
  private readonly rng = seeded(Date.now() & 0xffffff);
  kills = 0;

  constructor(char: SavedChar, private readonly d: CombatDeps, readonly inv: InventoryController) {
    this.cls = char.cls;
    this.hp = inv.stats.hpMax;
    this.mana = inv.stats.manaMax;
    this.arrows = char.arrows ?? START_ARROWS;
    this.progress = { level: char.level, exp: char.exp, points: 0 };
    d.hud.setSlots(this.slots());
    d.hud.setExp(this.progress.exp, this.expMax());
  }

  get hpMax() { return this.inv.stats.hpMax; }
  get manaMax() { return this.inv.stats.manaMax; }
  get gold() { return this.inv.gold; }
  set gold(g: number) { this.inv.gold = g; }

  /** po zmianie statystyk (ekwipunek, punkty): przytnij zdrowie i manę do nowych maksimów */
  clampVitals() { this.hp = Math.min(this.hp, this.hpMax); this.mana = Math.min(this.mana, this.manaMax); }

  expMax() { return this.progress.level >= MAX_LEVEL ? 1 : EXP_TO_NEXT[this.progress.level]; }

  private slots(): (SlotDef | null)[] {
    const [a, b] = SKILLS[this.cls];
    const ic = this.d.icons;
    const icon = (id: SkillId) => (id === 'power' ? ic.icon_sword : id === 'knockdown' ? ic.icon_bash : id === 'double' ? ICONS.double
      : id === 'firebolt' ? ICONS.firebolt : id === 'shield' ? ICONS.mshield : ICONS.push);
    const hudIc = (id: SkillId) => (id === 'power' ? 'slash' : id === 'knockdown' ? 'shield_bash' : undefined);
    const sk = (s: typeof a, key: string): SlotDef => ({ key, icon: icon(s.id), hud: hudIc(s.id), name: s.name, desc: s.desc, mana: s.mana, cd: s.cd });
    return [
      sk(a, '1'), sk(b, '2'),
      { key: 'RMB', icon: ICONS.dash, hud: 'charge', name: 'Dash', desc: 'Right mouse button: dash 2 tiles towards the cursor. You take no damage for a moment.', cd: DASH_CD },
      { key: 'X', icon: ICON_SIT, name: 'Sit', desc: 'Rest: +100 health per minute. You cannot attack while sitting – stand up (X), click the ground, or you will stand up when a monster attacks you.' },
      null,
      { key: 'Q', icon: ic.icon_hp, hud: 'potion_hp', name: 'Health Potion', desc: 'Restores 15% health. Dropped by monsters.', count: 0 },
      { key: 'E', icon: ic.icon_mp, hud: 'potion_sp', name: 'Mana Potion', desc: 'Restores 15% mana. Dropped by monsters.', count: 0 },
      this.cls === 'hunter' ? { key: '·', icon: ICONS.arrows, name: 'Arrows', desc: 'Hunters use 1 arrow per shot. You can buy them at the shop.', count: this.arrows } : null,
    ];
  }

  private heroPos(): Vec {
    const C = this.d.world.size;
    return [this.d.world.cx * C + this.d.hero.u, this.d.world.cy * C + this.d.hero.v];
  }

  private mob(): Mob | null {
    const m = this.target != null ? this.d.mobs.mobs.get(this.target) : undefined;
    return m && m.state !== 'dead' ? m : null;
  }

  /** zasięg ataku: wręcz albo łuk (zależny od Zręczności) */
  /** łowca strzela tylko z łukiem, czarodziej rzuca pociski tylko z laską; bez nich walczą wręcz */
  get ranged() { return (this.cls === 'hunter' && this.inv.stats.bow) || this.magic; }
  /** czarodziej z laską: pocisk magii bez amunicji */
  get magic() { return this.cls === 'wizard' && this.inv.stats.staff; }
  get range() { return this.magic ? staffRange(this.inv.stats.attrs.ene) : this.ranged ? bowRange(this.inv.stats.attrs.dex) : MELEE_RANGE; }

  /** usiądź / wstań */
  toggleSit() { if (this.sitting) this.stand(); else this.sit(); }

  sit() {
    if (this.dead || this.dash || this.sitting) return;
    this.setTarget(null);
    this.sitting = true;
    this.d.hero.sitting = true;
    this.d.hero.path = [];
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 34, 'resting', '#8ae07a');
  }

  stand() {
    if (!this.sitting) return;
    this.sitting = false;
    this.d.hero.sitting = false;
    this.d.hero.leaveSeat();
  }

  /** pełne HP i mana (rozmowa z Mitrandusem) */
  restore() {
    if (this.dead) return;
    this.hp = this.hpMax;
    this.mana = this.manaMax;
  }

  /** Tarcza magii: 15 s, pochłania połowę obrażeń */
  private castShield(): boolean {
    const s = SKILLS.wizard[1];
    if (this.mana < s.mana) { this.d.hud.float('Not enough mana', '#8ab0ff'); return false; }
    this.mana -= s.mana;
    this.cds[1] = s.cd;
    this.shieldT = MAGIC_SHIELD_TIME;
    this.d.hero.attack();
    this.d.hero.glow();
    sfx.play('mshield');
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 78, s.name + '!', '#9ad0ff');
    return true;
  }

  private sitBlock(): boolean {
    if (!this.sitting) return false;
    this.d.hud.float('Stand up to attack (X)', '#c8bca4');
    return true;
  }

  /** komunikat przy próbie walki w wodzie */
  private swimBlock(): boolean {
    if (!this.swimming) return false;
    this.d.hud.float("You can't fight while swimming", '#9ad0ff');
    return true;
  }

  setTarget(m: Mob | null) {
    if (this.dead) return;
    if (m && this.sitBlock()) return;
    if (m && this.swimBlock()) { this.target = null; return; }
    this.target = m ? m.id : null;
    this.d.mobs.target = this.target;
    if (!m) this.queued = null;
    this.repath = 0;
  }

  /** użycie miejsca tacy: 0–1 umiejętności, 5–6 mikstury */
  useSlot(i: number) {
    if (this.dead) return;
    if (i === 5 || i === 6) {
      if (this.potCd > 0) return;
      const kind = i === 5 ? 'hp' : 'mp';
      const n = this.inv.drink(kind);
      if (!n) { this.d.hud.float('No potions', '#c8bca4'); return; }
      this.potCd = 1;
      sfx.play('potion');
      if (kind === 'hp') { this.hp = Math.min(this.hpMax, this.hp + n); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `+${n}`, '#8ae07a'); }
      else { this.mana = Math.min(this.manaMax, this.mana + n); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `+${n}`, '#8ab0ff'); }
      return;
    }
    if (i === 7) { this.d.hud.say(`Arrows: ${this.arrows}.`); return; }
    if (i <= 3 && this.swimBlock()) return;
    if (i === 2) { this.d.hud.say('Dash: right mouse button, towards the cursor.'); return; }
    if (i === 3) { this.toggleSit(); return; }
    if (i > 1) return;
    if (this.sitBlock()) return;
    const s = SKILLS[this.cls][i];
    if (this.cds[i] > 0) return;
    if (this.mana < s.mana) { this.d.hud.float('Not enough mana', '#8ab0ff'); return; }
    if (s.id === 'shield') { this.castShield(); return; }     // bez celu, od razu
    if (this.cls === 'wizard' && !this.magic) { this.d.hud.float('Equip a staff', '#ffb08a'); return; }
    if (this.cls === 'hunter' && !this.ranged) { this.d.hud.float('Equip a bow', '#ffb08a'); return; }
    if (this.cls === 'hunter' && this.arrows < (s.id === 'double' ? 2 : 1)) { this.d.hud.float('No arrows', '#ffb08a'); return; }
    if (!this.mob()) {
      // bez celu: najbliższy żywy potwór w zasięgu
      const p = this.heroPos();
      const near = this.d.mobs.alive().filter((m) => dist(m.pos, p) < this.range + 64).sort((x, y) => dist(x.pos, p) - dist(y.pos, p))[0];
      if (!near) { this.d.hud.float('No target', '#c8bca4'); return; }
      this.setTarget(near);
    }
    this.queued = s.id;
  }

  onMobEvent(e: MobEvent) {
    if (e.type !== 'attack' || this.dead) return;
    if (e.mob.kind === 'wolf') sfx.sample('wilk_atak', 0.9);
    else sfx.sample('miecz_zamach', e.mob.kind === 'zombie' ? 0.8 : 0.7);     // szkielet (miecz) i zombie (tasak)
    if (this.sitting) { this.stand(); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 80, 'you stand up!', '#ffd84a'); }
    if (this.invuln > 0 || this.rng() * 100 < this.inv.stats.dodge) {
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, 'dodge', '#c8f0ff');
      sfx.play('dodge');
      return;
    }
    this.takeDamage(afterArmor(e.dmg, this.inv.stats.armor));
    if (this.target == null) this.setTarget(e.mob);
  }

  /** obrażenia dla gracza (po pancerzu i uniku) */
  takeDamage(dmg: number, opts: { drown?: boolean } = {}) {
    if (this.dead) return;
    this.stand();
    if (this.shieldT > 0 && !opts.drown) {
      const left = afterShield(dmg);
      if (left < dmg) { this.d.floaters.add(this.d.hero.sx + 14, this.d.hero.sy - 52, `absorbed ${dmg - left}`, '#9ad0ff'); sfx.play('absorb'); }
      dmg = left;
    }
    this.hp -= dmg;
    sfx.play('hurt');
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `-${dmg}`, '#ff5a4a', true);
    if (this.hp <= 0) this.die();
  }

  private die() {
    this.hp = 0;
    this.stand();
    this.dead = true;
    this.shieldT = 0;
    sfx.play('death');
    this.deadT = 0;
    this.d.hero.dead = true;
    this.setTarget(null);
    this.d.mobs.calmDown();
    this.d.hud.say('<span style="color:#ff8a7a">You died.</span> You will respawn in town.');
  }

  /** po przeniesieniu do miasta */
  revive() {
    this.dead = false;
    this.d.hero.dead = false;
    this.hp = this.hpMax;
    this.mana = this.manaMax;
  }

  /** doświadczenie spoza walki (np. testy, nagrody) */
  addExp(n: number) {
    const ups = gainExp(this.progress, n);
    this.inv.points += this.progress.points;
    this.progress.points = 0;
    this.d.hud.setExp(this.progress.exp, this.expMax());
    if (ups) { this.hp = this.hpMax; this.mana = this.manaMax; sfx.play('levelup'); this.d.onLevelUp(); }
  }

  private kill(m: Mob) {
    this.kills++;
    const def = MOBS[m.kind];
    const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
    const before = this.progress.level;
    const ups = gainExp(this.progress, before >= MAX_LEVEL ? 0 : def.exp);
    this.inv.points += this.progress.points;
    this.progress.points = 0;
    this.d.onKill(m);
    sfx.play(`die_${m.kind}`);
    if (before < MAX_LEVEL) this.d.floaters.add(x, y - 30, `+${def.exp} XP`, '#ffe48a');
    this.d.hud.setExp(this.progress.exp, this.expMax());
    if (this.target === m.id) this.setTarget(null);
    if (ups) {
      this.hp = this.hpMax; this.mana = this.manaMax;
      this.d.effects.ring(0xffe27a);
      sfx.play('levelup');
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 80, `Level ${this.progress.level}!`, '#ffe27a', true);
      this.d.hud.say(`Level up! You reached level <span style="color:#ffe27a">${this.progress.level}</span>. Attribute points to spend: ${this.inv.points} (inventory, key I).`);
      this.d.onLevelUp();
    }
  }

  private hit(m: Mob, dmg: number, opts: { stun?: boolean; push?: boolean; melee?: boolean } = {}) {
    if (m.state === 'dead') return;
    const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
    // cios wręcz: nagranie „zamach + trafienie” (miecz); strzała – krótkie trafienie
    if (opts.melee && sfx.sample('miecz_cios', 0.9)) { /* zagrane */ } else sfx.play('hit');
    this.d.floaters.add(x, y - (m.kind === 'wolf' ? 26 : 53), String(dmg), opts.stun || opts.push ? '#ffd84a' : '#fff6e0', dmg >= 30);
    if (damageMob(m, dmg)) { this.kill(m); return; }
    if (opts.stun) { m.stun = STUN_TIME; this.d.floaters.add(x, y - 56, 'knocked down!', '#b0b0ff'); }
    if (opts.push) {
      const p = this.heroPos(), dx = m.pos[0] - p[0], dy = m.pos[1] - p[1], l = Math.hypot(dx, dy) || 1;
      m.knock = { dir: [dx / l, dy / l], left: KNOCKBACK };
    }
  }

  private shoot(m: Mob, dmg: number, push: boolean, delay = 0, kind: Projectile['kind'] = 'arrow') {
    const g = new Graphics();
    g.zIndex = 1e9 - 2;
    this.d.layer.addChild(g);
    // wysokość lotu: od wysokości bohatera (np. na murze) do wysokości celu – strzała nie leci „po ziemi” pod murem
    const p = this.heroPos();
    this.shots.push({ pos: p, from: [p[0], p[1]], h0: this.d.world.heightGlobal(p[0], p[1]), target: m.id, dmg, push, delay, g, kind });
    if (kind !== 'arrow') { sfx.play(kind === 'fire' ? 'fire' : 'magic'); return; }     // magia bez amunicji
    sfx.play('bow');
    this.arrows = Math.max(0, this.arrows - 1);
  }

  /** wykonanie ataku (zwykłego albo z umiejętności) na cel w zasięgu */
  private strike(m: Mob) {
    const hero = this.d.hero;
    const [mu, mv] = [m.pos[0] - this.d.world.cx * this.d.world.size, m.pos[1] - this.d.world.cy * this.d.world.size];
    hero.faceTo(mu, mv);
    const st = this.inv.stats;
    const roll = () => playerDamage(this.cls, st.attrs, st.weapon, this.rng);
    const q = this.queued;
    const idx = q ? SKILLS[this.cls].findIndex((s) => s.id === q) : -1;
    if (q && idx >= 0) {
      const s = SKILLS[this.cls][idx];
      if ((q === 'double' || q === 'push') && !this.ranged) { this.queued = null; this.d.hud.float('Equip a bow', '#ffb08a'); return; }
      if (this.mana < s.mana) { this.queued = null; this.d.hud.float('Not enough mana', '#8ab0ff'); return; }
      this.mana -= s.mana;
      this.cds[idx] = s.cd;
      this.queued = null;
      hero.attack();
      this.atkCd = PLAYER_ATTACK_EVERY;
      this.d.floaters.add(hero.sx, hero.sy - 78, s.name + '!', '#fff1c4');
      sfx.play('skill');
      hero.glow();
      if (q === 'power') this.hit(m, roll() * 2, { melee: true });
      else if (q === 'knockdown') this.hit(m, roll(), { stun: true, melee: true });
      else if (q === 'double') { this.shoot(m, roll(), false); this.shoot(m, roll(), false, 0.12); }
      else if (q === 'push') this.shoot(m, roll(), true);
      else if (q === 'firebolt') this.shoot(m, roll() * 2, false, 0, 'fire');
      return;
    }
    if (this.atkCd > 0) return;
    if (this.ranged && !this.magic && this.arrows <= 0) { this.d.hud.float('No arrows', '#ffb08a'); this.setTarget(null); return; }
    hero.attack();
    this.atkCd = PLAYER_ATTACK_EVERY;
    if (this.magic) this.shoot(m, roll(), false, 0, 'magic');
    else if (this.ranged) this.shoot(m, roll(), false);
    else this.hit(m, roll(), { melee: true });   // wojownik albo łowca bez łuku (pięści)
  }

  update(dt: number) {
    this.atkCd = Math.max(0, this.atkCd - dt);
    this.potCd = Math.max(0, this.potCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.shieldT > 0) {
      this.shieldT = Math.max(0, this.shieldT - dt);
      if (this.shieldT === 0) this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 70, 'shield fades', '#9ad0ff');
    }
    this.cds[0] = Math.max(0, this.cds[0] - dt);
    this.cds[1] = Math.max(0, this.cds[1] - dt);
    this.updateShots(dt);
    this.drawShield();
    if (this.dead) {
      this.deadT += dt;
      if (this.deadT > DEATH_DELAY) { this.deadT = -1e9; this.d.onDeath(); }
      return;
    }
    // pływanie: po SWIM_SAFE sekundach w wodzie bohater opada z sił – 1% zdrowia na sekundę
    if (this.swimming) {
      const t0 = this.swimT;
      this.swimT += dt;
      if (t0 < SWIM_SAFE - 5 && this.swimT >= SWIM_SAFE - 5) this.d.hud.float('You are getting tired…', '#9ad0ff');
      if (t0 < SWIM_SAFE && this.swimT >= SWIM_SAFE) this.d.hud.float('You are drowning! Swim to the shore', '#ff8a7a');
      if (this.swimT >= SWIM_SAFE) {
        this.drainT += dt;
        while (this.drainT >= 1 && !this.dead) { this.drainT -= 1; this.takeDamage(Math.max(1, Math.round(this.hpMax * 0.01)), { drown: true }); }
      }
      if (this.target != null) this.setTarget(null);
      this.queued = null;
    } else { this.swimT = 0; this.drainT = 0; }
    this.mana = Math.min(this.manaMax, this.mana + this.inv.stats.manaRegen * dt);
    this.hp = Math.min(this.hpMax, this.hp + (hpRegen(this.inv.stats.attrs.vit) + (this.sitting ? SIT_REGEN : 0)) * dt);
    // odskok: szybki ruch po prostej, bez obrażeń
    if (this.dash) {
      const k = Math.min(1, (this.dash.t += dt) / DASH_TIME), e = 1 - (1 - k) * (1 - k);
      this.d.hero.u = this.dash.from[0] + (this.dash.to[0] - this.dash.from[0]) * e;
      this.d.hero.v = this.dash.from[1] + (this.dash.to[1] - this.dash.from[1]) * e;
      if (k >= 1) this.dash = null;
      return;
    }

    const m = this.mob();
    if (!m) { if (this.target != null) this.setTarget(null); return; }
    const p = this.heroPos(), dd = dist(p, m.pos);
    if (dd > this.range) {
      // podejdź do celu (ścieżka odświeżana co 0,25 s)
      this.repath -= dt;
      if (this.repath <= 0 || !this.d.hero.path.length) {
        this.repath = 0.25;
        const C = this.d.world.size, ox = this.d.world.cx * C, oy = this.d.world.cy * C;
        // strzelec: podejdź tylko na odległość strzału (punkt na linii do celu, 80% zasięgu); wręcz – do celu
        const k = this.ranged ? Math.max(0, 1 - (this.range * 0.8) / dd) : 1;
        const tx = p[0] + (m.pos[0] - p[0]) * k, ty = p[1] + (m.pos[1] - p[1]) * k;
        const ok = this.d.moveTo(tx - ox, ty - oy) || (this.ranged && this.d.moveTo(m.pos[0] - ox, m.pos[1] - oy));
        if (!ok) { this.setTarget(null); this.d.hud.float('Can\'t get there', '#c8bca4'); }
      }
      return;
    }
    this.d.hero.path = [];
    this.strike(m);
  }

  private updateShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const m = this.d.mobs.mobs.get(s.target);
      if (!m || m.state === 'dead') { s.g.destroy(); this.shots.splice(i, 1); continue; }
      if (s.delay > 0) { s.delay -= dt; s.g.visible = false; continue; }
      s.g.visible = true;
      const dx = m.pos[0] - s.pos[0], dy = m.pos[1] - s.pos[1], dl = Math.hypot(dx, dy), step = ARROW_SPEED * dt;
      if (dl <= step + 4) {
        this.hit(m, s.dmg, { push: s.push });
        s.g.destroy(); this.shots.splice(i, 1);
        continue;
      }
      s.pos[0] += (dx / dl) * step; s.pos[1] += (dy / dl) * step;
      const done = Math.hypot(s.pos[0] - s.from[0], s.pos[1] - s.from[1]), k = done / (done + dl || 1);
      const h = s.h0 + (this.d.world.heightGlobal(m.pos[0], m.pos[1]) - s.h0) * k;
      const [x, y] = this.d.world.toScreenGlobalH(s.pos[0], s.pos[1], h);
      const sx = dx - dy, sy = (dx + dy) / 2, sl = Math.hypot(sx, sy) || 1;
      const ux = (sx / sl) * 7, uy = (sy / sl) * 7;
      if (s.kind !== 'arrow') { this.drawBolt(s, Math.round(x), Math.round(y - 22), ux, uy); continue; }
      s.g.clear()
        .moveTo(Math.round(x - ux), Math.round(y - 18 - uy)).lineTo(Math.round(x), Math.round(y - 18)).stroke({ width: 1, color: s.push ? 0xffd84a : 0xe8e0d0 })
        .rect(Math.round(x - ux), Math.round(y - 18 - uy), 1, 1).fill(0xe04a3a);
    }
  }

  /** pocisk magii (błękitny) albo kula ognia: jądro, poświata i warkocz pikseli za lotem */
  private drawBolt(s: Projectile, x: number, y: number, ux: number, uy: number) {
    const fire = s.kind === 'fire';
    const [core, mid, outer] = fire ? [0xfff6c0, 0xffb040, 0xe8502a] : [0xffffff, 0x9ad0ff, 0x3a6ae8];
    const r = fire ? 3 : 2, flick = (Math.floor(performance.now() / 70) & 1);
    const g = s.g.clear();
    for (let k = 1; k <= (fire ? 4 : 3); k++) {
      const tx = Math.round(x - (ux * k) / 2.5), ty = Math.round(y - (uy * k) / 2.5), w = Math.max(1, r - Math.floor(k / 2));
      g.rect(tx - Math.floor(w / 2), ty - Math.floor(w / 2), w, w).fill({ color: k < 2 ? mid : outer, alpha: 1 - k * 0.18 });
    }
    g.rect(x - r - 1, y - r + 1, (r + 1) * 2, (r - 1) * 2).fill({ color: outer, alpha: 0.55 });
    g.rect(x - r + 1, y - r - 1, (r - 1) * 2, (r + 1) * 2).fill({ color: outer, alpha: 0.55 });
    g.rect(x - r + 1, y - r + 1, (r - 1) * 2, (r - 1) * 2).fill(mid);
    g.rect(x - 1 + flick, y - 1, 1 + (fire ? 1 : 0), 1 + (fire ? 1 : 0)).fill(core);
  }

  /**
   * odskok o 2 kafle w kierunku (du, dv) w układzie świata; raz na 10 s, chwilowo bez obrażeń.
   * walkable(u, v) – czy lokalny punkt bieżącej komórki jest przechodni.
   */
  dodge(du: number, dv: number, walkable: (u: number, v: number) => boolean): boolean {
    if (this.dead || this.dashCd > 0 || this.dash) return false;
    if (this.swimBlock()) return false;
    this.stand();
    const l = Math.hypot(du, dv);
    if (l < 0.01) return false;
    const h = this.d.hero, from: Vec = [h.u, h.v];
    let to: Vec = from;
    for (let s = 8; s <= DASH_DIST; s += 8) {
      const p: Vec = [from[0] + (du / l) * s, from[1] + (dv / l) * s];
      if (!walkable(p[0], p[1])) break;
      to = p;
    }
    if (to === from) { this.d.hud.float('No room', '#c8bca4'); return false; }
    this.dash = { from, to, t: 0 };
    this.dashCd = DASH_CD;
    this.invuln = DASH_IFRAMES;
    h.path = [];
    h.faceTo(to[0], to[1]);
    this.d.floaters.add(h.sx, h.sy - 70, 'dash', '#c8f0ff');
    sfx.play('dash');
    return true;
  }

  get dashing() { return !!this.dash; }
  get dashReady() { return this.dashCd <= 0 && !this.dash; }

  /** bańka Tarczy magii wokół bohatera: pikselowy owal z migoczącymi punktami (przed postacią) */
  private drawShield() {
    if (this.shieldT <= 0) { if (this.shieldG) this.shieldG.visible = false; return; }
    if (!this.shieldG) { this.shieldG = new Graphics(); this.shieldG.zIndex = 1e9 - 3; this.d.layer.addChild(this.shieldG); }
    const g = this.shieldG.clear();
    g.visible = true;
    const h = this.d.hero, cx = Math.round(h.sx), cy = Math.round(h.sy - 30), t = performance.now() / 1000;
    const fade = this.shieldT < 2 ? (Math.floor(t * 8) & 1 ? 0.25 : 0.6) : 0.6;
    g.ellipse(cx, cy, 19, 35).fill({ color: 0x5a9af0, alpha: fade * 0.2 });
    for (let k = 0; k < 96; k++) {
      const a = (k / 96) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * 19), y = Math.round(cy + Math.sin(a) * 35);
      const hi = (k + Math.floor(t * 16)) % 24 < 3;
      g.rect(x, y, hi ? 2 : 1, hi ? 2 : 1).fill({ color: hi ? 0xe8f4ff : 0x7ab4ff, alpha: hi ? 0.95 : fade + 0.2 });
    }
  }

  clearShots() { for (const s of this.shots) s.g.destroy(); this.shots.length = 0; }

  /** stan tacy i kul do HUD (co klatkę) */
  syncHud() {
    const h = this.d.hud;
    h.setVitals(this.hp, this.hpMax, this.mana, this.manaMax);
    const sk = SKILLS[this.cls];
    for (let i = 0; i < 2; i++) h.setSlotState(i, this.cds[i], sk[i].cd, undefined, this.mana < sk[i].mana || this.dead);
    h.setSlotState(2, this.dashCd, DASH_CD, undefined, this.dead);
    h.setSlotState(3, 0, 0, undefined, this.dead);
    h.setSlotActive(3, this.sitting);
    h.setSlotState(5, this.potCd, 1, this.inv.inv.hpPot, this.inv.inv.hpPot <= 0 || this.dead);
    h.setSlotState(6, this.potCd, 1, this.inv.inv.mpPot, this.inv.inv.mpPot <= 0 || this.dead);
    if (this.cls === 'hunter') h.setSlotState(7, 0, 0, this.arrows, this.arrows <= 0);
    h.setSlotActive(1, this.cls === 'wizard' && this.shieldT > 0);
    h.setBuff('mshield', this.shieldT > 0 ? { icon: 'mana', name: 'Magic Shield: absorbs 50% of damage', time: String(Math.ceil(this.shieldT)) } : null);
  }
}
