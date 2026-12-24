// Postacie Tornemii: kusznicy na murze (kolczuga, hełm z czerwonym pióropuszem i kusza rysowane kodem;
// stoją i chodzą), elf Loftus (czarodziej z laską) oraz mieszkańcy: sprzedawcy, dystrykty ras, załogi łodzi i rady (LOOKS).
import { normalizeLook } from '../logic/character';
import type { FrameData, Gear } from './chargen';
import { dollReady, playerSheet, PlayerSheet, prepareLook } from './doll';
import { loadMinotaur, minotaurSheet, type MinoLook } from './minotaur';
import { DIRS8, type Dir8 } from './paperdoll';
import { loadPack, packSheet, type PackLook } from './racepack';

const XBOW = { race: 'human' as const, cls: 'hunter' as const, ...normalizeLook('human', { gender: 'male', skin: 'warm', hairColor: 'darkbrown', beard: 'none' }) };
const LOFTUS = { race: 'elf' as const, cls: 'wizard' as const, ...normalizeLook('elf', { gender: 'male', skin: 'fair', hairColor: 'platinum' }) };
const XGEAR = { weapon: 0, shield: 0, armor: 2, legs: 2, helm: 2, boots: 2, gloves: 1 };
/** wygląd: gotowy arkusz rasy, paper doll (człowiek, elf) albo minotaur */
type CityLook = { pack: PackLook; weapon?: number } | { doll: Parameters<typeof playerSheet>[0]; gear: NonNullable<Parameters<typeof playerSheet>[1]>; /** diadem księżniczki */ crown?: 'tiara'; /** rozwinięty zwój w dłoniach */ scroll?: boolean } | { mino: MinoLook; female?: boolean; gear?: Partial<Gear> };
const doll = (race: 'human' | 'elf', cls: 'warrior' | 'hunter' | 'healer' | 'bard' | 'wizard' | 'paladin', look: Parameters<typeof normalizeLook>[1], armor: number, helm = 0): CityLook =>
  ({ doll: { race, cls, ...normalizeLook(race, look) }, gear: { weapon: 0, shield: 0, armor, legs: Math.min(2, armor), helm, boots: Math.max(1, armor - 1), gloves: 0 } });
