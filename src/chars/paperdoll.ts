// Postać gracza „paper doll”: wygląd (płeć, rasa, kolor skóry, fryzura, broda, kolory) + wymienne wyposażenie
// (miecz, tarcza, hełm, buty, łuk), 8 kierunków × 15 klatek (+ 4 klatki strzału z łuku), bez odbić lustrzanych
// (tarcza zawsze w lewej ręce). Źródło prawdy: docs/CHARACTER_SPEC.md, assets/art/sprites/items.json i *_anchors.json;
// wzorzec: tools/compose_preview.py.
//
// Warstwy składamy na CPU w gotowe klatki (FrameData → CharSheet), zamiast trzymać w grze kontener z wieloma
// sprite'ami: (1) system konturów zasłoniętych postaci (Xray) potrzebuje jednej tekstury na klatkę, (2) obrót
// odtwarza dokładnie Pillow (NEAREST, arytmetyka stałoprzecinkowa), więc obraz jest identyczny co do piksela ze wzorcem.
// Kolejność warstw i zasada „miecz zawsze przed tarczą” – drawOrder().
import type { CharFrames, FrameData } from './chargen';

export const DIRS8 = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
export type Dir8 = (typeof DIRS8)[number];
export type Gender = 'male' | 'female';
export type Race = 'human' | 'elf';
/** kolor skóry z paczki: „warm” – tony ciała człowieka, „fair” – tony ciała elfa */
export type Skin = 'warm' | 'fair' | 'dark';
import type { ClassSig } from './sig';
export type Sheet = 'anim' | 'shoot';
export type Slot = 'weapon' | 'shield' | 'helmet' | 'boots';
export type Equipment = Record<Slot, string | null>;
export const NO_EQUIPMENT: Equipment = { weapon: null, shield: null, helmet: null, boots: null };

export interface Appearance { gender: Gender; race: Race; skin: Skin; hair: string; hairColor: string; beard: string; beardColor: string; /** strój z ekwipunku (poziomy 0–3) */ dress?: Dress; /** znak klasy (src/chars/sig.ts) */ sig?: ClassSig }
/** zbroja, spodnie i rękawice z ekwipunku – nakładane kodem na ciało z paczki (poziom 0 = bez) */
export interface Dress { armor: number; legs: number; gloves: number }

/** obraz RGBA (piksele w kolejności wierszy) */
export interface Img { w: number; h: number; px: Uint8ClampedArray }

interface Point { x: number; y: number; angle: number }
export type ZOrder = 'front' | 'behind';
export interface AnchorFrame {
  index: number; anim: string; hand_r: Point; hand_l: Point; head: Point;
  z: { weapon?: ZOrder; shield?: ZOrder; bow?: ZOrder; arrow?: ZOrder };
}
export interface AnchorFile { direction: Dir8; frames: AnchorFrame[]; items: Record<string, { center_offset_from_hand_l?: [number, number] }> }

export interface ItemDef {
  id: string; slot: Slot; attach?: 'hand_r' | 'hand_l' | 'head'; rotate?: boolean; pivot?: [number, number];
  type?: 'full_frame_overlay' | 'bow'; two_handed?: boolean; disables?: Slot[]; ammo?: string; files: Record<Dir8, string>;
}
interface BodyDef { base: Record<Dir8, string>; anchors: Record<Dir8, string>; shoot: { base: Record<Dir8, string>; anchors: Record<Dir8, string> } }
export interface AppearanceDef {
  races: Race[]; genders: Gender[]; hair_styles: Record<Gender, string[]>; beard_styles: Record<Gender, string[]>;
  beard_races: Race[]; colors: string[]; palettes: string;
  defaults: Record<Gender, { race: Race; hair: string; hair_color: string; beard: string; beard_color?: string }>;
  files: { body: string; elf_ears: string; hair_back: string; hair_front: string; beard: string };
}
export interface Registry {
  cell: [number, number]; feet_anchor: [number, number]; directions: Dir8[]; items: ItemDef[];
  body: BodyDef; body_female: BodyDef; appearance: AppearanceDef;
  animations: Record<'idle' | 'walk' | 'attack' | 'sit' | 'power_strike' | 'death' | 'shoot', { frames: number[]; fps: number; loop: boolean; then?: string }>;
}
export interface Palettes { base: string[]; palettes: Record<string, string[]> }

/** wszystko, czego potrzeba do składania: rejestr, palety, punkty zaczepienia (pliki → dane) i obrazy (pliki → piksele) */
export interface DollAssets {
  reg: Registry; pal: Palettes; anchors: Record<string, AnchorFile>; images: Record<string, Img>;
  /** przygotowane warstwy (podmieniona paleta / skóra), klucz: plik|wariant */
  cache?: Map<string, Img>;
}

export const CELL_W = 42, CELL_H = 63, FEET: [number, number] = [21, 62];
/** płótno klatki jak we wzorcu: 82×93, komórka 42×63 przesunięta o (20, 20) – miejsce na wystający miecz */
export const CANVAS_W = 82, CANVAS_H = 93, PAD = 20;
const DEATH_FRAME = 14;
/** kolor cięciwy (docs/CHARACTER_SPEC.md) */
const STRING_RGB = [0xe6, 0xe1, 0xd2];
/** cięciwa luźna (łuk w ręce, poza strzałem) – ciemniejsza, żeby nie rysowała jasnej kreski przez postać */
const STRING_REST = [0x8c, 0x80, 0x6c];
/** tony skóry w ciałach z paczki (jasny → ciemny): człowiek i elf; ten sam indeks = to samo miejsce cieniowania */
export const SKIN_TONES: Record<Skin, string[]> = { warm: ['#eeb779', '#da945c', '#ba895b'], fair: ['#f6d4aa', '#e2b284', '#c89a72'], dark: ['#7a4a2c', '#5c3620', '#432616'] };
export const SKINS: Skin[] = ['warm', 'fair', 'dark'];
export const raceSkin = (r: Race): Skin => (r === 'elf' ? 'fair' : 'warm');

// ------------------------------------------------------------------ wygląd
/** poprawny wygląd wg items.json → appearance: broda tylko dla człowieka-mężczyzny, nieznane wartości → domyślne */
export function normalizeAppearance(AP: AppearanceDef, a: Partial<Appearance>): Appearance {
  const gender: Gender = a.gender === 'female' ? 'female' : 'male';
  const d = AP.defaults[gender];
  const race: Race = a.race && AP.races.includes(a.race) ? a.race : d.race;
  const color = (c: string | undefined, def: string) => (c && (AP.colors.includes(c) || c in EXTRA_COLORS) ? c : def);
  const hair = a.hair && validHair(AP, gender, a.hair) ? a.hair : d.hair;
  const hairColor = color(a.hairColor, d.hair_color);
  const beardOk = gender === 'male' && AP.beard_races.includes(race);
  const beard = beardOk && a.beard && AP.beard_styles[gender].includes(a.beard) ? a.beard : 'none';
  return { gender, race, skin: a.skin && SKINS.includes(a.skin) ? a.skin : raceSkin(race), hair, hairColor, beard, beardColor: color(a.beardColor, hairColor) };
}

const fill = (t: string, a: Appearance, d: Dir8, sheet: Sheet) =>
  t.replace('{race}', a.race).replace('{gender}', a.gender).replace('{dir}', d).replace('{sheet}', sheet).replace('{hair}', hairBase(a.hair) ?? '').replace('{beard}', a.beard);

// ------------------------------------------------------------------ fryzury pochodne i dodatkowe kolory
// Paczka ma 4 fryzury na płeć i 6 kolorów. Pozostałe fryzury to przekształcenia warstw bazowych (kod, przy składaniu):
// „<baza>:<odmiana>” albo „bald” (bez warstw włosów); kolory – palety liczone z barwy środkowego tonu.
export const HAIR_MODS = ['curly', 'spiky', 'mohawk', 'undercut', 'fringe', 'swept', 'crop'] as const;
export type HairMod = (typeof HAIR_MODS)[number];
export const hairBase = (style: string): string | null => (style === 'bald' ? null : style.split(':')[0]);
export const hairMod = (style: string): HairMod | null => (style.includes(':') ? (style.split(':')[1] as HairMod) : null);
export function validHair(AP: AppearanceDef, g: Gender, style: string): boolean {
  if (style === 'bald') return true;
  const b = hairBase(style)!, m = hairMod(style);
  return AP.hair_styles[g].includes(b) && (!m || (HAIR_MODS as readonly string[]).includes(m));
}
/** dodatkowe kolory włosów i brody: id → środkowy ton (paleta 6 tonów jak w palettes.json: 5 od ciemnego + kontur) */
export const EXTRA_COLORS: Record<string, string> = {
  auburn: '#8a3a22', chestnut: '#7a4a2a', copper: '#c06a30', strawberry: '#e0905a', golden: '#e8b440', honey: '#c8903a',
  ash: '#b8ae96', sandy: '#c8a878', darkbrown: '#5a3624', chocolate: '#4a2c1e', mahogany: '#6a2a22', raven: '#2a3044',
  silver: '#c0c4cc', white: '#ecece8', ginger: '#d86a28', crimson: '#a8202a', burgundy: '#6a1a2c', violet: '#7a4ab0',
  plum: '#5a2a5a', blue: '#3a5aa8', teal: '#2a8a8a', emerald: '#2a8a4a', pink: '#e07aa8', lilac: '#b49ad8',
};
const toHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** paleta z barwy: tony [ciemny, ciemniejszy, środek, jaśniejszy, jasny, kontur] (mnożniki jasności jak w palecie brązu) */
export function paletteFrom(mid: string): string[] {
  const r = parseInt(mid.slice(1, 3), 16), g = parseInt(mid.slice(3, 5), 16), b = parseInt(mid.slice(5, 7), 16);
  const k = (f: number, lift = 0) => toHex(r * f + lift, g * f + lift, b * f + lift);
  return [k(0.58), k(0.8), k(1), k(1.1, 6), k(1.22, 16), k(0.32)];
}
/** dopisuje palety dodatkowych kolorów (po wczytaniu palettes.json) */
export function extendPalettes(pal: Palettes) { for (const [id, mid] of Object.entries(EXTRA_COLORS)) pal.palettes[id] ??= paletteFrom(mid); }

