// Odczyt siatek chodzenia (walk.png: 8 bitów, szary albo RGB, bez przeplotu) bez dodatkowych bibliotek.
import { inflateSync } from 'node:zlib';

/** piksele RGBA (jak z płótna w przeglądarce) */
export function readPng(b: Buffer): { w: number; h: number; px: Uint8ClampedArray } {
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error('to nie jest PNG');
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), ct = b[25], n = ({ 0: 1, 2: 3, 6: 4 } as Record<number, number>)[ct];
  if (b[24] !== 8 || !n || b[28]) throw new Error(`nieobsługiwany PNG (${b[24]} bit, typ ${ct})`);
  const idat: Buffer[] = [];
  for (let p = 8; p < b.length;) {
    const len = b.readUInt32BE(p);
    if (b.toString('latin1', p + 4, p + 8) === 'IDAT') idat.push(b.subarray(p + 8, p + 8 + len));
    p += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat)), row = w * n, cur = new Uint8Array(row * h), px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], o = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= n ? cur[o + x - n] : 0, up = y ? cur[o + x - row] : 0, c = x >= n && y ? cur[o + x - row - n] : 0;
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
      cur[o + x] = raw[y * (row + 1) + 1 + x] + (f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : 0);
    }
  }
  for (let i = 0; i < w * h; i++) for (let k = 0; k < 4; k++) px[i * 4 + k] = k === 3 && n < 4 ? 255 : cur[i * n + (n < 3 ? 0 : k)];
  return { w, h, px };
}
