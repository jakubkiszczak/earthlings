// Potwory w świecie: rozmieszczenie (30 na komórkę poza miastem), AI, widok (sprite, cień, pasek HP), trafianie myszą.
import { BALANCE } from '../data/balance';
import { calmZone } from '../data/structures';
import { Container, Graphics, Sprite, type Text } from 'pixi.js';
import { nameLabel } from '../ui/worldlabel';
import { depthOf, screenDir } from '../world/view';
import { CharSheet } from '../chars/sheet';
import { wolfFrames } from '../chars/wolfgen';
import { K, withScale } from '../chars/chargen';
import { sfx } from '../audio/sfx';
import { npcSheet, OCT8, wolfFrameCount, wolfSheet } from '../chars/npcpack';
import { animLength, stripFrame, stripMeta, stripSheet, type StripPack } from '../chars/strippack';

/** potwory o 20% większe od postaci */
const MOB_SCALE = 1.2;
import { isSeaMob, alertCamp, calmMob, mobDef, RISE_TIME, SIT_TIME, GOLEM_BREAK_TIME, wakeTime, DIG_TIME, wakeNextGolem, shamanHeals,
  ATTACK_ANIM, CORPSE_TIME, damageMob, MOBS, seeded, updateMob, type Mob, type MobEvent, type PlayerSense, type Rng, type Vec,
} from '../logic/combat';
import type { Atlas } from '../render/atlas';
import type { World } from '../world/world';
import { clearLine, navPath } from '../logic/nav';
import { quietBiome, respawnSpot, seedCell, seedDungeon, type SpawnMap } from '../logic/mobspawn';
import { NetMobs } from './netmobs';
import { SharkPack, type SharkEnv } from '../logic/sharks';
import { PirateShip } from '../logic/pirates';
import { ShipView, SINK_TIME } from '../render/pirateship';

export const MOBS_PER_CELL = BALANCE.mobsPerCell;
const OCT_DIR = ['E', 'SE', 'S', 'SE', 'E', 'NE', 'N', 'NE'] as const;

interface MobView { label: Text; c: Container; s: Sprite; bar: Graphics; ring: Graphics; frame: string; dir: string;
  /** poświata (oczy i runy golema, jad pająka) – w warstwie nad nocnym filtrem */
  g?: Sprite; gFrame?: string;
  /** wampir: postęp przemiany w nietoperza (s, 0 – postać, TRANSFORM – lot) */
  form: number;
  /** skorpion: kiedy zaczął się zakopywać (zegar widoku) */
  digAt?: number }

/** czas przemiany wampira w nietoperza (2 klatki paczki) */
const TRANSFORM = 0.28;
const DUNGEON_PACKS: Partial<Record<Mob['kind'], StripPack>> = { vampire: 'vampire', wraith: 'wraith', bat: 'bat', goblin: 'goblin', goblin_sniper: 'goblin_sniper', goblin_shaman: 'goblin_shaman', scorpion: 'scorpion', worm: 'worm', pirate: 'pirate' };
/** wysokość paska zdrowia nad stopami i wielkość znacznika celu */
const BAR_TOP: Partial<Record<Mob['kind'], number>> = { vampire: -70, wraith: -78, bat: -54, butterfly: -54, goblin: -48, goblin_sniper: -50, goblin_shaman: -58, scorpion: -72, worm: -84, pirate: -80 };

/** paczka grafik potwora z paczek „pasek klatek na kierunek” (pająki, golem) */
const stripPack = (m: Mob): StripPack | null => m.kind === 'golem' ? 'golem' : m.kind === 'spider' ? `spider_${m.variant ?? 'cave'}` as StripPack
  : m.kind === 'butterfly' ? (['butterfly_orange', 'butterfly_blue', 'butterfly_pink'] as const)[m.id % 3]
  : m.kind === 'bandit' ? `bandit_${m.variant ?? 'club'}` as StripPack : DUNGEON_PACKS[m.kind] ?? null;

