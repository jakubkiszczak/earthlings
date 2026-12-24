// Ruchome części Tornemii: kraty w bramach (podnoszą się, gdy ktoś podchodzi, i opadają za nim), łodzie handlowe na rzece
// i przy pomostach portu z załogą (żagiel albo wiosła; pod mostami maszt w dół i do wioseł), wielkie bramy rzeczne w murze, strumienie wielkiej fontanny i woda z pysków lwów. Łodzie spychają pływających na bok (shove) i płyną dalej; reszta to sam obraz.
import { Container, Graphics, Sprite } from 'pixi.js';
import { citySheet, type CityLookId } from '../chars/cityfolk';
import { bargeAlpha, BOAT_SHOUT, gateArch, gateOpen, mastDown, MOOR, riverAt, shove, SHOUT_GAP, SHOVE_MAX, trackAt, type Hull, type RiverGate } from '../logic/barges';
import { OCT8 } from '../chars/npcpack';
import type { Atlas } from '../render/atlas';
import type { TornemiaInfo } from '../types';
import { depthOf, screenDir, VIEW } from '../world/view';
import type { World } from '../world/world';

const BASE = 48, GATE_H = 104, LIFT = 84, LIFT_SPEED = 60, NEAR = 170, HALF = 50;
const SPEED = 20, BARGES = 5, DECK = 7;
/** krata rzeczna: podniesienie i prędkość (px, px/s), pionowe odcinki o własnej głębi */
const RG_LIFT = 132, RG_SPEED = 42, SLICES = 12;
interface Gate { g: [number, number]; axis: 'u' | 'v'; box: Container; s: Sprite; mask: Graphics; lift: number }
/** miejsca załogi: wzdłuż łodzi (dziób +), wysokość stóp nad wodą, wioślarz albo sternik */
const CREW = [{ at: 34, z: DECK + 2, row: true }, { at: -34, z: DECK + 2, row: true }, { at: -62, z: DECK + 1, row: false }] as const;
/** załogi kolejnych łodzi (chars/cityfolk.ts): dwaj wioślarze i sternik – każda łódź z ludźmi innych ras */
const CREWS: readonly (readonly [CityLookId, CityLookId, CityLookId])[] = [
  ['oar1', 'oar2', 'helm'], ['orcRower', 'orcm', 'halm'], ['elfRower', 'elfm', 'elfHelm'], ['undm', 'undRower', 'undf'], ['minm', 'oar3', 'half'],
  ['dwarfRower', 'helm', 'orcf'], ['halfRower', 'halfRower2', 'minw'], ['oar4', 'orcRower', 'dwaf'], ['oar2', 'elfRower', 'undHelm'], ['minw', 'dwarfRower', 'oar3'],
  ['oar4', 'oar1', 'elfHelm'], ['orcm', 'halfRower', 'helm'],
];
/** czasy faz wiosłowania (s): zaciąg, napęd, wynurzenie, powrót */
const STROKE = [0.35, 0.45, 0.3, 0.5], STROKE_T = STROKE.reduce((a, b) => a + b, 0);
interface Boat { looks: readonly CityLookId[]; hull: Sprite; oars: Sprite; sail: Sprite; crew: Sprite[] }
interface Barge { b: Boat; kind: number; /** położenie wzdłuż rzeki (v) i kierunek */ v: number; dir: 1 | -1 }
interface Grate { q: RiverGate; cut: Graphics[]; lift: number; drawn: string }

export class TornemiaLife {
  private readonly gates: Gate[];
  private readonly barges: Barge[] = [];
  private readonly moored: { b: Boat; kind: number; g: [number, number] }[];
  private readonly grates: Grate[];
  private readonly jets = new Graphics();
  /** czas od ostatniego okrzyku wioślarzy i który teraz krzyczy */
  private hush = SHOUT_GAP;
  private voice = 0;
  /** odcinek rzeki od północnego skraju krainy do morza (v globalne) i zakres v zacumowanych łodzi */
  private readonly port: [number, number] | undefined;
  private readonly run: [number, number];

