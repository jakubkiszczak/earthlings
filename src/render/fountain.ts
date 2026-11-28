// Fontanna z lwami na środku placu: animowany sprite z paczki assets/art/props/fountain_lions (4 strony × 8 klatek, 9 kl./s).
// Strona arkusza zależy od obrotu widoku; kotwica = środek misy na ziemi. Gdy grafiki nie ma – fontanny nie widać.
import { ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { artUrl } from '../ui/art';
import { depthOf } from '../world/view';
import type { World } from '../world/world';

const DIR = 'props/fountain_lions/';
const FPS = 9;
const BASE = 48;
/** obrót widoku → strona z paczki (strona1 = widok 0; tabliczka na misie zwrócona do +v świata) */
const SIDE_OF_VIEW = [1, 4, 3, 2];

interface Meta { frame_w: number; frame_h: number; frames: number; anchor_ground_center: [number, number] }

async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

export class Fountain {
  readonly g = new Sprite();
  private sides: { frames: Texture[]; ax: number; ay: number }[] = [];

  constructor(private readonly world: World, private readonly gu: number, private readonly gv: number) {
    this.g.visible = false;
    void this.load();
  }

  private async load() {
    const metaUrl = artUrl(DIR + 'fontanna_lwy.json');
    if (!metaUrl) return;
    try {
      const meta = (await (await fetch(metaUrl)).json()) as Record<string, Meta>;
      for (let k = 1; k <= 4; k++) {
        const m = meta[`strona${k}`], url = artUrl(`${DIR}fontanna_lwy_strona${k}_sheet.png`);
        if (!m || !url) return;
        const source = new ImageSource({ resource: await loadImage(url), scaleMode: 'nearest' });
        const frames = Array.from({ length: m.frames }, (_, i) =>
          new Texture({ source, frame: new Rectangle(i * m.frame_w, 0, m.frame_w, m.frame_h) }));
        this.sides[k - 1] = { frames, ax: m.anchor_ground_center[0], ay: m.anchor_ground_center[1] };
      }
    } catch (e) {
      console.warn('fontanna: brak grafiki', e);
      this.sides = [];
    }
  }

  update(t: number) {
    const C = this.world.size;
    const on = this.sides.length === 4 && !this.world.inInterior && this.world.isLoaded(Math.floor(this.gu / C), Math.floor(this.gv / C));
    this.g.visible = on;
    if (!on) return;
    const side = this.sides[SIDE_OF_VIEW[this.world.rot] - 1];
    this.g.texture = side.frames[Math.floor(t * FPS) % side.frames.length];
    this.g.pivot.set(side.ax, side.ay);
    const [x, y] = this.world.toScreenGlobalH(this.gu, this.gv, BASE);
    this.g.position.set(x, y);
    this.g.zIndex = Math.round(depthOf(this.gu - this.world.cx * C, this.gv - this.world.cy * C)) * 10 + 7;
  }
}