/** fryzura pochodna: przekształcenie paska warstwy (back / front) wg odmiany; ref – warstwa przednia (kształt czubka głowy) */
export function modHair(img: Img, front: Img, mod: HairMod, part: 'back' | 'front', base: string[], dir: Dir8 = 'S'): Img {
  const W = img.w, H = img.h, n = Math.round(W / CELL_W);
  const B = base.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const px = new Uint8ClampedArray(img.px);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && px[(y * W + x) * 4 + 3] > 0;
  const set = (x: number, y: number, k: number) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; px[o] = B[k][0]; px[o + 1] = B[k][1]; px[o + 2] = B[k][2]; px[o + 3] = 255; };
  const clear = (x: number, y: number) => { px[(y * W + x) * 4 + 3] = 0; };
  for (let f = 0; f < n; f++) {
    const X0 = f * CELL_W, X1 = X0 + CELL_W;
    // obrys czubka głowy z warstwy przedniej tej klatki
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) if (front.px[(y * W + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) continue;
    const cx = Math.round((x0 + x1) / 2), hw = (x1 - x0) / 2;
    if (mod === 'crop') { if (part === 'back') for (let y = y1 + 3; y < H; y++) for (let x = X0; x < X1; x++) clear(x, y); }
    else if (mod === 'mohawk') {
      // grzebień od czoła do karku: z przodu i z tyłu (S, N) pionowy pas na środku, z boku (E, W) pas wzdłuż czubka
      // głowy, na skos (SE, NE, SW, NW) – krótszy pas na czubku; z przodu podniesiony o 2 px
      const side = dir === 'E' || dir === 'W', diag = dir.length === 2;
      // pas sięga do czaszki (włosy krótkie bywają wyżej niż głowa – sam wierzch wisiałby w powietrzu)
      const band = y0 + Math.max(4, Math.round((y1 - y0) * 0.5));
      const keep = (x: number, y: number) => (side ? y <= band : diag ? y <= band && Math.abs(x - cx) <= 6 : Math.abs(x - cx) <= 3);
      if (part === 'front') {
        for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) if (on(x, y) && !keep(x, y)) clear(x, y);
        // grzebień 2 px nad najwyższym pikselem włosów w każdej kolumnie pasa
        const a = side ? x0 + 2 : diag ? cx - 5 : cx - 2, b = side ? x1 - 2 : diag ? cx + 5 : cx + 2;
        for (let x = a; x <= b; x++) {
          let top = -1;
          for (let y = 0; y < H; y++) if (on(x, y)) { top = y; break; }
          if (top >= 0) { set(x, top - 1, 3); set(x, top - 2, 4); }
        }
      } else {
        // tył (długie włosy): wąski kosmyk na środku warstwy
        let bx0 = 1e9, bx1 = -1;
        for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) if (on(x, y)) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); }
        const bc = Math.round((bx0 + bx1) / 2);
        for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) if (on(x, y) && Math.abs(x - bc) > 3) clear(x, y);
      }
    } else if (mod === 'undercut') {
      // boki podgolone: poniżej połowy wysokości czapki włosów zostaje tylko środek
      const yc = y0 + Math.round((y1 - y0) * 0.5);
      for (let y = yc; y < H; y++) for (let x = X0; x < X1; x++) if (on(x, y) && Math.abs(x - cx) > hw * 0.45) clear(x, y);
    } else if (mod === 'spiky' && part === 'front') {
      // kolce na czubku: co 3 kolumny 2–4 px w górę
      for (let x = x0 + 1; x <= x1 - 1; x++) {
        if ((x - x0) % 3) continue;
        let top = -1;
        for (let y = 0; y < H; y++) if (on(x, y)) { top = y; break; }
        if (top < 0) continue;
        const hgt = 2 + ((x * 7) % 3);
        for (let k = 1; k <= hgt; k++) set(x, top - k, k === hgt ? 4 : 3);
      }
    } else if (mod === 'fringe' && part === 'front') {
      // dłuższa grzywka: dolny brzeg środka czapki 2 px niżej
      for (let x = Math.round(cx - hw * 0.6); x <= Math.round(cx + hw * 0.6); x++) {
        let bot = -1;
        for (let y = H - 1; y >= 0; y--) if (on(x, y)) { bot = y; break; }
        if (bot < 0) continue;
        set(x, bot + 1, 1); if ((x & 1) === 0) set(x, bot + 2, 0);
      }
    } else if (mod === 'swept' && part === 'front') {
      // zaczesane na bok: środek czapki przesunięty o 2 px, dolny brzeg po stronie zaczesania krótszy (oczy odsłonięte)
      const yc = y0 + Math.round((y1 - y0) * 0.45);
      for (let y = y1 - 3; y <= y1; y++) for (let x = cx - 1; x < X1; x++) if (on(x, y)) clear(x, y);
      for (let y = yc; y <= y1 - 4; y++) {
        const row = new Uint8ClampedArray(px.subarray((y * W + X0) * 4, (y * W + X1) * 4));
        for (let x = X0; x < X1; x++) clear(x, y);
        for (let x = X0; x < X1 - 2; x++) { const o = (x - X0) * 4; if (row[o + 3]) { const t = (y * W + x + 2) * 4; px[t] = row[o]; px[t + 1] = row[o + 1]; px[t + 2] = row[o + 2]; px[t + 3] = row[o + 3]; } }
      }
    } else if (mod === 'curly') {
      // loki: włosy szersze o 1 px, faktura ciemnych i jasnych pierścieni
      const add: [number, number][] = [];
      for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1))) add.push([x, y]);
      for (const [x, y] of add) set(x, y, 1);
      for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) if (on(x, y)) { if ((x * 3 + y * 5) % 7 === 0) set(x, y, 0); else if ((x + 2 * y) % 7 === 3) set(x, y, 4); }
    }
    // kontur (ton 5) na nowym brzegu włosów
    if (mod !== 'crop') {
      const edge: [number, number][] = [];
      for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) if (on(x, y) && (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1))) edge.push([x, y]);
      if (mod === 'curly' || mod === 'spiky' || mod === 'mohawk') for (const [x, y] of edge) set(x, y, 5);
    }
  }
  return { w: W, h: H, px };
}

/** pliki warstw wyglądu dla kierunku i arkusza (ścieżki względem assets/art/sprites/) */
export function appearanceFiles(AP: AppearanceDef, a: Appearance, d: Dir8, sheet: Sheet) {
  const F = AP.files;
  return {
    body: fill(F.body, a, d, sheet),
    /** ciało elfa tej samej płci – maska skóry przy zmianie koloru skóry człowieka */
    elfBody: fill(F.body, { ...a, race: 'elf' }, d, sheet),
    hairBack: hairBase(a.hair) ? fill(F.hair_back, a, d, sheet) : null,
    hairFront: hairBase(a.hair) ? fill(F.hair_front, a, d, sheet) : null,
    beard: a.beard !== 'none' ? fill(F.beard, a, d, sheet) : null,
    ears: a.race === 'elf' ? fill(F.elf_ears, a, d, sheet) : null,
  };
}

// ------------------------------------------------------------------ kolory
const hex = (s: string) => (parseInt(s.slice(1, 3), 16) << 16) | (parseInt(s.slice(3, 5), 16) << 8) | parseInt(s.slice(5, 7), 16);
const rgbAt = (px: Uint8ClampedArray, o: number) => (px[o] << 16) | (px[o + 1] << 8) | px[o + 2];
const setRgb = (px: Uint8ClampedArray, o: number, c: number) => { px[o] = c >> 16; px[o + 1] = (c >> 8) & 255; px[o + 2] = c & 255; };

/** zamiana palety włosów/brody: piksel w kolorze base[k] → palettes[kolor][k], alfa bez zmian (dokładne RGB) */
export function recolor(img: Img, pal: Palettes, color: string): Img {
  const to = pal.palettes[color];
  if (!to) return img;
  const map = new Map(pal.base.map((b, k) => [hex(b), hex(to[k])]));
  const px = new Uint8ClampedArray(img.px);
  for (let o = 0; o < px.length; o += 4) {
    if (!px[o + 3]) continue;
    const m = map.get(rgbAt(px, o));
    if (m !== undefined) setRgb(px, o, m);
  }
  return { w: img.w, h: img.h, px };
}

