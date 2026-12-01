// Postacie NPC z paczki assets/art/npc (strażnik, czarodziej, czarodziejka, szkielet): 8 kierunków bez odbić,
// klatki z wyposażeniem w komórce 82×93, kotwica w stopach. Arkusz ma te same nazwy klatek co bohater:
// <prefix>_<DIR>_idle0..1 / walk0..3 / atk0..1 / sit0..1 / pow0..3 / dead; szkielet także spin0..7 (obrót czaszki)
// i fall0..7 (rozpad na kości); bard także play0..3 / sing0..3 (gra na lutni stojąc) i splay0..3 / ssing0..3 (na siedząco).
import { artUrl } from '../ui/art';
import type { CharFrames, FrameData } from './chargen';
import { PlayerSheet } from './doll';

export type NpcName = 'straznik' | 'czarodziej' | 'czarodziejka' | 'szkielet' | 'zombie' | 'karczmarz' | 'karczmarka' | 'sklepikarz' | 'bard';
const NPCS: NpcName[] = ['straznik', 'czarodziej', 'czarodziejka', 'szkielet', 'zombie', 'karczmarz', 'karczmarka', 'sklepikarz', 'bard'];
/** postacie z własnym opisem animacji (npc/npc_<nazwa>.json); pozostałe – npc/npc.json */
const OWN_META: NpcName[] = ['zombie'];
const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;

interface PackMeta {
  cell: [number, number];
  feet_anchor: [number, number];
  animations: Record<string, number[]>;
  szkielet_extra?: { head_spin: number[]; death_collapse: number[] };
}

/** bard (paczka glastemia_npc_karczma_v2): klatki 15–30 w arkuszach barda – gra i śpiew na lutni, stojąc i siedząc */
const BARD_EXTRA: [string, number[]][] = [['play', [15, 16, 17, 18]], ['sing', [19, 20, 21, 22]], ['splay', [23, 24, 25, 26]], ['ssing', [27, 28, 29, 30]]];

const ANIM_PREFIX: Record<string, string> = { idle: 'idle', walk: 'walk', attack: 'atk', sit: 'sit', power_strike: 'pow' };
const images = new Map<string, HTMLImageElement>();
let meta: PackMeta | null = null;
const metas = new Map<NpcName, PackMeta>();