/** wyglądy mieszkańców (sprzedawcy, dystrykty, załogi łodzi, rady ras); arkusz powstaje dopiero, gdy postać pierwszy raz jest potrzebna */
const LOOKS = {
  // targ
  posy: { pack: { race: 'halfling', cls: 'healer', gender: 'female', mane: 'bun', maneColor: 'straw' } },
  grukk: { pack: { race: 'orc', cls: 'champion', gender: 'male' } },
  maren: doll('human', 'healer', { gender: 'female', skin: 'warm', hairColor: 'ginger' }, 1),
  sylvaine: doll('elf', 'bard', { gender: 'female', skin: 'fair', hairColor: 'platinum' }, 3),
  mortimer: { pack: { race: 'undead', cls: 'wizard', gender: 'male' } },
  brunna: { pack: { race: 'dwarf', cls: 'healer', gender: 'female' } },
  hurna: { mino: { kit: 'npc', fur: 'spotted', horns: 'curved', loin: 'green' }, female: true },
  // załogi łodzi
  oar1: doll('human', 'warrior', { gender: 'male', skin: 'warm', hairColor: 'darkbrown', beard: 'full' }, 1),
  oar2: doll('human', 'hunter', { gender: 'male', skin: 'fair', hairColor: 'ginger', beard: 'none' }, 1),
  helm: { pack: { race: 'dwarf', cls: 'warrior', gender: 'male' } },
  oar3: doll('human', 'hunter', { gender: 'female', skin: 'warm', hairColor: 'black' }, 1),
  oar4: doll('human', 'warrior', { gender: 'male', skin: 'warm', hairColor: 'gray', beard: 'full' }, 2),
  elfRower: doll('elf', 'hunter', { gender: 'male', skin: 'fair', hairColor: 'platinum' }, 1),
  elfHelm: doll('elf', 'bard', { gender: 'female', skin: 'fair', hairColor: 'ginger' }, 2),
  orcRower: { pack: { race: 'orc', cls: 'hunter', gender: 'female' } },
  undRower: { pack: { race: 'undead', cls: 'assassin', gender: 'male' } },
  undHelm: { pack: { race: 'undead', cls: 'shaman', gender: 'female' } },
  dwarfRower: { pack: { race: 'dwarf', cls: 'healer', gender: 'male' } },
  halfRower: { pack: { race: 'halfling', cls: 'assassin', gender: 'male' } },
  halfRower2: { pack: { race: 'halfling', cls: 'healer', gender: 'female', mane: 'bun', maneColor: 'ginger' } },
  // port: zarządca Dunstan (ciemnoskóry, siwa broda, pas z kluczami – inny niż kapitan Borro) i elf Odo ze zwojem
  dunstan: { doll: { race: 'human', cls: 'bard', ...normalizeLook('human', { gender: 'male', skin: 'dark', hairColor: 'black', beardColor: 'black', beard: 'full' }) }, gear: { weapon: 0, shield: 0, armor: 2, legs: 2, helm: 0, boots: 2, gloves: 1 } },
  odo: { ...doll('elf', 'wizard', { gender: 'male', skin: 'fair', hairColor: 'darkbrown' }, 2), scroll: true },
  // wioska półolbrzymów Leviathan's Rib
  giantChief: { pack: { race: 'halfgiant', cls: 'halfgiant', gender: 'male', kind: 'wodz' }, weapon: 1 },
  giantBarb: { pack: { race: 'halfgiant', cls: 'halfgiant', gender: 'male', kind: 'barbarzynca' } },
  giantStone: { pack: { race: 'halfgiant', cls: 'halfgiant', gender: 'male', kind: 'kolos' } },
  // dystrykty: po dwie osoby na rasę (powtarzają się także w radach)
  herald: doll('human', 'paladin', { gender: 'male', skin: 'fair', hairColor: 'black', beard: 'none' }, 3),
  elfm: doll('elf', 'hunter', { gender: 'male', skin: 'fair', hairColor: 'darkbrown' }, 2),
  orcm: { pack: { race: 'orc', cls: 'warrior', gender: 'male' }, weapon: 1 },
  orcf: { pack: { race: 'orc', cls: 'shaman', gender: 'female' } },
  undm: { pack: { race: 'undead', cls: 'warrior', gender: 'male' } },
  undf: { pack: { race: 'undead', cls: 'necromancer', gender: 'female' } },
  halm: { pack: { race: 'halfling', cls: 'wizard', gender: 'male' } },
  half: { pack: { race: 'halfling', cls: 'bard', gender: 'female' } },
  minm: { mino: { kit: 'npc', fur: 'brown', horns: 'straight', loin: 'blue' } },
  minw: { mino: { kit: 'npc', fur: 'white', horns: 'broken', loin: 'linen' } },
  dwaf: { pack: { race: 'dwarf', cls: 'champion', gender: 'female' } },
  dwas: { pack: { race: 'dwarf', cls: 'shaman', gender: 'male' } },
  // pałac królewski (tools/tornemia_palace.py)
  /** kanclerz Odric: siwy, długa broda, bogata szata i kostur urzędu */
  odric: { doll: { race: 'human', cls: 'wizard', ...normalizeLook('human', { gender: 'male', skin: 'fair', hairColor: 'gray', beardColor: 'gray', beard: 'long:full' }) }, gear: { weapon: 2, shield: 0, armor: 3, legs: 3, helm: 0, boots: 2, gloves: 0, wkind: 'staff' } },
  princess: { ...doll('human', 'bard', { gender: 'female', skin: 'fair', hairColor: 'ginger' }, 2), crown: 'tiara' },
  noble1: doll('human', 'bard', { gender: 'male', skin: 'warm', hairColor: 'black', beard: 'none' }, 3),
  noble2: doll('human', 'wizard', { gender: 'male', skin: 'fair', hairColor: 'gray', beardColor: 'gray', beard: 'long:full' }, 2),
  lady1: doll('human', 'bard', { gender: 'female', skin: 'warm', hairColor: 'black' }, 3),
  lady2: doll('elf', 'healer', { gender: 'female', skin: 'fair', hairColor: 'platinum' }, 2),
  lady3: doll('human', 'bard', { gender: 'female', skin: 'fair', hairColor: 'darkbrown' }, 1),
  scholar: doll('elf', 'wizard', { gender: 'female', skin: 'fair', hairColor: 'darkbrown' }, 1),
  steward: doll('human', 'bard', { gender: 'male', skin: 'fair', hairColor: 'gray', beard: 'none' }, 1),
  mage: doll('elf', 'wizard', { gender: 'female', skin: 'fair', hairColor: 'platinum' }, 3),
  // dowódcy
  chiefHuman: { doll: { race: 'human', cls: 'paladin', ...normalizeLook('human', { gender: 'male', skin: 'warm', hairColor: 'gray', beard: 'full' }) }, gear: { weapon: 3, shield: 3, armor: 3, legs: 3, helm: 0, boots: 3, gloves: 2 } },
  chiefElf: { doll: { race: 'elf', cls: 'wizard', ...normalizeLook('elf', { gender: 'female', skin: 'fair', hairColor: 'platinum' }) }, gear: { weapon: 3, shield: 0, armor: 3, legs: 3, helm: 0, boots: 3, gloves: 0, wkind: 'staff' } },
  chiefOrc: { pack: { race: 'orc', cls: 'champion', gender: 'male' }, weapon: 3 },
  chiefUndead: { pack: { race: 'undead', cls: 'darkknight', gender: 'male' }, weapon: 3 },
  chiefHalfling: { pack: { race: 'halfling', cls: 'bard', gender: 'male' }, weapon: 1 },
  chiefMinotaur: { mino: { kit: 'axe', fur: 'black', horns: 'up', loin: 'red' }, gear: { weapon: 3, armor: 3, legs: 2, helm: 0 } },
  chiefDwarf: { pack: { race: 'dwarf', cls: 'paladin', gender: 'male' }, weapon: 3 },
} satisfies Record<string, CityLook>;
export type CityLookId = keyof typeof LOOKS;
const sheets = new Map<string, PlayerSheet>(), waiting = new Map<string, Promise<void>>();
let queue: Promise<void> = Promise.resolve();
async function build(id: string, l: CityLook) {
  if ('mino' in l) { await loadMinotaur(!!l.female, l.mino); sheets.set(id, minotaurSheet(!!l.female, l.gear ?? { weapon: 0 }, l.mino)); return; }
  if ('pack' in l) { await loadPack(l.pack, true); sheets.set(id, packSheet(l.pack, { weapon: l.weapon ?? 0 })); return; }
  if (!dollReady()) return;
  await prepareLook(l.doll);
  const base = playerSheet(l.doll, l.gear);
  sheets.set(id, l.crown ? held(base, 10, tiara) : l.scroll ? held(base, 0, scrollIn) : base);
}
type Put = (i: number, j: number, c: string) => void;
interface Frame0 { d: Dir8; src: Uint8ClampedArray; w: number; h: number; ax: number; ay: number; top: number }
/** klatki stania i chodu z dorysowanym przedmiotem (diadem, zwój); top – o ile wyższa klatka */
function held(base: PlayerSheet, top: number, draw: (f: Frame0, put: Put) => void): PlayerSheet {
  const ctx = base.image.getContext('2d')!, names: string[] = [], data = new Map<string, FrameData>();
  for (const d of DIRS8) for (const f of ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3']) {
    const n = `hero_${d}_${f}`, [x, y, w, h, ax, ay] = base.frame(n), src = ctx.getImageData(x, y, w, h).data, px = new Uint8ClampedArray(w * (h + top) * 4);
    px.set(src, top * w * 4);
    draw({ d, src, w, h, ax, ay, top }, (i, j, c) => { if (i >= 0 && j >= 0 && i < w && j < h + top) px.set([parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255], (j * w + i) * 4); });
    names.push(n);
    data.set(n, { w, h: h + top, ax, ay: ay + top, px });
  }
  base.destroy();
  return new PlayerSheet({ names, data });
}
/** diadem: cienka obręcz z kamieniem; szczyt głowy = najwyższy piksel klatki */
function tiara({ d, src, w, h, ax, top }: Frame0, put: Put) {
  const row = (j: number) => { const q: number[] = []; for (let i = 0; i < w; i++) if (Math.abs(i - ax) < 13 && src[(j * w + i) * 4 + 3] > 0) q.push(i); return q; };
  let t = 0;
  while (t < h && !row(t).length) t++;
  const band = row(Math.min(h - 1, t + 5)), i0 = band[0] ?? ax - 6, i1 = band[band.length - 1] ?? ax + 6, at = t + 5 + top, m = (i0 + i1) / 2;
  for (let i = i0; i <= i1; i++) {
    const k = (i - i0) / Math.max(1, i1 - i0), spike = Math.abs(i - m) < 1.5, up = spike ? 3 : 1, dip = Math.round(Math.sin(k * Math.PI) * 1.4);
    put(i, at + 1 + dip, '#5a3a10');
    for (let j = 0; j <= up; j++) put(i, at - j + dip, j === up ? '#fff0a8' : k < 0.3 ? '#ffd65a' : k > 0.75 ? '#c08a28' : '#e2ac38');
    put(i, at - up - 1 + dip, '#5a3a10');
    if (spike && d[0] !== 'N') put(i, at - 1 + dip, '#74c8f0');
  }
}
/** rozwinięty zwój trzymany przed piersią (lista łodzi): wałki u góry i u dołu, linie pisma; tyłem do widza zasłania go ciało */
function scrollIn({ d, ax, ay }: Frame0, put: Put) {
  if (d[0] === 'N') return;
  const side = d.length === 1 && d !== 'S', dx = side ? (d === 'E' ? 9 : -9) : d === 'SE' ? 5 : d === 'SW' ? -5 : 0, W = side ? 3 : 6, x = ax + dx, y = ay - 33;
  for (let j = 0; j < 14; j++) for (let i = -W; i <= W; i++) {
    const roll = j < 2 || j > 11, edge = Math.abs(i) === W || j === 0 || j === 13;
    if (roll) put(x + i, y + j, edge ? '#4a2f16' : j === 1 ? '#fff4d2' : '#c8a868');
    else if (Math.abs(i) < W) put(x + i, y + j, Math.abs(i) === W - 1 ? '#8a6a3c' : j % 3 === 1 && Math.abs(i) < W - 2 && (i + j) % 5 ? '#7a5a3a' : i < 0 ? '#f4e2b4' : '#e4cc94');
  }
  for (const s of side ? [0] : [-1, 1]) for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) put(x + s * W + i - (s > 0 ? 0 : 1), y + 6 + j, j === 2 ? '#b07850' : '#f0c098');      // dłonie
}
/** czeka na arkusze (wejście do budynku); składane po jednym, z przerwą na klatkę gry */
export function loadCityLooks(ids: readonly string[]): Promise<unknown> {
  return Promise.all(ids.map((id) => {
    const l = (LOOKS as Record<string, CityLook>)[id];
    if (!l) return;
    let p = waiting.get(id);
    if (!p) {
      p = queue.then(() => build(id, l)).catch((e) => console.warn('Tornemia: brak grafik', id, e)).then(() => new Promise<void>((r) => setTimeout(r, 0)));
      waiting.set(id, p); queue = p;
    }
    return p;
  }));
}
/** gotowy arkusz albo null – wtedy zaczyna się jego wczytywanie */
export function citySheet(id: string): PlayerSheet | null {
  const s = sheets.get(id);
  if (!s) void loadCityLooks([id]);
  return s ?? null;
}
const LGEAR = { weapon: 3, shield: 0, armor: 3, legs: 2, helm: 0, boots: 2, gloves: 0, wkind: 'staff' as const };

