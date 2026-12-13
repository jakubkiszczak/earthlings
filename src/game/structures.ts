// Budowle stawiane przez kod (src/data/structures.ts): kuźnia, port z molo i statek-widmo. Kuźnia i port – 4 widoki pocięte
// na części z własną głębią (dom, piec, kowadło…; podłoga i pomost pod postaciami), obrót modelu `side`; statek – 8 kierunków,
// animowane klatki (kołysanie, wiatr w żaglu). Kolizja i pomost molo dopisywane do siatki chodzenia wczytanej komórki
// (World.gridPatch), drzewa i krzewy generatora pod budowlą ukryte (World.hideRects).
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { assetUrl } from '../assets';
import { dirFromVector } from '../chars/paperdoll';
import { GHOST, rotModel, STRUCTS, structAt, type StructDef } from '../data/structures';
import type { WorldGrid } from '../world/grid';
import { depthOf, screenDir, VIEW } from '../world/view';
import type { World } from '../world/world';

const BASE = 48;
const LAND = BASE + 1;
/** podłoga (część 0) cięta na poziome paski tej wysokości (px): pasek ma głębię swojego górnego wiersza (płaska podłoga –
 *  wiersz ekranu = stała głębia u + v), więc leży nad pasmami terenu (brzeg, trawa przy uskoku), a pod postaciami na nim */
const FLOOR_SLICE = 4;

/** część budowli w arkuszu widoku: [x, y, w, h, przesunięcie od kotwicy ox, oy] */
type PartRect = [number, number, number, number, number, number] | null;
interface StructMeta {
  anchor: [number, number]; texelsPerVoxel: number; block: [number, number][]; deck: [number, number][];
  /** środki części (woksele względem środka modelu, widok 1); część 0 – podłoga */
  parts: ([number, number] | null)[];
  views: PartRect[][];
  /** komin: punkt modelu (jednostki 4 teksele) i wysokość wylotu nad gruntem w pikselach */
  smoke?: [number, number, number];
}
/** kłąb dymu: wiek (s), przesunięcie startu, prędkość boczna, rozmiar */
interface Puff { s: Sprite; t: number; dx: number; drift: number; life: number }
interface Built {
  def: StructDef; meta: StructMeta; frames: (Texture | null)[][]; sprites: Sprite[]; depth: [number, number][]; puffs: Puff[]; next: number;
  /** paski podłogi na widok: tekstura i przesunięcie w pionie od górnej krawędzi części 0 */
  floor: [Texture, number][][]; floorSprites: Sprite[];
}
interface GhostMeta { anchor: [number, number]; size: [number, number]; cols: number; frames: number; fps: number }

async function tex(url: string): Promise<Texture> {
  const img = new Image();
  img.src = assetUrl(url);
  await img.decode();
  const t = Texture.from(img);
  t.source.scaleMode = 'nearest';
  return t;
}

const sub = (t: Texture, x: number, y: number, w: number, h: number) => new Texture({ source: t.source, frame: new Rectangle(x, y, w, h) });

/** kłęby dymu pixel art (rysowane kodem): koło z jaśniejszym lewym-górnym brzegiem i ciemniejszym dołem, 4 rozmiary */
function puffTextures(): Texture[] {
  return [3, 4, 6, 8].map((r) => {
    const n = r * 2 + 2, c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d')!;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - n / 2, dy = y + 0.5 - n / 2, d = Math.hypot(dx, dy);
      if (d > r) continue;
      const lit = -dx - dy > r * 0.6 ? 222 : dx + dy > r * 0.7 ? 150 : 188;
      g.fillStyle = `rgb(${lit},${lit},${lit + 6})`;
      g.fillRect(x, y, 1, 1);
    }
    const t = Texture.from(c);
    t.source.scaleMode = 'nearest';
    return t;
  });
}
/** dym: nowy kłąb co SMOKE_EVERY s, wznosi się SMOKE_RISE px/s, znosi go wiatr, rośnie i blednie przez życie */
const SMOKE_EVERY = 0.45, SMOKE_RISE = 13;

