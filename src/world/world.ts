// Świat 3×3: bieżąca komórka + jej sąsiedzi (widok bez pustki przy krawędziach).
// Współrzędne gry są lokalne dla bieżącej komórki; sąsiedzi są przesunięci o (dx, dy) komórek.
// Przejście przez krawędź przestawia środek bez przeładowania obrazu (płynnie), brakujących sąsiadów doczytuje w tle.
import { isArched, isBridge } from '../logic/decks';
import { treeKindOf } from '../logic/crafting';
import { BufferImageSource, Container, Graphics, Sprite, Texture, TextureSource } from 'pixi.js';
import { Cancelled, loadCell, prefetchCell, repump, type CellAssets, type Lane, type Pix } from '../assets';
import { subTexture, type Atlas } from '../render/atlas';
import { createWater } from '../render/water';
import type { CellInfo, CellMeta, InteriorInfo, WorldInfo } from '../types';
import { WorldGrid } from './grid';
import { depthOf, rotCell, rotLocal, rotVec, VIEW } from './view';

/** jasność postaci w mroku podziemi, z dala od świateł */
const DUNGEON_DIM = 0.6;
/** zIndex w warstwie głębi: z = u + v (lokalnie), obiekty po terenie o tym samym z */
export const depthZ = (z: number, offset: number) => z * 10 + offset;

/** obiekt warstwy głębi: pozycja bazowa (w komórce), z, prostokąt względem pozycji (do wykrywania zasłaniania) */
/** noOcc – nie zasłania postaci w sensie konturu Xray (cienkie ozdoby wysoko, np. sznury z lampionami) */
export interface Item { obj: Container; x: number; y: number; z: number; bx0: number; by0: number; bx1: number; by1: number; noOcc?: boolean; /** położenie globalne (ukrywanie pod budowlami) */ g?: [number, number]; /** w warstwie głębi (blisko ekranu – World.cull) */ on?: boolean }
/** drzewo w świecie (do ścinania): id z pozycji globalnej (to samo we wszystkich widokach), kontener i obrys */
/** donica z kwiatami (zrywanie – src/game/planters.ts); id z pozycji globalnej, `k` – wariant grafiki (planter{k} / planter_e{k}) */
export interface PlanterRef { id: string; gu: number; gv: number; s: Sprite; k: string }
export interface TreeRef { id: string; gu: number; gv: number; obj: Container; bx0: number; by0: number; bx1: number; by1: number; /** nazwy klatek w atlasie (pień, korona) */ look: string[]; /** rodzaj (ścinanie: poziom i drewno) */ kind: string }

const BUCKET = 128;
const EMPTY = new Uint8Array(0);
/** pas tekstury wysyłany w jednej klatce (1 Mi tekseli = 4 MB) */
const STRIP_TEXELS = 1 << 20;
interface Strip { src: BufferImageSource; y0: number; y1: number }
const NOPIX: Pix = { w: 0, h: 0, data: EMPTY };
/** tekstura z pikseli (alfa przemnożona w workerze) – wysłanie na GPU kilka ms zamiast 50–230 ms z <img> */
const bufSource = (p: Pix) => new BufferImageSource({ resource: p.data, width: p.w, height: p.h, format: 'rgba8unorm', alphaMode: 'premultiplied-alpha', scaleMode: 'nearest', autoGenerateMipmaps: false });

interface LoadedCell {
  /** prostokąt wszystkich obiektów w układzie komórki, jej przesunięcie w warstwie i czy coś z niej jest w warstwie (World.cull) */
  box: [number, number, number, number]; ox: number; oy: number; shown: boolean;
  info: CellInfo;
  meta: CellMeta;
  assets: CellAssets;
  ground: Sprite;
  water: ReturnType<typeof createWater>;
  items: Item[];
  sway: { s: Sprite; ph: number; amp: number }[];
  /** poświata latarni i pochodni (migotanie) */
  glows: { g: Graphics; ph: number }[];
  /** pochodnie: sprite płomienia (2 klatki) */
  torches: { s: Sprite; ph: number; flag?: string; n?: number; fps?: number }[];   // pochodnie (2 klatki), flagi i ogień w kominku (3 klatki, prefiks)
  /** dym z kominów */
  smokes: { g: Graphics; ph: number }[];
  sources: TextureSource[];
  /** miniatura terenu (minimapa) */
  thumb: CanvasImageSource | null;
  grid?: WorldGrid;
  trees: TreeRef[];
  planters: PlanterRef[];
  /** animowane obiekty podziemi: klatki z atlasu pasm; k – klatka wybrana przez grę (fps 0, np. skrzynia) */
  anims: { s: Sprite; f: Texture[]; fps: number; ph: number; k: number }[];
}

const key = (cx: number, cy: number) => `${cx},${cy}`;
const INTERIOR_BASE = 100;

/** dekodować widoki po obrocie na zapas? Tylko tam, gdzie jest na to pamięć (telefony i słabe komputery – same pliki) */
const SPARE_VIEWS = typeof navigator !== 'undefined' && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 8
  && !(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);

/** komórka doczytana, gdy środek już się przesunął dalej – pomijana */
class StaleCell extends Error {}

export class World {
  /** kontener świata: woda, grunt, warstwa głębi (pasma, obiekty, postacie) */
  readonly view = new Container();
  /** warstwa sortowana po głębi – tu trafiają też postacie i efekty */
  readonly layer = new Container();
  private readonly waterLayer = new Container();
  private readonly groundLayer = new Container();
  /** mgła za barierą (nad terenem i wodą, pod obiektami – za barierą nic nie stoi) */
  readonly fogLayer = new Container();
  private readonly cells = new Map<string, LoadedCell>();
  private readonly loading = new Map<string, Promise<LoadedCell>>();
  cx = 0;
  cy = 0;
  /** środek, do którego zmierzamy (ustawiany przed wczytaniem – do odrzucania spóźnionych sąsiadów) */
  private want = { cx: 0, cy: 0 };

  /** komórki świata + wnętrza (wnętrza mają współrzędne 100+, daleko od świata – bez sąsiadów) */
  private readonly all: CellInfo[];

  constructor(readonly info: WorldInfo, private readonly atlas: Atlas) {
    this.all = [...info.cells];
    WorldGrid.swim = new Set([info.seaH, info.streamH].filter((h): h is number => h != null).map((h) => h + 1));
    Object.entries(info.interiors ?? {}).forEach(([, it], i) => {
      this.all.push({ cx: INTERIOR_BASE + i * 10, cy: INTERIOR_BASE,   // co 10 – wnętrza nie są sąsiadami (bez „doklejonego” drugiego budynku)
        name: it.name, biome: 'interior', dir: it.dir });
    });
    this.layer.sortableChildren = true;
    this.view.addChild(this.waterLayer, this.groundLayer, this.fogLayer, this.layer);
  }

