// Wczytanie postaci „paper doll” w przeglądarce i arkusz klatek bohatera (8 kierunków, bez odbić).
// Wspólne pliki (rejestr, palety, punkty zaczepienia, przedmioty) raz na starcie; warstwy wyglądu (ciało, włosy,
// broda, uszy) dopiero dla wybranej postaci – prepareLook().
import { assetUrl, loadImage, readPixels } from '../assets';
import { START_GEAR, type FrameData, type Gear } from './chargen';
import {
  buildActionFrames, buildFrames, commonFiles, composeFrame, extendPalettes, DIRS8, equipmentFromGear, FEET, lookFiles, maceTool, normalizeAppearance, PAD, SKIN_TONES, staffTips, staffTool,
  teleportStrip, trim,
  type Appearance, type DollAssets, type HeroActionImages, type HeroActionsMeta, type Img, type Palettes, type Registry,
} from './paperdoll';
import { CharSheet } from './sheet';
import { fishingFrames } from './fishing';
import { classSig, loadSig, sigLoaded } from './sig';

const DIR = 'art/sprites/';
let assets: DollAssets | null = null;
const pending = new Map<string, Promise<void>>();

async function loadImg(A: DollAssets, file: string) {
  if (A.images[file]) return;
  let p = pending.get(file);
  if (!p) {
    p = loadImage(assetUrl(DIR + file)).then((img) => { A.images[file] = { w: img.width, h: img.height, px: readPixels(img) }; });
    pending.set(file, p);
  }
  await p;
}

/** wczytuje items.json, palety, punkty zaczepienia i obrazy przedmiotów (raz); bez nich gra używa dawnego generatora */
export async function loadDoll(): Promise<boolean> {
  if (assets) return true;
  try {
    const reg = (await (await fetch(assetUrl(DIR + 'items.json'))).json()) as Registry;
    const pal = (await (await fetch(assetUrl(DIR + reg.appearance.palettes))).json()) as Palettes;
    extendPalettes(pal);                 // 24 dodatkowe kolory włosów i brody (palety liczone kodem)
    const { images, anchors } = commonFiles(reg);
    const A: DollAssets = { reg, pal, anchors: {}, images: {} };
    await Promise.all([
      ...anchors.map(async (a) => { A.anchors[a] = await (await fetch(assetUrl(DIR + a))).json(); }),
      ...images.map((i) => loadImg(A, i)),
    ]);
    assets = A;
    return true;
  } catch (e) {
    console.warn('Postać paper doll niedostępna – używam generatora', e);
    return false;
  }
}

// akcje bohatera (pływanie, ścinanie) z paczki – assets/art/hero_actions; bez nich bohater pływa i rąbie po staremu
const ACT = 'art/hero_actions/';
let actions: { meta: HeroActionsMeta; img: HeroActionImages } | null = null;
export async function loadHeroActions(): Promise<void> {
  try {
    const meta = (await (await fetch(assetUrl(ACT + 'hero_actions.json'))).json()) as HeroActionsMeta;
    const img = async (f: string): Promise<Img> => { const i = await loadImage(assetUrl(ACT + f)); return { w: i.width, h: i.height, px: readPixels(i) }; };
    const I: HeroActionImages = { back: {}, front: {}, chips: {}, axe: await img('axe_woodcutter.png') };
    await Promise.all(DIRS8.map(async (d) => {
      [I.back[d], I.front[d], I.chips[d]] = await Promise.all([img(`swim_water_back_${d}.png`), img(`swim_water_front_${d}.png`), img(`chop_chips_${d}.png`)]);
    }));
    actions = { meta, img: I };
  } catch (e) {
    console.warn('Akcje bohatera (pływanie, ścinanie) niedostępne', e);
  }
}
export const heroActionsReady = () => !!actions;

export const dollReady = () => !!assets;
export const dollRegistry = () => assets?.reg ?? null;
/** dane do składania (strona testowa) */
export const dollAssets = () => assets;

/** wygląd z gry: rasa także „dwarf” (paczka ma człowieka i elfa – krasnolud to człowiek z krępą sylwetką, dwarfify) */
export type DollLook = Omit<Partial<Appearance>, 'race'> & { race?: string };
const asDoll = (look: DollLook): Partial<Appearance> => ({ ...look, race: look.race === 'dwarf' ? 'human' : (look.race as Appearance['race']) });

/** wygląd postaci z gry (Look + rasa) → poprawny wygląd paper doll */
export function appearanceOf(look: DollLook): Appearance {
  if (!assets) throw new Error('Character assets not loaded');
  return normalizeAppearance(assets.reg.appearance, asDoll(look));
}