export class MobManager {
  /** potwór pod kursorem (pokazuje nazwę) */
  hoverId: number | null = null;
  readonly mobs = new Map<number, Mob>();
  private readonly views = new Map<number, MobView>();
  private readonly seededCells = new Set<string>();
  private readonly sheets: Record<'wolf' | 'skeleton' | 'zombie', CharSheet>;
  /** warstwa poświaty (nad światem i nocnym filtrem; te same współrzędne co warstwa świata) */
  glowLayer: Container | null = null;
  /** szkielet z paczki NPC (8 kierunków, obrót czaszki, rozpad na kości) – natywnie, bez skali */
  private readonly skel8: boolean;
  /** potwory z paczek 8-kierunkowych */
  private readonly pack8: Record<'wolf' | 'skeleton' | 'zombie', boolean>;
  private nextId = 1;
  /** rekiny – pływają po całym morzu, osobna logika (src/logic/sharks.ts) */
  readonly sharks: SharkPack;
  /** statek piracki z piratem na pokładzie (src/logic/pirates.ts) – jeden wokół Stilden */
  readonly raider: PirateShip;
  /** testy: statek nie pływa (żeby nie strzelał w innych scenariuszach) */
  raiderOff = false;
  private shipView: ShipView | null = null;
  /** pirat na ekranie: przesunięcie od linii wody pod statkiem i głębia */
  private deckAt = { x: 0, y: 0, z: 0 };
  /** dźwięki: poprzedni stan potwora (zauważenie gracza), czas do jęku zombie, pozycja gracza */
  private readonly prevState = new Map<number, string>();
  private readonly moanT = new Map<number, number>();
  private player: Vec = [0, 0];
  private readonly rng: Rng = seeded(Date.now() & 0xffff);
  target: number | null = null;
  private t = 0;
  private lastT = 0;

  constructor(private readonly world: World, private readonly atlas: Atlas) {
    // potwory o 20% większe od postaci: klatki rysowane natywnie w skali K × 1,2
    // paczki (wilk, szkielet, zombie: 8 kierunków, natywnie); bez paczek – generator kodem w skali K × 1,2
    this.sheets = withScale(K * MOB_SCALE, () => ({
      wolf: wolfSheet() ?? new CharSheet(wolfFrames()),
      skeleton: npcSheet('szkielet', 'skeleton') ?? new CharSheet({ race: 'human', cls: 'warrior', hair: 'bald', build: 'thin', beard: 'none', kind: 'skeleton' }, 'skeleton'),
      zombie: npcSheet('zombie', 'zombie') ?? new CharSheet({ race: 'human', cls: 'warrior', hair: 'black', build: 'stocky', beard: 'none', kind: 'zombie' }, 'zombie'),
    }));
    this.spawnMap = { size: world.size, info: world.info, land: (cx, cy, u, v) => { const g = world.gridAt(cx, cy); return !!g && world.landAt(g, u, v); } };
    this.sharks = new SharkPack(this.nextId, this.rng);
    for (const m of this.sharks.sharks) { this.mobs.set(m.id, m); this.nextId++; }
    this.raider = new PirateShip(this.nextId, this.rng);
    for (const m of [this.raider.ship, this.raider.pirate]) { this.mobs.set(m.id, m); this.nextId++; }
    this.skel8 = 'eightDir' in this.sheets.skeleton;
    this.pack8 = { wolf: 'eightDir' in this.sheets.wolf, skeleton: this.skel8, zombie: 'eightDir' in this.sheets.zombie };
  }

  /** arkusz klatek potwora (pająki i golem – z paczek pasków, budowane przy pierwszym użyciu) */
  sheetOf(m: Mob): CharSheet {
    const p = stripPack(m);
    if (p) { const st = stripSheet(p); if (st) return st.sheet; }
    return this.sheets[m.kind as 'wolf'] ?? this.sheets.wolf;
  }

  /** mapa dla wspólnej logiki rozmieszczania (src/logic/mobspawn.ts) – wczytane komórki */
  private readonly spawnMap: SpawnMap;
  private readonly newId = () => this.nextId++;

  /** wspólny świat: potwory prowadzi serwer; null – gra solo */
  net: NetMobs | null = null;
  /** wejście do wspólnego świata (potwory z serwera) albo powrót do gry solo (rozstawienie od nowa) */
  setNet(net: NetMobs | null) {
    this.net?.clear();
    for (const m of [...this.mobs.values()]) if (!isSeaMob(m.kind)) this.mobs.delete(m.id);
    this.seededCells.clear(); this.prevState.clear(); this.moanT.clear();
    this.net = net;
  }
  /** cios: solo – od razu rozstrzygnięty (true – zginął); online – do serwera, śmierć przyjdzie z migawką. Rekiny i statek piracki są zawsze lokalne */
  hurt(m: Mob, dmg: number): boolean {
    if (this.net && !isSeaMob(m.kind)) { this.net.hit(m, dmg); return false; }
    return damageMob(m, dmg);
  }
  /** online: potwór właśnie padł (dźwięk, zdjęcie celu) */
  onNetDeath: (m: Mob) => void = () => undefined;

