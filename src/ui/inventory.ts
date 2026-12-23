// Okno ekwipunku (projekt B2 z paczki hud_v2): tło z assets/art/ui/inventory/inventory_bg.png (tools/hud_v2/inventory_bg.py),
// na nim tekst, przedmioty, statystyki i podgląd postaci rysowane kodem. Pozycje z inventory.json (piksele natywne 944×440),
// okno powiększane całkowicie (CSS zoom). Klik w przedmiot w plecaku – załóż, w założony – zdejmij; „+” – punkt atrybutu.
import { assetUrl } from '../assets';
import type { CharSheet } from '../chars/sheet';
import { ATTR_NAMES, type AttrId } from '../logic/character';
import type { GameBridge, InvCell, InvView } from '../types';

interface Layout {
  size: [number, number];
  title: number[]; close: number[]; left: number[]; xp: number[]; hero: [number, number];
  rotL: number[]; rotR: number[]; rotLabel: [number, number];
  eq: Record<string, { r: number[]; label: [number, number]; anchor: 'l' | 'r' | 'm'; locked: boolean }>;
  gold: [number, number]; leftInfo: [number, number];
  stats: { cols: number[]; colW: number; top: number; lh: number; attr: number[]; free: number; combatHead: number; combat: number[];
    det: number[]; reg: number[]; bars: number[][]; charHead: number; char: number[];
    /** nagłówki sekcji w jednej kolumnie (brak – u góry kolumny), szerokość kolumny regeneracji, kolumna opisu postaci */
    detHead?: number; regHead?: number; regW?: number; charX?: number };
  buffs: { label: [number, number]; slots: number[][] };
  bag: { box: number[]; grid: [number, number]; cell: number; cols: number; rows: number; tabs: [number, number]; count: [number, number] };
}

