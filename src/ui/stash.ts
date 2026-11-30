// Okno skrzyni przy fontannie: siatka miejsc skrzyni obok otwartego ekwipunku. Przedmioty przeciąga się (drag & drop)
// między plecakiem a skrzynią; kliknięcie w przedmiot w skrzyni też przenosi go do plecaka. Najechanie – statystyki przedmiotu.
import './shop.css';

/** miejsce skrzyni: null – puste */
export interface StashCell { key: string; icon: string; color: string; tip: string }
export interface StashState { slots: (StashCell | null)[]; free: number; message?: string }

export class StashWindow {
  private readonly root = document.createElement('div');
  open = false;
  private last: StashState | null = null;

  constructor(host: HTMLElement, private readonly onMove: (key: string) => void, private readonly onClose: () => void,
    private readonly tip: (node: HTMLElement, fn: () => string) => void) {
    this.root.className = 'stash2 panel9';
    this.root.style.display = 'none';
    host.append(this.root);
    this.root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.sclose')) { this.onClose(); return; }
      const c = t.closest<HTMLElement>('.sslot');
      if (c?.dataset.key) this.onMove(c.dataset.key);
    });
    // przedmiot z plecaka upuszczony na skrzynię
    this.root.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('text/plain')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; this.root.classList.add('drop'); } });
    this.root.addEventListener('dragleave', (e) => { if (!this.root.contains(e.relatedTarget as Node)) this.root.classList.remove('drop'); });
    this.root.addEventListener('drop', (e) => {
      this.root.classList.remove('drop');
      const k = e.dataTransfer?.getData('text/plain') ?? '';
      if (!k.startsWith('bag:')) return;
      e.preventDefault();
      this.onMove(k);
    });
    addEventListener('keydown', (e) => { if (this.open && e.key === 'Escape') this.onClose(); });
  }

  /** pokaż obok okna ekwipunku (prostokąt na ekranie) albo na środku */
  show(s: StashState, beside: DOMRect | null) {
    this.open = true;
    this.root.style.display = '';
    this.place(beside);
    this.render(s);
  }
  hide() { this.open = false; this.root.style.display = 'none'; }

  place(beside: DOMRect | null) {
    if (beside) {
      // obok ekwipunku: po prawej, a gdy się nie mieści – po lewej
      const w = this.root.offsetWidth || 300;
      const x = beside.right + 8 + w <= innerWidth ? beside.right + 8 : Math.max(0, beside.left - 8 - w);
      this.root.style.left = Math.round(x) + 'px';
      this.root.style.top = Math.round(Math.max(0, Math.min(innerHeight - 60, beside.top))) + 'px';
      this.root.style.transform = '';
    }
    else { this.root.style.left = '50%'; this.root.style.top = '20%'; this.root.style.transform = 'translateX(-50%)'; }
  }

  render(s: StashState) {
    this.last = s;
    if (!this.open) return;
    this.root.innerHTML =
      `<div class="shead"><span>Your chest</span><button class="sclose" aria-label="Close">×</button></div>` +
      `<div class="sgreet">Shared by all your characters. Drag items between the chest and your backpack.</div>` +
      `<div class="sgrid"></div>` +
      `<div class="sfoot"><span class="smsg"></span><span class="sfree">Free: ${s.free} / ${s.slots.length}</span></div>`;
    (this.root.querySelector('.smsg') as HTMLElement).textContent = s.message ?? '';
    const g = this.root.querySelector('.sgrid')!;
    s.slots.forEach((c) => {
      const d = document.createElement('div');
      d.className = 'sslot' + (c ? ' full' : '');
      if (c) {
        d.dataset.key = c.key;
        d.style.setProperty('--rc', c.color);
        d.innerHTML = `<img class="px" src="${c.icon}" alt="" draggable="false">`;
        d.draggable = true;
        d.addEventListener('dragstart', (e) => { e.dataTransfer?.setData('text/plain', c.key); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; });
        this.tip(d, () => c.tip);
      }
      g.append(d);
    });
  }

  get state() { return this.last; }
}
