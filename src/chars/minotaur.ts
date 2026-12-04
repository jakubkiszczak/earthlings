// Minotaur (klasa gracza): gotowe arkusze z paczki minotaur_komplet (assets/art/hero_minotaur/, generator tools/minotaur/),
// 8 kierunków, wyposażenie wrysowane w grafikę. Wygląd zależy od przedmiotów minotaura: każda część stroju ma w PNG
// własne, unikalne kolory (paleta materiału + małe przesunięcie – PARTS w tools/minotaur/mino.py), więc gra przebarwia
// je dokładnie wg poziomu przedmiotu (0 – brak: naturalna sierść / róg, 1 – wygląd z paczki, 2 – żelazo, 3 – złoto i czerwień).
import { assetUrl, loadImage, readPixels } from '../assets';
import type { Gear } from './chargen';
import { trim, type Img } from './paperdoll';
import { PlayerSheet } from './doll';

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
  };
}
const SLOT_OF: Record<string, keyof Gear> = {
  axesteel: 'weapon', axeedge: 'weapon', axewood: 'weapon', axegrip: 'weapon',
  pauldron: 'armor', pgold: 'armor', harness: 'armor', bracer: 'gloves', studs: 'gloves',
  loin: 'legs', legwrap: 'boots', hoofx: 'boots', horncap: 'helm',
};
const key = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2];

/** mapa przebarwień (kolor z PNG → kolor docelowy) dla ekwipunku */
export function minoRecolor(female: boolean, gear: Partial<Gear>): Map<number, RGB> {
  const L = looks(FUR[female ? 'f' : 'm']), map = new Map<number, RGB>();
  for (const part of Object.keys(PARTS)) {
    const tier = Math.max(0, Math.min(3, Number(gear[SLOT_OF[part]] ?? 0) || 0));
    const to = L[part][tier];
    if (!to) continue;
    partPal(part).forEach((c, i) => map.set(key(c), to[i]));
  }
  return map;
}

// ------------------------------------------------------------------ wczytanie arkuszy
interface Strip { cell: [number, number]; feet: [number, number]; file: (d: string) => string }
const STRIPS = (p: string): Record<'base' | 'fish' | 'chop' | 'charge' | 'spin', Strip> => ({
  base: { cell: [82, 93], feet: [41, 82], file: (d) => `${p}_${d}.png` },
  fish: { cell: [192, 144], feet: [96, 100], file: (d) => `${p}_${d}_fishing.png` },
  chop: { cell: [192, 144], feet: [96, 100], file: (d) => `${p}_${d}_chop.png` },
  charge: { cell: [192, 144], feet: [96, 100], file: (d) => `${p}_${d}_charge.png` },
  spin: { cell: [192, 144], feet: [96, 100], file: (d) => `${p}_${d}_spin.png` },
});
type Cells = Map<string, { img: Img; feet: [number, number] }>;
const cache = new Map<boolean, Promise<Cells>>();
const loaded = new Map<boolean, Cells>();

/** klatki ze zdjęć paczki → nazwy klatek bohatera; ścinanie – 7 klatek gry (CHOP_MS, uderzenie w 4.) z 9 klatek paczki */
const BASE_NAMES: [string, number][] = [['idle0', 0], ['idle1', 1], ['walk0', 2], ['walk1', 3], ['walk2', 4], ['walk3', 5], ['atk0', 6], ['atk1', 7],
  ['sit0', 8], ['sit1', 9], ['pow0', 10], ['pow1', 11], ['pow2', 12], ['pow3', 13], ['dead', 14]];
const CHOP_MAP = [0, 2, 3, 4, 5, 5, 1];

async function loadCells(female: boolean): Promise<Cells> {
  const S = STRIPS(female ? 'hero_minotaur_f' : 'hero_minotaur'), cells: Cells = new Map();
  await Promise.all(DIRS.flatMap((d) => (Object.keys(S) as (keyof typeof S)[]).map(async (k) => {
    const st = S[k], im = await loadImage(assetUrl(DIR + st.file(d))), px = readPixels(im);
    const [cw, ch] = st.cell, n = Math.floor(im.width / cw);
    const cut = (i: number): Img => {
      const out = new Uint8ClampedArray(cw * ch * 4);
      for (let y = 0; y < ch; y++) out.set(px.subarray((y * im.width + i * cw) * 4, (y * im.width + (i + 1) * cw) * 4), y * cw * 4);
      return { w: cw, h: ch, px: out };
    };
    const put = (name: string, i: number) => { if (i < n) cells.set(`hero_${d}_${name}`, { img: cut(i), feet: st.feet }); };
    if (k === 'base') BASE_NAMES.forEach(([nm, i]) => put(nm, i));
    else if (k === 'fish') for (let i = 0; i < n; i++) put(`fish${i}`, i);
    else if (k === 'chop') CHOP_MAP.forEach((i, j) => put(`chop${j}`, i));
    else for (let i = 0; i < n; i++) put(`${k}${i}`, i);
  })));
  loaded.set(female, cells);
  return cells;
}

/** wczytanie grafik minotaura (raz na płeć) */
export function loadMinotaur(female: boolean): Promise<void> {
  let p = cache.get(female);
  if (!p) { p = loadCells(female); cache.set(female, p); p.catch(() => cache.delete(female)); }
  return p.then(() => undefined);
}
export const minotaurLoaded = (female: boolean) => loaded.has(female);

/** arkusz minotaura: znacznik nad głową, kadr podglądu i portretu, zamach toporem z 2 klatek */
export class MinoSheet extends PlayerSheet {
  /** wysokość znacznika nad głową (piksele nad stopami, ujemna) */
  markY = -62;
  /** kadr podglądu w menu (komórka 82×93, stopy w 41,82) */
  readonly crop: [number, number, number, number] = [10, 22, 62, 68];
  /** portret (wycinek 15×15 w powiększeniu ×2): oczy i pysk – „broda” wycinka nad stopami */
  face = { chin: 28, crop: 15 };
  /** zwykły cios toporem: zamach z ramienia i cięcie (bez klatek Silnego ciosu z uderzeniem w ziemię) */
  readonly swing = ['atk0', 'atk0', 'atk1', 'atk1'];
}

/** klatki minotaura z przebarwieniem wg ekwipunku (grafiki muszą być wczytane – loadMinotaur) */
export function minotaurSheet(female: boolean, gear: Partial<Gear>): MinoSheet {
  const cells = loaded.get(female);
  if (!cells) throw new Error('Minotaur assets not loaded');
  const map = minoRecolor(female, gear), names: string[] = [], data = new Map<string, ReturnType<typeof trim>>();
  for (const [n, c] of cells) {
    const px = new Uint8ClampedArray(c.img.px);
    if (map.size) for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const to = map.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
      if (to) { px[i] = to[0]; px[i + 1] = to[1]; px[i + 2] = to[2]; }
    }
    names.push(n);
    data.set(n, trim({ w: c.img.w, h: c.img.h, px }, c.feet[0], c.feet[1]));
  }
  const sh = new MinoSheet({ names, data });
  const f = data.get('hero_S_idle0');
  if (f) sh.markY = -f.ay - 8;
  if (female) sh.face = { chin: 25, crop: 15 };
  return sh;
}
