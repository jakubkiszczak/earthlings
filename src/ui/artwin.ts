// Wspólna baza okien w stylu ekwipunku (tło z assets/art/ui/<nazwa>/<nazwa>_bg.png + układ JSON, tools/hud_v2/windows_bg.py):
// piksele natywne, powiększenie całkowite (CSS zoom), wstęga tytułu, zamykanie (×, Esc), przeciąganie za górną belkę.
import './artwin.css';
import { assetUrl } from '../assets';

export interface ArtLayout { size: [number, number]; title: number[]; close: number[] }
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
export const at = <T extends HTMLElement>(e: T, x: number, y: number, w?: number, h?: number): T => {
  e.style.left = x + 'px'; e.style.top = y + 'px';
  if (w != null) e.style.width = w + 'px';
  if (h != null) e.style.height = h + 'px';
  return e;
};

export abstract class ArtWindow<L extends ArtLayout> {
  readonly root = el('div', 'inv artwin');
  protected L: L | null = null;
  protected scale = 1;

  constructor(host: HTMLElement, private readonly name: string, private readonly caption: string) {
    this.root.classList.add(name);
    host.append(this.root);
    void this.load();
    addEventListener('resize', () => { if (this.open) this.layout(); });
    // Esc zamyka okno zamiast otwierać ustawienia (faza przechwytywania – przed HUD-em)
    addEventListener('keydown', (e) => {
      if (!this.open || e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      this.toggle(false);
    }, true);
  }

  get open() { return this.root.classList.contains('open'); }
  toggle(on = !this.open) {
    this.root.classList.toggle('open', on);
    if (on) { this.layout(); this.render(); }
  }

  private async load() {
    try { this.L = (await (await fetch(assetUrl(`art/ui/${this.name}/${this.name}.json`))).json()) as L; } catch { return; }
    const L = this.L, r = this.root;
    r.style.width = L.size[0] + 'px'; r.style.height = L.size[1] + 'px';
    const bg = el('img', 'ibg');
    bg.src = assetUrl(`art/ui/${this.name}/${this.name}_bg.png`); bg.alt = ''; bg.draggable = false;
    const bar = at(el('div', 'idrag'), 0, 0, L.size[0], 30);
    this.drag(bar);
    const close = at(el('button', 'ibtn iclose', ''), L.close[0], L.close[1], L.close[2], L.close[3]);
    close.setAttribute('aria-label', `Close ${this.caption.toLowerCase()}`);
    close.addEventListener('click', () => this.toggle(false));
    r.append(bg, at(el('div', 'it ititle2', this.caption), L.title[0], L.title[1] + 4, L.title[2]), bar, close);
    await this.build(L);
    if (this.open) { this.layout(); this.render(); }
  }

  /** środek ekranu, największa całkowita skala, która się mieści */
  private layout() {
    if (!this.L) return;
    const [w, h] = this.L.size;
    this.scale = Math.max(1, Math.floor(Math.min((innerWidth - 8) / w, (innerHeight - 8) / h)));
    this.root.style.zoom = String(this.scale);
    this.root.style.setProperty('--ol', `${1 / this.scale}px`);
    this.place((innerWidth - w * this.scale) / 2, Math.max(0, (innerHeight - h * this.scale) / 2));
  }
  private pos: [number, number] = [0, 0];
  private place(x: number, y: number) {
    const s = this.scale, w = this.L!.size[0] * s;
    x = Math.max(80 - w, Math.min(innerWidth - 80, x)); y = Math.max(0, Math.min(innerHeight - 40, y));
    this.pos = [x, y];
    this.root.style.left = Math.round(x / s) + 'px'; this.root.style.top = Math.round(y / s) + 'px';
  }
  private drag(bar: HTMLElement) {
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const dx = this.pos[0] - e.clientX, dy = this.pos[1] - e.clientY;
      bar.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => this.place(ev.clientX + dx, ev.clientY + dy);
      const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
      bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
    });
  }

  protected abstract build(L: L): void | Promise<void>;
  protected abstract render(): void;
}
