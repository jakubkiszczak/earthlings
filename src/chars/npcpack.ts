// Postacie NPC z paczki assets/art/npc (strażnik, czarodziej, czarodziejka, szkielet): 8 kierunków bez odbić,
// klatki z wyposażeniem w komórce 82×93, kotwica w stopach. Arkusz ma te same nazwy klatek co bohater:
// <prefix>_<DIR>_idle0..1 / walk0..3 / atk0..1 / sit0..1 / pow0..3 / dead; szkielet także spin0..7 (obrót czaszki)
// i fall0..7 (rozpad na kości).
import { artUrl } from '../ui/art';
import type { CharFrames, FrameData } from './chargen';
import { PlayerSheet } from './doll';

export type NpcName = 'straznik' | 'czarodziej' | 'czarodziejka' | 'szkielet' | 'zombie';
const NPCS: NpcName[] = ['straznik', 'czarodziej', 'czarodziejka', 'szkielet', 'zombie'];
/** postacie z własnym opisem animacji (npc/npc_<nazwa>.json); pozostałe – npc/npc.json */
const OWN_META: NpcName[] = ['zombie'];
const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;

interface PackMeta {
  cell: [number, number];
  feet_anchor: [number, number];
  animations: Record<string, number[]>;
  szkielet_extra?: { head_spin: number[]; death_collapse: number[] };
}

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
  for (const d of DIRS) {
    const img = images.get(`${n}_${d}`)!;
    for (const [p, frames] of anims) {
      frames.forEach((fi, k) => {
        if ((fi + 1) * cw > img.width) return;
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(img, fi * cw, 0, cw, ch, 0, 0, cw, ch);
        const name = p === 'dead' ? `${prefix}_${d}_dead` : `${prefix}_${d}_${p}${k}`;
        names.push(name);
        data.set(name, { w: cw, h: ch, ax, ay, px: new Uint8ClampedArray(ctx.getImageData(0, 0, cw, ch).data) });
      });
    }
  }
  return new PlayerSheet({ names, data } as CharFrames);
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
