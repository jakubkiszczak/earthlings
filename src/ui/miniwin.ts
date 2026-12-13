// Wspólna baza okien minigier rzemiosła (kowadło, stocznia): piksele natywne 400×225, powiększenie całkowite (CSS zoom),
// płótno na grafikę (tła z assets/generated/minigames – bez napisów), napisy i przyciski w HTML (font UI).
// Klasa `tsiege-on` na body blokuje sterowanie gry (jak Tavern Siege).
import './minigames.css';
import { assetUrl } from '../assets';

export const MW = 400, MH = 225;
const cache = new Map<string, HTMLImageElement>();
/** obraz z assets/generated/minigames (wczytany raz) */
export function mgImage(name: string): HTMLImageElement {
  let im = cache.get(name);
  if (!im) { im = new Image(); im.src = assetUrl(`generated/minigames/${name}.png`); cache.set(name, im); }
  return im;
}
export const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export abstract class MiniWindow {
  protected readonly root = document.createElement('div');
  protected readonly box = document.createElement('div');
  protected readonly cv = document.createElement('canvas');
  protected readonly ctx: CanvasRenderingContext2D;
  /** warstwa HTML nad płótnem (panele, napisy, przyciski) */
  protected readonly ui = document.createElement('div');
  open = false;
  private raf = 0;
  private last = 0;

  constructor(host: HTMLElement, cls: string) {
    this.root.className = `mgwin ${cls}`;
    this.box.className = 'mgbox';
    this.cv.width = MW; this.cv.height = MH; this.cv.className = 'mgcv';
    this.ui.className = 'mgui';
    this.box.append(this.cv, this.ui);
    this.root.append(this.box);
    host.append(this.root);
    this.ctx = this.cv.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    addEventListener('resize', () => this.fit());
    addEventListener('keydown', (e) => { if (this.open) { e.stopPropagation(); this.key(e, true); } }, true);
    addEventListener('keyup', (e) => { if (this.open) { e.stopPropagation(); this.key(e, false); } }, true);
    this.box.addEventListener('contextmenu', (e) => e.preventDefault());
    this.box.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (b && !b.disabled) this.button(b.dataset.act ?? '', b);
    });
  }

  private fit() {
    const k = Math.max(1, Math.floor(Math.min(innerWidth / MW, innerHeight / MH)));
    this.box.style.zoom = String(k);
  }

  /** współrzędne myszy w pikselach natywnych okna */
  protected local(e: MouseEvent): [number, number] {
    const r = this.cv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * MW, ((e.clientY - r.top) / r.height) * MH];
  }

  protected show() {
    this.open = true;
    document.body.classList.add('tsiege-on');
    this.root.style.display = 'grid';
    this.fit();
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.open) return;
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  close() {
    if (!this.open) return;
    cancelAnimationFrame(this.raf);
    this.open = false;
    this.root.style.display = 'none';
    document.body.classList.remove('tsiege-on');
    this.onClose();
  }

  /** przycisk okna z kodu (haki testów) */
  act(a: string) { this.button(a, document.createElement('button')); }

  protected onClose() {}
  protected abstract tick(dt: number): void;
  protected abstract key(e: KeyboardEvent, down: boolean): void;
  protected abstract button(act: string, b: HTMLButtonElement): void;

  /** pasek postępu (płótno) */
  protected bar(x: number, y: number, w: number, h: number, p: number, col: string, back = '#3a2618') {
    const c = this.ctx;
    c.fillStyle = '#1e140e'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = back; c.fillRect(x, y, w, h);
    c.fillStyle = col; c.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, p))), h);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, p))), 1);
  }

  /** panel pergaminowy (płótno) */
  protected panel(x: number, y: number, w: number, h: number, dark = false) {
    const c = this.ctx;
    c.fillStyle = dark ? '#140c08' : '#402a1a'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = dark ? '#3a2618' : '#ecd6a6'; c.fillRect(x, y, w, h);
    c.fillStyle = dark ? '#6a4a30' : '#ceb27e'; c.fillRect(x, y + h - 2, w, 2);
  }
}
