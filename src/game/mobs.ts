// Potwory w świecie: rozmieszczenie (30 na komórkę poza miastem), AI, widok (sprite, cień, pasek HP), trafianie myszą.
import { BALANCE } from '../data/balance';
import { calmZone, CAMPS, CAMP_SEATS, campPoint } from '../data/structures';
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
import { alertCamp, calmMob, makeBandit, mobDef, RISE_TIME, SIT_TIME, GOLEM_BREAK_TIME, GOLEM_WAKE_TIME, wakeNextGolem, shamanHeals,
  ATTACK_ANIM, CORPSE_TIME, MOBS, makeMob, pickKind, seeded, spawnPoints, updateMob, type Mob, type MobEvent, type PlayerSense, type Rng, type Vec,
} from '../logic/combat';
import type { Atlas } from '../render/atlas';
import type { World } from '../world/world';
import { clearLine, navPath } from '../logic/nav';
import { SharkPack, type SharkEnv } from '../logic/sharks';

export const MOBS_PER_CELL = BALANCE.mobsPerCell;
const OCT_DIR = ['E', 'SE', 'S', 'SE', 'E', 'NE', 'N', 'NE'] as const;

interface MobView { label: Text; c: Container; s: Sprite; bar: Graphics; ring: Graphics; frame: string; dir: string;
  /** poświata (oczy i runy golema, jad pająka) – w warstwie nad nocnym filtrem */
  g?: Sprite; gFrame?: string;
  /** wampir: postęp przemiany w nietoperza (s, 0 – postać, TRANSFORM – lot) */
  form: number }

/** czas przemiany wampira w nietoperza (2 klatki paczki) */
const TRANSFORM = 0.28;
const DUNGEON_PACKS: Partial<Record<Mob['kind'], StripPack>> = { vampire: 'vampire', wraith: 'wraith', bat: 'bat', goblin: 'goblin', goblin_sniper: 'goblin_sniper', goblin_shaman: 'goblin_shaman' };
/** wysokość paska zdrowia nad stopami i wielkość znacznika celu */
const BAR_TOP: Partial<Record<Mob['kind'], number>> = { vampire: -70, wraith: -78, bat: -54, goblin: -48, goblin_sniper: -50, goblin_shaman: -58 };

