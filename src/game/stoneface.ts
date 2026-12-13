// Okno rozmowy questu „The Stone Face” (logika: src/logic/stoneface.ts) i licznik celu pod ramką postaci.
// Wygląd jak okno zadania Liwii (quest.css). Wybór wykonuje efekty przez `apply` (gra: plecak, złoto, PD, handel,
// wejście do pokoju woźnicy); gdy efektu nie da się wykonać (np. brak towaru), okno zostaje z komunikatem.
import './quest.css';
import { SF_TITLE, sfObjective, type Dialog, type Effect, type SfCtx, type SfState } from '../logic/stoneface';

interface Deps {
  host: HTMLElement;
  state: SfState;
  ctx: () => SfCtx;
  fishIds: () => string[];
  /** wykonanie efektów wyboru; zwraca komunikat błędu albo null */
  apply(fx: Effect[]): string | null;
  /** po zmianie stanu zadania (zapis) */
  onChange(): void;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export class StoneFaceUi {
  private readonly box = document.createElement('div');
  private readonly tracker = document.createElement('div');
  constructor(private readonly d: Deps) {
    this.box.className = 'qdialog panel9';
    this.box.setAttribute('role', 'dialog');
    this.tracker.className = 'qtracker';
    d.host.append(this.box, this.tracker);
    this.box.addEventListener('pointerdown', (e) => e.stopPropagation());
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open) { e.stopImmediatePropagation(); this.close(); } }, { capture: true });
    this.renderTracker();
  }

  get open() { return this.box.classList.contains('on'); }
  close() { this.box.classList.remove('on'); this.renderTracker(); }

  /** pokazanie rozmowy */
  show(dl: Dialog) {
    this.box.setAttribute('aria-label', dl.who);
    this.box.innerHTML = `<div class="qwho">${esc(dl.who)}</div><div class="qtext">${esc(dl.text)}</div>`
      + (dl.note ? `<div class="qnote">${esc(dl.note)}</div>` : '');
    const row = document.createElement('div');
    row.className = 'qbtns';
    for (const c of dl.choices) {
      const b = document.createElement('button');
      b.className = 'qbtn';
      b.textContent = c.label;
      b.addEventListener('click', () => {
        const err = c.fx?.length ? this.d.apply(c.fx) : null;
        if (err) { this.show({ ...dl, note: err }); return; }
        if (c.fx?.some((f) => 'set' in f)) this.d.onChange();
        if (c.next && this.open) this.show(c.next); else if (!c.fx?.some((f) => 'open' in f || 'enter' in f)) this.close(); else this.box.classList.remove('on');
        this.renderTracker();
      });
      row.append(b);
    }
    this.box.append(row);
    this.box.classList.add('on');
    (row.firstChild as HTMLElement | null)?.focus();
  }

  /** licznik celu (pod ramką postaci, w miejscu licznika Liwii – oba zadania nie trwają naraz) */
  renderTracker() {
    const goal = sfObjective(this.d.state, this.d.ctx(), this.d.fishIds());
    this.tracker.hidden = !goal;
    this.tracker.innerHTML = goal ? `<b>${SF_TITLE}</b><br>${esc(goal)}` : '';
  }
}