export class StructureManager {
  private readonly built: Built[] = [];
  private ghost: { meta: GhostMeta; s: Sprite; frames: Partial<Record<string, Texture[]>>; loading: Set<string> } | null = null;
  /** pola siatki zmienione przez budowle: komórka świata → [ci, cj, wartość] */
  private readonly cells = new Map<string, [number, number, number][]>();
  private puffTex: Texture[] = [];
  private last = performance.now();

  constructor(private readonly world: World, private readonly layer: Container) {}

  /** sprite budowli jako zasłona dla konturów postaci (Xray): prostokąt liczony z tekstury i kotwicy co klatkę */
  private occ(s: Sprite) {
    const it = { obj: s, x: 0, y: 0, z: 0, bx0: 0, by0: 0, bx1: 0, by1: 0 };
    this.world.extraOcc.push(it);
    this.occs.push(it);
  }
  private readonly occs: { obj: Container; bx0: number; by0: number; bx1: number; by1: number }[] = [];
  private occBounds() {
    for (const it of this.occs) {
      const s = it.obj as Sprite, w = s.texture.width, h = s.texture.height;
      it.bx0 = -s.anchor.x * w; it.by0 = -s.anchor.y * h; it.bx1 = it.bx0 + w; it.by1 = it.by0 + h;
    }
  }

  async load() {
    for (const def of STRUCTS) {
      try {
        const meta = (await (await fetch(assetUrl(`art/props/${def.id}/${def.id}.json`))).json()) as StructMeta;
        const sheets = await Promise.all([1, 2, 3, 4].map((k) => tex(`art/props/${def.id}/${def.id}_${k}.png`)));
        const frames = meta.views.map((parts, k) => parts.map((r) => (r ? sub(sheets[k], r[0], r[1], r[2], r[3]) : null)));
        const sprites = meta.parts.map((_, j) => { const s = new Sprite(); s.visible = false; this.layer.addChild(s); if (j > 0) this.occ(s); return s; });
        const floor = meta.views.map((parts, k) => {
          const r = parts[0];
          if (!r) return [];
          const out: [Texture, number][] = [];
          for (let y = 0; y < r[3]; y += FLOOR_SLICE) out.push([sub(sheets[k], r[0], r[1] + y, r[2], Math.min(FLOOR_SLICE, r[3] - y)), y]);
          return out;
        });
        const floorSprites = Array.from({ length: Math.max(0, ...floor.map((f) => f.length)) }, () => { const s = new Sprite(); s.visible = false; this.layer.addChild(s); return s; });
        const depth = meta.parts.map((c) => (c ? rotModel(c[0], c[1], def.side) : [0, 0]) as [number, number]);
        this.built.push({ def, meta, frames, sprites, depth, puffs: [], next: 0, floor, floorSprites });
      } catch (e) { console.warn('Budowla niedostępna', def.id, e); }
    }
    try {
      const meta = (await (await fetch(assetUrl('art/props/ghostship/ghostship.json'))).json()) as GhostMeta;
      const s = new Sprite();
      s.visible = false;
      this.layer.addChild(s);
      this.ghost = { meta, s, frames: {}, loading: new Set() };
      this.occ(s);
    } catch (e) { console.warn('Statek-widmo niedostępny', e); }
    this.prepare();
  }

  /** arkusz klatek statku dla kierunku (wczytywany przy pierwszym użyciu – w pamięci tylko potrzebne kierunki) */
  private ghostFrames(dir: string): Texture[] | undefined {
    const gh = this.ghost!;
    if (gh.frames[dir]) return gh.frames[dir];
    if (!gh.loading.has(dir)) {
      gh.loading.add(dir);
      tex(`art/props/ghostship/ghostship_${dir}.png`).then((t) => {
        const [w, h] = gh.meta.size, c = gh.meta.cols;
        gh.frames[dir] = Array.from({ length: gh.meta.frames }, (_, k) => sub(t, (k % c) * w, Math.floor(k / c) * h, w, h));
      }).catch((e) => console.warn('Statek-widmo: brak kierunku', dir, e));
    }
    return undefined;
  }

