// Okno ekwipunku (projekt B2 z paczki hud_v2): tło z assets/art/ui/inventory/inventory_bg.png (tools/hud_v2/inventory_bg.py),
// na nim tekst, przedmioty, statystyki i podgląd postaci rysowane kodem. Pozycje z inventory.json (piksele natywne 944×440),
// okno powiększane całkowicie (CSS zoom). Klik w przedmiot w plecaku – załóż, w założony – zdejmij; „+” – punkt atrybutu.
import { assetUrl } from '../assets';
import type { CharSheet } from '../chars/sheet';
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
    (['str', 'vit', 'dex', 'ene'] as const).forEach((a, i) => row(c0, S.attr[i], 'a_' + a, { str: 'Strength', vit: 'Vitality', dex: 'Dexterity', ene: 'Intelligence' }[a], a));
    // Szczęście: piąty wiersz w wolnym miejscu pod Energią (tło ma ikonki 4 atrybutów – złoty romb dorysowany kodem)
    row(c0, S.free, 'a_luc', 'Luck', 'luc');
    r.append(at(el('div', 'ilucky'), c0 + 4, S.free + 5, 7, 7));
    this.tip(r.lastElementChild as HTMLElement, () => '<b style="color:#ffd84a">Luck</b><br>Rare item drops, critical hits;<br>later also crafting and quests / NPC talks.');
    // wolne punkty – w linii nagłówka ATRYBUTY, po prawej
    P.free = r.appendChild(at(el('div', 'it ifree r'), c0, S.top + 1, cw - 2));
    head(c0, S.combatHead, 'COMBAT');
    // sekcja COMBAT przewijana (kółkiem / paskiem): obrażenia, pancerz, zasięg, szybkość ataku, na dole ODPORNOŚCI;
    // własne tło pergaminu i ikonki (wycinki tła okna dla 3 pierwszych wierszy, Zręczność – dla szybkości ataku)
    const top = S.combat[0], lh = S.lh, box = at(el('div', 'iscroll'), c0, top, cw, S.combat.length * lh);
    box.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    r.append(box);
    let y = 0;
    const srow = (key: string, name: string, icon: string | [number, number]) => {
      const ic = at(el('div', 'isicon'), 0, y + 3, 13, 13);
      if (typeof icon === 'string') ic.classList.add('res', icon);
      else { ic.style.backgroundImage = `url(${bg.src})`; ic.style.backgroundPosition = `-${icon[0]}px -${icon[1]}px`; }
      box.append(ic, at(el('div', 'it ink'), 13, y + 1));
      (box.lastElementChild as HTMLElement).textContent = name;
      P[key] = box.appendChild(at(el('div', 'it ink val r'), 0, y + 1, cw - 4));
      y += lh;
    };
    srow('s_dmg', 'Damage', [c0, S.combat[0] + 3]); srow('s_armor', 'Armor', [c0, S.combat[1] + 3]);
    srow('s_range', 'Attack range', [c0, S.combat[2] + 3]); srow('s_aspd', 'Attack speed', [c0, S.attr[2] + 3]);
    box.append(at(el('div', 'it ihead', 'RESISTANCES'), 0, y + 2)); y += lh;
    for (const [k, n] of [['fire', 'Fire magic'], ['air', 'Air magic'], ['earth', 'Earth magic'], ['water', 'Water magic'], ['poison', 'Poison'], ['dark', 'Dark magic']]) srow('r_' + k, n, k);
    box.append(at(el('div', ''), 0, y, 1, 2));                       // zapas pod ostatnim wierszem
    this.tip(P.s_aspd, () => 'Attacks per second (Dexterity).<br><span class="t-dim">Wizard\'s staff: fixed 1 per second.</span>');
    head(c1, S.detHead ?? S.top, 'DETAILS');
    row(c1, S.det[0], 's_speed', 'Speed'); row(c1, S.det[1], 's_dodge', 'Dodge'); row(c1, S.det[2], 's_luck', 'Critical hit');
    row(c1, S.det[3], 's_hpmax', 'Max health'); row(c1, S.det[4], 's_mpmax', 'Max mana');
    head(c2, S.regHead ?? S.top, 'REGENERATION');
    row(c2, S.reg[0], 's_hpreg', 'Health', undefined, S.regW ?? cw); row(c2, S.reg[1], 's_mpreg', 'Mana', undefined, S.regW ?? cw);
    S.bars.forEach((b, i) => {
      P['bar' + i] = r.appendChild(at(el('div', 'ibar ' + (i ? 'mp' : 'hp')), b[0], b[1], 0, b[3]));
      P['barT' + i] = r.appendChild(at(el('div', 'it c ibart'), b[0], b[1] - 2, b[2]));
    });
    const cx2 = S.charX ?? c2;
    head(cx2, S.charHead, 'CHARACTER');
    P.race = r.appendChild(at(el('div', 'it ink'), cx2, S.char[0] + 1));
    P.cls2 = r.appendChild(at(el('div', 'it ink'), cx2, S.char[1] + 1));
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
    if (c) cell.style.setProperty('--rc', c.color); else cell.style.removeProperty('--rc');
    cell.dataset.tip = c ? c.tip : '';
  }

  private renderPlayer() {
    const P = this.parts, p = this.player, L = this.L;
    if (!L) return;
    P.name.textContent = p.name;
    P.cls.textContent = `${this.view?.stats.cls ?? ''} · level ${p.level}`;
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
    P.a_str.textContent = String(s.attrs.str); P.a_vit.textContent = String(s.attrs.vit);
    P.a_dex.textContent = String(s.attrs.dex); P.a_ene.textContent = String(s.attrs.ene);
    for (const a of ['str', 'vit', 'dex', 'ene', 'luc']) P['plus_' + a].hidden = v.points <= 0;
    P.a_luc.textContent = String(s.attrs.luc);
    P.free.textContent = v.points > 0 ? `Free: ${v.points}` : '';
    P.s_dmg.textContent = `${s.dmg[0]}–${s.dmg[1]}`;
    P.s_armor.textContent = String(s.armor);
    P.s_range.textContent = s.range != null ? `${s.range} tiles` : '—';
    P.s_aspd.textContent = `${s.aspd.toFixed(2)}/s`;
    for (const [k, val] of Object.entries(s.resist)) P['r_' + k].textContent = `${val}%`;
    P.s_speed.textContent = `${s.speed}%`; P.s_dodge.textContent = `${s.dodge}%`; P.s_luck.textContent = `${s.crit}%`;
    P.s_hpmax.textContent = String(s.hpMax); P.s_mpmax.textContent = String(s.manaMax);
    P.s_hpreg.textContent = `${s.hpRegen}/min`; P.s_mpreg.textContent = `${s.manaRegen}/min`;
    P.race.textContent = `Race: ${s.race}`; P.cls2.textContent = `Class: ${s.cls}`;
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
        cell.addEventListener('dragstart', (e) => { e.dataTransfer?.setData('text/plain', st.key); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; });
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
