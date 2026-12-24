// Mgła na krańcu świata (zamiast urwiska w pustkę): za końcem morza (`seaEnd`) woda ciągnie się dalej, ale przykrywa ją
// gęsta mgła (chmury pixel art kodem, powoli dryfują). Skraj bez żadnej linii: falująca krawędź i rozrzucone kłęby, coraz
// rzadsze w stronę bohatera. Na Open Sea mgła stoi od północy, zachodu i wschodu – aż do wybrzeża pustyni. Rysowane w warstwie
// `World.fogLayer`: nad terenem i wodą, pod obiektami.
import { Container, Graphics, Sprite, Texture, TilingSprite } from 'pixi.js';
import type { World } from '../world/world';

/** odcinek skraju (globalnie) i kierunek, w którym leży mgła */
interface Edge { a: [number, number]; b: [number, number]; n: [number, number]; /** mgła kończy się na lądzie (góry) – bez przedłużenia za koniec b */ stop?: boolean }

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

/** kłęby mgły: elipsa 64×32 z szumem, brzeg ginie w ditheringu */
function puffTextures(): Texture[] {
  const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  return [0, 1, 2, 3].map((k) => {
    const W = 72, H = 36, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!, img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (x - W / 2 + 0.5) / (W / 2), dy = (y - H / 2 + 0.5) / (H / 2);
      const n = Math.sin(x * 0.21 + k * 2.1) * 0.16 + Math.sin(y * 0.37 + x * 0.11 + k * 4.3) * 0.16 + Math.sin(x * 0.47 - y * 0.29 + k) * 0.08;
      const d = 1 - Math.hypot(dx, dy) + n * 0.8;
      if (d * 2.2 < (B[y % 4][x % 4] + 0.5) / 16) continue;
      const o = (y * W + x) * 4, lit = d > 0.62 ? [246, 250, 252] : d > 0.36 ? [222, 236, 244] : [196, 218, 232];
      img.data[o] = lit[0]; img.data[o + 1] = lit[1]; img.data[o + 2] = lit[2]; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = Texture.from(c);
    t.source.scaleMode = 'nearest';
    return t;
  });
}

/** kłęby przed skrajem: odległość od skraju w stronę morza, odstęp wzdłuż skraju, krycie, skala */
const ROWS = [{ d: -10, step: 34, a: 0.95, k: 2 }, { d: 34, step: 44, a: 0.75, k: 2 }, { d: 84, step: 62, a: 0.5, k: 2 }, { d: 140, step: 96, a: 0.32, k: 1 }];
/** kłęby rysowane tylko w tym promieniu od bohatera (teksele) */
const NEAR = 1150;
const WAVE = 32;

export class FogBank {
  readonly view = new Container();
  private readonly clouds: TilingSprite;
  private readonly clouds2: TilingSprite;
  private readonly mask = new Graphics();
  private readonly puffs = new Container();
  private readonly tex = puffTextures();

  constructor(private readonly world: World) {
    const tex = cloudTexture();
    this.clouds = new TilingSprite({ texture: tex, width: 8000, height: 6000 });
    this.clouds2 = new TilingSprite({ texture: tex, width: 8000, height: 6000 });
    this.clouds2.alpha = 0.55;
    this.clouds2.tileScale.set(2);
    const body = new Container();
    body.addChild(this.clouds, this.clouds2);
    body.mask = this.mask;
    this.view.addChild(this.mask, body, this.puffs);
    world.fogLayer.addChild(this.view);
  }

  /** skraje mgły dla bieżącej komórki */
  private edges(): Edge[] {
    const w = this.world, C = w.size, [g0, g1] = w.info.span ?? [0, w.gridSize];
    if (w.inInterior) return [];
    const T = w.info.tornemia;
    if (T && w.inTornemia) {                                             // stolica z okolicami: mgła dookoła całego obszaru
      const u0 = T.land.cx * C, v0 = T.land.cy * C, u1 = u0 + T.land.w * C, v1 = v0 + T.land.h * C;
      return [{ a: [u0, v0], b: [u1, v0], n: [0, -1] }, { a: [u0, v1], b: [u1, v1], n: [0, 1] }, { a: [u0, v0], b: [u0, v1], n: [-1, 0] }, { a: [u1, v0], b: [u1, v1], n: [1, 0] }];
    }
    if (w.isolated) {
      const B = w.info.fogBank ?? { cx: w.cx, cy: w.cy }, u0 = B.cx * C, u1 = u0 + (B.w ?? 1) * C, v0 = B.cy * C, end = v0 + (B.h ?? 1) * C, k = w.info.bankCoast ?? { w: end, e: end };
      return [{ a: [u0, v0], b: [u1, v0], n: [0, -1] }, { a: [u0, v0], b: [u0, k.w], n: [-1, 0], stop: true }, { a: [u1, v0], b: [u1, k.e], n: [1, 0], stop: true }];
    }
    const W0 = g0 * C, S = g1 * C, V = S - C, end = w.info.seaEnd ?? S, e = w.info.fogEdge ?? { w: V, e: V };
    return [{ a: [W0, end], b: [S, end], n: [0, 1] }, { a: [W0, e.w], b: [W0, end], n: [-1, 0] }, { a: [S, e.e], b: [S, end], n: [1, 0] }];
  }

