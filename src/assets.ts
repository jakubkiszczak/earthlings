// Ładowanie grafik i danych jako osobnych plików (assets/ → publicDir Vite).
import type { CellInfo, CellMeta, Ui2Meta, WorldInfo } from './types';

/** Ścieżka do pliku z assets/, działa pod dowolnym adresem (base './'). */
export const assetUrl = (path: string): string => import.meta.env.BASE_URL + path;

export const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error(`Failed to load: ${src}`));
    i.src = src;
  });

const loadJson = async <T>(path: string): Promise<T> => {
  const r = await fetch(assetUrl(path));
  if (!r.ok) throw new Error(`Failed to load: ${path} (${r.status})`);
  return r.json() as Promise<T>;
};

/** Surowe piksele RGBA obrazka (mapy danych: woda, siatka chodzenia, mapa wyboru). */
export function readPixels(img: HTMLImageElement): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, img.width, img.height).data;
}

/** pliki jednej komórki świata (assets/generated/world/cXY/) */
export const CELL_IMAGES = { ground: 'ground.webp', bands: 'bands.webp', water_a: 'water_a.png', water_b: 'water_b.png', walk: 'walk.png', pick: 'pick.png' } as const;
export type CellImage = keyof typeof CELL_IMAGES;

/** piksele RGBA (alfa przemnożona) gotowe do wysłania na GPU */
export interface Pix { w: number; h: number; data: Uint8Array }

export interface CellAssets {
  meta: CellMeta;
  /** tekstury: teren, pasma głębi, woda (przycięta do prostokąta `px.waterBox`; null – komórka bez wody) */
  tex: { ground: Pix; bands: Pix; waterA: Pix | null; waterB: Pix | null };
  /** miniatura terenu 1/4 (minimapa); null – bez workera */
  thumb: CanvasImageSource | null;
  /** piksele siatki chodzenia i mapy wyboru (odczytane w workerze) oraz prostokąt wody [x0, y0, x1, y1] (x1 < 0 – brak) */
  px: { walk: Uint8ClampedArray; pick: Uint8ClampedArray; waterBox: [number, number, number, number] };
}

const cellPath = (c: CellInfo, file: string) => `generated/world/${c.dir}/${file}`;

/** plik widoku r (obrót co 90°): ground_r1.webp itd.; siatka chodzenia wspólna dla wszystkich widoków */
const rotFile = (file: string, r: number) => (r && file !== 'walk.png' ? file.replace(/\.(\w+)$/, `_r${r}.$1`) : file);

