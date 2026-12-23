// Dziennik zadań (J): księga – po lewej lista zadań z przełącznikiem „na liście po lewej stronie ekranu”, po prawej opis, cel, nagroda
// i nawigacja (strzałki do następnego kroku). QuestTracker – lista włączonych zadań pod ramką postaci.
import './questlog.css';
import type { LogState, QuestEntry, QuestId } from '../logic/questlog';
import { ArtWindow, at, el, type ArtLayout } from './artwin';

interface Layout extends ArtLayout { left: number[]; right: number[] }
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export class QuestLogWindow extends ArtWindow<Layout> {
  private readonly list = el('div', 'qllist');
  private readonly page = el('div', 'qlpage');
  private sel: QuestId | null = null;
  /** zakładka: zadania w toku albo zrealizowane */
  private tab: 'active' | 'done' = 'active';
  private readonly tabs = el('div', 'qltabs');
  private last = '';

  constructor(host: HTMLElement, private readonly d: { entries(): QuestEntry[]; log: LogState; onChange(): void }) { super(host, 'questlog', 'QUEST LOG'); }

  protected build(L: Layout) {
    const [x, y, w, h] = L.left, [x2, y2, w2, h2] = L.right;
    this.root.append(at(this.tabs, x, y, w), at(el('div', 'it qlhead', 'Details'), x2, y2, w2), at(this.list, x, y + 26, w, h - 26), at(this.page, x2, y2 + 26, w2, h2 - 26));
    this.list.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  }

  toggleTracked(id: QuestId) { const o = this.d.log.off, i = o.indexOf(id); if (i >= 0) o.splice(i, 1); else o.push(id); this.changed(); }
  toggleNav(id: QuestId) { this.d.log.nav = this.d.log.nav === id ? null : id; this.changed(); }
  private changed() { this.d.onChange(); this.render(); }

  /** po zmianie zadań (przerysowanie tylko, gdy coś się zmieniło) */
  refresh() { if (this.open && JSON.stringify(this.d.entries().map((q) => [q.id, q.goal])) !== this.last) this.render(); }

  protected render() {
    const all = this.d.entries(), log = this.d.log, qs = all.filter((q) => !!q.done === (this.tab === 'done'));
    this.last = JSON.stringify(all.map((q) => [q.id, q.goal]));
    this.tabs.replaceChildren(...(['active', 'done'] as const).map((id) => {
      const b = el('button', 'qltab' + (this.tab === id ? ' on' : ''), `${id === 'done' ? 'Completed' : 'Active'} (${all.filter((q) => !!q.done === (id === 'done')).length})`);
      b.dataset.tab = id;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(this.tab === id));
      b.addEventListener('click', () => { this.tab = id; this.sel = null; this.render(); });
      return b;
    }));
    const cur = qs.find((q) => q.id === this.sel) ?? qs[0] ?? null;
    this.sel = cur?.id ?? null;
    this.list.replaceChildren();
    for (const q of qs) {
      const on = !log.off.includes(q.id), row = el('div', 'qlrow' + (q === cur ? ' sel' : '') + (q.done ? ' done' : ''));
      row.dataset.q = q.id;
      const box = el('button', 'qlbox' + (q.done ? ' ok' : on ? ' on' : ''));
      box.setAttribute('role', 'checkbox'); box.setAttribute('aria-checked', String(on)); box.setAttribute('aria-label', `Show ${q.title} on screen`);
      box.title = q.done ? 'Completed' : on ? 'Shown on screen (click to hide)' : 'Hidden (click to show on screen)';
      box.disabled = q.done;
      box.addEventListener('click', (e) => { e.stopPropagation(); this.toggleTracked(q.id); });
      const name = el('button', 'qlname', esc(q.title) + (log.nav === q.id && !q.done ? ' <i class="qlarrow"></i>' : ''));
      name.addEventListener('click', () => { this.sel = q.id; this.render(); });
      row.append(box, name);
      this.list.append(row);
    }
    if (!qs.length) this.list.append(el('div', 'qlempty', this.tab === 'done' ? 'No completed quests yet.' : 'No active quests. Look for people with a yellow mark above their heads.'));
    this.page.replaceChildren();
    if (!cur) return;
    this.page.append(el('div', 'qltitle', esc(cur.title)), el('div', 'qldim', `Given by ${esc(cur.giver)}`), el('p', '', esc(cur.story)), el('div', 'qlsub', cur.done ? 'Status' : 'Next step'), el('p', 'qlgoal', esc(cur.goal)),
      el('div', 'qlsub', 'Reward'), el('p', '', esc(cur.reward)));
    if (cur.done) return;
    const row = el('div', 'qlbtns'), nav = el('button', 'qlbtn nav' + (log.nav === cur.id ? ' on' : ''), log.nav === cur.id ? 'Stop navigation' : 'Navigate'), tr = el('button', 'qlbtn track', log.off.includes(cur.id) ? 'Show on screen' : 'Hide from screen');
    nav.addEventListener('click', () => this.toggleNav(cur.id));
    tr.addEventListener('click', () => this.toggleTracked(cur.id));
    row.append(nav, tr);
    this.page.append(row);
  }
}

/** lista włączonych zadań po lewej stronie ekranu */
export class QuestTracker {
  private readonly box = el('div', 'qtracks');
  private last = '';
  constructor(host: HTMLElement) { host.append(this.box); }
  render(qs: QuestEntry[], log: LogState) {
    const html = qs.filter((q) => !q.done && !log.off.includes(q.id))
      .map((q) => `<div class="qtracker" data-q="${q.id}"><b>${esc(q.title)}</b>${log.nav === q.id ? ' <i class="qlarrow"></i>' : ''}<br>${esc(q.goal)}</div>`).join('');
    if (html !== this.last) this.box.innerHTML = this.last = html;
  }
  text(id: QuestId) { return this.box.querySelector(`[data-q="${id}"]`)?.textContent ?? ''; }
}
