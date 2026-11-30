// Wczytanie postaci „paper doll” w przeglądarce i arkusz klatek bohatera (8 kierunków, bez odbić).
// Wspólne pliki (rejestr, palety, punkty zaczepienia, przedmioty) raz na starcie; warstwy wyglądu (ciało, włosy,
// broda, uszy) dopiero dla wybranej postaci – prepareLook().
import { assetUrl, loadImage, readPixels } from '../assets';
import { START_GEAR, type Gear } from './chargen';
import {
  buildActionFrames, buildFrames, commonFiles, composeFrame, DIRS8, equipmentFromGear, FEET, lookFiles, normalizeAppearance, PAD, staffTips, staffTool,
  teleportStrip, trim,
  type Appearance, type DollAssets, type HeroActionImages, type HeroActionsMeta, type Img, type Palettes, type Registry,
} from './paperdoll';
import { CharSheet } from './sheet';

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

/** wygląd postaci z gry (Look + rasa) → poprawny wygląd paper doll */
export function appearanceOf(look: Partial<Appearance>): Appearance {
  if (!assets) throw new Error('Character assets not loaded');
  return normalizeAppearance(assets.reg.appearance, look);
}

/** doczytuje warstwy wyglądu postaci (8 kierunków, oba arkusze) */
export async function prepareLook(look: Partial<Appearance>): Promise<void> {
  if (!assets) return;
  const A = assets;
  await Promise.all(lookFiles(A.reg, appearanceOf(look)).map((f) => loadImg(A, f)));
}

/** czy warstwy wyglądu są już w pamięci */
export const lookLoaded = (look: Partial<Appearance>) => !!assets && lookFiles(assets.reg, appearanceOf(look)).every((f) => !!assets!.images[f]);

/** arkusz bohatera z 8 kierunkami (gra nie odbija go lustrzanie) */
export class PlayerSheet extends CharSheet {
  readonly eightDir = true;
  /** czarodziej z laską: kula laski względem stóp, klucz „<DIR>_<klatka arkusza anim>” (staffTips) */
  tips: Record<string, [number, number]> | null = null;
}

/** klatki bohatera dla wyglądu i ekwipunku z gry (warstwy wyglądu muszą być wczytane – prepareLook) */
export function playerSheet(look: Partial<Appearance> & { cls: string; gear?: Gear }, gear?: Gear): PlayerSheet {
  if (!assets) throw new Error('Character assets not loaded');
  const g = gear ?? look.gear ?? START_GEAR;
  const eq = equipmentFromGear(look.cls, g);
  const ap = appearanceOf(look);
  const tool = look.cls === 'wizard' && g.weapon > 0 ? staffTool(g.weapon) : undefined;
  const fr = buildFrames(assets, ap, eq, 'hero', tool);
  if (actions) {
    for (const [n, f] of buildActionFrames(assets, ap, eq, actions.meta, actions.img)) { fr.data.set(n, f); fr.names.push(n); }
  }
  // czarodziej: szybki teleport – 8 klatek rozpadu i składania z klatki stania (hero_<DIR>_tp0..7)
  if (look.cls === 'wizard') {
    DIRS8.forEach((d, k) => teleportStrip(composeFrame(assets!, ap, eq, d, 0, 'anim', tool?.(d)), k + 7).forEach((im, i) => {
      const n = `hero_${d}_tp${i}`;
      fr.data.set(n, trim(im, FEET[0] + PAD, FEET[1] + PAD)); fr.names.push(n);
    }));
  }
  const sh = new PlayerSheet(fr);
  if (tool) sh.tips = staffTips(assets, ap, tool);
  return sh;
}