/** kolor skóry inny niż domyślny dla rasy: tony skóry zamienione na tony drugiej rasy. Miejsca skóry wyznacza ciało elfa
 *  (w ciele człowieka ten sam odcień ma też płócienna koszula, więc nie wystarczy sama zamiana kolorów). */
export function reskin(body: Img, elfBody: Img, race: Race, skin: Skin): Img {
  if (skin === raceSkin(race)) return body;
  const from = SKIN_TONES[raceSkin(race)].map(hex), to = SKIN_TONES[skin].map(hex), fair = SKIN_TONES.fair.map(hex);
  const px = new Uint8ClampedArray(body.px);
  for (let o = 0; o < px.length; o += 4) {
    if (!px[o + 3] || !elfBody.px[o + 3] || !fair.includes(rgbAt(elfBody.px, o))) continue;
    const k = from.indexOf(rgbAt(px, o));
    if (k >= 0) setRgb(px, o, to[k]);
  }
  return { w: body.w, h: body.h, px };
}

// ------------------------------------------------------------------ kierunek
/** wektor na ekranie (dx w prawo, dy w dół) → jeden z 8 kierunków, sektory po 45°, S = w dół ekranu */
export function dirFromVector(dx: number, dy: number): Dir8 {
  const oct = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;   // 0 = E, 2 = S (zgodnie z ruchem wskazówek)
  return (['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const)[oct];
}

// ------------------------------------------------------------------ kolejność rysowania
export type Layer = 'hair_back' | 'shield' | 'weapon' | 'bow' | 'body' | 'boots' | 'beard' | 'hair_front' | 'ears' | 'helmet' | 'weapon_clip';

/** id przedmiotu z poziomem: „sword_short#3” (wygląd przedmiotu zależy od poziomu – tintItem) */
const itemOf = (reg: Registry, id: string | null) => (id ? reg.items.find((i) => i.id === id.split('#')[0]) ?? null : null);
/** poziom z id (bez „#” – 0: rysunek z paczki bez zmian) */
const tierOf = (id: string | null) => (id && id.includes('#') ? Number(id.split('#')[1]) || 0 : 0);

// ------------------------------------------------------------------ wygląd z ekwipunku (kod; paczka ma 1 przedmiot na rodzaj)
type Ramp = number[][];
const ramp = (...h: string[]): Ramp => h.map((x) => [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)]);
const R = {
  leather: ramp('#3a2010', '#5a3418', '#7a4a24', '#9a6434', '#b88050'),
  darkLeather: ramp('#24140a', '#3a2414', '#56361e', '#704a2a', '#8a5e36'),
  travel: ramp('#1e2430', '#2e3a4c', '#465a70', '#64809a', '#8aa4bc'),
  chain: ramp('#2a2e36', '#4a505c', '#70788a', '#98a0b0', '#c4cad4'),
  steel: ramp('#262c3a', '#465068', '#7a88a4', '#b8c4d8', '#eef2fa'),
  plate: ramp('#22283a', '#3c465e', '#5e6c88', '#8896b2', '#b4c0d6'),
  gold: ramp('#4a3010', '#7a5418', '#b08428', '#e0b848', '#fff0a8'),
  darkWood: ramp('#2a1608', '#4a2a14', '#6a4020', '#8a5a30', '#a87848'),
  redWood: ramp('#2a0c0c', '#4a1414', '#6e1e1a', '#902c22', '#b04030'),
  silverWood: ramp('#3a4038', '#5e6a5c', '#8a9a86', '#b8c8b0', '#e4f0dc'),
  glove: ramp('#22120a', '#3a2214', '#56341e', '#6e4628', '#865834'),
};
const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;
const sat = (r: number, g: number, b: number) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
/** przemalowanie pikseli spełniających warunek na rampę wg jasności (rozciągniętej do zakresu tych pikseli); kontury zostają */
function retint(px: Uint8ClampedArray, pick: (r: number, g: number, b: number) => boolean, to: Ramp, idx?: Uint8Array) {
  let lo = 255, hi = 0;
  for (let o = 0; o < px.length; o += 4) {
    if (!px[o + 3] || (idx && !idx[o >> 2])) continue;
    const r = px[o], g = px[o + 1], b = px[o + 2], l = lum(r, g, b);
    if (l < 34 || !pick(r, g, b)) continue;
    lo = Math.min(lo, l); hi = Math.max(hi, l);
  }
  if (hi < lo) return;
  for (let o = 0; o < px.length; o += 4) {
    if (!px[o + 3] || (idx && !idx[o >> 2])) continue;
    const r = px[o], g = px[o + 1], b = px[o + 2], l = lum(r, g, b);
    if (l < 34 || !pick(r, g, b)) continue;
    const k = Math.round(((l - lo) / Math.max(1, hi - lo)) * (to.length - 1));
    px[o] = to[k][0]; px[o + 1] = to[k][1]; px[o + 2] = to[k][2];
  }
}
const metal = (r: number, g: number, b: number) => sat(r, g, b) < 0.2;
const warm = (r: number, g: number, b: number) => sat(r, g, b) >= 0.2 && r >= b;
/** przedmiot z paczki w wersji poziomu: miecz (stal, złoto), tarcza, hełm (skórzany kaptur, żelazny, złoty), buty, łuk */
export function tintItem(img: Img, slot: string, tier: number): Img {
  const px = new Uint8ClampedArray(img.px);
  if (slot === 'weapon') { if (tier === 2) retint(px, metal, R.steel); else if (tier >= 3) retint(px, metal, R.gold); }
  else if (slot === 'shield') {
    if (tier === 2) { retint(px, warm, R.darkWood); retint(px, metal, R.steel); }
    else if (tier >= 3) { retint(px, warm, R.redWood); retint(px, metal, R.gold); }
  } else if (slot === 'helmet') { if (tier === 1) retint(px, () => true, R.leather); else if (tier >= 3) retint(px, metal, R.gold); }
  else if (slot === 'boots') { if (tier >= 2) retint(px, () => true, R.travel); }
  else if (slot === 'bow') { if (tier === 2) retint(px, warm, R.darkWood); else if (tier >= 3) retint(px, warm, R.silverWood); }
  return { w: img.w, h: img.h, px };
}

const HEX = (h: string) => (parseInt(h.slice(1, 3), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(5, 7), 16);
/** kolory ciała z paczki: koszula (5 odcieni) i spodnie (15) – nad nimi łysa głowa; kolory spodni wysoko w klatce to kępka włosów na karku */
const SHIRT = new Set(['#4c2c23', '#795846', '#a98265', '#e8c79e', '#eed2ab'].map(HEX));
const PANTS = new Set(['#733a26', '#623222', '#854529', '#ad5d2e', '#381a14', '#482119', '#974f2a', '#351310', '#b9622f', '#a5532a', '#5e2318', '#7e3720', '#863e23', '#4a1a14', '#712f1d'].map(HEX));
const SKIN_ALL = new Set([...SKIN_TONES.warm, ...SKIN_TONES.fair].map(HEX));
const NAPE_Y = 30;           // kolory spodni powyżej tego wiersza klatki to włosy na karku (nie spodnie)
const ARMOR_RAMP = [null, R.leather, R.chain, R.plate], LEGS_RAMP = [null, R.darkLeather, R.chain, R.plate];

/** ciało z ekwipunkiem: koszula → zbroja (skórzana, kolczuga, płytowa), spodnie → spodnie zbroi, dłonie → rękawice; kępka na karku –
 *  kolor włosów albo skóra (łysa głowa). Klatki z paska anim/shoot, dłonie z punktów zaczepienia (hand_r, hand_l). */
export function dressBody(img: Img, frames: AnchorFrame[], look: Appearance, pal: Palettes): Img {
  const W = img.w, H = img.h, px = new Uint8ClampedArray(img.px), n = Math.round(W / CELL_W);
  const D = look.dress ?? { armor: 0, legs: 0, gloves: 0 };
  const shirt = new Uint8Array(W * H), pants = new Uint8Array(W * H), nape = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    if (!px[o + 3]) continue;
    const c = (px[o] << 16) | (px[o + 1] << 8) | px[o + 2], fi = Math.floor(x / CELL_W);
    if (SHIRT.has(c)) shirt[y * W + x] = 1;
    else if (PANTS.has(c)) (y < NAPE_Y && fi !== DEATH_FRAME ? nape : pants)[y * W + x] = 1;
  }
  if (ARMOR_RAMP[D.armor]) retint(px, () => true, ARMOR_RAMP[D.armor]!, shirt);
  if (LEGS_RAMP[D.legs]) retint(px, () => true, LEGS_RAMP[D.legs]!, pants);
  // kolczuga: drobne oczka (co drugi piksel ton ciemniej)
  for (const [lvl, mask] of [[D.armor, shirt], [D.legs, pants]] as const) if (lvl === 2) {
    for (let k = 0; k < mask.length; k++) if (mask[k] && ((k % W) + Math.floor(k / W)) % 2 === 0) { const o = k * 4; px[o] = px[o] * 0.78; px[o + 1] = px[o + 1] * 0.78; px[o + 2] = px[o + 2] * 0.8; }
  }
  // płytowa: złoty brzeg na górnym wierszu zbroi w każdej kolumnie
  if (D.armor >= 3) for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (shirt[y * W + x]) { const o = (y * W + x) * 4; px[o] = 0xe0; px[o + 1] = 0xb8; px[o + 2] = 0x48; break; }
  // kark: łysa – skóra, inna fryzura – kolor włosów (zamiana palety wg jasności)
  const bald = look.hair === 'bald';
  const hp = (pal.palettes[look.hairColor] ?? pal.palettes.brown).map(HEX);
  for (let k = 0; k < nape.length; k++) if (nape[k]) {
    const o = k * 4, l = lum(px[o], px[o + 1], px[o + 2]);
    const c = bald ? (l < 70 ? HEX('#ba895b') : HEX('#da945c')) : hp[l < 50 ? 5 : l < 75 ? 0 : l < 105 ? 1 : l < 135 ? 2 : 3];
    px[o] = c >> 16; px[o + 1] = (c >> 8) & 255; px[o + 2] = c & 255;
  }
  // rękawice: skóra w promieniu 3 px od dłoni
  if (D.gloves > 0) for (let fi = 0; fi < n && fi < frames.length; fi++) {
    for (const hnd of [frames[fi].hand_r, frames[fi].hand_l]) {
      for (let y = Math.max(0, hnd.y - 3); y <= Math.min(H - 1, hnd.y + 3); y++) for (let x = fi * CELL_W + hnd.x - 3; x <= fi * CELL_W + hnd.x + 3; x++) {
        if (x < fi * CELL_W || x >= (fi + 1) * CELL_W) continue;
        const o = (y * W + x) * 4;
        if (!px[o + 3]) continue;
        const c = (px[o] << 16) | (px[o + 1] << 8) | px[o + 2];
        if (!SKIN_ALL.has(c)) continue;
        const l = lum(px[o], px[o + 1], px[o + 2]), g = R.glove[l > 170 ? 3 : l > 140 ? 2 : 1];
        px[o] = g[0]; px[o + 1] = g[1]; px[o + 2] = g[2];
      }
    }
  }
  return { w: W, h: H, px };
}
const isBow = (it: ItemDef | null) => it?.type === 'bow';

/** łuk jest dwuręczny – wyłącza tarczę (items.json: disables) */
export function effectiveEquipment(reg: Registry, eq: Equipment): Equipment {
  const out = { ...eq };
  for (const s of itemOf(reg, eq.weapon)?.disables ?? []) out[s] = null;
  return out;
}

/** kolejność warstw w klatce (docs/CHARACTER_SPEC.md): włosy(tył) → tarcza(za) → miecz(za) → ciało → buty → broda →
 *  włosy(przód) → uszy → hełm → tarcza(przed) → miecz(przed) → [miecz przycięty do tarczy, gdy miecz za ciałem,
 *  a tarcza przed nim]. Łuk: w arkuszu strzału wg z.bow, w pozostałych klatkach jak tarcza (w lewej ręce). */
export function drawOrder(
  f: Pick<AnchorFrame, 'index' | 'z'>, eq: Equipment,
  look: { beard?: boolean; ears?: boolean; bow?: boolean; shoot?: boolean; back?: boolean } = {},
): Layer[] {
  const out: Layer[] = ['hair_back'];
  const bow = !!look.bow && !!eq.weapon;
  const zw = f.z.weapon ?? 'front', zs = f.z.shield ?? 'front';
  // poza strzałem łuk w lewej ręce, przed albo za ciałem jak tarcza
  const zb = look.shoot ? f.z.bow ?? 'front' : zs;
  const sword = !!eq.weapon && !bow, shield = !!eq.shield && !bow;
  if (shield && zs === 'behind') out.push('shield');
  if (sword && zw === 'behind') out.push('weapon');
  if (bow && zb === 'behind') out.push('bow');
  out.push('body');
  if (eq.boots && !look.shoot) out.push('boots');
  if (look.beard) out.push('beard');
  out.push('hair_front');
  if (look.ears) out.push('ears');
  if (eq.helmet && f.index !== DEATH_FRAME) out.push('helmet');
  if (shield && zs === 'front') out.push('shield');
  if (sword && zw === 'front') out.push('weapon');
  if (bow && zb === 'front') out.push('bow');
  if (sword && shield && zw === 'behind' && zs === 'front') out.push('weapon_clip');
  return out;
}

// ------------------------------------------------------------------ obrót jak w Pillow (Image.rotate, NEAREST, center)
const round15 = (x: number) => Number(x.toFixed(15));

/** Image.rotate(angle, resample=NEAREST, center=(cx, cy)) – ten sam rozmiar, przezroczyste tło */
export function pilRotate(src: Img, angle: number, cx: number, cy: number): Img {
  const { w, h } = src, out = new Uint8ClampedArray(w * h * 4);
  angle = ((angle % 360) + 360) % 360;
  const r = (-angle * Math.PI) / 180;
  const a = round15(Math.cos(r)), b = round15(Math.sin(r)), d = round15(-Math.sin(r)), e = round15(Math.cos(r));
  const c = a * -cx + b * -cy + cx, f = d * -cx + e * -cy + cy;
  const copy = (x: number, y: number, xi: number, yi: number) => {
    if (xi < 0 || yi < 0 || xi >= w || yi >= h) return;
    const s = (yi * w + xi) * 4, o = (y * w + x) * 4;
    out[o] = src.px[s]; out[o + 1] = src.px[s + 1]; out[o + 2] = src.px[s + 2]; out[o + 3] = src.px[s + 3];
  };
  if (b === 0 && d === 0) {
    // ImagingScaleAffine: kąty 0°/180°
    const coord = (v: number) => (v < 0 ? -1 : Math.trunc(v));
    for (let y = 0; y < h; y++) {
      const yi = coord(e * (y + 0.5) + f);
      for (let x = 0; x < w; x++) copy(x, y, coord(a * (x + 0.5) + c), yi);
    }
  } else {
    // affine_fixed: arytmetyka 16.16
    const FIX = (v: number) => Math.floor(v * 65536 + 0.5);
    const a0 = FIX(a), a1 = FIX(b), a3 = FIX(d), a4 = FIX(e);
    let a2 = FIX(c + a * 0.5 + b * 0.5), a5 = FIX(f + d * 0.5 + e * 0.5);
    for (let y = 0; y < h; y++) {
      let xx = a2, yy = a5;
      for (let x = 0; x < w; x++) {
        copy(x, y, Math.floor(xx / 65536), Math.floor(yy / 65536));
        xx += a0; yy += a3;
      }
      a2 += a1; a5 += a4;
    }
  }
  return { w, h, px: out };
}

// ------------------------------------------------------------------ składanie
const blank = (w: number, h: number): Img => ({ w, h, px: new Uint8ClampedArray(w * h * 4) });
/** SHIFTFORDIV255 z Pillow */
const div255 = (a: number) => ((a >> 8) + a) >> 8;

/** alpha_composite (Pillow, ImagingAlphaComposite) src na dst w (x, y); pełne piksele to zwykła kopia */
function blit(dst: Img, src: Img, x: number, y: number, sx = 0, sy = 0, sw = src.w, sh = src.h) {
  for (let j = 0; j < sh; j++) {
    const ty = y + j;
    if (ty < 0 || ty >= dst.h) continue;
    for (let i = 0; i < sw; i++) {
      const tx = x + i;
      if (tx < 0 || tx >= dst.w) continue;
      const s = ((sy + j) * src.w + sx + i) * 4;
      const sa = src.px[s + 3];
      if (!sa) continue;
      const o = (ty * dst.w + tx) * 4;
      const da = dst.px[o + 3];
      if (sa === 255 || !da) {
        dst.px[o] = src.px[s]; dst.px[o + 1] = src.px[s + 1]; dst.px[o + 2] = src.px[s + 2]; dst.px[o + 3] = sa;
        continue;
      }
      // półprzezroczysty piksel (np. zarost) na pikselu nieprzezroczystym – arytmetyka Pillow (PRECISION_BITS = 7)
      const outa = sa * 255 + da * (255 - sa);
      const coef1 = Math.floor((sa * 255 * 255 * 128) / outa), coef2 = 255 * 128 - coef1;
      for (let ch = 0; ch < 3; ch++) dst.px[o + ch] = div255(src.px[s + ch] * coef1 + dst.px[o + ch] * coef2 + (0x80 << 7)) >> 7;
      dst.px[o + 3] = div255(outa + 0x80);
    }
  }
}

/** sprite obracany wokół pivota (miecz, hełm, łuk, strzała): jak rot() we wzorcu – płótno 3×większe, obrót wokół środka */
function rotated(spr: Img, pv: [number, number], ang: number): { img: Img; c: number } {
  const W = Math.max(spr.w, spr.h) * 3, half = Math.floor(W / 2);
  const cv = blank(W, W);
  blit(cv, spr, half - pv[0], half - pv[1]);
  return { img: pilRotate(cv, -ang, half, half), c: half };
}

/** linia 1 px (Bresenham) – cięciwa */
function line(dst: Img, x0: number, y0: number, x1: number, y1: number, rgb: number[]) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (x0 >= 0 && y0 >= 0 && x0 < dst.w && y0 < dst.h) { const o = (y0 * dst.w + x0) * 4; dst.px[o] = rgb[0]; dst.px[o + 1] = rgb[1]; dst.px[o + 2] = rgb[2]; dst.px[o + 3] = 255; }
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/** punkt sprite'a (lx, ly) po obrocie o kąt ekranowy wokół pivota umieszczonego w (px, py) */
const rotPt = (lx: number, ly: number, pv: [number, number], ang: number, px: number, py: number): [number, number] => {
  const r = (ang * Math.PI) / 180, x = lx - pv[0], y = ly - pv[1];
  return [px + x * Math.cos(r) - y * Math.sin(r), py + x * Math.sin(r) + y * Math.cos(r)];
};

/** warstwa wyglądu po zmianach koloru (cache w A.cache) */
function prepared(A: DollAssets, file: string, variant: string, make: () => Img): Img {
  A.cache ??= new Map();
  const k = file + '|' + variant;
  let v = A.cache.get(k);
  if (!v) { v = make(); A.cache.set(k, v); }
  return v;
}

/** łuk + cięciwa + strzała w lewej ręce (docs/CHARACTER_SPEC.md, „Łuk i animacja strzału”) */
function drawBow(A: DollAssets, c: Img, bow: ItemDef, d: Dir8, f: AnchorFrame, shoot: boolean, bowImg?: Img) {
  const pv = bow.pivot ?? [3, 11];
  // poza strzałem łuk trzymany w lewej ręce za majdan, pionowo z lekkim pochyleniem, brzuścem w stronę patrzenia
  const back = Math.cos((f.hand_l.angle * Math.PI) / 180) < -0.01;
  const ang = shoot ? f.hand_l.angle : back ? 180 + 12 : -12;
  // w ręce łuk zwisa niżej (dłoń w górnej części majdanu), żeby górny koniec nie zasłaniał twarzy
  const gx = f.hand_l.x + PAD, gy = f.hand_l.y + PAD + (shoot ? 0 : 5);
  const { img, c: pc } = rotated(bowImg ?? A.images[bow.files[d]], pv, ang);
  blit(c, img, gx - pc, gy - pc);
  const t0 = rotPt(1, 0, pv, ang, gx, gy), t1 = rotPt(1, 22, pv, ang, gx, gy);
  const i = f.index;
  if (shoot && (i === 1 || i === 2)) {
    const hx = f.hand_r.x + PAD, hy = f.hand_r.y + PAD;
    line(c, t0[0], t0[1], hx, hy, STRING_RGB); line(c, t1[0], t1[1], hx, hy, STRING_RGB);
  } else line(c, t0[0], t0[1], t1[0], t1[1], shoot ? STRING_RGB : STRING_REST);
  if (shoot && i <= 2 && bow.ammo) {
    const r = (ang * Math.PI) / 180;
    const [nx, ny] = i === 0 ? [gx - 12 * Math.cos(r), gy - 12 * Math.sin(r)] : [f.hand_r.x + PAD, f.hand_r.y + PAD];
    const { img: ar, c: ac } = rotated(A.images[bow.ammo], [0, 1], ang);
    blit(c, ar, Math.round(nx) - ac, Math.round(ny) - ac);
  }
}

/** jedna klatka 82×93 (komórka 42×63 w (20, 20)), dokładnie jak frame() w tools/compose_preview.py;
 *  sheet = 'shoot' – klatka strzału z łuku (4 klatki, osobne arkusze) */
/** narzędzie w prawej ręce zamiast broni (siekiera przy ścinaniu): kąt null = kąt ręki z klatki; z: przed / za ciałem */
export interface HandTool { img: Img; pivot: [number, number]; angle: number | null; z: ZOrder | null }

export function composeFrame(A: DollAssets, look: Appearance, eq0: Equipment, d: Dir8, i: number, sheet: Sheet = 'anim', tool?: HandTool): Img {
  const reg = A.reg, B = look.gender === 'female' ? reg.body_female : reg.body;
  const shoot = sheet === 'shoot';
  const f = A.anchors[(shoot ? B.shoot.anchors : B.anchors)[d]].frames[i];
  const eq = effectiveEquipment(reg, eq0);
  const c = blank(CANVAS_W, CANVAS_H);
  const F = appearanceFiles(reg.appearance, look, d, sheet);
  const order = drawOrder(f, eq, { beard: !!F.beard, ears: !!F.ears, bow: isBow(itemOf(reg, eq.weapon)), shoot, back: d.startsWith('N') });
  // przesunięcie tarczy z pliku punktów zaczepienia mężczyzny (jak we wzorcu – wartości są wspólne dla obu płci)
  const baseAnchors = A.anchors[reg.body.anchors[d]];
  const layerAt = (img: Img, x: number, y: number) => { const l = blank(CANVAS_W, CANVAS_H); blit(l, img, x, y); return l; };
  /** obraz przedmiotu w wersji jego poziomu */
  const itemImg = (id: string, file: string, slot: string) => { const t = tierOf(id); return t === 0 || (t === 1 && slot !== 'helmet') ? A.images[file] : prepared(A, file, `tier${t}`, () => tintItem(A.images[file], slot, t)); };
  let weaponL: Img | null = null, shieldL: Img | null = null;
  const weapon = itemOf(reg, eq.weapon), shield = itemOf(reg, eq.shield), helmet = itemOf(reg, eq.helmet), boots = itemOf(reg, eq.boots);
  if (tool) {
    const { img, c: pc } = rotated(tool.img, tool.pivot, tool.angle ?? f.hand_r.angle);
    weaponL = layerAt(img, f.hand_r.x + PAD - pc, f.hand_r.y + PAD - pc);
  } else if (weapon && !isBow(weapon)) {
    const { img, c: pc } = rotated(itemImg(eq.weapon!, weapon.files[d], 'weapon'), weapon.pivot ?? [0, 0], f.hand_r.angle);
    weaponL = layerAt(img, f.hand_r.x + PAD - pc, f.hand_r.y + PAD - pc);
  }
  if (shield) {
    const file = shield.files[d], s = itemImg(eq.shield!, file, 'shield');
    const off = baseAnchors.items[file]?.center_offset_from_hand_l ?? [0, 0];
    shieldL = layerAt(s, f.hand_l.x + PAD + off[0] - Math.floor(s.w / 2), f.hand_l.y + PAD + off[1] - Math.floor(s.h / 2));
  }
  const cell = (img: Img) => blit(c, img, PAD, PAD, CELL_W * i, 0, CELL_W, CELL_H);
  const hairImg = (file: string, color: string) => prepared(A, file, color, () => recolor(A.images[file], A.pal, color));
  // fryzura pochodna: przekształcona warstwa (kształt z warstwy przedniej), potem zamiana palety
  const mod = hairMod(look.hair);
  const hairLayer = (file: string | null, part: 'back' | 'front') => !file ? null : !mod ? hairImg(file, look.hairColor)
    : prepared(A, file, `${look.hairColor}|${mod}`, () => recolor(modHair(A.images[file], A.images[F.hairFront!], mod, part, A.pal.base, d), A.pal, look.hairColor));
  // narzędzie z wymuszoną kolejnością: „za” – zaraz po tylnych włosach, „przed” – na końcu
  const toolZ: ZOrder | null = tool ? (tool.z ?? f.z.weapon ?? 'front') : null;   // bez wymuszenia – jak broń w tej klatce
  for (const L of order) {
    if (L === 'weapon' && toolZ) continue;
    if (L === 'hair_back') { const hb = hairLayer(F.hairBack, 'back'); if (hb) cell(hb); if (toolZ === 'behind' && weaponL) blit(c, weaponL, 0, 0); }
    else if (L === 'shield' && shieldL) blit(c, shieldL, 0, 0);
    else if (L === 'weapon' && weaponL) blit(c, weaponL, 0, 0);
    else if (L === 'bow' && weapon) drawBow(A, c, weapon, d, f, shoot, itemImg(eq.weapon!, weapon.files[d], 'bow'));
    else if (L === 'body') {
      const D = look.dress, frames = A.anchors[(shoot ? B.shoot.anchors : B.anchors)[d]].frames;
      const key = `${look.skin}|${look.hair === 'bald' ? 'bald' : look.hairColor}|${D ? `${D.armor}${D.legs}${D.gloves}` : '000'}|${look.gender}`;
      // znak klasy: tył pod ciałem, przód nad ciałem (i butami – długie szaty)
      const sb = look.sig?.strip(d, sheet, 'back'); if (sb) cell(sb);
      cell(prepared(A, F.body, key, () => reskin(dressBody(A.images[F.body], frames, look, A.pal), A.images[F.elfBody], look.race, look.skin)));
      if (!order.includes('boots')) { const sf = look.sig?.strip(d, sheet, 'front'); if (sf) cell(sf); }
    } else if (L === 'boots' && boots) {
      cell(itemImg(eq.boots!, boots.files[d], 'boots'));
      const sf = look.sig?.strip(d, sheet, 'front'); if (sf) cell(sf);
    }
    else if (L === 'beard' && F.beard) cell(hairImg(F.beard, look.beardColor));
    else if (L === 'hair_front') { const hf = hairLayer(F.hairFront, 'front'); if (hf) cell(hf); }
    else if (L === 'ears' && F.ears) cell(prepared(A, F.ears, look.skin, () => reskin(A.images[F.ears!], A.images[F.ears!], 'elf', look.skin)));
    else if (L === 'helmet' && helmet) {
      const { img, c: pc } = rotated(itemImg(eq.helmet!, helmet.files[d], 'helmet'), helmet.pivot ?? [0, 0], f.head.angle);
      blit(c, img, f.head.x + PAD - pc, f.head.y + PAD - pc);
    } else if (L === 'weapon_clip' && weaponL && shieldL) {
      // miecz przycięty do pikseli tarczy: nad tarczą, ale nadal za ciałem
      const clip = blank(CANVAS_W, CANVAS_H);
      for (let k = 3; k < clip.px.length; k += 4) {
        const al = Math.round((weaponL.px[k] * shieldL.px[k]) / 255);
        if (al) { clip.px[k - 3] = weaponL.px[k - 3]; clip.px[k - 2] = weaponL.px[k - 2]; clip.px[k - 1] = weaponL.px[k - 1]; clip.px[k] = al; }
      }
      blit(c, clip, 0, 0);
    }
  }
  if (toolZ === 'front' && weaponL) blit(c, weaponL, 0, 0);
  return c;
}

// ------------------------------------------------------------------ akcje bohatera z paczki bohater_plywanie_scinanie
export interface HeroActionsMeta {
  swim: { waterline_y: number; sink_px: number; under_px: number; water_rgb: number[]; under_alpha: number[]; mirror_dir: Record<string, Dir8>;
    idle: { overlay_frames: number[]; body_frames: number[]; bob: number[]; mirror: boolean[] };
    stroke: { overlay_frames: number[]; body_frames: number[]; bob: number[]; mirror: boolean[] } };
  chop: { axe: { pivot: [number, number] }; facing_deg: Record<string, number>; frames: { body: number; axe_offset: number | null; chips: number | null }[] };
}
export interface HeroActionImages { back: Record<string, Img>; front: Record<string, Img>; chips: Record<string, Img>; axe: Img }

const flipX = (img: Img): Img => {
  const o = blank(img.w, img.h);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const s = (y * img.w + x) * 4, t = (y * img.w + (img.w - 1 - x)) * 4;
    o.px[t] = img.px[s]; o.px[t + 1] = img.px[s + 1]; o.px[t + 2] = img.px[s + 2]; o.px[t + 3] = img.px[s + 3];
  }
  return o;
};
const shifted = (img: Img, dx: number, dy: number): Img => { const o = blank(img.w, img.h); blit(o, img, dx, dy); return o; };

