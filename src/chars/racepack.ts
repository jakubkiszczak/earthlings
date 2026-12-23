// Rasy z gotowych arkuszy (ork, nieumarły, niziołek, krasnolud, półolbrzym): strój klasy wrysowany w postać, broń jako osobna nakładka.
// Pliki assets/art/hero_races/ składa tools/racepack/build.py (8 kierunków w wierszach). Lepsza broń – zmiana barwy stali.
import { assetUrl, loadImage, readPixels } from '../assets';
import { kitOf, RACE_HAIR, type ClassId, type Race } from '../logic/character';
import type { Gear } from './chargen';
import { PlayerSheet } from './doll';
import { DIRS8, FEET, PAD, teleportStrip, trim, type Img } from './paperdoll';

const DIR = 'art/hero_races/';
const ROWS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
type Box = [number, number, number, number];
interface RaceDef { cell: [number, number]; feet: [number, number]; crop: Box; markY: number; face: { chin: number; crop: number } }
const DEFS: Partial<Record<Race, RaceDef>> = {
  undead: { cell: [82, 93], feet: [41, 82], crop: [4, 8, 74, 84], markY: -66, face: { chin: 32, crop: 15 } },
  orc: { cell: [96, 110], feet: [48, 94], crop: [4, 8, 74, 84], markY: -74, face: { chin: 34, crop: 15 } },
  halfling: { cell: [82, 93], feet: [41, 82], crop: [4, 8, 74, 84], markY: -56, face: { chin: 23, crop: 15 } },
  dwarf: { cell: [82, 93], feet: [41, 82], crop: [4, 8, 74, 84], markY: -62, face: { chin: 28, crop: 15 } },
  halfgiant: { cell: [136, 176], feet: [68, 148], crop: [4, 10, 74, 86], markY: -74, face: { chin: 34, crop: 15 } },
};
const NAMES = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'atk0', 'atk1', 'sit0', 'sit1', 'pow0', 'pow1', 'pow2', 'pow3', 'dead', 'jump0', 'jump1', 'jump2', 'jump3', 'jump4', 'jump5'];
const ACT: [number, number] = [192, 144], ACT_FEET: [number, number] = [96, 100];

export interface PackLook { race: Race; cls: ClassId; gender: string; /** wersja półolbrzyma */ kind?: string; /** ork, niziołek, nieumarły: fryzura i jej kolor */ mane?: string; maneColor?: string }
/** wersje półolbrzyma (jeden strój na wersję, bez podziału na płeć) */
export const GIANT_KINDS = [{ id: 'barbarzynca', name: 'Barbarian' }, { id: 'kolos', name: 'Stone Colossus' }, { id: 'wodz', name: 'Northern Chief' }];
/** klasy z klatkami łowienia i ścinania (render_extra.py); krasnolud z paczki v1 ich nie ma – przy łowieniu stoi */
const PLAY: Partial<Record<Race, string[]>> = {
  undead: ['warrior', 'wizard', 'darkknight', 'shaman', 'assassin', 'necromancer'], orc: ['warrior', 'hunter', 'shaman', 'champion', 'assassin', 'druid'],
  halfling: ['wizard', 'healer', 'bard', 'assassin', 'necromancer'],
};

/** rodzaj nakładki broni: z przedmiotu w dłoni, null – puste ręce (np. kastety orka, szaman i druid orka – brak warstwy w paczce) */
function weaponOf(l: PackLook, gear: Partial<Gear>): string | null {
  if (l.race === 'halfgiant') return l.kind ?? GIANT_KINDS[0].id;
  if (!(Number(gear.weapon) > 0)) return null;
  const staff = gear.wkind === 'staff';
  if (l.race === 'halfling') return l.cls === 'wizard' || staff ? 'staff' : l.cls === 'assassin' ? 'dagger' : l.cls === 'bard' ? 'crossbow' : l.cls === 'necromancer' ? 'rod' : 'mace';
  if (l.race === 'dwarf') return l.cls === 'wizard' || l.cls === 'shaman' || staff ? 'staff' : l.cls === 'healer' ? 'mace' : l.cls === 'champion' ? 'knuckles' : l.cls === 'paladin' ? 'shortsword_shield' : 'sword';
  if (l.race === 'undead') return kitOf(l.cls) === 'wizard' ? 'staff' : 'blade';
  if (l.race === 'orc') return l.cls === 'hunter' ? 'bow' : l.cls === 'warrior' || l.cls === 'assassin' ? 'blade' : null;
  return kitOf(l.cls) === 'hunter' ? 'bow' : 'blade';
}