const DIR: Record<Dir8, [number, number]> = { S: [0, 0.62], SE: [0.92, 0.4], E: [1, 0], NE: [0.92, -0.4], N: [0, -0.62], NW: [-0.92, -0.4], W: [-1, 0], SW: [-0.92, 0.4] };
type Px = Map<string, string>;
/** kusza trzymana oburącz przed piersią, skierowana w stronę d: łoże, stalowe łęczysko, cięciwa, bełt; ciemny obrys */
function crossbow(d: Dir8): Px {
  const [dx, dy] = DIR[d], out: Px = new Map(), X = dx * 4, Y = -25 + (dy < 0 ? -3 : 1);
  const put = (x: number, y: number, c: string) => out.set(`${Math.round(x)},${Math.round(y)}`, c);
  const L = Math.hypot(dx, dy), ax = dx / L, ay = dy / L, wide = Math.abs(dx) < 0.1 ? 11 : 7, bx = Math.abs(dx) < 0.1 ? 1 : -ay * 0.5 + (dx === 0 ? 1 : 0), by = Math.abs(dx) < 0.1 ? 0 : 1;
  for (let t = -9 * L; t <= 12 * L; t += 0.5) { put(X + ax * t, Y + ay * t, t < 3 ? '#8a5a30' : '#a8703c'); put(X + ax * t, Y + ay * t + 1, '#5a3820'); }
  const fx = X + ax * 9 * L, fy = Y + ay * 9 * L;
  for (let k = -wide; k <= wide; k++) {
    const c = (k * k) / (wide * wide) * 4;
    put(fx + bx * k - ax * c, fy + by * k * (by ? 1 : 0) - ay * c, Math.abs(k) > wide - 2 ? '#8a8894' : '#d4d8e4');
    put(fx + bx * k - ax * 4.6, fy + by * k * (by ? 1 : 0) - ay * 4.6, '#e8dcc0');
  }
  for (let t = 4; t <= 13; t++) put(X + ax * t * L, Y + ay * t * L - 1, t > 11 ? '#f4f8fc' : '#c8b088');
  for (const k of [...out.keys()]) {
    const [x, y] = k.split(',').map(Number);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = `${x + a},${y + b}`; if (!out.has(n)) out.set(n, '#1c141a'); }
  }
  return out;
}

