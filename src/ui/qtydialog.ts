// Okienko wyboru ilości (palenisko: ile sztab wytopić) – w stylu okienka ilości sklepu: ▲▼, wpisanie, kółko, Enter / Esc.
import './qtydialog.css';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface QtyAsk {
  title: string;
  /** opis pod tytułem (np. „4 Iron Ore → 1 Iron Bar”) */
  info: string;
  max: number;
  /** początkowa ilość */
  n?: number;
  /** podsumowanie dla ilości n (np. „uses 12 Iron Ore”) */
  sum: (n: number) => string;
  ok: (n: number) => void;
}

export class QtyDialog {
  private readonly box = document.createElement('div');
  private ask: QtyAsk | null = null;
  private n = 1;

  constructor(host: HTMLElement) {
    this.box.className = 'qtydlg panel9';
    this.box.setAttribute('role', 'dialog');
    host.append(this.box);
    this.box.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.box.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.classList.contains('qup')) this.set(this.n + 1);
      else if (b.classList.contains('qdn')) this.set(this.n - 1);
      else if (b.classList.contains('qmax')) this.set(this.ask?.max ?? 1);
      else if (b.classList.contains('qok')) this.confirm();
      else if (b.classList.contains('qno')) this.close();
    });
    this.box.addEventListener('wheel', (e) => { e.preventDefault(); this.set(this.n + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.key === 'Escape') { e.stopImmediatePropagation(); this.close(); }
      else if (e.key === 'Enter') { e.stopImmediatePropagation(); e.preventDefault(); this.confirm(); }
    }, { capture: true });
  }

  get open() { return this.box.classList.contains('on'); }
  close() { this.box.classList.remove('on'); this.ask = null; }

  show(a: QtyAsk) {
    this.ask = a;
    this.n = Math.max(1, Math.min(a.max, a.n ?? a.max));
    this.box.innerHTML = `<div class="qtitle">${esc(a.title)}</div><div class="qinfo">${esc(a.info)}</div>` +
      `<div class="qrow"><button class="qdn" aria-label="Less">▼</button><input type="number" min="1" max="${a.max}" value="${this.n}">` +
      `<button class="qup" aria-label="More">▲</button><button class="qmax">Max</button></div>` +
      `<div class="qinfo">max ${a.max} · <b class="qsum"></b></div>` +
      `<div class="qbtns"><button class="qok">OK</button><button class="qno">Cancel</button></div>`;
    const inp = this.box.querySelector('input')!;
    inp.addEventListener('input', () => { const v = Math.floor(Number(inp.value)); if (v >= 1) { this.n = Math.min(a.max, v); this.sum(); } });
    this.box.classList.add('on');
    this.sum();
    inp.focus(); inp.select();
  }

  private set(n: number) {
    if (!this.ask) return;
    this.n = Math.max(1, Math.min(this.ask.max, n));
    const inp = this.box.querySelector('input');
    if (inp) inp.value = String(this.n);
    this.sum();
  }

  private sum() {
    const s = this.box.querySelector('.qsum');
    if (s && this.ask) s.textContent = this.ask.sum(this.n);
  }

  private confirm() {
    const a = this.ask, n = this.n;
    this.close();
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (a && n >= 1) a.ok(n);
  }
}
