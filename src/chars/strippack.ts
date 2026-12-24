// Moby z paczek „pasek klatek na kierunek” (golem z paczki Przesmyku Cieni, pająki, bandyci): plik PNG na kierunek, klatki obok
// siebie (komórka cell, kotwica stóp feet_anchor), opis animacji i czasów klatek w JSON-ie paczki.
// Klatki przycinane do zawartości (mniejsze tekstury); osobny arkusz poświaty – tylko piksele świecące (oczy i runy
// golema, jad pająka), rysowany nad nocnym filtrem Przesmyku.
import { artUrl } from '../ui/art';
import type { CharFrames, FrameData } from './chargen';
import { cellReader } from './cellreader';
import { PlayerSheet } from './doll';
import { trim } from './paperdoll';

export interface StripMeta {
  cell: [number, number];
  feet_anchor: [number, number];
  frames: number;
  directions: string[];
  animations: Record<string, number[]>;
  frame_times: Record<string, number>;
  events?: Record<string, number>;
  loop?: Record<string, boolean>;
}

/** paczki: klucz → katalog, wzór pliku kierunku, plik JSON */
const PACKS = {
  golem: { dir: 'mobs/golem', file: (d: string) => `mob_golem_${d}.png`, json: 'mob_golem.json' },
  spider_venom: { dir: 'mobs/spider', file: (d: string) => `spider_venom_${d}.png`, json: 'spider.json' },
  spider_cave: { dir: 'mobs/spider', file: (d: string) => `spider_cave_${d}.png`, json: 'spider.json' },
  spider_crystal: { dir: 'mobs/spider', file: (d: string) => `spider_crystal_${d}.png`, json: 'spider.json' },
  bandit_club: { dir: 'mobs/bandit', file: (d: string) => `bandit_club_${d}.png`, json: 'bandit_club.json' },
  vampire: { dir: 'mobs/vampire', file: (d: string) => `vampire_${d}.png`, json: 'vampire.json' },
  wraith: { dir: 'mobs/wraith', file: (d: string) => `wraith_${d}.png`, json: 'wraith.json' },
  bat: { dir: 'mobs/bat', file: (d: string) => `bat_${d}.png`, json: 'bat.json' },
  butterfly_orange: { dir: 'mobs/butterfly', file: (d: string) => `butterfly_orange_${d}.png`, json: 'butterfly.json' },
  butterfly_blue: { dir: 'mobs/butterfly', file: (d: string) => `butterfly_blue_${d}.png`, json: 'butterfly.json' },
  butterfly_pink: { dir: 'mobs/butterfly', file: (d: string) => `butterfly_pink_${d}.png`, json: 'butterfly.json' },
  goblin: { dir: 'mobs/goblin', file: (d: string) => `goblin_${d}.png`, json: 'goblin.json' },
  goblin_sniper: { dir: 'mobs/goblin', file: (d: string) => `goblin_sniper_${d}.png`, json: 'goblin_sniper.json' },
  goblin_shaman: { dir: 'mobs/goblin', file: (d: string) => `goblin_shaman_${d}.png`, json: 'goblin_shaman.json' },
  scorpion: { dir: 'mobs/desert', file: (d: string) => `scorpion_${d}.png`, json: 'scorpion.json' },
  worm: { dir: 'mobs/desert', file: (d: string) => `worm_${d}.png`, json: 'worm.json' },
  pirate: { dir: 'mobs/pirate', file: (d: string) => `pirate_${d}.png`, json: 'pirate.json' },
  bandit_archer: { dir: 'mobs/bandit', file: (d: string) => `bandit_archer_${d}.png`, json: 'bandit_archer.json' },
} as const;
export type StripPack = keyof typeof PACKS;

/** kolory świecące (rampa oczu kamiennej twarzy; jad pająka jadowitego) – jak `nightfx.py` paczki */
const EMISSIVE = new Set([
  [200, 255, 220], [120, 220, 150], [60, 150, 100], [50, 130, 90],
  [196, 255, 110], [240, 255, 170], [150, 236, 74], [210, 246, 90],
].map(([r, g, b]) => (r << 16) | (g << 8) | b));

/** kolory świecące tylko w danej paczce: oczy nietoperza, goblinów, wampira i upiora, kula szamana (w innych paczkach to zwykłe barwy) */
const rgb = (...c: [number, number, number][]) => new Set(c.map(([r, g, b]) => (r << 16) | (g << 8) | b));
const EMISSIVE_OF: Partial<Record<StripPack, Set<number>>> = {
  bat: rgb([255, 214, 110]),
  vampire: rgb([255, 66, 56], [255, 64, 56], [255, 120, 100], [255, 137, 120], [255, 170, 150]),
  wraith: rgb([150, 240, 240], [96, 210, 226]),
  pirate: rgb([255, 64, 40], [80, 160, 230], [132, 206, 250], [196, 240, 255], [170, 90, 230], [176, 86, 236], [198, 180, 255], [188, 108, 242], [176, 96, 230], [136, 64, 196]),
  goblin: rgb([250, 214, 60]),
  goblin_sniper: rgb([120, 220, 255], [60, 170, 240]),
  goblin_shaman: rgb([250, 214, 60], [220, 255, 170], [160, 250, 110], [100, 210, 70]),
};

