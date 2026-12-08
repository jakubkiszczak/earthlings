// Kółko przy kursorze: postęp rzucania czaru albo czas do następnego ciosu LPM (odnowienie zwykłego ataku).
// Pixel art: pierścień rysowany piksel po pikselu na płótnie 15×15, powiększany całkowicie (skala HUD), bez wygładzania.
import { hudScale } from './hudscale';

const N = 15, C = 7, R_IN = 4.6, R_OUT = 6.6;
const COLORS = { cast: '#a88aff', cooldown: '#f2d27a' } as const;

export type Readiness = { kind: 'cast' | 'cooldown'; p: number } | null;

/** piksele pierścienia (x, y, kąt od godziny 12 zgodnie z ruchem wskazówek, 0–1) */
export const RING_PIXELS: [number, number, number][] = (() => {
  const out: [number, number, number][] = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x - C, dy = y - C, r = Math.hypot(dx, dy);
    if (r < R_IN || r > R_OUT) continue;
    out.push([x, y, (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1]);
  }
  return out;
})();

export class CursorRing {
  private readonly cv = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private x = -100;
  private y = -100;
  private last = '';

  constructor(parent: HTMLElement = document.body) {
    this.cv.width = this.cv.height = N;
    this.cv.className = 'cursor-ring';
    Object.assign(this.cv.style, { position: 'fixed', left: '0', top: '0', pointerEvents: 'none', imageRendering: 'pixelated', zIndex: '50', display: 'none' });
    this.g = this.cv.getContext('2d')!;
    parent.append(this.cv);
    addEventListener('pointermove', (e) => { this.x = e.clientX; this.y = e.clientY; }, { passive: true });
  }

  /** stan widoczny (test) */
  get state(): string { return this.last; }

  update(r: Readiness) {
    if (!r || r.p >= 1) {
      if (this.last) { this.cv.style.display = 'none'; this.last = ''; }
      return;
    }
    const steps = Math.floor(r.p * 24);                // 24 kroki wypełnienia – rysujemy tylko przy zmianie
    const key = `${r.kind}:${steps}`;
    const s = hudScale();
    // obok kursora (prawo-dół), żeby nie zasłaniał celu
    Object.assign(this.cv.style, { display: 'block', width: `${N * s}px`, height: `${N * s}px`, transform: `translate(${Math.round(this.x + 10 * s)}px, ${Math.round(this.y + 8 * s)}px)` });
    if (key === this.last) return;
    this.last = key;
    const g = this.g, fill = steps / 24;
    g.clearRect(0, 0, N, N);
    for (const [x, y, a] of RING_PIXELS) {
      g.fillStyle = a < fill ? COLORS[r.kind] : 'rgba(12,10,16,0.7)';
      g.fillRect(x, y, 1, 1);
    }
  }
}
