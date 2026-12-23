// Łodzie handlowe na rzece w Tornemii: położenie na osi rzeki i znikanie pod mostami. Czysta logika.
const FADE = 70;

/** oś rzeki w v (między punktami co 2 kafle) */
export function riverAt(river: [number, number][], v: number): number {
  const i = Math.max(0, Math.min(river.length - 2, Math.floor((v - river[0][1]) / (river[1][1] - river[0][1])))), [a, b] = [river[i], river[i + 1]];
  const k = Math.max(0, Math.min(1, (v - a[1]) / (b[1] - a[1])));
  return a[0] + (b[0] - a[0]) * k;
}
/** widoczność łodzi: niknie w cieniu mostów i krat w murze (0–1) */
export function bargeAlpha(v: number, bridges: [number, number][], from: number, to: number): number {
  const d = Math.min(v - from, to - v, ...bridges.map(([a, b]) => Math.max(a - v, v - b) - 30));
  return Math.max(0, Math.min(1, d / FADE));
}
