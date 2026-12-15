// Noc w Przesmyku Cieni (world.json → north.night): od bramy w głąb kotliny świat ciemnieje i sinieje (filtr kolorów
// na kontenerze świata – jak `nightfx.py` paczki: R, G × 0,45, B × 0,6 + przesunięcie w stronę błękitu), płynnie na
// odcinku `fade` tekseli przed bramą. Piksele świecące (oczy i runy golemów, jad pająków) są w osobnej warstwie nad filtrem.
import { ColorMatrixFilter, Rectangle, type Container } from 'pixi.js';
import type { World } from '../world/world';

/** siła nocy 0..1 w punkcie globalnym (gu, gv): 1 za bramą, 0 dalej niż fade przed nią */
export function nightAmount(info: World['info'], gu: number, gv: number): number {
  const n = info.north?.night;
  if (!n) return 0;
  const C = info.cellSize, cu = Math.floor(gu / C);
  if (cu !== n.cx) return 0;
  const gate = n.cy * C + n.v;                    // v bramy (globalnie); noc na północ od niej (mniejsze v)
  return Math.max(0, Math.min(1, (gate + n.fade - gv) / n.fade));
}

export class Night {
  private readonly f = new ColorMatrixFilter();
  private k = -1;
  private readonly area = new Rectangle();

  constructor(private readonly target: Container) {}

  /** ustawia siłę nocy (0 – bez filtra); x, y, w, h – widoczny obszar w układzie kontenera (obszar filtra) */
  set(k: number, x: number, y: number, w: number, h: number) {
    this.area.x = Math.floor(x) - 2; this.area.y = Math.floor(y) - 2; this.area.width = Math.ceil(w) + 4; this.area.height = Math.ceil(h) + 4;
    this.target.filterArea = this.area;
    k = Math.round(k * 50) / 50;
    if (k === this.k) return;
    this.k = k;
    if (k <= 0) { this.target.filters = []; return; }
    const r = 1 - 0.55 * k * 0.92 - 0.08 * k, g = 1 - 0.55 * k, b = 1 - 0.4 * k;
    // macierz 5×4 (wiersze R, G, B, A; ostatnia kolumna – przesunięcie 0..1)
    this.f.matrix = [r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, (14 / 255) * k, 0, 0, 0, 1, 0];
    if (!this.target.filters?.length) this.target.filters = [this.f];
  }
}