const files = new Map<string, Promise<Img>>();
const ready = new Map<string, Img>();
function file(name: string): Promise<Img> {
  let p = files.get(name);
  if (!p) {
    p = loadImage(assetUrl(`${DIR}${name}.png`)).then((im) => { const r = { w: im.width, h: im.height, px: new Uint8ClampedArray(readPixels(im)) }; ready.set(name, r); return r; });
    files.set(name, p);
    p.catch(() => files.delete(name));
  }
  return p;
}
const g = (l: PackLook) => (l.gender === 'female' ? 'f' : 'm');
const bodyFile = (l: PackLook) => (l.race === 'halfgiant' ? `halfgiant_${l.kind ?? GIANT_KINDS[0].id}` : `${l.race}_${l.cls}_${g(l)}`);
const weaponFile = (l: PackLook, k: string) => (l.race === 'halfgiant' ? `halfgiant_w_${k}` : `${l.race}_w_${k}_${g(l)}`);
/** ork, niziołek, nieumarły: łata zdejmująca wrysowaną fryzurę i nakładka wybranej (tools/racepack/orc_hair.py, race_hair.py);
 *  fryzura z paczki w swoim kolorze – bez plików (nieumarły: dawny brąz i granat zawsze zmieniane na wybrany kolor) */
const NATIVE: Partial<Record<Race, string>> = { orc: 'black', halfling: 'straw', undead: '' };
const color = (l: PackLook) => l.maneColor ?? RACE_HAIR[l.race]?.colors[0].id ?? 'black';
const ownHair = (l: PackLook) => !!l.mane && l.mane !== 'class';
const hairFiles = (l: PackLook, part: '' | '_act' | '_shoot'): string[] => !(l.race in NATIVE) || (!ownHair(l) && color(l) === NATIVE[l.race]) ? []
  : [`${l.race}_hair/bald_${l.cls}_${g(l)}${part}`, ...(ownHair(l) ? [`${l.race}_hair/${l.mane}_${g(l)}${part}`] : [])];