  /** rozmieszczenie potworów w nowo wczytanych komórkach (raz na komórkę, deterministycznie) */
  private seedLoaded() {
    const W = this.world, dg = W.inDungeon ? W.dungeonAt(W.cx, W.cy) : null;
    const add = (list: Mob[]) => { for (const m of list) this.mobs.set(m.id, m); };
    // podziemia: potwory w stałych miejscach z planu poziomu (world.json → interiors[…].dungeon.mobs)
    if (dg) {
      const k = `${W.cx},${W.cy}`;
      if (!this.seededCells.has(k)) { this.seededCells.add(k); add(seedDungeon(dg, W.cx, W.cy, W.size, this.newId)); }
      return;
    }
    for (const c of W.loadedCells()) {
      const k = `${c.cx},${c.cy}`;
      if (this.seededCells.has(k) || quietBiome(c.biome) || !W.gridAt(c.cx, c.cy)) continue;
      this.seededCells.add(k);
      add(seedCell(c, this.spawnMap, this.newId));
    }
  }

  /** aktywny = komórka, w której potwór teraz jest, jest wczytana (potwory gonią przez całą mapę) */
  private active(m: Mob) {
    const C = this.world.size;
    return this.world.mobCell(Math.floor(m.pos[0] / C), Math.floor(m.pos[1] / C));
  }

  /** AI wszystkich aktywnych potworów; zdarzenia (ataki, odrodzenia) trafiają do out */
  /** dodatkowa przeszkoda (Ściana ognia): czy potwór nie może przejść z from do to */
  barrier: ((from: Vec, to: Vec, m: Mob) => boolean) | null = null;
  /** cel zastępczy (żywiołak bohatera): potwór z m.decoy goni i bije jego zamiast bohatera; null – żywiołak zniknął */
  decoy: ((m: Mob) => PlayerSense | null) | null = null;
  /** cios potwora w żywiołaka (zamiast zdarzenia ataku na bohatera) */
  onDecoyHit: ((m: Mob, dmg: number) => void) | null = null;

  update(dt: number, player: { pos: Vec; alive: boolean; h?: number; aggroCap?: number; flying?: boolean }, out: MobEvent[]) {
    this.lastT = this.t;
    this.t += dt;
    this.player = player.pos;
    if (this.net) {
      this.net.update(dt);
      for (const { m } of this.net.all.values()) {
        if (!this.active(m)) continue;
        if (m.state === 'dead' && this.prevState.get(m.id) !== 'dead' && this.prevState.has(m.id)) this.onNetDeath(m);
        this.sounds(m, dt);
      }
      return;
    }
    this.seedLoaded();
    const n0 = out.length;
    // jedna droga (A*) na klatkę – reszta potworów czeka na swoją kolej
    let paths = 1;
    const nav = (a: Vec, b: Vec) => (paths-- > 0 ? navPath(a, b, this.world.mobWalk) : undefined);
    const sense: PlayerSense = this.world.inDungeon ? { ...player, sees: (from) => clearLine(from, player.pos, this.world.sightGlobal, 0) } : player;
    for (const m of this.mobs.values()) {
      if (isSeaMob(m.kind) || !this.active(m)) continue;
      const walk = this.barrier ? (u: number, v: number) => this.world.mobWalk(u, v) && !this.barrier!(m.pos, [u, v], m) : this.world.mobWalk;
      const ds = m.decoy != null && this.decoy ? this.decoy(m) : null;
      if (m.decoy != null && !ds) m.decoy = undefined;
      const k0 = out.length;
      updateMob(m, dt, ds ?? sense, walk, this.rng, out, this.world.heightGlobal, this.world.inDungeon ? undefined : calmZone, nav);
      // cios w żywiołaka: zamiast zdarzenia ataku na bohatera
      if (ds) for (let i = out.length - 1; i >= k0; i--) { const e = out[i]; if (e.type === 'attack' || e.type === 'shoot') { out.splice(i, 1); this.onDecoyHit?.(m, e.dmg); } }
      this.sounds(m, dt);
    }
    const bandits = [...this.mobs.values()].filter((m) => m.kind === 'bandit' && this.active(m));
    if (bandits.length && player.alive) alertCamp(bandits, player.pos, player.flying);
    if (this.world.inDungeon) shamanHeals([...this.mobs.values()].filter((m) => m.kind.startsWith('goblin') && this.active(m)), dt, out);
    // golemy Przesmyku: budzą się po kolei, jeden naraz, gdy bohater podejdzie do posągu
    const golems = [...this.mobs.values()].filter((m) => m.kind === 'golem' && this.active(m));
    if (golems.length) {
      const w = wakeNextGolem(golems, player.pos, player.alive && !player.flying && player.aggroCap !== 0);
      if (w) sfx.sample('ts_budowa_kamien', 0.9, this.dist(w));
    }
    // odrodzenie po 30 s w losowym miejscu swojej komórki
    for (let i = n0; i < out.length; i++) {
      const e = out[i];
      if (e.type !== 'respawn' || e.mob.fixed) continue;
      const p = this.world.gridAt(...e.mob.cell) ? respawnSpot(e.mob, this.spawnMap, [player.pos], this.rng) : null;
      if (p) { e.mob.home = [p[0], p[1]]; e.mob.pos = [p[0], p[1]]; }
    }
  }

