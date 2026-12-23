// Okienko „na pewno?” (tak / nie) w stylu okienka ilości. Enter – tak, Esc – nie.
import './qtydialog.css';

export interface Ask { title: string; info?: string; yes?: string; no?: string; ok: () => void }

export class ConfirmDialog {
  private readonly box = document.createElement('div');
  private ask: Ask | null = null;

  constructor(host: HTMLElement) {
    this.box.className = 'qtydlg confirm panel9';
    this.box.setAttribute('role', 'alertdialog');
    host.append(this.box);
    this.box.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.box.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) this.close(b.classList.contains('qok'));
    });
    addEventListener('keydown', (e) => {
      if (!this.open || (e.key !== 'Escape' && e.key !== 'Enter')) return;
      e.stopImmediatePropagation(); e.preventDefault();
      this.close(e.key === 'Enter');
    }, { capture: true });
  }

  get open() { return !!this.ask; }

  show(a: Ask) {
    this.ask = a;
    const line = (cls: string, text: string) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; return d; };
    const btns = line('qbtns', ''), btn = (cls: string, text: string) => { const b = document.createElement('button'); b.className = cls; b.textContent = text; btns.append(b); };
    btn('qok', a.yes ?? 'Yes'); btn('qno', a.no ?? 'No');
    this.box.replaceChildren(line('qtitle', a.title), ...(a.info ? [line('qinfo', a.info)] : []), btns);
    this.box.classList.add('on');
  }

  close(yes = false) {
    const a = this.ask;
    this.ask = null;
    this.box.classList.remove('on');
    if (yes) a?.ok();
  }
}
