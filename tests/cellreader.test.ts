import { expect, it } from 'vitest';
import { cellsOf } from '../src/chars/cellreader';

it('klatka z arkusza to kopia właściwego prostokąta, a poza obrazem są puste piksele', () => {
  const W = 5, H = 2, all = new Uint8ClampedArray(W * H * 4).map((_, i) => (i >> 2) + 1);   // piksel k ma wszędzie wartość k+1
  const cell = cellsOf(all, W, H, 2, 2), red = (p: Uint8ClampedArray) => [0, 1, 2, 3].map((k) => p[k * 4]);
  expect(red(cell(2, 0))).toEqual([3, 4, 8, 9]);
  expect(red(cell(4, 1))).toEqual([10, 0, 0, 0]);
  expect(red(cell(6, 0))).toEqual([0, 0, 0, 0]);
  cell(0, 0)[0] = 99;
  expect(all[0]).toBe(1);
});
