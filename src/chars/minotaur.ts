// Minotaur (rasa gracza: wojownik z toporem albo łowca z łukiem): arkusze z generatora tools/minotaur/build_game.py
// (assets/art/hero_minotaur/<m|f>/), 8 kierunków, minotaur 1,2× większy niż w paczce minotaur_komplet.
// Postać bez rogów + nakładka wybranych rogów (horns_<wariant>_<rodzaj>.png – tylko piksele, które rogi zmieniają).
// Kolory: części stroju i sierść mają w PNG własne, unikalne kolory (palety materiałów + małe przesunięcie – PARTS w mino.py),
// więc gra przebarwia je dokładnie: strój wg poziomu przedmiotu (0 – brak: naturalna sierść / len / róg, 1 – wygląd z paczki,
// 2 – żelazo, 3 – złoto i czerwień), sierść wg wyglądu (brązowa, czarna, biała, łaciata – biała w czarne łaty, szara).
import { assetUrl, loadImage, readPixels } from '../assets';
import type { Gear } from './chargen';
import { trim, type Img } from './paperdoll';
import { PlayerSheet } from './doll';
import { MINO_EYES } from '../logic/character';

const MINO_EYE_COLORS: Record<string, { iris: RGB; dark: RGB }> = Object.fromEntries(MINO_EYES.map((e) => [e.id, { iris: e.iris, dark: e.dark }]));

type RGB = [number, number, number];
type Pal = [RGB, RGB, RGB, RGB];
const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
const DIR = 'art/hero_minotaur/';

// ------------------------------------------------------------------ palety (jak PAL w mino.py)
const BASE: Record<string, Pal> = {
  horntip: [[132, 118, 100], [96, 84, 72], [68, 58, 52], [48, 40, 38]],
  steel: [[212, 220, 232], [162, 172, 190], [114, 122, 142], [78, 84, 104]],
  edge: [[244, 248, 252], [206, 214, 226], [152, 160, 178], [106, 112, 130]],
  leather: [[124, 72, 46], [98, 54, 36], [72, 40, 30], [52, 30, 24]],
  cloth: [[206, 66, 56], [166, 44, 42], [122, 30, 32], [86, 22, 26]],
  gold: [[244, 206, 92], [214, 168, 58], [164, 120, 40], [118, 84, 30]],
  hoof: [[96, 90, 98], [68, 62, 72], [50, 46, 56], [36, 32, 42]],
  wood: [[172, 122, 72], [138, 94, 54], [102, 68, 42], [74, 48, 32]],
};
const FUR: Record<'m' | 'f', Pal> = {
  m: [[152, 96, 62], [116, 70, 46], [84, 50, 36], [58, 34, 28]],
  f: [[164, 108, 72], [128, 80, 54], [94, 58, 42], [64, 40, 32]],
};
/** części stroju: materiał bazowy i przesunięcie koloru (PARTS w mino.py) */
const PARTS: Record<string, [string, RGB]> = {
  axesteel: ['steel', [0, 0, 1]], axeedge: ['edge', [0, 0, 1]], axewood: ['wood', [0, 1, 0]], axegrip: ['leather', [0, 0, 1]],
  pauldron: ['steel', [0, 1, 0]], pgold: ['gold', [0, 0, 1]], harness: ['leather', [0, 1, 0]],
  bracer: ['leather', [1, 0, 0]], studs: ['gold', [0, 1, 0]],
  legwrap: ['leather', [0, 0, 2]], hoofx: ['hoof', [0, 0, 1]],
  horncap: ['horntip', [0, 0, 1]], loin: ['cloth', [0, 0, 1]],
  bowwood: ['wood', [1, 0, 0]], bowgrip: ['leather', [1, 0, 1]],
};
const partPal = (p: string): Pal => { const [b, o] = PARTS[p]; return BASE[b].map((c) => [c[0] + o[0], c[1] + o[1], c[2] + o[2]]) as Pal; };

