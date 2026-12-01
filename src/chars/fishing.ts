// Łowienie ryb wędką – port make_fishing.py z paczki glastemia_lowienie_ryb (tools/fishing_pack/): do klatki stania
// postaci gracza (bez broni i tarczy) dorysowane są wędka, żyłka, spławik, kręgi na wodzie, plusk i ryba.
// Komórka 192×144, kotwica stóp (96, 100); 19 klatek: zarzut 0–5, czekanie 6–9, branie 10–12, zacięcie i wyciąganie 13–16,
// złowiona 17–18. Widoki od tyłu (N, NE, NW) – wędka, żyłka i ryba za postacią. Wodę rysuje mapa.
import type { FrameData } from './chargen';

export const FISH_CW = 192, FISH_CH = 144, FISH_FEET: [number, number] = [96, 100];
type RGB = [number, number, number];

const FWD: Record<string, [number, number]> = {
  S: [0.62, 0.78], SE: [0.71, 0.71], E: [1, 0], NE: [0.71, -0.71], N: [0.62, -0.78], NW: [-0.71, -0.71], W: [-1, 0], SW: [-0.71, 0.71],
};
const OUT: RGB = [22, 16, 18];
const ROD: RGB[] = [[60, 36, 20], [104, 66, 34], [150, 104, 56]];
const LINE: RGB = [226, 228, 220];
const BOB: RGB[] = [[200, 40, 40], [240, 90, 80], [246, 244, 236]];
const RIP: RGB = [210, 236, 246];
const FISH: RGB[] = [[40, 70, 96], [84, 130, 160], [150, 196, 214], [226, 240, 246], [230, 110, 60]];
const ROD_LEN = 40, CAST_D = 66;

type Bob = ['tip'] | ['fly', number] | ['water', number] | null;
interface Fx { splash?: number; ripple?: number; taut?: boolean; fish?: number; hang?: number }
/** (czas klatki s, uniesienie wędki °, spławik, efekty) – jak FRAMES w make_fishing.py */
const FRAMES: [number, number, Bob, Fx][] = [
  [0.25, 40, ['tip'], {}], [0.2, 115, ['tip'], {}], [0.12, 60, ['fly', 0.1], {}], [0.1, 25, ['fly', 0.45], {}], [0.12, 22, ['fly', 0.85], {}],
  [0.15, 25, ['water', 0], { splash: 0, ripple: 2 }],
  [0.4, 28, ['water', 0], { ripple: 4 }], [0.4, 30, ['water', 1], { ripple: 7 }], [0.4, 29, ['water', 0], { ripple: 10 }], [0.4, 27, ['water', 0], {}],
  [0.12, 24, ['water', 2], { ripple: 3 }], [0.12, 20, ['water', 4], { ripple: 6, splash: 0 }], [0.1, 22, ['water', 3], { ripple: 9 }],
  [0.12, 80, ['water', 2], { taut: true, splash: 1 }],
  [0.15, 75, null, { taut: true, fish: 0.15, splash: 2, ripple: 5 }], [0.15, 80, null, { taut: true, fish: 0.6, ripple: 9 }], [0.15, 68, null, { taut: true, fish: 1 }],
  [0.45, 62, null, { hang: 0 }], [0.5, 60, null, { hang: 1 }],
];
export const FISH_FRAME_TIME = FRAMES.map((f) => f[0]);
/** złowiona ryba – domyślna oś paczki (6,0 s) */
export const FISH_CATCH = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
/** ryba uciekła (fishing.js, caught: false): branie, zacięcie, pusta żyłka – dopełnione czekaniem do ok. 6 s */
export const FISH_ESCAPE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 6, 7, 8, 9, 10, 11, 12, 13, 7, 8, 9, 6];
export const fishTimeline = (seq: number[]) => seq.reduce((a, i) => a + FISH_FRAME_TIME[i], 0);
/** spławik na wodzie względem stóp (piksele ekranu) dla kierunku */
export const bobberOffset = (d: string): [number, number] => { const [fx, fy] = FWD[d] ?? FWD.S; return [fx * CAST_D, fy * 0.5 * CAST_D]; };

class Canvas {
  px = new Uint8ClampedArray(FISH_CW * FISH_CH * 4);
  put(x: number, y: number, c: RGB, a = 255) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= FISH_CW || y >= FISH_CH) return;
    const o = (y * FISH_CW + x) * 4;
    this.px[o] = c[0]; this.px[o + 1] = c[1]; this.px[o + 2] = c[2]; this.px[o + 3] = a;
  }
  on(x: number, y: number) { return this.px[(y * FISH_CW + x) * 4 + 3] > 0; }
}

