// Fryzury i brody dorysowane kodem na warstwach z paczki (PNG w assets/art/sprites/appearance zostają bez zmian).
// Kształty to kule i „kapsuły” ustawione na głowie w 3D (x – prawa strona postaci, y – przód, z – góra; środek czaszki = 0, promień 11 px),
// więc kitka, warkocz czy loki są w dobrym miejscu w każdym z 8 kierunków. Cieniowanie 6 tonami palety bazowej (światło z lewej-góry),
// kontur dookoła. Kolor – zwykła zamiana palety (recolor).
import type { AnchorFrame, Dir8, Img } from './paperdoll';

type P3 = [number, number, number];
/** kapsuła: od a (promień ra) do b (promień rb); t – przyciemnienie tonu */
interface Cap { a: P3; b: P3; ra: number; rb: number; t?: number }
const c = (a: P3, b: P3, ra: number, rb = ra, t = 0): Cap => ({ a, b, ra, rb, t });
const ball = (a: P3, r: number, t = 0): Cap => ({ a, b: a, ra: r, rb: r, t });
/** punkt na głowie: az – kąt od przodu (stopnie, + w prawo postaci), z – wysokość, r – odległość od osi */
const at = (az: number, z: number, r: number): P3 => [Math.sin((az * Math.PI) / 180) * r, Math.cos((az * Math.PI) / 180) * r, z];
const R = 11;
const ring = (z: number) => Math.sqrt(Math.max(1, R * R - z * z));

const YAW: Record<Dir8, number> = { S: 0, SE: 45, E: 90, NE: 135, N: 180, NW: 225, W: 270, SW: 315 };

// ------------------------------------------------------------------ kształty
/** pasma włosów dookoła głowy (bez twarzy): od kąta a0 na bokach do karku, do wysokości z1 */
function curtain(a0: number, z1: number, r: number, flare: number, end = 0.7): Cap[] {
  const out: Cap[] = [];
  for (let k = 0, n = 9; k < n; k++) {
    const az = a0 + ((360 - 2 * a0) * k) / (n - 1), t = k % 2;
    const top = at(az, 4, ring(4) - 1), mid = at(az, -6, R - 0.5), low = at(az, z1 + (k % 3), R - 1 + flare);
    out.push(c(top, mid, r, r, t), c(mid, low, r, r * end, t));
  }
  return out;
}
/** grzywka: prosta – pasma do brwi; bok – zaczesana na lewo */
const bangs = (z1: number): Cap[] => [-52, -35, -18, 0, 18, 35, 52].map((az, k) => c(at(az, 8, ring(8)), at(az, z1 + (k % 2) * 0.6, R + 0.2), 2.2, 1.7, k % 2));
const sweep = (): Cap[] => [
  c([-5, 6, 9], [6, 9, 6], 3, 2.8), c([6, 9, 6], [11.5, 4, 1], 2.8, 1.6), c([-5, 2, 11], [7, 4, 10], 3.4, 3, 0), c([7, 4, 10], [12.5, 0, 4], 3, 1.6, 1), c([-4, -4, 11], [9, -3, 9], 3, 2.4, 1),
];
/** przedziałek i dwa pasma na skroniach */
const parting = (): Cap[] => [c([1, 8, 8], [8, 7.5, 2], 2.2, 1.8), c([-1, 8, 8], [-8, 7.5, 2], 2.2, 1.8, 1), c([8, 7.5, 2], [10.5, 4, -6], 1.8, 1.7), c([-8, 7.5, 2], [-10.5, 4, -6], 1.8, 1.7, 1)];
/** kitka: gumka wysoko z tyłu, ogon przerzucony na bok (widać ją także z przodu) */
const tail = (low: number, r = 3): Cap[] => [ball([2, -9, 8], 3), c([2, -9, 8], [6, -13, 8], 2.4, r), c([6, -13, 8], [10, -12, 0], r, r + 0.3, 1), c([10, -12, 0], [11, -10, low], r + 0.3, 1.1)];
const bun = (): Cap[] => [ball([0, -5, 13], 5), c([-3, -5, 9.5], [3, -5, 9.5], 1.6, 1.6, 2)];
const SPOTS: [number, number][] = [[0, 90], [25, 58], [-25, 58], [85, 55], [-85, 55], [150, 55], [-150, 55], [0, 34], [32, 30], [-32, 30], [65, 22], [-65, 22], [100, 20], [-100, 20], [135, 18], [-135, 18], [180, 22], [85, -8], [-85, -8], [120, -14], [-120, -14], [155, -16], [-155, -16]];
const onSkull = (az: number, el: number, r: number): P3 => at(az, Math.sin((el * Math.PI) / 180) * r, Math.cos((el * Math.PI) / 180) * r);
const curls = (r: number): Cap[] => SPOTS.map(([az, el], k) => ball(onSkull(az, el, R), r + (k % 3) * 0.5, k % 2));
/** kędzierzawe pasma: łańcuszki kul zamiast prostych włosów */
const ringlets = (a0: number, z1: number): Cap[] => {
  const out: Cap[] = [];
  for (let k = 0; k < 7; k++) { const az = a0 + ((360 - 2 * a0) * k) / 6; for (let z = -2, i = 0; z > z1; z -= 3.6, i++) out.push(ball(at(az + (i % 2 ? 7 : -7), z, R + 0.5), 2.7, (i + k) % 2)); }
  return out;
};
const spikes = (len: number): Cap[] => SPOTS.filter(([, el]) => el > 25).map(([az, el], k) => { const L = len * (k % 3 === 1 ? 0.75 : 1), a = onSkull(az, el, R - 1.5), b = onSkull(az, el, R + L); return c(a, [b[0] * 0.92, b[1] * 0.9 - 1, b[2] + 1.5], 2.9, 0.3, k % 2); });
/** grzebień: od czoła przez czubek do karku (nape – jak nisko) */
const crest = (h: number, nape: number): Cap[] => {
  const out: Cap[] = [];
  for (let el = 32, k = 0; el <= nape; el += 14, k++) {
    const e = (el * Math.PI) / 180, y = Math.cos(e), z = Math.sin(e), L = h * (el < 45 ? 0.6 : el > 140 ? 0.6 : 1);
    out.push(c([0, y * (R - 1), z * (R - 1)], [0, y * (R + L) - 1.5, z * (R + L)], 2.3, 0.9, k % 2));
  }
  return out;
};
const slick = (): Cap[] => [-6, -2, 2, 6].map((x, k) => c([x, 7.5, 8], [x * 0.9, -7, 10.5], 3, 3, k % 2));

