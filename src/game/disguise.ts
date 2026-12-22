// Kamuflaż łowcy: element otoczenia pasujący do krainy (krzak, głaz, nagrobek, beczka) – pixel art rysowany kodem, kotwica w stopach.
import { Texture } from 'pixi.js';

export type DisguiseKind = 'bush' | 'rock' | 'grave' | 'barrel' | 'stump';
const KIND: Record<string, DisguiseKind> = {
  meadow: 'bush', forest: 'bush', river: 'bush', hills: 'rock', crags: 'rock', pass: 'rock', peaks: 'rock', hollows: 'stump', darkforest: 'stump',
  cemetery: 'grave', ruins: 'grave', desert: 'rock', town: 'barrel', port: 'barrel', sea: 'rock', dungeon: 'rock', interior: 'barrel',
};
const W = 44, H = 40;
const cache = new Map<DisguiseKind, Texture>();

function draw(kind: DisguiseKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d')!, px = (a: number, b: number, w: number, h: number, col: string) => { x.fillStyle = col; x.fillRect(Math.round(a), Math.round(b), w, h); };
  /** bryła z cieniowaniem od lewej góry */
  const blob = (cx: number, cy: number, rx: number, ry: number, pal: string[]) => {
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
      if ((i / rx) ** 2 + (j / ry) ** 2 > 1) continue;
      const l = (i / rx) * 0.6 + (j / ry) * 0.9 + (((i * 7 + j * 13) % 5) - 2) * 0.08;
      px(cx + i, cy + j, 1, 1, pal[l < -0.55 ? 0 : l < 0 ? 1 : l < 0.6 ? 2 : 3]);
    }
  };
  if (kind === 'bush') {
    const g = ['#8ab850', '#5e9440', '#3e7034', '#28502c'];
    blob(12, 27, 10, 9, g); blob(32, 28, 10, 8, g); blob(22, 21, 13, 13, g);
    for (const [a, b] of [[16, 15], [26, 19], [11, 25], [33, 26], [21, 27], [29, 12]]) px(a, b, 2, 2, '#d84a4a');
  } else if (kind === 'rock') {
    const g = ['#b4b0a8', '#8a8780', '#66645f', '#454348'];
    blob(21, 24, 17, 13, g); blob(34, 30, 8, 6, g);
    for (let i = 0; i < 8; i++) px(17 + i, 18 + Math.abs(i - 3), 1, 1, '#3a383c');
    px(8, 33, 9, 2, '#5a7a3a'); px(26, 34, 6, 2, '#4a6a34');
  } else if (kind === 'stump') {
    for (let j = 14; j < 36; j++) for (let i = 10; i < 34; i++) px(i, j, 1, 1, i < 15 ? '#7a5636' : i < 25 ? '#5e4028' : '#3e2a1e');
    blob(22, 14, 12, 5, ['#d0a878', '#b88e5e', '#a07848', '#7a5836']);
    for (const r of [3, 7]) for (let k = 0; k < 40; k++) px(22 + Math.cos(k * 0.157) * r, 14 + Math.sin(k * 0.157) * r * 0.42, 1, 1, '#7a5836');
    px(5, 33, 8, 3, '#4e3624'); px(31, 33, 9, 3, '#3a281c');
  } else if (kind === 'grave') {
    for (let j = 6; j < 36; j++) { const hw = j < 14 ? Math.round(Math.sqrt(100 - ((14 - j) * 1.2) ** 2)) : 10; for (let i = -hw; i <= hw; i++) px(21 + i, j, 1, 1, i < -hw + 2 ? '#a8a8b0' : i > hw - 4 ? '#4c4c58' : '#7c7c88'); }
    px(17, 16, 9, 1, '#4c4c58'); px(17, 20, 9, 1, '#4c4c58'); px(18, 24, 6, 1, '#4c4c58'); px(8, 34, 27, 3, '#4a5a34');
  } else {
    for (let j = 8; j < 37; j++) { const hw = 10 + Math.round(Math.sin(((j - 8) / 29) * Math.PI) * 3); for (let i = -hw; i <= hw; i++) px(22 + i, j, 1, 1, (i + 20) % 6 === 0 ? '#4a2e1a' : i < -4 ? '#b07a46' : i < 5 ? '#8e5e34' : '#643e24'); }
    for (const j of [13, 31]) px(10, j, 25, 2, '#5a5e6a');
    blob(22, 9, 10, 3, ['#c08a54', '#a87444', '#8e5e34', '#643e24']);
  }
  return c;
}

export function disguiseFor(biome: string): Texture {
  const k = KIND[biome] ?? 'bush';
  let t = cache.get(k);
  if (!t) {
    // kontur 1 px jak u postaci
    const src = draw(k), c = document.createElement('canvas');
    c.width = W + 2; c.height = H + 2;
    const x = c.getContext('2d')!;
    for (const [a, b] of [[0, 1], [2, 1], [1, 0], [1, 2]]) x.drawImage(src, a, b);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#161012'; x.fillRect(0, 0, W + 2, H + 2);
    x.globalCompositeOperation = 'source-over'; x.drawImage(src, 1, 1);
    t = Texture.from(c); t.source.scaleMode = 'nearest';
    cache.set(k, t);
  }
  return t;
}