  /** bohater (globalnie) – kłęby tylko w jego okolicy */
  update(t: number, hero: [number, number]) {
    const w = this.world, edges = this.edges();
    this.view.visible = edges.length > 0;
    if (!this.view.visible) return;
    const h = w.info.seaH ?? 44;
    const P = (u: number, v: number) => w.toScreenGlobalH(u, v, h);
    const m = this.mask.clear();
    let used = 0;
    for (const { a, b, n, stop } of edges) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const mid = (hero[0] - a[0]) * d[0] + (hero[1] - a[1]) * d[1];                      // rzut bohatera na skraj
      // falująca krawędź gęstej mgły, dalej w głąb – pełne krycie (rogi: pas dłuższy o FAR)
      const pts: number[] = [];
      const out = (s: number, k: number) => P(a[0] + d[0] * s + n[0] * k, a[1] + d[1] * s + n[1] * k);
      pts.push(...out(-FAR, 0));
      const s0 = Math.max(0, Math.floor((mid - NEAR) / WAVE) * WAVE), s1 = Math.min(L, mid + NEAR);
      for (let s = s0; s <= s1; s += WAVE) pts.push(...out(s, Math.sin(s * 0.031 + t * 0.35) * 14 + Math.sin(s * 0.083 - t * 0.22) * 9));
      const E = stop ? L : L + FAR;
      pts.push(...out(E, 0), ...out(E, FAR), ...out(-FAR, FAR));
      m.poly(pts).fill(0xffffff);
      if (Math.abs((hero[0] - a[0]) * n[0] + (hero[1] - a[1]) * n[1]) > NEAR) continue;
      ROWS.forEach((row, ri) => {
        const i0 = Math.max(0, Math.ceil((mid - NEAR) / row.step)), i1 = Math.min(Math.floor(L / row.step), Math.floor((mid + NEAR) / row.step));
        for (let i = i0; i <= i1; i++) {
          const q = Math.sin(i * 12.9898 + ri * 78.233 + n[0] * 3 + n[1] * 7) * 43758.5453, rnd = q - Math.floor(q);
          const s = i * row.step + (rnd - 0.5) * row.step + Math.sin(t * 0.16 + rnd * 40) * 22;
          const k = -row.d + (rnd * 7 % 1 - 0.5) * 34 + Math.sin(t * 0.23 + i * 1.7) * 10;
          let sp = this.puffs.children[used] as Sprite | undefined;
          if (!sp) { sp = new Sprite(this.tex[0]); sp.anchor.set(0.5); this.puffs.addChild(sp); }
          used++;
          const [x, y] = out(s, k);
          sp.texture = this.tex[Math.floor(rnd * 97) % 4];
          sp.position.set(Math.round(x), Math.round(y));
          sp.scale.set(row.k);
          sp.alpha = row.a * (0.85 + 0.15 * Math.sin(t * 0.5 + i));
          sp.visible = true;
        }
      });
    }
    for (let i = used; i < this.puffs.children.length; i++) this.puffs.children[i].visible = false;
    // chmury: dryf z wiatrem, druga warstwa wolniej i w większej skali
    const [ox, oy] = P(...hero);
    const fx = Math.round(ox) - 4000, fy = Math.round(oy) - 3000;
    this.clouds.position.set(fx, fy);
    this.clouds2.position.set(fx, fy);
    this.clouds.tilePosition.set(Math.round(t * 6) - fx, Math.round(t * 2) - fy);          // wzór stoi w świecie, nie przy bohaterze
    this.clouds2.tilePosition.set(Math.round(-t * 3) - fx, Math.round(t * 1.5) - fy);
  }
}