// palety docelowe
const IRON: Pal = [[150, 152, 160], [108, 110, 120], [74, 76, 88], [50, 52, 62]];
const GOLD: Pal = [[252, 222, 120], [224, 178, 64], [172, 126, 42], [122, 86, 30]];
const PALE_GOLD: Pal = [[255, 246, 204], [242, 214, 134], [198, 158, 72], [142, 106, 42]];
const DARK_LEATHER: Pal = [[86, 66, 58], [66, 50, 46], [50, 38, 36], [36, 28, 28]];
const CRIMSON: Pal = [[156, 52, 42], [122, 38, 34], [90, 28, 28], [64, 20, 22]];
const RUBY: Pal = [[236, 84, 84], [196, 46, 52], [146, 30, 40], [100, 20, 30]];
const DARK_WOOD: Pal = [[112, 78, 52], [86, 58, 40], [64, 42, 32], [46, 30, 24]];
const RED_WOOD: Pal = [[150, 62, 50], [116, 44, 38], [86, 32, 30], [60, 22, 24]];
const SACK: Pal = [[196, 176, 136], [160, 140, 104], [122, 104, 78], [88, 74, 58]];
const WAR_CLOTH: Pal = [[98, 106, 122], [74, 80, 96], [54, 58, 72], [38, 40, 52]];
const ROYAL: Pal = [[152, 84, 192], [118, 58, 152], [86, 42, 114], [60, 30, 82]];
const PALE_WOOD: Pal = [[226, 222, 206], [190, 184, 166], [146, 140, 124], [106, 100, 90]];
const BRONZE: Pal = [[204, 144, 84], [164, 108, 58], [120, 76, 42], [84, 52, 32]];

/** wygląd części wg poziomu przedmiotu [0, 1, 2, 3] (null – bez zmian, jak w paczce) */
function looks(fur: Pal): Record<string, (Pal | null)[]> {
  return {
    // topór (bez broni zostaje topór z paczki – jest wrysowany w każdą klatkę)
    axesteel: [null, null, IRON, GOLD], axeedge: [null, null, null, PALE_GOLD],
    axewood: [null, null, DARK_WOOD, RED_WOOD], axegrip: [null, null, DARK_LEATHER, CRIMSON],
    // uprząż z naramiennikiem (zbroja)
    pauldron: [fur, null, IRON, GOLD], pgold: [fur, null, BASE.steel, RUBY], harness: [fur, null, DARK_LEATHER, CRIMSON],
    // karwasze z ćwiekami (rękawice)
    bracer: [fur, null, IRON, GOLD], studs: [fur, null, BASE.steel, RUBY],
    // przepaska (spodnie): bez niej – lniana
    loin: [SACK, null, WAR_CLOTH, ROYAL],
    // owijki i podkute kopyta (buty)
    legwrap: [fur, null, DARK_LEATHER, CRIMSON], hoofx: [BASE.hoof, null, IRON, GOLD],
    // nasadki na rogi (hełm): bez nich – naturalny róg
    horncap: [BASE.horntip, BRONZE, IRON, GOLD],
    // łuk (łowca): ciemne drewno, srebrzyste drewno
    bowwood: [null, null, DARK_WOOD, PALE_WOOD], bowgrip: [null, null, DARK_LEATHER, CRIMSON],
  };
}
const SLOT_OF: Record<string, keyof Gear> = {
  axesteel: 'weapon', axeedge: 'weapon', axewood: 'weapon', axegrip: 'weapon',
  pauldron: 'armor', pgold: 'armor', harness: 'armor', bracer: 'gloves', studs: 'gloves',
  loin: 'legs', legwrap: 'boots', hoofx: 'boots', horncap: 'helm', bowwood: 'weapon', bowgrip: 'weapon',
};
const key = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2];