  get size() { return this.info.cellSize; }
  get gridSize() { return this.info.grid; }

  /** bieżąca komórka leży za barierą mgły (Open Sea, pustynia) */
  get isolated() { return !!this.cellAt(this.cx, this.cy)?.isolated; }
  /** czy dwie komórki należą do tej samej grupy (główny świat albo obszar za mgłą) */
  private sameGroup(a: CellInfo, cx: number, cy: number) {
    const b = this.cellAt(cx, cy);
    if (a.cx >= INTERIOR_BASE || cx >= INTERIOR_BASE) return true;
    // ramy z górami nie mają znacznika isolated: te wokół pustyni poznajemy po rzędzie (za barierą mgły)
    const iso = (c: CellInfo) => (c.frame ? c.cy >= (this.info.fogBank?.cy ?? Infinity) : !!c.isolated);
    return !b || (iso(a) === iso(b) && a.group === b.group);
  }
  /** czy z bieżącej komórki da się przejść (przelecieć) do komórki (cx, cy): istnieje, nie jest ramą i należy do tej samej krainy */
  joined(cx: number, cy: number): boolean {
    const b = this.cellAt(cx, cy), a = this.cellAt(this.cx, this.cy);
    return !!b && !b.frame && !!b.isolated === !!a?.isolated && b.group === a?.group;
  }
  /** bieżąca komórka należy do Tornemii */
  get inTornemia() { return this.cellAt(this.cx, this.cy)?.group === 'tornemia'; }

  cellAt(cx: number, cy: number): CellInfo | undefined {
    return this.all.find((c) => c.cx === cx && c.cy === cy);
  }

  /** współrzędne komórki wnętrza o danym kluczu (np. 'shop') */
  interiorCell(name: string): { cx: number; cy: number } | undefined {
    const i = Object.keys(this.info.interiors ?? {}).indexOf(name);          // po kolejności: sklepy Tornemii mają wspólny katalog grafik
    return i < 0 ? undefined : { cx: INTERIOR_BASE + i * 10, cy: INTERIOR_BASE };
  }

  get inInterior(): boolean { return this.cx >= INTERIOR_BASE; }
  /** podziemia (katakumby, jaskinia): wnętrze z potworami – wolno walczyć, rzucać czary i skakać po tarasach */
  get inDungeon(): boolean { return this.inInterior && !!this.dungeonAt(this.cx, this.cy); }
  /** budynek (sklep, karczma, wrak): bez walki i potworów */
  get indoors(): boolean { return this.inInterior && !this.inDungeon; }
  /** czy w komórce (cx, cy) żyją teraz potwory i leży łup: wczytana komórka świata, a w podziemiach – tylko bieżący poziom */
  mobCell(cx: number, cy: number): boolean {
    if (this.inInterior) return this.inDungeon && cx === this.cx && cy === this.cy;
    return cx < INTERIOR_BASE && this.isLoaded(cx, cy);
  }
  /** opis wnętrza-podziemi w komórce (cx, cy) albo null */
  dungeonAt(cx: number, cy: number): InteriorInfo['dungeon'] | null {
    if (cx < INTERIOR_BASE || cy !== INTERIOR_BASE) return null;
    return Object.values(this.info.interiors ?? {})[(cx - INTERIOR_BASE) / 10]?.dungeon ?? null;
  }

  /** klatka obiektu stojącego (skrzynia w podziemiach: 0 zamknięta, 1 otwarta) w bieżącej komórce */
  setAnim(i: number, k: number) { const a = this.current.anims[i]; if (a) a.k = k; }

  /** bieżąca komórka (zawsze wczytana) */
  get current(): LoadedCell { return this.cells.get(key(this.cx, this.cy))!; }
  /**
   * w warstwie głębi są tylko obiekty blisko ekranu (prostokąt w pikselach warstwy świata + margines); pozostałe czekają poza
   * nią – Pixi sortuje i przegląda co klatkę wszystkie dzieci warstwy, a w kilku komórkach jest ich kilkadziesiąt tysięcy.
   * Widoczność logiczna (`visible`: wnętrza, ścięte drzewa) i zasłanianie (siatka kubełków) od tego nie zależą.
   * Wywoływane kilka razy na sekundę oraz zaraz po `cullDirty` (nowa albo przesunięta komórka).
   */
  cullDirty = true;
  private lastCull = [0, 0, 0, 0];
  cull(x0: number, y0: number, x1: number, y1: number) {
    const PAD = 160;
    // kamera prawie nie drgnęła od ostatniego przeglądu – zapas marginesu wystarcza
    const L = this.lastCull;
    if (!this.cullDirty && Math.abs(x0 - L[0]) < 24 && Math.abs(y0 - L[1]) < 24 && Math.abs(x1 - L[2]) < 24 && Math.abs(y1 - L[3]) < 24) return;
    this.lastCull = [x0, y0, x1, y1];
    x0 -= PAD; y0 -= PAD; x1 += PAD; y1 += PAD;
    this.cullDirty = false;
    for (const c of this.cells.values()) {
      // cała komórka poza ekranem i nic z niej nie zostało w warstwie
      const near = c.ox + c.box[2] >= x0 && c.ox + c.box[0] <= x1 && c.oy + c.box[3] >= y0 && c.oy + c.box[1] <= y1;
      if (!near && !c.shown) continue;
      c.shown = near;
      for (const it of c.items) {
        const o = it.obj, x = it.x + c.ox, y = it.y + c.oy, on = x + it.bx1 >= x0 && x + it.bx0 <= x1 && y + it.by1 >= y0 && y + it.by0 <= y1;
        if (on === !!it.on) continue;
        it.on = on;
        if (on) this.layer.addChild(o); else this.layer.removeChild(o);
      }
    }
  }