  /** na którym morzu pływają rekiny (true – Open Sea) */
  private sharkSea = false;
  /** tafla morza dla rekinów: wczytane komórki – z siatki chodzenia (z marginesem), pozostałe – z mapy świata i listy wysepek */
  private readonly shoal = (u: number, v: number): boolean => {
    const W = this.world, C = W.size, cx = Math.floor(u / C), cy = Math.floor(v / C), c = W.cellAt(cx, cy);
    if (!c || c.frame || !!c.isolated !== W.isolated || (!c.isolated && v > (W.info.seaEnd ?? Infinity) - 40)) return false;      // dalej gęsta mgła
    if (W.isLoaded(cx, cy)) return W.seaGlobal(u, v) && W.seaGlobal(u + 10, v) && W.seaGlobal(u - 10, v) && W.seaGlobal(u, v + 10) && W.seaGlobal(u, v - 10);
    return c.biome === 'sea' && !(W.info.seaIslands ?? []).some(([a, b, r]) => Math.hypot(u - a, v - b) < r + 24);
  };
  /** losowy punkt w prostokącie morza, na którym jest bohater (przybrzeżne albo Open Sea) */
  private readonly anywhere: SharkEnv['anywhere'] = (rng) => {
    const C = this.world.size, sea = this.world.info.cells.filter((c) => c.biome === 'sea' && !c.frame && !!c.isolated === this.world.isolated);
    const x0 = Math.min(...sea.map((c) => c.cx)) * C, x1 = (Math.max(...sea.map((c) => c.cx)) + 1) * C, y0 = (Math.min(...sea.map((c) => c.cy)) - 0.5) * C;
    return [x0 + rng() * (x1 - x0), y0 + rng() * ((this.world.isolated ? (Math.max(...sea.map((c) => c.cy)) + 1) * C : this.world.info.seaEnd ?? y0 + C) - y0)];
  };

  /** rekiny co klatkę; swimming – bohater płynie wpław po morzu. Zwraca rekina, który właśnie ugryzł, albo null */
  updateSharks(dt: number, hero: Vec, swimming: boolean): Mob | null {
    if (this.world.inInterior || !this.world.info.cells.some((c) => c.biome === 'sea')) return null;
    if (this.sharkSea !== this.world.isolated) { this.sharkSea = this.world.isolated; this.sharks.scatter(); }
    return this.sharks.update(dt, { hero, swimming, sea: this.shoal, anywhere: this.anywhere }) ? this.sharks.hunter : null;
  }

  /** brzeg i wysepki (mgła za końcem morza to nie brzeg) */
  private readonly shore = (u: number, v: number): boolean => v < (this.world.info.seaEnd ?? Infinity) - 40 && !this.shoal(u, v);
  /** statek piracki co klatkę (tylko przybrzeżne morze wokół Stilden); strzały pirata trafiają do out */
  updatePirates(dt: number, player: PlayerSense, out: MobEvent[]) {
    if (this.raiderOff || this.world.inInterior || this.world.isolated || !this.world.info.cells.some((c) => c.biome === 'sea' && !c.isolated)) return;
    this.raider.update(dt, { hero: player.pos, alive: player.alive, aggroCap: player.aggroCap, sea: this.shoal, shore: this.shore, anywhere: this.anywhere }, out);
  }