/** cztery odcienie włosów: z generatora (nakładki – czarne HAIRK; fryzury z paczki – FROM) → wybrany kolor */
type Tone = [number, number, number];
const HAIRK: Tone[] = [[70, 68, 80], [44, 42, 52], [30, 28, 36], [20, 18, 24]];
const FROM: Partial<Record<Race, Tone[][]>> = {
  orc: [HAIRK],
  halfling: [[[246, 216, 140], [222, 184, 104], [184, 146, 74], [138, 106, 52]], [[252, 236, 176], [238, 210, 136], [204, 172, 100], [156, 126, 70]]],
  undead: [[[150, 124, 96], [118, 94, 72], [88, 68, 54], [62, 48, 40]], [[92, 90, 122], [62, 60, 88], [44, 42, 64], [30, 28, 44]]],
};
const MANE: Record<string, Tone[]> = {
  black: HAIRK,
  straw: [[246, 216, 140], [222, 184, 104], [184, 146, 74], [138, 106, 52]],
  brown: [[156, 104, 62], [122, 78, 44], [90, 56, 34], [62, 38, 26]],
  chestnut: [[172, 84, 56], [138, 62, 42], [100, 42, 32], [68, 28, 24]],
  gray: [[164, 164, 172], [122, 122, 132], [88, 88, 98], [58, 58, 68]],
  white: [[246, 244, 238], [210, 208, 208], [162, 160, 168], [116, 114, 126]],
  ginger: [[226, 124, 54], [180, 82, 34], [128, 52, 24], [84, 34, 20]],
};
function dye(px: Uint8ClampedArray, p: number, from: Tone[][], to: Tone[]) {
  for (const f of from) {
    const i = f.findIndex((c) => c[0] === px[p] && c[1] === px[p + 1] && c[2] === px[p + 2]);
    if (i >= 0) { px[p] = to[i][0]; px[p + 1] = to[i][1]; px[p + 2] = to[i][2]; return; }
  }
}
/** arkusz ciała z wybraną fryzurą (kopia; bez zmian, gdy fryzura domyślna) */
function withHair(l: PackLook, body: Img, part: '' | '_act' | '_shoot'): Img {
  const [bald, over] = hairFiles(l, part).map((n) => ready.get(n));
  if (!bald) return body;
  const px = new Uint8ClampedArray(body.px), to = MANE[color(l)] ?? HAIRK, own = FROM[l.race]!, b = bald.px, o = over?.px;
  for (let p = 0; p < px.length; p += 4) {
    if (b[p + 3]) {
      if (!over) dye(px, p, own, to);                                                   // tylko inny kolor dotychczasowej fryzury
      else if (b[p] === 255 && b[p + 1] === 0 && b[p + 2] === 255) px[p + 3] = 0;    // magenta – piksel do usunięcia
      else { px[p] = b[p]; px[p + 1] = b[p + 1]; px[p + 2] = b[p + 2]; px[p + 3] = b[p + 3]; }
    }
    if (o?.[p + 3]) { px[p] = o[p]; px[p + 1] = o[p + 1]; px[p + 2] = o[p + 2]; px[p + 3] = o[p + 3]; dye(px, p, [HAIRK], to); }
  }
  return { w: body.w, h: body.h, px };
}
/** pliki potrzebne postaci; preview – tylko podgląd (bez strzału, łowienia i ścinania) */
function need(l: PackLook, preview: boolean): string[] {
  const out = [bodyFile(l), ...hairFiles(l, '')], kinds = new Set([weaponOf(l, { weapon: 1 }), l.cls === 'healer' ? weaponOf(l, { weapon: 1, wkind: 'staff' }) : null]);
  for (const k of kinds) if (k) out.push(weaponFile(l, k));
  if (!preview && PLAY[l.race]?.includes(l.cls)) out.push(`${bodyFile(l)}_act`, ...hairFiles(l, '_act'));
  if (!preview && SHOOT[l.race]?.includes(l.cls)) out.push(`${bodyFile(l)}_shoot`, ...hairFiles(l, '_shoot'));
  // półolbrzym z drzewem (wyrywanie, niesienie, rzut)
  if (!preview && l.race === 'halfgiant') out.push(`${bodyFile(l)}_tree`, `${weaponFile(l, l.kind ?? GIANT_KINDS[0].id)}_tree`);
  return out;
}
/** arkusze strzału z paczki: ork-łowca (łuk), niziołek-bard (kusza) */
const SHOOT: Partial<Record<Race, string[]>> = { orc: ['hunter'], halfling: ['bard'] };
export const loadPack = (l: PackLook, preview = false): Promise<void> => Promise.all(need(l, preview).map(file)).then(() => undefined);
export const packLoaded = (l: PackLook, preview = false) => need(l, preview).every((n) => ready.has(n));

/** barwa stali broni wg poziomu przedmiotu: 1 – z paczki, 2 – niebieskawa, 3 – złota (drewno i rzemienie bez zmian) */
const GOLD: [number, [number, number, number]][] = [[0, [60, 40, 18]], [90, [122, 86, 30]], [140, [184, 134, 46]], [190, [232, 186, 74]], [255, [255, 238, 168]]];
export function steel(r: number, gr: number, b: number, tier: number): [number, number, number] {
  const hi = Math.max(r, gr, b), lo = Math.min(r, gr, b);
  if (tier < 2 || hi - lo > 34 || hi < 60) return [r, gr, b];
  if (tier === 2) return [Math.round(r * 0.72), Math.round(gr * 0.88), Math.min(255, Math.round(b * 1.08) + 6)];
  const l = (r + gr + b) / 3, i = GOLD.findIndex(([v]) => v >= l), [v1, c1] = GOLD[Math.max(1, i)], [v0, c0] = GOLD[Math.max(1, i) - 1], t = (l - v0) / (v1 - v0);
  return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * t)) as [number, number, number];
}

function cut(im: Img, cw: number, ch: number, col: number, row: number): Img {
  const px = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) { const s = ((row * ch + y) * im.w + col * cw) * 4; px.set(im.px.subarray(s, s + cw * 4), y * cw * 4); }
  return { w: cw, h: ch, px };
}