// ------------------------------------------------------------------ sierść
const OUT: RGB = [22, 16, 18];
/** palety sierści z generatora (mino.py PAL; u minotaurzycy jaśniejsza sierść, pierś i pysk) */
const FUR_BASE = (female: boolean): Record<string, Pal> => {
  const fur = FUR[female ? 'f' : 'm'];
  return {
    fur, furspot: fur.map((c) => [c[0], c[1], c[2] + 2]) as Pal,
    furdark: [[76, 48, 36], [56, 36, 28], [42, 28, 24], [30, 20, 20]],
    chest: female ? [[184, 132, 94], [152, 104, 74], [116, 78, 58], [86, 56, 44]] : [[172, 120, 82], [140, 94, 64], [106, 70, 50], [78, 50, 38]],
    muzzle: female ? [[194, 160, 136], [160, 128, 108], [124, 98, 82], [92, 72, 62]] : [[178, 148, 120], [146, 118, 96], [112, 88, 72], [84, 64, 56]],
  };
};
type FurSet = { fur: Pal; furdark: Pal; chest: Pal; muzzle: Pal };
const WHITE: FurSet = {
  fur: [[242, 238, 228], [214, 208, 196], [176, 168, 156], [134, 126, 118]],
  furdark: [[206, 200, 190], [172, 164, 152], [138, 130, 122], [104, 98, 92]],
  chest: [[250, 246, 236], [226, 220, 208], [190, 182, 170], [150, 142, 132]],
  muzzle: [[240, 206, 200], [212, 174, 170], [176, 140, 138], [136, 106, 106]],
};
const BLACK: FurSet = {
  fur: [[74, 66, 70], [52, 46, 52], [36, 32, 38], [24, 20, 26]],
  furdark: [[42, 38, 42], [32, 28, 32], [24, 22, 26], [16, 14, 18]],
  chest: [[96, 86, 90], [72, 64, 70], [54, 48, 54], [38, 34, 40]],
  muzzle: [[122, 110, 110], [96, 86, 88], [72, 64, 68], [54, 48, 52]],
};
const GREY: FurSet = {
  fur: [[158, 156, 160], [124, 122, 128], [94, 92, 100], [66, 64, 72]],
  furdark: [[84, 82, 90], [64, 62, 70], [48, 46, 54], [34, 32, 40]],
  chest: [[182, 180, 182], [150, 148, 152], [116, 114, 120], [86, 84, 92]],
  muzzle: [[178, 168, 166], [148, 138, 138], [116, 108, 110], [88, 82, 86]],
};
/** docelowe palety sierści (null – brązowa jak w generatorze); łaty: biała sierść, czarne łaty i grzywa */
function furTarget(fur: string): (Record<string, Pal> | null) {
  const set = (f: FurSet, spot: Pal, dark: Pal) => ({ fur: f.fur, furspot: spot, furdark: dark, chest: f.chest, muzzle: f.muzzle });
  if (fur === 'white') return set(WHITE, WHITE.fur, WHITE.furdark);
  if (fur === 'black') return set(BLACK, BLACK.fur, BLACK.furdark);
  if (fur === 'grey') return set(GREY, GREY.fur, GREY.furdark);
  if (fur === 'spotted') return set(WHITE, BLACK.fur, BLACK.furdark);
  return null;
}
/** ciemna linia wewnętrzna generatora: kolor × 0,35 + kontur × 0,65 (obcięte do liczby całkowitej) */
const inner = (c: RGB): RGB => [0, 1, 2].map((i) => Math.floor(c[i] * 0.35 + OUT[i] * 0.65)) as RGB;

/** mapa przebarwień (kolor z PNG → kolor docelowy) dla ekwipunku i sierści */
/** przepaska wybrana w kreatorze (spodnie poziomu 0–1; lepsze spodnie mają własne barwy) */
const LOIN_PAL: Record<string, Pal | null> = {
  red: null, linen: SACK, blue: [[86, 120, 206], [58, 88, 170], [40, 62, 128], [28, 42, 92]],
  green: [[86, 150, 84], [60, 118, 62], [42, 88, 46], [30, 62, 34]], black: [[84, 76, 74], [60, 54, 54], [44, 40, 40], [30, 28, 30]],
  purple: ROYAL,
};
/** oczy w PNG (STAMPC w mino.py): tęczówka i cień – samiec czerwone, samica różowe */
const EYE_SRC: Record<'m' | 'f', [RGB, RGB]> = { m: [[214, 40, 34], [120, 18, 20]], f: [[238, 112, 176], [170, 60, 124]] };