const EQ_NAMES: Record<string, string> = {
  helm: 'Helmet', cape: 'Legs', chest: 'Armor', gloves: 'Gloves', boots: 'Boots', amulet: 'Amulet', ring: 'Ring', ring2: 'Ring',
  belt: 'Accessory', talisman: 'Accessory', sword: 'Weapon', shield: 'Shield',
};
/** miejsca zablokowane w paczce, a działające w grze */
const UNLOCKED = ['ring2', 'cape'];        // „cape” z paczki – w grze miejsce na spodnie (Legs)
const TABS: { id: 'all' | 'weapons' | 'armor' | 'potions' | 'other'; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'weapons', label: 'Weapons' }, { id: 'armor', label: 'Armor' }, { id: 'potions', label: 'Potions' }, { id: 'other', label: 'Other' },
];
const DIRS = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
const HW = 164, HH = 190;          // płótno podglądu (piksele natywne okna) – klatka 82×93 ×2

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
const at = <T extends HTMLElement>(e: T, x: number, y: number, w?: number, h?: number): T => {
  e.style.left = x + 'px'; e.style.top = y + 'px';
  if (w != null) e.style.width = w + 'px';
  if (h != null) e.style.height = h + 'px';
  return e;
};
/** pozycja przeciągniętego okna (wygoda – tylko ta przeglądarka) */
const POS_KEY = 'glastemia.invPos';
/** zdarzenie okna: ekwipunek przesunięty (skrzynia obok przesuwa się za nim) */
export const INV_MOVE = 'glastemia:invmove';
const fmt = (n: number) => Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export class InventoryWindow {
  readonly root = el('div', 'inv inv2');
  private L: Layout | null = null;
  private view: InvView | null = null;
  private tab: (typeof TABS)[number]['id'] = 'all';
  private sheet: CharSheet | null = null;
  private dir = 0;
  private t = 0;
  private readonly hero = el('canvas', 'ihero');
  private readonly parts: Record<string, HTMLElement> = {};
  private player = { name: '', level: 1, xp: 0, xpMax: 1, hp: 1, hpMax: 1, mp: 1, mpMax: 1 };
  private buffs: { icon: string; name: string }[] = [];
  onToggle?: (open: boolean) => void;

  constructor(host: HTMLElement, private readonly game: GameBridge, private readonly tip: (n: HTMLElement, f: () => string) => void) {
    host.append(this.root);
    void this.load();
    addEventListener('resize', () => this.layout());
  }

  get open() { return this.root.classList.contains('open'); }
  toggle(on?: boolean) {
    const o = this.root.classList.toggle('open', on ?? !this.open);
    this.onToggle?.(o);
    if (o) { this.layout(); this.render(); }
  }

  private async load() {
    try {
      this.L = (await (await fetch(assetUrl('art/ui/inventory/inventory.json'))).json()) as Layout;
      // miejsca odblokowane w grze (w tle paczki przyciemnione) – drugi pierścień
      for (const k of UNLOCKED) if (this.L.eq[k]) this.L.eq[k].locked = false;
    } catch { return; }
    this.build();
    this.layout();
    this.render();
    // przedmiot przeciągnięty ze skrzyni na okno ekwipunku – do plecaka
    this.root.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('text/plain')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
    this.root.addEventListener('drop', (e) => {
      const k = e.dataTransfer?.getData('text/plain') ?? '';
      if (k.startsWith('mat:soul_')) {                       // dusza na przedmiot: pytanie, potem wkładanie
        const to = (e.target as HTMLElement).closest<HTMLElement>('.islot[data-key]')?.dataset.key;
        e.preventDefault();
        this.root.classList.remove('souldrag');
        if (to) this.game.soulDrop(k, to);
        return;
      }
      if (!k.startsWith('stash:')) return;
      e.preventDefault();
      this.game.itemDrop(k);
    });
  }

  /** okno na lewej połowie ekranu, nad tacą – nie zasłania mapy (prawy górny róg) ani tacy; skala całkowita.
   *  Przeciągnięte za pasek tytułu zostaje tam, gdzie je upuszczono (pozycja w localStorage, przycięta do ekranu). */
  layout() {
    const L = this.L;
    if (!L) return;
    const [w, h] = L.size;
    const tray = document.querySelector('.hg.bc')?.getBoundingClientRect();
    const bottom = tray && tray.height > 0 ? tray.top - 6 : innerHeight - 8;
    const s = Math.max(1, Math.floor(Math.min((innerWidth / 2 - 12) / w, (bottom - 8) / h)));
    this.scale = s;
    let x = 12, y = Math.max(8, (bottom - h * s) / 2);
    const saved = this.savedPos();
    if (saved) [x, y] = saved;
    this.place(x, y);
    this.root.style.zoom = String(s);
    this.root.style.setProperty('--ol', `${1 / s}px`);
  }

  private scale = 1;
  /** pozycja okna w pikselach ekranu (lewy górny róg), przycięta tak, by pasek tytułu został na ekranie */
  private place(x: number, y: number) {
    const L = this.L!, s = this.scale, [w] = L.size;
    x = Math.max(-w * s + 80, Math.min(innerWidth - 80, x));
    y = Math.max(0, Math.min(innerHeight - 40, y));
    this.root.style.left = Math.round(x / s) + 'px';
    this.root.style.top = Math.round(y / s) + 'px';
    this.pos = [x, y];
  }
  private pos: [number, number] = [0, 0];
  private savedPos(): [number, number] | null {
    try { const v = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null'); return Array.isArray(v) && v.length === 2 ? [Number(v[0]), Number(v[1])] : null; } catch { return null; }
  }

  /** przeciąganie okna za pasek tytułu */
  private dragBar(bar: HTMLElement) {
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY, [x0, y0] = this.pos;
      bar.setPointerCapture(e.pointerId);
      bar.classList.add('dragging');
      const move = (ev: PointerEvent) => { this.place(x0 + ev.clientX - sx, y0 + ev.clientY - sy); dispatchEvent(new Event(INV_MOVE)); };
      const up = () => {
        bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up);
        bar.classList.remove('dragging');
        try { localStorage.setItem(POS_KEY, JSON.stringify(this.pos.map(Math.round))); } catch { /* bez pamięci – pozycja do odświeżenia */ }
      };
      bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
    });
  }

  private build() {
    const L = this.L!, r = this.root, P = this.parts;
    r.style.width = L.size[0] + 'px'; r.style.height = L.size[1] + 'px';
    const bg = el('img', 'ibg');
    bg.src = assetUrl('art/ui/inventory/inventory_bg.png'); bg.alt = ''; bg.draggable = false;
    r.append(bg);
    r.append(at(el('div', 'it ititle2', 'INVENTORY'), L.title[0], L.title[1] + 4, L.title[2]));
    const bar = at(el('div', 'idrag'), 0, 0, L.size[0], 30);         // pasek tytułu – przeciąganie okna
    bar.title = 'Drag to move';
    this.dragBar(bar);
    r.append(bar);
    const close = at(el('button', 'ibtn iclose', ''), L.close[0], L.close[1], L.close[2], L.close[3]);
    close.setAttribute('aria-label', 'Close inventory');
    close.addEventListener('click', () => this.toggle(false));
    r.append(close);
    // panel postaci
    const lx = L.left[0], lw = L.left[2];
    P.name = r.appendChild(at(el('div', 'it c iname'), lx, L.left[1] + 3, lw));
    P.cls = r.appendChild(at(el('div', 'it c iclass'), lx, L.left[1] + 20, lw));
    P.xp = r.appendChild(at(el('div', 'ibar xp'), L.xp[0], L.xp[1], 0, L.xp[3]));
    P.xpT = r.appendChild(at(el('div', 'it c ibart'), L.xp[0], L.xp[1] - 3, L.xp[2]));
    const [hx, hy] = L.hero;
    r.append(at(this.hero, hx - HW / 2, hy + 4 - HH, HW, HH));        // postać ×2, stopy na kręgu
    const rot = (b: number[], d: number, label: string) => {
      const e = at(el('button', 'ibtn irot'), b[0], b[1], b[2], b[3]);
      e.setAttribute('aria-label', label);
      e.addEventListener('click', () => { this.dir = (this.dir + d + 8) % 8; this.drawHero(); });
      r.append(e);
    };
    rot(L.rotL, -1, 'Rotate left'); rot(L.rotR, 1, 'Rotate right');
    r.append(at(el('div', 'it c ismall', 'Rotate'), L.rotLabel[0] - 40, L.rotLabel[1], 80));
    for (const [key, s] of Object.entries(L.eq)) {
      const cell = at(el('div', 'islot ieq' + (s.locked ? ' locked' : '') + (UNLOCKED.includes(key) ? ' iunlock' : '')), s.r[0], s.r[1], s.r[2], s.r[3]);
      cell.dataset.key = key;
      if (!s.locked) cell.addEventListener('click', () => this.game.invClick('eq', key));
      this.tip(cell, () => s.locked ? '<span class="t-dim">Slot not available in the prototype</span>' : (cell.dataset.tip || `<span class="t-dim">${EQ_NAMES[key]}: empty</span>`));
      r.append(cell);
      const lab = el('div', 'it ismall ilab', EQ_NAMES[key]);
      const lw2 = 60;
      at(lab, s.anchor === 'l' ? s.label[0] : s.anchor === 'r' ? s.label[0] - lw2 : s.label[0] - lw2 / 2, s.label[1], lw2);
      lab.style.textAlign = s.anchor === 'l' ? 'left' : s.anchor === 'r' ? 'right' : 'center';
      r.append(lab);
      P['eq_' + key] = cell;
    }
    P.gold = r.appendChild(at(el('div', 'it igoldt'), L.gold[0], L.gold[1]));
    P.leftInfo = r.appendChild(at(el('div', 'it r'), L.leftInfo[0] - 120, L.leftInfo[1], 120));
    // statystyki
    const S = L.stats, [c0, c1, c2] = S.cols, cw = S.colW;
    const head = (x: number, y: number, t: string) => r.append(at(el('div', 'it ihead', t), x, y));
    const row = (x: number, y: number, key: string, name: string, plus?: string, w = cw) => {
      r.append(at(el('div', 'it ink', name), x + 13, y + 1));
      P[key] = r.appendChild(at(el('div', 'it ink val r'), x, y + 1, w - (plus ? 16 : 0)));
      if (plus) {
        const b = at(el('button', 'ibtn iplus', '+'), x + w - 13, y + 3, 13, 13);
        b.setAttribute('aria-label', `${name} plus`);
        b.dataset.a = plus;
        b.addEventListener('click', () => this.game.addPoint(plus));
        r.append(b);
        P['plus_' + plus] = b;
      }
    };
    head(c0, S.top, 'ATTRIBUTES');
    const CL = statColumn(S);
    // kolumna ATTRIBUTES / COMBAT / DETAILS / RESISTANCES – własny układ na wyczyszczonym tle (płótno): tło okna ma ikonki
    // i kreski dla 3 wierszy COMBAT i sekcji CHARACTER; tu 4 wiersze COMBAT (z szybkością ataku), DETAILS
    // i odporności zamiast CHARACTER (rasa i klasa są pod imieniem)
    const cv = at(document.createElement('canvas'), CL.x0, CL.y0, CL.x1 - CL.x0, CL.y1 - CL.y0) as HTMLCanvasElement;
    cv.width = CL.x1 - CL.x0; cv.height = CL.y1 - CL.y0; cv.className = 'icol';
    const paint = () => paintStatColumn(cv, bg, S, CL);
    if (bg.complete && bg.naturalWidth) paint(); else bg.addEventListener('load', paint, { once: true });
    r.append(cv);
    ATTR_ROWS.forEach((a, i) => {
      row(c0, CL.attr[i], 'a_' + a, ATTR_NAMES[a], a);
      const z = at(el('div', 'iattr'), c0, CL.attr[i], cw - 18, 16);               // podpowiedź nad nazwą i wartością
      this.tip(z, () => ATTR_TIPS[a](this.view!.stats));
      r.append(z);
    });
    // Zwinność i Szczęście: romby kodem (tło paczki nie ma ich ikonek)
    r.append(at(el('div', 'ilucky agi'), c0 + 4, CL.attr[3] + 5, 7, 7));
    r.append(at(el('div', 'ilucky'), c0 + 4, CL.attr[5] + 5, 7, 7));
    // wolne punkty – w linii nagłówka ATRYBUTY, po prawej
    P.free = r.appendChild(at(el('div', 'it ifree r'), c0, S.top + 1, cw - 2));
    head(c0, S.combatHead, 'COMBAT');
    row(c0, CL.combat[0], 's_dmg', 'Damage'); row(c0, CL.combat[1], 's_armor', 'Armor');
    row(c0, CL.combat[2], 's_range', 'Attack range'); row(c0, CL.combat[3], 's_aspd', 'Attack speed');
    this.tip(P.s_aspd, () => 'Attacks per second (Agility).<br><span class="t-dim">Wizard\'s staff: fixed 1 per second.</span>');
    head(c1, CL.detHead, 'DETAILS');
    row(c1, CL.det[0], 's_speed', 'Speed'); row(c1, CL.det[1], 's_dodge', 'Dodge'); row(c1, CL.det[2], 's_luck', 'Critical hit');
    this.tip(P.s_dmg, () => `Chance to hit with a weapon: ${this.view!.stats.hit}% (Dexterity).<br><span class="t-dim">Spells never miss.</span>`);
    this.tip(P.s_dodge, () => 'Chance to avoid a blow or an arrow of a monster of your level: your Agility against its Dexterity. Spells always hit.');
    row(c1, CL.det[3], 's_hpmax', 'Max health'); row(c1, CL.det[4], 's_mpmax', 'Max mana');
    head(c0, CL.resHead, 'RESISTANCES');
    RESISTS.forEach(([k, n], i) => {
      const x = c0 + (i % 2) * (cw / 2 + 2), y = CL.res[Math.floor(i / 2)], w = cw / 2 - 4;
      r.append(at(el('div', 'isicon res ' + k), x, y + 3, 13, 13), at(el('div', 'it ink', n), x + 13, y + 1));
      P['r_' + k] = r.appendChild(at(el('div', 'it ink val r'), x, y + 1, w));
    });
    head(c2, S.regHead ?? S.top, 'REGENERATION');
    row(c2, S.reg[0], 's_hpreg', 'Health', undefined, S.regW ?? cw); row(c2, S.reg[1], 's_mpreg', 'Mana', undefined, S.regW ?? cw);
    S.bars.forEach((b, i) => {
      P['bar' + i] = r.appendChild(at(el('div', 'ibar ' + (i ? 'mp' : 'hp')), b[0], b[1], 0, b[3]));
      P['barT' + i] = r.appendChild(at(el('div', 'it c ibart'), b[0], b[1] - 2, b[2]));
    });
    // efekty
    r.append(at(el('div', 'it ihead light', 'ACTIVE<br>EFFECTS'), L.buffs.label[0], L.buffs.label[1]));
    P.buffs = r.appendChild(el('div', 'ibuffs'));
    // plecak
    P.tabs = r.appendChild(at(el('div', 'itabs'), L.bag.tabs[0], L.bag.tabs[1]));
    TABS.forEach((t) => {
      const b = el('button', 'itab', t.label);
      b.dataset.tab = t.id;
      b.addEventListener('click', () => { this.tab = t.id; this.render(); });
      P.tabs.append(b);
    });
    P.count = r.appendChild(at(el('div', 'it r ihead light small'), L.bag.count[0] - 160, L.bag.count[1], 160));
    P.grid = r.appendChild(el('div', 'igrid'));
  }

  /** dane z gry */
  set(v: InvView) { this.view = v; if (this.open) this.render(); else this.renderFree(); }
  setPlayer(p: Partial<InventoryWindow['player']>) { Object.assign(this.player, p); if (this.open) this.renderPlayer(); }
  setBuffs(b: { icon: string; name: string }[]) { this.buffs = b; if (this.open) this.renderBuffs(); }
  setSheet(s: CharSheet) { this.sheet = s; this.drawHero(); }

  /** ramka atrybutów pokazuje „+ pkt”, także przy zamkniętym oknie (odznaka w HUD robi to osobno) */
  private renderFree() { /* nic – okno zamknięte */ }

  private fill(cell: HTMLElement, c: InvCell | null, count?: number) {
    cell.innerHTML = c ? `<img class="px ic" src="${c.icon}" alt="">${count != null ? `<span class="it icnt">${count}</span>` : ''}` : '';
    cell.classList.toggle('rar', !!c);
    cell.classList.toggle('dim', !!c?.dim);
    cell.classList.toggle('sock', !!c?.sockets);
    if (c) cell.style.setProperty('--rc', c.color); else cell.style.removeProperty('--rc');
    cell.dataset.tip = c ? c.tip : '';
  }

  private renderPlayer() {
    const P = this.parts, p = this.player, L = this.L;
    if (!L) return;
    P.name.textContent = p.name;
    P.cls.textContent = `${this.view ? `${this.view.stats.race} ${this.view.stats.cls}` : ''} · level ${p.level}`;
    const xf = Math.max(0, Math.min(1, p.xp / p.xpMax));
    P.xp.style.width = Math.round(L.xp[2] * xf) + 'px';
    P.xpT.textContent = `XP ${Math.round(xf * 100)}%`;
    const bars = [[p.hp, p.hpMax, 'HP'], [p.mp, p.mpMax, 'Mana']] as const;
    bars.forEach(([v, m, n], i) => {
      P['bar' + i].style.width = Math.round(L.stats.bars[i][2] * Math.max(0, Math.min(1, v / m))) + 'px';
      P['barT' + i].textContent = `${n} ${Math.ceil(v)} / ${m}`;
    });
  }

  private renderBuffs() {
    const L = this.L!, box = this.parts.buffs;
    box.innerHTML = '';
    this.buffs.slice(0, L.buffs.slots.length).forEach((b, i) => {
      const s = L.buffs.slots[i];
      const d = at(el('div', 'ibuff'), s[0], s[1], s[2], s[3]);
      d.innerHTML = `<img class="px" src="${b.icon}" alt="">`;
      this.tip(d, () => `<b>${b.name}</b>`);
      box.append(d);
    });
  }

  render() {
    const v = this.view, L = this.L, P = this.parts;
    if (!v || !L) return;
    for (const key of Object.keys(L.eq)) if (!L.eq[key].locked) this.fill(P['eq_' + key], v.eq[key] ?? null);
    const s = v.stats;
    for (const a of ATTR_ROWS) { P['a_' + a].textContent = String(s.attrs[a]); P['plus_' + a].hidden = v.points <= 0; }
    P.free.textContent = v.points > 0 ? `Free: ${v.points}` : '';
    P.s_dmg.textContent = `${s.dmg[0]}–${s.dmg[1]}`;
    P.s_armor.textContent = String(s.armor);
    P.s_range.textContent = s.range != null ? `${s.range} tiles` : '—';
    P.s_aspd.textContent = `${s.aspd.toFixed(2)}/s`;
    for (const [k, val] of Object.entries(s.resist)) P['r_' + k].textContent = `${val}%`;
    P.s_speed.textContent = `${s.speed}%`; P.s_dodge.textContent = `${s.dodge}%`; P.s_luck.textContent = `${s.crit}%`;
    P.s_hpmax.textContent = String(s.hpMax); P.s_mpmax.textContent = String(s.manaMax);
    P.s_hpreg.textContent = `${s.hpRegen}/min`; P.s_mpreg.textContent = `${s.manaRegen}/min`;
    P.gold.textContent = fmt(v.gold);
    P.leftInfo.textContent = `Armor ${s.armor}`;
    for (const b of Array.from(P.tabs.children) as HTMLElement[]) b.classList.toggle('on', b.dataset.tab === this.tab);
    // plecak: przedmioty, potem stosy; filtr zakładki
    const items = v.bag.map((c, i) => ({ c, i })).filter((x) => x.c && (this.tab === 'all' || x.c.tab === this.tab));
    const stacks = v.stacks.filter((x) => this.tab === 'all' || x.tab === this.tab);
    const used = v.bag.filter(Boolean).length;
    P.count.textContent = `Backpack ${used} / ${v.bag.length}`;
    const g = P.grid, B = L.bag, n = B.cols * B.rows;
    g.innerHTML = '';
    for (let k = 0; k < n; k++) {
      const cell = at(el('div', 'islot ibag'), B.grid[0] + (k % B.cols) * B.cell, B.grid[1] + Math.floor(k / B.cols) * B.cell, B.cell - 1, B.cell - 1);
      if (k < items.length) {
        const { c, i } = items[k];
        this.fill(cell, c);
        cell.dataset.key = `bag:${i}`;
        cell.draggable = true;                                  // przeciąganie do skrzyni
        cell.addEventListener('dragstart', (e) => { e.dataTransfer?.setData('text/plain', `bag:${i}`); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; });
        cell.addEventListener('click', () => this.game.invClick('bag', i));
      } else if (k - items.length < stacks.length) {
        const st = stacks[k - items.length];
        this.fill(cell, st, st.count);
        cell.classList.add('stack');
        cell.draggable = true;                                  // stos (mikstury, materiały) – przeciąganie do okna handlu
        cell.addEventListener('dragstart', (e) => { e.dataTransfer?.setData('text/plain', st.key); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; if (st.key.startsWith('mat:soul_')) this.root.classList.add('souldrag'); });
        cell.addEventListener('dragend', () => this.root.classList.remove('souldrag'));
        cell.addEventListener('click', () => this.game.stackClick(st.key));
      }
      this.tip(cell, () => cell.dataset.tip || '');
      g.append(cell);
    }
    this.renderPlayer();
    this.renderBuffs();
    this.drawHero();
  }

  /** podgląd postaci (jak w grze, ×2), obrót przyciskami; oddech w spoczynku */
  private drawHero() {
    const sh = this.sheet, c = this.hero;
    if (!sh || !this.open) return;
    c.width = HW; c.height = HH;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, HW, HH);
    const d = DIRS[this.dir], k = Math.floor(this.t * 1.6) % 2;
    const name = sh.has(`hero_${d}_idle${k}`) ? `hero_${d}_idle${k}` : 'hero_S_idle0';
    if (!sh.has(name)) return;
    const [, , , , ax, ay] = sh.frame(name);
    sh.drawTo(ctx, name, HW / 2 - ax * 2, HH - 2 - ay * 2, 2);
  }

  update(dt: number) {
    if (!this.open) return;
    const k0 = Math.floor(this.t * 1.6);
    this.t += dt;
    if (Math.floor(this.t * 1.6) !== k0) this.drawHero();
  }
}