/** zanurzenie: postać niżej o sink + bob, pod linią wody niewidoczna (oprócz under_px wierszy zabarwionych wodą) */
function sinkInto(img: Img, S: HeroActionsMeta['swim'], bob: number): Img {
  const o = shifted(img, 0, S.sink_px + bob), W = S.waterline_y;
  for (let y = W; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    const k = (y * o.w + x) * 4;
    if (!o.px[k + 3]) continue;
    const r = y - W;
    if (r < S.under_px) {
      const m = 0.55 + 0.1 * r;
      for (let ch = 0; ch < 3; ch++) o.px[k + ch] = Math.round(o.px[k + ch] * (1 - m) + S.water_rgb[ch] * m);
      o.px[k + 3] = S.under_alpha[r] ?? 60;
    } else o.px[k + 3] = 0;
  }
  return o;
}

/** klatka nakładki z paska (komórki 82×93) */
const stripFrame = (strip: Img, k: number): Img => { const o = blank(CANVAS_W, CANVAS_H); blit(o, strip, 0, 0, k * CANVAS_W, 0, CANVAS_W, CANVAS_H); return o; };

/** pływanie (hero_<DIR>_swimidle0..3, hero_<DIR>_swim0..7) i ścinanie (hero_<DIR>_chop0..6) – kotwica w stopach */
export function buildActionFrames(A: DollAssets, look: Appearance, eq: Equipment, M: HeroActionsMeta, I: HeroActionImages, prefix = 'hero'): Map<string, FrameData> {
  const out = new Map<string, FrameData>();
  const bare: Equipment = { weapon: null, shield: null, helmet: eq.helmet, boots: eq.boots };
  const S = M.swim;
  for (const d of DIRS8) {
    const cache = new Map<string, Img>();
    const body = (dd: Dir8, i: number) => { const k = dd + i; let im = cache.get(k); if (!im) { im = composeFrame(A, look, bare, dd, i); cache.set(k, im); } return im; };
    const swim = (set: HeroActionsMeta['swim']['idle'], name: string) => set.body_frames.forEach((bi, k) => {
      const src = set.mirror[k] ? flipX(body(S.mirror_dir[d], bi)) : body(d, bi);
      const c = stripFrame(I.back[d], set.overlay_frames[k]);
      blit(c, sinkInto(src, S, set.bob[k]), 0, 0);
      blit(c, stripFrame(I.front[d], set.overlay_frames[k]), 0, 0);
      out.set(`${prefix}_${d}_${name}${k}`, trim(c, FEET[0] + PAD, FEET[1] + PAD));
    });
    swim(S.idle, 'swimidle');
    swim(S.stroke, 'swim');
    const fa = M.chop.facing_deg[d], fx = Math.round(Math.cos((fa * Math.PI) / 180)), back = d.startsWith('N');
    M.chop.frames.forEach((fr, k) => {
      const ang = fr.axe_offset == null ? null : fa + (fx >= 0 ? fr.axe_offset : -fr.axe_offset);
      let c = composeFrame(A, look, bare, d, fr.body, 'anim', { img: I.axe, pivot: M.chop.axe.pivot, angle: ang, z: fr.axe_offset == null ? null : back ? 'behind' : 'front' });
      if (fr.chips === 1) { const a = (fa * Math.PI) / 180; c = shifted(c, -Math.round(Math.cos(a)), -Math.round(Math.sin(a) * 0.5)); }
      if (fr.chips != null) blit(c, stripFrame(I.chips[d], k), 0, 0);
      out.set(`${prefix}_${d}_chop${k}`, trim(c, FEET[0] + PAD, FEET[1] + PAD));
    });
  }
  return out;
}

