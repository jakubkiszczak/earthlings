// Animacja zdobycia poziomu z paczki levelup_komplet: uniwersalne warstwy efektu (tył – pierścień runiczny, fala,
// tylna część słupa światła; przód – przednie smugi, iskry, promienie wybuchu), 8 kierunków × 10 klatek 176×200,
// kotwica stóp (88, 156). Postać dostaje złotą poświatę (addytywna kopia klatki) i przykuca na klatkach skupienia.
// Napis „LEVEL UP!” z paczki pomijamy – teksty w świecie pisze kod (floater „Level N!”).
import { Rectangle, Texture } from 'pixi.js';
import { loadImage } from '../assets';
import { artUrl } from '../ui/art';

const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;

interface LevelUpMeta { cell: [number, number]; feet_anchor: [number, number]; frames: number; frame_times: number[] }

export interface LevelUpFx {
  cell: [number, number];
  feet: [number, number];
  times: number[];
  total: number;
  back: Record<string, Texture[]>;
  front: Record<string, Texture[]>;
}

/** siła złotej poświaty postaci na klatce k (wybuch, ryk, poza siłacza – potem gaśnie) */
export const GLOW = [0, 0.1, 0.2, 0.75, 0.6, 0.55, 0.4, 0.3, 0.15, 0];
/** klatki skupienia (przykucnięcie) */
export const CROUCH = new Set([1, 2]);

/** numer klatki dla czasu t od początku animacji albo -1 po końcu */
export function levelUpFrame(fx: Pick<LevelUpFx, 'times'>, t: number): number {
  let acc = 0;
  for (let k = 0; k < fx.times.length; k++) { acc += fx.times[k]; if (t < acc) return k; }
  return -1;
}

export async function loadLevelUp(): Promise<LevelUpFx | null> {
  const mu = artUrl('fx/levelup/levelup.json');
  if (!mu) return null;
  try {
    const meta = (await (await fetch(mu)).json()) as LevelUpMeta;
    const [w, h] = meta.cell;
    const strip = async (name: string): Promise<Texture[]> => {
      const u = artUrl(`fx/levelup/${name}.png`);
      if (!u) throw new Error(name);
      const base = Texture.from(await loadImage(u));
      base.source.scaleMode = 'nearest';
      return Array.from({ length: meta.frames }, (_, i) => new Texture({ source: base.source, frame: new Rectangle(i * w, 0, w, h) }));
    };
    const back: Record<string, Texture[]> = {}, front: Record<string, Texture[]> = {};
    await Promise.all(DIRS.map(async (d) => {
      [back[d], front[d]] = await Promise.all([strip(`levelup_fx_tyl_${d}`), strip(`levelup_fx_przod_${d}`)]);
    }));
    return { cell: meta.cell, feet: meta.feet_anchor, times: meta.frame_times, total: meta.frame_times.reduce((a, b) => a + b, 0), back, front };
  } catch (e) {
    console.warn('Animacja awansu niedostępna', e);
    return null;
  }
}