/** doczytuje warstwy wyglądu postaci (8 kierunków, oba arkusze) */
export async function prepareLook(look: DollLook & { cls?: string }): Promise<void> {
  if (!assets) return;
  const A = assets;
  await Promise.all([...lookFiles(A.reg, appearanceOf(look)).map((f) => loadImg(A, f)), loadSig(look.race, look.cls, look.gender)]);
}

/** czy warstwy wyglądu są już w pamięci */
export const lookLoaded = (look: DollLook & { cls?: string }) => !!assets && lookFiles(assets.reg, appearanceOf(look)).every((f) => !!assets!.images[f]) && sigLoaded(look.race, look.cls, look.gender);

/** arkusz bohatera z 8 kierunkami (gra nie odbija go lustrzanie) */
export class PlayerSheet extends CharSheet {
  readonly eightDir = true;
  /** czarodziej z laską: kula laski względem stóp, klucz „<DIR>_<klatka arkusza anim>” (staffTips) */
  tips: Record<string, [number, number]> | null = null;
}

/** klatki bohatera dla wyglądu i ekwipunku z gry (warstwy wyglądu muszą być wczytane – prepareLook) */
export function playerSheet(look: DollLook & { cls: string; gear?: Gear }, gear?: Gear): PlayerSheet {
  if (!assets) throw new Error('Character assets not loaded');
  const g = gear ?? look.gear ?? START_GEAR;
  const eq = equipmentFromGear(look.cls, g);
  // strój z ekwipunku na ciele: zbroja, spodnie, rękawice (poziomy – dressBody)
  const ap = { ...appearanceOf(look), dress: { armor: g.armor ?? 0, legs: g.legs ?? 0, gloves: g.gloves ?? 0 }, sig: classSig(look.race, look.cls, look.gender) };
  // laska (czarodziej; uzdrowiciel z laską) albo maczuga uzdrowiciela – rysowane kodem w prawej dłoni
  // rodzaj z przedmiotu (wkind) albo z klasy (podgląd); kastety czempiona – puste dłonie
  const wk = g.wkind ?? (['wizard', 'shaman', 'necromancer', 'druid'].includes(look.cls) ? 'staff' : look.cls === 'healer' ? 'mace' : undefined);
  const tool = g.weapon <= 0 ? undefined : wk === 'staff' ? staffTool(g.weapon) : wk === 'mace' && look.cls !== 'champion' ? maceTool(g.weapon) : undefined;
  const fr = buildFrames(assets, ap, eq, 'hero', tool);
  if (actions) {
    for (const [n, f] of buildActionFrames(assets, ap, eq, actions.meta, actions.img)) { fr.data.set(n, f); fr.names.push(n); }
  }
  // czarodziej: szybki teleport – 8 klatek rozpadu i składania z klatki stania (hero_<DIR>_tp0..7)
  if (['wizard', 'darkknight', 'shaman', 'necromancer'].includes(look.cls)) {
    DIRS8.forEach((d, k) => teleportStrip(composeFrame(assets!, ap, eq, d, 0, 'anim', tool?.(d)), k + 7).forEach((im, i) => {
      const n = `hero_${d}_tp${i}`;
      fr.data.set(n, trim(im, FEET[0] + PAD, FEET[1] + PAD)); fr.names.push(n);
    }));
  }
  const dwarf = look.race === 'dwarf';
  if (dwarf) for (const [n, f] of fr.data) if (!/_(dead|swim|swimidle)\d*$/.test(n)) fr.data.set(n, dwarfify(f));
  // łowienie ryb: wędka dorysowana do klatki stania bez broni i tarczy (krasnolud – z już skróconej postaci)
  const bare = { ...eq, weapon: null, shield: null };
  const B = ap.gender === 'female' ? assets.reg.body_female : assets.reg.body;
  const skin = SKIN_TONES[ap.skin].map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)) as [number, number, number]);
  for (const d of DIRS8) {
    let body = trim(composeFrame(assets, ap, bare, d, 0), FEET[0] + PAD, FEET[1] + PAD);
    if (dwarf) body = dwarfify(body);
    const hr = assets.anchors[B.anchors[d]].frames[0].hand_r;
    const hand: [number, number] = [hr.x - FEET[0], dwarf ? dwarfY(hr.y - FEET[1]) : hr.y - FEET[1]];
    fishingFrames(body, hand, d, skin).forEach((f, i) => { const n = `hero_${d}_fish${i}`; fr.data.set(n, trim({ w: f.w, h: f.h, px: f.px }, f.ax, f.ay)); fr.names.push(n); });
  }
  // wiosłowanie w łodzi: 4 klatki z klatki siadu – tułów pochyla się w przód (zaciąg), prostuje (napęd), odchyla (koniec)
  for (const d of DIRS8) {
    const sit = fr.data.get(`hero_${d}_sit0`);
    if (sit) rowFrames(sit, d).forEach((f, i) => { const n = `hero_${d}_row${i}`; fr.data.set(n, f); fr.names.push(n); });
  }
  const sh = new PlayerSheet(fr);
  if (tool && ['wizard', 'shaman', 'necromancer'].includes(look.cls)) {
    sh.tips = staffTips(assets, ap, tool);
    if (dwarf) for (const k of Object.keys(sh.tips)) sh.tips[k] = [sh.tips[k][0], dwarfY(sh.tips[k][1])];
  }
  return sh;
}