export interface MinoColors { eyes?: { iris: RGB; dark: RGB }; loin?: string }

export function minoRecolor(female: boolean, gear: Partial<Gear>, fur = 'brown', col: MinoColors = {}): Map<number, RGB> {
  const FB = FUR_BASE(female), FT = furTarget(fur), map = new Map<number, RGB>();
  const furNow = FT?.fur ?? FB.fur;
  const L = looks(furNow);
  // przepaska z wyglądu postaci zamiast lnianej (bez spodni) i czerwonej z paczki (spodnie poziomu 1)
  if (col.loin && col.loin in LOIN_PAL) { const lp = LOIN_PAL[col.loin]; L.loin = [lp ?? partPal('loin'), lp, L.loin[2], L.loin[3]]; }
  if (col.eyes) {
    const [si, sd] = EYE_SRC[female ? 'f' : 'm'];
    map.set(key(si), col.eyes.iris); map.set(key(sd), col.eyes.dark);
  }
  for (const part of Object.keys(PARTS)) {
    const tier = Math.max(0, Math.min(3, Number(gear[SLOT_OF[part]] ?? 0) || 0));
    const to = L[part][tier];
    if (!to) continue;
    partPal(part).forEach((c, i) => map.set(key(c), to[i]));
  }
  // łaty w brązowej sierści: jak sierść
  const tgt = FT ?? { furspot: FB.fur };
  for (const [m, to] of Object.entries(tgt)) {
    FB[m].forEach((c, i) => { map.set(key(c), to[i]); map.set(key(inner(c)), inner(to[i])); });
  }
  return map;
}

// ------------------------------------------------------------------ bez broni
/** kolory części broni w PNG (z ciemnymi liniami wewnętrznymi) */
function weaponKeys(): Set<number> {
  const out = new Set<number>();
  for (const part of Object.keys(PARTS)) if (SLOT_OF[part] === 'weapon') for (const c of partPal(part)) { out.add(key(c)); out.add(key(inner(c))); }
  return out;
}
/** usuwa piksele broni i osierocony kontur (piksel konturu bez sąsiada w kolorze innym niż kontur) */
function stripWeapon(px: Uint8ClampedArray, w: number, h: number, keys: Set<number>) {
  const removed = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    if (px[i + 3] && keys.has((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])) { px[i + 3] = 0; removed[p] = 1; }
  }
  const isOut = (i: number) => px[i] === OUT[0] && px[i + 1] === OUT[1] && px[i + 2] === OUT[2];
  const drop: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, i = p * 4;
    if (!px[i + 3] || !isOut(i)) continue;
    let nearRemoved = false, nearBody = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const q = yy * w + xx;
      if (removed[q]) nearRemoved = true;
      else if (px[q * 4 + 3] && !isOut(q * 4)) nearBody = true;
    }
    if (nearRemoved && !nearBody) drop.push(i);
  }
  for (const i of drop) px[i + 3] = 0;
}