// ---------------------------------------------------------------- dekodowanie w workerze
type Box = [number, number, number, number];
type PixReq = { op?: 'pixels' | 'rgba'; box?: boolean; crop?: Box; thumb?: boolean };
/** kolejność dekodowania: 0 – komórka, na którą czeka gracz; 1 – sąsiedzi; 2 – widoki po obrocie na zapas */
export type Prio = 0 | 1 | 2;
/** zamówienie jednej komórki: kolejność można podnieść w trakcie (obrót przed końcem dekodowania na zapas), `dead` – już niepotrzebne */
export interface Lane { prio: Prio; dead?: boolean }
export class Cancelled extends Error {}
type PixReply = { id: number; w: number; h: number; data: Uint8ClampedArray; box: Box | null; thumb?: ImageBitmap; error?: string };
let nextId = 1;
const waiting = new Map<number, (r: PixReply) => void>();
/** pula workerów (dekodowanie kilku dużych obrazów naraz) i kolejka zadań – pilne wyprzedzają te na zapas */
interface Slot { w: Worker; busy: number }
interface Job { id: number; lane: Lane; msg: object }
const POOL = Math.max(2, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 4) - 2));
/** zadania naraz w workerze: jedno liczy, drugie w tym czasie się pobiera */
const PER_WORKER = 2;
let pool: Slot[] | null | undefined;
const jobs: Job[] = [];
const CANCEL = 'cancelled';
/** po zmianie kolejności albo odwołaniu zamówienia */
export const repump = () => pump();
function pump() {
  while (jobs.length && pool) {
    const s = pool.reduce((a, b) => (b.busy < a.busy ? b : a));
    if (s.busy >= PER_WORKER) return;
    let k = 0;
    for (let i = 1; i < jobs.length; i++) if (jobs[i].lane.prio < jobs[k].lane.prio) k = i;
    const j = jobs[k];
    // na zapas: zostawia wolne miejsce dla pilnych
    if (!j.lane.dead && j.lane.prio === 2 && pool.reduce((n, x) => n + x.busy, 0) >= POOL) return;
    jobs.splice(k, 1);
    const done = waiting.get(j.id)!;
    if (j.lane.dead) { waiting.delete(j.id); done({ id: j.id, error: CANCEL } as PixReply); continue; }
    s.busy++;
    waiting.set(j.id, (r) => { s.busy--; done(r); pump(); });
    s.w.postMessage(j.msg);
  }
}
function pixPool(): Slot[] | null {
  if (pool !== undefined) return pool;
  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('no OffscreenCanvas');
    pool = Array.from({ length: POOL }, () => {
      const w = new Worker(new URL('./world/pixels.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<PixReply>) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data); };
      return { w, busy: 0 };
    });
  } catch { pool = null; }
  return pool;
}

/** to samo co worker, na głównym wątku (przeglądarka bez OffscreenCanvas albo błąd workera) */
async function decodeHere(url: string, q: PixReq): Promise<Omit<PixReply, 'id'>> {
  const img = await loadImage(url), W = img.width, H = img.height, all = readPixels(img);
  let bb: Box | null = null;
  if (q.box) {
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (all[(y * W + x) * 4] === 0) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    bb = [x0, y0, x1, y1];
  }
  let data = all, w = W, h = H;
  const cut = q.op === 'rgba' ? (q.crop ?? (q.box ? bb : null)) : null;
  if (cut) {
    w = Math.max(0, cut[2] - cut[0] + 1); h = Math.max(0, cut[3] - cut[1] + 1);
    data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) data.set(all.subarray(((cut[1] + y) * W + cut[0]) * 4, ((cut[1] + y) * W + cut[0] + w) * 4), y * w * 4);
  }
  if (q.op === 'rgba') for (let o = 0; o < data.length; o += 4) {
    const a = data[o + 3];
    if (a !== 255) { data[o] = (data[o] * a) / 255; data[o + 1] = (data[o + 1] * a) / 255; data[o + 2] = (data[o + 2] * a) / 255; }
  }
  let thumb: CanvasImageSource | undefined;
  if (q.thumb) {
    const t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(W / 4)); t.height = Math.max(1, Math.round(H / 4));
    t.getContext('2d')!.drawImage(img, 0, 0, t.width, t.height);
    thumb = t;
  }
  return { w, h, data, box: bb, thumb: thumb as ImageBitmap | undefined };
}

/** obraz zdekodowany w workerze (bez workera – na głównym wątku); url względny wobec strony */
export async function decodeImage(url: string, q: PixReq = {}, lane: Lane = { prio: 0 }): Promise<Omit<PixReply, 'id'>> {
  const abs = new URL(url, location.href).href;
  if (pixPool()) {
    const r = await new Promise<PixReply>((res) => { const id = nextId++; waiting.set(id, res); jobs.push({ id, lane, msg: { id, url: abs, ...q } }); pump(); });
    if (!r.error) return r;
    if (r.error === CANCEL) throw new Cancelled();
    console.warn(`Worker failed (${r.error}) – decoding on the main thread`);
  }
  return decodeHere(abs, q);
}

const toPix = (r: { w: number; h: number; data: Uint8ClampedArray }): Pix => ({ w: r.w, h: r.h, data: new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.length) });

