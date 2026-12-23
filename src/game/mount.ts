// Koń i kucyk pod postacią (assets/art/mounts, tools/mount/horse.py): warstwa za jeźdźcem, jeździec od pasa w górę, warstwa przed
// jeźdźcem (szyja, bliższy bok) i nogi w strzemionach w kolorach spodni i butów postaci. Używają: bohater (src/entities/actors.ts) i inni gracze (src/game/players.ts).
import { CanvasSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { assetUrl } from '../assets';
import type { CharSheet } from '../chars/sheet';
import type { Race } from '../logic/character';
import type { MountKind } from '../logic/mount';

const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
/** klatki: idle0–1, trot0–5, run0–5; droga (teksele) na klatkę */
const TROT = 2, RUN = 8, STEP = { trot: 6.5, run: 12 };
interface Meta { cell: [number, number]; anchor: [number, number]; frames: string[]; seat: [number, number][][];
  /** nogi jeźdźca: komórka (siodło w środku), wiersze – rasy (każda ma własne nogi), kolory markerowe spodni i buta (jasny → ciemny) */
  legs: { cell: number; sizes: Race[]; pants: RGB[]; boot: RGB[] } }
type RGB = [number, number, number];
interface Pack { legs: ImageData; meta: Meta; back: Texture[][]; front: Texture[][] }
const packs: Partial<Record<MountKind, Pack>> = {};
const loading: Partial<Record<MountKind, Promise<void>>> = {};

/** arkusze wczytywane dopiero przy pierwszym wierzchowcu danego rodzaju */
export function loadMount(kind: MountKind): Promise<void> {
  return (loading[kind] ??= (async () => {
    const meta = (await (await fetch(assetUrl(`art/mounts/${kind}.json`))).json()) as Meta, [W, H] = meta.cell;
    const cut = async (part: string) => {
      const img = new Image();
      img.src = assetUrl(`art/mounts/${kind}_${part}.png`);
      await img.decode();
      const t = Texture.from(img);
      t.source.scaleMode = 'nearest';
      return DIRS.map((_, d) => meta.frames.map((_f, k) => new Texture({ source: t.source, frame: new Rectangle(k * W, d * H, W, H) })));
    };
    const legImg = new Image();
    legImg.src = assetUrl(`art/mounts/${kind}_legs.png`);
    await legImg.decode();
    const lc = document.createElement('canvas');
    lc.width = legImg.width; lc.height = legImg.height;
    const lx = lc.getContext('2d', { willReadFrequently: true })!;
    lx.drawImage(legImg, 0, 0);
    const legs = lx.getImageData(0, 0, lc.width, lc.height);
    const [back, front] = await Promise.all([cut('back'), cut('front')]);
    packs[kind] = { legs, meta, back, front };
  })().catch((e) => { console.warn('Wierzchowiec niedostępny', e); delete loading[kind]; }));
}

/** ile pikseli nad stopami jest pas postaci (niżej – nogi, które rysuje warstwa konia); markY – znacznik nad głową arkusza */
export const hipOf = (sheet: unknown) => Math.round((-((sheet as { markY?: number }).markY ?? -74) - 8) * 0.22);
/** klatka jeźdźca: chód, skok i siad zastępuje stanie; końcówka „~pas” ucina nogi (CharSheet.frame) */
export const riderFrame = (name: string, sheet: unknown) => `${name.replace(/_(walk|jump|sit)\d+$/, '_idle0')}~${hipOf(sheet)}`;

/** odcienie od światła do cienia z jednego koloru (cienie chłodniejsze, jak w paletach postaci) */
const ramp = ([r, g, b]: RGB): RGB[] => ([[0.98, 0.97, 0.98], [0.8, 0.78, 0.82], [0.62, 0.59, 0.66], [0.46, 0.43, 0.5]] as const).map((m) => [r * m[0], g * m[1], b * m[2]].map((x) => Math.min(255, Math.round(x))) as RGB);

/** kolory spodni (szaty) i butów z klatek stojącej postaci bokiem – z przodu zasłaniają je broda, tabard i peleryna z tyłu;
 *  średnia najczęstszej barwy w wąskim pasie ud i stóp, bez konturu */
export function legColors(sheet: CharSheet): { pants: RGB; boot: RGB } {
  const hip = hipOf(sheet), HALF = 7, names = ['hero_E_idle0', 'hero_W_idle0'].filter((n) => sheet.has(n));
  const px = sheet.image.getContext('2d')!;
  const pick = (from: number, to: number, def: RGB): RGB => {
    const n = new Map<string, [number, number, number, number]>();
    for (const name of names) {
      const [x, y, , , ax, ay] = sheet.frame(name), d = px.getImageData(x + ax - HALF, y + ay - from, HALF * 2, from - to).data;
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
        if (d[i + 3] < 200 || Math.max(r, g, b) < 48) continue;                 // przezroczyste i kontur
        const k = `${r >> 5},${g >> 5},${b >> 5}`, e = n.get(k) ?? [0, 0, 0, 0];
        n.set(k, [e[0] + 1, e[1] + r, e[2] + g, e[3] + b]);
      }
    }
    const best = [...n.values()].sort((p, q) => q[0] - p[0])[0];
    return best ? [best[1], best[2], best[3]].map((v) => Math.round(v / best[0])) as RGB : def;
  };
  return { pants: pick(Math.round(hip * 0.6), Math.round(hip * 0.25), [90, 74, 60]), boot: pick(Math.round(hip * 0.25), 0, [64, 44, 36]) };
}

