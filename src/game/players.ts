// Inni gracze wspólnego świata: postać z ich wyglądem i wyposażeniem, ruch wygładzony między pozami z serwera,
// imię i poziom pod stopami, kontur za przeszkodą. Dane – src/logic/online.ts, połączenie – src/net/online.ts.
import { Container, Graphics, Sprite, type Text } from 'pixi.js';
import type { Atlas } from '../render/atlas';
import type { Xray, XrayTarget } from '../render/xray';
import type { World } from '../world/world';
import type { Boat } from './boat';
import { BalloonView, basketLift, loadBalloon } from './balloon';
import { loadSiege, SiegeView } from './catapult';
import { HANDS, uprootedTree } from './uproot';
import { CharSheet } from '../chars/sheet';
import { dollReady, playerSheet, prepareLook } from '../chars/doll';
import { loadMinotaur, minoKit, minotaurSheet } from '../chars/minotaur';
import { loadPack, packSheet } from '../chars/racepack';
import { isPackRace } from '../logic/character';
import { legacyLook, lookOf } from '../ui/menu';
import { nameLabel } from '../ui/worldlabel';
import { FLY_Z } from '../entities/actors';
import { depthOf, dirOfOct } from '../world/view';
import { mountOf } from '../logic/mount';
import { MountView, riderFrame } from './mount';
import { globalOf, type PlayerInfo, type Pose, type Snapshot } from '../logic/online';

/** opóźnienie rysowania (s): między dwiema pozami ruch jest płynny mimo 10 póz na sekundę (takt gracza + takt serwera + zapas) */
const DELAY = 0.25;
/** dłuższa przerwa między pozami to postój (poza co 2 s) – ruch zaczyna się dopiero przy nowej pozie */
const GAP = 0.35;
/** większa odległość między pozami to przeniesienie (portal, teleport), nie ruch */
const SNAP = 220;
const WALK_STRIDE = 9;
/** nad murem w bramie – jak bohater */
const GATE_TOP = 1e9 - 1;

interface Shot { t: number; g: [number, number]; p: Pose }
interface Other {
  info: PlayerInfo; key: string; sheet: CharSheet | null; shots: Shot[]; /** ostatni czas nadania i różnica zegarów (nasz − nadawcy) przy najszybszej dostawie */ sent: number; off: number;
  c: Container; s: Sprite; shadow: Sprite; back: Sprite; front: Sprite; bar: Graphics; label: Text; /** katapulta tego gracza */ siege?: SiegeView; /** balon tego gracza; drzewo nad głową półolbrzyma */ balloon?: BalloonView; tree?: { k: string; c: Container }; mount?: MountView; tg: XrayTarget | null; outlined: boolean;
  frame: string; dist: number; at: [number, number]; hp: number; moving: boolean;
}

const sheetKey = (i: PlayerInfo) => JSON.stringify([i.race, i.cls, i.look, i.gear]);
async function buildSheet(i: PlayerInfo): Promise<CharSheet> {
  if (i.race === 'minotaur') {
    const f = i.look.gender === 'female';
    const look = { fur: i.look.fur, horns: i.look.horns, eyes: i.look.eyes, loin: i.look.loin, scar: i.look.scar, kit: minoKit(i.cls), cls: i.cls };
    await loadMinotaur(f, look);
    return minotaurSheet(f, i.gear, look);
  }
  if (isPackRace(i.race)) { const l = { race: i.race, cls: i.cls, gender: i.look.gender, kind: i.look.kind, mane: i.look.mane, maneColor: i.look.maneColor }; await loadPack(l); return packSheet(l, i.gear); }
  if (!dollReady()) return new CharSheet({ ...legacyLook(i), gear: i.gear });
  await prepareLook(lookOf(i));
  return playerSheet(lookOf(i), i.gear);
}