async function loadImage(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** wczytaj paczkę (brak plików w manifeście → NPC zostają z generatora) */
export async function loadNpcPack(): Promise<void> {
  const mu = artUrl('npc/npc.json');
  if (!mu) return;
  try {
    meta = (await (await fetch(mu)).json()) as PackMeta;
    await Promise.all(OWN_META.map(async (n) => {
      const u = artUrl(`npc/npc_${n}.json`);
      if (u) metas.set(n, (await (await fetch(u)).json()) as PackMeta);
    }));
    await Promise.all(NPCS.flatMap((n) => DIRS.map(async (d) => {
      const u = artUrl(`npc/npc_${n}_${d}.png`);
      if (u) images.set(`${n}_${d}`, await loadImage(u));
    })));
  } catch (e) {
    console.warn('NPC: brak paczki postaci', e);
    meta = null;
  }
}

const metaOf = (n: NpcName) => metas.get(n) ?? meta;
export const npcPackReady = (n: NpcName) => !!metaOf(n) && DIRS.every((d) => images.has(`${n}_${d}`));

/** arkusz postaci z paczki (null, gdy paczki nie ma) */
export function npcSheet(n: NpcName, prefix = 'hero'): PlayerSheet | null {
  const M = metaOf(n);
  if (!M || !npcPackReady(n)) return null;
  const [cw, ch] = M.cell, [ax, ay] = M.feet_anchor;
  const names: string[] = [];
  const data = new Map<string, FrameData>();
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const anims: [string, number[]][] = Object.entries(ANIM_PREFIX).map(([k, p]) => [p, M.animations[k] ?? []]);
  // „dead” – leżące ciało; gdy paczka ma osobno animację śmierci (zombie), ta idzie jako fall0..
  if (M.animations.dead) anims.push(['dead', M.animations.dead], ['fall', M.animations.death ?? []]);
  else anims.push(['dead', M.animations.death ?? []]);
  if (n === 'szkielet' && M.szkielet_extra) {
    anims.push(['spin', M.szkielet_extra.head_spin], ['fall', M.szkielet_extra.death_collapse]);
  }
  if (n === 'bard') anims.push(...BARD_EXTRA);
  for (const d of DIRS) {
    const img = images.get(`${n}_${d}`)!;
    for (const [p, frames] of anims) {
      frames.forEach((fi0, k) => {
        // karczmarka i Liwia (czarodziejka): klatki SW idle1 (i u Liwii SW sit1) w paczce są bez większości sukni
        // – zamiast nich pierwsza klatka tej animacji
        const bad = d === 'SW' && k === 1 && ((n === 'karczmarka' && p === 'idle') || (n === 'czarodziejka' && (p === 'idle' || p === 'sit')));
        const fi = bad ? frames[0] : fi0;
        if ((fi + 1) * cw > img.width) return;
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(img, fi * cw, 0, cw, ch, 0, 0, cw, ch);
        const name = p === 'dead' ? `${prefix}_${d}_dead` : `${prefix}_${d}_${p}${k}`;
        names.push(name);
        const px = new Uint8ClampedArray(ctx.getImageData(0, 0, cw, ch).data);
        if (n === 'czarodziej' && p !== 'dead' && p !== 'fall') robeEnhance(px, cw, ch, p === 'walk' ? k : -1);
        if (n === 'karczmarka' && p !== 'dead') stockings(px, cw, ch);
        if (n === 'czarodziejka' && p !== 'dead') stockings(px, cw, ch, 67);      // Liwia: krótka sukienka – ciemne pończochy od rąbka
        if (n === 'bard' && p !== 'dead') bardDress(px, cw, ch);                  // Ellie: spodnie barda → czerwona suknia do butów
        data.set(name, { w: cw, h: ch, ax, ay, px });
      });
    }
  }
  return new PlayerSheet({ names, data } as CharFrames);
}

// ------------------------------------------------------------------ karczmarka: ciemne pończochy
// W klatkach paczki spod spódnicy w kroku wychodzą gołe nogi (kolor skóry) i wygląda, jakby podciągała suknię.
// Przy wczytaniu (pliki paczki bez zmian) skóra poniżej pasa (y ≥ 70) dostaje kolor pończoch w tonach butów.
const SKIN_TO_STOCKING: [number[], number[]][] = [[[238, 183, 121], [74, 62, 70]], [[218, 148, 92], [56, 46, 56]], [[186, 137, 91], [46, 38, 48]]];
function stockings(px: Uint8ClampedArray, w: number, h: number, y0 = 70) {
  for (let y = y0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (!px[o + 3]) continue;
    for (const [f, t] of SKIN_TO_STOCKING) if (px[o] === f[0] && px[o + 1] === f[1] && px[o + 2] === f[2]) { px[o] = t[0]; px[o + 1] = t[1]; px[o + 2] = t[2]; break; }
  }
}

// ------------------------------------------------------------------ bardka Ellie: suknia zamiast spodni
// Paczka ma barda w jasnych spodniach. Przy wczytaniu (pliki paczki bez zmian) spodnie (wiersze nóg, y 64–75) przechodzą
// w czerwień tuniki, a każdy wiersz nóg staje się jednym pasem sukni: szpara i wewnętrzne obrysy nóg zamalowane, pas
// rozszerza się w dół (krój „A”, +1 px na stronę co 3 wiersze), z obrysem po bokach i ciemnym rąbkiem nad butami.
const TROUSER_TO_DRESS: [number[], number[]][] = [[[214, 204, 170], [222, 104, 54]], [[204, 192, 166], [202, 84, 40]], [[176, 162, 136], [168, 58, 30]]];
const DRESS_FILL = [140, 44, 24], DRESS_HEM = [96, 30, 18], DRESS_LINE = [22, 16, 18];
function bardDress(px: Uint8ClampedArray, w: number, h: number) {
  const set = (o: number, c: number[]) => { px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255; };
  const isDress = (o: number) => TROUSER_TO_DRESS.some(([, t]) => px[o] === t[0] && px[o + 1] === t[1] && px[o + 2] === t[2]);
  const rows: [number, number, number][] = [];
  for (let y = 64; y < Math.min(h, 76); y++) {
    let x0 = -1, x1 = -1;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (!px[o + 3]) continue;
      for (const [f, t] of TROUSER_TO_DRESS) if (px[o] === f[0] && px[o + 1] === f[1] && px[o + 2] === f[2]) {
        set(o, t);
        if (x0 < 0) x0 = x;
        x1 = x;
        break;
      }
    }
    if (x0 >= 0) rows.push([y, x0, x1]);
  }
  if (!rows.length) return;
  const y0 = rows[0][0], yl = rows[rows.length - 1][0];
  for (const [y, x0, x1] of rows) {
    const e = Math.floor((y - y0) / 3), L = Math.max(0, x0 - 1 - e), R = Math.min(w - 1, x1 + 1 + e);
    for (let x = L + 1; x < R; x++) {
      const o = (y * w + x) * 4;
      const dark = px[o + 3] && px[o] < 40 && px[o + 1] < 40 && px[o + 2] < 40;
      if (!px[o + 3] || dark) set(o, y === yl ? DRESS_HEM : DRESS_FILL);
      else if (y === yl && isDress(o)) set(o, DRESS_HEM);
    }
    set((y * w + L) * 4, DRESS_LINE); set((y * w + R) * 4, DRESS_LINE);
  }
}

