// Okno stylistki Clary (ławka przy domu na północ od straganu Amary): podgląd postaci, wybór fryzury i koloru włosów,
// zapłata za usługę (BALANCE.stylist.price). Rasy z gotowych arkuszy – listy z RACE_HAIR, człowiek i elf – fryzury paper doll.
import './shop.css';
import { BALANCE } from '../data/balance';
import { canRestyle, HAIR_COLORS, HAIR_STYLES, RACE_HAIR, restyle, sameHair, type ClassId, type Look, type Race } from '../logic/character';
import type { Gear } from '../chars/chargen';
import { Preview } from './menu';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export interface StylistView { race: Race; cls: ClassId; look: Look; gear: Gear; gold: number }
/** pola wyglądu z fryzurą i kolorem oraz listy do wyboru */
export function hairChoices(race: Race, look: Look) {
  const own = RACE_HAIR[race];
  return own ? { styles: own.styles, colors: own.colors, style: look.mane ?? 'class', color: look.maneColor ?? own.colors[0].id, pick: (s: string, c: string): Partial<Look> => ({ mane: s, maneColor: c }) }
    : { styles: HAIR_STYLES[look.gender], colors: HAIR_COLORS as { id: string; name: string; swatch: string }[], style: look.hair, color: look.hairColor as string,
      pick: (s: string, c: string): Partial<Look> => ({ hair: s, hairColor: c as Look['hairColor'] }) };
}

export class StylistWindow {
  private readonly root = document.createElement('div');
  private pv: Preview | null = null;
  private look: Look | null = null;
  private timer = 0;
  open = false;
  message = '';
  busy = false;

  constructor(host: HTMLElement, private readonly state: () => StylistView, private readonly onApply: (look: Look) => void) {
    this.root.className = 'stylist panel9';
    this.root.style.display = 'none';
    host.append(this.root);
    this.root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.classList.contains('sclose')) { this.hide(); return; }
      if (b.dataset.turn) { this.pv?.turn(Number(b.dataset.turn)); return; }
      if (b.classList.contains('stcut')) { if (this.look && !this.busy) this.onApply(this.look); return; }
      const s = this.state(), h = hairChoices(s.race, this.look ?? s.look);
      if (b.dataset.style) this.choose(h.pick(b.dataset.style, h.color));
      else if (b.dataset.color) this.choose(h.pick(h.style, b.dataset.color));
    });
    // Esc zamyka tylko to okno (bez otwierania ustawień)
    addEventListener('keydown', (e) => { if (this.open && e.key === 'Escape') { e.stopImmediatePropagation(); this.hide(); } }, true);
  }

  private choose(p: Partial<Look>) {
    const s = this.state();
    this.look = restyle(s.race, s.look, p);
    this.message = '';
    this.refresh();
  }

  show() {
    const s = this.state();
    if (!canRestyle(s.race)) return;
    this.look = { ...s.look };
    this.message = '';
    this.open = true;
    this.root.style.display = '';
    this.root.innerHTML = '<div class="shead"><span>Clara the Stylist</span><button class="sclose" aria-label="Close">×</button></div>'
      + '<div class="sgreet">“Sit still and trust my scissors. New cut, new colour – one price.”</div>'
      + '<div class="stbody"><div class="stpv"><div class="stcv"></div><div><button class="mbtn" data-turn="1" aria-label="Turn left">◀</button><button class="mbtn" data-turn="-1" aria-label="Turn right">▶</button></div></div>'
      + '<div class="stpick"></div></div><div class="sfoot"></div>';
    this.pv = new Preview(3);
    this.root.querySelector('.stcv')!.append(this.pv.canvas);
    let last = performance.now();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => { const n = performance.now(); this.pv?.tick((n - last) / 1000); last = n; }, 100);
    this.refresh();
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    clearInterval(this.timer);
    this.pv?.destroy();
    this.pv = null;
    this.root.style.display = 'none';
  }

  refresh() {
    if (!this.open || !this.look) return;
    const s = this.state(), h = hairChoices(s.race, this.look), price = BALANCE.stylist.price, same = sameHair(this.look, s.look);
    // hełm zdjęty na czas przymiarki – inaczej zasłania fryzurę
    this.pv?.set({ race: s.race, cls: s.cls, ...this.look, gear: { ...s.gear, helm: 0 } } as Parameters<Preview['set']>[0]);
    this.root.querySelector('.stpick')!.innerHTML = `<div class="sth">Hairstyle</div><div class="stlist">${h.styles.map((x) => `<button class="mbtn${x.id === h.style ? ' on' : ''}" data-style="${x.id}">${esc(x.name)}</button>`).join('')}</div>`
      + `<div class="sth">Hair colour: <b>${esc(h.colors.find((c) => c.id === h.color)?.name ?? '')}</b></div>`
      + `<div class="stcols">${h.colors.map((c) => `<button class="stsw${c.id === h.color ? ' on' : ''}" data-color="${c.id}" aria-label="${esc(c.name)}" title="${esc(c.name)}"><i style="background:${c.swatch}"></i></button>`).join('')}</div>`;
    this.root.querySelector('.sfoot')!.innerHTML = `<span class="smsg${this.message.startsWith('There!') ? ' ok' : ''}">${esc(this.message || (same ? 'This is your current look.' : s.gold < price ? 'You do not have enough gold.' : ''))}</span>`
      + `<span>Gold: <b>${s.gold.toLocaleString('en-US')}</b></span><button class="mbtn stcut"${same || s.gold < price || this.busy ? ' disabled' : ''}>New look – ${price} gold</button>`;
  }
}