// ------------------------------------------------------------------ klatki do gry
/** nazwy klatek gry → [arkusz, indeks] (animacje z items.json) */
export function frameNames(reg: Registry, bow: boolean): [string, Sheet, number][] {
  const A = reg.animations, out: [string, Sheet, number][] = [];
  const add = (prefix: string, frames: number[], sheet: Sheet = 'anim') => frames.forEach((fi, k) => out.push([`${prefix}${k}`, sheet, fi]));
  add('idle', A.idle.frames); add('walk', A.walk.frames); add('atk', A.attack.frames);
  add('sit', A.sit.frames); add('pow', A.power_strike.frames);
  if (bow) add('shoot', A.shoot.frames, 'shoot');
  out.push(['dead', 'anim', A.death.frames[0]]);
  return out;
}

// ------------------------------------------------------------------ skok (paczka glastemia_skok, make_jump.py)
// Pasek 7 klatek z klatek stania / chodu: przysiad (usunięte wiersze kolan i goleni), wyprost (powielone wiersze nóg),
// pochylenie tułowia w stronę patrzenia, ugięcie przy lądowaniu; obrys domknięty. Broń, tarcza i laska w złożonej
// klatce przechodzą to samo przekształcenie co ciało. Wysokość skoku robi kod (oś z).
const JUMP_LEAN: Record<Dir8, number> = { S: 0, SE: 1, E: 1, NE: 1, N: 0, NW: -1, W: -1, SW: -1 };
/** (klatka źródłowa arkusza, nogi: − przysiad / + wyprost, pochylenie, ugięcie) – kolejność jak FRAME w logic/jump.ts */
const JUMP_POSES: [number, number, number, number][] = [[0, -3, 1, 1], [0, 2, 1, 0], [3, -2, 1, 0], [3, -4, 0, 0], [5, 1, 0, 0], [0, -4, 0, 1], [0, -2, 0, 0]];
const JUMP_OUT = [22, 16, 18];

