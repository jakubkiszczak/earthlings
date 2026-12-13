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

/** potwory o 20% większe od postaci */
const MOB_SCALE = 1.2;
import { calmMob,
  ATTACK_ANIM, CORPSE_TIME, MOBS, makeMob, pickKind, seeded, spawnPoints, updateMob, type Mob, type MobEvent, type MobKind, type Rng, type Vec,
} from '../logic/combat';
import type { Atlas } from '../render/atlas';
import type { World } from '../world/world';

export const MOBS_PER_CELL = BALANCE.mobsPerCell;
const OCT_DIR = ['E', 'SE', 'S', 'SE', 'E', 'NE', 'N', 'NE'] as const;

interface MobView { label: Text; c: Container; s: Sprite; bar: Graphics; ring: Graphics; frame: string; dir: string }

export class MobManager {
  /** potwór pod kursorem (pokazuje nazwę) */
  hoverId: number | null = null;
  readonly mobs = new Map<number, Mob>();
  private readonly views = new Map<number, MobView>();
  private readonly seededCells = new Set<string>();
  private readonly sheets: Record<MobKind, CharSheet>;
  /** szkielet z paczki NPC (8 kierunków, obrót czaszki, rozpad na kości) – natywnie, bez skali */
  private readonly skel8: boolean;
  /** potwory z paczek 8-kierunkowych */
  private readonly pack8: Record<MobKind, boolean>;
  private nextId = 1;
  /** dźwięki: poprzedni stan potwora (zauważenie gracza), czas do jęku zombie, pozycja gracza */
  private readonly prevState = new Map<number, string>();
  private readonly moanT = new Map<number, number>();
  private player: Vec = [0, 0];
  private readonly rng: Rng = seeded(Date.now() & 0xffff);
  target: number | null = null;
  private t = 0;

  constructor(private readonly world: World, private readonly atlas: Atlas) {
    // potwory o 20% większe od postaci: klatki rysowane natywnie w skali K × 1,2
    // paczki (wilk, szkielet, zombie: 8 kierunków, natywnie); bez paczek – generator kodem w skali K × 1,2
    this.sheets = withScale(K * MOB_SCALE, () => ({
      wolf: wolfSheet() ?? new CharSheet(wolfFrames()),
      skeleton: npcSheet('szkielet', 'skeleton') ?? new CharSheet({ race: 'human', cls: 'warrior', hair: 'bald', build: 'thin', beard: 'none', kind: 'skeleton' }, 'skeleton'),
      zombie: npcSheet('zombie', 'zombie') ?? new CharSheet({ race: 'human', cls: 'warrior', hair: 'black', build: 'stocky', beard: 'none', kind: 'zombie' }, 'zombie'),
    }));
    this.skel8 = 'eightDir' in this.sheets.skeleton;
    this.pack8 = { wolf: 'eightDir' in this.sheets.wolf, skeleton: this.skel8, zombie: 'eightDir' in this.sheets.zombie };
  }

  sheet(kind: MobKind) { return this.sheets[kind]; }

  /** rozmieszczenie potworów w nowo wczytanych komórkach (raz na komórkę, deterministycznie) */
  private seedLoaded() {
    const C = this.world.size;
    for (const c of this.world.loadedCells()) {
      const k = `${c.cx},${c.cy}`;
      if (this.seededCells.has(k) || c.biome === 'interior' || c.biome === 'town') continue;
      const g = this.world.gridAt(c.cx, c.cy);
      if (!g) continue;
      this.seededCells.add(k);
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
    }
  }

