// Minimapa HUD v3 (prawy górny róg): okrągły podgląd terenu wokół postaci (obraz ziemi wczytanych komórek w bieżącym widoku),
// kropki postaci i potworów, strzałka gracza, kierunki świata N/E/S/W na obręczy (zgodnie z obrotem widoku), przybliżenie +/−,
// tabliczka z nazwą miejsca i współrzędnymi. Grafiki 1x z paczki HUD, grupa powiększana całkowicie (CSS zoom).
import { hudArt, hudScale } from './hudscale';

export interface MinimapFrame {
  zone: string;
  tileX: number; tileY: number;
  /** pozycja gracza w układzie warstwy świata (px) i kierunek patrzenia (nazwa kierunku na ekranie) */
  heroX: number; heroY: number; dir: string; flip: boolean;
  /** kierunki świata na ekranie (wektory w px warstwy świata) */
  north: [number, number]; east: [number, number];
  ground: { img: CanvasImageSource; x: number; y: number; w: number; h: number }[];
  markers: { kind: 'npc' | 'party' | 'enemy' | 'quest'; x: number; y: number }[];
}

const W = 80;                         // szerokość grupy (piksele natywne), kotwica = prawy górny róg ekranu
const CX = W - 40, CY = 52, R = 32, D = 2 * R + 1;
const ZOOMS = [0.02, 0.03, 0.045, 0.065, 0.095];
const DIR_ANGLE: Record<string, number> = { E: 0, SE: 45, S: 90, SW: 135, W: 180, NW: -135, N: -90, NE: -45 };

const img = (src: string, cls = '') => { const i = new Image(); i.src = src; i.className = 'px ' + cls; i.draggable = false; i.alt = ''; return i; };
const at = <T extends HTMLElement>(e: T, x: number, y: number, w?: number, h?: number): T => {
  e.style.left = x + 'px'; e.style.top = y + 'px';
  if (w != null) e.style.width = w + 'px';
  if (h != null) e.style.height = h + 'px';
  return e;
};