/** klatka skoku nr pose z klatki 82×93 (stopy w (41, 82)) – dokładnie jak make_strip w make_jump.py */
export function jumpPose(src: Img, d: Dir8, pose: number): Img {
  const [, legs, lpx, bob] = JUMP_POSES[pose];
  const { w, h } = src, feetY = FEET[1] + PAD, sc = h / 93;
  const hip = feetY - Math.round(17 * sc);
  const legRows = [5, 8, 11, 14, 7, 10].map((r) => feetY - Math.round(r * sc));
  const row = (img: Img, y: number) => img.px.subarray(y * w * 4, (y + 1) * w * 4);
  let rows: Uint8ClampedArray[] = Array.from({ length: h }, (_, y) => row(src, y).slice());
  const empty = () => new Uint8ClampedArray(w * 4);
  if (legs < 0) {                                         // przysiad: usuń k wierszy nóg, dopełnij od góry
    const k = -legs, cut = new Set(legRows.slice(0, k));
    rows = [...Array.from({ length: k }, empty), ...rows.filter((_, y) => !cut.has(y))];
  } else if (legs > 0) {                                  // wyprost: powiel k wierszy nóg, obetnij od góry
    for (const y of [...legRows.slice(0, legs)].sort((a, b) => b - a)) rows.splice(y, 0, rows[y].slice());
    rows = rows.slice(legs);
  }
  if (bob) { rows = [empty(), ...rows.slice(0, hip - 1), ...rows.slice(hip)]; }   // tułów i głowa 1 px niżej
  const px = JUMP_LEAN[d] * lpx;
  if (px) {                                               // pochylenie: wszystko nad biodrami w bok
    for (let y = 0; y < hip; y++) {
      const r = rows[y], o = empty();
      if (px > 0) o.set(r.subarray(0, (w - px) * 4), px * 4); else o.set(r.subarray(-px * 4), 0);
      rows[y] = o;
    }
  }
  const out = blank(w, h);
  rows.forEach((r, y) => out.px.set(r, y * w * 4));
  // domknięcie obrysu: piksele obok ciała (poza obrysem) dostają kolor obrysu
  const a = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && out.px[(y * w + x) * 4 + 3] > 0;
  const body = (x: number, y: number) => {
    if (!a(x, y)) return false;
    const o = (y * w + x) * 4;
    return !(out.px[o] === JUMP_OUT[0] && out.px[o + 1] === JUMP_OUT[1] && out.px[o + 2] === JUMP_OUT[2]);
  };
  const add: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (a(x, y)) continue;
    if (body(x - 1, y) || body(x + 1, y) || body(x, y - 1) || body(x, y + 1)) add.push((y * w + x) * 4);
  }
  for (const o of add) { out.px[o] = JUMP_OUT[0]; out.px[o + 1] = JUMP_OUT[1]; out.px[o + 2] = JUMP_OUT[2]; out.px[o + 3] = 255; }
  return out;
}

