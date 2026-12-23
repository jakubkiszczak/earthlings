// Postacie Tornemii: kusznicy na murze (człowiek w kolczudze i hełmie z kuszą rysowaną kodem) i elf Loftus (czarodziej z laską).
import { normalizeLook } from '../logic/character';
import type { FrameData } from './chargen';
import { dollReady, playerSheet, PlayerSheet, prepareLook } from './doll';
import { DIRS8, type Dir8 } from './paperdoll';

const XBOW = { race: 'human' as const, cls: 'hunter' as const, ...normalizeLook('human', { gender: 'male', skin: 'warm', hairColor: 'darkbrown', beard: 'none' }) };
const LOFTUS = { race: 'elf' as const, cls: 'wizard' as const, ...normalizeLook('elf', { gender: 'male', skin: 'fair', hairColor: 'platinum' }) };
const XGEAR = { weapon: 0, shield: 0, armor: 2, legs: 2, helm: 2, boots: 2, gloves: 1 };
const LGEAR = { weapon: 3, shield: 0, armor: 3, legs: 2, helm: 0, boots: 2, gloves: 0, wkind: 'staff' as const };

const DIR: Record<Dir8, [number, number]> = { S: [0, 0.62], SE: [0.92, 0.4], E: [1, 0], NE: [0.92, -0.4], N: [0, -0.62], NW: [-0.92, -0.4], W: [-1, 0], SW: [-0.92, 0.4] };
type Px = Map<string, string>;
/** kusza trzymana oburącz przed piersią, skierowana w stronę d: łoże, stalowe łęczysko, cięciwa, bełt; ciemny obrys */
function crossbow(d: Dir8): Px {
  const [dx, dy] = DIR[d], out: Px = new Map(), X = dx * 4, Y = -25 + (dy < 0 ? -3 : 1);
  const put = (x: number, y: number, c: string) => out.set(`${Math.round(x)},${Math.round(y)}`, c);
  const L = Math.hypot(dx, dy), ax = dx / L, ay = dy / L, wide = Math.abs(dx) < 0.1 ? 11 : 7, bx = Math.abs(dx) < 0.1 ? 1 : -ay * 0.5 + (dx === 0 ? 1 : 0), by = Math.abs(dx) < 0.1 ? 0 : 1;
  for (let t = -9 * L; t <= 12 * L; t += 0.5) { put(X + ax * t, Y + ay * t, t < 3 ? '#8a5a30' : '#a8703c'); put(X + ax * t, Y + ay * t + 1, '#5a3820'); }
  const fx = X + ax * 9 * L, fy = Y + ay * 9 * L;
  for (let k = -wide; k <= wide; k++) {
    const c = (k * k) / (wide * wide) * 4;
    put(fx + bx * k - ax * c, fy + by * k * (by ? 1 : 0) - ay * c, Math.abs(k) > wide - 2 ? '#8a8894' : '#d4d8e4');
    put(fx + bx * k - ax * 4.6, fy + by * k * (by ? 1 : 0) - ay * 4.6, '#e8dcc0');
  }
  for (let t = 4; t <= 13; t++) put(X + ax * t * L, Y + ay * t * L - 1, t > 11 ? '#f4f8fc' : '#c8b088');
  for (const k of [...out.keys()]) {
    const [x, y] = k.split(',').map(Number);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = `${x + a},${y + b}`; if (!out.has(n)) out.set(n, '#1c141a'); }
  }
  return out;
}

let xbow: PlayerSheet | null = null, loftus: PlayerSheet | null = null;
/** wczytuje warstwy wyglądu i składa arkusze (raz) */
export async function loadCityFolk(): Promise<void> {
  if (!dollReady() || xbow) return;
  await Promise.all([prepareLook(XBOW), prepareLook(LOFTUS)]);
  loftus = playerSheet(LOFTUS, LGEAR);
  const base = playerSheet(XBOW, XGEAR), ctx = base.image.getContext('2d')!, names: string[] = [], data = new Map<string, FrameData>(), PAD = 16;
  for (const d of DIRS8) for (const k of [0, 1]) {
    const n = `hero_${d}_idle${k}`, [x, y, w, h, ax, ay] = base.frame(n), src = ctx.getImageData(x, y, w, h).data;
    const W = w + PAD * 2, px = new Uint8ClampedArray(W * h * 4), behind = d[0] === 'N', bow = crossbow(d);
    const draw = () => {
      for (const [key, c] of bow) {
        const [a, b] = key.split(',').map(Number), i = ax + PAD + a, j = ay + b + k;
        if (i >= 0 && j >= 0 && i < W && j < h) px.set([parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255], (j * W + i) * 4);
      }
    };
    if (behind) draw();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = (j * w + i) * 4; if (src[s + 3]) px.set(src.subarray(s, s + 4), (j * W + i + PAD) * 4); }
    if (!behind) draw();
    names.push(n);
    data.set(n, { w: W, h, ax: ax + PAD, ay, px });
  }
  base.destroy();
  xbow = new PlayerSheet({ names, data });
}
export const crossbowSheet = () => xbow;
export const loftusSheet = () => loftus;
