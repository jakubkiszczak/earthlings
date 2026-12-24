// Walka gracza: cel i auto-atak (wręcz / łuk), umiejętności, pociski, obrażenia od potworów, exp, śmierć.
import { BALANCE } from '../data/balance';
import { nodeInfo, treeOf, type NodeId } from '../data/skills';
import { saddleDamage } from '../logic/mount';
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { dirFromVector } from '../chars/paperdoll';
import { orbFly, orbHit } from '../render/pirateship';
import { casterEnd, casterFrameAt, FRAME_NAME, projectileRow, QUAKE_DEF, type SpellDef, type SpellFx, type SpellId } from './spells';
import { sfx } from '../audio/sfx';
import type { Hero } from '../entities/actors';
import { ATTR_NAMES, EXP_TO_NEXT, kitOf, MAX_LEVEL, type AttrId, type ClassId, type Kit, type Race } from '../logic/character';
import {
  DASH_CD, DASH_DIST, DASH_IFRAMES, DASH_TIME, sitRegen, knockback, boltInterval, burnDps, fireboltCast, orcRage, MAGIC_SHIELD_ABSORB, meleeReach, PLAYER_ATTACK_EVERY, skillsOf, isMinoWarrior, MAGIC_SHIELD_TIME, bowRange, staffRange, hpRegen, afterShield,
  hitRadius, afterArmor, attackInterval, hitChance, mobAgi, mobDex, mobPower, provoke, leech, mobDef, castTime, gainExp, PARRY_CD, parryChance, canParry, critChance, fireboltDamage, fireboltRange, healAmount, isUndead, isSmall, expShare, teleportDist, resisted, splitDamage, CLEAVE_TARGETS, type DmgType, playerDamage, seeded, type Mob, type MobEvent, type Progress, type SkillDef, type SkillId, type Vec,
} from '../logic/combat';
import type { SavedChar } from '../logic/save';
import { extraRanks, learn, rankOf, sanitizeSkills, type SkillState } from '../logic/skilltree';
import type { Effects } from '../render/effects';
import type { HudApi, SlotDef } from '../types';
import type { Floaters } from '../ui/floaters';
import { ICONS, ICONS2, ICON_CHARGE, ICON_STOMP, ICON_HORSE, ICON_LABRYS, ICON_SIT, skillIcon } from '../ui/icons';
import type { World } from '../world/world';
import { DIRS8 } from '../chars/paperdoll';
import { depthOf, screenDir } from '../world/view';
import type { ActionId } from '../logic/actions';
import type { MobManager } from './mobs';
import type { InventoryController } from './inventory';
import { NewSkills } from './newskills';
import { isAle, isSuperPotion, type MaterialId } from '../logic/items';
import { FISH_BY_ID } from '../logic/crafting';
import { onTownWall, WALL, wallHit } from '../logic/townwall';

/** sekundy w wodzie bez utraty zdrowia */
export const SWIM_SAFE = 20;
export const START_ARROWS = BALANCE.startArrows;
const ARROW_SPEED = 420;
const DEATH_DELAY = 2.5;

/** pocisk: strzała, pocisk magii albo kula ognia (fire); czary z paczki – sprite (16 kierunków), stały czas lotu do celu */
interface Projectile {
  pos: Vec; from: Vec; h0: number; target: number | null; dir: Vec; left: number; dmg: number; push: boolean; delay: number; g: Graphics; kind: 'arrow' | 'magic' | 'fire';
  /** wystrzelony z muru albo z balonu – leci ponad murem */
  over?: boolean;
  spr?: Sprite; sheet?: string; flight?: number; fps?: number; age?: number;
  /** Firebolt: spada z nieba na cel (czas lotu sky s) */
  sky?: number;
  /** przesunięcie rysowania nad ziemią: od kryształu laski (start) do punktu trafienia (koniec) */
  off0?: Vec; off1?: Vec;
  impact?: { sheet: string; frames: number; fps: number; cell: [number, number]; off: [number, number] };
}
const BAL_FB = BALANCE.firebolt;
/** czar w trakcie rzucania (oś czasu z paczki; firebolt – oś przesunięta o czas ładowania) */
interface Cast { id: SpellId; sp: SpellDef; t: number; off: number; aim: Vec; target: number | null; dmg: number; released: boolean; sound: boolean; activated: boolean; charge: Sprite | null; chargeFrames: Texture[]; /** tempo osi czasu (Zręczność skraca rzucanie) */ k: number }
/** czas klatki teleportu i chwila przeskoku (teleport.js z paczki) */
const TP_FRAME = 0.05, TP_JUMP = 0.2, TP_END = 0.4;
/** zasięg Leczenia na potwora (6 kafli) */
const HEAL_RANGE = 192;

/** pomoc w celowaniu: pocisk leci do potwora najbliższego linii kursora w tym stożku (połowa kąta) */
const AIM_CONE = (25 * Math.PI) / 180;
/** cios wręcz trafia potwora w łuku przed postacią (połowa kąta) */
const MELEE_ARC = (60 * Math.PI) / 180;

export interface CombatDeps {
  world: World; hero: Hero; mobs: MobManager; hud: HudApi; floaters: Floaters; effects: Effects; layer: Container;
  icons: Record<string, string>;
  /** idź do punktu (lokalne współrzędne bieżącej komórki) */
  moveTo(u: number, v: number): boolean;
  /** po śmierci (po animacji): okno „Respawn”; przeniesienie do miasta robi gra po kliknięciu */
  onDeath(): void;
  onLevelUp(): void;
  /** zabity potwór (łup) */
  onKill(m: Mob): void;
  /** efekty czarów z paczki (gdy wczytane) */
  spells?: SpellFx;
  /** bieżący punkt kursora w świecie (globalnie) – Firebolt leci tam, gdzie kursor jest na końcu rzucania */
  aim?: () => Vec;
  /** wstrząs kamery (trzęsienie ziemi) */
  shake?: (time: number, amp: number) => void;
  /** bohater w balonie: trafienie w powłokę zamiast w bohatera (true – przejęte) */
  airHit?: (dmg: number) => boolean;
}

export class PlayerCombat {
  readonly cls: ClassId;
  /** sposób walki klasy (KIT): nowe klasy walczą jak jedna z pierwszych pięciu, póki nie mają własnych umiejętności */
  get kit(): Kit { return kitOf(this.cls); }
  /** minotaur-wojownik: topór, szarża zamiast obrony, Rotatoro */
  readonly mino: boolean;
  readonly skills: SkillDef[];
  readonly race: Race;
  /** drzewko: rangi i wolne punkty */
  readonly tree: SkillState;
  /** nowsze umiejętności (src/game/newskills.ts) */
  readonly more: NewSkills;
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
  /** pełny czas bieżącego odnowienia ciosu (do kółka przy kursorze) */
  private atkMax = 1;
  readonly cds: number[];
  /** siedzenie: szybsza regeneracja, bez ataku */
  sitting = false;
  /** Tarcza magii czarodzieja: pozostałe sekundy */
  shieldT = 0;
  private shieldG: Graphics | null = null;
  private dashCd = 0;
  /** obrona wojownika: odnowienie (s) */
  private parryCd = 0;
  private invuln = 0;
  private dash: { from: Vec; to: Vec; t: number; time: number; roll: boolean } | null = null;
  /** szarża minotaura (zamiast uniku): rozbieg, bieg po prostej from → to, taranowanie pierwszego potwora na drodze */
  private charge: { from: Vec; to: Vec; t: number; run: number; hit: number } | null = null;
  /** Rotatoro minotaura: czas od początku obrotu; hits – trafienia już zadane (jedno na obrót) */
  private spin: { t: number; hits: number; /** kierunek na początku (indeks DIRS8) */ dir: number } | null = null;
  private readonly shots: Projectile[] = [];
  /** czar czarodzieja w trakcie rzucania */
  private cast: Cast | null = null;
  /** teleport czarodzieja (zamiast uniku) */
  private tp: { to: Vec; t: number; moved: boolean } | null = null;
  /** płomienie nad podpalonymi potworami */
  private readonly flames = new Map<number, Sprite>();
  /** pasek postępu rzucania czaru (pod postacią) i krąg run pod celem czaru */
  private castBar: Graphics | null = null;
  private markG: Graphics | null = null;
  /** tarcza magii z paczki: sprite i stan animacji */
  private shieldSpr: Sprite | null = null;
  private shieldAnim: { kind: 'form' | 'activate' | 'loop' | 'hit' | 'break'; t: number } | null = null;
  private readonly rng = seeded(Date.now() & 0xffffff);
  kills = 0;

  constructor(char: SavedChar, readonly d: CombatDeps, readonly inv: InventoryController) {
    this.cls = char.cls;
    this.mino = isMinoWarrior(char.cls, char.race);
    this.race = char.race;
    this.skills = skillsOf(char.cls, char.race);
    this.cds = this.skills.map(() => 0);
    this.tree = sanitizeSkills(char.skills, char.cls, char.race, char.level);
    this.hp = inv.stats.hpMax;
    this.mana = inv.stats.manaMax;
    this.arrows = char.arrows ?? START_ARROWS;
    this.progress = { level: char.level, exp: char.exp };
    d.hud.setExp(this.progress.exp, this.expMax());
    this.more = new NewSkills(this);
  }

