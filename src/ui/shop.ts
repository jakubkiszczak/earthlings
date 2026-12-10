// Okno handlu: dwie wyraźnie oddzielone połowy – po lewej towary kupca, po prawej przedmioty bohatera (ten sam styl
// wierszy, listy od góry do dołu z przewijaniem). Pod każdą listą koszyk: „Buy” (towar przeciągnięty albo kliknięty)
// i „Sell” (przedmiot bohatera), suma i przycisk zatwierdzenia. Przeciągnięcie stosu (mikstury, ryby, strzały…) otwiera
// okienko ilości (domyślnie 1, pole liczby i strzałki). Klik w koszyku oddaje cały wpis. Ekwipunek się nie otwiera.
import './shop.css';

export interface ShopRow {
  key: string; icon: string; name: string; price: number; color?: string; note?: string; disabled?: boolean;
  /** liczba sztuk (stos u bohatera, ilość w koszyku) */
  count?: number;
  /** można wybrać ilość (stos albo towar na sztuki) */
  stack?: boolean;
  /** największa ilość do wyboru */
  max?: number;
}
export interface ShopState {
  gold: number; buy: ShopRow[];
  /** przedmioty bohatera (plecak, mikstury, materiały) – pozostałe sztuki, cena sprzedaży za sztukę */
  own: ShopRow[];
  /** koszyk: towary do kupna (zgrupowane), liczba miejsc i suma */
  cart: ShopRow[]; cartSlots: number; cartTotal: number;
  /** przedmioty do sprzedaży (zgrupowane), liczba miejsc i suma */
  trade: ShopRow[]; slots: number; total: number;
  message?: string; /** nazwa sprzedawcy i powitanie */ title?: string; greet?: string;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export class ShopWindow {
  private readonly root = document.createElement('div');
  open = false;
  private last: ShopState | null = null;
  /** okienko ilości: wiersz i strona (kupno / sprzedaż) */
  private qty: { row: ShopRow; side: 'buy' | 'sell'; n: number } | null = null;

  constructor(host: HTMLElement, private readonly onCartAdd: (key: string, n: number) => void,
    private readonly onCartReturn: (key: string) => void, private readonly onBuy: () => void,
    private readonly onAdd: (key: string, n: number) => void, private readonly onReturn: (key: string) => void,
    private readonly onSell: () => void, private readonly onClose: () => void,
    private readonly tip?: (node: HTMLElement, fn: () => string) => void) {
    this.root.className = 'shop panel9';
    this.root.style.display = 'none';
    host.append(this.root);
    this.root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest('button') as HTMLButtonElement | null;
      if (b && !b.disabled) {
        if (b.dataset.buy) this.onCartAdd(b.dataset.buy, 1);
        else if (b.dataset.own) this.onAdd(b.dataset.own, 1);
        else if (b.classList.contains('sbuy')) this.onBuy();
        else if (b.classList.contains('ssell')) this.onSell();
        else if (b.classList.contains('sclose')) this.onClose();
        else if (b.classList.contains('qok')) this.qtyDone(true);
        else if (b.classList.contains('qno')) this.qtyDone(false);
        else if (b.classList.contains('qup')) this.qtySet((this.qty?.n ?? 1) + 1);
        else if (b.classList.contains('qdn')) this.qtySet((this.qty?.n ?? 1) - 1);
        return;
      }
      const c = t.closest<HTMLElement>('.sslot');
      if (c?.dataset.key) { if (c.closest('.scart')) this.onCartReturn(c.dataset.key); else this.onReturn(c.dataset.key); }
    });
    // towar kupca → koszyk (dane `offer:<id>`); przedmiot bohatera (też z okna ekwipunku) → sprzedaż (`bag:i`, `pot:hp`, `mat:fish`)
    this.root.addEventListener('dragstart', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.srow');
      if (!b || b.disabled || !e.dataTransfer) return;
      if (b.dataset.buy) e.dataTransfer.setData('text/plain', 'offer:' + b.dataset.buy);
      else if (b.dataset.own) e.dataTransfer.setData('text/plain', b.dataset.own);
      else return;
      e.dataTransfer.effectAllowed = 'copyMove';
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
      if (!z || !this.last) return;
      if (z.classList.contains('scart') && k.startsWith('offer:')) {
        e.preventDefault();
        const row = this.last.buy.find((r) => r.key === k.slice(6));
        if (row?.stack) this.ask(row, 'buy'); else this.onCartAdd(k.slice(6), 1);
      } else if (z.classList.contains('strade') && /^(bag|pot|mat):/.test(k)) {
        e.preventDefault();
        const row = this.last.own.find((r) => r.key === k);
        if (row?.stack && (row.max ?? 1) > 1) this.ask(row, 'sell'); else this.onAdd(k, 1);
      }
    });
    addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (this.qty && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); e.stopPropagation(); this.qtyDone(e.key === 'Enter'); return; }
      if (e.key === 'Escape') this.onClose();
    }, true);
  }

  show(s: ShopState) { this.open = true; this.qty = null; this.root.style.display = ''; this.render(s); }
  hide() { this.open = false; this.qty = null; this.root.style.display = 'none'; }
  /** otwarte okienko ilości (testy) */
  get askingQty() { return !!this.qty; }

  /** okienko ilości przy przeciągnięciu stosu */
  private ask(row: ShopRow, side: 'buy' | 'sell') {
    this.qty = { row, side, n: 1 };
    if (this.last) this.render(this.last);
    const inp = this.root.querySelector<HTMLInputElement>('.sqty input');
    inp?.focus(); inp?.select();
  }
  private qtyMax() { return Math.max(1, this.qty?.row.max ?? 99); }
  private qtySet(n: number) {
    if (!this.qty) return;
    this.qty.n = Math.max(1, Math.min(this.qtyMax(), Math.floor(n) || 1));
    const inp = this.root.querySelector<HTMLInputElement>('.sqty input');
    if (inp) inp.value = String(this.qty.n);
    const sum = this.root.querySelector('.sqty .qsum');
    if (sum) sum.textContent = `${(this.qty.n * this.qty.row.price).toLocaleString('en-US')} gold`;
  }
  private qtyDone(ok: boolean) {
    const q = this.qty;
    if (!q) return;
    const inp = this.root.querySelector<HTMLInputElement>('.sqty input');
    if (inp) this.qtySet(Number(inp.value));
    this.qty = null;
    if (ok) { if (q.side === 'buy') this.onCartAdd(q.row.key, q.n); else this.onAdd(q.row.key, q.n); }
    else if (this.last) this.render(this.last);
  }

  render(s: ShopState) {
    if (!this.open) return;
    this.last = s;
    // ikony w skali całkowitej, ok. 30–50% większe niż w HUD (14 px × k pikseli ekranu)
    const sc = parseFloat(getComputedStyle(this.root).getPropertyValue('--s')) || 2;
    this.root.style.setProperty('--ic', `${14 * Math.max(2, Math.round(sc * 1.4))}px`);
    const row = (r: ShopRow, attr: 'buy' | 'own', price: string) =>
      `<button class="srow" data-${attr}="${esc(r.key)}"${r.disabled ? ' disabled' : ' draggable="true"'} title="${esc(r.note ?? '')}">` +
      `<img class="px" src="${r.icon}" alt="" draggable="false"><span class="sname" style="color:${r.color ?? '#e8e2d4'}">${esc(r.name)}${r.count != null ? ` <small>×${r.count}</small>` : ''}</span>` +
      `<b class="sprice">${price}</b></button>`;
    const half = (cls: string, head: string, list: string, empty: string, basket: string) =>
      `<div class="shalf ${cls}"><h4>${head}</h4><div class="slist">${list || `<div class="sempty">${empty}</div>`}</div>${basket}</div>`;
    const cart = `<div class="scart"><h4>Buy</h4><div class="sgrid"></div>` +
      `<div class="shint">${s.cart.length ? 'Click an item to put it back.' : 'Drag goods here (or click them).'}</div>` +
      `<div class="stotal"><span>Total: <b>${s.cartTotal.toLocaleString('en-US')} gold</b></span><button class="sbuy"${s.cart.length ? '' : ' disabled'}>Buy</button></div></div>`;
    const sell = `<div class="strade"><h4>Sell <small>(25% of value)</small></h4><div class="sgrid"></div>` +
      `<div class="shint">${s.trade.length ? 'Click an item to take it back.' : 'Drag your items here (or click them).'}</div>` +
      `<div class="stotal"><span>Total: <b>${s.total.toLocaleString('en-US')} gold</b></span><button class="ssell"${s.trade.length ? '' : ' disabled'}>Sell</button></div></div>`;
    const q = this.qty;
    this.root.innerHTML =
      `<div class="shead"><span>${esc(s.title ?? 'Mailo the Merchant')}</span><button class="sclose" aria-label="Close">×</button></div>` +
      `<div class="sgreet">“${esc(s.greet ?? 'Arrows, boots for the road… and I’ll gladly buy whatever you bring back from the wilds.')}”</div>` +
      `<div class="shalves">` +
      half('smerch', 'Goods', s.buy.map((r) => row(r, 'buy', `${r.price} gold`)).join(''), 'Nothing for sale.', cart) +
      `<div class="sdiv"></div>` +
      half('shero', 'Your items', s.own.map((r) => row(r, 'own', `${r.price} gold`)).join(''), 'Your backpack is empty.', sell) +
      `</div>` +
      `<div class="sfoot"><span class="smsg"></span><span>Gold: <b>${s.gold.toLocaleString('en-US')}</b></span></div>` +
      (q ? `<div class="sqty"><div class="qbox"><div class="qtitle">${q.side === 'buy' ? 'Buy' : 'Sell'} how many?</div>` +
        `<div class="qitem"><img class="px" src="${q.row.icon}" alt=""><span style="color:${q.row.color ?? '#e8e2d4'}">${esc(q.row.name)}</span></div>` +
        `<div class="qrow"><button class="qdn" aria-label="Less">▼</button><input type="number" min="1" max="${this.qtyMax()}" value="${q.n}"><button class="qup" aria-label="More">▲</button></div>` +
        `<div class="qinfo">max ${this.qtyMax()} · <b class="qsum">${(q.n * q.row.price).toLocaleString('en-US')} gold</b></div>` +
        `<div class="qbtns"><button class="qok">OK</button><button class="qno">Cancel</button></div></div></div>` : '');
    (this.root.querySelector('.smsg') as HTMLElement).textContent = s.message ?? '';
    this.grid(this.root.querySelector('.scart .sgrid')!, s.cart, s.cartSlots, (r) => `−${r.price * (r.count ?? 1)} gold`);
    this.grid(this.root.querySelector('.strade .sgrid')!, s.trade, s.slots, (r) => `+${r.price * (r.count ?? 1)} gold`);
    const inp = this.root.querySelector<HTMLInputElement>('.sqty input');
    inp?.addEventListener('input', () => { const n = Number(inp.value); if (n >= 1) { this.qty!.n = Math.min(this.qtyMax(), Math.floor(n)); const sum = this.root.querySelector('.sqty .qsum'); if (sum) sum.textContent = `${(this.qty!.n * this.qty!.row.price).toLocaleString('en-US')} gold`; } });
    inp?.addEventListener('wheel', (e) => { e.preventDefault(); this.qtySet((this.qty?.n ?? 1) + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  }

  private grid(g: Element, rows: ShopRow[], slots: number, price: (r: ShopRow) => string) {
    for (let i = 0; i < slots; i++) {
      const r = rows[i], d = document.createElement('div');
      d.className = 'sslot' + (r ? ' full' : '');
      if (r) {
        d.dataset.key = r.key;
        d.style.setProperty('--rc', r.color ?? '#3a3040');
        d.innerHTML = `<img class="px" src="${r.icon}" alt="" draggable="false">${(r.count ?? 1) > 1 ? `<span class="scount">${r.count}</span>` : ''}`;
        this.tip?.(d, () => `${esc(r.name)}${(r.count ?? 1) > 1 ? ` ×${r.count}` : ''}<br><span style="color:#ffd84a">${price(r)}</span>`);
      }
      g.append(d);
    }
  }
}