const ground = (fx: number, fy: number, d: number): [number, number] => [fx * d, fy * 0.5 * d];
function rodTip(hand: [number, number], d: string, elev: number): [number, number] {
  const [fx, fy] = FWD[d], e = (elev * Math.PI) / 180;
  const [gx, gy] = ground(fx, fy, ROD_LEN * Math.cos(e));
  return [hand[0] + gx, hand[1] + gy - ROD_LEN * Math.sin(e)];
}
function drawRod(L: Canvas, hand: [number, number], tip: [number, number]) {
  const n = Math.floor(Math.max(Math.abs(tip[0] - hand[0]), Math.abs(tip[1] - hand[1]))) + 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = hand[0] + (tip[0] - hand[0]) * t, y = hand[1] + (tip[1] - hand[1]) * t;
    L.put(x, y, t < 0.18 ? ROD[0] : t < 0.7 ? ROD[1] : ROD[2]);
    if (t < 0.35) L.put(x + 1, y, t < 0.18 ? ROD[0] : ROD[1]);
  }
  const rx = hand[0] + (tip[0] - hand[0]) * 0.12, ry = hand[1] + (tip[1] - hand[1]) * 0.12;
  for (const [dx, dy] of [[0, 1], [1, 1], [0, 2], [1, 2]]) L.put(rx + dx, ry + dy, dy === 1 ? [150, 156, 170] : [96, 100, 112]);
}
function drawLine(L: Canvas, tip: [number, number], end: [number, number], sag: number) {
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    L.put(tip[0] + (end[0] - tip[0]) * t, tip[1] + (end[1] - tip[1]) * t + sag * 4 * t * (1 - t), LINE, 220);
  }
}
function bobber(L: Canvas, p: [number, number], sink = 0) {
  const x = Math.round(p[0]), y = Math.round(p[1]);
  const pts: [number, number, RGB][] = [[0, -2, BOB[1]], [-1, -1, BOB[0]], [0, -1, BOB[1]], [1, -1, BOB[0]], [-1, 0, BOB[2]], [0, 0, BOB[2]],
    [1, 0, BOB[2]], [0, 1, BOB[2]], [0, -3, [40, 30, 30]]];
  for (const [dx, dy, c] of pts) if (dy + sink <= 1) L.put(x + dx, y + dy + sink, c);
}
function ripple(L: Canvas, p: [number, number], r: number, a: number) {
  const N = Math.floor(2 * Math.PI * r * 1.5) + 8;
  for (let i = 0; i < N; i++) {
    const t = (2 * Math.PI * i) / N;
    if (r > 4 && Math.floor(t * 4) % 3 === 0) continue;
    L.put(p[0] + r * Math.cos(t), p[1] + 2 + r * 0.38 * Math.sin(t), RIP, a);
  }
}
function splash(L: Canvas, p: [number, number], k: number) {
  const s: [number, number][] = [[-3, 3], [-1, 5], [1, 6], [3, 4], [0, 7], [-4, 2], [4, 2]];
  s.forEach(([dx, h], i) => {
    if (i > 2 + k) return;
    L.put(p[0] + dx * (1 + 0.3 * k), p[1] - h * (0.6 + 0.4 * k) + k, RIP);
    L.put(p[0] + dx * (1 + 0.3 * k), p[1] - h * (0.6 + 0.4 * k) + k + 1, [160, 210, 230]);
  });
}
const FISH_ROWS = ['..ooo...', '.ohhbbo.o', 'obbbbbboo', '.obbbdo.o', '..ooo...'];
function fish(L: Canvas, p: [number, number], flip: boolean, vertical: boolean, wig: number) {
  const cmap: Record<string, RGB> = { o: FISH[0], h: FISH[3], b: FISH[1], d: FISH[2] };
  FISH_ROWS.forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch === '.') return;
    if (vertical) L.put(p[0] - 2 + j + (i > 5 ? wig : 0), p[1] + (flip ? r.length - 1 - i : i), cmap[ch]);
    else L.put(p[0] + (flip ? r.length - 1 - i : i) - 4, p[1] + j - 2, cmap[ch]);
  }));
  if (vertical) L.put(p[0], p[1] + 1, [20, 20, 20]); else L.put(p[0] + (flip ? -2 : 2), p[1] - 1, [20, 20, 20]);
}
function outline(L: Canvas) {
  const m = new Uint8Array(FISH_CW * FISH_CH);
  for (let k = 0; k < m.length; k++) m[k] = L.px[k * 4 + 3] ? 1 : 0;
  for (let y = 0; y < FISH_CH; y++) for (let x = 0; x < FISH_CW; x++) {
    if (m[y * FISH_CW + x]) continue;
    if ((x > 0 && m[y * FISH_CW + x - 1]) || (x < FISH_CW - 1 && m[y * FISH_CW + x + 1]) || (y > 0 && m[(y - 1) * FISH_CW + x]) || (y < FISH_CH - 1 && m[(y + 1) * FISH_CW + x])) L.put(x, y, OUT);
  }
}