export async function loadCell(c: CellInfo, r = 0, lane: Lane = { prio: 0 }): Promise<CellAssets> {
  const url = (k: CellImage) => assetUrl(cellPath(c, rotFile(CELL_IMAGES[k], r)));
  // woda: najpierw water_a (prostokąt wody), potem water_b przycięte do tego samego prostokąta
  const water = decodeImage(url('water_a'), { op: 'rgba', box: true }, lane).then(async (a) => {
    const bx = a.box ?? [0, 0, -1, -1];
    if (bx[2] < 0) return { box: bx, a: null, b: null };
    const b = await decodeImage(url('water_b'), { op: 'rgba', crop: bx }, lane);
    return { box: bx, a: toPix(a), b: toPix(b) };
  });
  const [meta, walk, pick, wat, ground, bands] = await Promise.all([
    loadJson<CellMeta>(cellPath(c, rotFile('meta.json', r))),
    decodeImage(url('walk'), {}, lane), decodeImage(url('pick'), {}, lane), water,
    decodeImage(url('ground'), { op: 'rgba', thumb: true }, lane), decodeImage(url('bands'), { op: 'rgba' }, lane),
  ]);
  return {
    meta: meta as CellMeta,
    tex: { ground: toPix(ground), bands: toPix(bands), waterA: wat.a, waterB: wat.b },
    thumb: ground.thumb ?? null,
    px: { walk: walk.data, pick: pick.data, waterBox: wat.box },
  };
}

const prefetched = new Set<string>();
/** pobiera pliki komórki (widok r) do pamięci podręcznej przeglądarki (szybsze przejście / obrót), raz na plik */
export function prefetchCell(c: CellInfo, r = 0): void {
  for (const f of ['meta.json', ...Object.values(CELL_IMAGES)]) {
    const url = assetUrl(cellPath(c, rotFile(f, r)));
    if (prefetched.has(url)) continue;
    prefetched.add(url);
    fetch(url, { priority: 'low' } as RequestInit).catch(() => prefetched.delete(url));
  }
}

export const UI2_IMAGES = [
  'cap_left', 'cap_right', 'console_fill', 'corner_tl', 'corner_tr', 'crest', 'edge_left', 'edge_right', 'edge_top',
  'flame0', 'flame1', 'inv_bg', 'orb_glass', 'panel9', 'portrait', 'rbtn', 'rbtn_h', 'tray',
] as const;
export type Ui2Image = (typeof UI2_IMAGES)[number];

const ICONS = [
  'amulet', 'bash', 'belt', 'boots', 'cape', 'chest', 'gloves', 'heal', 'helm', 'horse', 'hp', 'legs', 'light',
  'mp', 'ring', 'ring2', 'scroll', 'shield', 'sword',
] as const;

export interface Assets {
  world: WorldInfo;
  sprites: HTMLImageElement;
  ui2meta: Ui2Meta;
  /** adresy grafik HUD (używane w DOM jako <img src>) */
  ui2: Record<Ui2Image, string>;
  /** adresy ikon 14×14: klucz 'icon_<nazwa>' */
  icons: Record<string, string>;
}

export async function loadAssets(): Promise<Assets> {
  const [world, ui2meta, sprites] = await Promise.all([
    loadJson<WorldInfo>('generated/world/world.json'),
    loadJson<Ui2Meta>('generated/ui2/ui2.json'),
    loadImage(assetUrl('generated/world/sprites.png')),
  ]);
  const ui2 = Object.fromEntries(UI2_IMAGES.map((k) => [k, assetUrl(`generated/ui2/${k}.png`)])) as Record<Ui2Image, string>;
  const icons = Object.fromEntries(ICONS.map((k) => [`icon_${k}`, assetUrl(`legacy_ui/icon_${k}.png`)]));
  // HUD podmienia źródła <img> (płomienie) – wczytaj z wyprzedzeniem, żeby nie migały
  await Promise.all(Object.values(ui2).map(loadImage));
  return { world, sprites, ui2meta, ui2, icons };
}