  /** nowe drzewa po zbudowaniu komórki (stan ścinania przywraca TreeManager) */
  onTrees?: (t: TreeRef[]) => void;
  /** drzewa wczytanych, widocznych komórek świata */
  /** donice wczytanych, widocznych komórek świata */
  planterRefs(): PlanterRef[] {
    if (this.inInterior) return [];
    const out: PlanterRef[] = [];
    for (const c of this.cells.values()) if (c.ground.visible && c.info.cx < INTERIOR_BASE) out.push(...c.planters);
    return out;
  }
  /** łóżko z woźnicą w ostatnio zbudowanym wnętrzu piętra karczmy (null – poza nim) */
  coachBed: Sprite | null = null;
  /** podmiana klatki sprite'a z atlasu (np. pusta donica) */
  setFrame(s: Sprite, name: string): void { this.atlas.setFrame(s, name); }
  treeRefs(): TreeRef[] {
    if (this.inInterior) return [];
    const out: TreeRef[] = [];
    for (const c of this.cells.values()) if (c.ground.visible && c.info.cx < INTERIOR_BASE) out.push(...c.trees);
    return out;
  }
  /** obrazy terenu wczytanych (widocznych) komórek z pozycją w układzie warstwy świata – do minimapy */
  groundImages(): { img: CanvasImageSource; x: number; y: number; w: number; h: number }[] {
    const out: { img: CanvasImageSource; x: number; y: number; w: number; h: number }[] = [];
    for (const c of this.cells.values()) {
      if (!c.ground.visible || c.ground.destroyed || !c.thumb) continue;
      const src = c.ground.texture.source;
      out.push({ img: c.thumb, x: c.ground.x, y: c.ground.y, w: src.width, h: src.height });
    }
    return out;
  }
  get meta(): CellMeta { return this.current.meta; }
  get name(): string { return this.current.info.name; }

  /** siatka chodzenia bieżącej komórki (tworzona przy pierwszym użyciu) */
  get grid(): WorldGrid {
    const c = this.current;
    return this.mkGrid(c);
  }

  /** budowle stawiane przez kod: poprawki siatki chodzenia wczytanej komórki (cx, cy, siatka) */
  gridPatch?: (cx: number, cy: number, g: WorldGrid) => void;
  /** prostokąty globalne [u0, u1, v0, v1], w których nie stawiamy obiektów z generatora (drzewa, krzewy pod budowlami) */
  hideRects: [number, number, number, number][] = [];

  private hidden(gu: number, gv: number) {
    return this.hideRects.some(([a, b, c0, d]) => gu >= a && gu <= b && gv >= c0 && gv <= d);
  }

  /** ukrywa obiekty generatora pod budowlami w komórkach zbudowanych przed dopisaniem hideRects */
  applyHide() {
    for (const cell of this.cells.values()) {
      for (const it of cell.items) if (it.g && this.hidden(it.g[0], it.g[1])) it.obj.visible = false;
      cell.trees = cell.trees.filter((t) => { if (this.hidden(t.gu, t.gv)) { t.obj.visible = false; return false; } return true; });
    }
  }
  private mkGrid(c: LoadedCell): WorldGrid {
    if (!c.grid) {
      c.grid = new WorldGrid(c.meta, c.assets.px.walk, c.assets.px.pick);
      if (c.info.cx < INTERIOR_BASE) this.gridPatch?.(c.info.cx, c.info.cy, c.grid);
    }
    return c.grid;
  }

  isLoaded(cx: number, cy: number) { return this.cells.has(key(cx, cy)); }

  /** czy bieżąca komórka jest wczytana (przy zmianie widoku na chwilę nie jest) */
  get hasCurrent(): boolean { return this.cells.has(key(this.cx, this.cy)); }

  /** komórki aktualnie wczytane (bieżąca i sąsiedzi) */
  loadedCells(): { cx: number; cy: number; biome: string }[] {
    return [...this.cells.values()].map((c) => ({ cx: c.info.cx, cy: c.info.cy, biome: c.info.biome }));
  }

  /** siatka chodzenia dowolnej wczytanej komórki */
  gridAt(cx: number, cy: number): WorldGrid | null {
    const c = this.cells.get(key(cx, cy));
    if (!c) return null;
    return this.mkGrid(c);
  }

  /** współrzędne globalne (teksele świata) → komórka i lokalne */
  private locate(gu: number, gv: number): { g: WorldGrid; u: number; v: number } | null {
    const C = this.size, cx = Math.floor(gu / C), cy = Math.floor(gv / C);
    const g = this.gridAt(cx, cy);
    return g ? { g, u: gu - cx * C, v: gv - cy * C } : null;
  }

  /** czy punkt globalny jest przechodni (komórka musi być wczytana) */
  /** wysokość terenu w punkcie globalnym (0 poza wczytanymi komórkami / poza siatką chodzenia) */
  heightGlobal = (gu: number, gv: number): number => {
    const l = this.locate(gu, gv);
    return l ? this.groundH(l) : 0;
  };
  /** niski pomost (most nad strumieniem) w punkcie; mostów nad bramami miasta nie liczy */
  private lowDeck(l: { g: WorldGrid; u: number; v: number }): number[] | null {
    const d = l.g.deckAt(l.u, l.v);
    return d && isBridge(d) ? d : null;
  }
  /** wysokość gruntu; nad wodą pod mostem – pomost (tam chodzą potwory) */
  private groundH(l: { g: WorldGrid; u: number; v: number }): number {
    return this.lowDeck(l)?.[4] ?? l.g.heightAt(l.u, l.v);
  }
  /** gdzie mogą chodzić potwory: ląd i mosty nad strumieniem */
  mobWalk = (gu: number, gv: number): boolean => {
    const l = this.locate(gu, gv);
    return !!l && (this.landAt(l.g, l.u, l.v) || !!this.lowDeck(l));
  };
  /** podziemia: czy punkt nie zasłania widoku (ściany zasłaniają; przepaść, woda i obiekty – nie); drugi kanał walk.png (tools/dungeons.py) */
  sightGlobal = (gu: number, gv: number): boolean => {
    const l = this.locate(gu, gv);
    return !!l && l.g.sightAt(l.u, l.v);
  };
  /** odcień postaci w punkcie globalnym: w podziemiach mrok rozjaśniany przez światła poziomu, gdzie indziej biały */
  tintAt(gu: number, gv: number): number {
    const d = this.inDungeon ? this.dungeonAt(this.cx, this.cy) : null;
    if (!d) return 0xffffff;
    const u = gu - this.cx * this.size, v = gv - this.cy * this.size;
    let k = 0, cold = 0;
    for (const [lu, lv, r, c] of d.lights) {
      const x = 1 - Math.hypot(u - lu, v - lv) / r;
      if (x > k) { k = x; cold = c; }
    }
    // pełne światło od połowy promienia; stopnie co 1/8, żeby odcień nie pływał co klatkę
    const a = Math.round(Math.min(1, k * 1.8) * 8) / 8, b = DUNGEON_DIM + (1 - DUNGEON_DIM) * a;
    const ch = (m: number) => Math.round(255 * Math.min(1, b * m));
    return cold ? (ch(0.94) << 16) | (ch(1) << 8) | ch(1) : (ch(1) << 16) | (ch(0.98) << 8) | ch(0.92 + 0.08 * (1 - a));
  }
  /** głębia rysowania postaci na moście w punkcie globalnym (nad sprite'em mostu) albo null – nie na moście */
  deckZ(gu: number, gv: number): number | null {
    const l = this.locate(gu, gv), d = l && this.lowDeck(l);
    if (!l || !d || isArched(d)) return null;
    const du = gu - this.cx * this.size - l.u, dv = gv - this.cy * this.size - l.v;
    return Math.round(l.g.deckDepth([d[0] + du, d[1] + du, d[2] + dv, d[3] + dv], depthOf)) * 10 + 7;
  }