// ------------------------------------------------------------------ wczytanie arkuszy
/** zestaw: topór (wojownik) albo łuk (łowca) */
/** zestaw arkuszy: topór (wojownik), łuk (łowca), npc – tylko podstawowe klatki (NPC, np. Mailo) */
export type MinoKit = 'axe' | 'bow' | 'npc' | 'staff';
/** cls – klasa ze znakiem z paczki „rasa × klasa” v1 (assets/art/hero_sig/minotaur_<klasa>_<m|f>_<arkusz>_<back|front>.png) */
export interface MinoLook { fur?: string; horns?: string; kit?: MinoKit; eyes?: string; loin?: string; scar?: string; cls?: string }
/** zestaw arkuszy klasy: łowca – łuk, szaman i druid – laska (ciało bez topora), reszta – topór */
export const minoKit = (cls: string): MinoKit => (cls === 'hunter' ? 'bow' : cls === 'shaman' || cls === 'druid' ? 'staff' : 'axe');
const SIG_CLASSES = ['warrior', 'hunter', 'shaman', 'paladin', 'druid'];
/** laska szamana (z laleczką) i druida (z liśćmi) – warstwa nad postacią w układzie arkusza base */
const STAFF: Record<string, string> = { shaman: 'weapon_staff_doll', druid: 'weapon_staff_leaves' };
/** pliki arkuszy (8 kierunków w wierszach) i nazwy klatek bohatera; komórka, stopy */
interface Kind { file: string; cell: [number, number]; feet: [number, number]; names: (n: number) => [string, number][] }
const BASE_CELL: Pick<Kind, 'cell' | 'feet'> = { cell: [100, 112], feet: [50, 100] };
const ACT_CELL: Pick<Kind, 'cell' | 'feet'> = { cell: [192, 144], feet: [96, 100] };
/** klatki podstawowe → nazwy klatek bohatera; ścinanie – 7 klatek gry (CHOP_MS, uderzenie w 4.) z 9 klatek generatora */
const BASE_NAMES: [string, number][] = [['idle0', 0], ['idle1', 1], ['walk0', 2], ['walk1', 3], ['walk2', 4], ['walk3', 5], ['atk0', 6], ['atk1', 7],
  ['sit0', 8], ['sit1', 9], ['pow0', 10], ['pow1', 11], ['pow2', 12], ['pow3', 13], ['dead', 14]];
const CHOP_MAP = [0, 2, 3, 4, 5, 5, 1];
const seq = (p: string) => (n: number): [string, number][] => Array.from({ length: n }, (_, i) => [`${p}${i}`, i]);
const KINDS: Record<MinoKit, Kind[]> = {
  axe: [
    { file: 'base', ...BASE_CELL, names: () => BASE_NAMES },
    { file: 'fishing', ...ACT_CELL, names: seq('fish') },
    { file: 'chop', ...ACT_CELL, names: () => CHOP_MAP.map((i, j) => [`chop${j}`, i]) },
    { file: 'charge', ...ACT_CELL, names: seq('charge') },
    { file: 'spin', ...ACT_CELL, names: seq('spin') },
  ],
  npc: [{ file: 'base', ...BASE_CELL, names: () => BASE_NAMES }],
  // szaman i druid: ciało bez topora (base_noaxe), laska osobną warstwą; łowienie i ścinanie jak u wojownika
  staff: [
    { file: 'base_noaxe', ...BASE_CELL, names: () => BASE_NAMES },
    { file: 'fishing', ...ACT_CELL, names: seq('fish') },
    { file: 'chop', ...ACT_CELL, names: () => CHOP_MAP.map((i, j) => [`chop${j}`, i]) },
  ],
  bow: [
    { file: 'base_bow', ...BASE_CELL, names: () => BASE_NAMES },
    { file: 'shoot', ...BASE_CELL, names: seq('shoot') },
    { file: 'fishing_bow', ...ACT_CELL, names: seq('fish') },
    { file: 'chop', ...ACT_CELL, names: () => CHOP_MAP.map((i, j) => [`chop${j}`, i]) },
  ],
};
export const MINO_HORNS = ['both', 'broken', 'straight', 'curved', 'up', 'down', 'filed'];
/** blizny: nakładki scars_<rodzaj>_<plik>.png (brak – bez nakładki) */
export const MINO_SCARS = ['chest', 'eye', 'cheek', 'shoulder', 'cross'];
type Cells = Map<string, { img: Img; feet: [number, number]; /** laska (szaman, druid) – rysowana, gdy w dłoni jest broń */ staff?: Img }>;
const cache = new Map<string, Promise<Cells>>();
const loaded = new Map<string, Cells>();
const lookKey = (female: boolean, look: MinoLook) =>
  `${female ? 'f' : 'm'}/${MINO_HORNS.includes(look.horns ?? '') ? look.horns : 'both'}/${look.kit === 'bow' || look.kit === 'npc' || look.kit === 'staff' ? look.kit : 'axe'}/${MINO_SCARS.includes(look.scar ?? '') ? look.scar : 'none'}/${SIG_CLASSES.includes(look.cls ?? '') && look.kit !== 'npc' ? look.cls : '-'}`;