/** 19 klatek łowienia dla kierunku: body – klatka stania (kotwica w stopach), hand – prawa dłoń względem stóp */
export function fishingFrames(body: FrameData, hand: [number, number], d: string, skin: RGB[]): FrameData[] {
  const [FX, FY] = FISH_FEET, back = d.startsWith('N');
  const h: [number, number] = [FX + hand[0], FY + hand[1]];
  const [gx, gy] = bobberOffset(d), water: [number, number] = [FX + gx, FY + gy];
  return FRAMES.map(([, elev, bob, fx]) => {
    const c = new Canvas(), gear = new Canvas(), lines = new Canvas(), wfx = new Canvas();
    // postać
    for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) {
      const s = (y * body.w + x) * 4;
      if (!body.px[s + 3]) continue;
      c.put(FX - body.ax + x, FY - body.ay + y, [body.px[s], body.px[s + 1], body.px[s + 2]], body.px[s + 3]);
    }
    const tip = rodTip(h, d, elev);
    if (fx.ripple != null) ripple(wfx, water, fx.ripple, fx.ripple < 8 ? 200 : 130);
    if (fx.splash != null) splash(wfx, water, fx.splash);
    if (bob) {
      if (bob[0] === 'tip') { const end: [number, number] = [tip[0], tip[1] + 6]; drawLine(lines, tip, end, 0); bobber(gear, end); }
      else if (bob[0] === 'fly') {
        const t = bob[1], end: [number, number] = [tip[0] + (water[0] - tip[0]) * t, tip[1] + (water[1] - tip[1]) * t - 22 * 4 * t * (1 - t)];
        drawLine(lines, tip, end, 4); bobber(gear, end);
      } else { drawLine(lines, tip, water, fx.taut ? 0 : 6); bobber(wfx, water, bob[1]); }
    }
    if (fx.fish != null) {
      const t = fx.fish, p: [number, number] = [water[0] + (tip[0] - water[0]) * t, water[1] + (tip[1] + 4 - water[1]) * t - 16 * 4 * t * (1 - t)];
      drawLine(lines, tip, p, 0);
      if (t >= 1) fish(gear, [p[0], p[1] + 1], false, true, 0); else fish(gear, p, water[0] > tip[0], false, 0);
    }
    if (fx.hang != null) {
      const p: [number, number] = [tip[0], tip[1] + 6];
      drawLine(lines, tip, p, 0);
      fish(gear, [p[0], p[1] + 1], !!fx.hang, true, fx.hang ? 1 : -1);
    }
    drawRod(gear, h, tip);
    // pięść na rękojeści
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) gear.put(h[0] + dx - 1, h[1] + dy - 1, dy === 0 ? skin[0] : skin[1]);
    outline(gear);
    // żyłka tam, gdzie nie ma wędki; efekty wody – pod postacią; sprzęt przed postacią (od tyłu – za nią)
    for (let k = 3; k < c.px.length; k += 4) {
      const src = gear.px[k] ? gear : lines.px[k] ? lines : null;
      const cOn = c.px[k] > 0;
      if (wfx.px[k] && !cOn) { c.px[k - 3] = wfx.px[k - 3]; c.px[k - 2] = wfx.px[k - 2]; c.px[k - 1] = wfx.px[k - 1]; c.px[k] = wfx.px[k]; continue; }
      if (src && (!back || !cOn)) { c.px[k - 3] = src.px[k - 3]; c.px[k - 2] = src.px[k - 2]; c.px[k - 1] = src.px[k - 1]; c.px[k] = src.px[k]; }
    }
    return { w: FISH_CW, h: FISH_CH, ax: FX, ay: FY, px: c.px };
  });
}