  /** pola siatki do zmiany (globalnie, pola 4×4 teksele) i prostokąty bez obiektów generatora */
  private prepare() {
    const C = this.world.size;
    const put = (gu: number, gv: number, h: number) => {
      const cx = Math.floor(gu / C), cy = Math.floor(gv / C), k = `${cx},${cy}`;
      // pole siatki komórki: (u + OFF) / CELL; OFF = 128, CELL = 4 we wszystkich komórkach świata
      const ci = Math.floor((gu - cx * C + 128) / 4), cj = Math.floor((gv - cy * C + 128) / 4);
      if (!this.cells.has(k)) this.cells.set(k, []);
      this.cells.get(k)!.push([ci, cj, h]);
    };
    for (const b of this.built) {
      const [gu, gv] = b.def.g;
      // pole (x, y) modelu = [x, x + 1) × [y, y + 1) wokseli; po obrocie – środek pola (x + 0,5, y + 0,5)
      const cell = (x: number, y: number): [number, number] => { const [du, dv] = rotModel(x + 0.5, y + 0.5, b.def.side); return [gu + du, gv + dv]; };
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const [x, y] of b.meta.block) {
        const [u, v] = cell(x, y);
        put(u - 1, v - 1, 0);
        u0 = Math.min(u0, u - 2); u1 = Math.max(u1, u + 2); v0 = Math.min(v0, v - 2); v1 = Math.max(v1, v + 2);
      }
      for (const [x, y] of b.meta.deck) { const [u, v] = cell(x, y); put(u - 1, v - 1, LAND + (b.def.lift ?? 0)); }
      this.world.hideRects.push([u0 - 12, u1 + 12, v0 - 12, v1 + 12]);
    }
    // statek: elipsa kadłuba nie do przepłynięcia
    const [hu, hv] = GHOST.half;
    for (let a = -hu; a <= hu; a += 4) for (let b = -hv; b <= hv; b += 4) {
      if ((a / hu) ** 2 + (b / hv) ** 2 <= 1) put(GHOST.g[0] + a, GHOST.g[1] + b, 0);
    }
    this.world.applyHide();
    this.world.gridPatch = (cx, cy, g) => this.patch(cx, cy, g);
    // komórki już wczytane (bieżąca i sąsiedzi) – siatki mogły powstać przed wczytaniem budowli
    for (const c of this.world.loadedCells()) { const g = this.world.gridAt(c.cx, c.cy); if (g) this.patch(c.cx, c.cy, g); }
  }

  private patch(cx: number, cy: number, g: WorldGrid) {
    for (const [ci, cj, h] of this.cells.get(`${cx},${cy}`) ?? []) g.setCell(ci, cj, h);
  }

  update() {
    const C = this.world.size, r = VIEW.r;
    const inside = this.world.inInterior;
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    for (const b of this.built) {
      const [gu, gv] = b.def.g;
      const on = !inside && this.world.isLoaded(Math.floor(gu / C), Math.floor(gv / C));
      const k = (b.def.side - r + 8) % 4;
      const [x, y] = on ? this.world.toScreenGlobalH(gu, gv, BASE + (b.def.lift ?? 0)) : [0, 0];
      const lu = gu - this.world.cx * C, lv = gv - this.world.cy * C;
      const fl = on ? b.floor[k] : [], r0 = b.meta.views[k][0];
      const d0 = depthOf(lu, lv);
      b.floorSprites.forEach((s, i) => {
        const f = fl[i];
        s.visible = !!f && !!r0;
        if (!f || !r0) return;
        if (s.texture !== f[0]) s.texture = f[0];
        const oy = r0[5] + f[1];
        s.position.set(Math.round(x) + r0[4], Math.round(y) + oy);
        // płaska podłoga: wiersz ekranu oy ↔ głębia u + v = głębia kotwicy + 2·oy
        s.zIndex = Math.round(d0 + 2 * oy) * 10 + 2;
      });
      b.sprites.forEach((s, j) => {
        const t = on && j > 0 ? b.frames[k][j] : null;
        const rc = b.meta.views[k][j];
        s.visible = !!t;
        if (!t || !rc) return;
        if (s.texture !== t) s.texture = t;
        s.position.set(Math.round(x) + rc[4], Math.round(y) + rc[5]);
        s.zIndex = Math.round(depthOf(lu + b.depth[j][0], lv + b.depth[j][1])) * 10;
      });
      if (b.meta.smoke) this.smoke(b, on, dt);
    }
    this.occBounds();
    const gh = this.ghost;
    if (gh) {
      const [gu, gv] = GHOST.g;
      const on = !inside && this.world.isLoaded(Math.floor(gu / C), Math.floor(gv / C));
      const [sx, sy] = screenDir(GHOST.heading[0], GHOST.heading[1]);
      const fr = on ? this.ghostFrames(dirFromVector(sx, sy)) : undefined;
      gh.s.visible = !!fr;
      if (fr) {
        // kołysanie: klatki z generatora (przechył, wiatr w żaglu) + unoszenie kadłuba na fali w tej samej fazie
        const ph = ((performance.now() / 1000) * gh.meta.fps) % gh.meta.frames;
        const t = fr[Math.floor(ph)];
        if (gh.s.texture !== t) gh.s.texture = t;
        gh.s.anchor.set(gh.meta.anchor[0] / gh.meta.size[0], gh.meta.anchor[1] / gh.meta.size[1]);
        const bob = Math.round(1.5 * Math.sin((ph / gh.meta.frames) * Math.PI * 2 + 0.8));
        const [x, y] = this.world.toScreenGlobalH(gu, gv, this.world.info.seaH ?? 44);
        gh.s.position.set(Math.round(x), Math.round(y) + bob);
        // głębia: większa z środka kadłuba i rufy (rufa leży na wysepce – pasma terenu wysepki nie mogą jej zasłaniać)
        const lu = gu - this.world.cx * C, lv = gv - this.world.cy * C;
        const su = lu - GHOST.heading[0] * (GHOST.half[0] + 10), sv = lv - GHOST.heading[1] * (GHOST.half[0] + 10);
        gh.s.zIndex = Math.round(Math.max(depthOf(lu, lv), depthOf(su, sv))) * 10 + 8;
      }
    }
  }

  /** dym z komina: kłęby wylatują z wylotu, wznoszą się, wiatr znosi je w bok ekranu, rosną i bledną */
  private smoke(b: Built, on: boolean, dt: number) {
    if (!this.puffTex.length) this.puffTex = puffTextures();
    const [mx, my, hz] = b.meta.smoke!;
    const [du, dv] = rotModel(mx, my, b.def.side);
    const [x0, y0] = on ? this.world.toScreenGlobalH(b.def.g[0] + du, b.def.g[1] + dv, BASE + (b.def.lift ?? 0)) : [0, 0];
    if (on) {
      b.next -= dt;
      if (b.next <= 0) {
        b.next = SMOKE_EVERY * (0.7 + Math.random() * 0.6);
        const s = new Sprite(this.puffTex[0]);
        s.anchor.set(0.5);
        this.layer.addChild(s);
        b.puffs.push({ s, t: 0, dx: (Math.random() - 0.5) * 4, drift: 3 + Math.random() * 4, life: 3.2 + Math.random() * 1.4 });
      }
    }
    for (let i = b.puffs.length - 1; i >= 0; i--) {
      const p = b.puffs[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1 || !on) { p.s.destroy(); b.puffs.splice(i, 1); continue; }
      p.s.texture = this.puffTex[Math.min(3, Math.floor(k * 4.5))];
      // wznoszenie zwalnia, znoszenie rośnie z wysokością; pozycje w pełnych pikselach
      p.s.position.set(Math.round(x0 + p.dx + p.drift * p.t * (0.4 + k)), Math.round(y0 - hz - SMOKE_RISE * p.t * (1 - k * 0.35)));
      p.s.alpha = 0.75 * (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88);
      p.s.zIndex = 1e9;
    }
  }

  /** punkt interakcji budowli (globalnie) */
  spot(id: StructDef['id'], name: string): [number, number] {
    const d = STRUCTS.find((s) => s.id === id)!;
    const o = d.spots[name];
    return structAt(d, o[0], o[1]);
  }
}