  /** aktywny = komórka, w której potwór teraz jest, jest wczytana (potwory gonią przez całą mapę) */
  private active(m: Mob) {
    const C = this.world.size;
    return !this.world.inInterior && this.world.isLoaded(Math.floor(m.pos[0] / C), Math.floor(m.pos[1] / C));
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
  update(dt: number, player: { pos: Vec; alive: boolean; h?: number }, out: MobEvent[]) {
    this.t += dt;
    this.seedLoaded();
    const n0 = out.length;
    this.player = player.pos;
    for (const m of this.mobs.values()) {
      if (!this.active(m)) continue;
      updateMob(m, dt, player, this.world.landGlobal, this.rng, out, this.world.heightGlobal, calmZone);
      this.sounds(m, dt);
    }
    // odrodzenie po 30 s w losowym miejscu swojej komórki
    for (let i = n0; i < out.length; i++) {
      const e = out[i];
      if (e.type !== 'respawn') continue;
      const p = this.randomSpot(e.mob, player.pos);
      if (p) { e.mob.home = [p[0], p[1]]; e.mob.pos = [p[0], p[1]]; }
    }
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
      if (!m || !this.active(m)) { v.c.destroy({ children: true }); this.views.delete(id); }
    }
    if (this.world.inInterior) return;
    for (const m of this.mobs.values()) {
      if (!this.active(m)) continue;
      let v = this.views.get(m.id);
      if (!v) {
        const c = new Container();
        const ring = new Graphics();
        const sh = this.atlas.sprite('shadow');
        if (m.kind === 'wolf') sh.scale.set(1.3, 1);
        const s = new Sprite();
        const bar = new Graphics();
        const label = nameLabel(MOBS[m.kind].name, 0xff8a7a);
        c.addChild(ring, sh, s, bar, label);
        layer.addChild(c);
        v = { label, c, s, bar, ring, frame: '', dir: 'S' };
        this.views.set(m.id, v);
      }
      const dead = m.state === 'dead';
      const hover = this.hoverId === m.id && !dead;
      v.label.visible = hover;
      // po najechaniu myszką: nazwa i punkty zdrowia
      if (hover) { const t = `${MOBS[m.kind].name} ${Math.ceil(m.hp)}/${MOBS[m.kind].hp}`; if (v.label.text !== t) v.label.text = t; }
      if (dead && m.deadT > CORPSE_TIME) { v.c.visible = false; continue; }
      v.c.visible = true;
      v.c.alpha = dead ? Math.max(0, Math.min(1, (CORPSE_TIME - m.deadT) / 0.6)) : 1;
      const [x, y] = this.world.toScreenGlobal(m.pos[0], m.pos[1]);
      v.c.position.set(Math.round(x), Math.round(y));
      const lu = m.pos[0] - this.world.cx * this.world.size, lv = m.pos[1] - this.world.cy * this.world.size;
      v.c.zIndex = Math.round(depthOf(lu, lv)) * 10 + (dead ? 3 : 6);
      // klatka
      const sheet = this.sheets[m.kind];
      const [sdx, sdy] = screenDir(m.face[0], m.face[1]);
      let name: string, flip: boolean;
      const act = m.atkT >= 0 ? (m.atkT < 0.15 ? 'atk0' : 'atk1') : m.moving ? `walk${Math.floor(this.t * 9 + m.id) % 4}` : `idle${Math.floor(this.t * 1.5 + m.id * 0.37) % 2}`;
      const oct8 = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
      if (m.kind === 'skeleton' && this.skel8) {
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
      if (m.stun > 0 && !dead) v.s.tint = 0xb0b0ff; else v.s.tint = 0xffffff;
      // pasek HP i znacznik celu
      const def = MOBS[m.kind];
      const top = m.kind === 'wolf' && this.pack8.wolf ? -58 : Math.round((m.kind === 'wolf' ? -38 : -70) * MOB_SCALE);
      v.bar.clear();
      if (!dead && (m.hp < def.hp || this.target === m.id || hover)) {
        v.bar.rect(-11, top, 22, 4).fill(0x0a0706);
        v.bar.rect(-10, top + 1, Math.max(0, Math.round((20 * m.hp) / def.hp)), 2).fill(0xd8384a);
      }
      v.ring.clear();
      if (!dead && this.target === m.id) {
        // wyraźny czerwony okrąg pod atakowanym celem: wypełnienie, gruby pierścień i pulsujący zewnętrzny
        const rx = Math.round((m.kind === 'wolf' ? 17 : 13) * MOB_SCALE), ry = Math.round((m.kind === 'wolf' ? 7 : 6) * MOB_SCALE), p = 0.5 + 0.5 * Math.sin(this.t * 6);
        v.ring.ellipse(0, 0, rx, ry).fill({ color: 0xff2020, alpha: 0.22 })
          .ellipse(0, 0, rx, ry).stroke({ width: 2, color: 0xff2a2a, alpha: 0.95 })
          .ellipse(0, 0, rx + 3 + p * 2, ry + 1.5 + p).stroke({ width: 1, color: 0xff6a4a, alpha: 0.35 + 0.4 * p });
      }
    }
  }

  /** potwór pod punktem widoku (piksele obrazu komórki) – żywy, najbliższy przodem */
  at(wx: number, wy: number): Mob | null {
    let best: Mob | null = null, bestZ = -Infinity;
    for (const [id, v] of this.views) {
      const m = this.mobs.get(id);
      if (!m || m.state === 'dead' || !v.c.visible) continue;
      const [, , w, h, px, py] = this.sheets[m.kind].frame(v.frame);
      const x0 = v.c.x - (v.s.scale.x < 0 ? w - px : px) - 2, y0 = v.c.y - py - 2;
      if (wx >= x0 && wx <= x0 + w + 4 && wy >= y0 && wy <= y0 + h + 4 && v.c.zIndex > bestZ) { best = m; bestZ = v.c.zIndex; }
    }
    return best;
  }

  /** widok potwora (do konturu) */
  view(id: number): MobView | undefined { return this.views.get(id); }

  /** wszyscy aktywni (żywi) – do testów i podpowiedzi */
  alive(): Mob[] { return [...this.mobs.values()].filter((m) => this.active(m) && m.state !== 'dead'); }

  /** po śmierci gracza: ścigające potwory wracają na swoje miejsca (od razu – mogły odejść daleko) */
  calmDown() {
    for (const m of this.mobs.values()) calmMob(m);
  }
}
