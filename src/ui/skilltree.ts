// Drzewko umiejętności (N): wiersze – progi poziomu postaci (od 2. u góry), kolumny – gałęzie, szare linie łamane – zależności.
// Układ i styl jak okno ekwipunku. Umiejętności na razie puste (dane przykładowe: src/data/skilltree.ts).
import { assetUrl } from '../assets';
import { SKILL_TREES, TIER_LEVELS, TREE_COLS, type TreeNode } from '../data/skilltree';
import type { ClassId } from '../logic/character';
import { elbow, nodeState } from '../logic/skilltree';
import { ArtWindow, at, el, type ArtLayout } from './artwin';
import { hudArt } from './hudscale';

interface Layout extends ArtLayout {
  tree: { box: number[]; top: number; row: number; slot: number; plate: number[]; x0: number; x1: number };
  info: number[];
}
/** opanowane umiejętności – mechanika nauki przyjdzie razem z listą umiejętności */
const LEARNED: ReadonlySet<string> = new Set();

export class SkillTreeWindow extends ArtWindow<Layout> {
  private readonly cv = el('canvas', 'stlinks');
  private readonly body = el('div');
  private readonly text = el('div', 'sttext');
  private sel: string | null = null;

  constructor(host: HTMLElement, private readonly who: () => { cls: ClassId; className: string; level: number }) {
    super(host, 'skilltree', 'SKILL TREE');
  }

  protected build(L: Layout) {
    this.cv.width = L.size[0]; this.cv.height = L.size[1];
    this.root.append(at(this.cv, 0, 0, L.size[0], L.size[1]), at(this.body, 0, 0), at(this.text, L.info[0] + 12, L.info[1] + 12, L.info[2] - 24, L.info[3] - 24));
  }

  protected render() {
    const L = this.L;
    if (!L) return;
    const { cls, className, level } = this.who(), T = L.tree, S = T.slot, tree = SKILL_TREES[cls];
    const step = (T.x1 - T.x0 - S) / TREE_COLS;
    const pos = (n: TreeNode): [number, number] => [Math.round(T.x0 + n.col * step), T.top + TIER_LEVELS.indexOf(n.level as (typeof TIER_LEVELS)[number]) * T.row];
    // linie zależności: szare, a przy opanowanym rodzicu – złote
    const c = this.cv.getContext('2d')!;
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    const by = new Map(tree.map((n) => [n.id, n]));
    for (const pass of [0, 1]) for (const n of tree) for (const k of n.needs) {
      const p = by.get(k);
      if (!p) continue;
      const [x0, y0] = pos(p), [x1, y1] = pos(n), on = LEARNED.has(k), h = S >> 1;
      for (const [x, y, w, hh] of elbow(x0 + h, y0 + S, x1 + h, y1)) {
        if (!pass) { c.fillStyle = '#101a14'; c.fillRect(x - 1, y - 1, w + 2, hh + 2); }
        else { c.fillStyle = on ? '#d8a848' : '#6c746c'; c.fillRect(x, y, w, hh); c.fillStyle = on ? '#ffe28c' : '#8a928a'; c.fillRect(x, y, w > hh ? w : 1, w > hh ? 1 : hh); }
      }
    }
    this.body.replaceChildren();
    const [px, py, pw, ph] = T.plate;
    TIER_LEVELS.forEach((lv, i) => {
      const e = at(el('div', 'it c stlv' + (level >= lv ? '' : ' off'), `<small>Level</small>${lv}`), px, T.top + i * T.row + py + 2, pw, ph);
      e.style.position = 'absolute';
      this.body.append(e);
    });
    for (const n of tree) {
      const [x, y] = pos(n), st = nodeState(n, level, LEARNED);
      const b = at(el('button', `stnode ${st}${this.sel === n.id ? ' sel' : ''}`), x, y, S, S);
      b.style.position = 'absolute';
      b.style.backgroundImage = `url(${assetUrl('art/ui/skilltree/slot.png')})`;
      b.setAttribute('aria-label', n.name ?? `Empty skill, level ${n.level}`);
      b.dataset.id = n.id;
      if (n.icon) { const im = el('img'); im.src = hudArt(`skills/${n.icon}`); im.alt = ''; b.append(im); }
      b.addEventListener('click', () => { this.sel = this.sel === n.id ? null : n.id; this.render(); });
      b.addEventListener('mouseenter', () => this.info(n));
      b.addEventListener('mouseleave', () => this.info(by.get(this.sel ?? '') ?? null));
      this.body.append(b);
    }
    this.info(by.get(this.sel ?? '') ?? null);
    this.text.dataset.cls = className;
  }

  private info(n: TreeNode | null) {
    const { className, level } = this.who();
    const head = `<b style="font-size:16px">${className}</b> <span class="dim">level ${level}</span><br><br>`;
    if (!n) { this.text.innerHTML = `${head}Skills grow from the top down. A grey line shows which skill you need first.<br><br><span class="dim">This is a preview – the skills of each class are coming soon.</span>`; return; }
    const need = n.needs.length ? `${n.needs.length} skill${n.needs.length > 1 ? 's' : ''} linked above` : 'none';
    this.text.innerHTML = `${head}<b>${n.name ?? 'Empty skill'}</b><br>${n.desc ?? '<span class="dim">Coming soon.</span>'}<br><br>Required level: <b>${n.level}</b>${level >= n.level ? '' : ` <span class="dim">(${n.level - level} more)</span>`}<br>Required skills: <b>${need}</b>`;
  }
}