export class OtherPlayers {
  private readonly all = new Map<string, Other>();
  /** wspólne arkusze jednakowo wyglądających postaci; składane po jednym, żeby wejście kilku osób nie zacięło gry */
  private readonly sheets = new Map<string, { refs: number; p: Promise<CharSheet | null> }>();
  private queue: Promise<unknown> = Promise.resolve();
  private t = 0;
  constructor(private readonly world: World, private readonly atlas: Atlas, private readonly xray: Xray, private readonly boat: Boat) {}

  get list() { return [...this.all.values()]; }

  apply(s: Snapshot) {
    for (const id of s.leave) this.remove(id);
    for (const i of s.enter) this.enter(i);
    for (const [id, p] of s.poses) {
      const o = this.all.get(id);
      if (!o || p.t <= o.sent) continue;                              // ta sama poza w kolejnym takcie serwera
      const still = p.t - o.sent > GAP, last = o.shots.at(-1);
      o.sent = p.t;
      o.off = Math.min(o.off + 0.001, this.t - p.t);                  // powoli w górę – dryf zegarów
      const t = p.t + o.off;
      if (still && last) o.shots.push({ ...last, t: t - 0.1 });
      o.shots.push({ t, g: globalOf(p, this.world.size), p });
      if (o.shots.length > 20) o.shots.shift();
    }
  }

  clear() { for (const id of [...this.all.keys()]) this.remove(id); }

  private enter(info: PlayerInfo) {
    let o = this.all.get(info.id);
    if (!o) {
      const c = new Container(), shadow = this.atlas.sprite('shadow'), s = new Sprite(), back = new Sprite(), front = new Sprite(), bar = new Graphics();
      const label = nameLabel('', 0x9ad8ff);
      label.visible = true;                         // gracze – zawsze podpisani (NPC tylko pod kursorem)
      bar.rect(-13, 0, 26, 3).fill(0x0a0706);
      const fill = new Graphics().rect(0, 0, 24, 1).fill(0xd8384a);
      fill.position.set(-12, 1);
      bar.addChild(fill);
      c.addChild(shadow, back, s, front, bar, label);
      c.visible = back.visible = front.visible = bar.visible = false;
      o = { info, key: '', sheet: null, shots: [], sent: -1, off: Infinity, c, s, shadow, back, front, bar, label, tg: null, outlined: false, frame: '', dist: 0, at: [0, 0], hp: -1, moving: false };
      this.all.set(info.id, o);
    }
    o.info = info;
    o.label.text = `${info.name} · ${info.level}`;
    const key = sheetKey(info);
    if (key !== o.key) void this.dress(o, key);
  }

  private async dress(o: Other, key: string) {
    const old = o.key;
    o.key = key;
    let e = this.sheets.get(key);
    if (!e) {
      const info = o.info;
      const p = this.queue.then(() => buildSheet(info)).catch((err) => { console.warn('Nie udało się złożyć postaci gracza', err); return null; });
      this.queue = p;
      e = { refs: 0, p };
      this.sheets.set(key, e);
    }
    e.refs++;
    const sheet = await e.p;
    // stary strój zostaje do czasu złożenia nowego; w międzyczasie gracz mógł zniknąć albo znów się przebrać
    if (sheet && this.all.get(o.info.id) === o && o.key === key) {
      this.outline(o, false);
      o.sheet = sheet;
      o.frame = '';
      o.tg = { view: o.c, body: o.s, frame: () => o.frame || 'hero_S_idle0', kind: 'npc', source: sheet };
    }
    if (old) this.drop(old);
  }

  private drop(key: string) {
    const e = this.sheets.get(key);
    if (!e || --e.refs > 0) return;
    this.sheets.delete(key);
    void e.p.then((s) => {
      // ktoś jeszcze czeka na nowy strój w starym – arkusz zostaje przy nim
      if (s && ![...this.all.values()].some((o) => o.sheet === s)) s.destroy();
    });
  }