// ------------------------------------------------------------------ krasnolud: krótsze nogi i tułów (z klatek człowieka)
/** usuwane wiersze (przesunięcie od stóp w górę): goleń i brzuch – postać niższa o 6 px, krępa; z bródą (domyślnie długa) */
const DWARF_CUT: [number, number][] = [[-15, -12], [-34, -33]];
const DWARF_H = DWARF_CUT.reduce((a, [lo, hi]) => a + hi - lo + 1, 0);
/** y względem stóp po skróceniu */
export const dwarfY = (dy: number) => dy + DWARF_CUT.reduce((a, [lo, hi]) => a + (dy < lo ? hi - lo + 1 : 0), 0);
function dwarfify(f: FrameData): FrameData {
  const keep: number[] = [];
  for (let y = 0; y < f.h; y++) {
    const dy = y - f.ay;
    if (!DWARF_CUT.some(([lo, hi]) => dy >= lo && dy <= hi)) keep.push(y);
  }
  const cut = f.h - keep.length;
  if (!cut) return f;
  const px = new Uint8ClampedArray(f.w * keep.length * 4);
  keep.forEach((y, i) => px.set(f.px.subarray(y * f.w * 4, (y + 1) * f.w * 4), i * f.w * 4));
  // kotwica: stopy zostają, więc ay maleje o liczbę usuniętych wierszy nad stopami
  const above = keep.filter((y) => y < f.ay).length;
  void DWARF_H;
  return { ...f, h: keep.length, ay: above, px };
}

// ------------------------------------------------------------------ wiosłowanie: pochylenie tułowia z klatki siadu
/** pochylenie (piksele na wysokości głowy) i opuszczenie tułowia w 4 fazach: zaciąg, napęd, koniec, powrót */
const ROW_LEAN = [4, 1, -3, 0], ROW_DROP = [2, 1, 0, 1];
/** przesunięcie poziome „do przodu” na ekranie dla kierunku postaci */
const ROW_FWD: Record<string, number> = { E: 1, NE: 1, SE: 1, W: -1, NW: -1, SW: -1, N: 0, S: 0 };
function rowFrames(f: FrameData, d: string): FrameData[] {
  const P = 4, W = f.w + 2 * P;
  let top = -1, bot = -1;
  for (let y = 0; y < f.h; y++) {
    let any = false;
    for (let x = 0; x < f.w && !any; x++) any = f.px[(y * f.w + x) * 4 + 3] > 0;
    if (any) { if (top < 0) top = y; bot = y; }
  }
  if (top < 0) return [];
  const hip = top + Math.round(0.6 * (bot - top)), fwd = ROW_FWD[d] ?? 0;
  return ROW_LEAN.map((lean, k) => {
    const px = new Uint8ClampedArray(W * f.h * 4);
    const drop = fwd === 0 ? ROW_DROP[k] + Math.max(0, lean - 1) : ROW_DROP[k];
    const copyRow = (y: number, ty: number, dx: number) => {
      if (ty < 0 || ty >= f.h) return;
      for (let x = 0; x < f.w; x++) {
        const o = (y * f.w + x) * 4;
        if (!f.px[o + 3]) continue;
        px.set(f.px.subarray(o, o + 4), (ty * W + x + P + dx) * 4);
      }
    };
    for (let y = hip; y < f.h; y++) copyRow(y, y, 0);                         // nogi i biodra bez zmian
    for (let y = hip - 1; y >= 0; y--) {                                     // tułów i głowa: pochylenie rośnie ku górze
      const t = (hip - y) / Math.max(1, hip - top);
      copyRow(y, y + drop, Math.round(lean * fwd * t));
    }
    return { w: W, h: f.h, ax: f.ax + P, ay: f.ay, px };
  });
}