let xbow: PlayerSheet | null = null, loftus: PlayerSheet | null = null;
/** czerwony pióropusz na hełmie, opada do tyłu (piksele względem stóp) */
function plume(d: Dir8): Px {
  const out: Px = new Map(), [dx] = DIR[d], back = -Math.sign(dx);
  const put = (x: number, y: number, c: string) => out.set(`${x},${y}`, c);
  for (let i = 0; i < 9; i++) {
    const x = Math.round(back * i * 0.9 + (back ? 0 : i % 2)), y = -62 - Math.round(Math.sin((i / 8) * Math.PI) * 3) + (i > 5 ? i - 5 : 0);
    put(x, y, i % 3 ? '#c8323a' : '#e8645a'); put(x, y + 1, '#a02028'); put(x, y - 1, '#e8645a'); if (i > 2) put(x, y + 2, '#701620');
  }
  return out;
}

/** wczytuje warstwy wyglądu i składa arkusze (raz) */
export async function loadCityFolk(): Promise<void> {
  if (!dollReady() || xbow) return;
  await Promise.all([prepareLook(XBOW), prepareLook(LOFTUS)]);
  loftus = playerSheet(LOFTUS, LGEAR);
  const base = playerSheet(XBOW, XGEAR), ctx = base.image.getContext('2d')!, names: string[] = [], data = new Map<string, FrameData>(), PAD = 16, TOP = 8;
  for (const d of DIRS8) for (const [n, k] of [['idle0', 0], ['idle1', 1], ['walk0', 0], ['walk1', 1], ['walk2', 0], ['walk3', 1]].map(([a, b]) => [`hero_${d}_${a}`, b] as [string, number])) {
    const [x, y, w, h, ax, ay] = base.frame(n), src = ctx.getImageData(x, y, w, h).data;
    const W = w + PAD * 2, H = h + TOP, px = new Uint8ClampedArray(W * H * 4), behind = d[0] === 'N', bow = crossbow(d), crest = plume(d);
    const draw = (what: Px) => {
      for (const [key, c] of what) {
        const [a, b] = key.split(',').map(Number), i = ax + PAD + a, j = ay + TOP + b + k;
        if (i >= 0 && j >= 0 && i < W && j < H) px.set([parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255], (j * W + i) * 4);
      }
    };
    if (behind) draw(bow);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = (j * w + i) * 4; if (src[s + 3]) px.set(src.subarray(s, s + 4), ((j + TOP) * W + i + PAD) * 4); }
    draw(crest);
    if (!behind) draw(bow);
    names.push(n);
    data.set(n, { w: W, h: H, ax: ax + PAD, ay: ay + TOP, px });
  }
  base.destroy();
  xbow = new PlayerSheet({ names, data });
}
export const crossbowSheet = () => xbow;
export const loftusSheet = () => loftus;