// ------------------------------------------------------------------ szata Mitrandusa (czarodziej)
// Paczka ma szarą szatę w kolorach bruku i sztywną w chodzie. Przy wczytaniu (pliki paczki bez zmian): szata i kapelusz
// w łupkowo-niebieskich tonach z mocniejszym kontrastem, fioletowa szarfa ze złotą klamrą w pasie, obszyty dół, a w klatkach
// chodu dół szaty kołysze się na boki (±1 px przy rąbku) w rytm kroków.
const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ROBE_FROM = [[78, 78, 90], [106, 106, 116], [136, 136, 144], [166, 166, 172], [196, 196, 200]];
const ROBE_TO = ['#262844', '#3c4070', '#5a62a0', '#8a92cc', '#c0c8f0'].map(hex);
const HAT_FROM = [[94, 94, 114], [120, 120, 138], [150, 150, 166]];
const HAT_TO = ['#323660', '#4c5490', '#7880c0'].map(hex);
const SASH = hex('#6a4aa8'), SASH_D = hex('#3e2a6a'), BUCKLE = hex('#f0c850'), BUCKLE_D = hex('#a87820');
const HEM = hex('#5a3c8a'), HEM_HI = hex('#d0d4f4');
const SWAY = [1, 0, -1, 0];

function robeEnhance(px: Uint8ClampedArray, w: number, h: number, walkK: number) {
  const at = (x: number, y: number) => (y * w + x) * 4;
  const robeIdx = (o: number) => ROBE_FROM.findIndex((c) => px[o] === c[0] && px[o + 1] === c[1] && px[o + 2] === c[2]);
  const set = (o: number, c: number[]) => { px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; };
  // wiersze z szatą (przed zmianą kolorów)
  const cnt = new Array<number>(h).fill(0), xs: [number, number][] = Array.from({ length: h }, () => [w, -1]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = at(x, y);
    if (px[o + 3] && robeIdx(o) >= 0) { cnt[y]++; if (x < xs[y][0]) xs[y][0] = x; if (x > xs[y][1]) xs[y][1] = x; }
  }
  let hem = -1;
  for (let y = h - 1; y >= 0 && hem < 0; y--) if (cnt[y] >= 4) hem = y;
  if (hem < 0) return;
  const big = Math.max(...cnt);
  let waist = hem;
  while (waist > 0 && cnt[waist - 1] >= big * 0.7) waist--;
  // kolory: szata i kapelusz
  for (let o = 0; o < px.length; o += 4) {
    if (!px[o + 3]) continue;
    const r = robeIdx(o);
    if (r >= 0) { set(o, ROBE_TO[r]); continue; }
    const hi = HAT_FROM.findIndex((c) => px[o] === c[0] && px[o + 1] === c[1] && px[o + 2] === c[2]);
    if (hi >= 0) set(o, HAT_TO[hi]);
  }
  const isRobe = (o: number) => px[o + 3] && ROBE_TO.some((c) => px[o] === c[0] && px[o + 1] === c[1] && px[o + 2] === c[2]);
  // szarfa w pasie (2 wiersze) ze złotą klamrą pośrodku
  if (hem - waist >= 8) {
    for (const [y, c] of [[waist + 1, SASH], [waist + 2, SASH_D]] as [number, number[]][]) {
      for (let x = 0; x < w; x++) { const o = at(x, y); if (isRobe(o)) set(o, c); }
      const mid = Math.round((xs[y][0] + xs[y][1]) / 2);
      set(at(mid, y), y === waist + 1 ? BUCKLE : BUCKLE_D);
    }
  }
  // obszycie rąbka
  for (let x = 0; x < w; x++) { const o = at(x, hem); if (isRobe(o)) set(o, HEM); const o2 = at(x, hem - 1); if (isRobe(o2)) set(o2, HEM_HI); }
  // chód: dół szaty i stopy kołyszą się na boki
  if (walkK < 0) return;
  const sw = SWAY[walkK % 4];
  if (!sw) return;
  const top = Math.max(waist + 4, hem - 9);
  for (let y = top; y < h; y++) {
    const s = y >= hem ? sw : Math.round((sw * (y - top)) / (hem - top));
    if (!s) continue;
    // tylko szata z obrysem (laska obok zostaje w miejscu); poniżej rąbka – stopy w obrysie rąbka
    const [x0, x1] = xs[Math.min(y, hem)];
    const a0 = Math.max(0, x0 - 1), a1 = Math.min(w - 1, x1 + 1);
    const row = px.slice(at(0, y), at(0, y + 1));
    for (let x = a0 - 1; x <= a1 + 1; x++) {
      if (x < 0 || x >= w) continue;
      const sx = x - s, o = at(x, y);
      if (sx < a0 || sx > a1) { if (x >= a0 && x <= a1) px[o + 3] = 0; continue; }
      px.set(row.subarray(sx * 4, sx * 4 + 4), o);
    }
  }
}