export function createMinimap(host: HTMLElement) {
  const g = document.createElement('div');
  g.className = 'hg tr minimap';
  // tabliczka: nazwa miejsca, współrzędne
  const plate = at(document.createElement('div'), W - 78, 3, 76, 13);
  plate.className = 'plate9 hit mmplate';
  const label = at(document.createElement('div'), W - 74, 3);
  label.className = 't mmlabel';
  const coords = at(document.createElement('div'), W - 78, 3, 73);
  coords.className = 't r mmcoord';
  // mapa
  const canvas = at(document.createElement('canvas'), CX - R, CY - R, D, D);
  canvas.className = 'mmcanvas hit';
  canvas.setAttribute('aria-label', 'Minimap');
  const vig = at(img(hudArt('minimap_vignette')), CX - R, CY - R);
  const arrow = at(img(hudArt('minimap_player'), 'mmarrow'), CX - 4, CY - 5);
  const ring = at(img(hudArt('minimap_ring')), CX - 34, CY - 34);
  g.append(plate, label, coords, canvas, vig, arrow, ring);
  // kierunki świata
  const NAMES: [string, string][] = [['N', 'north'], ['E', 'east'], ['S', 'south'], ['W', 'west']];
  const cards = NAMES.map(([l, full]) => {
    const d = document.createElement('div');
    d.className = 'mmcard hit' + (l === 'N' ? ' north' : '');
    d.title = full;
    d.append(img(hudArt('cardinal_plate')));
    const t = document.createElement('span');
    t.className = 't c';
    t.textContent = l;
    d.append(t);
    g.append(d);
    return d;
  });
  // przybliżenie
  let zi = 2;
  (['+', '−'] as const).forEach((sgn, i) => {
    const b = at(document.createElement('button'), W - 74, 72 + i * 10, 9, 9);
    b.className = 'mmzoom hit';
    b.setAttribute('aria-label', i === 0 ? 'Zoom in minimap' : 'Zoom out minimap');
    const bg = img(hudArt('zoom_btn_normal'));
    const t = document.createElement('span');
    t.className = 't c';
    t.textContent = sgn;
    b.append(bg, t);
    b.addEventListener('mouseenter', () => { bg.src = hudArt('zoom_btn_hover'); });
    b.addEventListener('mouseleave', () => { bg.src = hudArt('zoom_btn_normal'); });
    b.addEventListener('click', () => { zi = Math.max(0, Math.min(ZOOMS.length - 1, zi + (i === 0 ? 1 : -1))); acc = 1; });
    g.append(b);
  });
  host.append(g);

  const dots: Record<string, HTMLImageElement> = {};
  for (const k of ['npc', 'party', 'enemy']) dots[k] = img(hudArt(`minimap_dot_${k}`));
  dots.quest = img(hudArt('minimap_quest'));
  const ctx = canvas.getContext('2d')!;
  // miniatury terenu (1/4 rozmiaru), liczone raz na obraz w tle (createImageBitmap) – skalowanie pełnego obrazu
  // w klatce zacinało grę po wejściu do nowej komórki; do czasu gotowej miniatury komórka nie jest rysowana
  const thumbs = new WeakMap<object, ImageBitmap | 'pending'>();
  const thumb = (src: CanvasImageSource, w: number, h: number): CanvasImageSource | null => {
    const t = thumbs.get(src as object);
    if (t && t !== 'pending') return t;
    if (!t) {
      thumbs.set(src as object, 'pending');
      createImageBitmap(src as ImageBitmapSource, { resizeWidth: Math.max(1, Math.round(w / 4)), resizeHeight: Math.max(1, Math.round(h / 4)), resizeQuality: 'medium' })
        .then((b) => thumbs.set(src as object, b))
        .catch(() => thumbs.delete(src as object));
    }
    return null;
  };
  let s = 0;
  function layout() {
    s = hudScale();
    g.style.zoom = String(s);
    g.style.setProperty('--ol', `${2 / s}px`);
    canvas.width = canvas.height = D * s;
  }
  layout();
  addEventListener('resize', layout);

  let acc = 1, lastCard = '';
  function draw(f: MinimapFrame) {
    const k = ZOOMS[zi] * s, c = (D * s) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#23404a';                    // woda / brak terenu
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    for (const gr of f.ground) {
      const x = c + (gr.x - f.heroX) * k, y = c + (gr.y - f.heroY) * k, w = gr.w * k, h = gr.h * k;
      if (x > D * s || y > D * s || x + w < 0 || y + h < 0) continue;          // poza kółkiem
      const th = thumb(gr.img, gr.w, gr.h);
      if (th) ctx.drawImage(th, x, y, w, h);
    }
    ctx.imageSmoothingEnabled = false;
    for (const m of f.markers) {
      const d = dots[m.kind], x = c + (m.x - f.heroX) * k, y = c + (m.y - f.heroY) * k;
      if (!d.complete || Math.hypot(x - c, y - c) > c) continue;
      ctx.drawImage(d, Math.round(x - (d.width * s) / 2), Math.round(y - (d.height * s) / 2), d.width * s, d.height * s);
    }
    let a = (DIR_ANGLE[f.dir] ?? -45) * (Math.PI / 180);
    if (f.flip) a = Math.PI - a;
    arrow.style.transform = `rotate(${a + Math.PI / 4}rad)`;
    if (label.textContent !== f.zone) label.textContent = f.zone;
    coords.textContent = `${f.tileX}, ${f.tileY}`;
    // kierunki świata na obręczy (zmieniają się tylko przy obrocie widoku)
    const key = f.north.join() + f.east.join();
    if (key !== lastCard) {
      lastCard = key;
      const n = Math.hypot(...f.north), e = Math.hypot(...f.east);
      const dirs: [number, number][] = [[f.north[0] / n, f.north[1] / n], [f.east[0] / e, f.east[1] / e], [-f.north[0] / n, -f.north[1] / n], [-f.east[0] / e, -f.east[1] / e]];
      dirs.forEach(([ux, uy], i) => at(cards[i], Math.round(CX + ux * 33) - 4, Math.round(CY + uy * 33) - 4));
    }
  }

  return {
    /** co klatkę; dane pobierane tylko przy rysowaniu (10 razy na sekundę) */
    update(dt: number, frame: () => MinimapFrame) {
      acc += dt;
      if (acc < 0.1) return;
      acc = 0;
      draw(frame());
    },
  };
}