/** elementy fryzury; cap – czy zostaje warstwa z paczki ('keep' | 'shave' – podgolona skóra | 'sides' – podgolone boki) */
export function hairShapes(style: string): { caps: Cap[]; base: 'keep' | 'shave' | 'sides' } {
  const [b, m] = style.split(':') as [string, string | undefined];
  const long = b === 'long', pony = b === 'ponytail', bob = b === 'bob', knot = b === 'bun';
  const extra: Cap[] = pony ? tail(-14) : knot ? bun() : [];
  switch (m) {
    case 'curly': return { base: 'keep', caps: [...curls(b === 'buzz' ? 2.4 : b === 'short' ? 3.6 : 3.1), ...(long ? ringlets(68, -19) : bob ? ringlets(66, -10) : []), ...extra] };
    case 'spiky': return { base: 'keep', caps: [...spikes(b === 'buzz' ? 3 : b === 'short' ? 6 : 5), ...(long ? curtain(80, -17, 2.2, 1, 0.3) : bob ? curtain(72, -8, 2.4, 3, 0.3) : []), ...extra] };
    case 'mohawk': return { base: 'shave', caps: [...crest(b === 'buzz' ? 2.5 : long ? 7 : 6, long || pony ? 178 : 150), ...(long ? [c([0, -11, -2], [0, -13, -18], 2.6, 1)] : bob ? [c([0, -11, -1], [0, -12, -9], 2.8, 1.8)] : []), ...extra] };
    case 'undercut': return { base: 'sides', caps: [...slick(), ...(long ? [-4, 0, 4].map((x, k) => c([x, -9, 7], [x * 1.3, -12, -16], 2.8, 1.2, k % 2)) : bob ? [-5, 0, 5].map((x, k) => c([x, -9, 7], [x * 1.3, -12, -7], 2.8, 2, k % 2)) : []), ...extra] };
    case 'fringe': return { base: 'keep', caps: [...bangs(1.5), ...(long ? curtain(66, -18, 2.3, 1) : bob ? curtain(64, -9, 2.7, 1.2, 1) : []), ...extra] };
    case 'swept': return { base: 'keep', caps: [...sweep(), ...(long ? curtain(72, -18, 2.3, 1) : bob ? curtain(70, -9, 2.7, 1.2, 1) : []), ...extra] };
    case 'crop': return { base: 'keep', caps: [...parting(), ...curtain(66, -12, 2.5, 1.6, 1)] };
  }
  if (long) return { base: 'keep', caps: [...parting(), ...curtain(64, -20, 2.4, 1.2)] };
  if (bob) return { base: 'keep', caps: [...parting(), ...curtain(62, -9, 2.8, 1.4, 1)] };
  return { base: 'keep', caps: extra };
}
// ------------------------------------------------------------------ zarost
// Twarz w paczce nie jest czystą bryłą (z profilu widać też drugie oko), więc zarost rysuje się w układzie twarzy danego kierunku:
// punkty względem kotwicy głowy (czubek) – usta, podbródek, kąty żuchwy, baczki – i szerokość wąsa po obu stronach.
interface Face { m: P2; c: P2; l: P2; r: P2; bl?: P2; br?: P2; wl: number; wr: number; /** wysunięcie końca brody */ lean: number }
type P2 = [number, number];
const FACE: Partial<Record<Dir8, Face>> = {
  S: { m: [1, 20], c: [1, 22], l: [-7, 19], r: [9, 19], bl: [-8, 16], br: [9, 16], wl: 4, wr: 4, lean: 0 },
  SE: { m: [4, 19], c: [3, 21], l: [-5, 19], r: [7, 18], bl: [-7, 15], wl: 4, wr: 3, lean: 1 },
  E: { m: [6, 20], c: [4, 22], l: [-4, 19], r: [8, 19], bl: [-5, 16], wl: 4, wr: 2, lean: 2 },
  W: { m: [-5, 20], c: [-2, 23], l: [-8, 19], r: [5, 20], br: [6, 16], wl: 2, wr: 4, lean: -2 },
  SW: { m: [-3, 20], c: [-2, 22], l: [-7, 19], r: [5, 19], br: [6, 16], wl: 3, wr: 4, lean: -1 },
};
/** piksele zarostu: `x,y` względem kotwicy głowy → ton palety (0 cień … 4 blask); pusto – kierunek tyłem albo bez zarostu */
export function beardPixels(style: string, dir: Dir8): Map<string, number> {
  const out = new Map<string, number>(), F = FACE[dir];
  if (!F || style === 'none' || style === 'stubble') return out;
  const put = (x: number, y: number, t: number) => out.set(`${x},${y}`, Math.max(0, Math.min(4, t)));
  const { m, c, l, r } = F, [kind, mod] = style.split(':');
  /** -1 (lewy kąt żuchwy) … 0 (podbródek) … 1 (prawy) */
  const side = (x: number) => (x < c[0] ? (x - c[0]) / (c[0] - l[0]) : (x - c[0]) / (r[0] - c[0]));
  const strand = (x: number, y: number) => ((((x * 2 + (y >> 2)) % 5) + 5) % 5 === 0 ? -1 : 0);
  /** broda wzdłuż żuchwy; len(s) – o ile schodzi poniżej niej */
  const jaw = (len: (k: number) => number) => {
    for (let x = l[0]; x <= r[0]; x++) {
      const k = side(x), a = Math.abs(k), line = k < 0 ? c[1] + (l[1] - c[1]) * a * a : c[1] + (r[1] - c[1]) * a * a;
      const under = Math.abs(x - m[0]) <= 1, top = under ? m[1] + 2 : Math.round(m[1] + 1 - 3 * a * a), end = Math.round(line + len(k));
      for (let y = top; y <= end; y++) put(x, y, (y - top < 2 ? 3 : 2) + strand(x, y) - (k > 0.55 ? 1 : 0) - (end - y < 2 ? 1 : 0));
    }
    // baczki: łączą brodę z włosami
    for (const [p, q, d] of [[F.bl, l, 1], [F.br, r, -1]] as const) if (p) for (let y = p[1]; y <= q[1]; y++) for (const k of [0, 1]) { const x = Math.round(p[0] + ((q[0] - p[0]) * (y - p[1])) / Math.max(1, q[1] - p[1])) + k * d; put(x, y, (d > 0 ? 3 : 1) - k); }
  };
  /** wąs: gruby pod nosem, końce opadają; curl – podkręcone czubki */
  const lip = (thick: boolean, curl: boolean) => {
    const y0 = m[1] - 1;
    for (const [w, d] of [[F.wl, -1], [F.wr, 1]] as const) for (let i = 0; i <= w; i++) {
      const x = m[0] + i * d, y = y0 + (i >= 2 ? 1 : 0), tip = i === w;
      put(x, y, d < 0 ? 3 : 2);
      if (!tip || !curl) put(x, y + 1, i ? 1 : 0);
      if (thick && i < 2) put(x, y - 1, 3);
      if (tip && curl) { put(x + d, y - 1, 2); put(x, y - 1, 3); }
    }
    put(m[0], y0, 1);                                                  // bruzda pod nosem
  };
  /** kosmyk w dół od podbródka: połowa szerokości na górze i na dole */
  const lock = (x0: number, x1: number, y0: number, y1: number, w0: number, w1: number) => {
    for (let y = y0; y <= y1; y++) {
      const t = (y - y0) / Math.max(1, y1 - y0), cx = x0 + (x1 - x0) * t, w = w0 + (w1 - w0) * t;
      for (let x = Math.max(l[0], Math.round(cx - w)); x <= Math.min(r[0], Math.round(cx + w)); x++) put(x, y, (x < cx - w * 0.3 ? 3 : x > cx + w * 0.5 ? 1 : 2) + strand(x, y) - (y1 - y < 2 ? 1 : 0));
    }
  };
  const tip = c[0] + F.lean, half = (r[0] - l[0]) / 2, y = c[1];
  if (kind === 'mustache') {
    lip(true, !mod);
    if (mod === 'horseshoe') for (const [w, d] of [[F.wl, -1], [F.wr, 1]] as const) for (let i = m[1]; i <= y + 2; i++) for (const k of [0, 1]) put(m[0] + (w - k) * d, i, (d < 0 ? 3 : 2) - k - (i > y ? 1 : 0));
  } else if (mod === 'goatee') { lip(false, false); lock(c[0], tip, y - 1, y + 4, Math.min(3, half * 0.4), 0.4); }
  else if (mod === 'chops') {
    for (const [p, q, d] of [[F.bl, l, 1], [F.br, r, -1]] as const) if (p) for (let i = p[1] - 1; i <= q[1] + 2; i++) {
      const t = (i - p[1] + 1) / (q[1] - p[1] + 3), w = 1 + Math.round(t * 3), x0 = Math.round(p[0] + (q[0] - p[0]) * Math.min(1, t * 1.2));
      for (let k = 0; k <= w; k++) put(x0 + k * d, i, 3 - (k > 1 ? 1 : 0) + strand(x0 + k, i) - (d < 0 ? 1 : 0) - (i > q[1] ? 1 : 0));
    }
  } else if (kind === 'medium') { jaw((k) => 2.4 - 1.6 * k * k); lip(false, false); }
  else {
    const full = mod === 'full';
    jaw((k) => (full ? 4 - 3 * k * k : 2.2 - 1.6 * k * k));
    if (full) { lock(c[0], tip, y + 1, y + 6, half * 0.85, half * 0.8); lock(tip, tip, y + 6, y + 9, half * 0.7, half * 0.3); }
    else if (mod === 'braided') { for (let i = y + 2, k = 0; i <= y + 12; i++, k++) { const w = k % 4 === 3 ? 0 : 1, x = Math.round(c[0] + (tip - c[0]) * (k / 10)); for (let q = -w; q <= w; q++) put(x + q, i, k % 4 === 3 ? 0 : 3 - (q > 0 ? 2 : q === 0 ? 1 : 0) - (k > 8 ? 1 : 0)); } }
    else if (mod === 'forked') { const g = Math.max(2, half * 0.42); lock(c[0] - g * 0.7, tip - g * 1.1, y + 1, y + 9, g * 0.8, 0.4); lock(c[0] + g * 0.7, tip + g * 1.1, y + 1, y + 9, g * 0.8, 0.4); }
    else lock(c[0], tip, y + 1, y + 9, half * 0.7, 0.5);
    lip(true, false);
  }
  // dolny brzeg o ton ciemniejszy – odcina zarost od skóry i ubrania
  for (const [k, t] of [...out]) { const [px, py] = k.split(',').map(Number); if (!out.has(`${px},${py + 1}`)) out.set(k, Math.max(0, t - 1)); }
  return out;
}
/** zarost na pasku klatek: obrócony razem z głową, ciemny kontur tam, gdzie wychodzi poza twarz (poniżej podbródka i na boki) */
export function drawBeard(img: Img, style: string, frames: AnchorFrame[], dir: Dir8, base: string[], cell: [number, number]): Img {
  const M = beardPixels(style, dir), F = FACE[dir], px = new Uint8ClampedArray(img.px), B = base.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  if (!M.size || !F) return { w: img.w, h: img.h, px };
  const chin = (x: number) => (x < F.l[0] || x > F.r[0] ? F.l[1] : F.c[1]);
  for (let f = 0; f < frames.length && (f + 1) * cell[0] <= img.w; f++) {
    const h = frames[f].head, an = ((h.angle ?? 0) * Math.PI) / 180, C = Math.cos(an), S = Math.sin(an);
    for (let y = 0; y < cell[1]; y++) for (let x = 0; x < cell[0]; x++) {
      const dx = x - h.x, dy = y - h.y, u = Math.round(dx * C + dy * S), v = Math.round(-dx * S + dy * C), t = M.get(`${u},${v}`);
      const edge = t === undefined && v > chin(u) && [[1, 0], [-1, 0], [0, -1]].some(([a, b]) => M.has(`${u + a},${v + b}`));
      if (t === undefined && !edge) continue;
      const o = (y * img.w + f * cell[0] + x) * 4, k = B[t ?? 5];
      px[o] = k[0]; px[o + 1] = k[1]; px[o + 2] = k[2]; px[o + 3] = 255;
    }
  }
  return { w: img.w, h: img.h, px };
}

