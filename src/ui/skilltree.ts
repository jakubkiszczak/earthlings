// Drzewko umiejętności (N): wiersze – progi poziomu postaci (pięć naraz, kółko myszy albo strzałki przewijają), kolumny –
// cztery gałęzie po dwa miejsca, linie łamane – zależności. Nauka i rangi za punkty z awansów (src/data/skills.ts, logic/skilltree.ts).
import { assetUrl } from '../assets';
import { BALANCE } from '../data/balance';
import { BRANCHES, nodeInfo, SKILL_TREES, TIER_LEVELS, treeOf, type NodeId, type TreeNode } from '../data/skills';
import type { ClassId, Race } from '../logic/character';
import { canLearn, elbow, MAX_RANK, nodeState, rankOf, type SkillState } from '../logic/skilltree';
import { ArtWindow, at, el, type ArtLayout } from './artwin';

interface Layout extends ArtLayout {
  tree: { box: number[]; top: number; row: number; slot: number; plate: number[]; x0: number; x1: number };
  info: number[];
}
export interface TreeOwner { cls: ClassId; race: Race; className: string; level: number; state: SkillState; icon: (id: NodeId) => string; /** opanowana umiejętność, którą można położyć na tacy */ bindable: (id: NodeId) => boolean }
/** wiersze widoczne naraz (tyle tabliczek poziomu ma tło okna) */
const ROWS = 5;

export class SkillTreeWindow extends ArtWindow<Layout> {
  private readonly cv = el('canvas', 'stlinks');
  private readonly body = el('div');
  private readonly text = el('div', 'sttext');
  private readonly learnBtn = el('button', 'stlearn');
  private sel: NodeId | null = null;
  /** pierwszy widoczny wiersz */
  private first = 0;

  constructor(host: HTMLElement, private readonly who: () => TreeOwner, private readonly onLearn: (id: NodeId) => void) {
    super(host, 'skilltree', 'SKILL TREE');
  }

