// Kamera: wygładzanie wykładnicze, zoom całkowity (pixel art) poza najdalszym poziomem 1,25, ograniczenie do granic mapy.
import type { Container, Rectangle } from 'pixi.js';

// poziomy przybliżenia (scroll); najdalsze 1,25 = o 20% mniej oddalenia niż ×1 (jedyny poziom ułamkowy)
const ZOOMS = [1.25, 2, 3, 4, 5, 6];

export class Camera {
  x = 0;
  y = 0;
  /** przybliżenie wybrane kółkiem */
  private level: number;
  /** lot balonem 0–1: oddalenie o cały stopień (skala na pełnej wysokości jest całkowita) – z góry widać więcej terenu */
  air = 0;
  get zoom() { const far = this.level <= 2 ? 1 : this.level - 1; return this.level + (far - this.level) * this.air; }

  /** granice obrazu (null = bez ograniczeń, kamera zawsze na postaci) */
  private bounds: { w: number; h: number } | null = null;

  constructor() {
    this.level = Math.max(2, Math.min(5, Math.floor(Math.min(innerWidth / 330, innerHeight / 200))));
    addEventListener('wheel', (e) => {
      const i = ZOOMS.indexOf(this.level);
      this.level = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? 1 : i) + (e.deltaY < 0 ? 1 : -1)))];
    }, { passive: true });
  }

  /** rozmiar obrazu bieżącej komórki (granice kamery) */
  setBounds(w: number, h: number) { this.bounds = { w, h }; }

  /** przesunięcie układu (zmiana komórki) bez skoku obrazu */
  shift(dx: number, dy: number) { this.x += dx; this.y += dy; }

  /** wstrząs (trzęsienie ziemi): czas (s) i siła (piksele świata) */
  private shakeT = 0;
  private shakeA = 0;
  shake(time: number, amp: number) { this.shakeT = Math.max(this.shakeT, time); this.shakeA = Math.max(this.shakeA, amp); }

  snap(x: number, y: number) { this.x = x; this.y = y; }

  /** podąża za punktem (tx, ty) obrazu świata i ustawia kontener świata na ekranie */
  update(world: Container, screen: Rectangle, tx: number, ty: number, dt: number) {
    const k = 1 - Math.exp(-6 * dt);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    const z = this.zoom;
    let cx = this.x, cy = this.y;
    if (this.bounds) {
      const { w: W, h: H } = this.bounds;
      const hw = screen.width / (2 * z), hh = screen.height / (2 * z);
      cx = W < 2 * hw ? W / 2 : Math.min(Math.max(this.x, hw), W - hw);
      cy = H < 2 * hh ? H / 2 : Math.min(Math.max(this.y, hh), H - hh);
    }
    let sx = 0, sy = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const a = this.shakeA * Math.min(1, this.shakeT * 3);
      sx = Math.round((Math.random() * 2 - 1) * a); sy = Math.round((Math.random() * 2 - 1) * a * 0.6);
      if (!this.shakeT) this.shakeA = 0;
    }
    world.scale.set(z);
    world.position.set(Math.round(screen.width / 2 - cx * z) + sx * z, Math.round(screen.height / 2 - cy * z) + sy * z);
  }
}