// ------------------------------------------------------------------ rysowanie
const L: P3 = [-0.5, -0.68, 0.54];                                  // światło: lewo, góra, do widza (ekran)
/** rysuje kształty na pasku klatek; part – 'front' (bliżej widza niż środek głowy) albo 'back' */
export function drawShapes(img: Img, caps: Cap[], frames: AnchorFrame[], dir: Dir8, part: 'front' | 'back', base: string[], cell: [number, number], only?: 'under'): Img {
  const W = img.w, H = img.h, px = new Uint8ClampedArray(img.px), B = base.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const put = (x: number, y: number, k: number) => { const o = (y * W + x) * 4; px[o] = B[k][0]; px[o + 1] = B[k][1]; px[o + 2] = B[k][2]; px[o + 3] = 255; };
  const yaw = (YAW[dir] * Math.PI) / 180, S = Math.sin(yaw), C = Math.cos(yaw);
  const list = only ? caps.filter((k) => Math.max(k.a[2], k.b[2]) < 5) : caps;      // pod hełmem – tylko to, co wystaje spod niego
  for (let f = 0; f < frames.length && (f + 1) * cell[0] <= W; f++) {
    const h = frames[f].head, an = ((h.angle ?? 0) * Math.PI) / 180, X0 = f * cell[0];
    const ux = Math.sin(an), uy = -Math.cos(an), ox = h.x - ux * R, oy = h.y - uy * R;      // góra głowy i środek czaszki (ekran)
    const z = new Float32Array(cell[0] * cell[1]).fill(-1e9), tone = new Int8Array(cell[0] * cell[1]).fill(-1);
    const proj = (p: P3): P3 => { const sx = p[1] * S - p[0] * C, d = p[1] * C + p[0] * S, up = p[2] - d * 0.18; return [ox - uy * sx + ux * up, oy + ux * sx + uy * up, d]; };
    for (const k of list) {
      const a = proj(k.a), b = proj(k.b), r = Math.max(k.ra, k.rb), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy;
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)); y <= Math.min(cell[1] - 1, Math.ceil(Math.max(a[1], b[1]) + r)); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)); x <= Math.min(cell[0] - 1, Math.ceil(Math.max(a[0], b[0]) + r)); x++) {
          const t = l2 > 0.01 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0, rr = k.ra + (k.rb - k.ra) * t;
          const ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, e = ex * ex + ey * ey;
          if (e > rr * rr) continue;
          const nz = Math.sqrt(rr * rr - e), d = a[2] + dz * t + nz, i = y * cell[0] + x;
          // co leży na samym czubku, widać zawsze – także gdy jest trochę z tyłu
          if ((a[2] + dz * t >= -1.5 || k.a[2] + (k.b[2] - k.a[2]) * t >= 9) !== (part === 'front') || d <= z[i]) continue;
          z[i] = d;
          const n = Math.max(0.6, rr), v = (ex * L[0] + ey * L[1] + nz * L[2]) / n;
          tone[i] = Math.max(0, Math.min(4, Math.round(v * 3.4 + 1.1) - (k.t ?? 0)));
        }
    }
    const at2 = (x: number, y: number) => (x < 0 || y < 0 || x >= cell[0] || y >= cell[1] ? -1 : tone[y * cell[0] + x]);
    for (let y = 0; y < cell[1]; y++) for (let x = 0; x < cell[0]; x++) {
      const t = at2(x, y);
      if (t >= 0) put(X0 + x, y, t);
      else if ((at2(x - 1, y) >= 0 || at2(x + 1, y) >= 0 || at2(x, y - 1) >= 0 || at2(x, y + 1) >= 0) && !px[(y * W + X0 + x) * 4 + 3]) put(X0 + x, y, 5);
    }
  }
  return { w: W, h: H, px };
}