  private remove(id: string) {
    const o = this.all.get(id);
    if (!o) return;
    this.all.delete(id);
    this.outline(o, false);
    o.siege?.destroy();
    o.balloon?.destroy();
    o.c.destroy({ children: true });
    this.drop(o.key);
  }

  /** gracz pod punktem obrazu świata (Leczenie, Błogosławieństwo na innych) */
  under(wx: number, wy: number): Other | null {
    let best: Other | null = null;
    for (const o of this.all.values()) if (o.c.visible && Math.abs(wx - o.c.x) <= 16 && wy <= o.c.y + 4 && wy >= o.c.y - 66 && (!best || o.c.zIndex > best.c.zIndex)) best = o;
    return best;
  }
  /** ostatnia poza gracza (katapulta, pomoc przy maszynie) */
  pose(o: Other): Pose | undefined { return o.shots.at(-1)?.p; }

  /** punkt nad głową (piksele obrazu świata) do dymka czatu; null – gracza nie widać */
  head(id: string): [number, number] | null {
    const o = this.all.get(id);
    return o?.c.visible ? [o.c.x, o.c.y - 70] : null;
  }

  /** poza w chwili rysowania: między dwiema ostatnimi z serwera */
  private sample(o: Other): { g: [number, number]; p: Pose; h: number; z: number } | null {
    const at = this.t - DELAY, S = o.shots;
    if (!S.length) return null;
    while (S.length > 1 && S[1].t <= at) S.shift();
    const a = S[0], b = S[1];
    if (!b || at <= a.t || Math.hypot(b.g[0] - a.g[0], b.g[1] - a.g[1]) > SNAP) return { g: a.g, p: a.p, h: a.p.h, z: a.p.z };
    const k = (at - a.t) / (b.t - a.t), mix = (x: number, y: number) => x + (y - x) * k;
    return { g: [mix(a.g[0], b.g[0]), mix(a.g[1], b.g[1])], p: a.p, h: mix(a.p.h, b.p.h), z: mix(a.p.z, b.p.z) };
  }

