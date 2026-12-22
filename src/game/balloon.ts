// Balon bojowy w świecie (paczka 04_maszyny_obleznicze, assets/art/siege/mob_balon_*): kosz z tyłu, postać, kosz z przodu.
// Zasady – src/logic/balloon.ts; sterowanie składa gra (src/main.ts), inni gracze – src/game/players.ts.
import { Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { assetUrl } from '../assets';
import { BALANCE } from '../data/balance';
import { FLY_Z } from '../entities/actors';
import type { Vec } from '../logic/combat';
import { depthOf } from '../world/view';
import type { World } from '../world/world';

const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
interface Meta { cell: [number, number]; feet_anchor: [number, number]; frames: number; crew_slots_px_per_frame: Record<string, [number, number][][]> }
let meta: Meta | null = null;
const back: Partial<Record<string, Texture[]>> = {}, front: Partial<Record<string, Texture[]>> = {};
let loading: Promise<void> | null = null;
/** arkusze wczytywane dopiero przy pierwszym balonie w świecie */
export function loadBalloon(): Promise<void> {
  loading ??= (async () => {
    const m = (await (await fetch(assetUrl('art/siege/balon.json'))).json()) as Meta, [W, H] = m.cell;
    const cut = async (name: string) => {
      const img = new Image();
      img.src = assetUrl(`art/siege/${name}.png`);
      await img.decode();
      const t = Texture.from(img);
      t.source.scaleMode = 'nearest';
      return Array.from({ length: m.frames }, (_, k) => new Texture({ source: t.source, frame: new Rectangle(k * W, 0, W, H) }));
    };
    await Promise.all(DIRS.map(async (d) => { back[d] = await cut(`mob_balon_${d}`); front[d] = await cut(`mob_balon_${d}_przod`); }));
    meta = m;
  })().catch((e) => { console.warn('Balon niedostępny', e); loading = null; });
  return loading;
}
export const balloonReady = () => !!meta;
/** uniesienie stóp postaci nad punkt ziemi pod balonem: środek podłogi kosza w danej klatce (px, bez wysokości lotu) */
export function basketLift(dir: string, k: number): number {
  const s = meta?.crew_slots_px_per_frame[dir]?.[k];
  return s ? Math.round(-s.reduce((a, [, y]) => a + y, 0) / s.length) : 44;
}

/** to, co widać: punkt ziemi (globalnie) albo gotowe miejsce na ekranie, kierunek, klatka, wysokość */
export interface BalloonLook { g: Vec; dir: string; k: number; alt: number; /** ekran (px obrazu świata) – gdy zna je postać w koszu */ at?: [number, number]; /** wytrzymałość 0–1 (pasek, gdy uszkodzony) */ hp?: number }

export class BalloonView {
  private readonly b = new Sprite();
  private readonly f = new Sprite();
  private readonly shadow = new Graphics();
  private readonly bar = new Graphics();
  constructor(private readonly world: World) {
    this.shadow.ellipse(0, 0, 58, 26).fill({ color: 0x000000, alpha: 0.26 });
    this.hide();
  }
  private hide() { this.b.visible = this.f.visible = this.shadow.visible = this.bar.visible = false; }
  draw(l: BalloonLook | null) {
    const W = this.world, C = W.size;
    if (!l || !meta || W.inInterior || !W.isLoaded(Math.floor(l.g[0] / C), Math.floor(l.g[1] / C))) { this.hide(); return; }
    if (this.b.parent !== W.layer) W.layer.addChild(this.shadow, this.b, this.f, this.bar);
    const d = back[l.dir] ? l.dir : 'S', [x, y] = l.at ?? W.toScreenGlobal(l.g[0], l.g[1]);
    const z = Math.round(depthOf(l.g[0] - W.cx * C, l.g[1] - W.cy * C)) * 10, fly = l.alt > 4;
    this.b.texture = back[d]![l.k]; this.f.texture = front[d]![l.k];
    for (const s of [this.b, this.f]) {
      s.visible = true;
      s.anchor.set(meta.feet_anchor[0] / meta.cell[0], meta.feet_anchor[1] / meta.cell[1]);
      s.position.set(x, y - l.alt);
    }
    this.b.zIndex = fly ? FLY_Z - 1 : z + 5; this.f.zIndex = fly ? FLY_Z + 1 : z + 8;
    this.bar.visible = l.hp != null && l.hp < 1;
    if (this.bar.visible) {
      this.bar.clear().rect(-27, 0, 54, 6).fill(0x0a0706).rect(-26, 1, Math.max(1, Math.round(52 * l.hp!)), 4).fill(0xe0a838);
      this.bar.position.set(Math.round(x), Math.round(y - l.alt - meta.feet_anchor[1] + 4));
      this.bar.zIndex = FLY_Z + 2;
    }
    this.shadow.visible = true;
    this.shadow.position.set(x, y);
    this.shadow.scale.set(1 - 0.35 * Math.min(1, l.alt / BALANCE.balloon.alt));
    this.shadow.zIndex = z - 40;
  }
  destroy() { this.b.destroy(); this.f.destroy(); this.shadow.destroy(); this.bar.destroy(); }
}