/** warstwa włosów z paczki: ciemniejsza linia włosów przy twarzy i pasma; shave – sama podgolona skóra, sides – podgolone boki */
export function prepHair(img: Img, base: string[], mode: 'keep' | 'shave' | 'sides', frames: AnchorFrame[], cellW: number, part: 'back' | 'front' = 'front'): Img {
  if (mode !== 'keep' && part === 'back') return { w: img.w, h: img.h, px: new Uint8ClampedArray(img.px.length) };
  const W = img.w, H = img.h, src = img.px, px = new Uint8ClampedArray(src), B = base.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const key = new Map(B.map((q, k) => [(q[0] << 16) | (q[1] << 8) | q[2], k]));
  const on = (x: number, y: number) => y >= 0 && y < H && x >= 0 && x < W && src[(y * W + x) * 4 + 3] > 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    if (!src[o + 3]) continue;
    const f = frames[Math.floor(x / cellW)], h = f?.head, X = x % cellW;
    const side = mode === 'sides' && h && !h.angle && (y > h.y + 9 || Math.abs(X - h.x) > 8);
    if (mode === 'shave' || side) {                                  // krótko przystrzyżone: skóra prześwituje przez cień włosów
      if (h && !h.angle && (y > h.y + 17 || (X - h.x) ** 2 + (y - h.y - R) ** 2 > (R - 0.5) ** 2)) { px[o + 3] = 0; continue; }
      const k = (x + y) % 2 ? 0 : 1; px[o] = B[k][0]; px[o + 1] = B[k][1]; px[o + 2] = B[k][2]; px[o + 3] = (x + y) % 2 ? 130 : 70;
      continue;
    }
    const k = key.get((src[o] << 16) | (src[o + 1] << 8) | src[o + 2]);
    if (k === 5 && mode === 'sides') { px[o] = B[2][0]; px[o + 1] = B[2][1]; px[o + 2] = B[2][2]; continue; }      // stary kontur schowany pod włosami zaczesanymi do tyłu
    if (k === undefined || k === 5) continue;
    let n = k;
    if (!on(x, y + 1)) n = 0; else if (!on(x, y + 2)) n = Math.max(0, k - 2);      // brzeg nad twarzą i karkiem
    else if ((x * 2 + y) % 7 === 0) n = Math.max(0, k - 1);                        // pasma
    px[o] = B[n][0]; px[o + 1] = B[n][1]; px[o + 2] = B[n][2];
  }
  return { w: W, h: H, px };
}
/** broda z paczki: o ton ciemniejsza, żeby odcinała się od skóry (stubble – bez zmian poza przyciemnieniem) */
export function prepBeard(img: Img, base: string[], keep: boolean): Img {
  const px = new Uint8ClampedArray(img.px), B = base.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const key = new Map(B.map((q, k) => [(q[0] << 16) | (q[1] << 8) | q[2], k]));
  for (let o = 0; o < px.length; o += 4) {
    if (!px[o + 3]) continue;
    if (!keep) { px[o + 3] = 0; continue; }
    const k = key.get((px[o] << 16) | (px[o + 1] << 8) | px[o + 2]);
    if (k !== undefined && k !== 5) { const n = Math.max(0, k - 1); px[o] = B[n][0]; px[o + 1] = B[n][1]; px[o + 2] = B[n][2]; px[o + 3] = Math.min(255, px[o + 3] * 1.5); }
  }
  return { w: img.w, h: img.h, px };
}
/** odmiany bród: baza z paczki i dodatek */
export const BEARD_MODS: Record<string, string[]> = { medium: ['goatee', 'chops'], mustache: ['horseshoe'], long: ['braided', 'forked', 'full'] };
export const beardBase = (b: string) => b.split(':')[0];
export const validBeard = (b: string, styles: string[]) => { const [s, m] = b.split(':'); return styles.includes(s) && (!m || !!BEARD_MODS[s]?.includes(m)); };