/** arkusz znaku klasy dla pliku zestawu (base_noaxe – znak z base) */
const sigFile = (file: string) => (file === 'base_noaxe' ? 'base' : file);

/** arkusz z nałożonymi bliznami i rogami (nakładki: piksele z alfą > 0 zastępują postać; rogi na wierzchu) */
async function loadKind(g: string, horns: string, scar: string, k: Kind): Promise<{ px: Uint8ClampedArray; w: number; h: number }> {
  // ciało bez topora (szaman, druid) ma tę samą geometrię co base – nakładki z base
  const ov = sigFile(k.file);
  const urls = [`${DIR}${g}/${k.file}.png`, ...(scar !== 'none' ? [`${DIR}${g}/scars_${scar}_${ov}.png`] : []), `${DIR}${g}/horns_${horns}_${ov}.png`];
  const [im, ...ovs] = await Promise.all(urls.map((u) => loadImage(assetUrl(u))));
  const px = new Uint8ClampedArray(readPixels(im));
  for (const ov of ovs) { const o = readPixels(ov); for (let i = 0; i < px.length; i += 4) if (o[i + 3]) px.set(o.subarray(i, i + 4), i); }
  return { px, w: im.width, h: im.height };
}

/** znak klasy: tył pod postacią, przód nad nią (bez mieszania – piksel wyższej warstwy zastępuje niższy) */
async function withSig(g: string, cls: string, k: Kind, im: { px: Uint8ClampedArray; w: number; h: number }) {
  if (cls === '-' || !['base', 'base_noaxe', 'base_bow', 'shoot'].includes(k.file)) return im;
  const [back, front] = await Promise.all(['back', 'front'].map((p) => loadImage(assetUrl(`art/hero_sig/minotaur_${cls}_${g}_${sigFile(k.file)}_${p}.png`)).then(readPixels).catch(() => null)));
  if (!back || !front) return im;
  const px = new Uint8ClampedArray(back);
  for (let i = 0; i < px.length; i += 4) if (im.px[i + 3]) px.set(im.px.subarray(i, i + 4), i);
  for (let i = 0; i < px.length; i += 4) if (front[i + 3]) px.set(front.subarray(i, i + 4), i);
  return { px, w: im.w, h: im.h };
}

async function loadCells(female: boolean, look: MinoLook): Promise<Cells> {
  const [g, horns, kit, scar, cls] = lookKey(female, look).split('/'), cells: Cells = new Map();
  const staffImg = kit === 'staff' && STAFF[cls] ? await loadImage(assetUrl(`${DIR}${g}/${STAFF[cls]}.png`)).then((im) => ({ px: new Uint8ClampedArray(readPixels(im)), w: im.width })) : null;
  await Promise.all(KINDS[kit as MinoKit].map(async (k) => {
    const { px, w, h } = await withSig(g, cls, k, await loadKind(g, horns, scar, k));
    const [cw, ch] = k.cell, n = Math.floor(w / cw);
    DIRS.forEach((d, row) => {
      if ((row + 1) * ch > h) return;
      const cut = (i: number, src = px, sw = w): Img => {
        const out = new Uint8ClampedArray(cw * ch * 4);
        for (let y = 0; y < ch; y++) {
          const s = ((row * ch + y) * sw + i * cw) * 4;
          out.set(src.subarray(s, s + cw * 4), y * cw * 4);
        }
        return { w: cw, h: ch, px: out };
      };
      const staff = staffImg && k.file === 'base_noaxe';
      for (const [nm, i] of k.names(n)) if (i < n) cells.set(`hero_${d}_${nm}`, { img: cut(i), feet: k.feet, staff: staff ? cut(i, staffImg.px, staffImg.w) : undefined });
    });
  }));
  loaded.set(lookKey(female, look), cells);
  return cells;
}