  // ---------------------------------------------------------------- drzewko, rangi i cechy rasy
  /** umiejętność poznana (ranga ≥ 1); nie-umiejętności (atak, unik, mikstury) – zawsze */
  known(a: ActionId): boolean { return !this.skills.some((s) => s.id === a) || rankOf(this.tree.ranks, a as NodeId) > 0; }
  extra(id: NodeId) { return extraRanks(this.tree.ranks, id); }
  /** mnożnik z rang: +per za każdą ponad pierwszą */
  rankMul(id: NodeId, per: number) { return 1 + per * this.extra(id); }
  /** nauka albo kolejna ranga za punkt */
  learnSkill(id: NodeId): boolean {
    if (!learn(id, this.progress.level, this.tree, this.cls, this.race)) return false;
    sfx.play('skill');
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 90, `${nodeInfo(id).name} – rank ${rankOf(this.tree.ranks, id)}`, '#ffe27a', true);
    return true;
  }
  /** z jakiej odległości widzą go potwory: Kamuflaż – wcale, niziołek – 5 kafli */
  get aggroCap(): number | undefined { return this.more.camo ? 0 : this.race === 'halfling' ? BALANCE.races.halflingAggro : undefined; }
  get raging() { return orcRage(this.race, this.hp, this.hpMax); }
  /** obrażenia broni z atrybutem (zwykły cios), z szałem orka */
  roll() { return Math.round(playerDamage(this.cls, this.dmgAttrs, this.inv.stats.weapon, this.rng) * (this.raging ? 1 + BALANCE.races.orcRage.dmg : 1)); }
  /** same obrażenia broni (czary z własnym wzorem) */
  weaponRoll() { const w = this.inv.stats.weapon; return w.min + Math.floor(this.rng() * (w.max - w.min + 1)); }
  mobName(m: Mob) { return mobDef(m).name; }
  spendArrows(n: number) { this.arrows = Math.max(0, this.arrows - n); }
  startCooldown(id: SkillId) { const i = this.skills.findIndex((s) => s.id === id); if (i >= 0) this.cds[i] = this.more.cooldown(this.skills[i]); }

  get hpMax() { return this.inv.stats.hpMax; }
  get manaMax() { return this.inv.stats.manaMax; }
  get gold() { return this.inv.gold; }
  set gold(g: number) { this.inv.gold = g; }

  /** po zmianie statystyk (ekwipunek, punkty): przytnij zdrowie i manę do nowych maksimów */
  clampVitals() { this.hp = Math.min(this.hp, this.hpMax); this.mana = Math.min(this.mana, this.manaMax); }

  expMax() { return this.progress.level >= MAX_LEVEL ? 1 : EXP_TO_NEXT[this.progress.level]; }

  /** opis akcji do tacy (broń z plecaka opisuje gra) */
  actionDef(a: ActionId): SlotDef | null {
    const ic = this.d.icons;
    if (a === 'attack') {
      const dk = this.kit === 'darkknight';
      const staffHealer = this.kit === 'healer' && this.inv.stats.staff;
      if (this.mino) return { key: '', icon: ICON_LABRYS, name: 'Axe Strike', cd: this.attackEvery,
        desc: 'Swing your two-handed axe towards the cursor. Hits up to 3 monsters next to you; the damage is split randomly between them.' };
      const name = this.kit === 'warrior' || dk ? (this.inv.stats.weapon.fists ? 'Punch' : 'Sword Strike') : this.kit === 'hunter' ? 'Shoot' : this.kit === 'healer' ? (staffHealer ? 'Staff Strike' : 'Mace Strike') : 'Magic Bolt';
      const icon = this.kit === 'warrior' || dk ? ic.icon_sword : this.kit === 'hunter' ? ICONS2.bow : this.kit === 'healer' ? (staffHealer ? ICONS.staff : ic.icon_bash) : ICONS.staff;
      const desc = this.kit === 'healer' ? 'Strike with your mace or staff towards the cursor (blunt damage). Hits up to 3 monsters next to you; the damage is split randomly between them.'
        : this.kit === 'warrior' || dk ? 'Swing your weapon towards the cursor. Hits up to 3 monsters next to you; the damage is split randomly between them.'
        : this.kit === 'hunter' ? 'Shoot an arrow towards the cursor (1 arrow). Aims at the monster closest to the cursor line.'
          : 'Cast a magic bolt towards the cursor (you stand still while casting). Aims at the monster closest to the cursor line. No ammo needed.';
      return { key: '', icon, name, desc, cd: this.attackEvery, ...(this.magic ? { mana: BALANCE.magicBolt.mana } : {}) };
    }
    if (a === 'parry') return { key: '', icon: ic.icon_bash, name: 'Parry', desc: `Passive: you block an enemy attack with your sword (also arrows, not magic). Chance ${this.parryPct}% (30% + 3% per 10 Dexterity). Once every ${PARRY_CD} s.`, cd: PARRY_CD };
    if (a === 'mount') return { key: '', icon: ICON_HORSE, name: 'Mount', desc: `Get in the saddle or dismount (G). ${Math.round(BALANCE.mount.speed * 100)}% faster on horseback, from level ${BALANCE.mount.level}. No riding indoors, underground or in water.` };
    if (a === 'dash' && this.mounted) { const C = BALANCE.mount.canter; return { key: '', icon: ICON_HORSE, name: 'Gallop', cd: C.cooldown, desc: `Spur your mount: ${Math.round(C.speed * 100)}% riding speed for ${C.time} s, once every ${C.cooldown} s.` }; }
    if (a === 'dash' && this.kit === 'wizard') return { key: '', icon: ICONS.dash, hud: 'charge', name: 'Teleport', desc: `Middle mouse button: blink ${(teleportDist(this.inv.stats.attrs.ene) / 32).toFixed(1)} tiles in a flash of light (+2% per 10 Intelligence from 20). Interrupts casting. You take no damage for a moment.`, cd: BALANCE.teleport.cooldown };
    if (a === 'dash' && this.kit === 'darkknight') return { key: '', icon: ICONS.dash, hud: 'charge', name: 'Dark Teleport', desc: `Middle mouse button: step ${(teleportDist(this.inv.stats.attrs.ene) / 32).toFixed(1)} tiles through the shadows. Interrupts casting. You take no damage for a moment.`, cd: BALANCE.teleport.cooldown };
    if (a === 'dash' && this.mino) return { key: '', icon: ICON_CHARGE, name: 'Charge', cd: BALANCE.charge.cooldown,
      desc: `Middle mouse button: lower your horns and charge up to ${BALANCE.charge.dist / 32} tiles. The first monster in your way takes full damage and is knocked down for ${BALANCE.charge.stun} s. You take no damage while running.` };
    if (a === 'dash' && this.giant) return { key: '', icon: ICON_STOMP, name: 'Stomp', cd: BALANCE.stomp.cooldown,
      desc: `Middle mouse button: stomp the ground with all your weight. Every enemy within ${BALANCE.stomp.radius / 32} tiles is thrown ${BALANCE.stomp.push / 32} tile back.` };
    if (a === 'dash' && this.kit === 'warrior') return { key: '', icon: ICONS.dash, hud: 'charge', name: 'Roll', desc: `Middle mouse button: roll ${(BALANCE.roll.dist / 32).toFixed(1)} tiles. You take no damage while rolling. Parry stays passive.`, cd: BALANCE.roll.cooldown };
    if (a === 'dash') return { key: '', icon: ICONS.dash, hud: 'charge', name: 'Dash', desc: 'Middle mouse button: dash 2 tiles. You take no damage for a moment.', cd: DASH_CD };
    if (a === 'sit') return { key: '', icon: ICON_SIT, name: 'Sit', desc: 'Rest: +100 health per minute. You stand up when you move, attack or get hit.' };
    if (a === 'pot:hp') return { key: '', icon: ic.icon_hp, hud: 'potion_hp', name: 'Health Potion', desc: 'Restores 15% health. Dropped by monsters.', count: this.inv.inv.hpPot };
    if (a === 'pot:mp') return { key: '', icon: ic.icon_mp, hud: 'potion_sp', name: 'Mana Potion', desc: 'Restores 15% mana. Dropped by monsters.', count: this.inv.inv.mpPot };
    const s = this.skills.find((x) => x.id === a);
    if (!s) return null;
    const icon = skillIcon(s.id, ic);
    const hud = s.id === 'power' ? 'slash' : s.id === 'knockdown' ? 'shield_bash' : undefined;
    return { key: '', icon, hud, name: s.name, desc: s.desc, mana: s.mana, cd: this.more.cooldown(s) };
  }

  /** stan akcji na tacy: [pozostałe odnowienie, pełny czas, liczba, wyszarzenie] */
  actionState(a: ActionId): [number, number, number | undefined, boolean] {
    const [left, cd] = this.cooldownOf(a);
    if (a === 'pot:hp') return [left, cd, this.inv.inv.hpPot, this.inv.inv.hpPot <= 0 || this.dead];
    if (a === 'pot:mp') return [left, cd, this.inv.inv.mpPot, this.inv.inv.mpPot <= 0 || this.dead];
    if (a === 'attack') {
      const bow = this.kit === 'hunter' && this.ranged;
      return [left, cd, bow ? this.arrows : undefined, this.dead || (bow && this.arrows <= 0) || (this.magic && this.mana < BALANCE.magicBolt.mana)];
    }
    const s = this.skills.find((x) => x.id === a);
    return [left, cd, undefined, this.dead || !this.known(a) || (!!s && this.mana < s.mana)];
  }

  heroPos(): Vec {
    const C = this.d.world.size;
    return [this.d.world.cx * C + this.d.hero.u, this.d.world.cy * C + this.d.hero.v];
  }

  private mob(): Mob | null {
    const m = this.target != null ? this.d.mobs.mobs.get(this.target) : undefined;
    return m && m.state !== 'dead' ? m : null;
  }

  /** zasięg ataku: wręcz albo łuk (zależny od Zręczności) */
  /** łowca strzela tylko z łukiem, czarodziej rzuca pociski tylko z laską; bez nich walczą wręcz */
  get ranged() { return (this.kit === 'hunter' && this.inv.stats.bow) || this.magic; }
  /** łowca z łukiem: strzela tylko stojąc – na czas strzału zatrzymuje się */
  get bowShot() { return this.kit === 'hunter' && this.ranged; }
  /** czarodziej z laską: pocisk magii bez amunicji */
  get magic() { return this.kit === 'wizard' && this.inv.stats.staff; }
  get range() { return this.magic ? staffRange(this.inv.stats.attrs.ene) : this.ranged ? bowRange(this.inv.stats.attrs.dex) * (this.onWall ? BALANCE.wallBowRange : 1) : this.meleeRange; }

  // ---------------------------------------------------------------- mury jako przeszkoda dla strzał i czarów (src/logic/townwall.ts)
  /** wysokość, na której stoi bohater (na pomoście nad bramą – wysokość pomostu) */
  private get heroH() { const h = this.d.hero, C = this.d.world.size; return h.upper && this.d.world.grid.inGateZone(h.u, h.v, true) ? WALL.top : this.d.world.heightGlobal(this.d.world.cx * C + h.u, this.d.world.cy * C + h.v); }
  /** bohater stoi na murze Stilden: łuk i kusza niosą dalej, strzela ponad murem */
  get onWall() { return onTownWall(this.heroPos(), this.heroH); }
  /** bohater strzela ponad murami (stoi na murze albo leci balonem) */
  get above() { return !!this.d.hero.flying || this.onWall; }
  /** część drogi a→b do pierwszego muru (w podziemiach – do ściany); null – droga wolna */
  private stopAt(a: Vec, b: Vec): number | null {
    const W = this.d.world;
    if (!W.inDungeon) return W.inInterior ? null : wallHit(a, b);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 4);
    for (let i = 1; i <= n; i++) if (!W.sightGlobal(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return (i - 1) / n;
    return null;
  }
  /** czy z punktu a da się trafić w b: mur i ściana zasłaniają (ponad murem strzela tylko bohater na murze albo w balonie) */
  clear(a: Vec, b: Vec): boolean { return this.above || this.stopAt(a, b) === null; }
  /** zasięg ciosu wręcz wg broni (krótki miecz 1 kafel, długi 2, …) */
  get meleeRange() { return meleeReach(this.inv.stats.weapon); }

  /** usiądź / wstań */
  toggleSit() { if (this.sitting) this.stand(); else this.sit(); }

  sit() {
    if (this.dead || this.dash || this.charge || this.spin || this.sitting || this.more.busy) return;
    this.more.reveal();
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
    const i = this.skills.findIndex((x) => x.id === 'shield'), s = this.skills[i];
    if (this.mana < s.mana) { this.d.hud.float('Not enough mana', '#8ab0ff'); return false; }
    this.mana -= s.mana;
    this.cds[i] = s.cd;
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

  /** w siodle; pozostała przerwa kłusa (s) */
  mounted = false;
  gallopCd = 0;
  /** z siodła walczy tylko, kto zna „Mounted Combat” */
  saddleBlock(): boolean {
    if (!this.mounted || rankOf(this.tree.ranks, 'horseman') > 0) return false;
    this.d.hud.float(this.canRideFight ? 'Learn Mounted Combat to fight from the saddle (N), or dismount (G)' : 'You have to dismount to fight (G)', '#c8bca4');
    return true;
  }
  private get canRideFight() { return treeOf(this.cls, this.race).some((n) => n.id === 'horseman'); }

  /** w łodzi 1–2-osobowej (wiosłowej) – bez ataków i umiejętności */
  boating = false;

  /** komunikat przy próbie walki w wodzie albo w łodzi */
  private swimBlock(): boolean {
    if (this.boating) { this.d.hud.float("You can't fight from a rowboat", '#9ad0ff'); return true; }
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
  }

  /** testy: potwór atakowany automatycznie (hak attack(id)) – w grze ataki są tylko na kliknięcie */
  autoTarget: number | null = null;

  /** mikstura zdrowia albo many */
  drink(kind: 'hp' | 'mp') {
    if (this.dead || this.potCd > 0) return;
    if (this.more.comboing) { this.d.hud.float('Not during Beautiful Combo', '#c8bca4'); return; }
    const n = this.inv.drink(kind);
    if (!n) { this.d.hud.float('No potions', '#c8bca4'); return; }
    this.potCd = 1;
    sfx.play('potion');
    if (kind === 'hp') { this.hp = Math.min(this.hpMax, this.hp + n); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `+${n}`, '#8ae07a'); }
    else { this.mana = Math.min(this.manaMax, this.mana + n); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `+${n}`, '#8ab0ff'); }
  }

  private setAtk(t: number) { this.atkCd = t; this.atkMax = Math.max(t, 0.01); }

  /** kółko przy kursorze: postęp rzucania czaru (do wystrzału / aktywacji) albo odnowienia zwykłego ciosu, 0–1; null – gotowe */
  readiness(): { kind: 'cast' | 'cooldown'; p: number } | null {
    const c = this.cast;
    if (c && !c.released && !c.activated) {
      const end = c.off + (c.sp.projectile?.spawn ?? c.sp.shield?.activate.t ?? 1);
      if (end > 0.25) return { kind: 'cast', p: Math.min(1, c.t / end) };
    }
    const ch = this.more.progress;
    if (ch !== null) return { kind: 'cast', p: ch };
    if (this.atkCd > 0) return { kind: 'cooldown', p: 1 - this.atkCd / this.atkMax };
    return null;
  }

  /** odnowienie akcji (s) i pełny czas – do tacy */
  cooldownOf(a: ActionId): [number, number] {
    if (a === 'attack') return [this.atkCd, this.attackEvery];
    if (a === 'dash' && this.mounted) return [this.gallopCd, BALANCE.mount.canter.cooldown];
    if (a === 'dash') return [this.dashCd, this.kit === 'wizard' || this.kit === 'darkknight' ? BALANCE.teleport.cooldown : this.mino ? BALANCE.charge.cooldown : this.giant ? BALANCE.stomp.cooldown : this.kit === 'warrior' ? BALANCE.roll.cooldown : DASH_CD];
    if (a === 'parry') return [this.parryCd, PARRY_CD];
    if (a === 'pot:hp' || a === 'pot:mp') return [this.potCd, 1];
    const i = this.skills.findIndex((s) => s.id === a);
    return i >= 0 ? [this.cds[i], this.more.cooldown(this.skills[i])] : [0, 0];
  }

  /** przeciwnik kliknięty okrągłym kursorem (AIMED) – czar trafia w niego, a nie w najbliższego linii kursora */
  chosen: number | null = null;
  private inReach(m: Mob, range: number) {
    const p = this.heroPos();
    return m.state !== 'dead' && !m.dormant && Math.hypot(m.pos[0] - p[0], m.pos[1] - p[1]) <= range + 8 && this.clear(p, m.pos);
  }
  /** czy czar z celem dosięgnie potwora */
  canReach(id: SkillId, m: Mob): boolean {
    const S = BALANCE.skills;
    return this.inReach(m, id === 'firebolt' ? fireboltRange(this.inv.stats.attrs.ene) : id === 'slow' ? S.slow.range : id === 'chainlight' ? S.chainlight.range
      : id === 'implosion' ? S.implosion.range : id === 'curse' ? S.curse.range : this.range);
  }

  /** reset drzewka (Dagastus) */
  forget(st: SkillState) {
    this.tree.ranks = st.ranks; this.tree.points = st.points;
    this.more.reveal(); this.more.waterWalk = false;
    this.hp = Math.min(this.hp, this.hpMax); this.mana = Math.min(this.mana, this.manaMax);
  }

  /** potwór wskazany kursorem: wręcz – najbliższy w łuku przed postacią; z dystansu – najbliższy linii kursora w stożku */
  aimMob(aim: Vec, melee: boolean, reach?: number): Mob | null {
    const chosen = !melee && this.chosen !== null ? this.d.mobs.mobs.get(this.chosen) : undefined;
    if (chosen && this.inReach(chosen, reach ?? this.range)) return chosen;
    const p = this.heroPos(), ax = aim[0] - p[0], ay = aim[1] - p[1], al = Math.hypot(ax, ay) || 1;
    const range = reach ?? (melee ? this.meleeRange + 10 : this.range);
    let best: Mob | null = null, bs = 1e9;
    for (const m of this.d.mobs.alive()) {
      const dx = m.pos[0] - p[0], dy = m.pos[1] - p[1], d = Math.hypot(dx, dy);
      if (d > range + 8 || !this.clear(p, m.pos)) continue;
      const ang = d < 1 ? 0 : Math.acos(Math.max(-1, Math.min(1, (dx * ax + dy * ay) / (d * al))));
      if (melee) {
        if (ang > MELEE_ARC && d > 14) continue;
        if (d < bs) { bs = d; best = m; }
      } else {
        if (ang > AIM_CONE) continue;
        const sc = ang * 100 + d * 0.05;
        if (sc < bs) { bs = sc; best = m; }
      }
    }
    return best;
  }

  faceAim(aim: Vec) {
    const C = this.d.world.size;
    this.d.hero.faceTo(aim[0] - this.d.world.cx * C, aim[1] - this.d.world.cy * C);
  }

  /** akcja z przycisku myszy albo tacy, wycelowana w punkt aim (globalne teksele świata); unik i broń obsługuje gra */
  perform(a: ActionId, aim: Vec) {
    if (this.dead) return;
    if (a === 'pot:hp' || a === 'pot:mp') { this.drink(a === 'pot:hp' ? 'hp' : 'mp'); return; }
    if (a === 'sit') { if (!this.swimBlock()) this.toggleSit(); return; }
    if (a === 'dash' || a === 'mount' || a.startsWith('item:')) return;
    if (a === 'parry') { this.d.hud.float(this.parryCd > 0 ? `Parry ready in ${Math.ceil(this.parryCd)} s` : 'Parry is automatic', '#c8bca4'); return; }
    if (this.swimBlock() || this.sitBlock() || this.d.hero.jumping) return;
    if (this.d.world.indoors) { this.d.hud.float("You can't fight indoors", '#c8bca4'); return; }
    if (a === 'attack') this.basicAttack(aim);
    else this.castSkill(a as SkillId, aim);
  }

  /** zwykły atak w stronę kursora: cios wręcz w łuku albo strzał / pocisk magii z pomocą celowania */
  private basicAttack(aim: Vec) {
    if (this.saddleBlock()) return;
    if (this.atkCd > 0 || this.cast || this.charge || this.spin || this.more.busy) return;
    const ranged = this.ranged;
    if (this.magic && this.mana < BALANCE.magicBolt.mana) { this.d.hud.float('Not enough mana', '#8ab0ff'); this.setAtk(0.5); return; }
    if (ranged && !this.magic && this.arrows <= 0) { this.d.hud.float('No arrows', '#ffb08a'); this.setAtk(0.5); return; }
    this.more.reveal();
    const dmg = this.roll();
    if (this.magic) this.mana -= BALANCE.magicBolt.mana;
    if (this.magic && this.d.spells?.ready) { this.startCast('magic_bolt', aim, dmg); this.setAtk(this.attackEvery); return; }
    this.faceAim(aim);
    this.d.hero.attack(!ranged, this.bowShot);
    this.setAtk(this.attackEvery);
    if (ranged) { this.fire(aim, dmg, false, 0, this.magic ? 'magic' : 'arrow'); return; }
    if (!this.cleave(aim, dmg)) sfx.play('swing');      // zamach w powietrze
  }

  /** odstęp zwykłych ataków: łuk i broń ręczna ze Zwinności, pocisk magii – stały */
  get attackEvery() { const a = this.inv.stats.attrs, t = this.magic ? boltInterval(a.dex) : attackInterval(a.agi); return this.raging ? t / (1 + BALANCE.races.orcRage.speed) : t; }

  /** umiejętność klasy w stronę kursora (Tarcza magii – na siebie) */
  private castSkill(id: SkillId, aim: Vec) {
    const idx = this.skills.findIndex((s) => s.id === id);
    if (idx < 0 || this.saddleBlock()) return;
    const s = this.skills[idx];
    if (!this.known(id)) { this.d.hud.float(`Learn ${s.name} first (skill tree, N)`, '#c8bca4'); return; }
    if (this.more.toggleOff(id)) return;
    if (this.cds[idx] > 0 || this.cast || this.charge || this.spin || this.more.busy) return;
    if (this.mana < s.mana) { this.d.hud.float('Not enough mana', '#8ab0ff'); return; }
    if (this.kit === 'wizard' && id !== 'shield' && !this.magic) { this.d.hud.float('Equip a staff', '#ffb08a'); return; }
    if (this.kit === 'hunter' && id !== 'camouflage' && !this.ranged) { this.d.hud.float('Equip a bow', '#ffb08a'); return; }
    this.more.reveal();                                            // każda inna umiejętność zdradza ukrytego łowcę
    this.stand();
    const started = this.more.use(s, aim);
    if (started !== undefined) {
      if (!started) return;
      this.mana -= s.mana;
      // umiejętności ciągłe odnawiają się dopiero po zakończeniu
      if (id !== 'flurry' && id !== 'camouflage') this.cds[idx] = this.more.cooldown(s);
      this.setAtk(Math.min(PLAYER_ATTACK_EVERY, this.attackEvery));
      return;
    }
    if (id === 'rotatoro' || id === 'whirl') {
      this.mana -= s.mana; this.cds[idx] = s.cd; this.setAtk(PLAYER_ATTACK_EVERY);
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 78, s.name + '!', '#fff1c4');
      this.spin = { t: 0, hits: 0, dir: Math.max(0, DIRS8.indexOf(this.d.hero.dir as (typeof DIRS8)[number])) };
      this.d.hero.path = [];
      sfx.play('skill');
      return;
    }
    if (id === 'shield' && this.d.spells?.ready) {
      this.mana -= s.mana; this.cds[idx] = s.cd;
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 78, s.name + '!', '#9ad0ff');
      this.startCast('magic_shield', this.heroPos(), 0);
      return;
    }
    if (id === 'shield') { this.castShield(); return; }
    if (id === 'heal' || id === 'bless') {
      this.mana -= s.mana; this.cds[idx] = s.cd; this.setAtk(PLAYER_ATTACK_EVERY);
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 78, s.name + '!', '#c8f0a0');
      if (id === 'heal') this.castHeal(aim);
      else {
        this.blessT = BALANCE.bless.time; this.blessGift = 0;
        this.d.hero.attack(); this.d.hero.glow();
        this.d.effects.ring(0xffd84a);
        sfx.play('skill');
      }
      return;
    }
    if ((id === 'firebolt' || id === 'quake') && !this.magic) { this.d.hud.float('Equip a staff', '#ffb08a'); return; }
    if (id === 'quake') {
      this.mana -= s.mana; this.cds[idx] = s.cd; this.setAtk(PLAYER_ATTACK_EVERY);
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 78, s.name + '…', '#d8b878');
      if (this.d.spells?.ready) this.startCast('earthquake', this.heroPos(), 0); else this.quake();
      return;
    }
    if (id === 'firebolt' && this.d.spells?.ready) {
      this.mana -= s.mana; this.cds[idx] = s.cd;
      this.setAtk(PLAYER_ATTACK_EVERY);
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 78, s.name + '…', '#ffb060');
      this.startCast('firebolt', aim, this.fireboltHit());
      return;
    }
    if (this.kit === 'hunter' && !this.ranged) { this.d.hud.float('Equip a bow', '#ffb08a'); return; }
    if (this.kit === 'wizard' && !this.magic) { this.d.hud.float('Equip a staff', '#ffb08a'); return; }
    if (this.kit === 'hunter' && this.arrows < (id === 'double' ? 2 : 1)) { this.d.hud.float('No arrows', '#ffb08a'); return; }
    const roll = () => Math.round(this.roll() * (id === 'power' ? this.rankMul('power', BALANCE.skills.power.rank) : id === 'double' ? this.rankMul('double', BALANCE.skills.double.rank) : 1));
    const hero = this.d.hero;
    this.mana -= s.mana;
    this.cds[idx] = s.cd;
    this.faceAim(aim);
    hero.attack(false, this.bowShot);
    this.setAtk(PLAYER_ATTACK_EVERY);
    this.d.floaters.add(hero.sx, hero.sy - 78, s.name + '!', '#fff1c4');
    sfx.play('skill');
    hero.glow();
    if (id === 'power' || id === 'knockdown') {
      // Silny cios rozkłada się jak zwykły cios; Powalenie trafia jeden cel
      if (id === 'power') { if (!this.cleave(aim, roll() * 2)) sfx.play('swing'); }
      else {
        const m = this.aimMob(aim, true);
        if (m) this.hit(m, roll(), { stun: true, melee: true, type: this.meleeType });
        else sfx.play('swing');
      }
    } else if (id === 'double') { this.fire(aim, roll(), false); this.fire(aim, roll(), false, 0.12); }
    else if (id === 'push') this.fire(aim, roll(), true);
    else if (id === 'firebolt') this.fire(aim, this.fireboltHit(), false, 0, 'fire');
  }

  private fireboltHit() { return Math.round(fireboltDamage(this.inv.stats.attrs.ene) * this.rankMul('firebolt', BALANCE.skills.firebolt.rank)); }

  // ---------------------------------------------------------------- czary z paczki (oś czasu spells.json)
  /** rozpoczęcie czaru: czarodziej stoi w miejscu do końca animacji; firebolt ładuje się BALANCE.firebolt.castTime s */
  private startCast(id: SpellId, aim: Vec, dmg: number) {
    const fx = this.d.spells!, sp = id === 'earthquake' ? QUAKE_DEF : fx.meta!.spells[id];
    this.stand();
    this.faceAim(aim);
    // Firebolt nie namierza – spada tam, gdzie na koniec rzucania jest kursor (gracz celuje)
    const m = id === 'magic_shield' || id === 'earthquake' || id === 'firebolt' ? null : this.aimMob(aim, false);
    // firebolt: oś czasu paczki zaczyna się BALANCE.firebolt.castTime − wystrzał później (ładowanie w pozie zamachu)
    const off = id === 'firebolt' && sp.projectile ? Math.max(0, BAL_FB.castTime - sp.projectile.spawn) : 0;
    const ch = sp.charge_fx;
    const charge = ch ? fx.sprite(1e9 - 3) : null;
    // Zręczność skraca rzucanie: cała oś czasu biegnie szybciej (czas do wystrzału / aktywacji / uderzenia)
    const base = off + (sp.projectile?.spawn ?? sp.shield?.activate.t ?? sp.quake?.t ?? 1);
    const dex = this.inv.stats.attrs.dex;
    const k = base / (id === 'firebolt' ? fireboltCast(dex) : castTime(id === 'earthquake' ? BALANCE.quake.castTime : base, dex));
    this.cast = { id, sp, t: 0, off, aim, target: m ? m.id : null, dmg, released: false, sound: false, activated: false, charge, chargeFrames: ch ? fx.frames(ch.sheet, 24, 24) : [], k };
    if (id === 'magic_shield') this.shieldAnim = { kind: 'form', t: 0 };
    this.d.hero.path = [];
    this.updateCast(0);
  }

  /** przerwanie czaru (śmierć, teleport) */
  cancelCast() {
    this.more.interrupt();
    const c = this.cast;
    if (!c) return;
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 70, 'interrupted', '#c8bca4');
    c.charge?.destroy();
    this.cast = null;
    this.d.hero.castFrame = null;
    this.d.hero.rooted = false;
    if (this.shieldAnim?.kind === 'form') this.shieldAnim = null;
  }

  get casting() { return !!this.cast || this.more.casting; }

  /** kula laski względem stóp dla bieżącego kierunku i klatki paczki */
  private tip(frame: number): Vec {
    const sh = this.d.hero.sheet as { tips?: Record<string, [number, number]> | null; markY?: number }, tips = sh.tips;
    return tips?.[`${this.d.hero.dir}_${frame}`] ?? [8, sh.markY ? sh.markY + 12 : -56];
  }

  private updateCast(dt: number) {
    const c = this.cast;
    if (!c) return;
    const hero = this.d.hero, sp = c.sp;
    c.t += dt * c.k;
    const tl = c.t - c.off;                          // czas osi paczki (ujemny – ładowanie firebolta)
    const f = tl < 0 ? 6 : casterFrameAt(sp, tl);
    hero.castFrame = f === 'idle' ? null : FRAME_NAME[f] ?? null;
    hero.rooted = f !== 'idle';
    const tm = c.target != null ? this.d.mobs.mobs.get(c.target) : undefined;
    if (tm && tm.state !== 'dead') this.faceAim(tm.pos); else if (c.id !== 'magic_shield' && c.id !== 'earthquake') this.faceAim(c.aim);
    if (!c.sound && tl >= 0 && c.id !== 'earthquake') { c.sound = true; if (!sfx.sample(c.id, 1, 0, true)) sfx.play(c.id === 'firebolt' ? 'fire' : c.id === 'magic_shield' ? 'mshield' : 'magic'); }
    // Firebolt: punkt celowania podąża za kursorem przez całe rzucanie (w zasięgu Firebolta)
    if (c.id === 'firebolt' && this.d.aim) c.aim = this.clampAim(this.d.aim(), fireboltRange(this.inv.stats.attrs.ene));
    // poświata ładowania na krysztale laski
    const ch = sp.charge_fx;
    if (c.charge && ch) {
      const end = c.off + ch.end;
      c.charge.visible = c.t < end + 0.05 && f !== 'idle' && c.chargeFrames.length > 0;
      if (c.charge.visible) {
        const p = Math.min(1, c.t / Math.max(0.01, end)), k = Math.min(ch.frames - 1, Math.floor(p * ch.frames));
        // długie ładowanie firebolta: po pełnym wzroście ostatnie klatki migoczą
        c.charge.texture = c.chargeFrames[p >= 1 || (c.off && k >= ch.frames - 1) ? ch.frames - 2 + (Math.floor(c.t * 12) & 1) : k];
        const [tx, ty] = this.tip(typeof f === 'number' ? f : 6);
        c.charge.position.set(Math.round(hero.sx + tx), Math.round(hero.sy + ty));
        c.charge.zIndex = hero.view.zIndex + 1;
      }
    }
    // wystrzał pocisku z kryształu laski
    const pj = sp.projectile;
    if (pj && !c.released && tl >= pj.spawn) {
      c.released = true;
      c.charge?.destroy(); c.charge = null;
      this.spellShot(c, pj.spawn_frame);
    }
    // tarcza: aktywacja przy uderzeniu laską w ziemię
    const sh = sp.shield;
    if (sh && !c.activated && tl >= sh.activate.t) {
      c.activated = true;
      c.charge?.destroy(); c.charge = null;
      this.shieldT = MAGIC_SHIELD_TIME;
      this.shieldAnim = { kind: 'activate', t: 0 };
    }
    // trzęsienie ziemi: uderzenie laską w ziemię
    if (sp.quake && !c.activated && tl >= sp.quake.t) { c.activated = true; c.charge?.destroy(); c.charge = null; this.quake(); }
    if (tl >= casterEnd(sp) && (!pj || c.released) && ((!sh && !sp.quake) || c.activated)) { c.charge?.destroy(); this.cast = null; hero.castFrame = null; hero.rooted = false; }
  }

  /** punkt celowania ograniczony do zasięgu (wzdłuż kierunku od bohatera) */
  clampAim(a: Vec, range: number): Vec {
    const p = this.heroPos(), dx = a[0] - p[0], dy = a[1] - p[1], d = Math.hypot(dx, dy);
    const to: Vec = d <= range ? [a[0], a[1]] : [p[0] + (dx / d) * range, p[1] + (dy / d) * range];
    // czar rzucony w mur spada tuż przed nim
    const k = this.above ? null : this.stopAt(p, to);
    if (k === null) return to;
    const l = Math.min(d, range), q = Math.max(0, k - 8 / Math.max(8, l));
    return [p[0] + (to[0] - p[0]) * q, p[1] + (to[1] - p[1]) * q];
  }

  /** Trzęsienie ziemi: obrażenia od ziemi wszystkim potworom w promieniu, małe przewrócone na 2 s, wstrząs i fala kurzu */
  private quake() {
    const Q = BALANCE.quake, p = this.heroPos(), hero = this.d.hero;
    sfx.play('quake');
    this.d.shake?.(0.6, 3);
    this.quakeFx = { t: 0, x: hero.sx, y: hero.sy, r: Q.radius };
    for (const m of [...this.d.mobs.alive()]) {
      if (Math.hypot(m.pos[0] - p[0], m.pos[1] - p[1]) > Q.radius || !this.clear(p, m.pos)) continue;
      if (isSmall(m.kind) && m.state !== 'dead') {
        m.stun = Math.max(m.stun, Q.stun);
        const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
        this.d.floaters.add(x, y - 56, 'knocked down!', '#b0b0ff');
      }
      this.hit(m, Q.dmg + this.extra('quake') * BALANCE.skills.quake.rank, { type: 'earth', quiet: true });
    }
  }
  /** fala trzęsienia: pękające pierścienie kurzu i odłamki wokół bohatera */
  private quakeFx: { t: number; x: number; y: number; r: number } | null = null;
  private quakeG: Graphics | null = null;
  private drawQuake(dt: number) {
    const q = this.quakeFx;
    if (!q) { if (this.quakeG) this.quakeG.visible = false; return; }
    if (!this.quakeG) { this.quakeG = new Graphics(); this.d.layer.addChild(this.quakeG); }
    q.t += dt;
    const g = this.quakeG.clear(), T = 0.7, k = Math.min(1, q.t / T), R = q.r;
    g.visible = true;
    g.zIndex = this.d.hero.view.zIndex - 2;
    const cx = Math.round(this.d.hero.sx), cy = Math.round(this.d.hero.sy);
    for (const [f, col] of [[1, 0xc8a878], [0.65, 0x8a6a48], [0.35, 0xe8d0a0]] as [number, number][]) {
      const rx = R * k * f + 6, ry = rx * 0.5;
      for (let a = 0; a < 96; a++) {
        if ((a + Math.floor(q.t * 30)) % 5 === 0) continue;                // przerywana linia – pęknięcia
        const an = (a / 96) * Math.PI * 2;
        g.rect(Math.round(cx + Math.cos(an) * rx), Math.round(cy + Math.sin(an) * ry), 2, 1).fill({ color: col, alpha: 0.9 * (1 - k) });
      }
    }
    for (let i = 0; i < 18; i++) {                                         // odłamki skał podrzucane przez wstrząs
      const an = i * 2.4, r = R * 0.9 * ((i * 37) % 10) / 10, h = Math.sin(Math.min(1, q.t / 0.5) * Math.PI) * (6 + (i % 4) * 3);
      g.rect(Math.round(cx + Math.cos(an) * r), Math.round(cy + Math.sin(an) * r * 0.5 - h), 2, 2).fill({ color: 0x6a5a48, alpha: 1 - k });
    }
    if (q.t >= T) this.quakeFx = null;
  }

  /** pasek postępu rzucania pod postacią i czerwony krąg z obracającymi się runami pod celem czaru */
  private drawCastUi() {
    const c = this.cast, hero = this.d.hero;
    // pasek: do wystrzału / aktywacji
    const end = c ? c.off + (c.sp.projectile?.spawn ?? c.sp.shield?.activate.t ?? 1) : 0;
    const showBar = !!c && !c.released && !c.activated && end > 0.25;
    if (showBar || this.castBar) {
      if (!this.castBar) { this.castBar = new Graphics(); this.d.layer.addChild(this.castBar); }
      const g = this.castBar.clear();
      g.visible = showBar;
      if (showBar) {
        const p = Math.min(1, c!.t / end), W = 36, x = Math.round(hero.sx - W / 2), y = Math.round(hero.sy + 6);
        const col = c!.id === 'firebolt' ? 0xff8a3a : c!.id === 'magic_shield' ? 0x7ab4ff : 0xa88aff;
        g.rect(x - 1, y - 1, W + 2, 6).fill({ color: 0x0c0a10, alpha: 0.85 });
        g.rect(x, y, Math.round(W * p), 4).fill(col);
        g.rect(x, y, Math.round(W * p), 1).fill({ color: 0xffffff, alpha: 0.45 });
        g.zIndex = 1e9 - 1;
      }
    }
    // krąg run pod celem: w czasie rzucania i lotu pocisku; Firebolt – w punkcie celowania (kursor) i upadku
    let pt: Vec | null = null, z = 0, rx = 16;
    if (c && c.id === 'firebolt') pt = c.aim;
    else {
      const sky = this.shots.find((sh) => sh.sky != null);
      if (sky) pt = sky.pos;
    }
    if (!pt) {
      let tid: number | null = c && c.id !== 'magic_shield' && c.id !== 'earthquake' ? c.target : null;
      if (tid == null) for (const sh of this.shots) if (sh.spr && sh.target != null) { tid = sh.target; break; }
      const m = tid != null ? this.d.mobs.mobs.get(tid) : undefined;
      if (m && m.state !== 'dead') { pt = m.pos; rx = m.kind === 'wolf' ? 20 : 16; const v = this.d.mobs.view(m.id); z = v ? v.c.zIndex - 1 : 0; }
    }
    const show = !!pt;
    if (!show && !this.markG) return;
    if (!this.markG) { this.markG = new Graphics(); this.d.layer.addChild(this.markG); }
    const g = this.markG.clear();
    g.visible = show;
    if (!show) return;
    const [x, y] = this.d.world.toScreenGlobal(pt![0], pt![1]);
    const t = performance.now() / 1000, ry = Math.round(rx * 0.42);
    if (!z) { const C = this.d.world.size; z = Math.round(depthOf(pt![0] - this.d.world.cx * C, pt![1] - this.d.world.cy * C)) * 10 + 4; }   // na ziemi, pod postaciami
    const cx = Math.round(x), cy = Math.round(y);
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      g.rect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1).fill({ color: 0xe8322a, alpha: 0.9 });
      if (k % 2) g.rect(Math.round(cx + Math.cos(a) * (rx - 4)), Math.round(cy + Math.sin(a) * (ry - 2)), 1, 1).fill({ color: 0x9a1a14, alpha: 0.7 });
    }
    // runy: 6 znaków krąży między okręgami, migoczą
    for (let k = 0; k < 6; k++) {
      const a = t * 1.6 + (k * Math.PI) / 3, rx2 = rx - 2, ry2 = ry - 1;
      const px = Math.round(cx + Math.cos(a) * rx2), py = Math.round(cy + Math.sin(a) * ry2);
      const on = (Math.floor(t * 8) + k) % 3 !== 0;
      g.rect(px - 1, py, 3, 1).fill({ color: on ? 0xff8a6a : 0xc8281e, alpha: 0.95 });
      g.rect(px, py - 1, 1, 3).fill({ color: on ? 0xffd0b0 : 0xe8322a, alpha: 0.95 });
    }
    g.ellipse(cx, cy, rx, ry).fill({ color: 0xe8322a, alpha: 0.12 + 0.06 * Math.sin(t * 6) });
    g.zIndex = z;
  }

  /** pocisk czaru (sprite z paczki): stały czas lotu do celu – wybuch trafia w akcent dźwięku */
  private spellShot(c: Cast, frame: number) {
    const sp = c.sp, pj = sp.projectile!, im = sp.impact!, fx = this.d.spells!;
    const tm = c.target != null ? this.d.mobs.mobs.get(c.target) : undefined;
    const m = tm && tm.state !== 'dead' ? tm : this.aimMob(c.aim, false);
    const p = this.heroPos(), dx = c.aim[0] - p[0], dy = c.aim[1] - p[1], l = Math.hypot(dx, dy) || 1;
    const kind = c.id === 'firebolt' ? 'fire' : 'magic';
    const g = new Graphics(); g.visible = false;
    this.d.layer.addChild(g);
    const spr = fx.sprite(1e9 - 2);
    const [tx, ty] = this.tip(frame);
    if (c.id === 'firebolt') {
      // kula ognia spada z nieba na cel (albo w punkt celowania), wybuch w akcencie dźwięku
      const at: Vec = [c.aim[0], c.aim[1]];
      this.shots.push({
        pos: at, from: [at[0], at[1]], h0: 0, target: null, dir: [0, 1], left: 1, dmg: c.dmg, push: false, delay: 0, g, kind,
        spr, sheet: pj.sheet, fps: pj.fps, age: 0, sky: pj.flight, off0: [-60, -260], off1: [im.target_offset[0], im.target_offset[1]],
        impact: { sheet: im.sheet, frames: im.frames, fps: im.fps, cell: im.cell, off: im.target_offset },
      });
      return;
    }
    this.shots.push({
      pos: [p[0], p[1]], from: [p[0], p[1]], h0: this.d.world.heightGlobal(p[0], p[1]), target: m ? m.id : null, dir: [dx / l, dy / l],
      over: this.above, left: this.range + 24, dmg: c.dmg, push: false, delay: 0, g, kind, spr, sheet: pj.sheet, flight: m ? pj.flight : undefined, fps: pj.fps, age: 0,
      off0: [tx, ty], off1: [im.target_offset[0], im.target_offset[1]],
      impact: { sheet: im.sheet, frames: im.frames, fps: im.fps, cell: im.cell, off: im.target_offset },
    });
  }

  /** podpalenie po Fireboltcie i Meteorze: burnDps (z Inteligencji) obrażeń ogniem na sekundę przez burnTime s */
  private updateBurns(dt: number) {
    for (const m of this.d.mobs.mobs.values()) {
      const fl = this.flames.get(m.id);
      if (m.state === 'dead' || !(m.burn && m.burn > 0)) { if (fl) { fl.destroy(); this.flames.delete(m.id); } continue; }
      // burn – pozostałe „tyknięcia” (po 1 s): dokładnie burnTime × burnDps obrażeń niezależnie od długości klatek
      m.burnAcc = (m.burnAcc ?? 0) + dt;
      while (m.burnAcc >= 1 && m.burn > 0 && m.hp > 0) { m.burnAcc -= 1; m.burn -= 1; this.hit(m, m.burnDps ?? 1, { type: 'fire', quiet: true, burn: true }); }
      if (m.burn <= 0 || m.hp <= 0) { m.burn = 0; fl?.destroy(); this.flames.delete(m.id); continue; }
      // płomyk nad potworem (klatki ładowania firebolta)
      const fx = this.d.spells;
      if (!fx?.ready) continue;
      let s = fl;
      if (!s) { s = fx.sprite(1e9 - 4); this.flames.set(m.id, s); }
      const fr = fx.frames('fx_firebolt_charge', 24, 24);
      if (fr.length) s.texture = fr[2 + (Math.floor(performance.now() / 90) % 4)];
      const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
      s.position.set(Math.round(x), Math.round(y - (m.kind === 'wolf' ? 22 : 40)));
    }
  }

  /** przesunięcie stanu przy przejściu do sąsiedniej komórki (lokalne współrzędne bohatera zmieniają się o −C) */
  shift(du: number, dv: number) {
    if (this.dash) { const D = this.dash; D.from = [D.from[0] + du, D.from[1] + dv]; D.to = [D.to[0] + du, D.to[1] + dv]; }
    if (this.charge) { const D = this.charge; D.from = [D.from[0] + du, D.from[1] + dv]; D.to = [D.to[0] + du, D.to[1] + dv]; }
    if (this.tp) this.tp.to = [this.tp.to[0] + du, this.tp.to[1] + dv];
  }

  /** pocisk w stronę kursora: do potwora wskazanego pomocą celowania, a bez niego prosto na odległość zasięgu */
  private fire(aim: Vec, dmg: number, push: boolean, delay = 0, kind: Projectile['kind'] = 'arrow') {
    const m = this.aimMob(aim, false);
    const p = this.heroPos(), dx = aim[0] - p[0], dy = aim[1] - p[1], l = Math.hypot(dx, dy) || 1;
    this.shoot(m, dmg, push, delay, kind, [dx / l, dy / l]);
  }

  /** strzały bandytów: lecą za bohaterem, trafienie jak cios potwora (unik, parowanie, pancerz) */
  private readonly foeShots: { pos: Vec; from: Vec; h0: number; mob: Mob; dmg: number; g: Graphics; spr?: Sprite }[] = [];

  /** jad robali w locie: tor od paszczy do miejsca, w którym stał bohater w chwili splunięcia */
  private readonly venoms: { from: Vec; to: Vec; h0: number; h1: number; t: number; mob: Mob; dmg: number; g: Graphics; mark: Graphics }[] = [];
  get venomCount() { return this.venoms.length; }
  private spit(m: Mob, dmg: number) {
    const g = new Graphics(), mark = new Graphics(), to = this.heroPos(), W = this.d.world, l = Math.hypot(...m.face) || 1;
    const from: Vec = [m.pos[0] + (m.face[0] / l) * 52, m.pos[1] + (m.face[1] / l) * 52];
    g.zIndex = 1e9 - 2; mark.zIndex = 5;
    this.d.layer.addChild(mark, g);
    this.venoms.push({ from, to: [to[0], to[1]], h0: W.heightGlobal(...m.pos) + 44, h1: W.heightGlobal(...to) + (this.d.hero.flying ? this.d.hero.flying.lift + 30 : 0), t: 0, mob: m, dmg, g, mark });
    sfx.play('spit');
  }
  private updateVenom(dt: number) {
    const V = BALANCE.venomSpit, W = this.d.world;
    for (let i = this.venoms.length - 1; i >= 0; i--) {
      const s = this.venoms[i], air = s.h1 - W.heightGlobal(...s.to) > 20;
      s.t += dt;
      const k = Math.min(1, s.t / V.fly), far = !W.mobCell(W.cx, W.cy) || Math.hypot(s.to[0] - this.heroPos()[0], s.to[1] - this.heroPos()[1]) > 1400;
      const [mx, my] = W.toScreenGlobal(...s.to), T = s.t * 9;
      s.g.clear(); s.mark.clear();
      if (far || s.t > V.fly + 0.5) { s.g.destroy(); s.mark.destroy(); this.venoms.splice(i, 1); continue; }
      if (s.t < V.fly) {
        // znak na ziemi: zielony krąg, który się domyka
        if (!air) s.mark.ellipse(mx, my, V.radius, V.radius / 2).fill({ color: 0x6cc82a, alpha: 0.12 + 0.16 * k }).ellipse(mx, my, V.radius, V.radius / 2).stroke({ width: 1, color: 0xc4ff6e, alpha: 0.85 })
          .ellipse(mx, my, V.radius * (1 - k) + 2, (V.radius * (1 - k)) / 2 + 1).stroke({ width: 1, color: 0x96ec4a, alpha: 0.6 });
        const at = (q: number) => W.toScreenGlobalH(s.from[0] + (s.to[0] - s.from[0]) * q, s.from[1] + (s.to[1] - s.from[1]) * q, s.h0 + (s.h1 - s.h0) * q + Math.sin(Math.PI * q) * 90);
        for (let j = 5; j >= 1; j--) { const [x, y] = at(Math.max(0, k - j * 0.022)); s.g.circle(Math.round(x + Math.sin(T + j * 2)), Math.round(y + j), Math.max(1, 5 - j)).fill({ color: j > 2 ? 0x50962a : 0x7ad03a, alpha: 0.9 - j * 0.13 }); }
        const [x, y] = at(k).map(Math.round);
        s.g.circle(x, y, 7).fill(0x2a5a12).circle(x, y, 6).fill(0x6cc82a).circle(x - 1, y - 1, 4).fill(0x96ec4a).rect(x - 3, y - 3, 2, 2).fill(0xf0ffaa);
        continue;
      }
      if (s.dmg) {
        const p = this.heroPos(), hit = !this.dead && Math.hypot(p[0] - s.to[0], p[1] - s.to[1]) <= V.radius + (air ? 24 : 0) && !!this.d.hero.flying === air;
        sfx.play('splat');
        if (hit) this.onMobEvent({ type: 'attack', mob: s.mob, dmg: s.dmg, dmgType: 'magic', poison: true, air: true });
        s.dmg = 0;
      }
      // rozbryzg
      const q = (s.t - V.fly) / 0.5;
      if (!air) s.mark.ellipse(mx, my, V.radius * 0.8, V.radius * 0.4).fill({ color: 0x50962a, alpha: 0.6 * (1 - q) });
      for (let j = 0; j < 12; j++) {
        const a = (j / 12) * Math.PI * 2 + s.to[0], r = V.radius * (0.4 + 0.8 * q) * (0.6 + ((j * 7) % 5) / 10), up = Math.sin(Math.PI * Math.min(1, q + 0.1)) * (10 + ((j * 5) % 7) * 2);
        s.g.rect(Math.round(mx + Math.cos(a) * r) - 1, Math.round(my + (Math.sin(a) * r) / 2 - up - (air ? s.h1 - W.heightGlobal(...s.to) : 0)) - 1, 2, 2).fill({ color: j % 3 ? 0x96ec4a : 0xc4ff6e, alpha: 1 - q });
      }
    }
  }

  private foeShoot(m: Mob, dmg: number) {
    if (mobDef(m).missile === 'venom') { this.spit(m, dmg); return; }
    const g = new Graphics();
    g.zIndex = 1e9 - 2;
    this.d.layer.addChild(g);
    const orb = mobDef(m).missile === 'orb', spr = orb ? new Sprite() : undefined;
    if (spr) { spr.anchor.set(0.5); spr.zIndex = 1e9 - 2; this.d.layer.addChild(spr); }
    this.foeShots.push({ pos: [m.pos[0], m.pos[1]], from: [m.pos[0], m.pos[1]], h0: this.d.world.heightGlobal(m.pos[0], m.pos[1]), mob: m, dmg, g, spr });
    sfx.play(mobDef(m).missile === 'fireball' ? 'fire' : orb ? 'magic' : 'bow');
  }

  /** rozbłysk klątwy na bohaterze */
  private readonly bursts: { s: Sprite; t: number }[] = [];
  private orbBurst() {
    const s = new Sprite();
    s.anchor.set(0.5); s.zIndex = 1e9 - 2;
    s.position.set(Math.round(this.d.hero.sx), Math.round(this.d.hero.sy - 30));
    this.d.layer.addChild(s);
    this.bursts.push({ s, t: 0 });
  }

  private updateFoeShots(dt: number) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i], tx = orbHit(b.t);
      if (tx) b.s.texture = tx; else { b.s.destroy(); this.bursts.splice(i, 1); continue; }
      b.t += dt;
    }
    for (let i = this.foeShots.length - 1; i >= 0; i--) {
      const s = this.foeShots[i], p = this.heroPos();
      const dx = p[0] - s.pos[0], dy = p[1] - s.pos[1], l = Math.hypot(dx, dy), kind = mobDef(s.mob).missile, step = (kind === 'fireball' ? BALANCE.shamanFire.speed : kind === 'bolt' ? BALANCE.boltSpeed : kind === 'orb' ? BALANCE.pirates.orbSpeed : BALANCE.banditArrowSpeed) * dt;
      const next: Vec = l > step ? [s.pos[0] + (dx / l) * step, s.pos[1] + (dy / l) * step] : p;
      const gone = this.dead || !this.d.world.mobCell(this.d.world.cx, this.d.world.cy) || l > 900 || (!this.above && this.stopAt(s.pos, next) !== null);
      if (gone || l <= step + 4) {
        s.g.destroy(); s.spr?.destroy();
        this.foeShots.splice(i, 1);
        if (!gone && kind === 'orb') this.orbBurst();
        if (!gone) this.onMobEvent({ type: 'attack', mob: s.mob, dmg: s.dmg, dmgType: kind === 'fireball' ? 'fire' : kind === 'orb' ? 'magic' : 'arrow', air: true });
        continue;
      }
      s.pos[0] += (dx / l) * step; s.pos[1] += (dy / l) * step;
      const done = Math.hypot(s.pos[0] - s.from[0], s.pos[1] - s.from[1]), k = done / (done + l);
      const [x, y] = this.d.world.toScreenGlobalH(s.pos[0], s.pos[1], s.h0 + (this.d.world.heightGlobal(p[0], p[1]) + (this.d.hero.flying ? this.d.hero.flying.lift + 40 : 0) - s.h0) * k);
      const [rx, ry] = screenDir(dx, dy), sl = Math.hypot(rx, ry) || 1, ux = (rx / sl) * 11, uy = (ry / sl) * 11;
      if (kind === 'orb') {
        // klątwa pirata: fioletowa kula z paczki, ogon w stronę statku; startuje z pokładu
        const spr = s.spr!, tx = orbFly(dirFromVector(rx, ry), performance.now() / 1000);
        if (tx) spr.texture = tx;
        spr.position.set(Math.round(x), Math.round(y - 28 - 34 * (1 - k)));
        continue;
      }
      if (kind === 'fireball') {
        // kula ognia szamana: jądro, płomień i ogon iskier (zielonkawy żar jak kula jego laski)
        const g = s.g.clear(), t = performance.now() / 60;
        for (let j = 5; j >= 1; j--) g.rect(Math.round(x - ux * 0.4 * j + Math.sin(t + j) * 1.5) - 1, Math.round(y - 28 - uy * 0.4 * j + Math.cos(t * 1.3 + j)) - 1, j > 3 ? 1 : 2, j > 3 ? 1 : 2).fill({ color: j > 3 ? 0xc83a1a : 0xff8a2a, alpha: 1 - j * 0.13 });
        g.circle(Math.round(x), Math.round(y - 28), 5).fill(0xe04a1a).circle(Math.round(x), Math.round(y - 28), 3).fill(0xffb03a).rect(Math.round(x) - 1, Math.round(y - 29), 2, 2).fill(0xfff0a0);
        continue;
      }
      s.g.clear()
        .moveTo(Math.round(x - ux), Math.round(y - 31 - uy)).lineTo(Math.round(x), Math.round(y - 31)).stroke({ width: 1, color: 0xe8e0d0 })
        .rect(Math.round(x - ux) - 1, Math.round(y - 31 - uy) - 1, 2, 2).fill(kind === 'bolt' ? 0x8ac0e8 : 0xe04a3a);
    }
  }

  onMobEvent(e: MobEvent) {
    if (e.type === 'shoot') { if (!this.dead) this.foeShoot(e.mob, e.dmg); return; }
    if (e.type === 'heal') {
      const [x, y] = this.d.world.toScreenGlobal(e.target.pos[0], e.target.pos[1]);
      this.d.floaters.add(x, y - 50, `+${e.amount}`, '#8ae07a');
      sfx.play('heal');
      return;
    }
    if (e.type !== 'attack' || this.dead) return;
    if (this.d.hero.flying) { if (e.air) this.d.airHit?.(e.dmg); return; }       // w balonie: tylko pociski, w powłokę
    if (e.dmgType === 'arrow') sfx.sample('miecz_cios', 0.5);
    else if (e.dmgType === 'fire') sfx.play('fire');
    else if (e.mob.kind === 'bat') sfx.play('squeak');
    else if (e.mob.kind === 'wolf' || e.mob.kind === 'spider') sfx.sample('wilk_atak', e.mob.kind === 'spider' ? 0.7 : 0.9);
    else if (e.mob.kind === 'golem') sfx.sample('ts_atak_taran', 1);                 // pięści golema w ziemi
    else sfx.sample('miecz_zamach', e.mob.kind === 'zombie' ? 0.8 : 0.7);     // szkielet (miecz) i zombie (tasak)
    if (this.sitting) { this.stand(); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 80, 'you stand up!', '#ffd84a'); }
    if (this.tryParry(e.dmgType)) return;
    if (this.invuln > 0 || (e.dmgType !== 'fire' && (this.rng() * 100 >= hitChance(mobDex(e.mob), this.inv.stats.attrs.agi) - this.inv.dodgeMod || this.rng() < this.more.arc.airBuff))) {
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, 'dodge', '#c8f0ff');
      sfx.play('dodge');
      return;
    }
    // trafienie przerywa rzucanie czaru (przed wystrzałem / aktywacją)
    if (this.cast && !this.cast.released && !this.cast.activated) this.cancelCast();
    this.more.interrupt();
    const dmg = afterArmor(e.dmg, this.inv.stats.armor), DS = BALANCE.skills.darkshield;
    // Mroczna tarcza: część ciosów zamiast ranić – leczy
    if (this.more.darkT > 0 && this.rng() < DS.chance + this.extra('darkshield') * DS.rank) {
      const n = Math.max(1, Math.round(dmg * DS.heal));
      this.hp = Math.min(this.hpMax, this.hp + n);
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 44, `dark shield +${n}`, '#c89aff');
      sfx.play('absorb');
      return;
    }
    this.takeDamage(dmg);
    // wampir: trafienie leczy go; upiór: trafienie zabiera część many
    const healed = leech(e.mob);
    if (healed) this.d.mobs.net?.leech(e.mob);
    if (healed) { const [x, y] = this.d.world.toScreenGlobal(e.mob.pos[0], e.mob.pos[1]); this.d.floaters.add(x, y - 66, `+${healed}`, '#ff6a7a'); }
    const drain = mobDef(e.mob).manaDrain;
    if (drain && !this.dead) {
      const n = Math.min(Math.floor(this.mana), Math.round(this.manaMax * drain));
      if (n > 0) { this.mana -= n; this.d.floaters.add(this.d.hero.sx + 10, this.d.hero.sy - 54, `-${n} mana`, '#8ab0ff'); }
    }
    // kula ognia szamana: podpalenie (odnawia czas)
    if (e.dmgType === 'fire' && !this.dead) {
      if (this.burnT <= 0) { this.burnAcc = 0; this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 60, 'burning!', '#ff9a3a'); }
      this.burnT = BALANCE.shamanFire.burnTime;
      this.foeBurnDps = Math.max(1, Math.round(BALANCE.shamanFire.burnDps * mobPower(e.mob)));
    }
    // ugryzienie pająka: trucizna (odnawia czas)
    const antidote = 1 - this.inv.poisonResist / 100;
    if (e.poison && !this.dead && antidote > 0) {
      if (this.poisonT <= 0) this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 60, 'poisoned!', '#9be04a');
      this.poisonT = BALANCE.poison.time;
      this.poisonDps = Math.max(1, Math.round(BALANCE.poison.dps * mobPower(e.mob) * antidote));
    }
    if (this.target == null && e.mob.state !== 'dead') this.setTarget(e.mob);
  }

  /** ugryzienie rekina: pełne obrażenia – w wodzie nie ma uniku ani parowania, a pancerz nie chroni */
  sharkBite(m: Mob) {
    if (this.dead) return;
    sfx.play('bite');
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 62, 'shark!', '#ff8a7a');
    this.takeDamage(mobDef(m).dmg, { drown: true });
  }

  /** obrona wojownika mieczem: szansa z Zręczności, raz na PARRY_CD s; nie działa na magię; zwraca czy zablokował */
  tryParry(type?: DmgType): boolean {
    if (this.kit !== 'warrior' || this.mino || rankOf(this.tree.ranks, 'parry') < 1 || this.inv.stats.weapon.fists || this.more.busy || this.parryCd > 0 || this.dead || this.sitting || this.swimming || !canParry(type)) return false;
    if (this.rng() * 100 >= this.parryPct) return false;
    this.parryCd = PARRY_CD;
    this.d.hero.parry();
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 44, 'parry!', '#e8e8ff');
    sfx.play('parry');
    return true;
  }
  private get parryPct() { return Math.min(BALANCE.parry.max, parryChance(this.inv.stats.attrs.dex) + this.extra('parry') * BALANCE.skills.parry.rank); }
  get parryReady() { return this.kit === 'warrior' && !this.mino && rankOf(this.tree.ranks, 'parry') > 0 && this.parryCd <= 0; }

  /** obrażenia dla gracza (po pancerzu i uniku) */
  takeDamage(dmg: number, opts: { drown?: boolean } = {}) {
    if (this.dead) return;
    this.stand();
    if (this.shieldT > 0 && !opts.drown) {
      const left = afterShield(dmg, MAGIC_SHIELD_ABSORB + this.extra('shield') * BALANCE.skills.shield.rank);
      if (left < dmg) {
        this.d.floaters.add(this.d.hero.sx + 14, this.d.hero.sy - 52, `absorbed ${dmg - left}`, '#9ad0ff'); sfx.play('absorb');
        if (this.shieldAnim && (this.shieldAnim.kind === 'loop' || this.shieldAnim.kind === 'hit')) this.shieldAnim = { kind: 'hit', t: 0 };
      }
      dmg = left;
    }
    this.hp -= dmg;
    sfx.play('hurt');
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `-${dmg}`, '#ff5a4a', true);
    if (this.hp <= 0) this.die();
  }

  private die() {
    this.cancelCast();
    this.tp = null; this.d.hero.tpFrame = -1; this.d.hero.rooted = false;
    this.hp = 0;
    this.stand();
    this.dead = true;
    this.shieldT = 0;
    this.poisonT = 0; this.poisonAcc = 0;
    this.burnT = 0; this.burnAcc = 0;
    sfx.play('death');
    this.deadT = 0;
    this.d.hero.dead = true;
    this.setTarget(null);
    this.d.mobs.calmDown();
    this.d.hud.say('<span style="color:#ff8a7a">You died.</span>');
  }

  /** po przeniesieniu do miasta */
  revive() {
    this.dead = false;
    this.d.hero.dead = false;
    this.hp = this.hpMax;
    this.mana = this.manaMax;
  }

  /** awans: zdrowie i mana odnowione do 100% */
  private levelUpGain(ups: number) {
    this.tree.points += ups * BALANCE.skillPointsPerLevel;
    this.inv.syncPoints();
    this.inv.recompute();                    // zdrowie rośnie z poziomem
    this.hp = this.hpMax;
    this.mana = this.manaMax;
  }

  /** doświadczenie spoza walki (np. testy, nagrody) */
  addExp(n: number) {
    const ups = gainExp(this.progress, n);
    this.d.hud.setExp(this.progress.exp, this.expMax());
    if (ups) { this.levelUpGain(ups); sfx.play('levelup'); this.d.onLevelUp(); }
  }

  private kill(m: Mob) {
    this.kills++;
    this.d.onKill(m);
    sfx.play(`die_${m.kind}`);
    if (this.target === m.id) this.setTarget(null);
    this.giveExp(m);
  }

  /** potwór dobity przez kogoś innego (strażnik): doświadczenie wg części zdrowia zbitej przez gracza */
  assistKill(m: Mob) {
    if (this.dead || !(m.heroDmg && m.heroDmg > 0)) return;
    if (this.target === m.id) this.setTarget(null);
    this.giveExp(m);
  }

  /** doświadczenie za potwora: procent jego zdrowia zbity przez gracza (sam – 100%) */
  private giveExp(m: Mob) {
    const def = mobDef(m), exp = expShare(def.exp, m.heroDmg ?? 0, def.hp);
    m.heroDmg = 0;
    this.gain(exp, m.pos);
  }
  /** nagroda ze wspólnego świata (podział policzył serwer) */
  reward(exp: number, at: Vec) { this.kills++; this.gain(exp, at); }
  private gain(exp: number, at: Vec) {
    const [x, y] = this.d.world.toScreenGlobal(at[0], at[1]), before = this.progress.level;
    if (exp <= 0) return;
    const ups = gainExp(this.progress, before >= MAX_LEVEL ? 0 : exp);
    if (before < MAX_LEVEL) this.d.floaters.add(x, y - 30, `+${exp} XP`, '#ffe48a');
    this.d.hud.setExp(this.progress.exp, this.expMax());
    if (ups) {
      this.levelUpGain(ups);
      this.d.effects.ring(0xffe27a);
      sfx.play('levelup');
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 80, `Level ${this.progress.level}!`, '#ffe27a', true);
      this.d.hud.say(`Level up! You reached level <span style="color:#ffe27a">${this.progress.level}</span>. Attribute points to spend: ${this.inv.points} (inventory, key I). Skill points: ${this.tree.points} (skill tree, key N).`);
      this.d.onLevelUp();
    }
  }

  /** rodzaj obrażeń ciosu wręcz: broń obuchowa (maczuga) albo cięcie */
  private get meleeType(): DmgType { return this.inv.stats.weapon.blunt || this.kit === 'healer' ? 'blunt' : 'slash'; }

  /** Błogosławieństwo siły uzdrowiciela: pozostałe sekundy */
  blessT = 0;
  /** posiłek z premią do atrybutów (ryba): pozostałe sekundy */
  foodT = 0;
  /** trucizna (pająki): pozostałe sekundy i licznik do następnego „tyknięcia” */
  poisonT = 0;
  /** podpalenie bohatera (kula ognia szamana): pozostałe „tyknięcia” po 1 s */
  burnT = 0;
  private burnAcc = 0;
  /** obrażenia trucizny i podpalenia na sekundę – rosną z poziomem potwora */
  private poisonDps: number = BALANCE.poison.dps;
  private foeBurnDps: number = BALANCE.shamanFire.burnDps;
  private poisonAcc = 0;

  /** woda z oazy: pozostałe sekundy premii do Zwinności; w oazie zdrowie i mana szybko wracają */
  oasisT = 0;
  private get atOasis() {
    const O = BALANCE.oasis, p = this.heroPos();
    return !this.d.world.inInterior && Math.hypot(p[0] - O.g[0], p[1] - O.g[1]) < O.radius;
  }
  /** wypity kufel ale (BALANCE.ale): pozostałe sekundy premii do Witalności i kary do Zręczności i uniku */
  aleT = 0;
  /** premie do atrybutów razem: posiłek, oaza i ale */
  private applyBonus() {
    const b: Partial<Record<AttrId, number>> = this.foodT > 0 ? { ...this.foodBonus } : {};
    if (this.oasisT > 0) b.agi = (b.agi ?? 0) + BALANCE.oasis.agi;
    if (this.aleT > 0) for (const [k, v] of Object.entries(BALANCE.ale.attrs) as [AttrId, number][]) b[k] = (b[k] ?? 0) + v;
    this.inv.bonus = b;
    this.inv.dodgeMod = this.aleT > 0 ? BALANCE.ale.dodge : 0;
    this.inv.recompute();
    this.clampVitals();
    this.inv.onChange(false);
  }
  private foodBonus: Partial<Record<AttrId, number>> = {};

  /** posiłek z premią: nazwa (do buffa w HUD) */
  private foodName = '';

  /** zjedzenie jedzenia z plecaka: +HP / +mana; ryby z łowienia od 3 poziomu i ryba z targu – premia do atrybutów na czas
   *  (nowy posiłek zastępuje poprzednią premię) */
  eat(id: MaterialId) {
    if (this.more.comboing && isSuperPotion(id)) { this.d.hud.float('Not during Beautiful Combo', '#c8bca4'); return; }
    if (isSuperPotion(id)) {
      if (this.dead || !this.inv.takeFood(id)) return;
      const hp = Math.round(this.hpMax * BALANCE.superPotion), mana = Math.round(this.manaMax * BALANCE.superPotion);
      sfx.play('potion');
      this.hp = Math.min(this.hpMax, this.hp + hp); this.mana = Math.min(this.manaMax, this.mana + mana);
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `+${hp}`, '#8ae07a');
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 54, `+${mana}`, '#8ab0ff');
      return;
    }
    if (isAle(id)) {
      if (this.dead || !this.inv.takeFood(id)) return;
      sfx.play('potion');
      const fresh = this.aleT <= 0;
      this.aleT = BALANCE.ale.time;
      if (fresh) this.applyBonus();
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 54, `+${BALANCE.ale.attrs.vit} vitality`, '#8ae07a');
      return;
    }
    const fd = FISH_BY_ID[id], f = BALANCE.food[id];
    if ((!fd && !f) || this.dead) return;
    if (!this.inv.takeFood(id)) { this.d.hud.float('Nothing to eat', '#c8bca4'); return; }
    sfx.play('potion');
    const hp = fd ? fd.hp ?? 0 : f.hp, mana = fd?.mana ?? 0;
    const attrs = fd ? fd.attrs : f.str || f.vit ? { str: f.str ?? 0, vit: f.vit ?? 0 } : undefined;
    if (attrs) {
      this.foodT = (fd ? fd.time : f.time) ?? 60;
      this.foodName = fd?.name ?? 'Fish meal';
      this.foodBonus = { ...attrs };
      this.applyBonus();
    }
    if (hp) { this.hp = Math.min(this.hpMax, this.hp + hp); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `+${hp}`, '#8ae07a'); }
    if (mana) { this.mana = Math.min(this.manaMax, this.mana + mana); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `+${mana}`, '#8ab0ff'); }
  }

  private get blessPct() { return this.blessGift || BALANCE.bless.pct + this.extra('bless') * BALANCE.skills.bless.rank; }
  /** atrybuty do obrażeń (z Błogosławieństwem: +10% Siły) */
  get dmgAttrs() {
    const a = this.inv.stats.attrs;
    return this.blessT > 0 ? { ...a, str: Math.round(a.str * (1 + this.blessPct)) } : a;
  }

  /** czy umiejętność można teraz użyć (odnowienie, mana) – z komunikatem */
  skillReady(id: SkillId): boolean {
    const idx = this.skills.findIndex((s) => s.id === id);
    if (idx < 0 || this.dead) return false;
    if (!this.known(id)) { this.d.hud.float(`Learn ${this.skills[idx].name} first (skill tree, N)`, '#c8bca4'); return false; }
    if (this.d.world.indoors) { this.d.hud.float("You can't fight indoors", '#c8bca4'); return false; }
    if (this.cds[idx] > 0) { this.d.hud.float(`${this.skills[idx].name} ready in ${Math.ceil(this.cds[idx])} s`, '#c8bca4'); return false; }
    if (this.mana < this.skills[idx].mana) { this.d.hud.float('Not enough mana', '#8ab0ff'); return false; }
    return true;
  }

  /** umiejętność uzdrowiciela na wybraną postać: null – na siebie; potwór – tylko nieumarły (Leczenie rani) */
  /** umiejętność uzdrowiciela na innego gracza: zwraca siłę do wysłania (zdrowie albo część Siły), null – nie udało się */
  aidOther(id: 'heal' | 'bless', at: Vec): number | null {
    const p = this.heroPos();
    if (Math.hypot(at[0] - p[0], at[1] - p[1]) > HEAL_RANGE) { this.d.hud.float('Too far away', '#c8bca4'); return null; }
    if (!this.skillReady(id)) return null;
    const idx = this.skills.findIndex((s) => s.id === id), s = this.skills[idx];
    this.mana -= s.mana; this.cds[idx] = s.cd; this.setAtk(PLAYER_ATTACK_EVERY);
    this.faceAim(at);
    this.d.hero.attack(); this.d.hero.glow();
    this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 78, s.name + '!', '#c8f0a0');
    sfx.play(id === 'heal' ? 'heal' : 'skill');
    return id === 'heal' ? Math.round(healAmount(this.inv.stats.attrs.ene, this.progress.level) * this.rankMul('heal', BALANCE.skills.heal.rank)) : this.blessPct;
  }
  /** pomoc od innego gracza */
  aided(kind: 'heal' | 'bless', n: number) {
    if (this.dead) return;
    if (kind === 'heal') {
      const before = this.hp;
      this.hp = Math.min(this.hpMax, this.hp + n);
      this.d.effects.ring(0x8ae07a);
      this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 40, `+${Math.round(this.hp - before)}`, '#8ae07a');
      sfx.play('heal');
    } else { this.blessT = BALANCE.bless.time; this.blessGift = n; this.d.effects.ring(0xffd84a); sfx.play('skill'); }
  }
  /** Błogosławieństwo dostane od kogoś: jego siła (własne – 0) */
  private blessGift = 0;
  castOn(id: 'heal' | 'bless', m: Mob | null) {
    if (m && (id === 'bless' || !isUndead(m.kind))) { this.d.hud.float(id === 'heal' ? "You can't heal monsters" : 'Only on a character', '#ffb08a'); return; }
    if (m && Math.hypot(m.pos[0] - this.heroPos()[0], m.pos[1] - this.heroPos()[1]) > HEAL_RANGE) { this.d.hud.float('Too far away', '#c8bca4'); return; }
    if (!this.skillReady(id)) return;
    this.perform(id, m ? [m.pos[0], m.pos[1]] : this.heroPos());
  }

  /** Leczenie: nieumarły pod kursorem dostaje obrażenia; poza tym zawsze leczy uzdrowiciela (żywych potworów nie leczy) */
  private castHeal(aim: Vec) {
    const amt = Math.round(healAmount(this.inv.stats.attrs.ene, this.progress.level) * this.rankMul('heal', BALANCE.skills.heal.rank)), hero = this.d.hero, p = this.heroPos();
    let m: Mob | null = null, best = 14;
    for (const mm of this.d.mobs.alive()) {
      if (!isUndead(mm.kind)) continue;
      const d = Math.hypot(mm.pos[0] - aim[0], mm.pos[1] - aim[1]);
      if (d < best && Math.hypot(mm.pos[0] - p[0], mm.pos[1] - p[1]) <= HEAL_RANGE && this.clear(p, mm.pos)) { best = d; m = mm; }
    }
    hero.attack(); hero.glow();
    if (m) {
      this.faceAim(m.pos);
      const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
      this.hit(m, amt, { type: 'magic' });          // światło rani nieumarłych
      this.d.floaters.add(x, y - 70, 'holy light!', '#fff4b0');
    } else {
      const before = this.hp;
      this.hp = Math.min(this.hpMax, this.hp + amt);
      this.d.effects.ring(0x8ae07a);
      this.d.floaters.add(hero.sx, hero.sy - 40, `+${Math.round(this.hp - before)}`, '#8ae07a');
    }
    sfx.play('heal');
  }

  /** cios wręcz: cel pod kursorem + do 2 innych potworów przy bohaterze; obrażenia dzielone losowo (razem 100%) */
  cleave(aim: Vec, dmg: number): boolean {
    const first = this.aimMob(aim, true);
    if (!first) return false;
    const p = this.heroPos(), r = this.meleeRange + 10;
    const near = this.d.mobs.alive()
      .filter((m) => m !== first && Math.hypot(m.pos[0] - p[0], m.pos[1] - p[1]) <= r && this.clear(p, m.pos))
      .sort((a, b) => Math.hypot(a.pos[0] - p[0], a.pos[1] - p[1]) - Math.hypot(b.pos[0] - p[0], b.pos[1] - p[1]));
    const targets = [first, ...near].slice(0, CLEAVE_TARGETS);
    const parts = splitDamage(dmg, targets.length, this.rng);
    targets.forEach((m, i) => { if (parts[i] > 0) this.hit(m, parts[i], { melee: true, type: this.meleeType, quiet: i > 0 }); });
    return true;
  }

  hit(m: Mob, dmg: number, opts: { stun?: boolean; push?: boolean; melee?: boolean; type?: DmgType; quiet?: boolean; burn?: boolean; ignite?: boolean; /** bez rzutu na trafienie (szarża) */ sure?: boolean; /** strzał z broni (łuk, kusza, laska) – nie czar */ weapon?: boolean } = {}) {
    if (m.state === 'dead') return;
    // cios i strzała mogą chybić (szansa trafienia ze Zręczności); czary trafiają zawsze
    if (!opts.sure && (opts.melee || opts.type === 'arrow') && this.rng() * 100 >= hitChance(this.inv.stats.attrs.dex, mobAgi(m))) {
      const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
      this.d.floaters.add(x, y - (m.kind === 'wolf' || m.kind === 'shark' ? 26 : m.kind === 'pirate' ? 92 : 53), 'miss', '#c8bca4');
      if (!opts.quiet) sfx.play('swing');
      provoke(m);
      return;
    }
    const saddle = this.mounted ? saddleDamage(rankOf(this.tree.ranks, 'horseman')) : 0;
    if (saddle > 0) dmg = Math.max(1, Math.round(dmg * saddle));      // ciosy z siodła – wg rangi „Mounted Combat”
    dmg = resisted(m.kind, dmg, opts.type ?? (opts.melee ? 'slash' : 'arrow'), m);
    // trafienie krytyczne (Szczęście); podpalenie nie trafia krytycznie
    const crit = !opts.burn && this.rng() * 100 < critChance(this.inv.stats.luck);
    if (crit) dmg = Math.round(dmg * BALANCE.crit.mult);
    // dusza skorpiona w broni: trucizna raz na atak bronią (pierwszy cel)
    const venom = !opts.quiet && (opts.melee || opts.weapon) ? this.inv.stats.poisonDmg : 0;
    if (opts.ignite) { m.burn = BAL_FB.burnTime; m.burnAcc = 0; m.burnDps = burnDps(this.inv.stats.attrs.ene); }
    if (!opts.quiet && this.target !== m.id) { this.target = m.id; this.d.mobs.target = m.id; }
    const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
    // cios wręcz: nagranie „zamach + trafienie” (miecz); strzała – krótkie trafienie
    if (opts.quiet) { /* kolejny cel tego samego ciosu – bez drugiego dźwięku */ } else if (opts.melee && sfx.sample('miecz_cios', 0.9)) { /* zagrane */ } else sfx.play('hit');
    this.d.floaters.add(x, y - (m.kind === 'wolf' || m.kind === 'shark' ? 26 : m.kind === 'pirate' ? 92 : 53), crit ? `${dmg}!` : String(dmg),
      opts.burn || opts.type === 'fire' ? '#ff9a4a' : opts.type === 'dark' ? '#c89aff' : opts.type === 'water' ? '#a8e8ff' : crit ? '#ffcf3a' : opts.stun || opts.push ? '#ffd84a' : '#fff6e0', dmg >= 30 || crit);
    if (venom) { this.d.floaters.add(x + 14, y - 40, `+${venom}`, '#9be04a'); dmg += venom; }
    if (crit && !opts.quiet) this.d.floaters.add(x, y - 70, 'critical!', '#ffcf3a');
    m.heroDmg = (m.heroDmg ?? 0) + Math.min(dmg, Math.max(0, m.hp));
    if (this.d.mobs.hurt(m, dmg)) { this.kill(m); return; }
    if (opts.stun) { m.stun = BALANCE.skills.knockdown.stun + this.extra('knockdown') * BALANCE.skills.knockdown.rank; this.d.floaters.add(x, y - 56, 'knocked down!', '#b0b0ff'); }
    if (opts.push) {
      const p = this.heroPos(), dx = m.pos[0] - p[0], dy = m.pos[1] - p[1], l = Math.hypot(dx, dy) || 1;
      m.knock = { dir: [dx / l, dy / l], left: knockback(this.inv.stats.attrs.dex, this.extra('push')) };
    }
  }

  private shoot(m: Mob | null, dmg: number, push: boolean, delay = 0, kind: Projectile['kind'] = 'arrow', dir: Vec = [1, 0]) {
    const g = new Graphics();
    g.zIndex = 1e9 - 2;
    this.d.layer.addChild(g);
    // wysokość lotu: od wysokości bohatera (np. na murze) do wysokości celu – strzała nie leci „po ziemi” pod murem
    const p = this.heroPos();
    this.shots.push({ pos: p, from: [p[0], p[1]], h0: this.d.world.heightGlobal(p[0], p[1]), target: m ? m.id : null, dir, left: this.range + 24, dmg, push, delay, g, kind, over: this.above });
    if (kind !== 'arrow') { sfx.play(kind === 'fire' ? 'fire' : 'magic'); return; }     // magia bez amunicji
    sfx.play('bow');
    this.arrows = Math.max(0, this.arrows - 1);
  }

  update(dt: number) {
    this.atkCd = Math.max(0, this.atkCd - dt);
    this.potCd = Math.max(0, this.potCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.gallopCd = Math.max(0, this.gallopCd - dt);
    this.parryCd = Math.max(0, this.parryCd - dt);
    if (this.poisonT > 0 && !this.dead) {
      // co sekundę BALANCE.poison.dps obrażeń (bez pancerza), zielona liczba
      this.poisonT = Math.max(0, this.poisonT - dt);
      this.poisonAcc += dt;
      while (this.poisonAcc >= 1 && !this.dead) {
        this.poisonAcc -= 1;
        this.hp -= this.poisonDps;
        this.d.floaters.add(this.d.hero.sx + 8, this.d.hero.sy - 46, `-${this.poisonDps}`, '#9be04a');
        if (this.hp <= 0) this.die();
      }
      if (this.poisonT <= 0) this.poisonAcc = 0;
    }
    if (this.burnT > 0 && !this.dead) {
      this.burnAcc += dt;
      while (this.burnAcc >= 1 && this.burnT > 0 && !this.dead) {
        this.burnAcc -= 1; this.burnT -= 1;
        const n = this.foeBurnDps;
        this.hp -= n;
        this.d.floaters.add(this.d.hero.sx + 8, this.d.hero.sy - 46, `-${n}`, '#ff9a3a');
        if (this.hp <= 0) this.die();
      }
    }
    if (this.foodT > 0) {
      this.foodT = Math.max(0, this.foodT - dt);
      if (!this.foodT) { this.applyBonus(); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 70, 'the meal wears off', '#c8bca4'); }
    }
    if (this.aleT > 0) {
      this.aleT = Math.max(0, this.aleT - dt);
      if (!this.aleT) { this.applyBonus(); this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 70, 'the ale wears off', '#c8bca4'); }
    }
    if (this.blessT > 0) { this.blessT = Math.max(0, this.blessT - dt); if (!this.blessT) this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 70, 'blessing fades', '#ffd84a'); }
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.shieldT > 0) {
      this.shieldT = Math.max(0, this.shieldT - dt);
      if (this.shieldT === 0) {
        this.d.floaters.add(this.d.hero.sx, this.d.hero.sy - 70, 'shield fades', '#9ad0ff');
        if (this.shieldAnim) this.shieldAnim = { kind: 'break', t: 0 };
      }
    }
    for (let i = 0; i < this.cds.length; i++) this.cds[i] = Math.max(0, this.cds[i] - dt);
    this.updateShots(dt);
    this.updateFoeShots(dt);
    this.updateVenom(dt);
    this.updateCast(dt);
    this.drawCastUi();
    this.drawQuake(dt);
    this.updateTeleport(dt);
    this.updateStomp(dt);
    this.updateBurns(dt);
    this.d.spells?.update(dt);
    this.drawShield(dt);
    this.updateCharge(dt);
    this.updateSpin(dt);
    this.more.update(dt);
    if (this.dead) {
      this.deadT += dt;
      if (this.deadT > DEATH_DELAY) { this.deadT = -1e9; this.d.onDeath(); }
      return;
    }
    // pływanie (nieumarli nie toną): po SWIM_SAFE sekundach w wodzie bohater opada z sił – 1% zdrowia na sekundę
    if (this.swimming) {
      const t0 = this.swimT;
      if (this.race !== 'undead') this.swimT += dt;
      if (t0 < SWIM_SAFE - 5 && this.swimT >= SWIM_SAFE - 5) this.d.hud.float('You are getting tired…', '#9ad0ff');
      if (t0 < SWIM_SAFE && this.swimT >= SWIM_SAFE) this.d.hud.float('You are drowning! Swim to the shore', '#ff8a7a');
      if (this.swimT >= SWIM_SAFE) {
        this.drainT += dt;
        while (this.drainT >= 1 && !this.dead) { this.drainT -= 1; this.takeDamage(Math.max(1, Math.round(this.hpMax * 0.01)), { drown: true }); }
      }
      if (this.target != null) this.setTarget(null);
    } else { this.swimT = 0; this.drainT = 0; }
    // oaza na pustyni: regeneracja i premia do Zwinności, odnawiana, dopóki bohater stoi przy wodzie
    if (this.atOasis) {
      const n = (BALANCE.oasis.perMin / 60) * dt;
      this.hp = Math.min(this.hpMax, this.hp + n); this.mana = Math.min(this.manaMax, this.mana + n);
      const fresh = this.oasisT <= 0;
      this.oasisT = BALANCE.oasis.time;
      if (fresh) { this.applyBonus(); this.d.hud.float(`The oasis refreshes you: +${BALANCE.oasis.agi} Agility`, '#8ae0f0'); }
    } else if (this.oasisT > 0) { this.oasisT = Math.max(0, this.oasisT - dt); if (!this.oasisT) this.applyBonus(); }
    this.mana = Math.min(this.manaMax, this.mana + (this.inv.stats.manaRegen + (this.sitting ? sitRegen(this.manaMax) : 0)) * dt);
    this.hp = Math.min(this.hpMax, this.hp + (hpRegen(this.inv.stats.attrs.vit) + (this.sitting ? sitRegen(this.hpMax) : 0)) * dt);
    // odskok: szybki ruch po prostej, bez obrażeń
    if (this.dash) {
      const k = Math.min(1, (this.dash.t += dt) / this.dash.time);
      // przewrót: stała prędkość toczenia; odskok: szybki start, wyhamowanie
      const e = this.dash.roll ? Math.min(1, Math.max(0, (k - 0.1) / 0.8)) : 1 - (1 - k) * (1 - k);
      this.d.hero.u = this.dash.from[0] + (this.dash.to[0] - this.dash.from[0]) * e;
      this.d.hero.v = this.dash.from[1] + (this.dash.to[1] - this.dash.from[1]) * e;
      this.d.hero.rollK = this.dash.roll ? k : -1;
      if (k >= 1) { this.dash = null; this.d.hero.rollK = -1; }
      return;
    }

    // podświetlony cel (ostatnio trafiony) znika po jego śmierci
    if (this.target != null && !this.mob()) this.setTarget(null);
    // testy: atak automatyczny na wskazanego potwora (bez podchodzenia)
    if (this.autoTarget != null) {
      const m = this.d.mobs.mobs.get(this.autoTarget);
      if (!m || m.state === 'dead') this.autoTarget = null;
      else this.perform('attack', m.pos);
    }
  }

  /** koniec pocisku: trafienie (wybuch z paczki, podpalenie po Fireboltcie) i sprzątanie */
  private landShot(i: number, m: Mob | null) {
    const s = this.shots[i];
    if (!m && s.sky != null && s.impact && this.d.spells) {      // pudło: wybuch na ziemi w punkcie upadku
      const [x, y] = this.d.world.toScreenGlobal(s.pos[0], s.pos[1]);
      this.d.spells.play(s.impact.sheet, s.impact.cell[0], s.impact.cell[1], x, y - 8, s.impact.fps, 1e9 - 2);
    }
    if (m) {
      this.hit(m, s.dmg, { push: s.push, type: s.kind, weapon: s.kind !== 'fire', ignite: s.kind === 'fire' && !!s.spr });
      const fx = this.d.spells;
      if (s.impact && fx) {
        const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
        fx.play(s.impact.sheet, s.impact.cell[0], s.impact.cell[1], x + s.impact.off[0], y + s.impact.off[1], s.impact.fps, 1e9 - 2);
      }
    }
    s.g.destroy(); s.spr?.destroy();
    this.shots.splice(i, 1);
  }

  private updateShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const m = s.target != null ? this.d.mobs.mobs.get(s.target) : undefined;
      // cel zginął w locie – pocisk leci dalej prosto
      if (s.target != null && (!m || m.state === 'dead')) { s.target = null; s.flight = undefined; }
      if (s.delay > 0) { s.delay -= dt; s.g.visible = false; continue; }
      s.g.visible = !s.spr;
      s.age = (s.age ?? 0) + dt;
      if (s.sky != null && s.spr && this.d.spells) {
        // z nieba: za celem (także gdy odszedł dalej), ukośnie z góry
        if (m && s.target != null) { s.pos[0] = m.pos[0]; s.pos[1] = m.pos[1]; }
        const k = Math.min(1, s.age / s.sky);
        if (k >= 1) {
          // trafia potwora najbliżej punktu upadku (do 24 tekseli); obok – pudło
          let hitM: Mob | null = m && s.target != null ? m : null, bd = 24;
          if (!hitM) for (const mm of this.d.mobs.alive()) { const d = Math.hypot(mm.pos[0] - s.pos[0], mm.pos[1] - s.pos[1]); if (d < bd) { bd = d; hitM = mm; } }
          this.landShot(i, hitM);
          continue;
        }
        const [x, y] = this.d.world.toScreenGlobal(s.pos[0], s.pos[1]), o0 = s.off0!, o1 = s.off1!;
        const fr = this.d.spells.frames(s.sheet!, 40, 40, projectileRow(o1[0] - o0[0], o1[1] - o0[1]));
        if (fr.length) s.spr.texture = fr[Math.floor(s.age * (s.fps ?? 16)) % fr.length];
        s.spr.position.set(Math.round(x + o0[0] + (o1[0] - o0[0]) * k), Math.round(y + o0[1] + (o1[1] - o0[1]) * k));
        continue;
      }
      const was: Vec = [s.pos[0], s.pos[1]];
      let step = ARROW_SPEED * dt;
      let dx: number, dy: number, h: number, k = 0;
      if (m && s.target != null) {
        dx = m.pos[0] - s.pos[0]; dy = m.pos[1] - s.pos[1];
        const dl = Math.hypot(dx, dy);
        // czar z paczki: stały czas lotu (prędkość = odległość / pozostały czas)
        if (s.flight != null) { step = s.flight > dt ? (dl * dt) / s.flight : dl + 5; s.flight -= dt; }
        if (dl <= step + 4) { this.landShot(i, m); continue; }
        s.pos[0] += (dx / dl) * step; s.pos[1] += (dy / dl) * step;
        if (!s.over && this.stopAt(was, s.pos) !== null) { this.landShot(i, null); continue; }
        const done = Math.hypot(s.pos[0] - s.from[0], s.pos[1] - s.from[1]);
        k = done / (done + dl || 1);
        h = s.h0 + (this.d.world.heightGlobal(m.pos[0], m.pos[1]) - s.h0) * k;
      } else {
        // bez celu: prosto, trafia pierwszego potwora na drodze, po zasięgu znika
        [dx, dy] = s.dir;
        s.pos[0] += dx * step; s.pos[1] += dy * step;
        s.left -= step;
        if (!s.over && this.stopAt(was, s.pos) !== null) { this.landShot(i, null); continue; }       // utkwiła w murze
        k = Math.min(1, 1 - s.left / (this.range + 24));
        const hitM = this.d.mobs.alive().find((mm) => Math.hypot(mm.pos[0] - s.pos[0], mm.pos[1] - s.pos[1]) < hitRadius(mm.kind));
        if (hitM) { this.landShot(i, hitM); continue; }
        if (s.left <= 0) { this.landShot(i, null); continue; }
        h = s.h0;
      }
      const [x, y] = this.d.world.toScreenGlobalH(s.pos[0], s.pos[1], h);
      const [rdx, rdy] = screenDir(dx, dy);
      if (s.spr && s.sheet && this.d.spells) {
        // sprite z paczki: wiersz = kierunek lotu na ekranie, 4 klatki; wysokość od kryształu laski do punktu trafienia
        const kk = Math.min(1, k * 1.6), o0 = s.off0 ?? [0, -22], o1 = s.off1 ?? [0, -22];
        const fr = this.d.spells.frames(s.sheet, 40, 40, projectileRow(rdx, rdy));
        if (fr.length) s.spr.texture = fr[Math.floor((s.age ?? 0) * (s.fps ?? 16)) % fr.length];
        s.spr.position.set(Math.round(x + o0[0] + (o1[0] - o0[0]) * kk), Math.round(y + o0[1] + (o1[1] - o0[1]) * kk));
        continue;
      }
      const sl = Math.hypot(rdx, rdy) || 1;
      const ux = (rdx / sl) * 7, uy = (rdy / sl) * 7;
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
    if (this.dead || this.dashCd > 0 || this.dash || this.tp) return false;
    if (this.swimBlock()) return false;
    this.stand();
    if (this.giant) return this.startStomp();
    const l = Math.hypot(du, dv);
    if (l < 0.01) return false;
    const h = this.d.hero, from: Vec = [h.u, h.v];
    if (this.charge || this.spin || (this.more.busy && !this.more.casting)) return false;
    this.more.reveal();
    const wiz = this.kit === 'wizard' || this.kit === 'darkknight', mino = this.mino;
    const roll = this.kit === 'warrior' && !mino;                      // wojownik (nie minotaur): przewrót
    const D = wiz ? teleportDist(this.inv.stats.attrs.ene) : mino ? BALANCE.charge.dist : roll ? BALANCE.roll.dist : DASH_DIST;
    let to: Vec = from;
    for (let s = 8; s <= D; s += 8) {
      const p: Vec = [from[0] + (du / l) * s, from[1] + (dv / l) * s];
      if (!walkable(p[0], p[1])) break;
      to = p;
    }
    if (to === from) { this.d.hud.float('No room', '#c8bca4'); return false; }
    if (wiz && this.d.world.indoors) { this.d.hud.float("You can't cast spells indoors", '#c8bca4'); return false; }
    if (wiz) return this.teleport(to);
    if (mino) return this.startCharge(from, to);
    this.dash = { from, to, t: 0, time: roll ? BALANCE.roll.time : DASH_TIME, roll };
    this.dashCd = roll ? BALANCE.roll.cooldown : DASH_CD;
    this.invuln = roll ? BALANCE.roll.iframes : DASH_IFRAMES;
    h.path = [];
    h.faceTo(to[0], to[1]);
    if (roll) h.rollDir = Math.sign((to[0] - from[0]) - (to[1] - from[1])) || 1;   // w prawo na ekranie – zgodnie z zegarem
    else this.d.floaters.add(h.sx, h.sy - 70, 'dash', '#c8f0ff');
    sfx.play('dash');
    return true;
  }

  /** półolbrzym: zamiast przewrotu mocno tupie – fala odsuwa przeciwników dookoła o 1 kafel */
  private get giant() { return this.race === 'halfgiant'; }
  private stomp: { t: number; done: boolean } | null = null;
  private startStomp(): boolean {
    if (this.stomp || this.charge || this.spin || this.more.busy || this.cast) return false;
    if (this.d.world.indoors) { this.d.hud.float('Not indoors – the ceiling would come down', '#c8bca4'); return false; }
    this.stomp = { t: 0, done: false };
    this.dashCd = BALANCE.stomp.cooldown;
    this.d.hero.path = [];
    this.updateStomp(0);
    return true;
  }
  private updateStomp(dt: number) {
    const S = this.stomp, K = BALANCE.stomp, h = this.d.hero;
    if (!S) return;
    S.t += dt;
    const over = S.t >= K.time || this.dead;
    h.rooted = !over;
    h.castFrame = over ? null : S.t < K.windup ? 'walk1' : 'idle0';       // noga w górze, potem uderzenie
    if (over) { this.stomp = null; return; }
    if (S.done || S.t < K.windup) return;
    S.done = true;
    const p = this.heroPos();
    sfx.play('quake');
    this.d.shake?.(0.3, 3);
    this.quakeFx = { t: 0, x: h.sx, y: h.sy, r: K.radius };
    this.d.floaters.add(h.sx, h.sy - 96, 'stomp!', '#e8d0a0');
    for (const m of this.d.mobs.alive()) {
      const dx = m.pos[0] - p[0], dy = m.pos[1] - p[1], l = Math.hypot(dx, dy);
      if (l > K.radius || !this.clear(p, m.pos)) continue;
      m.knock = { dir: l < 0.5 ? [1, 0] : [dx / l, dy / l], left: K.push };
      provoke(m);
    }
  }

  /** szybki teleport czarodzieja (teleport.js z paczki): klatka co 0,05 s, przeskok w 0,2 s, krąg run w starcie i celu */
  private teleport(to: Vec): boolean {
    this.cancelCast();
    const h = this.d.hero, fx = this.d.spells;
    this.tp = { to, t: 0, moved: false };
    this.dashCd = BALANCE.teleport.cooldown;
    this.invuln = TP_END;
    h.path = [];
    h.faceTo(to[0], to[1]);
    if (!sfx.sample('teleport_blink', 1, 0, true)) sfx.play('dash');
    if (fx?.ready) fx.play('fx_teleport_ground', 56, 24, h.sx, h.sy, 20, h.view.zIndex - 1);
    this.updateTeleport(0);
    return true;
  }

  private updateTeleport(dt: number) {
    const T = this.tp;
    if (!T) return;
    const h = this.d.hero, fx = this.d.spells;
    const t0 = T.t;
    T.t += dt;
    if (t0 < 0.15 && T.t >= 0.15 && fx?.ready) {
      const C = this.d.world.size, [x, y] = this.d.world.toScreenGlobal(this.d.world.cx * C + T.to[0], this.d.world.cy * C + T.to[1]);
      fx.play('fx_teleport_ground', 56, 24, x, y, 20, h.view.zIndex - 1);
    }
    if (!T.moved && T.t >= TP_JUMP) { T.moved = true; h.u = T.to[0]; h.v = T.to[1]; }
    h.tpFrame = T.t >= TP_END ? -1 : Math.min(7, Math.floor(T.t / TP_FRAME));
    h.rooted = T.t < TP_END;
    if (T.t >= TP_END) { this.tp = null; h.tpFrame = -1; h.rooted = false; }
  }

  get dashing() { return !!this.stomp || !!this.dash || !!this.tp || !!this.charge; }
  get dashReady() { return this.dashCd <= 0 && !this.dash && !this.tp && !this.charge; }

  // ---------------------------------------------------------------- minotaur: szarża i Rotatoro (klatki z paczki: charge0–9, spin0–9)
  /** szarża: parsknięcie i grzebnięcie kopytem (2 klatki), bieg (6 klatek w pętli), przy trafieniu taran i podrzut */
  private startCharge(from: Vec, to: Vec): boolean {
    const C = BALANCE.charge, h = this.d.hero;
    this.charge = { from, to, t: 0, run: Math.hypot(to[0] - from[0], to[1] - from[1]) / C.speed, hit: -1 };
    this.dashCd = C.cooldown;
    this.invuln = C.windup + this.charge.run + 0.1;
    h.path = [];
    h.faceTo(to[0], to[1]);
    h.rooted = true;
    this.d.floaters.add(h.sx, h.sy - 70, 'charge!', '#ffb08a');
    sfx.play('dash');
    return true;
  }

  private updateCharge(dt: number) {
    const D = this.charge;
    if (!D) return;
    const C = BALANCE.charge, h = this.d.hero;
    if (this.dead) { this.charge = null; h.castFrame = null; h.rooted = false; return; }
    D.t += dt;
    h.rooted = true;
    if (D.hit >= 0) {
      // taran (0,18 s) i podrzut rogami (0,3 s)
      const k = D.t - D.hit;
      h.castFrame = k < 0.18 ? 'charge8' : 'charge9';
      if (k >= 0.48) { this.charge = null; h.castFrame = null; h.rooted = false; }
      return;
    }
    if (D.t < C.windup) { h.castFrame = D.t < C.windup / 2 ? 'charge0' : 'charge1'; return; }
    const tr = D.t - C.windup, k = D.run > 0 ? Math.min(1, tr / D.run) : 1;
    h.castFrame = `charge${2 + (Math.floor(tr / 0.07) % 6)}`;
    h.u = D.from[0] + (D.to[0] - D.from[0]) * k;
    h.v = D.from[1] + (D.to[1] - D.from[1]) * k;
    // pierwszy potwór na drodze: pełne obrażenia i powalenie
    const p = this.heroPos();
    const m = [...this.d.mobs.alive()].find((x) => x.state !== 'dead' && Math.hypot(x.pos[0] - p[0], x.pos[1] - p[1]) < C.hitDist);
    if (m) {
      D.hit = D.t;
      const [x, y] = this.d.world.toScreenGlobal(m.pos[0], m.pos[1]);
      this.hit(m, this.roll(), { melee: true, type: this.meleeType, sure: true });
      if (m.state !== 'dead') { m.stun = Math.max(m.stun, C.stun); this.d.floaters.add(x, y - 56, 'knocked down!', '#b0b0ff'); }
      this.d.shake?.(0.25, 2);
      return;
    }
    if (k >= 1) { this.charge = null; h.castFrame = null; h.rooted = false; }
  }

  /** Rotatoro: zamach (klatka 0), 3 obroty po 8 klatek, powrót (klatka 9); obrażenia w połowie każdego obrotu (3 trafienia) */
  private updateSpin(dt: number) {
    const S = this.spin;
    if (!S) return;
    const h = this.d.hero;
    if (this.dead) { this.spin = null; h.castFrame = null; h.rooted = false; return; }
    const WIND = 0.15, TURN = 0.06, TURNS = 3, END = WIND + TURNS * 8 * TURN, REC = 0.2;
    S.t += dt;
    h.rooted = true;
    h.path = [];
    // minotaur ma klatki obrotu; pozostali obracają się z wyciągniętą bronią przez 8 kierunków
    const turn = Math.floor((S.t - WIND) / TURN) % 8;
    if (this.mino) h.castFrame = S.t < WIND ? 'spin0' : S.t < END ? `spin${1 + turn}` : 'spin9';
    else { h.castFrame = S.t < WIND ? 'atk0' : 'atk1'; if (S.t >= WIND && S.t < END) h.dir = DIRS8[(S.dir + turn + 1) % 8]; }
    while (S.hits < TURNS && S.t >= WIND + (S.hits * 8 + 4) * TURN) {
      S.hits++;
      const id = this.mino ? 'rotatoro' : 'whirl', R = this.mino ? BALANCE.rotatoro : BALANCE.skills.whirl, p = this.heroPos();
      this.d.effects.ring(0xd8b878);
      const hitMobs = [...this.d.mobs.alive()].filter((m) => m.state !== 'dead' && Math.hypot(m.pos[0] - p[0], m.pos[1] - p[1]) <= R.radius && this.clear(p, m.pos));
      hitMobs.forEach((m, i) => this.hit(m, Math.round(this.roll() * R.mult * this.rankMul(id, BALANCE.skills.whirl.rank)), { melee: true, type: this.meleeType, quiet: i > 0 }));
      if (!hitMobs.length) sfx.play('swing');
    }
    if (S.t >= END + REC) { this.spin = null; h.castFrame = null; h.rooted = false; }
  }

  /** Tarcza magii: animacje z paczki (budowa w czasie rzucania, aktywacja, pętla, przyjęcie ciosu, rozpad); bez paczki – owal kodem */
  private drawShield(dt: number) {
    const fx = this.d.spells, A = this.shieldAnim;
    if (fx?.ready && fx.meta) {
      if (this.shieldG) this.shieldG.visible = false;
      const sh = fx.meta.spells.magic_shield.shield!;
      if (!A) { if (this.shieldSpr) this.shieldSpr.visible = false; return; }
      if (!this.shieldSpr) this.shieldSpr = fx.sprite(1e9 - 3);
      A.t += dt;
      let sheet = sh.loop.sheet, f = 0;
      if (A.kind === 'form') {
        const c = this.cast, p = c ? c.t / Math.max(0.01, sh.activate.t) : 1;
        sheet = sh.form.sheet; f = Math.min(sh.form.frames - 1, Math.floor(p * sh.form.frames));
      } else if (A.kind === 'activate') {
        sheet = sh.activate.sheet; f = Math.floor(A.t * sh.activate.fps);
        if (f >= sh.activate.frames) { this.shieldAnim = { kind: 'loop', t: 0 }; sheet = sh.loop.sheet; f = 0; }
      } else if (A.kind === 'hit') {
        sheet = sh.hit.sheet; f = Math.floor(A.t * sh.hit.fps);
        if (f >= sh.hit.frames) { this.shieldAnim = { kind: 'loop', t: 0 }; sheet = sh.loop.sheet; f = 0; }
      } else if (A.kind === 'break') {
        sheet = sh.break.sheet; f = Math.floor(A.t * sh.break.fps);
        if (f >= sh.break.frames) { this.shieldAnim = null; this.shieldSpr.visible = false; return; }
      } else f = Math.floor(A.t * sh.loop.fps) % sh.loop.frames;
      const fr = fx.frames(sheet, sh.cell[0], sh.cell[1]);
      const s = this.shieldSpr, h = this.d.hero;
      s.visible = fr.length > 0;
      if (fr.length) s.texture = fr[Math.min(fr.length - 1, f)];
      // środek komórki tarczy w punkcie (41, 50) komórki postaci (stopy w (41, 82))
      s.position.set(Math.round(h.sx), Math.round(h.sy - (82 - sh.anchor_in_character_cell[1])));
      s.zIndex = h.view.zIndex + 2;
      return;
    }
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

  clearShots() { for (const s of this.shots) { s.g.destroy(); s.spr?.destroy(); } this.shots.length = 0; }

  /** paski i buffy do HUD (co klatkę); stan tacy aktualizuje gra wg przypisań */
  syncHud() {
    const h = this.d.hud;
    h.setVitals(this.hp, this.hpMax, this.mana, this.manaMax);
    h.setResting(this.sitting);
    const bon = Object.entries(this.foodBonus).filter(([, v]) => v).map(([k, v]) => `+${v} ${ATTR_NAMES[k as AttrId]}`).join(', ');
    h.setBuff('food', this.foodT > 0 ? { icon: 'regen', name: `${this.foodName}: ${bon}`, time: String(Math.ceil(this.foodT)) } : null);
    h.setBuff('ale', this.aleT > 0 ? { icon: 'regen', name: `Ale: +${BALANCE.ale.attrs.vit} Vitality, ${BALANCE.ale.attrs.dex} Dexterity, ${BALANCE.ale.dodge}% dodge`, time: String(Math.ceil(this.aleT)) } : null);
    h.setBuff('oasis', this.oasisT > 0 ? { icon: 'regen', name: `Oasis water: +${BALANCE.oasis.agi} Agility, +${BALANCE.oasis.perMin} health and mana per minute by the water`, time: String(Math.ceil(this.oasisT)) } : null);
    h.setBuff('bless', this.blessT > 0 ? { icon: 'strength', name: `Blessing of Strength: +${Math.round(this.blessPct * 100)}% Strength`, time: String(Math.ceil(this.blessT)) } : null);
    h.setBuff('poison', this.poisonT > 0 ? { icon: 'curse', name: `Poisoned: ${this.poisonDps} damage per second`, time: String(Math.ceil(this.poisonT)), debuff: true } : null);
    h.setBuff('burn', this.burnT > 0 ? { icon: 'curse', name: `Burning: ${BALANCE.shamanFire.burnDps} damage per second`, time: String(Math.ceil(this.burnT)), debuff: true } : null);
    const M = this.more;
    h.setBuff('darkshield', M.darkT > 0 ? { icon: 'curse', name: 'Dark Shield: some blows heal you', time: String(Math.ceil(M.darkT)) } : null);
    h.setBuff('camo', M.camo ? { icon: 'regen', name: 'Camouflage: monsters cannot see you', time: '' } : null);
    h.setBuff('waterwalk', M.waterWalk ? { icon: 'mana', name: 'Walk on Water', time: '' } : null);
    h.setBuff('rage', this.raging ? { icon: 'strength', name: 'Battle rage: +30% damage, +20% attack speed', time: '' } : null);
    h.setBuff('mshield', this.shieldT > 0 ? { icon: 'mana', name: `Magic Shield: absorbs ${Math.round((MAGIC_SHIELD_ABSORB + this.extra('shield') * BALANCE.skills.shield.rank) * 100)}% of damage`, time: String(Math.ceil(this.shieldT)) } : null);
  }
}
