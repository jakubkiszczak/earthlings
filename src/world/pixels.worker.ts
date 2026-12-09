// Worker: pobranie i dekodowanie obrazów komórek poza głównym wątkiem.
// - 'pixels': surowe piksele (siatka chodzenia, mapa wyboru);
// - 'rgba': piksele do tekstury, z alfą przemnożoną (wysłanie na GPU jako bufor trwa kilka ms – <img> 50–230 ms,
//   bo przeglądarka dekoduje i przelicza obraz w chwili wysyłania), opcjonalnie miniatura 1/4 (minimapa)
//   i wycięcie prostokąta `crop`;
// - box – prostokąt niezerowych pikseli kanału R (woda: tylko on jest rysowany), przy 'rgba' + box obraz jest
//   od razu przycinany do tego prostokąta.
// Adres musi być bezwzględny (względny liczyłby się od pliku workera w assets/ → 404).
type Req = { id: number; url: string; op?: 'pixels' | 'rgba'; box?: boolean; crop?: [number, number, number, number]; thumb?: boolean };

self.onmessage = async (e: MessageEvent<Req>) => {
  const { id, url, op = 'pixels', box, crop, thumb } = e.data;
  try {
    const bmp = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const W = bmp.width, H = bmp.height;
    const ctx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0);
    let th: ImageBitmap | undefined;
    if (thumb) th = await createImageBitmap(bmp, { resizeWidth: Math.max(1, Math.round(W / 4)), resizeHeight: Math.max(1, Math.round(H / 4)), resizeQuality: 'medium' });
    bmp.close();
    let bb: [number, number, number, number] | null = null;
    let data = ctx.getImageData(0, 0, W, H).data;
    if (box) {
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0, o = y * W * 4; x < W; x++, o += 4) {
        if (data[o] === 0) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      bb = [x0, y0, x1, y1];
    }
    let w = W, h = H;
    const cut = op === 'rgba' ? (crop ?? (box ? bb : null)) : null;
    if (cut) {
      const [x0, y0, x1, y1] = cut;
      w = Math.max(0, x1 - x0 + 1); h = Math.max(0, y1 - y0 + 1);
      data = w && h ? ctx.getImageData(x0, y0, w, h).data : new Uint8ClampedArray(0);
    }
    if (op === 'rgba') {
      // przemnożenie przez alfę (Pixi rysuje z alfą przemnożoną; pixel art – prawie zawsze 0 albo 255)
      for (let o = 0; o < data.length; o += 4) {
        const a = data[o + 3];
        if (a === 255) continue;
        if (a === 0) { data[o] = data[o + 1] = data[o + 2] = 0; continue; }
        data[o] = (data[o] * a + 127) / 255; data[o + 1] = (data[o + 1] * a + 127) / 255; data[o + 2] = (data[o + 2] * a + 127) / 255;
      }
    }
    const transfer: Transferable[] = [data.buffer];
    if (th) transfer.push(th);
    (self as unknown as Worker).postMessage({ id, w, h, data, box: bb, thumb: th }, transfer);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