/** wczytanie grafik minotaura (raz na płeć, rogi i zestaw) */
export function loadMinotaur(female: boolean, look: MinoLook = {}): Promise<void> {
  const id = lookKey(female, look);
  let p = cache.get(id);
  if (!p) { p = loadCells(female, look); cache.set(id, p); p.catch(() => cache.delete(id)); }
  return p.then(() => undefined);
}
export const minotaurLoaded = (female: boolean, look: MinoLook = {}) => loaded.has(lookKey(female, look));

/** arkusz minotaura: znacznik nad głową, kadr podglądu i portretu, zamach toporem z 2 klatek */
export class MinoSheet extends PlayerSheet {
  /** wysokość znacznika nad głową (piksele nad stopami, ujemna) */
  markY = -74;
  /** kadr podglądu w menu [x, y, w, h] w układzie klatki paper doll (stopy w 41,82) – minotaur 1,2× wyższy */
  readonly crop: [number, number, number, number] = [4, 8, 74, 84];
  /** portret (wycinek 15×15 w powiększeniu ×2): oczy i pysk – „broda” wycinka nad stopami */
  face = { chin: 30, crop: 15 };
  /** zwykły cios: zamach z ramienia i cięcie (bez klatek Silnego ciosu z uderzeniem w ziemię) */
  readonly swing = ['atk0', 'atk0', 'atk1', 'atk1'];
}

/** klatki minotaura z przebarwieniem wg ekwipunku i sierści (grafiki muszą być wczytane – loadMinotaur) */
export function minotaurSheet(female: boolean, gear: Partial<Gear>, look: MinoLook = {},
  post?: (px: Uint8ClampedArray, w: number, h: number, feet: [number, number]) => void): MinoSheet {
  const cells = loaded.get(lookKey(female, look));
  if (!cells) throw new Error('Minotaur assets not loaded');
  const eye = MINO_EYE_COLORS[look.eyes ?? ''];
  const map = minoRecolor(female, gear, look.fur, { eyes: eye, loin: look.loin }), names: string[] = [], data = new Map<string, ReturnType<typeof trim>>();
  // bez broni: piksele topora / łuku (kolory części broni) znikają – puste ręce (klatki ścinania zostają z toporem)
  const bare = !(Number(gear.weapon) > 0) ? weaponKeys() : null;
  for (const [n, c] of cells) {
    const px = new Uint8ClampedArray(c.img.px);
    if (bare && !/_chop\d+$/.test(n)) stripWeapon(px, c.img.w, c.img.h, bare);
    if (map.size) for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const to = map.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
      if (to) { px[i] = to[0]; px[i + 1] = to[1]; px[i + 2] = to[2]; }
    }
    // laska szamana / druida (bez przebarwienia) – tylko z bronią w dłoni
    if (c.staff && Number(gear.weapon) > 0) for (let i = 0; i < px.length; i += 4) if (c.staff.px[i + 3]) px.set(c.staff.px.subarray(i, i + 4), i);
    if (post && !n.endsWith('_dead')) post(px, c.img.w, c.img.h, c.feet);
    names.push(n);
    data.set(n, trim({ w: c.img.w, h: c.img.h, px }, c.feet[0], c.feet[1]));
  }
  const sh = new MinoSheet({ names, data });
  const f = data.get('hero_S_idle0');
  if (f) sh.markY = -f.ay - 8;
  if (female) sh.face = { chin: 28, crop: 15 };
  return sh;
}
