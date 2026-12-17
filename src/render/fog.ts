// Bariera mgły na krańcu świata (zamiast urwiska w pustkę): za linią bariery morze ciągnie się dalej, ale przykrywa je
// gęsta mgła (chmury pixel art kodem, powoli dryfują). Linia bariery – migocząca, jasna smuga na tafli. Kraniec liczony
// w układzie świata: kwadrat 3×3 komórek (za nim mgła tylko w pasie morza, v ≥ 2C) albo – w komórce odosobnionej
// (Fog Bank) – cały jej kwadrat. Rysowane w warstwie `World.fogLayer`: nad terenem i wodą, pod obiektami.
import { Container, Graphics, Texture, TilingSprite } from 'pixi.js';
import type { World } from '../world/world';

type Rect = [number, number, number, number];          // u0, v0, u1, v1 (globalnie)
type Seg = [number, number, number, number];

const FAR = 2400;

/** tekstura chmur: wartości szumu → 4 odcienie bieli i błękitu z przezroczystością, dithering Bayera (pixel art) */
export function cloudTexture(): Texture {
  const W = 256, H = 128;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  // szum wartości z kafelkowaniem (okresowy) – kilka oktaw
  const rnd = (x: number, y: number, s: number) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
  const noise = (x: number, y: number, cell: number, s: number) => {
    const gw = W / cell, gh = H / cell, fx = x / cell, fy = y / cell;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const g = (i: number, j: number) => rnd(((i % gw) + gw) % gw, ((j % gh) + gh) % gh, s);
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) + (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy;
  };
  const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const PAL: [number, number, number, number][] = [
    [150, 190, 214, 150], [188, 214, 230, 200], [222, 236, 244, 228], [246, 250, 252, 240],
  ];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = 0.5 * noise(x, y, 64, 1) + 0.3 * noise(x, y, 32, 2) + 0.2 * noise(x, y, 16, 3);
    const k = Math.max(0, Math.min(3, Math.floor((n - 0.22) * 6 + B[y % 4][x % 4] / 16)));
    const o = (y * W + x) * 4, p = PAL[k];
    img.data[o] = p[0]; img.data[o + 1] = p[1]; img.data[o + 2] = p[2]; img.data[o + 3] = p[3];
  }
  ctx.putImageData(img, 0, 0);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  t.source.addressMode = 'repeat';
  return t;
}

export class FogBank {
  readonly view = new Container();
  private readonly clouds: TilingSprite;
  private readonly clouds2: TilingSprite;
  private readonly mask = new Graphics();
  private readonly line = new Graphics();

  constructor(private readonly world: World) {
    const tex = cloudTexture();
    this.clouds = new TilingSprite({ texture: tex, width: 8000, height: 6000 });
    this.clouds2 = new TilingSprite({ texture: tex, width: 8000, height: 6000 });
    this.clouds2.alpha = 0.55;
    this.clouds2.tileScale.set(2);
    const body = new Container();
    body.addChild(this.clouds, this.clouds2);
    body.mask = this.mask;
    this.view.addChild(this.mask, body, this.line);
    world.fogLayer.addChild(this.view);
  }

  /** prostokąty mgły i odcinki bariery dla bieżącej komórki */
  private shape(): { rects: Rect[]; segs: Seg[] } {
    const w = this.world, C = w.size, [g0, g1] = w.info.span ?? [0, w.gridSize];
    if (w.inInterior) return { rects: [], segs: [] };
    if (w.isolated) {
      const u0 = w.cx * C, v0 = w.cy * C, u1 = u0 + C, v1 = v0 + C;
      return {
        rects: [[u0 - FAR, v0 - FAR, u1 + FAR, v0], [u0 - FAR, v1, u1 + FAR, v1 + FAR], [u0 - FAR, v0, u0, v1], [u1, v0, u1 + FAR, v1]],
        segs: [[u0, v0, u1, v0], [u0, v1, u1, v1], [u0, v0, u0, v1], [u1, v0, u1, v1]],
      };
    }
    const W0 = g0 * C, S = g1 * C, V = S - C, e = w.info.fogEdge ?? { w: V, e: V };
    return {
      rects: [[W0 - FAR, S, S + FAR, S + FAR], [W0 - FAR, V, W0, S], [S, V, S + FAR, S]],
      segs: [[W0, S, S, S], [W0, e.w, W0, S], [S, e.e, S, S]],
    };
  }

  update(t: number) {
    const w = this.world, { rects, segs } = this.shape();
    this.view.visible = rects.length > 0;
    if (!this.view.visible) return;
    const h = w.info.seaH ?? 44;
    const P = (u: number, v: number) => w.toScreenGlobalH(u, v, h);
    const m = this.mask.clear();
    for (const [u0, v0, u1, v1] of rects) {
      const pts = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)].flat();
      m.poly(pts).fill(0xffffff);
    }
    // chmury: dryf z wiatrem, druga warstwa wolniej i w większej skali
    const [ox, oy] = P(w.cx * w.size, w.cy * w.size);
    this.clouds.position.set(ox - 4000, oy - 3000);
    this.clouds2.position.set(ox - 4000, oy - 3000);
    this.clouds.tilePosition.set(Math.round(t * 6), Math.round(t * 2));
    this.clouds2.tilePosition.set(Math.round(-t * 3), Math.round(t * 1.5));
    // bariera: jasna smuga z migoczącymi punktami
    const g = this.line.clear();
    for (const [u0, v0, u1, v1] of segs) {
      const [x0, y0] = P(u0, v0), [x1, y1] = P(u1, v1);
      g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 3, color: 0x9ad8ff, alpha: 0.35 });
      g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 1, color: 0xf0fbff, alpha: 0.9 });
      const L = Math.hypot(u1 - u0, v1 - v0), n = Math.floor(L / 24);
      for (let i = 0; i < n; i++) {
        const ph = (Math.sin(t * 2.4 + i * 1.7) + 1) / 2;
        if (ph < 0.6) continue;
        const k = (i + 0.5) / n, [x, y] = P(u0 + (u1 - u0) * k, v0 + (v1 - v0) * k);
        g.rect(Math.round(x), Math.round(y) - 1 - Math.round(ph * 3), 1, 2).fill({ color: 0xffffff, alpha: ph });
      }
    }
  }
}