  constructor(private readonly world: World, private readonly atlas: Atlas, layer: Container, private readonly T: TornemiaInfo) {
    this.gates = T.gates.map(([u, v, axis]) => {
      const box = new Container(), s = atlas.sprite('portc_p'), mask = new Graphics();
      box.addChild(s, mask);
      s.mask = mask;
      box.visible = false;
      layer.addChild(box);
      return { g: [u, v], axis, box, s, mask, lift: 0 };
    });
    let made = 0;
    const boat = (): Boat => {
      const b = { looks: CREWS[made++ % CREWS.length], hull: atlas.sprite('barge0_0'), oars: atlas.sprite('boars4_0'), sail: atlas.sprite('bsail_0'), crew: CREW.map(() => new Sprite()) };
      for (const x of [b.hull, b.oars, b.sail, ...b.crew]) { x.visible = false; layer.addChild(x); }
      return b;
    };
    this.run = [T.river[0][1], T.river[T.river.length - 1][1]];
    for (let i = 0; i < BARGES * 2; i++) this.barges.push({ b: boat(), kind: i % 3, v: this.run[0] + ((i + 0.5) / (BARGES * 2)) * (this.run[1] - this.run[0]), dir: i % 2 ? 1 : -1 });
    // zacumowane między pomostami, dziobem do brzegu
    this.moored = T.jetties.slice(1).map(([u, v], i) => ({ b: boat(), kind: 2 - i, g: [u - MOOR, (v + T.jetties[i][1]) / 2] as [number, number] }));
    this.port = this.moored.length ? [Math.min(...this.moored.map((m) => m.g[1])), Math.max(...this.moored.map((m) => m.g[1]))] : undefined;
    this.grates = T.riverGates.map((q) => ({ q, lift: 0, drawn: '', cut: Array.from({ length: SLICES }, () => { const g = new Graphics(); g.visible = false; layer.addChild(g); return g; }) }));
    layer.addChild(this.jets);
  }

  private loaded(g: readonly [number, number]) { const C = this.world.size; return this.world.isLoaded(Math.floor(g[0] / C), Math.floor(g[1] / C)); }
  private spot(b: Barge): [number, number] { return [riverAt(this.T.river, b.v) + trackAt(b.v, b.dir, this.T.riverGates, this.port), b.v]; }
  /** pływak (globalnie; pad – jego promień) przy łodzi: gdzie go zsuwa na bok; shout – wioślarz krzyczy (miejsce dymka w warstwie świata); null – nic go nie dotyka */
  shove(p: [number, number], pad: number, free: (u: number, v: number) => boolean, dt: number): { p: [number, number]; hull: Hull; shout: { at: () => [number, number]; line: string } | null } | null {
    this.hush += dt;
    const boats = [...this.barges.filter((b) => bargeAlpha(b.v, ...this.run) > 0.5).map((b) => ({ g: this.spot(b), d: [0, b.dir] as [number, number], crew: b.b.crew })),
      ...this.moored.map((m) => ({ g: m.g, d: [-1, 0] as [number, number], crew: null }))];
    for (const b of boats) {
      const to = shove(b, p, pad, free, SHOVE_MAX * dt);
      if (!to) continue;
      let shout = null;
      if (b.crew && this.hush >= SHOUT_GAP) {
        const s = b.crew[this.voice = 1 - this.voice];            // na zmianę obaj wioślarze
        this.hush = 0;
        shout = { at: (): [number, number] => [s.x, s.y - 58], line: BOAT_SHOUT };
      }
      return { p: to, hull: b, shout };
    }
    return null;
  }
  private depth(u: number, v: number) { const C = this.world.size; return Math.round(depthOf(u - this.world.cx * C, v - this.world.cy * C)) * 10; }

  /** people – postacie, przed którymi otwierają się bramy (globalnie) */
  update(t: number, dt: number, people: [number, number][]) {
    const on = !this.world.inInterior && this.world.inTornemia;
    for (const q of this.gates) this.gate(q, on && this.loaded(q.g), dt, people);
    this.barges.forEach((b, i) => {
      b.v += b.dir * SPEED * dt;
      if (b.v > this.run[1]) b.v = this.run[0]; else if (b.v < this.run[0]) b.v = this.run[1];
      // z prądem (+v) i pod prąd (−v) osobnymi torami; żagiel tylko z postawionym masztem, inaczej załoga wiosłuje
      const low = mastDown(b.v, this.T.bridges), sail = b.kind === 1 && !low;
      this.boat(b.b, on, b.kind === 1 && low ? 3 : b.kind, [0, b.dir], ...this.spot(b), bargeAlpha(b.v, ...this.run), t + i * 1.9, sail ? 'sail' : 'row');
    });
    this.moored.forEach((m, i) => this.boat(m.b, on, m.kind, [-1, 0], ...m.g, 1, t + i * 2.7, 'moored'));
    for (const g of this.grates) this.grate(g, on, dt);
    this.spray(on && this.loaded(this.T.fountain), t);
  }