  /** statek: trzy warstwy grafiki poza kontenerem potwora (pirat chodzi między nimi); w kontenerze – pasek zdrowia i znacznik */
  private renderShip(m: Mob, v: MobView, layer: Container, x: number, y: number, hover: boolean) {
    const dead = m.state === 'dead', R = this.raider, [sx, sy] = screenDir(m.face[0], m.face[1]);
    this.shipView ??= new ShipView(layer);
    if (!dead) v.dir = OCT8[((Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) % 8) + 8) % 8];
    v.s.visible = false;
    const at = this.shipView.update(x, y, v.c.zIndex, v.dir, R.along, this.t, this.world.tintAt(m.pos[0], m.pos[1]), dead ? m.deadT : null);
    this.deckAt = { x: Math.round(x) + at.dx, y: Math.round(y) + at.dy, z: at.z };
    const g = v.ring.clear();
    if (!dead && this.target === m.id) { const p = 0.5 + 0.5 * Math.sin(this.t * 6); g.ellipse(0, 0, 96, 48).stroke({ width: 2, color: 0xff2a2a, alpha: 0.5 + 0.4 * p }); }
    // kilwater: krótkie kreski piany za rufą
    if (!dead && m.moving) for (let i = 0; i < 8; i++) {
      const l = Math.hypot(sx, sy) || 1, d = 118 + i * 9 + ((this.t * 20) % 9), w = 6 + i * 2;
      for (const s of [-1, 1]) g.rect(Math.round((-sx / l) * d - (sy / l) * w * s), Math.round((-sy / l) * d * 0.8 + (sx / l) * w * s * 0.5), 3, 1).fill({ color: 0xd2ecf6, alpha: 0.7 - i * 0.08 });
    }
    v.bar.clear();
    const max = mobDef(m).hp;
    v.bar.zIndex = 9;
    if (!dead && (m.hp < max || this.target === m.id || hover)) v.bar.rect(-31, 14, 62, 5).fill(0x0a0706).rect(-30, 15, Math.max(0, Math.round((60 * m.hp) / max)), 3).fill(0xd8384a);
  }

  /** rekin: widać tylko płetwę grzbietową i ślad na wodzie; ranny albo wskazany – pasek zdrowia */
  private renderShark(m: Mob, v: MobView, hover: boolean) {
    const dead = m.state === 'dead', [dx] = screenDir(m.face[0], m.face[1]);
    if (Math.abs(dx) > 0.05) v.dir = dx > 0 ? 'R' : 'L';
    if (v.dir !== 'R' && v.dir !== 'L') v.dir = 'R';
    const k = dead ? Math.max(0, 2 - Math.floor(m.deadT * 3)) : 2, name = `sea_finbig_${v.dir}${k}`;
    if (name !== v.frame) { this.atlas.setFrame(v.s, name); v.frame = name; }
    v.c.alpha = dead ? Math.max(0, 1 - m.deadT) : 1;
    v.s.tint = m.stun > 0 && !dead ? 0xb0b0ff : 0xffffff;
    const g = v.ring.clear(), back = v.dir === 'R' ? -1 : 1;
    if (!dead && this.target === m.id) g.ellipse(0, 0, 13, 6).stroke({ width: 1, color: 0xff2a2a, alpha: 0.9 });
    if (!dead && m.moving) for (let i = 1; i <= 5; i++) {
      const ox = back * i * 4, s = Math.round(i * 0.8);
      g.rect(ox, -s, 1, 1).fill({ color: 0xd2ecf6, alpha: 0.75 - i * 0.12 }).rect(ox, s + 1, 1, 1).fill({ color: 0xd2ecf6, alpha: 0.75 - i * 0.12 });
    }
    g.rect(-3, 0, 7, 1).fill({ color: 0xf0fffc, alpha: 0.8 });
    v.bar.clear();
    const max = mobDef(m).hp;
    if (!dead && (m.hp < max || this.target === m.id || hover)) v.bar.rect(-11, -20, 22, 4).fill(0x0a0706).rect(-10, -19, Math.max(0, Math.round((20 * m.hp) / max)), 2).fill(0xd8384a);
  }

  private dist(m: Mob) { return Math.hypot(m.pos[0] - this.player[0], m.pos[1] - this.player[1]); }

  /** dźwięki potworów: zauważenie gracza (warczenie wilka, jęk zombie), jęki zombie co kilka–kilkanaście sekund */
  private sounds(m: Mob, dt: number) {
    const prev = this.prevState.get(m.id);
    this.prevState.set(m.id, m.state);
    if (m.state === 'dead') return;
    if (m.state === 'chase' && prev !== 'chase' && prev !== undefined) {
      if (m.kind === 'wolf') sfx.sample('wilk_warczenie', 0.9, this.dist(m));
      else if (m.kind === 'zombie') sfx.sample('zombie_jek', 0.9, this.dist(m));
      else if (m.kind === 'bat') sfx.play('squeak');
      else if (m.kind === 'scorpion' && this.dist(m) < 420) sfx.play('burrow');
    }
    if (m.kind === 'zombie') {
      const t = (this.moanT.get(m.id) ?? 4 + this.rng() * 10) - dt;
      if (t <= 0) { sfx.sample('zombie_jek', 0.55, this.dist(m)); this.moanT.set(m.id, 9 + this.rng() * 12); }
      else this.moanT.set(m.id, t);
    }
  }

  /** widoki: pozycja, klatka, pasek HP, znacznik celu */
  render(layer: Container) {
    for (const [id, v] of this.views) {
      const m = this.mobs.get(id);
      if (!m || !this.active(m)) { v.c.destroy({ children: true }); v.g?.destroy(); this.views.delete(id); }
    }
    if (!this.active(this.raider.ship) || this.world.indoors) this.shipView?.hide();
    if (this.world.indoors) return;
    for (const m of this.mobs.values()) {
      if (!this.active(m)) continue;
      let v = this.views.get(m.id);
      if (!v) {
        const c = new Container();
        const ring = new Graphics();
        const sh = this.atlas.sprite('shadow');
        if (m.kind === 'wolf') sh.scale.set(1.3, 1);
        if (m.kind === 'wraith' || m.kind === 'bat' || m.kind === 'butterfly' || isSeaMob(m.kind) || m.kind === 'scorpion' || m.kind === 'worm') sh.visible = false;   // cień w grafice paczki
        const s = new Sprite();
        const bar = new Graphics();
        const label = nameLabel(mobDef(m).name, 0xff8a7a);
        c.addChild(ring, sh, s, bar, label);
        layer.addChild(c);
        v = { label, c, s, bar, ring, frame: '', dir: 'S', form: 0 };
        this.views.set(m.id, v);
      }
      const dead = m.state === 'dead';
      const hover = this.hoverId === m.id && !dead && !m.dormant;
      v.label.visible = hover;
      // po najechaniu myszką: nazwa i punkty zdrowia
      if (hover) { const t = `${mobDef(m).name} · lvl ${m.level} · ${Math.ceil(m.hp)}/${mobDef(m).hp}`; if (v.label.text !== t) v.label.text = t; }
      const strip = stripPack(m);
      // golem: gruz leży do odrodzenia (potem składa się w posąg); inne ciała znikają po CORPSE_TIME
      const keepBody = m.kind === 'golem';
      if (dead && m.deadT > CORPSE_TIME && !keepBody) { v.c.visible = false; if (v.g) v.g.visible = false; continue; }
      v.c.visible = true;
      v.c.alpha = dead && !keepBody ? Math.max(0, Math.min(1, (CORPSE_TIME - m.deadT) / 0.6)) : 1;
      const [x, y] = this.world.toScreenGlobal(m.pos[0], m.pos[1]);
      v.c.position.set(Math.round(x), Math.round(y));
      const lu = m.pos[0] - this.world.cx * this.world.size, lv = m.pos[1] - this.world.cy * this.world.size;
      v.c.zIndex = this.world.deckZ(m.pos[0], m.pos[1]) ?? Math.round(depthOf(lu, lv)) * 10 + (dead ? 3 : 6);
      if (m.kind === 'shark') { this.renderShark(m, v, hover); continue; }
      if (m.kind === 'pirate_ship') { this.renderShip(m, v, layer, x, y, hover); continue; }
      if (m.kind === 'pirate') {
        const D = this.deckAt, S = this.raider.ship;
        if (!this.active(S)) { v.c.visible = false; continue; }
        if (S.state === 'dead') v.c.alpha = Math.max(0, Math.min(1, (SINK_TIME - 1 - S.deadT) / 0.8));       // tonie razem ze statkiem
        v.c.position.set(D.x, D.y); v.c.zIndex = D.z;
      }
      // klatka
      const sheet = this.sheetOf(m);
      const [sdx, sdy] = screenDir(m.face[0], m.face[1]);
      let name: string, flip: boolean;
      const act = m.atkT >= 0 ? (m.atkT < 0.15 ? 'atk0' : 'atk1') : m.moving ? `walk${Math.floor(this.t * 9 + m.id) % 4}` : `idle${Math.floor(this.t * 1.5 + m.id * 0.37) % 2}`;
      const oct8 = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
      const meta = strip ? stripMeta(strip) : null;
      if (strip && meta) {
        // pająki i golem z paczek pasków: klatka wg animacji i czasów z JSON-u paczki
        if (!dead && (!m.dormant || MOBS[m.kind].burrow)) v.dir = OCT8[oct8];
        else if (m.dormant && m.kind === 'golem') v.dir = 'S';
        name = `${strip}_${v.dir}_${this.stripIndex(m, meta, v)}`;
        flip = false;
      } else if (m.kind === 'skeleton' && this.skel8) {
        // szkielet z paczki: 8 kierunków bez odbić; co 5 s w spoczynku obrót czaszki, po śmierci rozpad na kości
        if (!dead) v.dir = OCT8[oct8];
        const ph = (this.t + m.id * 0.37) % 5;
        const a8 = dead ? `fall${Math.min(7, Math.floor(m.deadT * 10))}` : !m.moving && m.atkT < 0 && ph < 0.8 ? `spin${Math.floor(ph * 10)}` : act;
        name = `skeleton_${v.dir}_${a8}`;
        flip = false;
      } else if (m.kind === 'wolf' && this.pack8.wolf) {
        // wilk z paczki: idle 4, chód 8, atak 6, śmierć 6 klatek
        if (!dead) v.dir = OCT8[oct8];
        const n = (a: 'idle' | 'walk' | 'attack' | 'death') => wolfFrameCount(a);
        const a8 = dead ? `fall${Math.min(n('death') - 1, Math.floor(m.deadT * 8))}`
          : m.atkT >= 0 ? `atk${Math.min(n('attack') - 1, Math.floor((m.atkT / ATTACK_ANIM) * n('attack')))}`
          : m.moving ? `walk${Math.floor(this.t * 10 + m.id) % n('walk')}` : `idle${Math.floor(this.t * 5 + m.id) % n('idle')}`;
        name = `wolf_${v.dir}_${a8}`;
        flip = false;
      } else if (m.kind === 'zombie' && this.pack8.zombie) {
        // zombie z paczki: 8 kierunków, po śmierci 8 klatek upadku, potem leży
        if (!dead) v.dir = OCT8[oct8];
        const a8 = dead ? (m.deadT < 0.8 ? `fall${Math.min(7, Math.floor(m.deadT * 10))}` : 'dead') : act;
        name = `zombie_${v.dir}_${a8}`;
        flip = false;
      } else if (dead) {
        // szkielet: przewraca się i rozpada na kupkę kości
        name = m.kind === 'skeleton' && m.deadT > 0.3 ? 'skeleton_bones' : `${m.kind}_dead`;
        flip = sdx < 0;
      }
      else if (m.kind === 'wolf') { name = `wolf_E_${act}`; flip = sdx < 0; }
      else {
        const oct = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
        name = `${m.kind}_${OCT_DIR[oct]}_${act}`;
        flip = oct >= 3 && oct <= 5;
      }
      // robal jest dłuższy niż kafel: głębia od najniższego punktu klatki, inaczej pasy piasku przed środkiem ciała ucinały ogon
      if (m.kind === 'worm') { const [, , , h, , py] = sheet.frame(name); v.c.zIndex += (2 * Math.max(0, h - py) + 16) * 10; }
      if (name !== v.frame) {
        sheet.setFrame(v.s, name); v.frame = name;
        if (m.kind === 'skeleton' && /_walk[13]$/.test(name)) sfx.sample('szkielet_krok', 0.5, this.dist(m));
      }
      v.s.scale.x = flip ? -1 : 1;
      if ((m.frozen ?? 0) > 0 && !dead) v.s.tint = 0x8ad0ff; else if (m.stun > 0 && !dead) v.s.tint = 0xb0b0ff; else if ((m.curse ?? 0) > 0 && !dead) v.s.tint = 0xc8a0f0; else v.s.tint = this.world.tintAt(m.pos[0], m.pos[1]);
      this.glow(m, v, strip, name);
      // pasek HP i znacznik celu
      const def = mobDef(m);
      const top = BAR_TOP[m.kind] ?? (m.kind === 'golem' ? -104 : m.kind === 'bandit' ? (m.variant === 'archer' ? -76 : -68) : m.kind === 'spider' ? -70 : m.kind === 'wolf' && this.pack8.wolf ? -58 : Math.round((m.kind === 'wolf' ? -38 : -70) * MOB_SCALE));
      v.bar.clear();
      if (!dead && !m.dormant && (m.hp < def.hp || this.target === m.id || hover)) {
        v.bar.rect(-11, top, 22, 4).fill(0x0a0706);
        v.bar.rect(-10, top + 1, Math.max(0, Math.round((20 * m.hp) / def.hp)), 2).fill(0xd8384a);
      }
      v.ring.clear();
      if (!dead && this.target === m.id) {
        // wyraźny czerwony okrąg pod atakowanym celem: wypełnienie, gruby pierścień i pulsujący zewnętrzny
        const big = m.kind === 'golem' ? 2.1 : m.kind === 'spider' || m.kind === 'scorpion' ? 1.8 : m.kind === 'worm' ? 2.4 : m.kind === 'wolf' ? 17 / 13 : 1;
        const rx = Math.round(13 * big * MOB_SCALE), ry = Math.round(6 * big * MOB_SCALE), p = 0.5 + 0.5 * Math.sin(this.t * 6);
        v.ring.ellipse(0, 0, rx, ry).fill({ color: 0xff2020, alpha: 0.22 })
          .ellipse(0, 0, rx, ry).stroke({ width: 2, color: 0xff2a2a, alpha: 0.95 })
          .ellipse(0, 0, rx + 3 + p * 2, ry + 1.5 + p).stroke({ width: 1, color: 0xff6a4a, alpha: 0.35 + 0.4 * p });
      }
    }
  }

  /** numer klatki paczki pasków dla stanu potwora (posąg, przebudzenie, chód, atak, śmierć, składanie z gruzu) */
  private stripIndex(m: Mob, M: NonNullable<ReturnType<typeof stripMeta>>, v: MobView): number {
    const ph = m.id * 0.37;
    // wampir: rusza – zamienia się w nietoperza, staje – wraca do postaci; atakuje zawsze w postaci
    if (M.animations.transform) {
      const dt = Math.min(0.1, this.t - this.lastT);
      v.form = m.state === 'dead' || m.atkT >= 0 ? 0 : Math.max(0, Math.min(TRANSFORM, v.form + (m.moving ? dt : -dt)));
      if (m.atkT < 0 && m.state !== 'dead' && v.form > 0 && v.form < TRANSFORM) return M.animations.transform[v.form < TRANSFORM / 2 ? 0 : 1];
      if (v.form >= TRANSFORM) return stripFrame(M, 'walk', this.t + ph, true);
    }
    if (m.state === 'dead') {
      const resp = MOBS[m.kind].respawn ?? 0;
      // golem: ostatnia sekunda przed odrodzeniem – śmierć od tyłu (gruz składa się w posąg)
      if (m.kind === 'golem' && resp && m.deadT > resp - GOLEM_BREAK_TIME) return stripFrame(M, 'death', resp - m.deadT, false);
      return stripFrame(M, 'death', m.deadT, false);
    }
    if (m.dormant && MOBS[m.kind].burrow) {
      // skorpion: zakopuje się, potem kopczyk – w miejscu albo sunący
      if (v.digAt == null) v.digAt = v.frame && !v.frame.includes('undefined') ? this.t : -9;
      const t = this.t - v.digAt;
      return t < DIG_TIME ? stripFrame(M, 'dig', t, false) : m.moving ? stripFrame(M, 'burrow', this.t + ph, true) : M.animations.dormant[0];
    }
    v.digAt = undefined;
    if (m.dormant) return M.animations.dormant?.[0] ?? 0;
    if (m.wakeT != null && m.wakeT >= 0) return stripFrame(M, 'awaken', (m.wakeT / wakeTime(m.kind)) * animLength(M, 'awaken'), false);
    if (m.atkT >= 0) {
      const len = mobDef(m).atkAnim ?? ATTACK_ANIM;
      return stripFrame(M, 'attack', (m.atkT / len) * animLength(M, 'attack'), false);
    }
    // bandyta: wstaje od ogniska, siada, siedzi (kiwa głową)
    if (m.riseT != null && m.riseT >= 0) return stripFrame(M, 'stand_up', (m.riseT / RISE_TIME) * animLength(M, 'stand_up'), false);
    if (m.seated) return (m.sitT ?? 0) < SIT_TIME ? stripFrame(M, 'sit_down', m.sitT ?? 0, false) : stripFrame(M, 'sit_idle', this.t + ph, true);
    if (m.moving && !M.animations.transform) return stripFrame(M, 'walk', this.t + ph, true);
    return stripFrame(M, 'idle', this.t + ph, true);
  }

  /** poświata klatki (piksele świecące) w warstwie nad nocnym filtrem */
  private glow(m: Mob, v: MobView, strip: StripPack | null, name: string) {
    const gs = strip && this.glowLayer ? stripSheet(strip)?.glow : null;
    if (!gs) { if (v.g) v.g.visible = false; return; }
    if (!v.g) { v.g = new Sprite(); this.glowLayer!.addChild(v.g); }
    v.g.visible = v.c.visible && !(m.kind === 'golem' && m.dormant);
    v.g.position.set(v.c.x, v.c.y);
    v.g.alpha = v.c.alpha;
    if (v.gFrame !== name) { gs.setFrame(v.g, name); v.gFrame = name; }
  }

  /** potwór pod punktem widoku (piksele obrazu komórki) – żywy, najbliższy przodem */
  at(wx: number, wy: number): Mob | null {
    let best: Mob | null = null, bestZ = -Infinity;
    for (const [id, v] of this.views) {
      const m = this.mobs.get(id);
      if (!m || m.state === 'dead' || m.dormant || !v.c.visible) continue;
      if (m.kind === 'pirate_ship') { if (this.shipView?.hit(wx, wy) && v.c.zIndex > bestZ) { best = m; bestZ = v.c.zIndex; } continue; }
      const [, , w, h, px, py] = m.kind === 'shark' ? [0, 0, 16, 18, 8, 14] : this.sheetOf(m).frame(v.frame);
      const x0 = v.c.x - (v.s.scale.x < 0 ? w - px : px) - 2, y0 = v.c.y - py - 2;
      if (wx >= x0 && wx <= x0 + w + 4 && wy >= y0 && wy <= y0 + h + 4 && v.c.zIndex > bestZ) { best = m; bestZ = v.c.zIndex; }
    }
    return best;
  }

  /** widok potwora (do konturu) */
  view(id: number): MobView | undefined { return this.views.get(id); }

  /** wszyscy aktywni (żywi) – do testów i podpowiedzi */
  alive(): Mob[] { return [...this.mobs.values()].filter((m) => this.active(m) && m.state !== 'dead' && !m.dormant); }

  /** po śmierci gracza: ścigające potwory wracają na swoje miejsca (od razu – mogły odejść daleko) */
  calmDown() {
    if (this.net) return;                                   // serwer uspokaja sam
    for (const m of this.mobs.values()) if (!isSeaMob(m.kind)) calmMob(m);
  }
}