/** klatka na płótnie ze stopami tam, gdzie mają je klatki paper doll (tak liczy teleportStrip) */
const TP: [number, number] = [FEET[0] + PAD, FEET[1] + PAD];
function onDoll(im: Img, f: [number, number]): Img {
  const dx = Math.max(0, TP[0] - f[0]), dy = Math.max(0, TP[1] - f[1]), cx = Math.max(0, f[0] - TP[0]), cy = Math.max(0, f[1] - TP[1]);
  const w = im.w + dx - cx, h = im.h + dy - cy, px = new Uint8ClampedArray(w * h * 4);
  for (let y = cy; y < im.h; y++) { const s = (y * im.w + cx) * 4; px.set(im.px.subarray(s, s + (im.w - cx) * 4), ((y - cy + dy) * w + dx) * 4); }
  return { w, h, px };
}

export class PackSheet extends PlayerSheet {
  markY = -66;
  crop: Box = [4, 8, 74, 84];
  face = { chin: 31, crop: 15 };
  readonly swing = ['atk0', 'atk0', 'atk1', 'atk1'];
}

/** arkusz postaci (pliki muszą być wczytane – loadPack) */
export function packSheet(l: PackLook, gear: Partial<Gear>): PackSheet {
  const D = DEFS[l.race], body0 = ready.get(bodyFile(l));
  if (!D || !body0) throw new Error('Race assets not loaded');
  const body = withHair(l, body0, ''), dress = (part: '_act' | '_shoot') => { const im = ready.get(`${bodyFile(l)}${part}`); return im && withHair(l, im, part); };
  const k = weaponOf(l, gear), weap = k ? ready.get(weaponFile(l, k)) : undefined, tier = Number(gear.weapon) || 0;
  const [cw, ch] = D.cell, data = new Map<string, ReturnType<typeof trim>>();
  const put = (n: string, im: Img, f: [number, number]) => data.set(n, trim(im, f[0], f[1]));
  /** nakładka broni w barwie jej poziomu */
  const arm = (im: Img, w: Uint8ClampedArray) => { for (let p = 0; p < w.length; p += 4) if (w[p + 3]) { const c = steel(w[p], w[p + 1], w[p + 2], tier); im.px[p] = c[0]; im.px[p + 1] = c[1]; im.px[p + 2] = c[2]; im.px[p + 3] = w[p + 3]; } };
  const act = dress('_act'), shoot = dress('_shoot');
  const tree = l.race === 'halfgiant' ? ready.get(`${bodyFile(l)}_tree`) : undefined, treeW = tree && k ? ready.get(`${weaponFile(l, k)}_tree`) : undefined;
  // półolbrzym: w podglądzie wystarczą pierwsze klatki (stanie, chód, cios)
  const names = l.race === 'halfgiant' ? NAMES.slice(0, 8) : NAMES;
  ROWS.forEach((d, row) => {
    names.forEach((n, i) => {
      const im = cut(body, cw, ch, i, row);
      if (weap) arm(im, cut(weap, cw, ch, i, row).px);
      put(`hero_${d}_${n}`, im, D.feet);
      // teleport (czarodziej, mroczny rycerz): rozpad i składanie z klatki stania
      if (!i && (kitOf(l.cls) === 'wizard' || kitOf(l.cls) === 'darkknight')) teleportStrip(onDoll(im, D.feet), DIRS8.indexOf(d) + 7).forEach((t, j) => put(`hero_${d}_tp${j}`, t, TP));
    });
    if (tree) for (let i = 0; i < 13; i++) { const im = cut(tree, cw, ch, i, row); if (treeW) arm(im, cut(treeW, cw, ch, i, row).px); put(`hero_${d}_tree${i}`, im, D.feet); }
    if (act) for (let i = 0; i < 26; i++) put(`hero_${d}_${i < 19 ? `fish${i}` : `chop${i - 19}`}`, cut(act, ...ACT, i, row), ACT_FEET);
    if (shoot) for (let i = 0; i < 4; i++) put(`hero_${d}_shoot${i}`, cut(shoot, cw, ch, i, row), D.feet);
  });
  const sh = new PackSheet({ names: [...data.keys()], data });
  sh.crop = D.crop; sh.markY = D.markY; sh.face = D.face;
  return sh;
}
