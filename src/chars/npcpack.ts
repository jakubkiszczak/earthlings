// Postacie NPC z paczki assets/art/npc (strażnik, czarodziej, czarodziejka, szkielet): 8 kierunków bez odbić,
// klatki z wyposażeniem w komórce 82×93, kotwica w stopach. Arkusz ma te same nazwy klatek co bohater:
// <prefix>_<DIR>_idle0..1 / walk0..3 / atk0..1 / sit0..1 / pow0..3 / dead; szkielet także spin0..7 (obrót czaszki)
// i fall0..7 (rozpad na kości).
import { artUrl } from '../ui/art';
import type { CharFrames, FrameData } from './chargen';
import { PlayerSheet } from './doll';

export type NpcName = 'straznik' | 'czarodziej' | 'czarodziejka' | 'szkielet';
const NPCS: NpcName[] = ['straznik', 'czarodziej', 'czarodziejka', 'szkielet'];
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
    await Promise.all(NPCS.flatMap((n) => DIRS.map(async (d) => {
      const u = artUrl(`npc/npc_${n}_${d}.png`);
      if (u) images.set(`${n}_${d}`, await loadImage(u));
    })));
  } catch (e) {
    console.warn('NPC: brak paczki postaci', e);
    meta = null;
  }
}

export const npcPackReady = (n: NpcName) => !!meta && DIRS.every((d) => images.has(`${n}_${d}`));

/** arkusz postaci z paczki (null, gdy paczki nie ma) */
export function npcSheet(n: NpcName, prefix = 'hero'): PlayerSheet | null {
  if (!meta || !npcPackReady(n)) return null;
  const [cw, ch] = meta.cell, [ax, ay] = meta.feet_anchor;
  const names: string[] = [];
  const data = new Map<string, FrameData>();
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const anims: [string, number[]][] = Object.entries(ANIM_PREFIX).map(([k, p]) => [p, meta!.animations[k] ?? []]);
  anims.push(['dead', meta.animations.death ?? []]);
  if (n === 'szkielet' && meta.szkielet_extra) {
    anims.push(['spin', meta.szkielet_extra.head_spin], ['fall', meta.szkielet_extra.death_collapse]);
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
