// Kamienna głowa wbudowana w mur u stóp północnego klifu: animowany sprite z assets/art/props/stone_head
// (2 strony × 12 klatek, 6 kl./s). Mur biegnie wzdłuż u i patrzy na południe (+v): widać go w widokach 0 („lewo”)
// i 1 („prawo”); w pozostałych zasłania go klif.
import { type Container, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { artUrl } from '../ui/art';
import { depthOf } from '../world/view';
import type { World } from '../world/world';

const DIR = 'props/stone_head/';
/** środek podstawy muru (czoło) w klatce 168×247 – zmierzone z kanału alfa */
const ANCHOR: Record<string, [number, number]> = { lewo: [84, 218], prawo: [83, 218] };
const SIDE_OF_VIEW: (string | null)[] = ['lewo', 'prawo', null, null];
/** szerokość paska: każdy pasek ma własną głębokość (mur biegnie wzdłuż u, przesunięcie ekranowe dx = du) */
const STRIP = 6;

interface Meta { fps: number; frames: number; [k: string]: unknown }

export class StoneHead {
  private readonly strips: Sprite[] = [];
  /** klatki pocięte na paski: strona → klatka → pasek */
  private sides = new Map<string, Texture[][]>();
  private fw = 168;
  private fps = 6;

  constructor(private readonly world: World, private readonly gu: number, private readonly gv: number, private readonly h: number) {
    void this.load();
  }

  attach(layer: Container) {
    const n = Math.ceil(this.fw / STRIP);
    for (let i = 0; i < n; i++) { const s = new Sprite(); s.visible = false; this.strips.push(s); layer.addChild(s); }
  }

  private async load() {
    const mu = artUrl(DIR + 'glowa.json');
    if (!mu) return;
    try {
      const meta = (await (await fetch(mu)).json()) as Meta;
      this.fps = meta.fps || 6;
      for (const side of ['lewo', 'prawo']) {
        const m = meta[side] as { sheet: string; frame_w: number; frame_h: number };
        const url = artUrl(DIR + m.sheet);
        if (!url) return;
        const img = new Image();
        img.src = url;
        await img.decode();
        const source = new ImageSource({ resource: img, scaleMode: 'nearest' });
        this.fw = m.frame_w;
        this.sides.set(side, Array.from({ length: meta.frames }, (_, i) =>
          Array.from({ length: Math.ceil(m.frame_w / STRIP) }, (_, k) => new Texture({
            source, frame: new Rectangle(i * m.frame_w + k * STRIP, 0, Math.min(STRIP, m.frame_w - k * STRIP), m.frame_h),
          }))));
      }
    } catch (e) {
      console.warn('głowa: brak grafiki', e);
      this.sides.clear();
    }
  }

  update(t: number) {
    const C = this.world.size;
    const side = SIDE_OF_VIEW[this.world.rot];
    const frames = side ? this.sides.get(side) : undefined;
    const on = !!frames && !this.world.inInterior && this.world.isLoaded(Math.floor(this.gu / C), Math.floor(this.gv / C));
    for (const s of this.strips) s.visible = on;
    if (!on || !side || !frames) return;
    const fr = frames[Math.floor(t * this.fps) % frames.length];
    const [ax, ay] = ANCHOR[side];
    const [x, y] = this.world.toScreenGlobalH(this.gu, this.gv, this.h);
    const lu = this.gu - this.world.cx * C, lv = this.gv - this.world.cy * C;
    this.strips.forEach((s, k) => {
      if (!fr[k]) { s.visible = false; return; }
      s.texture = fr[k];
      s.position.set(x - ax + k * STRIP, y - ay);
      // głębokość muru pod środkiem paska (przesunięcie ekranowe = przesunięcie wzdłuż u) – przed ścianą klifu
      const du = k * STRIP + STRIP / 2 - ax;
      s.zIndex = Math.round(depthOf(lu + du, lv) + 3) * 10 + 7;
    });
  }
}
