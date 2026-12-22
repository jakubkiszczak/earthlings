// Klatki z arkusza postaci: jeden odczyt pikseli na cały obraz, potem same kopie w pamięci.
// (getImageData osobno dla każdej klatki – kilka tysięcy odczytów – zajmowało ponad sekundę przy wejściu do gry.)

/** funkcja (x, y) → kopia pikseli RGBA komórki cw×ch od lewego górnego rogu (x, y); poza obrazem – puste piksele */
export function cellReader(img: HTMLImageElement, cw: number, ch: number): (x: number, y: number) => Uint8ClampedArray {
  const W = img.width, H = img.height, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  return cellsOf(ctx.getImageData(0, 0, W, H).data, W, H, cw, ch);
}

export function cellsOf(all: Uint8ClampedArray, W: number, H: number, cw: number, ch: number): (x: number, y: number) => Uint8ClampedArray {
  return (x, y) => {
    const out = new Uint8ClampedArray(cw * ch * 4), n = Math.min(cw, W - x);
    if (n > 0) for (let r = 0; r < ch && y + r < H; r++) out.set(all.subarray(((y + r) * W + x) * 4, ((y + r) * W + x + n) * 4), r * cw * 4);
    return out;
  };
}