// ------------------------------------------------------------------ kolumna statystyk
const RESISTS = [['fire', 'Fire'], ['air', 'Air'], ['earth', 'Earth'], ['water', 'Water'], ['poison', 'Poison'], ['dark', 'Dark']] as const;
/** wiersze atrybutów (6 – ciaśniej niż w tle paczki, dlatego ikonki i kreski też są przerysowane) */
const ATTR_ROWS = ['str', 'vit', 'dex', 'agi', 'ene', 'luc'] as const;
const ATTR_TIPS: Record<AttrId, (s: InvView['stats']) => string> = {
  str: () => 'Melee damage.',
  vit: () => 'Maximum health and health regeneration.',
  dex: (s) => `Bow damage and range, chance to hit (now ${s.hit}%), casting speed.<br><span class="t-dim">Also parrying, jump length and walking speed.</span>`,
  agi: (s) => `Attack speed (now ${s.aspd.toFixed(2)}/s) and dodge (now ${s.dodge}% against monsters of your level).`,
  ene: () => 'Mana, its regeneration and spell damage.',
  luc: () => 'Rare item drops, critical hits;<br>later also crafting and quests / NPC talks.',
};
type StatLayout = { cols: number[]; colW: number; combatHead: number; combat: number[]; det: number[]; attr: number[] };
/** układ kolumny (piksele tła okna): wiersze co 17, odporności 2 × 3 co 16 */
function statColumn(S: StatLayout) {
  const c = S.combatHead + 17, combat = [0, 1, 2, 3].map((i) => c + i * 17);
  const detHead = combat[3] + 24, det = [0, 1, 2, 3, 4].map((i) => detHead + 17 + i * 17);
  const resHead = det[4] + 23, res = [0, 1, 2].map((i) => resHead + 17 + i * 16);
  const attr = ATTR_ROWS.map((_, i) => S.attr[0] - 2 + i * 16);
  return { attr, x0: S.cols[0] - 6, x1: S.cols[0] + S.colW + 6, y0: S.attr[0] - 2, y1: res[2] + 17, combat, detHead, det, resHead, res };
}
/** tło kolumny: wycinek tła okna bez ikonek i kresek, na nim ikonki i kreski w nowych miejscach */
function paintStatColumn(cv: HTMLCanvasElement, bg: HTMLImageElement, S: StatLayout, C: ReturnType<typeof statColumn>) {
  const g = cv.getContext('2d')!, W = cv.width, H = cv.height, X = C.x0, Y = C.y0;
  g.imageSmoothingEnabled = false;
  g.drawImage(bg, X, Y, W, H, 0, 0, W, H);
  const icoX = S.cols[0] - X;
  // ikonki: pas przy lewej krawędzi zastąpiony pergaminem tuż obok
  g.drawImage(cv, icoX + 24, 0, 20, H, icoX - 4, 0, 20, H);
  // kreski: wiersz zastąpiony wierszem 2 px wyżej (pergamin ma pionowy gradient)
  const lines: number[] = [];
  for (let y = 1; y < H; y++) {
    const d = g.getImageData(W >> 1, y, 1, 1).data, u = g.getImageData(W >> 1, y - 2 < 0 ? y + 2 : y - 2, 1, 1).data;
    if (d[0] + d[1] + d[2] < u[0] + u[1] + u[2] - 30) lines.push(y);
  }
  for (const y of lines) g.drawImage(cv, 0, y - 2, W, 1, 0, y, W, 1);
  // wzorce kresek z tła: wiersza (198) i sekcji (243)
  const rowLine = (y: number) => g.drawImage(bg, X, 198, W, 1, 0, y - Y, W, 1);
  const secLine = (y: number) => g.drawImage(bg, X, 243, W, 1, 0, y - Y, W, 1);
  const icon = (sy: number, dy: number) => g.drawImage(bg, S.cols[0], sy + 3, 13, 13, icoX, dy + 3 - Y, 13, 13);
  const src = [S.combat[0], S.combat[1], S.combat[2], S.attr[2]];
  C.combat.forEach((y, i) => { icon(src[i], y); if (i < 3) rowLine(y + 17); });
  // atrybuty: ikonki z tła (Siła, Witalność, Zręczność, Inteligencja), Zwinność i Szczęście – romby kodem
  [S.attr[0], S.attr[1], S.attr[2], null, S.attr[3], null].forEach((s, i) => { if (s != null) icon(s, C.attr[i]); if (i < 5) rowLine(C.attr[i] + 16); });
  secLine(S.combatHead - 4);
  secLine(C.detHead - 5);
  C.det.forEach((y, i) => { icon(S.det[i], y); if (i < 4) rowLine(y + 17); });
  secLine(C.resHead - 5);
  C.res.forEach((y, i) => { if (i < 2) rowLine(y + 16); });
}
