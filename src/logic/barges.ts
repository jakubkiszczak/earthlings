// Łodzie handlowe na rzece w Tornemii: położenie na osi rzeki, tor (przy bramach w murze bliżej środka), wielkie bramy rzeczne,
// które otwierają się przed łodzią, i napęd: żagiel albo wiosła. Czysta logika.
const FADE = 70;
/** łódź od środka do dziobu, tor od osi rzeki w mieście i w bramie, odległość otwarcia i zamknięcia bramy (teksele) */
export const BOAT_LEN = 76, LANE = 62, GATE_LANE = 48, OPEN_AT = 210, SHUT_AT = 130;

export interface RiverGate { g: [number, number]; slope: number; half: number; spring: number; rise: number }

/** oś rzeki w v (między punktami co 2 kafle) */
export function riverAt(river: [number, number][], v: number): number {
  const i = Math.max(0, Math.min(river.length - 2, Math.floor((v - river[0][1]) / (river[1][1] - river[0][1])))), [a, b] = [river[i], river[i + 1]];
  const k = Math.max(0, Math.min(1, (v - a[1]) / (b[1] - a[1])));
  return a[0] + (b[0] - a[0]) * k;
}
/** odległość toru od osi rzeki: w bramie łodzie płyną bliżej środka */
export function laneAt(v: number, gates: readonly RiverGate[]): number {
  const d = Math.min(1e9, ...gates.map((q) => Math.abs(v - q.g[1]))), k = Math.max(0, Math.min(1, (d - 90) / 220));
  return GATE_LANE + (LANE - GATE_LANE) * k * k * (3 - 2 * k);
}
/** port: pomosty z zacumowanymi łodziami zajmują zachodnią połowę rzeki – tam oba tory przesuwają się na wschód (odległości od osi w dół i w górę rzeki; mieszczą się też pod łukiem mostu obok) */
export const PORT_LANES = { down: 97, up: 30, near: 110, blend: 480 };
/** łódź zacumowana dziobem do brzegu: środek kadłuba na zachód od końca pomostu */
export const MOOR = 82;
/** położenie łodzi względem osi rzeki (dir 1 – z prądem, po wschodniej stronie; −1 – pod prąd); port – zakres v zacumowanych łodzi. Tory nigdy się nie krzyżują */
export function trackAt(v: number, dir: 1 | -1, gates: readonly RiverGate[], port?: readonly [number, number]): number {
  const base = dir * laneAt(v, gates);
  if (!port) return base;
  const d = Math.max(0, port[0] - v, v - port[1]) - PORT_LANES.near, k = 1 - Math.max(0, Math.min(1, d / PORT_LANES.blend)), s = k * k * (3 - 2 * k);
  return base + ((dir > 0 ? PORT_LANES.down : PORT_LANES.up) - base) * s;
}
/** widoczność łodzi: pojawia się i niknie na skraju krainy, daleko za murem (0–1) */
export const bargeAlpha = (v: number, from: number, to: number): number => Math.max(0, Math.min(1, Math.min(v - from, to - v) / FADE));
/** maszt położony: łódź pod mostem albo tuż przy nim – wtedy załoga wiosłuje */
export const mastDown = (v: number, bridges: [number, number][], near = 110): boolean => bridges.some(([a, b]) => v > a - near && v < b + near);
/** czy brama ma być otwarta: łódź podpływa (dir – kierunek w v) albo jeszcze z niej nie wypłynęła */
export const gateOpen = (gateV: number, boats: readonly { v: number; dir: 1 | -1 }[]): boolean =>
  boats.some((b) => { const ahead = (gateV - b.v) * b.dir; return ahead >= 0 ? ahead < OPEN_AT : -ahead < SHUT_AT; });
/** wysokość łuku bramy nad wodą w odległości a od osi */
export const gateArch = (q: RiverGate, a: number): number => (Math.abs(a) >= q.half ? 0 : q.spring + q.rise * Math.sqrt(1 - (a / q.half) ** 2));

/** pół-szerokość kadłuba i najszybsze spychanie na bok (teksele/s – więcej niż płynie bohater, żeby nie wszedł w burtę) */
export const BOAT_HALF = 22, SHOVE_MAX = 420;
/** okrzyk wioślarzy, gdy ktoś blokuje łódź, i najkrótsza przerwa między okrzykami (s) */
export const BOAT_SHOUT = "Out of the way! Don't block the boat or I'll call the guards!", SHOUT_GAP = 6;
export interface Hull { g: readonly [number, number]; /** kierunek dziobu (jednostkowy) */ d: readonly [number, number] }
/** pół-szerokość obrysu w odległości a od środka łodzi (pad – promień pływaka): zwęża się ku dziobowi i rufie, więc płynąca łódź odsuwa go stopniowo */
export function hullHalf(a: number, pad: number): number {
  const t = Math.max(0, (Math.abs(a) - BOAT_LEN * 0.5) / (BOAT_LEN * 0.5 + pad));
  return t >= 1 ? 0 : (BOAT_HALF + pad) * (1 - t * t);
}
/** czy punkt leży w obrysie łodzi */
export function inHull(b: Hull, p: readonly [number, number], pad: number): boolean {
  const x = p[0] - b.g[0], y = p[1] - b.g[1];
  return Math.abs(y * b.d[0] - x * b.d[1]) < hullHalf(x * b.d[0] + y * b.d[1], pad) - 0.01;
}
/** pływak w obrysie łodzi: nowe miejsce zsunięte w bok (na bliższą burtę, a gdy tam nie ma wody – na drugą); null – łódź go nie dotyka */
export function shove(b: Hull, p: readonly [number, number], pad: number, free: (u: number, v: number) => boolean, max: number): [number, number] | null {
  if (!inHull(b, p, pad)) return null;
  const x = p[0] - b.g[0], y = p[1] - b.g[1], a = x * b.d[0] + y * b.d[1], s = y * b.d[0] - x * b.d[1], w = hullHalf(a, pad);
  for (const side of s >= 0 ? [1, -1] : [-1, 1]) {
    const at = (q: number): [number, number] => [b.g[0] + b.d[0] * a - b.d[1] * q, b.g[1] + b.d[1] * a + b.d[0] * q];
    if (free(...at(side * w))) return at(s + Math.max(-max, Math.min(max, side * w - s)));
  }
  return [p[0], p[1]];
}
