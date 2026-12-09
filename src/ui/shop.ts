// Okno handlu u kupca w stylu skrzyni i ekwipunku: kupno (klik w ofertę) i sprzedaż przeciąganiem – przedmioty z plecaka
// (też stosy mikstur i materiałów) upuszcza się w siatkę handlu, suma ceny i przycisk „Sell”; klik w przedmiot w siatce
// odkłada go z powrotem do plecaka przed zatwierdzeniem. Okno otwiera się obok ekwipunku.
import './shop.css';

export interface ShopRow { key: string; icon: string; name: string; price: number; color?: string; note?: string; disabled?: boolean; count?: number }
export interface ShopState {
  gold: number; buy: ShopRow[];
  /** okno handlu: przedmioty odłożone do sprzedaży i liczba miejsc */
  trade: ShopRow[]; slots: number; total: number;
  message?: string; /** nazwa sprzedawcy i powitanie */ title?: string; greet?: string;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export class ShopWindow {
  private readonly root = document.createElement('div');
  open = false;

  constructor(host: HTMLElement, private readonly onBuy: (key: string) => void,
    private readonly onAdd: (key: string) => void, private readonly onReturn: (index: number) => void,
    private readonly onSell: () => void, private readonly onClose: () => void,
    private readonly tip?: (node: HTMLElement, fn: () => string) => void) {
    this.root.className = 'shop panel9';
    this.root.style.display = 'none';
    host.append(this.root);
    this.root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest('button') as HTMLButtonElement | null;
      if (b && !b.disabled) {
        if (b.dataset.buy) this.onBuy(b.dataset.buy);
        else if (b.classList.contains('ssell')) this.onSell();
        else if (b.classList.contains('sclose')) this.onClose();
        return;
      }
      const c = t.closest<HTMLElement>('.sslot');
      if (c?.dataset.i != null) this.onReturn(Number(c.dataset.i));
    });
    // przedmiot albo stos z plecaka upuszczony na okno handlu
    const zone = () => this.root.querySelector('.strade');
    this.root.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types.includes('text/plain') || !zone()?.contains(e.target as Node)) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move'; this.root.classList.add('drop');
    });
    this.root.addEventListener('dragleave', (e) => { if (!zone()?.contains(e.relatedTarget as Node)) this.root.classList.remove('drop'); });
    this.root.addEventListener('drop', (e) => {
      this.root.classList.remove('drop');
      const k = e.dataTransfer?.getData('text/plain') ?? '';
      if (!/^(bag|pot|mat):/.test(k)) return;
      e.preventDefault();
      this.onAdd(k);
    });
    addEventListener('keydown', (e) => { if (this.open && e.key === 'Escape') this.onClose(); });
  }

  show(s: ShopState) { this.open = true; this.root.style.display = ''; this.render(s); }
  hide() { this.open = false; this.root.style.display = 'none'; }

  render(s: ShopState) {
    if (!this.open) return;
    const row = (r: ShopRow) =>
      `<button class="srow" data-buy="${esc(r.key)}"${r.disabled ? ' disabled' : ''} title="${esc(r.note ?? '')}">` +
      `<img class="px" src="${r.icon}" alt=""><span class="sname" style="color:${r.color ?? '#e8e2d4'}">${esc(r.name)}${r.count != null ? ` <small>×${r.count}</small>` : ''}</span>` +
      `<b class="sprice">${r.price} gold</b></button>`;
    this.root.innerHTML =
      `<div class="shead"><span>${esc(s.title ?? 'Bronek the Merchant')}</span><button class="sclose" aria-label="Close">×</button></div>` +
      `<div class="sgreet">“${esc(s.greet ?? 'Arrows, boots for the road… and I’ll gladly buy whatever you bring back from the wilds.')}”</div>` +
      `<div class="scols"><div class="scol"><h4>Buy</h4>${s.buy.map(row).join('')}</div>` +
      `<div class="strade"><h4>Sell <small>(25% of value)</small></h4><div class="sgrid"></div>` +
      `<div class="shint">${s.trade.length ? 'Click an item to take it back.' : 'Drag items from your backpack here.'}</div>` +
      `<div class="stotal"><span>Total: <b>${s.total.toLocaleString('en-US')} gold</b></span><button class="ssell"${s.trade.length ? '' : ' disabled'}>Sell</button></div></div></div>` +
      `<div class="sfoot"><span class="smsg"></span><span>Gold: <b>${s.gold.toLocaleString('en-US')}</b></span></div>`;
    (this.root.querySelector('.smsg') as HTMLElement).textContent = s.message ?? '';
    const g = this.root.querySelector('.sgrid')!;
    for (let i = 0; i < s.slots; i++) {
      const r = s.trade[i], d = document.createElement('div');
      d.className = 'sslot' + (r ? ' full' : '');
      if (r) {
        d.dataset.i = String(i);
        d.dataset.key = r.key;
        d.style.setProperty('--rc', r.color ?? '#3a3040');
        d.innerHTML = `<img class="px" src="${r.icon}" alt="" draggable="false">`;
        this.tip?.(d, () => `${esc(r.name)}<br><span style="color:#ffd84a">+${r.price} gold</span>`);
      }
      g.append(d);
    }
  }
}