  /** komórka siatki z taflą morza (pływanie) */
  private get seaCell() { return (this.info.seaH ?? -99) + 1; }
  private get streamCell() { return (this.info.streamH ?? -99) + 1; }
  /** ląd (przechodni, nie morze) – dla potworów i łupu */
  landAt(g: { cellH(i: number, j: number): number; cellOf(u: number, v: number): [number, number] }, u: number, v: number): boolean {
    const h = g.cellH(...g.cellOf(u, v));
    return h > 0 && h !== this.seaCell && h !== this.streamCell;
  }
  landGlobal = (gu: number, gv: number): boolean => {
    const l = this.locate(gu, gv);
    return !!l && this.landAt(l.g, l.u, l.v);
  };
  /** czy punkt globalny leży na wysepce na morzu (bez potworów) */
  onIsland(gu: number, gv: number): boolean {
    for (const [u, v, r] of this.info.seaIslands ?? []) if (Math.hypot(gu - u, gv - v) < r) return true;
    return false;
  }
  /** czy punkt globalny to morze (bohater pływa) */
  seaGlobal = (gu: number, gv: number): boolean => {
    const l = this.locate(gu, gv);
    return !!l && l.g.cellH(...l.g.cellOf(l.u, l.v)) === this.seaCell;
  };

  /** czy punkt globalny to woda do pływania (morze albo strumień) */
  swimGlobal = (gu: number, gv: number): boolean => {
    const l = this.locate(gu, gv);
    if (!l) return false;
    const h = l.g.cellH(...l.g.cellOf(l.u, l.v));
    return h === this.seaCell || h === this.streamCell;
  };

  walkableGlobal = (gu: number, gv: number): boolean => {
    const l = this.locate(gu, gv);
    return !!l && l.g.cellH(...l.g.cellOf(l.u, l.v)) > 0;
  };

  /** punkt globalny o znanej wysokości (np. obiekt poza siatką chodzenia) → piksel widoku */
  toScreenGlobalH(gu: number, gv: number, h: number): [number, number] {
    const u = gu - this.cx * this.size, v = gv - this.cy * this.size, M = this.meta;
    const [p, q] = rotLocal(u, v, M.size, M.rot ?? 0);
    return [p - q + M.X0, Math.floor((p + q) / 2) - h + M.Y0];
  }

  /** punkt globalny → piksel widoku bieżącej komórki */
  toScreenGlobal(gu: number, gv: number): [number, number] {
    const l = this.locate(gu, gv);
    const u = gu - this.cx * this.size, v = gv - this.cy * this.size;
    const h = l ? this.groundH(l) : 0;
    const M = this.meta;
    const [p, q] = rotLocal(u, v, M.size, M.rot ?? 0);
    return [p - q + M.X0, Math.floor((p + q) / 2) - h + M.Y0];
  }