/** wszystkie klatki postaci: hero_<DIR>_<anim><k> (8 kierunków), hero_<DIR>_dead, z łukiem także hero_<DIR>_shoot<k>;
 *  kotwica w stopach */
/** laska czarodzieja rysowana kodem (pixel art, wzdłuż +x od dłoni jak broń z paczki): drzewce z owijką, okute
 *  widełki i kula – błękitna (1), zielona (2), ognista (3). Trzymana pionowo, lekko pochylona w stronę patrzenia. */
export function staffImage(tier: number): Img {
  const W = 42, H = 9, px = new Uint8ClampedArray(W * H * 4);
  const put = (x: number, y: number, hex: string) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4, v = parseInt(hex.slice(1), 16);
    px[o] = v >> 16; px[o + 1] = (v >> 8) & 255; px[o + 2] = v & 255; px[o + 3] = 255;
  };
  const wood = tier >= 2 ? ['#7a4a22', '#4a2a12', '#2e1a0a'] : ['#b07a40', '#7a4a20', '#4a2c14'];
  for (let x = 2; x < 34; x++) { put(x, 3, wood[0]); put(x, 4, wood[1]); put(x, 5, wood[2]); }
  for (const k of [7, 22, 29]) { put(k, 2, wood[1]); put(k, 3, wood[1]); }                  // sęki
  for (let x = 11; x < 17; x++) { put(x, 3, x % 2 ? '#5a2a3a' : '#7a3a4a'); put(x, 4, '#4a1a2a'); put(x, 5, '#2a0e18'); }   // owijka
  put(0, 4, '#8a8478'); put(1, 3, '#c8c0a8'); put(1, 4, '#a8a090'); put(1, 5, '#6a6458');      // okucie
  for (let x = 33; x < 37; x++) { put(x, 1, '#c8a040'); put(x, 7, '#8a6a20'); }               // widełki
  put(33, 2, '#c8a040'); put(33, 6, '#8a6a20');
  const orb = tier >= 3 ? ['#fff6c0', '#ffb040', '#e8502a', '#8a1a0a'] : tier === 2 ? ['#e8ffe0', '#7ae86a', '#2aa83a', '#0a4a1a'] : ['#ffffff', '#9ad0ff', '#3a6ae8', '#1a2a7a'];
  for (let y = 0; y < H; y++) for (let x = 34; x < W; x++) {
    const d = (x - 38) ** 2 + (y - 4) ** 2;
    if (d > 12) continue;
    put(x, y, d <= 1 ? orb[0] : (x < 38 && y < 4 && d <= 6) ? orb[1] : d <= 6 ? orb[2] : orb[3]);
  }
  put(37, 2, '#ffffff');
  return { w: W, h: H, px };
}

/** maczuga uzdrowiciela rysowana kodem (wzdłuż +x od dłoni jak broń z paczki): drewniany trzonek z owijką, żelazna głowica
 *  z piórami (2: z mosiężnymi okuciami, 3: kolczasta „gwiazda zaranna”) */
export function maceImage(tier: number): Img {
  const W = 24, H = 11, px = new Uint8ClampedArray(W * H * 4);
  const put = (x: number, y: number, hex: string) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4, v = parseInt(hex.slice(1), 16);
    px[o] = v >> 16; px[o + 1] = (v >> 8) & 255; px[o + 2] = v & 255; px[o + 3] = 255;
  };
  for (let x = 0; x < 15; x++) { put(x, 5, '#9a6a36'); put(x, 6, '#5a3a1c'); }               // trzonek
  for (let x = 1; x < 6; x++) { put(x, 5, x % 2 ? '#4a2a1a' : '#6a3a22'); put(x, 6, '#2a160c'); }  // owijka
  put(0, 5, '#8a8478'); put(0, 6, '#5a5448');                                                  // głowica rękojeści
  const [hi, mid, lo, dk] = tier >= 2 ? ['#f0dc90', '#c8a040', '#8a6a20', '#4a3610'] : ['#e0e4ec', '#a8b0bc', '#6a7280', '#3a3e48'];
  for (let y = 2; y <= 9; y++) for (let x = 15; x <= 21; x++) {
    const d = (x - 18) ** 2 + ((y - 5.5) * 1.1) ** 2;
    if (d > 11) continue;
    put(x, y, d < 2 ? hi : x < 18 && y < 5 ? hi : d < 6 ? mid : y > 6 ? dk : lo);
  }
  for (const x of [16, 18, 20]) { put(x, 1, mid); put(x, 10, lo); }                         // pióra / kolce
  if (tier >= 3) { put(22, 5, hi); put(23, 5, mid); put(22, 6, lo); put(18, 0, hi); put(18, 11 - 1, dk); }
  return { w: W, h: H, px };
}

/** maczuga w prawej dłoni: kąt dłoni z klatki (jak miecz), kolejność warstw jak broń */
export function maceTool(tier: number): (d: Dir8) => HandTool {
  const img = maceImage(tier);
  return () => ({ img, pivot: [3, 5], angle: null, z: null });
}

/** laska jako narzędzie w prawej dłoni (osobny kąt na każdy kierunek: pionowo, lekko w stronę patrzenia) */
export function staffTool(tier: number): (d: Dir8) => HandTool {
  const img = staffImage(tier);
  return (d) => ({ img, pivot: [14, 4], angle: d.includes('E') ? -84 : d.includes('W') ? -96 : -90, z: null });
}

export function buildFrames(A: DollAssets, look: Appearance, eq: Equipment, prefix = 'hero', tool?: (d: Dir8) => HandTool): CharFrames {
  const data = new Map<string, FrameData>();
  const names = frameNames(A.reg, isBow(itemOf(A.reg, eq.weapon)));
  for (const d of DIRS8) {
    const cache = new Map<string, FrameData>();
    for (const [n, sheet, fi] of names) {
      const key = sheet + fi;
      let fd = cache.get(key);
      if (!fd) {
        fd = trim(composeFrame(A, look, eq, d, fi, sheet, tool?.(d)), FEET[0] + PAD, FEET[1] + PAD);
        cache.set(key, fd);
      }
      data.set(`${prefix}_${d}_${n}`, fd);
    }
    // skok: 7 klatek z klatek stania i chodu (te same co w paczce: 0, 3, 5)
    const src = new Map<number, Img>();
    JUMP_POSES.forEach(([fi], k) => {
      let im = src.get(fi);
      if (!im) { im = composeFrame(A, look, eq, d, fi, 'anim', tool?.(d)); src.set(fi, im); }
      data.set(`${prefix}_${d}_jump${k}`, trim(jumpPose(im, d, k), FEET[0] + PAD, FEET[1] + PAD));
    });
  }
  return { names: [...data.keys()], data };
}

/** przycięcie klatki do zajętych pikseli (mniejszy prostokąt – dokładniejsze wykrywanie zasłaniania); kotwica przesunięta */
export function trim(img: Img, ax: number, ay: number): FrameData {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (!img.px[(y * img.w + x) * 4 + 3]) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return { w: 1, h: 1, ax: 0, ay: 0, px: new Uint8ClampedArray(4) };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) px.set(img.px.subarray(((y0 + y) * img.w + x0) * 4, ((y0 + y) * img.w + x1 + 1) * 4), y * w * 4);
  return { w, h, ax: ax - x0, ay: ay - y0, px };
}

/** ekwipunek gry (poziomy przedmiotów w slotach) → sloty postaci; brak odpowiednika = null.
 *  Wojownik: krótki miecz; łowca: krótki łuk (dwuręczny – bez tarczy); czarodziej: laska rysowana kodem (staffTool), tu bez broni. */