/** kierunek ekranowy (oktant od E zgodnie z ruchem wskazówek zegara) → nazwa kierunku arkusza 8-kierunkowego */
export const OCT8 = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const;

// ---------------------------------------------------------------- wilk z paczki (assets/art/mobs/wolf)
// arkusze idle/walk/attack/death: wiersze = kierunki S, SE, E, NE, N, NW, W, SW; kolumny = klatki; kotwica pod środkiem wilka
interface WolfMeta { frame_w: number; frame_h: number; anchor: [number, number]; directions: string[]; anims: Record<string, { file: string; frames: number; fps: number }> }
let wolfMeta: WolfMeta | null = null;
const wolfImgs = new Map<string, HTMLImageElement>();
const WOLF_PREFIX: Record<string, string> = { idle: 'idle', walk: 'walk', attack: 'atk', death: 'fall' };

export async function loadWolfPack(): Promise<void> {
  const mu = artUrl('mobs/wolf/wolf.json');
  if (!mu) return;
  try {
    const m = (await (await fetch(mu)).json()) as WolfMeta;
    await Promise.all(Object.entries(m.anims).map(async ([k, a]) => {
      const u = artUrl(`mobs/wolf/${a.file}`);
      if (u) wolfImgs.set(k, await loadImage(u));
    }));
    wolfMeta = m;
  } catch (e) {
    console.warn('Wilk: brak paczki', e);
  }
}

/** liczba klatek animacji wilka (do wyboru klatki w czasie) */
export const wolfFrameCount = (anim: 'idle' | 'walk' | 'attack' | 'death') => wolfMeta?.anims[anim]?.frames ?? 1;

/** arkusz wilka: wolf_<DIR>_idle0..3 / walk0..7 / atk0..5 / fall0..5 (null, gdy paczki nie ma) */
export function wolfSheet(): PlayerSheet | null {
  const M = wolfMeta;
  if (!M || Object.keys(M.anims).some((k) => !wolfImgs.has(k))) return null;
  const cw = M.frame_w, ch = M.frame_h, [ax, ay] = M.anchor;
  const names: string[] = [];
  const data = new Map<string, FrameData>();
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  for (const [k, a] of Object.entries(M.anims)) {
    const img = wolfImgs.get(k)!;
    M.directions.forEach((d, row) => {
      for (let f = 0; f < a.frames; f++) {
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(img, f * cw, row * ch, cw, ch, 0, 0, cw, ch);
        const name = `wolf_${d}_${WOLF_PREFIX[k] ?? k}${f}`;
        names.push(name);
        data.set(name, { w: cw, h: ch, ax, ay, px: new Uint8ClampedArray(ctx.getImageData(0, 0, cw, ch).data) });
      }
    });
  }
  return new PlayerSheet({ names, data } as CharFrames);
}