  /** Ustawia środek na (cx, cy): czeka na tę komórkę, sąsiadów doczytuje w tle. */
  async center(cx: number, cy: number): Promise<void> {
    this.want = { cx, cy };
    const toInterior = cx >= INTERIOR_BASE;
    // wejście do budynku: świat zostaje w pamięci (ukryty) – wyjście jest natychmiastowe; odkładany dopiero po
    // wczytaniu wnętrza, żeby bieżąca komórka istniała przez cały czas
    const parkWorld = toInterior && !this.inInterior && this.cells.size > 0;
    // wnętrza zawsze w widoku 0 (ściany tylne z wystrojem); świat w widoku wybranym klawiszami , .
    const r = toInterior ? 0 : this.rot;
    if (r !== VIEW.r) { if (!parkWorld) this.dropAll(); VIEW.r = r; }
    if (!toInterior) this.unpark(r);
    VIEW.C = this.size;
    const worldRot = this.rot;
    await this.ensure(cx, cy);
    if (parkWorld) this.park(worldRot);
    this.cx = cx;
    this.cy = cy;
    // zwolnij komórki dalsze niż 1 od środka
    for (const [k, c] of this.cells) {
      if (Math.abs(c.info.cx - cx) > 1 || Math.abs(c.info.cy - cy) > 1 || !this.sameGroup(c.info, cx, cy)) { this.unload(c); this.cells.delete(k); }
    }
    for (const c of this.cells.values()) this.place(c);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nb = this.cellAt(cx + dx, cy + dy);
      if ((dx || dy) && nb && !toInterior && this.sameGroup(nb, cx, cy)) {
        void this.ensure(cx + dx, cy + dy).catch((e) => { if (!(e instanceof StaleCell || e instanceof Cancelled)) console.error(e); });
      }
    }
    // pozostałe widoki bieżącej komórki – w tle, po sąsiadach
    for (const k of [...this.spare.keys()]) if (!k.startsWith(`${key(cx, cy)}/`)) { this.spare.get(k)!.lane.dead = true; this.spare.delete(k); }
    repump();
    clearTimeout(this.prefetchT);
    this.prefetchT = setTimeout(() => this.prefetchViews(), 1200);
  }
  private prefetchT: ReturnType<typeof setTimeout> | undefined;

  /** czy przejście do komórki nie wymaga wczytywania (wczytana albo odłożona na czas pobytu we wnętrzu) */
  isReady(cx: number, cy: number): boolean {
    if (this.cells.has(key(cx, cy))) return true;
    const r = cx >= INTERIOR_BASE ? 0 : this.rot;
    return !!this.parked && this.parked.r === r && this.parked.cells.some((c) => c.info.cx === cx && c.info.cy === cy);
  }

  /** wybrany obrót widoku świata (0–3, co 90°) */
  rot = 0;

  /** zmienia obrót: obrazy komórek są inne dla każdego widoku – przeładowanie bieżącej i sąsiadów */
  async rotate(dir: 1 | -1): Promise<void> {
    this.rot = (this.rot + dir + 4) % 4;
    await this.center(this.cx, this.cy);
  }

  /** pliki pozostałych widoków bieżącej komórki do pamięci podręcznej przeglądarki (szybszy obrót) */
  prefetchViews() {
    const info = this.cellAt(this.cx, this.cy);
    if (!info || this.inInterior) return;
    // widoki po obrocie w lewo i w prawo – zdekodowane na zapas (obrót bez czekania); przeciwny – same pliki
    for (const d of [1, 3]) {
      const r = (this.rot + d) % 4, k = `${key(info.cx, info.cy)}/${r}`;
      if (!SPARE_VIEWS) { prefetchCell(info, r); continue; }
      if (this.spare.has(k)) continue;
      const lane: Lane = { prio: 2 }, p = loadCell(info, r, lane);
      this.spare.set(k, { p, lane });
      p.catch(() => { if (this.spare.get(k)?.p === p) this.spare.delete(k); });
    }
    prefetchCell(info, (this.rot + 2) % 4);
  }
  /** zdekodowane widoki bieżącej komórki po obrocie (ok. 70 MB pamięci na widok) – zużywane przy obrocie, zwalniane po zmianie komórki */
  private readonly spare = new Map<string, { p: Promise<CellAssets>; lane: Lane }>();
  /** komórki w trakcie dekodowania (odwoływane przy zmianie widoku) */
  private readonly lanes = new Set<Lane>();
  /** komórka ze stosu na zapas albo z dysku */
  private fetchCell(info: CellInfo, r: number, urgent: boolean): Promise<CellAssets> {
    const k = `${key(info.cx, info.cy)}/${r}`, s = this.spare.get(k);
    this.spare.delete(k);                                         // piksele są jednorazowe (zwalniane po wysłaniu na GPU)
    if (s) { s.lane.prio = urgent ? 0 : 1; repump(); return s.p.catch(() => loadCell(info, r)); }
    const lane: Lane = { prio: urgent ? 0 : 1 };
    this.lanes.add(lane);
    return loadCell(info, r, lane).finally(() => this.lanes.delete(lane));
  }

  /** komórki świata odłożone na czas pobytu we wnętrzu (ukryte, nie zwalniane) */
  private parked: { cells: LoadedCell[]; r: number } | null = null;

  private showCell(c: LoadedCell, on: boolean) {
    c.ground.visible = on;
    c.water.sprite.visible = on;
    for (const it of c.items) it.obj.visible = on;
  }

  private park(r: number) {
    this.dropParked();
    const world = [...this.cells.values()].filter((c) => c.info.cx < INTERIOR_BASE);
    this.parked = { cells: world, r };
    for (const c of world) { this.showCell(c, false); this.cells.delete(key(c.info.cx, c.info.cy)); }
    this.loading.clear();
    this.hashDirty = true;
  }

  /** przywraca odłożone komórki świata (ten sam widok); inny widok – zwalnia je */
  private unpark(r: number) {
    const p = this.parked;
    if (!p) return;
    this.parked = null;
    if (p.r !== r) { for (const c of p.cells) this.unload(c); return; }
    for (const c of p.cells) {
      const k = key(c.info.cx, c.info.cy);
      if (this.cells.has(k)) { this.unload(c); continue; }
      this.showCell(c, true);
      this.cells.set(k, c);
    }
    this.hashDirty = true;
  }

  private dropParked() {
    if (this.parked) for (const c of this.parked.cells) this.unload(c);
    this.parked = null;
  }

  /** usuwa wszystkie wczytane komórki (zmiana widoku) */
  private dropAll() {
    for (const l of this.lanes) l.dead = true;
    repump();
    for (const c of this.cells.values()) this.unload(c);
    this.cells.clear();
    this.loading.clear();
  }

  update(t: number, dt: number) {
    if (this.trash.length) this.flushTrash(400);
    // bieżąca komórka zawsze widoczna (np. sąsiad, na którego weszliśmy, zanim jego tekstury zdążyły pójść na GPU)
    if (this.pending.size) { const cur = this.cells.get(key(this.cx, this.cy)); if (cur && this.pending.has(cur)) { this.flushUploads(cur); this.setCellShown(cur, true); } }
    for (const c of this.cells.values()) {
      c.water.update(t, dt);
      if (!c.shown) continue;                                     // nic z komórki nie jest blisko ekranu
      // tylko obiekty będące w warstwie (World.cull)
      for (const w of c.sway) if (w.s.parent?.parent) w.s.x = Math.round(Math.sin(t * 1.3 + w.ph) * w.amp);
      for (const l of c.glows) if (l.g.parent?.parent) l.g.alpha = 0.8 + 0.2 * Math.sin(t * 7.3 + l.ph) * Math.sin(t * 2.1 + l.ph * 2);
      for (const sm of c.smokes) {
        if (!sm.g.parent?.parent) continue;
        // dym z komina: kłęby unoszą się, rosną i znikają, wiatr znosi je w prawo
        const g = sm.g.clear();
        for (let i = 0; i < 9; i++) {
          const p = (t * 0.22 + i / 9 + sm.ph) % 1;
          const x = Math.sin(t * 0.9 + i * 1.7) * 2 + p * 16, y = -p * 64;
          g.circle(Math.round(x), Math.round(y), 2.5 + p * 7).fill({ color: p < 0.3 ? 0x8a8690 : 0xb8b4bc, alpha: 0.5 * (1 - p) * Math.min(1, p * 6) });
        }
      }
      for (const a of c.anims) {
        const f = a.f[a.fps ? Math.floor((t * a.fps) + a.ph * a.f.length) % a.f.length : a.k];
        if (a.s.texture !== f) a.s.texture = f;
      }
      for (const tc of c.torches) {
        if (tc.flag) this.atlas.setFrame(tc.s, `${tc.flag}_${Math.floor(t * (tc.fps ?? 5) + tc.ph * 3) % (tc.n ?? 3)}`);
        else this.atlas.setFrame(tc.s, Math.floor(t * 7 + tc.ph * 7) % 2 ? 'torch1' : 'torch0');
      }
    }
  }

  // ------------------------------------------------------------------ wczytywanie i rozmieszczenie
  /** kolejka budowy sąsiadów: każda następna dopiero w kolejnej klatce */
  private buildChain: Promise<void> = Promise.resolve();
  private buildSlot(): Promise<void> {
    const next = this.buildChain.then(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
    this.buildChain = next;
    return next;
  }
  /** wysłanie tekstur na GPU zawczasu, jedna na klatkę (ustawia gra: renderer.texture.initSource) */
  uploader: ((src: TextureSource) => void) | null = null;
  private readonly uploadQueue: (TextureSource | (() => void) | Strip)[] = [];
  private pumping = false;
  /** wysłanie tekstury na GPU zawczasu (np. arkusze NPC miasta – inaczej wysyłane w klatce, w której pierwszy raz są widoczne) */
  preUpload(src: TextureSource) { if (!this.uploadQueue.includes(src)) { this.uploadQueue.push(src); this.pumpUploads(); } }
  private pumpUploads() {
    if (this.pumping || !this.uploader) return;
    this.pumping = true;
    const step = () => {
      let it = this.uploadQueue.shift();
      // znaczniki w kolejce (funkcje) – np. pokazanie komórki po wysłaniu jej tekstur
      while (typeof it === 'function') { it(); it = this.uploadQueue.shift(); }
      if (!it) { this.pumping = false; return; }
      if (it instanceof TextureSource) { if (!it.destroyed) this.uploadQueue.unshift(...this.upload(it)); }
      else if (!it.src.destroyed) this.strip(it);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /**
   * wysłanie tekstury na GPU. Duże bufory komórek (do 4096×2597) idą pasami po STRIP_TEXELS tekseli na klatkę:
   * najpierw sama rezerwacja tekstury (bez danych), potem kolejne pasy (texSubImage2D). Zwraca pasy do wysłania;
   * `now` – wszystko od razu (komórka potrzebna w tej klatce). Po wysłaniu piksele są zwalniane – Pixi nie zwalnia
   * sam tekstur bez `autoGarbageCollect`, więc ponowne wysłanie nie jest potrzebne.
   */
  private upload(src: TextureSource, now = false): Strip[] {
    const big = src instanceof BufferImageSource && src.pixelWidth * src.pixelHeight > STRIP_TEXELS && !now;
    const data = src.resource;
    try {
      if (big) (src as { resource: unknown }).resource = null;                       // texImage2D bez danych: tylko rezerwacja pamięci GPU
      this.uploader!(src);
    } catch { if (big) src.resource = data; return []; /* tekstura wyśle się przy pierwszym rysowaniu */ }
    if (!(src instanceof BufferImageSource)) return [];
    if (!big) { this.release(src); return []; }
    src.resource = data;
    const rows = Math.max(1, Math.floor(STRIP_TEXELS / src.pixelWidth)), out: Strip[] = [];
    for (let y = 0; y < src.pixelHeight; y += rows) out.push({ src, y0: y, y1: Math.min(src.pixelHeight, y + rows) });
    return out;
  }
  /** tekstury komórki, która musi być widoczna już teraz – wysyłane od razu (bez czekania w kolejce) */
  private flushUploads(c: LoadedCell) {
    const mine = new Set<TextureSource>([...c.sources, ...c.water.sources]);
    const q = this.uploadQueue, rest: typeof q = [];
    for (const it of q) {
      if (it instanceof TextureSource && mine.has(it)) this.upload(it, true);
      else if (typeof it === 'object' && !(it instanceof TextureSource) && mine.has(it.src)) this.strip(it);
      else rest.push(it);
    }
    q.length = 0; q.push(...rest);
  }
  private strip(st: Strip) {
    const w = st.src.pixelWidth;
    st.src.update(st.y0 * w, st.y1 * w);
    if (st.y1 >= st.src.pixelHeight) this.release(st.src);
  }
  private release(src: BufferImageSource) {
    if ((src as unknown as { _gpuData?: object })._gpuData && Object.keys((src as unknown as { _gpuData: object })._gpuData).length) src.resource = EMPTY;
  }
  private ensure(cx: number, cy: number): Promise<LoadedCell> {
    const k = key(cx, cy);
    const have = this.cells.get(k);
    if (have) return Promise.resolve(have);
    let p = this.loading.get(k);
    if (!p) {
      const info = this.cellAt(cx, cy);
      if (!info) return Promise.reject(new Error(`No such cell ${k}`));
      const r = VIEW.r;
      // komórka, na którą wchodzimy, buduje się od razu; sąsiedzi – po jednej na klatkę (bez zacięć przy przejściu)
      const urgent = !this.cells.size || (cx === this.want.cx && cy === this.want.cy);
      p = this.fetchCell(info, info.biome === 'interior' ? 0 : r, urgent).then((assets) => (urgent ? assets : this.buildSlot().then(() => assets))).then((assets) => {
        this.loading.delete(k);
        if (r !== VIEW.r) throw new StaleCell();                    // w międzyczasie zmieniono widok
        // w międzyczasie środek mógł odjechać – wtedy nie budujemy
        if (this.cells.size && (Math.abs(cx - this.want.cx) > 1 || Math.abs(cy - this.want.cy) > 1)) throw new StaleCell();
        const c = this.build(info, assets);
        this.cells.set(k, c);
        this.place(c);
        // sąsiad pokazuje się dopiero po wysłaniu jego tekstur na GPU (po jednej na klatkę) – inaczej pierwsze rysowanie
        // wysyłało kilka dużych obrazów terenu naraz (zacięcia przy przejściu, np. przy murach miasta)
        const hide = !urgent && !!this.uploader;
        const srcs = [...c.sources, ...c.water.sources];
        if (hide) {
          this.setCellShown(c, false);
          for (const src of srcs) this.uploadQueue.push(src);
          this.uploadQueue.push(() => { if (this.cells.get(k) === c) this.setCellShown(c, true); });
          this.pumpUploads();
        } else if (this.uploader) for (const src of srcs) this.upload(src, true);   // komórka potrzebna od razu (kilka ms na teksturę)
        return c;
      });
      p.catch(() => this.loading.delete(k));
      this.loading.set(k, p);
    }
    return p;
  }

  /** komórki ukryte do czasu wysłania ich tekstur na GPU */
  private readonly pending = new Set<LoadedCell>();
  /** pokazanie / ukrycie komórki do czasu wysłania tekstur */
  private setCellShown(c: LoadedCell, on: boolean) {
    if (on) { if (!this.pending.delete(c)) return; } else this.pending.add(c);
    this.showCell(c, on);
  }

  private build(info: CellInfo, assets: CellAssets): LoadedCell {
    const meta = assets.meta, C = meta.size;
    const groundSrc = bufSource(assets.tex.ground), bandsSrc = bufSource(assets.tex.bands);
    const ground = new Sprite(new Texture({ source: groundSrc }));
    const water = createWater(this.info.WA, this.info.BAYER, assets.tex.waterA, assets.tex.waterB, assets.px.waterBox);
    // piksele są już w źródłach tekstur – CellAssets ich nie trzyma (zwalniane po wysłaniu na GPU)
    assets.tex = { ground: NOPIX, bands: NOPIX, waterA: null, waterB: null };
    this.groundLayer.addChild(ground);
    this.waterLayer.addChild(water.sprite);
    const items: Item[] = [];
    for (const b of meta.bands) {
      const s = new Sprite(subTexture(bandsSrc, b.ax, b.ay, b.w, b.h));
      items.push({ obj: s, x: b.x, y: b.y, z: depthZ(b.z, 0), bx0: 0, by0: 0, bx1: b.w, by1: b.h });
    }
    // obiekty tylko z rdzenia komórki (margines pokazują sąsiedzi – bez podwójnych drzew)
    const sway: LoadedCell['sway'] = [];
    const glows: LoadedCell['glows'] = [];
    const torches: LoadedCell['torches'] = [];
    const smokes: LoadedCell['smokes'] = [];
    const trees: TreeRef[] = [];
    const planters: PlanterRef[] = [];
    for (const e of meta.ents) {
      const a = e.x - meta.X0, u = (e.z + a) / 2, v = (e.z - a) / 2;
      if (u < 0 || v < 0 || u >= C || v >= C) continue;
      let eg: [number, number] | undefined;
      if (info.cx < INTERIOR_BASE) {
        const [hu, hv] = rotLocal(u, v, C, (4 - (meta.rot ?? 0)) % 4);
        eg = [info.cx * C + hu, info.cy * C + hv];
        if (this.hidden(eg[0], eg[1])) continue;
      }
      const isTree = e.k === 'tree' || e.s[0]?.startsWith('ptree_');
      const c = new Container();
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (const n of e.s) {
        const s = this.atlas.sprite(n);
        c.addChild(s);
        const f = this.atlas.frame(n);
        bx0 = Math.min(bx0, -f[4] - 2); by0 = Math.min(by0, -f[5]);
        bx1 = Math.max(bx1, f[2] - f[4] + 2); by1 = Math.max(by1, f[3] - f[5]);
        if (n.endsWith('_c') || e.k === 'bush') sway.push({ s, ph: e.ph ?? 0, amp: e.k === 'bush' ? 0.55 : 0.85 });
      }
      if (e.k === 'lamp' || e.k === 'torch') {
        const lamp = e.k === 'lamp';
        const g = new Graphics();
        g.blendMode = 'add';
        const ly = lamp ? -49 : -20;
        if (lamp) g.ellipse(1, 0, 28, 12).fill({ color: 0xffb040, alpha: 0.10 });
        // big – pochodnie w karczmie: szeroka, ciepła poświata na ścianie
        if (e.big) g.ellipse(1, ly + 4, 46, 34).fill({ color: 0xff9a30, alpha: 0.09 });
        g.circle(1, ly, lamp ? 18 : e.big ? 22 : 14).fill({ color: 0xffc860, alpha: e.big ? 0.13 : 0.10 });
        g.circle(1, ly, lamp ? 10 : e.big ? 10 : 7).fill({ color: 0xffe090, alpha: 0.16 });
        c.addChild(g);
        glows.push({ g, ph: (e.x * 0.37 + e.y * 0.11) % 6.28 });
        if (!lamp) torches.push({ s: c.children[0] as Sprite, ph: (e.x * 0.13) % 1 });
      }
      if (e.k === 'smoke') { const g = new Graphics(); c.addChild(g); smokes.push({ g, ph: (e.x * 0.071) % 1 }); }
      if (e.k === 'fire') {
        torches.push({ s: c.children[0] as Sprite, ph: e.ph ?? 0, flag: e.s[0].replace(/_\d+$/, '') });
        const g = new Graphics();
        g.blendMode = 'add';
        g.ellipse(0, -8, 60, 26).fill({ color: 0xff9a30, alpha: 0.10 });
        g.ellipse(0, -14, 30, 16).fill({ color: 0xffc060, alpha: 0.12 });
        c.addChild(g);
        glows.push({ g, ph: 1.3 });
      }
      if (e.k === 'anim') {
        // latarnie i świece z cmentarza: 4 klatki, 7 kl./s, ciepła poświata
        const lamp = e.s[0].startsWith('cemlamp'), stand = e.s[0].startsWith('candelab');
        torches.push({ s: c.children[0] as Sprite, ph: (e.x * 0.13 + e.y * 0.07) % 1, flag: e.s[0].replace(/_\d+$/, ''), n: 4, fps: 7 });
        const g = new Graphics();
        g.blendMode = 'add';
        const ly = lamp ? -30 : stand ? -72 : -14;
        if (e.big) g.ellipse(0, ly + 6, stand ? 40 : 30, stand ? 26 : 18).fill({ color: 0xff9a30, alpha: 0.08 });
        g.circle(0, ly, lamp ? 16 : e.big ? 18 : 12).fill({ color: 0xffc860, alpha: e.big ? 0.12 : 0.10 });
        g.circle(0, ly, lamp ? 8 : 6).fill({ color: 0xffe090, alpha: 0.14 });
        c.addChild(g);
        glows.push({ g, ph: (e.x * 0.37 + e.y * 0.11) % 6.28 });
      }
      if (e.k === 'flag') torches.push({ s: c.children[0] as Sprite, ph: e.ph ?? 0, flag: e.s[0].replace(/_\d+$/, '') });
      // śmigi wiatraka: 6 klatek ćwierćobrotu
      if (e.k === 'spin') torches.push({ s: c.children[0] as Sprite, ph: e.ph ?? 0, flag: e.s[0].replace(/_\d+$/, ''), n: 6, fps: 7 });
      // sznur z lampionami: odcinki tego samego sznura kołyszą się razem (4 klatki, 6 kl./s)
      if (e.k === 'lstring') torches.push({ s: c.children[0] as Sprite, ph: 0, flag: e.s[0].replace(/_\d+$/, ''), n: 4, fps: 6 });
      items.push({ obj: c, x: e.x, y: e.y, z: depthZ(e.zd ?? e.z, 5), bx0, by0, bx1, by1, g: eg, ...(e.k === 'lstring' ? { noOcc: true } : {}) });
      if (isTree && info.cx < INTERIOR_BASE) {
        // widok → lokalne (u, v) świata: odwrotny obrót; id z pozycji globalnej (stałe przy obrocie widoku)
        const [lu, lv] = rotLocal(u, v, C, (4 - (meta.rot ?? 0)) % 4);
        const gu = info.cx * C + lu, gv = info.cy * C + lv;
        trees.push({ id: `${Math.round(gu / 4)},${Math.round(gv / 4)}`, gu, gv, obj: c, bx0, by0, bx1, by1, look: e.s, kind: treeKindOf(e.s[0] ?? '') });
      }
      // łóżko z woźnicą (piętro karczmy, quest „The Stone Face”): gra podmienia klatkę leży / siedzi
      if (e.s[0] === 'bed_coach_lie') this.coachBed = c.children[0] as Sprite;
      const pm = /^planter(\d)$/.exec(e.s[0] ?? '');
      if (pm && info.cx < INTERIOR_BASE) {
        const [lu, lv] = rotLocal(u, v, C, (4 - (meta.rot ?? 0)) % 4);
        const gu = info.cx * C + lu, gv = info.cy * C + lv;
        planters.push({ id: `${Math.round(gu / 4)},${Math.round(gv / 4)}`, gu, gv, s: c.children[0] as Sprite, k: pm[1] });
      }
    }
    const anims: LoadedCell['anims'] = (meta.anims ?? []).map((a, i) => {
      const f = a.f.map(([ax, ay]) => subTexture(bandsSrc, ax, ay, a.w, a.h)), s = new Sprite(f[0]);
      items.push({ obj: s, x: a.x, y: a.y, z: depthZ(a.z, 1), bx0: 0, by0: 0, bx1: a.w, by1: a.h });
      return { s, f, fps: a.fps, ph: (i * 0.37) % 1, k: 0 };
    });
    const box: LoadedCell['box'] = [1e9, 1e9, -1e9, -1e9];
    for (const it of items) { box[0] = Math.min(box[0], it.x + it.bx0); box[1] = Math.min(box[1], it.y + it.by0); box[2] = Math.max(box[2], it.x + it.bx1); box[3] = Math.max(box[3], it.y + it.by1); }
    const cell: LoadedCell = { box, ox: 0, oy: 0, shown: false, anims, info, meta, assets, ground, water, items, sway, glows, torches, smokes, sources: [groundSrc, bandsSrc], thumb: assets.thumb, trees, planters };
    this.onTrees?.(trees);
    return cell;
  }

  /** położenie komórki względem bieżącego środka: przesunięcie obrazu i głębi */
  // ------------------------------------------------------------------ wykrywanie zasłaniania (siatka kubełków)
  private hash = new Map<number, Item[]>();
  private hashDirty = true;
  /** zasłony spoza komórek (budowle kodem: kuźnia, port, statek-widmo) – sprawdzane wprost, tylko widoczne */
  readonly extraOcc: Item[] = [];

  /** obiekty warstwy głębi z z > zMin, których prostokąt przecina (x0, y0)–(x1, y1) w pikselach widoku */
  occluders(x0: number, y0: number, x1: number, y1: number, zMin: number, out: Item[]): Item[] {
    if (this.hashDirty) this.rebuildHash();
    out.length = 0;
    const seen = new Set<Item>();
    for (let by = Math.floor(y0 / BUCKET); by <= Math.floor(y1 / BUCKET); by++) {
      for (let bx = Math.floor(x0 / BUCKET); bx <= Math.floor(x1 / BUCKET); bx++) {
        const list = this.hash.get(bx * 65536 + by);
        if (!list) continue;
        for (const it of list) {
          if (it.obj.zIndex <= zMin || it.noOcc || seen.has(it)) continue;
          const px = it.obj.x, py = it.obj.y;
          if (px + it.bx1 < x0 || px + it.bx0 > x1 || py + it.by1 < y0 || py + it.by0 > y1) continue;
          seen.add(it);
          out.push(it);
        }
      }
    }
    for (const it of this.extraOcc) {
      if (!it.obj.visible || it.obj.zIndex <= zMin) continue;
      const px = it.obj.x, py = it.obj.y;
      if (px + it.bx1 < x0 || px + it.bx0 > x1 || py + it.by1 < y0 || py + it.by0 > y1) continue;
      out.push(it);
    }
    return out;
  }

  private rebuildHash() {
    this.hash.clear();
    for (const c of this.cells.values()) {
      for (const it of c.items) {
        const px = it.obj.x, py = it.obj.y;
        for (let by = Math.floor((py + it.by0) / BUCKET); by <= Math.floor((py + it.by1) / BUCKET); by++) {
          for (let bx = Math.floor((px + it.bx0) / BUCKET); bx <= Math.floor((px + it.bx1) / BUCKET); bx++) {
            const k = bx * 65536 + by;
            let l = this.hash.get(k);
            if (!l) this.hash.set(k, (l = []));
            l.push(it);
          }
        }
      }
    }
    this.hashDirty = false;
  }

  private place(c: LoadedCell) {
    this.hashDirty = true;
    const G = this.gridSize;
    const [ax, ay] = rotCell(c.info.cx, c.info.cy, G), [bx, by] = rotCell(this.cx, this.cy, G);
    const dx = c.info.cx >= INTERIOR_BASE ? 0 : ax - bx, dy = c.info.cx >= INTERIOR_BASE ? 0 : ay - by, C = c.meta.size;
    const ox = (dx - dy) * C, oy = ((dx + dy) * C) / 2, oz = (dx + dy) * C * 10;
    c.ground.position.set(ox, oy);
    c.water.sprite.position.set(ox, oy);
    this.cullDirty = true;
    c.ox = ox; c.oy = oy;
    // przy równej głębi decyduje kolejność z komórki, nie kolejność dodania do warstwy (World.cull) – ułamek poniżej skoku głębi
    const N = c.items.length;
    c.items.forEach((it, i) => {
      it.obj.position.set(it.x + ox, it.y + oy);
      it.obj.zIndex = it.z + oz - (N - i) * 1e-6;
    });
  }

  /**
   * obiekty zwolnionych komórek do zniszczenia – po kawałku na klatkę: każde removeChild z warstwy głębi (tysiące
   * dzieci) przesuwa tablicę, a zwolnienie całej komórki naraz zajmowało 25–100 ms
   */
  private readonly trash: Container[] = [];
  private flushTrash(n: number) {
    for (let i = 0; i < n && this.trash.length; i++) this.trash.pop()!.destroy({ children: true });
  }

  private unload(c: LoadedCell) {
    this.pending.delete(c);
    this.hashDirty = true;
    for (const it of c.items) { it.obj.visible = false; this.trash.push(it.obj); }
    c.ground.destroy();
    c.water.destroy();
    for (const s of c.sources) s.destroy();
    if (c.thumb && 'close' in c.thumb) (c.thumb as ImageBitmap).close();
  }

  /** przesunięcie obrazu przy zmianie środka o (dx, dy) komórek – do korekty kamery */
  static screenShift(dx: number, dy: number, size: number): [number, number] {
    [dx, dy] = rotVec(dx, dy);
    return [(dx - dy) * size, ((dx + dy) * size) / 2];
  }
}