export function equipmentFromGear(cls: string, gear: { weapon: number; shield: number; helm: number; boots: number; wkind?: string }): Equipment {
  // rodzaj broni z przedmiotu (wkind), a bez niego (podgląd w menu) – z klasy; kastety czempiona i laski / maczugi rysuje kod (bez broni z paczki)
  const k = gear.weapon <= 0 ? null : gear.wkind ?? (['hunter', 'bard'].includes(cls) ? 'bow' : ['warrior', 'darkknight', 'paladin', 'assassin'].includes(cls) ? 'sword' : null);
  const bow = k === 'bow';
  // poziom przedmiotu w id („#2”) – ten sam rysunek z paczki w innych kolorach (tintItem)
  return {
    weapon: k === 'bow' ? `bow_short#${gear.weapon}` : k === 'sword' ? `sword_short#${gear.weapon}` : null,
    shield: gear.shield > 0 && !bow ? `shield_round#${gear.shield}` : null,
    helmet: gear.helm > 0 ? `helmet_spangen#${gear.helm}` : null,
    boots: gear.boots > 0 ? `boots_leather#${gear.boots}` : null,
  };
}

/** pliki wspólne (przedmioty, punkty zaczepienia obu płci) */
export function commonFiles(reg: Registry): { images: string[]; anchors: string[] } {
  const images = new Set<string>(), anchors = new Set<string>();
  for (const B of [reg.body, reg.body_female]) for (const d of DIRS8) { anchors.add(B.anchors[d]); anchors.add(B.shoot.anchors[d]); }
  for (const it of reg.items) { for (const d of DIRS8) images.add(it.files[d]); if (it.ammo) images.add(it.ammo); }
  return { images: [...images], anchors: [...anchors] };
}

/** obrazy wyglądu potrzebne dla danej postaci (8 kierunków, oba arkusze) */
export function lookFiles(reg: Registry, look: Appearance): string[] {
  const out = new Set<string>();
  for (const d of DIRS8) for (const sh of ['anim', 'shoot'] as Sheet[]) {
    const F = appearanceFiles(reg.appearance, look, d, sh);
    for (const f of [F.body, F.elfBody, F.hairBack, F.hairFront, F.beard, F.ears]) if (f) out.add(f);
  }
  return [...out];
}

/** wszystkie pliki wyglądu z rejestru (test: każda kombinacja ma komplet plików) */
export function allLookFiles(reg: Registry): string[] {
  const AP = reg.appearance, out = new Set<string>();
  for (const gender of AP.genders) for (const race of AP.races) for (const hair of AP.hair_styles[gender]) {
    const beards = gender === 'male' && AP.beard_races.includes(race) ? AP.beard_styles[gender] : ['none'];
    for (const beard of beards) for (const f of lookFiles(reg, { gender, race, hair, beard, skin: raceSkin(race), hairColor: 'brown', beardColor: 'brown' })) out.add(f);
  }
  return [...out];
}

// ------------------------------------------------------------------ czary czarodzieja (paczki glastemia_czary_czarodzieja_1, glastemia_teleport_czarodzieja)
/** środek kuli laski w obrazie staffImage */
const STAFF_ORB: [number, number] = [38, 4];
/** klatki arkusza anim używane przez czary (spells.json → caster): 0 stoi, 6 zamach, 10–13 laska w górze / uderzenie */
export const SPELL_FRAMES = [0, 6, 7, 10, 11, 12, 13];

/** pozycja kuli laski względem stóp (piksele klatki) dla kierunku i klatki arkusza anim – tam rysuje się poświata ładowania czaru */
export function staffTips(A: DollAssets, look: Appearance, tool: (d: Dir8) => HandTool): Record<string, [number, number]> {
  const B = look.gender === 'female' ? A.reg.body_female : A.reg.body, out: Record<string, [number, number]> = {};
  for (const d of DIRS8) {
    const t = tool(d);
    for (const i of SPELL_FRAMES) {
      const f = A.anchors[B.anchors[d]].frames[i];
      const [x, y] = rotPt(STAFF_ORB[0], STAFF_ORB[1], t.pivot, t.angle ?? f.hand_r.angle, f.hand_r.x + PAD, f.hand_r.y + PAD);
      out[`${d}_${i}`] = [Math.round(x - FEET[0] - PAD), Math.round(y - FEET[1] - PAD)];
    }
  }
  return out;
}

/** klatki szybkiego teleportu (8): 0 rozbłysk, 1 ściśnięcie i rozpad, 2 słup światła, 3 iskry (znika) | 4 iskry, 5 słup,
 *  6 składanie, 7 rozbłysk (pojawia się). Dokładnie jak make_teleport.py z paczki, ale z klatki stania postaci gracza. */
export function teleportStrip(base: Img, seed: number): Img[] {
  const W = base.w, H = base.h, FX = FEET[0] + PAD, FY = FEET[1] + PAD;
  const ARC = [[60, 30, 120], [110, 60, 200], [160, 100, 240], [200, 160, 255], [150, 224, 252], [230, 245, 255], [255, 255, 255]];
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = (m: number, sd: number) => m + sd * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const copy = (im: Img): Img => ({ w: im.w, h: im.h, px: new Uint8ClampedArray(im.px) });
  const put = (c: Img, x: number, y: number, col: number[], a = 255) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4; c.px[o] = col[0]; c.px[o + 1] = col[1]; c.px[o + 2] = col[2]; c.px[o + 3] = a;
  };
  const tint = (fr: Img, k: number, col = [196, 160, 255]) => {
    const o = copy(fr);
    for (let p = 0; p < o.px.length; p += 4) if (o.px[p + 3]) for (let c = 0; c < 3; c++) o.px[p + c] = o.px[p + c] * (1 - k) + col[c] * k;
    return o;
  };
  const rim = (fr: Img, col: number[], a = 255) => {
    const o = copy(fr), op = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && fr.px[(y * W + x) * 4 + 3] > 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (op(x, y)) continue;
      if (op(x - 1, y) || op(x + 1, y) || op(x, y - 1) || op(x, y + 1)) put(o, x, y, col, a);
    }
    return o;
  };
  const squeeze = (fr: Img, sx: number, sy: number) => {
    const o = blank(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const iu = Math.round(FX + (x - FX) / sx), iv = Math.round(FY + (y - FY) / sy);
      if (iu < 0 || iv < 0 || iu >= W || iv >= H) continue;
      const a = (iv * W + iu) * 4, b = (y * W + x) * 4;
      for (let c = 0; c < 4; c++) o.px[b + c] = fr.px[a + c];
    }
    return o;
  };
  const dissolve = (fr: Img, amount: number, rise: number) => {
    const o = copy(fr);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!fr.px[(y * W + x) * 4 + 3] || rnd() >= amount) continue;
      o.px.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 4);
      if (rnd() < 0.12) put(o, x + Math.floor(rnd() * 3) - 1, y - rise - Math.floor(rnd() * 4), ARC[5]);
    }
    return o;
  };
  const beam = (c: Img, half: number, top: number, bottom: number, sparks: number, spread: number) => {
    for (let y = Math.floor(top); y <= bottom; y++) for (let x = FX - half; x <= FX + half; x++) {
      const d = Math.abs(x - FX);
      put(c, x, y, d === 0 ? ARC[6] : d <= Math.floor(half / 2) ? ARC[5] : ARC[3], d < half ? 255 : 200);
    }
    for (let y = Math.floor(top) + 2; y <= bottom; y++) for (const x of [FX - half - 2, FX - half - 1, FX + half + 1, FX + half + 2]) {
      if (!c.px[(y * W + x) * 4 + 3]) put(c, x, y, ARC[2], Math.abs(x - FX) === half + 2 ? 90 : 150);
    }
    for (let x = FX - half - 5; x <= FX + half + 5; x++) {
      put(c, x, bottom, Math.abs(x - FX) <= half + 2 ? ARC[5] : ARC[3], 230);
      if (Math.abs(x - FX) <= half + 2) put(c, x, bottom - 1, ARC[4], 200);
    }
    for (let k = 0; k < sparks; k++) put(c, normal(FX, spread), top + rnd() * (bottom - top), ARC[rnd() < 0.5 ? 5 : 4]);
  };
  let top = 20;
  for (let y = 0; y < H && top === 20; y++) for (let x = 0; x < W; x++) if (base.px[(y * W + x) * 4 + 3]) { top = y; break; }
  const F: Img[] = [];
  F.push(rim(tint(base, 0.35), ARC[4]));
  F.push(rim(dissolve(squeeze(tint(base, 0.65, [230, 220, 255]), 0.55, 1.08), 0.25, 3), ARC[3], 230));
  let c = blank(W, H); beam(c, 3, top - 6, FY, 14, 5); F.push(c);
  c = blank(W, H); beam(c, 0, top - 14, FY - 4, 18, 9);
  for (let k = 0; k < 10; k++) put(c, normal(FX, 7), top - 20 + rnd() * 30, ARC[6]);
  F.push(c);
  c = blank(W, H); beam(c, 0, top - 14, FY, 18, 10); F.push(c);
  c = blank(W, H); beam(c, 3, top - 4, FY, 10, 5); F.push(c);
  F.push(rim(dissolve(squeeze(tint(base, 0.6, [230, 220, 255]), 0.6, 1.06), 0.12, 2), ARC[3], 230));
  F.push(rim(tint(base, 0.25), ARC[4], 200));
  return F;
}