/** paczka grafik potwora z paczek „pasek klatek na kierunek” (pająki, golem) */
const stripPack = (m: Mob): StripPack | null => m.kind === 'golem' ? 'golem' : m.kind === 'spider' ? `spider_${m.variant ?? 'cave'}` as StripPack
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
    this.sharks = new SharkPack(this.nextId, this.rng);
    for (const m of this.sharks.sharks) { this.mobs.set(m.id, m); this.nextId++; }
    this.skel8 = 'eightDir' in this.sheets.skeleton;
    this.pack8 = { wolf: 'eightDir' in this.sheets.wolf, skeleton: this.skel8, zombie: 'eightDir' in this.sheets.zombie };
  }

  /** arkusz klatek potwora (pająki i golem – z paczek pasków, budowane przy pierwszym użyciu) */
  sheetOf(m: Mob): CharSheet {
    const p = stripPack(m);
    if (p) { const st = stripSheet(p); if (st) return st.sheet; }
    return this.sheets[m.kind as 'wolf'] ?? this.sheets.wolf;
  }

  /** rozmieszczenie potworów w nowo wczytanych komórkach (raz na komórkę, deterministycznie) */
  private seedLoaded() {
    const C = this.world.size;
    // podziemia: potwory w stałych miejscach z planu poziomu (world.json → interiors[…].dungeon.mobs)
    const dg = this.world.inDungeon ? this.world.dungeonAt(this.world.cx, this.world.cy) : null;
    if (dg) {
      const { cx, cy } = this.world, k = `${cx},${cy}`;
      if (!this.seededCells.has(k)) {
        this.seededCells.add(k);
        for (const s of dg.mobs) {
          const m = makeMob(this.nextId++, s.kind as Mob['kind'], [cx, cy], [cx * C + s.u, cy * C + s.v]);
          m.fixed = true; m.wanderT = (m.id % 7) * 0.6;
          this.mobs.set(m.id, m);
        }
      }
      return;
    }
    for (const c of this.world.loadedCells()) {
      const k = `${c.cx},${c.cy}`;
      if (this.seededCells.has(k) || c.biome === 'interior' || c.biome === 'town' || c.biome === 'peaks') continue;
      const g = this.world.gridAt(c.cx, c.cy);
      if (!g) continue;
      this.seededCells.add(k);
      // północ: pająki w legowiskach, golemy na posągach – stałe miejsca z world.json (bez losowania)
      const N = this.world.info.north;
      if (c.biome === 'hollows' || c.biome === 'pass') {
        for (const l of N?.lairs ?? []) {
          if (l.cx !== c.cx || l.cy !== c.cy) continue;
          const m = makeMob(this.nextId++, 'spider', [c.cx, c.cy], [c.cx * C + l.u, c.cy * C + l.v]);
          m.variant = l.kind; m.fixed = true; m.wanderT = (m.id % 7) * 0.6;
          this.mobs.set(m.id, m);
        }
        for (const st of N?.statues ?? []) {
          if (st.cx !== c.cx || st.cy !== c.cy) continue;
          const m = makeMob(this.nextId++, 'golem', [c.cx, c.cy], [c.cx * C + st.u, c.cy * C + st.v]);
          m.order = st.order;
          this.mobs.set(m.id, m);
        }
        continue;
      }
      const rng = seeded(c.cx * 7919 + c.cy * 104729 + 17);
      const walk = (u: number, v: number) => this.world.landAt(g, u, v) && !this.world.onIsland(c.cx * C + u, c.cy * C + v) &&
        !calmZone(c.cx * C + u, c.cy * C + v);
      // cmentarzysko: 2/3 potworów komórki w ogrodzeniu
      const cem = this.cemIn(c.cx, c.cy);
      const pts = cem
        ? [...spawnPoints(C, Math.ceil(MOBS_PER_CELL * 2 / 3), (u, v) => walk(u, v) && cem(u, v), rng, 40), ...spawnPoints(C, Math.floor(MOBS_PER_CELL / 3), walk, rng)]
        : spawnPoints(C, MOBS_PER_CELL, walk, rng);
      for (const p of pts) {
        const kind = pickKind(c.biome, rng());
        if (!kind) continue;
        const m = makeMob(this.nextId++, kind, [c.cx, c.cy], [c.cx * C + p[0], c.cy * C + p[1]]);
        m.wanderT = rng() * 4;
        this.mobs.set(m.id, m);
      }
      // obozy bandytów: trzech przy ognisku – łucznik i dwóch z maczugami
      CAMPS.forEach((camp, k) => {
        if (Math.floor(camp.g[0] / C) !== c.cx || Math.floor(camp.g[1] / C) !== c.cy) return;
        const fire = campPoint(camp, 'fire');
        CAMP_SEATS.forEach((seat, i) => {
          const m = makeBandit(this.nextId++, [c.cx, c.cy], campPoint(camp, seat), fire, k, i === 0);
          this.mobs.set(m.id, m);
        });
      });
    }
  }

  /** aktywny = komórka, w której potwór teraz jest, jest wczytana (potwory gonią przez całą mapę) */
  private active(m: Mob) {
    const C = this.world.size;
    return this.world.mobCell(Math.floor(m.pos[0] / C), Math.floor(m.pos[1] / C));
  }

  /** test „w ogrodzeniu cmentarza” (lokalne u, v komórki cx, cy), null gdy cmentarz nie sięga tej komórki */
  private cemIn(cx: number, cy: number): ((u: number, v: number) => boolean) | null {
    const z = this.world.info.cemetery, C = this.world.size;
    if (!z || z.u1 < cx * C || z.u0 > (cx + 1) * C || z.v1 < cy * C || z.v0 > (cy + 1) * C) return null;
    return (u, v) => { const gu = cx * C + u, gv = cy * C + v; return gu > z.u0 + 24 && gu < z.u1 - 24 && gv > z.v0 + 24 && gv < z.v1 - 24; };
  }

  /** losowe przechodnie miejsce w komórce domowej, z dala od gracza (zombie cmentarza – w ogrodzeniu) */
  private randomSpot(m: Mob, player: Vec): Vec | null {
    const C = this.world.size, [cx, cy] = m.cell;
    const g = this.world.gridAt(cx, cy);
    if (!g) return null;
    const cem = m.kind === 'zombie' ? this.cemIn(cx, cy) : null;
    for (let i = 0; i < 120; i++) {
      const u = 48 + this.rng() * (C - 96), v = 48 + this.rng() * (C - 96);
      if (cem && i < 100 && !cem(u, v)) continue;
      const p: Vec = [cx * C + u, cy * C + v];
      if (this.world.landAt(g, u, v) && !this.world.onIsland(p[0], p[1]) && !calmZone(p[0], p[1]) && Math.hypot(p[0] - player[0], p[1] - player[1]) > 256) return p;
    }
    return null;
  }

  /** AI wszystkich aktywnych potworów; zdarzenia (ataki, odrodzenia) trafiają do out */
  /** dodatkowa przeszkoda (Ściana ognia): czy potwór nie może przejść z from do to */
  barrier: ((from: Vec, to: Vec, m: Mob) => boolean) | null = null;

  update(dt: number, player: { pos: Vec; alive: boolean; h?: number; aggroCap?: number }, out: MobEvent[]) {
    this.lastT = this.t;
    this.t += dt;
    this.seedLoaded();
    const n0 = out.length;
    this.player = player.pos;
    // jedna droga (A*) na klatkę – reszta potworów czeka na swoją kolej
    let paths = 1;
    const nav = (a: Vec, b: Vec) => (paths-- > 0 ? navPath(a, b, this.world.mobWalk) : undefined);
    const sense: PlayerSense = this.world.inDungeon ? { ...player, sees: (from) => clearLine(from, player.pos, this.world.sightGlobal, 0) } : player;
    for (const m of this.mobs.values()) {
      if (m.kind === 'shark' || !this.active(m)) continue;
      const walk = this.barrier ? (u: number, v: number) => this.world.mobWalk(u, v) && !this.barrier!(m.pos, [u, v], m) : this.world.mobWalk;
      updateMob(m, dt, sense, walk, this.rng, out, this.world.heightGlobal, this.world.inDungeon ? undefined : calmZone, nav);
      this.sounds(m, dt);
    }
    const bandits = [...this.mobs.values()].filter((m) => m.kind === 'bandit' && this.active(m));
    if (bandits.length && player.alive) alertCamp(bandits, player.pos);
    if (this.world.inDungeon) shamanHeals([...this.mobs.values()].filter((m) => m.kind.startsWith('goblin') && this.active(m)), dt, out);
    // golemy Przesmyku: budzą się po kolei, jeden naraz, gdy bohater podejdzie do posągu
    const golems = [...this.mobs.values()].filter((m) => m.kind === 'golem' && this.active(m));
    if (golems.length) {
      const w = wakeNextGolem(golems, player.pos, player.alive && player.aggroCap !== 0);
      if (w) sfx.sample('ts_budowa_kamien', 0.9, this.dist(w));
    }
    // odrodzenie po 30 s w losowym miejscu swojej komórki
    for (let i = n0; i < out.length; i++) {
      const e = out[i];
      if (e.type !== 'respawn' || e.mob.fixed) continue;
      const p = this.randomSpot(e.mob, player.pos);
      if (p) { e.mob.home = [p[0], p[1]]; e.mob.pos = [p[0], p[1]]; }
    }
  }

  /** tafla morza dla rekinów: wczytane komórki – z siatki chodzenia (z marginesem), pozostałe – z mapy świata i listy wysepek */
  private readonly shoal = (u: number, v: number): boolean => {
    const W = this.world, C = W.size, cx = Math.floor(u / C), cy = Math.floor(v / C), c = W.cellAt(cx, cy);
    if (!c || (!c.isolated && v > (W.info.seaEnd ?? Infinity) - 40)) return false;      // dalej gęsta mgła
    if (W.isLoaded(cx, cy)) return W.seaGlobal(u, v) && W.seaGlobal(u + 10, v) && W.seaGlobal(u - 10, v) && W.seaGlobal(u, v + 10) && W.seaGlobal(u, v - 10);
    return c.biome === 'sea' && !(W.info.seaIslands ?? []).some(([a, b, r]) => Math.hypot(u - a, v - b) < r + 24);
  };
  /** losowy punkt w prostokącie morza: wszystkie kolumny świata, od wybrzeża do końca morza */
  private readonly anywhere: SharkEnv['anywhere'] = (rng) => {
    const C = this.world.size, sea = this.world.info.cells.filter((c) => c.biome === 'sea');
    const x0 = Math.min(...sea.map((c) => c.cx)) * C, x1 = (Math.max(...sea.map((c) => c.cx)) + 1) * C, y0 = (Math.min(...sea.map((c) => c.cy)) - 0.5) * C;
    return [x0 + rng() * (x1 - x0), y0 + rng() * ((this.world.info.seaEnd ?? y0 + C) - y0)];
  };

  /** rekiny co klatkę; swimming – bohater płynie wpław po morzu. Zwraca rekina, który właśnie ugryzł, albo null */
  updateSharks(dt: number, hero: Vec, swimming: boolean): Mob | null {
    if (this.world.inInterior || !this.world.info.cells.some((c) => c.biome === 'sea')) return null;
    return this.sharks.update(dt, { hero, swimming, sea: this.shoal, anywhere: this.anywhere }) ? this.sharks.hunter : null;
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
    const max = MOBS.shark.hp;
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
    if (this.world.indoors) return;
    for (const m of this.mobs.values()) {
      if (!this.active(m)) continue;
      let v = this.views.get(m.id);
      if (!v) {
        const c = new Container();
        const ring = new Graphics();
        const sh = this.atlas.sprite('shadow');
        if (m.kind === 'wolf') sh.scale.set(1.3, 1);
        if (m.kind === 'wraith' || m.kind === 'bat' || m.kind === 'shark') sh.visible = false;   // cień w grafice paczki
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
      if (hover) { const t = `${mobDef(m).name} ${Math.ceil(m.hp)}/${MOBS[m.kind].hp}`; if (v.label.text !== t) v.label.text = t; }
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
      // klatka
      const sheet = this.sheetOf(m);
      const [sdx, sdy] = screenDir(m.face[0], m.face[1]);
      let name: string, flip: boolean;
      const act = m.atkT >= 0 ? (m.atkT < 0.15 ? 'atk0' : 'atk1') : m.moving ? `walk${Math.floor(this.t * 9 + m.id) % 4}` : `idle${Math.floor(this.t * 1.5 + m.id * 0.37) % 2}`;
      const oct8 = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
      const meta = strip ? stripMeta(strip) : null;
      if (strip && meta) {
        // pająki i golem z paczek pasków: klatka wg animacji i czasów z JSON-u paczki
        if (!dead && !m.dormant) v.dir = OCT8[oct8];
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
      if (name !== v.frame) {
        sheet.setFrame(v.s, name); v.frame = name;
        if (m.kind === 'skeleton' && /_walk[13]$/.test(name)) sfx.sample('szkielet_krok', 0.5, this.dist(m));
      }
      v.s.scale.x = flip ? -1 : 1;
      if ((m.frozen ?? 0) > 0 && !dead) v.s.tint = 0x8ad0ff; else if (m.stun > 0 && !dead) v.s.tint = 0xb0b0ff; else if ((m.curse ?? 0) > 0 && !dead) v.s.tint = 0xc8a0f0; else v.s.tint = this.world.tintAt(m.pos[0], m.pos[1]);
      this.glow(m, v, strip, name);
      // pasek HP i znacznik celu
      const def = MOBS[m.kind];
      const top = BAR_TOP[m.kind] ?? (m.kind === 'golem' ? -104 : m.kind === 'bandit' ? (m.variant === 'archer' ? -76 : -68) : m.kind === 'spider' ? -70 : m.kind === 'wolf' && this.pack8.wolf ? -58 : Math.round((m.kind === 'wolf' ? -38 : -70) * MOB_SCALE));
      v.bar.clear();
      if (!dead && !m.dormant && (m.hp < def.hp || this.target === m.id || hover)) {
        v.bar.rect(-11, top, 22, 4).fill(0x0a0706);
        v.bar.rect(-10, top + 1, Math.max(0, Math.round((20 * m.hp) / def.hp)), 2).fill(0xd8384a);
      }
      v.ring.clear();
      if (!dead && this.target === m.id) {
        // wyraźny czerwony okrąg pod atakowanym celem: wypełnienie, gruby pierścień i pulsujący zewnętrzny
        const big = m.kind === 'golem' ? 2.1 : m.kind === 'spider' ? 1.8 : m.kind === 'wolf' ? 17 / 13 : 1;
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
    if (m.dormant) return M.animations.dormant?.[0] ?? 0;
    if (m.wakeT != null && m.wakeT >= 0) return stripFrame(M, 'awaken', (m.wakeT / GOLEM_WAKE_TIME) * animLength(M, 'awaken'), false);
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
    for (const m of this.mobs.values()) if (m.kind !== 'shark') calmMob(m);
  }
}
