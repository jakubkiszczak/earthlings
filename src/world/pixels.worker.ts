// Worker: pobranie obrazu i odczyt pikseli (siatka chodzenia, mapa wyboru, woda) poza głównym wątkiem – dawniej
// getImageData dużych obrazów przy wczytywaniu sąsiednich komórek zacinało grę (np. przy wejściu do miasta).
// box – prostokąt niezerowych pikseli kanału R (woda: tylko on jest rysowany).
self.onmessage = async (e: MessageEvent<{ id: number; url: string; box: boolean }>) => {
  const { id, url, box } = e.data;
  try {
    const bmp = await createImageBitmap(await (await fetch(url)).blob());
    const w = bmp.width, h = bmp.height;
    const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    const data = ctx.getImageData(0, 0, w, h).data;
    let bb: [number, number, number, number] | null = null;
    if (box) {
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0, o = y * w * 4; x < w; x++, o += 4) {
        if (data[o] === 0) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      bb = [x0, y0, x1, y1];
    }
    (self as unknown as Worker).postMessage({ id, w, h, data, box: bb }, [data.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
