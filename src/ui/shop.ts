// Okno handlu u kupca w stylu skrzyni i ekwipunku. Kupno: towar z listy przeciąga się (albo klika) do koszyka, suma
// i przycisk „Buy”. Sprzedaż: przedmioty z plecaka (też stosy mikstur i materiałów) upuszcza się w siatkę sprzedaży,
// suma i przycisk „Sell”. Klik w wpis w koszyku / siatce oddaje go przed zatwierdzeniem. Okno otwiera się obok ekwipunku.
import './shop.css';

export interface ShopRow { key: string; icon: string; name: string; price: number; color?: string; note?: string; disabled?: boolean; count?: number }
export interface ShopState {
  gold: number; buy: ShopRow[];
  /** koszyk: towary odłożone do kupna, liczba miejsc i suma */
  cart: ShopRow[]; cartSlots: number; cartTotal: number;
  /** okno handlu: przedmioty odłożone do sprzedaży i liczba miejsc */
  trade: ShopRow[]; slots: number; total: number;
  message?: string; /** nazwa sprzedawcy i powitanie */ title?: string; greet?: string;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export class ShopWindow {
  private readonly root = document.createElement('div');
  open = false;

  constructor(host: HTMLElement, private readonly onCartAdd: (key: string) => void,
    private readonly onCartReturn: (index: number) => void, private readonly onBuy: () => void,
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
        if (b.dataset.buy) this.onCartAdd(b.dataset.buy);
        else if (b.classList.contains('sbuy')) this.onBuy();
        else if (b.classList.contains('ssell')) this.onSell();
        else if (b.classList.contains('sclose')) this.onClose();
        return;
      }
      const c = t.closest<HTMLElement>('.sslot');
      if (c?.dataset.i != null) { if (c.closest('.scart')) this.onCartReturn(Number(c.dataset.i)); else this.onReturn(Number(c.dataset.i)); }
    });
    // towar z listy → koszyk (dane `offer:<id>`); przedmiot albo stos z plecaka → siatka sprzedaży
    this.root.addEventListener('dragstart', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.srow');
      if (!b?.dataset.buy || b.disabled || !e.dataTransfer) return;
      e.dataTransfer.setData('text/plain', 'offer:' + b.dataset.buy);
      e.dataTransfer.effectAllowed = 'copy';
    });
    const zoneOf = (n: EventTarget | null) => (n instanceof Node ? (n instanceof Element ? n : n.parentElement)?.closest('.scart, .strade') : null) ?? null;
    this.root.addEventListener('dragover', (e) => {
      const z = zoneOf(e.target);
      if (!e.dataTransfer?.types.includes('text/plain') || !z) return;
      e.preventDefault(); e.dataTransfer.dropEffect = z.classList.contains('scart') ? 'copy' : 'move';
      this.root.querySelectorAll('.drop').forEach((n) => n !== z && n.classList.remove('drop'));
      z.classList.add('drop');
    });
    this.root.addEventListener('dragleave', (e) => { const z = zoneOf(e.target); if (z && !z.contains(e.relatedTarget as Node)) z.classList.remove('drop'); });
    this.root.addEventListener('drop', (e) => {
      const z = zoneOf(e.target);
      this.root.querySelectorAll('.drop').forEach((n) => n.classList.remove('drop'));
      const k = e.dataTransfer?.getData('text/plain') ?? '';
      if (!z) return;
      if (z.classList.contains('scart') && k.startsWith('offer:')) { e.preventDefault(); this.onCartAdd(k.slice(6)); }
      else if (z.classList.contains('strade') && /^(bag|pot|mat):/.test(k)) { e.preventDefault(); this.onAdd(k); }
    });
    addEventListener('keydown', (e) => { if (this.open && e.key === 'Escape') this.onClose(); });
  }

  show(s: ShopState) { this.open = true; this.root.style.display = ''; this.render(s); }
  hide() { this.open = false; this.root.style.display = 'none'; }

  render(s: ShopState) {
    if (!this.open) return;
    const row = (r: ShopRow) =>
      `<button class="srow" data-buy="${esc(r.key)}"${r.disabled ? ' disabled' : ' draggable="true"'} title="${esc(r.note ?? '')}">` +
      `<img class="px" src="${r.icon}" alt=""><span class="sname" style="color:${r.color ?? '#e8e2d4'}">${esc(r.name)}${r.count != null ? ` <small>×${r.count}</small>` : ''}</span>` +
      `<b class="sprice">${r.price} gold</b></button>`;
    this.root.innerHTML =
      `<div class="shead"><span>${esc(s.title ?? 'Mailo the Merchant')}</span><button class="sclose" aria-label="Close">×</button></div>` +
      `<div class="sgreet">“${esc(s.greet ?? 'Arrows, boots for the road… and I’ll gladly buy whatever you bring back from the wilds.')}”</div>` +
      `<div class="scols"><div class="scol"><h4>Goods</h4>${s.buy.map(row).join('')}</div><div class="sside">` +
      `<div class="scart"><h4>Buy</h4><div class="sgrid"></div>` +
      `<div class="shint">${s.cart.length ? 'Click an item to put it back.' : 'Drag goods here (or click them).'}</div>` +
      `<div class="stotal"><span>Total: <b>${s.cartTotal.toLocaleString('en-US')} gold</b></span><button class="sbuy"${s.cart.length ? '' : ' disabled'}>Buy</button></div></div>` +
      `<div class="strade"><h4>Sell <small>(25% of value)</small></h4><div class="sgrid"></div>` +
      `<div class="shint">${s.trade.length ? 'Click an item to take it back.' : 'Drag items from your backpack here.'}</div>` +
      `<div class="stotal"><span>Total: <b>${s.total.toLocaleString('en-US')} gold</b></span><button class="ssell"${s.trade.length ? '' : ' disabled'}>Sell</button></div></div></div></div>` +
      `<div class="sfoot"><span class="smsg"></span><span>Gold: <b>${s.gold.toLocaleString('en-US')}</b></span></div>`;
    (this.root.querySelector('.smsg') as HTMLElement).textContent = s.message ?? '';
    this.grid(this.root.querySelector('.scart .sgrid')!, s.cart, s.cartSlots, (r) => `−${r.price} gold`);
    this.grid(this.root.querySelector('.strade .sgrid')!, s.trade, s.slots, (r) => `+${r.price} gold`);
  }

  private grid(g: Element, rows: ShopRow[], slots: number, price: (r: ShopRow) => string) {
    for (let i = 0; i < slots; i++) {
      const r = rows[i], d = document.createElement('div');
      d.className = 'sslot' + (r ? ' full' : '');
      if (r) {
        d.dataset.i = String(i);
        d.dataset.key = r.key;
        d.style.setProperty('--rc', r.color ?? '#3a3040');
        d.innerHTML = `<img class="px" src="${r.icon}" alt="" draggable="false">`;
        this.tip?.(d, () => `${esc(r.name)}<br><span style="color:#ffd84a">${price(r)}</span>`);
      }
      g.append(d);
    }
  }
}