const metas = new Map<StripPack, StripMeta>();
const imgs = new Map<string, HTMLImageElement>();
const sheets = new Map<StripPack, { sheet: PlayerSheet; glow: PlayerSheet | null }>();

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}

/** wczytanie obrazów i opisów wszystkich paczek (arkusze budowane leniwie – stripSheet) */
export async function loadStripPacks(): Promise<void> {
  await Promise.all((Object.keys(PACKS) as StripPack[]).map(async (k) => {
    const P = PACKS[k], mu = artUrl(`${P.dir}/${P.json}`);
    if (!mu) return;
    try {
      const m = (await (await fetch(mu)).json()) as StripMeta;
      await Promise.all(m.directions.map(async (d) => {
        const u = artUrl(`${P.dir}/${P.file(d)}`);
        if (u) imgs.set(`${k}_${d}`, await loadImage(u));
      }));
      metas.set(k, m);
    } catch (e) {
      console.warn(`Paczka ${k}: brak`, e);
    }
  }));
}

export const stripMeta = (k: StripPack): StripMeta | null => metas.get(k) ?? null;

/** arkusz klatek paczki: nazwy `<pack>_<DIR>_<klatka>`; glow – same piksele świecące (null, gdy ich nie ma) */
export function stripSheet(k: StripPack): { sheet: PlayerSheet; glow: PlayerSheet | null } | null {
  const have = sheets.get(k);
  if (have) return have;
  const M = metas.get(k);
  if (!M || M.directions.some((d) => !imgs.has(`${k}_${d}`))) return null;
  const [cw, ch] = M.cell, [ax, ay] = M.feet_anchor;
  const names: string[] = [], data = new Map<string, FrameData>();
  const emis = EMISSIVE_OF[k] ?? EMISSIVE;
  const gNames: string[] = [], gData = new Map<string, FrameData>();
  for (const d of M.directions) {
    const cell = cellReader(imgs.get(`${k}_${d}`)!, cw, ch);
    for (let f = 0; f < M.frames; f++) {
      const px = cell(f * cw, 0);
      const name = `${k}_${d}_${f}`;
      names.push(name);
      data.set(name, trim({ w: cw, h: ch, px }, ax, ay));
      // poświata: tylko piksele w kolorach świecących
      const gp = new Uint8ClampedArray(px.length);
      let any = false;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i + 3] && emis.has((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])) { gp.set(px.subarray(i, i + 4), i); any = true; }
      }
      gNames.push(name);
      gData.set(name, any ? trim({ w: cw, h: ch, px: gp }, ax, ay) : { w: 1, h: 1, ax: 0, ay: 0, px: new Uint8ClampedArray(4) });
    }
  }
  const glowAny = [...gData.values()].some((f) => f.w > 1);
  const out = { sheet: new PlayerSheet({ names, data } as CharFrames), glow: glowAny ? new PlayerSheet({ names: gNames, data: gData } as CharFrames) : null };
  sheets.set(k, out);
  return out;
}

/**
 * klatka animacji po czasie t (s) od jej początku: czasy klatek z JSON-u paczki (klucze `<anim>_<n>` albo nazwane,
 * w kolejności klatek); loop – zapętlona, inaczej zostaje na ostatniej
 */
export function stripFrame(M: StripMeta, anim: string, t: number, loop: boolean): number {
  const fr = M.animations[anim];
  if (!fr?.length) return 0;
  const times = frameTimes(M, anim);
  const total = times.reduce((a, b) => a + b, 0);
  let x = loop ? ((t % total) + total) % total : Math.min(t, total - 1e-6);
  for (let i = 0; i < fr.length; i++) { if (x < times[i]) return fr[i]; x -= times[i]; }
  return fr[fr.length - 1];
}

/** czasy kolejnych klatek animacji (s) */
export function frameTimes(M: StripMeta, anim: string): number[] {
  const fr = M.animations[anim] ?? [];
  const keys = Object.keys(M.frame_times);
  const own = keys.filter((x) => x === anim || x.startsWith(`${anim}_`));
  return fr.map((_, i) => M.frame_times[own[i]] ?? 0.15);
}

/** czas trwania animacji (s) */
export const animLength = (M: StripMeta, anim: string) => frameTimes(M, anim).reduce((a, b) => a + b, 0);