  protected build(L: Layout) {
    this.cv.width = L.size[0]; this.cv.height = L.size[1];
    this.root.append(at(this.cv, 0, 0, L.size[0], L.size[1]), at(this.body, 0, 0), at(this.text, L.info[0] + 12, L.info[1] + 10, L.info[2] - 24, L.info[3] - 64),
      at(this.learnBtn, L.info[0] + 12, L.info[1] + L.info[3] - 44, L.info[2] - 24, 30));
    this.learnBtn.addEventListener('click', () => { if (this.sel) { this.onLearn(this.sel); this.render(); } });
    this.root.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); this.scroll(Math.sign(e.deltaY)); }, { passive: false });
  }
  /** przewinięcie o całe wiersze (tło z tabliczkami stoi w miejscu) */
  private scroll(d: number) {
    const f = Math.max(0, Math.min(TIER_LEVELS.length - ROWS, this.first + d));
    if (f !== this.first) { this.first = f; this.render(); }
  }

  protected render() {
    const L = this.L;
    if (!L) return;
    const { cls, race, className, level, state, icon, bindable } = this.who(), T = L.tree, S = T.slot, tree = treeOf(cls, race);
    const step = (T.x1 - T.x0) / (BRANCHES * 2), seen = (n: TreeNode) => n.row >= this.first && n.row < this.first + ROWS;
    const pos = (n: TreeNode): [number, number] => [Math.round(T.x0 + (n.branch * 2 + n.place) * step + 3), T.top + (n.row - this.first) * T.row];
    // linie zależności: szare, a przy opanowanym rodzicu – złote; przycięte do widocznych wierszy
    const c = this.cv.getContext('2d')!;
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.save();
    c.beginPath(); c.rect(T.box[0], T.top, T.box[2], T.box[1] + T.box[3] - T.top - 2); c.clip();
    const by = new Map(tree.map((n) => [n.id, n]));
    for (const pass of [0, 1]) for (const n of tree) for (const k of n.needs) {
      const p = by.get(k.id);
      if (!p) continue;
      const [x0, y0] = pos(p), [x1, y1] = pos(n), on = rankOf(state.ranks, k.id) >= k.rank, h = S >> 1;
      for (const [x, y, w, hh] of elbow(x0 + h, y0 + S, x1 + h, y1)) {
        if (!pass) { c.fillStyle = '#101a14'; c.fillRect(x - 1, y - 1, w + 2, hh + 2); }
        else { c.fillStyle = on ? '#d8a848' : '#6c746c'; c.fillRect(x, y, w, hh); c.fillStyle = on ? '#ffe28c' : '#8a928a'; c.fillRect(x, y, w > hh ? w : 1, w > hh ? 1 : hh); }
      }
    }
    c.restore();
    this.body.replaceChildren();
    const put = <E extends HTMLElement>(e: E, x: number, y: number, w: number, h: number) => { at(e, x, y, w, h); e.style.position = 'absolute'; this.body.append(e); return e; };
    SKILL_TREES[cls].branches.forEach((b, i) => put(el('div', 'it c stbranch', b), Math.round(T.x0 + i * 2 * step), T.box[1] + 1, Math.round(step * 2), 12));
    const [px, py, pw, ph] = T.plate;
    for (let i = 0; i < ROWS; i++) {
      const lv = TIER_LEVELS[this.first + i];
      put(el('div', 'it c stlv' + (level >= lv ? '' : ' off'), `<small>Level</small>${lv}`), px, T.top + i * T.row + py + 2, pw, ph);
    }
    for (const [d, y, label, ch] of [[-1, T.box[1] + 1, 'Scroll up', '▲'], [1, T.box[1] + T.box[3] - 15, 'Scroll down', '▼']] as const) {
      const b = put(el('button', 'stscroll', ch), px + pw / 2 - 9, y, 18, 13);
      b.setAttribute('aria-label', label);
      b.disabled = d < 0 ? this.first === 0 : this.first === TIER_LEVELS.length - ROWS;
      b.addEventListener('click', () => this.scroll(d));
    }
    for (const n of tree) {
      if (!seen(n)) continue;
      const [x, y] = pos(n), st = nodeState(n, level, state.ranks), r = rankOf(state.ranks, n.id);
      const b = put(el('button', `stnode ${st}${canLearn(n, level, state) ? ' can' : ''}${this.sel === n.id ? ' sel' : ''}`), x, y, S, S);
      b.style.backgroundImage = `url(${assetUrl('art/ui/skilltree/slot.png')})`;
      b.setAttribute('aria-label', `${nodeInfo(n.id).name}${r ? `, rank ${r}` : ''}${n.soon ? ', coming soon' : ''}`);
      b.dataset.id = n.id;
      const im = el('img'); im.src = icon(n.id); im.alt = ''; b.append(im);
      if (!n.soon) b.append(el('span', 'strank', `${r}/${MAX_RANK}`));
      // próg inny niż w wierszu (tak podaje arkusz umiejętności)
      if (n.level !== TIER_LEVELS[n.row] && !r) b.append(el('span', 'stneed', `lv ${n.level}`));
      b.addEventListener('click', () => { this.sel = this.sel === n.id ? null : n.id; this.render(); });
      b.addEventListener('dblclick', () => { this.sel = n.id; this.onLearn(n.id); this.render(); });
      // przeciągnięcie na tacę (src/ui/hud.ts przyjmuje `skill:<id>`); na czas przeciągania taca jest nad oknem
      if (bindable(n.id)) {
        b.draggable = true; im.draggable = false;
        b.classList.add('drag');
        b.addEventListener('dragstart', (e) => {
          e.dataTransfer?.setData('text/plain', `skill:${n.id}`);
          if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setDragImage(im, im.width / 2, im.height / 2); }
          setTimeout(() => document.body.classList.add('skilldrag'));
        });
        b.addEventListener('dragend', () => document.body.classList.remove('skilldrag'));
      }
      b.addEventListener('mouseenter', () => this.info(n));
      b.addEventListener('mouseleave', () => this.info(by.get(this.sel ?? ('' as NodeId)) ?? null));
    }
    this.info(by.get(this.sel ?? ('' as NodeId)) ?? null);
    this.text.dataset.cls = className;
  }

  private info(n: TreeNode | null) {
    const { className, level, state } = this.who(), pts = state.points;
    const head = `<b style="font-size:16px">${className}</b> <span class="dim">level ${level}</span><br>Skill points: <b>${pts}</b><br><br>`;
    const btn = this.learnBtn;
    btn.style.display = n && !n.soon ? '' : 'none';
    if (!n) { this.text.innerHTML = `${head}Choose a skill to learn it or to raise its rank. Every level gives you ${BALANCE.skillPointsPerLevel} skill point.<br><br>A line shows which skill you need first – it turns gold when you have it.<br><br><span class="dim">Scroll to see higher levels. New skills go to the first free key of your skill bar. Drag a learned skill onto any slot of the bar to put it there.</span>`; return; }
    const i = nodeInfo(n.id), r = rankOf(state.ranks, n.id), can = canLearn(n, level, state);
    btn.disabled = !can;
    btn.textContent = r >= MAX_RANK ? 'Highest rank' : pts < 1 ? 'No skill points' : r ? `Raise to rank ${r + 1}` : 'Learn';
    const ok = (on: boolean, t: string) => `<span class="${on ? 'ok' : 'no'}">${t}</span>`;
    const req = [ok(level >= n.level, `level ${n.level}`), ...n.needs.map((k) => ok(rankOf(state.ranks, k.id) >= k.rank, `${nodeInfo(k.id).name}${k.rank > 1 ? ` rank ${k.rank}` : ''}`))];
    const cost = [i.mana ? `${i.mana} mana` : '', i.cd ? `cooldown ${i.cd} s` : ''].filter(Boolean).join(' · ');
    this.text.innerHTML = `${head}<b>${i.name}</b>${n.soon ? '' : ` <span class="dim">rank ${r}/${MAX_RANK}</span>`}<br>${n.soon ? '<span class="dim">Coming soon.</span>' : i.desc}${cost ? `<br><span class="dim">${cost}</span>` : ''}${n.soon ? '' : `<br><br>Next ranks: <b>${n.perRank}</b>`}<br><br>Requires: ${req.join(', ')}`;
  }
}