const legCache = new Map<string, Texture[]>();
const sheetLegs = new WeakMap<object, string>();
/** 8 kierunków nóg w kolorach postaci; pamiętane wg kolorów (wielu graczy w tym samym stroju – jedna tekstura) */
function legsFor(kind: MountKind, race: Race, sheet: CharSheet): Texture[] {
  const P = packs[kind]!, L = P.meta.legs, row = Math.max(0, L.sizes.indexOf(race));
  let col = sheetLegs.get(sheet);
  if (!col) { const c = legColors(sheet); sheetLegs.set(sheet, col = `${c.pants.join()};${c.boot.join()}`); }
  const key = `${kind}${row}:${col}`, old = legCache.get(key);
  if (old) return old;
  const [pants, boot] = col.split(';').map((c) => ramp(c.split(',').map(Number) as RGB));
  const map = new Map<number, RGB>(), id = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b;
  L.pants.forEach((c, i) => map.set(id(...c), pants[i]));
  L.boot.forEach((c, i) => map.set(id(...c), boot[i]));
  const c = document.createElement('canvas');
  c.width = L.cell * 8; c.height = L.cell;
  const g = c.getContext('2d')!, W = P.legs.width, o = g.createImageData(c.width, c.height);
  o.data.set(P.legs.data.subarray(row * L.cell * W * 4, (row + 1) * L.cell * W * 4));
  for (let i = 0; i < o.data.length; i += 4) {
    const m = o.data[i + 3] ? map.get(id(o.data[i], o.data[i + 1], o.data[i + 2])) : undefined;
    if (m) o.data.set(m, i);
  }
  g.putImageData(o, 0, 0);
  const src = new CanvasSource({ resource: c, scaleMode: 'nearest' });
  const t = DIRS.map((_, d) => new Texture({ source: src, frame: new Rectangle(d * L.cell, 0, L.cell, L.cell) }));
  legCache.set(key, t);
  return t;
}

export class MountView {
  readonly legs = new Sprite();
  readonly back = new Sprite();
  readonly front = new Sprite();
  constructor() { this.hide(); }
  hide() { this.back.visible = this.front.visible = this.legs.visible = false; }
  /** rysuje konia; zwraca przesunięcie stóp jeźdźca względem ziemi (px) albo null, gdy grafik jeszcze nie ma */
  draw(kind: MountKind, dir: string, moving: boolean, canter: boolean, dist: number, t: number, sheet: CharSheet, race: Race): [number, number] | null {
    const P = packs[kind], d = Math.max(0, DIRS.indexOf(dir));
    if (!P) { void loadMount(kind); this.hide(); return null; }
    const k = !moving ? Math.floor(t * 0.8) % 2 : canter ? RUN + Math.floor(dist / STEP.run) % 6 : TROT + Math.floor(dist / STEP.trot) % 6;
    this.back.texture = P.back[d][k]; this.front.texture = P.front[d][k];
    for (const s of [this.back, this.front]) { s.visible = true; s.pivot.set(P.meta.anchor[0], P.meta.anchor[1]); }
    const [x, y] = P.meta.seat[d][k];
    this.legs.texture = legsFor(kind, race, sheet)[d];
    this.legs.visible = true;
    this.legs.pivot.set(P.meta.legs.cell / 2);
    this.legs.position.set(Math.round(x), Math.round(y));
    return [Math.round(x), Math.round(y) + hipOf(sheet) + 1];
  }
}