  update(dt: number) {
    this.t += dt;
    const W = this.world;
    for (const o of this.all.values()) {
      const q = this.sample(o), sheet = o.sheet, sg = q?.p.sg;
      if (sg && !o.siege) { void loadSiege(); o.siege = new SiegeView(W); }
      o.siege?.draw(sg ? { g: [sg[0], sg[1]], a: sg[2], k: sg[3] } : null);
      const bl = q?.p.bl;
      if (bl && !o.balloon) { void loadBalloon(); o.balloon = new BalloonView(W); }
      // balon na ziemi – z pozy; w locie razem z płynnym ruchem gracza
      if (!bl || !q) o.balloon?.draw(null);
      else o.balloon!.draw(bl[5] ? { g: q.g, dir: dirOfOct(bl[2]), k: bl[3], alt: Math.max(0, q.z - basketLift(dirOfOct(bl[2]), bl[3])), at: W.toScreenGlobalH(q.g[0], q.g[1], q.h) } : { g: [bl[0], bl[1]], dir: dirOfOct(bl[2]), k: bl[3], alt: 0 });
      o.c.visible = !!q && !!sheet;
      if (!q || !sheet) continue;
      if (o.c.parent !== W.layer) W.layer.addChild(o.c);
      const { p, g } = q, step = Math.hypot(g[0] - o.at[0], g[1] - o.at[1]);
      const moving = step > 0.01;
      o.moving = moving;
      if (step < SNAP) o.dist += step;
      o.at = g;
      const [x, y] = W.toScreenGlobalH(g[0], g[1], q.h);
      o.c.position.set(x, y);
      const u = g[0] - W.cx * W.size, v = g[1] - W.cy * W.size;
      o.c.zIndex = p.bl?.[5] ? FLY_Z : p.up && W.grid.inGateZone(u, v, true) ? GATE_TOP : W.deckZ(g[0], g[1]) ?? Math.round(depthOf(u, v)) * 10 + 6;
      const dir = dirOfOct(p.f), kind = p.mt && p.hp > 0 ? mountOf(o.info.race) : null;
      if (kind && !o.mount) { o.mount = new MountView(); o.c.addChildAt(o.mount.back, 1); o.c.addChildAt(o.mount.front, o.c.getChildIndex(o.s) + 1); o.c.addChildAt(o.mount.legs, o.c.getChildIndex(o.mount.front) + 1); }
      const ride = kind ? o.mount!.draw(kind, dir, moving, p.mt === 2, o.dist, this.t, sheet, o.info.race) : null;
      if (!ride) o.mount?.hide();
      let n = this.frameOf(o, p, dir, sheet);
      if (ride) n = riderFrame(n, sheet);
      if (n !== o.frame) { o.frame = n; sheet.setFrame(o.s, n); }
      o.s.tint = W.tintAt(g[0], g[1]);
      // łódź: ta sama grafika co u bohatera, postać na ławce
      const b = p.boat ? this.boat.look(dir, p.a === 'row' && p.k < 4 && moving ? p.k : -1) : null;
      o.back.visible = o.front.visible = !!b;
      if (b) {
        o.back.texture = b.back; o.front.texture = b.front;
        for (const s of [o.back, o.front]) s.anchor.set(b.anchor[0], b.anchor[1]);
      }
      o.s.position.set(b ? b.seat[0] : ride ? ride[0] : 0, b ? b.seat[1] : ride ? ride[1] : -q.z);
      o.shadow.scale.set(ride ? (kind === 'pony' ? 1.5 : 1.9) : 1);
      o.shadow.visible = !b && !p.bl?.[5] && !p.a.startsWith('swim');
      if ((p.tr ?? '') !== (o.tree?.k ?? '')) {
        o.tree?.c.destroy({ children: true });
        o.tree = p.tr ? { k: p.tr, c: uprootedTree(this.atlas, p.tr.split(',')) } : undefined;
        if (o.tree) { o.tree.c.y = -HANDS; o.c.addChildAt(o.tree.c, 1); }
      }
      if (o.tree) o.tree.c.rotation = dir.endsWith('W') ? 0 : Math.PI;
      if (p.hp !== o.hp) { o.hp = p.hp; o.bar.visible = p.hp < 1 && p.hp > 0; (o.bar.children[0] as Graphics).scale.x = p.hp; }
      o.bar.y = -72 - q.z + (ride?.[1] ?? 0);
    }
    for (const o of this.all.values()) this.outline(o, o.c.visible);
  }

  /** kontur za przeszkodą – tylko widocznym graczom */
  private outline(o: Other, on: boolean) {
    if (!o.tg || o.outlined === on) return;
    o.outlined = on;
    if (on) this.xray.add(o.tg); else this.xray.remove(o.tg);
  }

  /** chód i oddech liczone tutaj (płynnie), pozostałe klatki – z pozy; czego brak w arkuszu, zastępuje stanie */
  private frameOf(o: Other, p: Pose, dir: string, sheet: CharSheet): string {
    const t = this.t, k = p.a === 'walk' ? Math.floor(o.dist / WALK_STRIDE) % 4 : p.a === 'idle' ? Math.floor(t * 1.6) % 2
      : p.a === 'swim' ? Math.floor(t * 7) % 8 : p.a === 'swimidle' ? Math.floor(t * 4) % 4 : p.a === 'sit' ? Math.floor(t * 1.2) % 2 : p.a === 'tree' && p.k > 3 && p.k < 10 ? (o.moving ? 6 + Math.floor(o.dist / WALK_STRIDE) % 4 : 4 + Math.floor(t * 1.6) % 2) : p.k;
    for (const n of [`hero_${dir}_${p.a}${k}`, `hero_${dir}_${p.a}`, `hero_${dir}_idle0`, `hero_${p.a}`, 'hero_SE_idle0']) if (sheet.has(n)) return n;
    return o.frame;
  }
}