  /** łódź z załogą; d – kierunek dziobu. Kadłub ma głębię dalszego końca (most i mur zasłaniają go, póki spod nich nie wypłynie), każda osoba – własną */
  private boat(b: Boat, on: boolean, kind: number, d: [number, number], u: number, v: number, a: number, t: number, mode: 'sail' | 'row' | 'moored') {
    const show = on && a > 0 && this.loaded([u, v]);
    for (const x of [b.hull, b.oars, b.sail, ...b.crew]) x.visible = show;
    if (!show) return;
    const W = this.world, h = W.info.streamH ?? 34, bob = Math.round(Math.sin(t * 1.3));
    // obrót modelu (dziób +u przy 0) w układzie świata i widoku
    const turn = d[0] > 0 ? 0 : d[1] < 0 ? 1 : d[0] < 0 ? 2 : 3, r = (turn + VIEW.r) % 4;
    let k = 0, acc = (t * 0.8) % STROKE_T;
    while (k < 3 && acc > STROKE[k]) acc -= STROKE[k++];
    this.atlas.setFrame(b.hull, `barge${kind}_${r}`);
    this.atlas.setFrame(b.oars, `boars${mode === 'row' ? k : 4}_${r}`);
    const put = (s: Sprite, at: number, z: number, depth: number) => {
      const [x, y] = W.toScreenGlobalH(u + d[0] * at, v + d[1] * at, h + z);
      s.position.set(Math.round(x), Math.round(y) + bob);
      s.alpha = a;
      s.zIndex = depth;
    };
    const far = Math.min(this.depth(u + d[0] * 70, v + d[1] * 70), this.depth(u - d[0] * 70, v - d[1] * 70));
    put(b.hull, 0, 0, far + 4);
    put(b.oars, 0, 0, far + 5);
    b.sail.visible = kind === 1;
    if (kind === 1) { this.atlas.setFrame(b.sail, `bsail_${r}`); put(b.sail, 6, 0, this.depth(u + d[0] * 6, v + d[1] * 6) + 5); }
    CREW.forEach((c, i) => {
      const s = b.crew[i], sheet = citySheet(b.looks[i]);
      s.visible = !!sheet && (mode !== 'moored' || i === 2);
      if (!sheet || !s.visible) return;
      // wioślarze siedzą tyłem do dziobu, sternik patrzy przed siebie
      const back = c.row ? -1 : 1, [sx, sy] = screenDir(d[0] * back, d[1] * back), dir = OCT8[((Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) % 8) + 8) % 8];
      const f = c.row ? (mode === 'row' && sheet.has(`hero_${dir}_row${k}`) ? `row${k}` : 'sit0') : `idle${Math.floor(t * 1.2) % 2}`;
      sheet.setFrame(s, `hero_${dir}_${f}`);
      put(s, c.at, c.z, Math.max(far, this.depth(u + d[0] * c.at, v + d[1] * c.at)) + 6);
    });
  }

  /** wielka krata w bramie rzecznej: podnosi się przed łodzią i opada za nią; pręty przycięte łukiem, cięta na odcinki o własnej głębi (mur stoi skosem) */
  private grate(G: Grate, on: boolean, dt: number) {
    const { q } = G, near = on && this.loaded(q.g);
    const open = gateOpen(q.g[1], this.barges);
    G.lift = Math.max(0, Math.min(RG_LIFT, G.lift + (open ? 1 : -1) * RG_SPEED * dt));
    for (const g of G.cut) g.visible = near;
    if (!near) return;
    const W = this.world, h = W.info.streamH ?? 34, L = Math.round(G.lift), at = (a: number): [number, number] => W.toScreenGlobalH(q.g[0] + a, q.g[1] + a * q.slope, h);
    const [x0, y0] = at(0), [x1, y1] = at(1), ex = x1 - x0, ey = y1 - y0, step = (2 * q.half) / SLICES, key = `${L},${VIEW.r}`;
    G.cut.forEach((g, i) => {
      const a0 = -q.half + i * step, mid = a0 + step / 2;
      g.position.set(Math.round(x0), Math.round(y0));
      g.zIndex = this.depth(q.g[0] + mid, q.g[1] + mid * q.slope) + 3;
      if (key === G.drawn) return;
      g.clear();
      const X = (a: number) => Math.round(ex * a), Y = (a: number, z: number) => Math.round(ey * a - z);
      for (let z = L + 14; z < 140; z += 20) for (let a = a0; a < a0 + step; a += 1) if (z + 4 < gateArch(q, a)) {            // poprzeczki
        g.rect(X(a), Y(a, z + 4), 2, 1).fill(0x8a8894).rect(X(a), Y(a, z + 3), 2, 2).fill(0x5c5a66).rect(X(a), Y(a, z + 1), 2, 1).fill(0x26242c);
      }
      for (let a = Math.ceil(a0 / 13) * 13; a < a0 + step; a += 13) {                                                        // pręty z grotami
        const top = Math.floor(gateArch(q, a)), n = top - L;
        if (n <= 0) continue;
        g.rect(X(a) - 2, Y(a, top), 5, n).fill(0x26242c).rect(X(a) - 1, Y(a, top), 1, n).fill(0x9a98a6).rect(X(a), Y(a, top), 2, n).fill(0x62606e);
        g.rect(X(a) - 1, Y(a, L), 3, 3).fill(0x62606e).rect(X(a), Y(a, L) + 3, 1, 3).fill(0x9a98a6);
        for (let z = L + 16; z < top - 4; z += 20) g.rect(X(a) - 1, Y(a, z + 1), 3, 3).fill(0xc8a050);                       // nity
      }
    });
    G.drawn = key;
  }
  /** stan bram rzecznych i łodzi (testy) */
  get state() { return { gates: this.grates.map((g) => Math.round(g.lift)), boats: this.barges.map((b) => ({ kind: b.kind, u: Math.round(this.spot(b)[0]), v: Math.round(b.v), dir: b.dir, crew: b.b.crew.filter((c) => c.visible).length, sail: b.b.sail.visible })) }; }
  /** przesuwa łódź (testy, podgląd) */
  place(i: number, v: number) { this.barges[i].v = v; }

  private gate(q: Gate, on: boolean, dt: number, people: [number, number][]) {
    q.box.visible = on;
    if (!on) return;
    const open = people.some(([u, v]) => Math.hypot(u - q.g[0], v - q.g[1]) < NEAR);
    q.lift = Math.max(0, Math.min(LIFT, q.lift + (open ? 1 : -1) * LIFT_SPEED * dt));
    // krata stoi w poprzek drogi: wzdłuż osi p albo q widoku
    const p = (q.axis === 'v') === (VIEW.r % 2 === 0);
    this.atlas.setFrame(q.s, p ? 'portc_p' : 'portc_q');
    q.s.position.set(0, -Math.round(q.lift));
    const s = p ? 1 : -1, L = HALF, y = (x: number, z: number) => (s * x) / 2 - z;
    q.mask.clear().poly([-L, y(-L, GATE_H), L, y(L, GATE_H), L, y(L, -12), -L, y(-L, -12)]).fill(0xffffff);
    const [x, y0] = this.world.toScreenGlobalH(q.g[0], q.g[1], BASE);
    q.box.position.set(Math.round(x), Math.round(y0));
    q.box.zIndex = this.depth(q.g[0], q.g[1]) + 4;
  }

  /** osiem łuków wody z górnej misy do dolnej i słup pośrodku (krople 2×2) */
  private spray(on: boolean, t: number) {
    const g = this.jets.clear(), [fu, fv] = this.T.fountain;
    g.visible = on;
    if (!on) return;
    const [x0, y0] = this.world.toScreenGlobalH(fu, fv, BASE);
    g.position.set(Math.round(x0), Math.round(y0));
    g.zIndex = this.depth(fu, fv) + 900;
    const dot = (a: number, r: number, z: number, c: number) => { const du = Math.cos(a) * r, dv = Math.sin(a) * r; g.rect(Math.round(du - dv), Math.round((du + dv) / 2 - z), 2, 2).fill(c); };
    for (let i = 0; i < 12; i++) for (let j = 0; j < 9; j++) {
      const k = (t * 0.8 + j / 9 + i * 0.37) % 1;
      dot((i / 12) * Math.PI * 2, 6 + k * 74, 104 + 96 * k * (1 - k) - 88 * k * k, j % 3 ? 0x9ad8ff : 0xe8f8ff);
    }
    // woda z pysków czterech lwów: łukiem na zewnątrz, do dolnej misy
    this.T.lions.forEach(([u, v], i) => {
      const L = Math.hypot(u, v), a = Math.atan2(v, u);
      for (let j = 0; j < 9; j++) { const k = (t * 1.1 + j / 9 + i * 0.23) % 1; dot(a, L + 17 + 26 * k, 52 + 8 * k - 44 * k * k, j % 3 ? 0x9ad8ff : 0xe8f8ff); }
    });
    for (let j = 0; j < 10; j++) { const k = (t * 1.6 + j / 10) % 1; dot(j * 2.4, 2, 102 + 34 * k, j % 2 ? 0xe8f8ff : 0xb8e6ff); }
  }
}
