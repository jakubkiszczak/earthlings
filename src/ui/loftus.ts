// Okno Loftusa (elf czarodziej przy pałacu w Tornemii): lista przedmiotów z duszami, wyjęcie wybranej duszy za opłatą
// (BALANCE.souls.extract) i darmowy powrót do Stilden.
import './shop.css';
import { BALANCE } from '../data/balance';
import { SOUL_BY_ID, soulsIn } from '../data/souls';
import { ITEMS, SLOTS, soulText, type Inventory } from '../logic/items';
import type { ItemAt } from '../logic/souls';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export interface SoulRow { at: ItemAt; item: string; soul: string; worn: boolean }
/** każda włożona dusza osobno: najpierw założone, potem z plecaka */
export function soulRows(inv: Inventory): SoulRow[] {
  const of = (id: string | null, at: ItemAt, worn: boolean) => (id ? soulsIn(id).map((soul) => ({ at, item: id, soul, worn })) : []);
  return [...SLOTS.flatMap((s) => of(inv.eq[s], { eq: s }, true)), ...inv.bag.flatMap((id, i) => of(id, { bag: i }, false))];
}

export class LoftusWindow {
  private readonly root = document.createElement('div');
  private rows: SoulRow[] = [];
  open = false;
  message = '';
  ok = false;

  constructor(host: HTMLElement, private readonly state: () => { inv: Inventory; gold: number }, private readonly icon: (id: string) => string,
    private readonly on: { extract: (r: SoulRow) => void; home: () => void }) {
    this.root.className = 'loftus panel9';
    this.root.style.display = 'none';
    host.append(this.root);
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.classList.contains('sclose')) this.hide();
      else if (b.classList.contains('lhome')) { this.hide(); this.on.home(); }
      else if (b.dataset.i) this.on.extract(this.rows[Number(b.dataset.i)]);
    });
    addEventListener('keydown', (e) => { if (this.open && e.key === 'Escape') { e.stopImmediatePropagation(); this.hide(); } }, true);
  }

  show() { this.message = ''; this.open = true; this.root.style.display = ''; this.refresh(); }
  hide() { this.open = false; this.root.style.display = 'none'; }

  refresh() {
    if (!this.open) return;
    const s = this.state(), price = BALANCE.souls.extract;
    this.rows = soulRows(s.inv);
    this.root.innerHTML = '<div class="shead"><span>Loftus, Elven Wizard</span><button class="sclose" aria-label="Close">×</button></div>'
      + `<div class="sgreet">“I can call a soul out of its steel, unharmed. ${price.toLocaleString('en-US')} gold for each.”</div>`
      + `<div class="lrows">${this.rows.map((r, i) => `<div class="lrow"><img src="${this.icon(r.soul)}" alt=""><div><b>${esc(SOUL_BY_ID[r.soul].name)}</b> <small>${esc(soulText(SOUL_BY_ID[r.soul][ITEMS[r.item].slot === 'weapon' ? 'weapon' : 'gear']))}</small><br><small>${esc(ITEMS[r.item].name)}${r.worn ? ' (worn)' : ''}</small></div>`
        + `<button class="mbtn" data-i="${i}"${s.gold < price ? ' disabled' : ''}>Remove</button></div>`).join('') || '<div class="sempty">None of your items holds a soul.</div>'}</div>`
      + `<div class="sfoot"><span class="smsg${this.ok ? ' ok' : ''}">${esc(this.message)}</span><span>Gold: <b>${s.gold.toLocaleString('en-US')}</b></span><button class="mbtn lhome">Send me to Stilden</button></div>`;
  }
}
