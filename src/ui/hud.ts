// HUD v3 (paczka hud_v2): ramka postaci (lewy górny róg), czat (lewy dolny), taca umiejętności (środek dołu).
// Minimapa – osobny moduł (minimap.ts). Grafiki 1x z assets/art/ui/hud, każda grupa powiększana całkowicie (CSS zoom = skala),
// pozycje w pikselach natywnych jak w makiecie (640×300). Tekst pisany kodem (Jersey 15).
// Panel ekwipunku, dymki, napisy nad postacią – jak dotąd.
import type { Assets } from '../assets';
import type { GameBridge, HudApi, InvCell } from '../types';
import { COLORS, hudArt, hudScale } from './hudscale';
import { sfx } from '../audio/sfx';
import { music } from '../audio/music';
import './hud.css';

interface Skill {
  k: string; n: string; cd: number; mp: number; d: string; left: number; off: boolean;
  el: HTMLButtonElement; frame: HTMLImageElement; icon: HTMLImageElement; key: HTMLElement; cdEl: HTMLElement; cdn: HTMLElement; cnt: HTMLElement;
  active: boolean; empty: boolean;
}

export type ChatChannel = 'general' | 'party' | 'trade' | 'guild' | 'whisper' | 'system';
interface ChatLine { ch: ChatChannel; author?: string; color?: string; html: string }

const CHANNEL_LABEL: Record<ChatChannel, string> = {
  general: 'Ogólny', party: 'Drużyna', trade: 'Handel', guild: 'Gildia', whisper: 'Szept', system: 'System',
};
const TABS: { label: string; filter: ChatChannel[] }[] = [
  { label: 'Ogólny', filter: ['general', 'party', 'trade', 'guild', 'whisper', 'system'] },
  { label: 'Drużyna', filter: ['party', 'whisper', 'system'] },
  { label: 'Handel', filter: ['trade'] },
  { label: 'Gildia', filter: ['guild', 'system'] },
];

type ShortcutId = 'inventory' | 'attributes' | 'skills' | 'friends' | 'chat' | 'settings';
const SHORTCUTS: { id: ShortcutId; key: string; name: string }[] = [
  { id: 'inventory', key: 'I', name: 'Ekwipunek' }, { id: 'attributes', key: 'C', name: 'Atrybuty' },
  { id: 'skills', key: 'K', name: 'Umiejętności' }, { id: 'friends', key: 'F', name: 'Znajomi' },
  { id: 'chat', key: 'H', name: 'Czat' }, { id: 'settings', key: 'Esc', name: 'Ustawienia' },
];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
const img = (src: string, cls?: string) => {
  const i = new Image();
  i.src = src;
  i.className = 'px ' + (cls ?? '');
  i.draggable = false;
  i.alt = '';
  return i;
};
/** element w pikselach natywnych grupy */
const at = <T extends HTMLElement>(e: T, x: number, y: number, w?: number, h?: number): T => {
  e.style.left = x + 'px';
  e.style.top = y + 'px';
  if (w != null) e.style.width = w + 'px';
  if (h != null) e.style.height = h + 'px';
  return e;
};
const fmtInt = (n: number) => Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** ikony z paczki HUD dla miejsc tacy (zamiast ikon 14 px gry, gdy pasują) */
const TRAY = { slots: 10, size: 20, gap: 2, y: 3, backPad: 3, pagerGap: 4 };
const TRAY_W = TRAY.slots * TRAY.size + (TRAY.slots - 1) * TRAY.gap;

export function createHud(assets: Assets, game: GameBridge): HudApi {
  const U = assets.ui2, J = assets.ui2meta;
  const st = { hp: 1, hpMax: 1, mp: 1, mpMax: 1, xp: 0, xpMax: 1, gold: 0, name: '', title: '', level: 1, hpGhost: 0, points: 0 };
  const hud = document.querySelector<HTMLElement>('#hud')!;
  let s = hudScale();

  // ---------------- podpowiedzi
  const tipEl = el('div', 'tip panel9');
  function tip(node: HTMLElement, fn: () => string) {
    node.addEventListener('mouseenter', () => { const h = fn(); if (!h) return; tipEl.innerHTML = h; tipEl.style.display = 'block'; });
    node.addEventListener('mousemove', (e) => {
      const r = tipEl.getBoundingClientRect();
      tipEl.style.left = Math.min(innerWidth - r.width - 8, e.clientX + 16) + 'px';
      tipEl.style.top = Math.max(8, e.clientY - r.height - 12) + 'px';
    });
    node.addEventListener('mouseleave', () => { tipEl.style.display = 'none'; });
  }

  // ---------------- grupy (zoom = skala)
  const gTL = el('div', 'hg tl'), gBL = el('div', 'hg bl'), gBC = el('div', 'hg bc');
  hud.append(gTL, gBL, gBC);

  // ================= ramka postaci (lewy górny róg)
  const plate = at(el('div', 'plate9 hit'), 3, 3, 148, 50);
  const avatar = at(img('', 'avatar'), 6, 7, 29, 29);
  const ring = at(img(hudArt('portrait_ring'), 'ring'), 4, 5);
  const pill = at(img(hudArt('level_pill')), 13, 33);
  const levelT = at(el('div', 't c lvl', '1'), 13, 32, 15);
  const nameRow = at(el('div', 't pname'), 40, 3);
  const nameT = el('span', 'pn'), classT = el('span', 'pc');
  nameRow.append(nameT, classT);
  const coin = at(img(hudArt('icons/gold')), 110, 6);
  const goldT = at(el('div', 't r gold', '0'), 60, 3, 87);
  const bar = (x: number, y: number, w: number, h: number, cls: string) => {
    const b = at(el('div', 'bar ' + cls), x, y, w, h);
    const ghost = el('i', 'ghost'), fill = el('i', 'fill');
    b.append(ghost, fill);
    return { b, ghost, fill };
  };
  const hpB = bar(40, 14, 108, 7, 'hp'), spB = bar(40, 22, 108, 7, 'sp'), expB = bar(40, 30, 108, 3, 'exp');
  const hpT = at(el('div', 't c bt'), 40, 13, 108), spT = at(el('div', 't c bt'), 40, 21, 108);
  const expT = at(el('div', 't r expp'), 100, 36, 47);
  gTL.append(plate, avatar, ring, pill, levelT, nameRow, coin, goldT, hpB.b, spB.b, expB.b, hpT, spT, expT);
  tip(avatar, () => `<b>${esc(st.name)}</b><br>${esc(st.title)} · poziom ${st.level}`);
  tip(hpB.b, () => `<b style="color:#ff6a6a">Zdrowie</b><br>${Math.round(st.hp)} / ${st.hpMax}`);
  tip(spB.b, () => `<b style="color:#6aa8ff">Mana</b><br>${Math.round(st.mp)} / ${st.mpMax}`);
  tip(expB.b, () => `Doświadczenie: ${fmtInt(st.xp)} / ${fmtInt(st.xpMax)} PD`);
  tip(expT, () => `Doświadczenie: ${fmtInt(st.xp)} / ${fmtInt(st.xpMax)} PD`);
  tip(goldT, () => `Złoto: ${fmtInt(st.gold)}`);

  // przyciski skrótów
  const btns = new Map<ShortcutId, { b: HTMLButtonElement; bg: HTMLImageElement; badge: HTMLImageElement; base: string }>();
  SHORTCUTS.forEach(({ id, key, name }, i) => {
    const x = 40 + i * 14, y = 35;
    const b = at(el('button', 'sbtn hit'), x, y, 14, 14);
    b.setAttribute('aria-label', `${name} (${key})`);
    const bg = img(hudArt('btn_normal'), 'bg'), ic = img(hudArt(`icons/${id}`), 'ic'), badge = img(hudArt('badge'), 'badge');
    badge.hidden = true;
    b.append(bg, ic, badge);
    const o = { b, bg, badge, base: 'btn_normal' };
    b.addEventListener('mouseenter', () => { bg.src = hudArt('btn_hover'); });
    b.addEventListener('mouseleave', () => { bg.src = hudArt(o.base); });
    b.addEventListener('pointerdown', () => { bg.src = hudArt('btn_pressed'); });
    b.addEventListener('click', () => { bg.src = hudArt('btn_hover'); shortcut(id); });
    tip(b, () => `<b>${name}</b> <span class="t-dim">[${key}]</span>`);
    gTL.append(b);
    btns.set(id, o);
  });
  const setBase = (id: ShortcutId, base: string) => { const o = btns.get(id)!; o.base = base; o.bg.src = hudArt(base); };

  // buffy (pod ramką): na razie odpoczynek w siadzie
  const buffsEl = at(el('div', 'buffs'), 0, 0);
  gTL.append(buffsEl);
  let buffKey = '';
  function setBuffs(list: { icon: string; name: string; time?: string; debuff?: boolean }[]) {
    const k = list.map((b) => b.icon + b.time).join();
    if (k === buffKey) return;
    buffKey = k;
    buffsEl.innerHTML = '';
    list.slice(0, 9).forEach((bf, i) => {
      const x = 4 + i * 16, y = 56;
      const d = at(el('div', 'buff hit'), x, y, 11, 11);
      d.append(img(hudArt(bf.debuff ? 'buff_frame_debuff' : 'buff_frame_buff'), 'bf'), img(hudArt(`buffs/${bf.icon}`), 'bi'));
      if (bf.time) d.append(el('div', 't c btime' + (bf.debuff ? ' deb' : ''), bf.time));
      tip(d, () => `<b>${bf.name}</b>`);
      buffsEl.append(d);
    });
  }

  // ---------------- tabliczka nad postacią, dymek, teksty
  const np = el('div', 'nameplate', `<div class="npn"></div><div class="mini hp"><i></i></div><div class="mini mp"><i></i></div>`);
  const npHp = np.querySelector<HTMLElement>('.mini.hp i')!, npMp = np.querySelector<HTMLElement>('.mini.mp i')!;
  const bubble = el('div', 'bubble'), floats = el('div', 'floats');
  hud.append(np, bubble, floats);
  let bubbleT = 0;
  const floatText = (txt: string, color: string) => {
    const f = el('div', 'float', txt);
    f.style.color = color;
    f.dataset.t = '0';
    floats.append(f);
  };

  // ================= czat (lewy dolny róg; grupa 172×76, y od dołu)
  const CH = 76, cy = (y: number) => CH + y;
  const chatBox = el('div', 'chatbox');
  const cPlate = at(el('div', 'plate9 hit cplate'), 3, cy(-74), 166, 72);
  const tabsEl = at(el('div', 'ctabs'), 6, cy(-71));
  const collapse = at(el('button', 't ccol hit', '−'), 158, cy(-75), 10, 10);
  collapse.setAttribute('aria-label', 'Zwiń czat (H)');
  const sep = at(el('div', 'csep'), 6, cy(-61), 160, 1);
  const log = at(el('div', 'clog hit'), 7, cy(-60), 159, 45);
  const inp = at(el('input', 'chatin hit'), 6, cy(-13), 160, 9) as HTMLInputElement;
  inp.maxLength = 120;
  inp.placeholder = 'Napisz wiadomość… (Enter)';
  inp.setAttribute('aria-label', 'Wiadomość na czacie');
  chatBox.append(cPlate, tabsEl, collapse, sep, log, inp);
  gBL.append(chatBox);
  const lines: ChatLine[] = [];
  let tab = 0, chatOpen = true;
  const lineHtml = (l: ChatLine) => {
    const head = `[${CHANNEL_LABEL[l.ch]}]` + (l.author ? ` ${esc(l.author)}:` : '');
    return `<div class="cl"><span style="color:${l.color ?? COLORS.chat[l.ch]}">${head}</span> ${l.html}</div>`;
  };
  function renderTabs() {
    tabsEl.innerHTML = '';
    TABS.forEach((t, i) => {
      const b = el('button', 't ctab hit' + (i === tab ? ' on' : ''), t.label);
      b.addEventListener('click', () => { tab = i; renderTabs(); renderChat(); });
      tabsEl.append(b);
    });
  }
  function renderChat() {
    const f = TABS[tab].filter;
    log.innerHTML = lines.filter((l) => f.includes(l.ch)).slice(-60).map(lineHtml).join('');
    log.scrollTop = 1e9;
  }
  function addLine(l: ChatLine) {
    lines.push(l);
    if (lines.length > 200) lines.shift();
    if (TABS[tab].filter.includes(l.ch)) {
      log.insertAdjacentHTML('beforeend', lineHtml(l));
      while (log.children.length > 60) log.firstChild!.remove();
      log.scrollTop = 1e9;
    }
  }
  renderTabs();
  // czat trzyma się dołu, chyba że gracz przewinął wyżej (dopisywane linie, czcionka i ukryty HUD zmieniają wysokość)
  let stick = true, stickT = 0;
  log.addEventListener('scroll', () => { stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 2; });
  const sys = (msg: string) => addLine({ ch: 'system', html: msg });
  const demo: [ChatChannel, string, string][] = [
    ['party', 'Eryk', 'czekam przy wieży'], ['trade', 'Thrain', 'sprzedam rudę żelaza x40'], ['general', 'Lysa', 'ktoś widział krakena przy klifach?'],
  ];
  demo.forEach(([ch, a, t]) => addLine({ ch, author: a, html: t }));
  sys('Witaj w Glastemii. Przytrzymaj mysz, aby iść.');
  const NPCS: [ChatChannel, string, string][] = [
    ['general', 'Grom', 'gdzie jest kowal?'], ['trade', 'Mira', 'kupię skóry wilka'],
    ['party', 'Eryk', 'idę do ruin, dołączysz?'], ['guild', 'Borin', 'rajd o 20:00'], ['general', 'Thrain', 'piękna pogoda nad wodą'],
  ];
  let npcT = 0, npcI = 0;
  function setChatOpen(open: boolean) {
    chatOpen = open;
    chatBox.hidden = !open;
    setBase('chat', open ? 'btn_active' : 'btn_normal');
    if (!open) inp.blur();
  }
  setChatOpen(true);
  collapse.addEventListener('click', () => setChatOpen(false));
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      const v = inp.value.trim();
      if (v) {
        addLine({ ch: 'general', author: st.name, color: '#f2d27a', html: esc(v) });
        bubble.textContent = v;
        bubble.style.display = 'block';
        bubbleT = 4;
      }
      inp.value = '';
      inp.blur();
    } else if (e.key === 'Escape') inp.blur();
  });

  // ================= taca umiejętności (środek dołu)
  const TH = 30, ty = (y: number) => TH - 27 + y;   // grupa: tło od y=0, miejsca od y=3
  const trayEl = el('div', 'tray');
  const x0 = TRAY.backPad;
  trayEl.append(at(el('div', 'tback hit'), 0, ty(0) - TRAY.backPad, TRAY_W + TRAY.backPad * 2, TRAY.size + TRAY.backPad * 2));
  const SK: Skill[] = [];
  for (let i = 0; i < TRAY.slots; i++) {
    const x = x0 + i * (TRAY.size + TRAY.gap);
    const b = at(el('button', 'skill hit'), x, ty(TRAY.y) - TRAY.backPad, TRAY.size, TRAY.size);
    const frame = img(hudArt('slot_normal'), 'frame'), icon = img('', 'ic');
    icon.hidden = true;
    const cdEl = el('span', 'cd'), cdn = el('span', 't cdn'), cnt = el('span', 't cnt'), key = el('span', 't key');
    b.append(frame, icon, cdEl, cdn, cnt, key);
    const sk: Skill = { k: '', n: '', cd: 0, mp: 0, d: '', left: 0, off: false, el: b, frame, icon, key, cdEl, cdn, cnt, active: false, empty: true };
    b.addEventListener('mouseenter', () => { if (!sk.active) frame.src = hudArt('slot_hover'); });
    b.addEventListener('mouseleave', () => { frame.src = hudArt(sk.active ? 'slot_selected' : 'slot_normal'); });
    b.addEventListener('click', () => use(i));
    tip(b, () => sk.n ? `<b class="t-rare">${sk.n}</b> <span class="t-dim">[${sk.k}]</span><br>${sk.mp ? `Mana: ${sk.mp} · ` : ''}${sk.cd ? `Odnowienie: ${sk.cd} s` : ''}<br><span class="t-dim">${sk.d}</span>` : '<span class="t-dim">Puste miejsce</span>');
    trayEl.append(b);
    SK.push(sk);
  }
  const pagerX = x0 + TRAY_W + TRAY.pagerGap;
  const pager = at(el('div', 'pager hit'), pagerX, ty(TRAY.y) - TRAY.backPad, 9, 20);
  pager.append(img(hudArt('tray_pager')), el('span', 't c pg', '1'));
  tip(pager, () => '<b>Strona tacy 1</b><br><span class="t-dim">Kolejne strony – wkrótce</span>');
  trayEl.append(pager);
  gBC.append(trayEl);
  const BC_W = pagerX + 9 + TRAY.backPad;
  function use(i: number) {
    const sk = SK[i];
    if (!sk || !sk.n) return;
    game.useSlot(i);
    sk.el.classList.add('press');
    setTimeout(() => sk.el.classList.remove('press'), 120);
  }

  // ================= ekwipunek (jak dotąd)
  const inv = el('div', 'inv');
  const invBg = img(U.inv_bg, 'bg');
  inv.append(invBg);
  const invSlots: { d: HTMLElement; r: [number, number, number, number] }[] = [];
  const eqCells: Record<string, HTMLElement> = {};
  const bagCells: HTMLElement[] = [];
  const cellTip = new Map<HTMLElement, string>();
  const addSlot = (r: [number, number, number, number], onClick: (() => void) | null) => {
    const d = el('div', 'islot');
    inv.append(d);
    invSlots.push({ d, r });
    tip(d, () => cellTip.get(d) ?? '');
    if (onClick) d.addEventListener('click', onClick);
    return d;
  };
  const USED = ['sword', 'shield', 'helm', 'chest', 'gloves', 'boots', 'ring', 'amulet'];
  for (const k in J.eq) {
    const d = addSlot(J.eq[k], USED.includes(k) ? () => game.invClick('eq', k) : null);
    if (USED.includes(k)) eqCells[k] = d; else { d.classList.add('locked'); cellTip.set(d, '<span class="t-dim">Miejsce niedostępne w prototypie</span>'); }
  }
  J.bag.forEach((r, i) => { bagCells.push(addSlot([r[0], r[1], r[2], r[2]], () => game.invClick('bag', i))); });
  const fillCell = (d: HTMLElement, c: InvCell | null, empty: string) => {
    d.innerHTML = c ? `<img class="px ic" src="${c.icon}">` : '';
    d.classList.toggle('rar', !!c);
    d.classList.toggle('dim', !!c?.dim);
    if (c) d.style.setProperty('--rc', c.color);
    cellTip.set(d, c ? c.tip : `<span class="t-dim">${empty}</span>`);
  };
  const ttl = el('div', 'ititle', 'Ekwipunek'), close = el('button', 'iclose', '×');
  close.setAttribute('aria-label', 'Zamknij ekwipunek');
  const stats = el('div', 'istats', '');
  stats.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null;
    if (a) game.addPoint(a.dataset.a!);
  });
  const gold = el('div', 'igold', `<span>Złoto</span><b>0</b>`);
  inv.append(ttl, close, stats, gold);
  hud.append(inv);
  const invOpen = (on?: boolean) => {
    const o = inv.classList.toggle('open', on);
    setBase('inventory', o ? 'btn_active' : 'btn_normal');
    setBase('attributes', o ? 'btn_active' : 'btn_normal');
  };
  close.addEventListener('click', () => invOpen(false));

  // ================= ustawienia (Esc)
  const sets = el('div', 'hsettings panel9');
  sets.innerHTML = '<div class="hs-t">Ustawienia</div>';
  const slider = (label: string, get: () => number, set: (v: number) => void) => {
    const l = el('label', 'hs-row', `<span>${label}</span>`);
    const r = document.createElement('input');
    r.type = 'range'; r.min = '0'; r.max = '100'; r.value = String(Math.round(get() * 100));
    r.setAttribute('aria-label', label);
    r.addEventListener('input', () => set(Number(r.value) / 100));
    l.append(r);
    return l;
  };
  const muteBtn = el('button', 'mbtn hs-mute');
  const syncMute = () => { muteBtn.textContent = sfx.isMuted ? 'Włącz dźwięk (M)' : 'Wycisz wszystko (M)'; };
  muteBtn.addEventListener('click', () => { sfx.toggleMute(); syncMute(); });
  const closeSets = el('button', 'mbtn', 'Zamknij');
  closeSets.addEventListener('click', () => setsOpen(false));
  sets.append(
    slider('Głośność muzyki', () => music.volume, (v) => music.setVolume(v)),
    slider('Głośność efektów', () => sfx.volume, (v) => sfx.setVolume(v)),
    muteBtn, el('div', 'hs-note', 'Skróty: I ekwipunek · C atrybuty · H czat · , . obrót widoku · M wycisz'), closeSets,
  );
  hud.append(sets);
  const setsOpen = (on: boolean) => { syncMute(); sets.classList.toggle('open', on); setBase('settings', on ? 'btn_active' : 'btn_normal'); };

  function shortcut(id: ShortcutId) {
    sfx.play('click');
    if (id === 'inventory' || id === 'attributes') invOpen();
    else if (id === 'chat') setChatOpen(!chatOpen);
    else if (id === 'settings') setsOpen(!sets.classList.contains('open'));
    else if (id === 'skills') { setChatOpen(true); sys('Księga umiejętności — wkrótce.'); }
    else if (id === 'friends') { setChatOpen(true); sys('Lista znajomych — wkrótce.'); }
  }

  hud.append(tipEl);

  // ---------------- układ (skala całkowita)
  function layout() {
    s = hudScale();
    hud.style.setProperty('--s', String(s));
    for (const g of [gTL, gBL, gBC]) { g.style.zoom = String(s); g.style.setProperty('--ol', `${2 / s}px`); }
    gBC.style.left = Math.round((innerWidth / s - BC_W) / 2) + 'px';
    gBC.style.width = BC_W + 'px';
    gBC.style.height = TH + 'px';
    gBL.style.height = CH + 'px';
    // ekwipunek: pod minimapą, przy prawej krawędzi
    const I = J.inv;
    const P = (e: HTMLElement, x: number, y: number, w?: number, h?: number) => {
      e.style.left = x * s + 'px'; e.style.top = y * s + 'px';
      if (w != null) e.style.width = w * s + 'px';
      if (h != null) e.style.height = h * s + 'px';
    };
    inv.style.width = I.w * s + 'px';
    inv.style.height = I.h * s + 'px';
    inv.style.right = 6 * s + 'px';
    inv.style.top = Math.max(4 * s, Math.min(96 * s, innerHeight - (I.h + 34) * s)) + 'px';
    invBg.style.width = I.w * s + 'px';
    invSlots.forEach(({ d, r }) => P(d, r[0], r[1], r[2], r[3]));
    P(ttl, ...I.title);
    P(close, ...I.close);
    P(stats, J.stats[0] + 3, J.stats[1] + 2, J.stats[2] - 6, J.stats[3] - 4);
    P(gold, J.gold[0] + 3, J.gold[1], J.gold[2] - 6, J.gold[3]);
  }
  layout();
  addEventListener('resize', layout);

  // ---------------- paski
  const setBar = (b: { fill: HTMLElement; ghost: HTMLElement }, f: number, ghost = 0) => {
    b.fill.style.width = `${Math.max(0, Math.min(1, f)) * 100}%`;
    b.ghost.style.width = `${Math.max(0, Math.min(1, ghost)) * 100}%`;
  };
  let lastHp = -1, lastMp = -1, lastXp = -1;
  function drawVitals() {
    const f = st.hp / st.hpMax;
    if (f !== lastHp) { hpT.textContent = `${Math.ceil(st.hp)} / ${st.hpMax}`; }
    if (st.mp / st.mpMax !== lastMp) { lastMp = st.mp / st.mpMax; setBar(spB, lastMp); spT.textContent = `${Math.ceil(st.mp)} / ${st.mpMax}`; }
    const xf = st.xp / st.xpMax;
    if (xf !== lastXp) { lastXp = xf; setBar(expB, xf); expT.textContent = `${(xf * 100).toFixed(1).replace('.', ',')}%`; }
    if (f < lastHp) st.hpGhost = Math.max(st.hpGhost, lastHp);    // blady pasek „utraconego” zdrowia
    lastHp = f;
    setBar(hpB, f, st.hpGhost > f ? st.hpGhost : 0);
  }

  // ---------------- klawiatura
  addEventListener('keydown', (e) => {
    if (document.activeElement === inp) return;
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.key === 'Enter') { setChatOpen(true); inp.focus(); e.preventDefault(); return; }
    if (e.key === 'Escape') {
      if (inv.classList.contains('open')) invOpen(false);
      else setsOpen(!sets.classList.contains('open'));
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 'i') { shortcut('inventory'); return; }
    if (k === 'c') { shortcut('attributes'); return; }
    if (k === 'h') { shortcut('chat'); return; }
    if (k === 'k') { shortcut('skills'); return; }
    if (k === 'f') { shortcut('friends'); return; }
    const i = SK.findIndex((x) => x.n && x.k.toLowerCase() === k);
    if (i >= 0) use(i);
  });

  // ---------------- pętla HUD
  let restT = 0;
  return {
    setInventory(v) {
      for (const k of USED) fillCell(eqCells[k], v.eq[k] ?? null, v.eqNames[k] ?? '');
      v.bag.forEach((c, i) => bagCells[i] && fillCell(bagCells[i], c, 'Puste miejsce w plecaku'));
      stats.innerHTML = v.statsHtml;
      ttl.innerHTML = v.points > 0 ? `Ekwipunek <span class="tpts">+${v.points} pkt</span>` : 'Ekwipunek';
      st.points = v.points;
      btns.get('attributes')!.badge.hidden = v.points <= 0;
      st.gold = v.gold;
      gold.querySelector('b')!.textContent = fmtInt(v.gold);
      goldT.textContent = fmtInt(v.gold);
    },
    toggleInventory() { invOpen(); },
    setSlots(defs) {
      SK.forEach((sk, i) => {
        const d = defs[i];
        Object.assign(sk, { k: d?.key ?? '', n: d?.name ?? '', d: d?.desc ?? '', mp: d?.mana ?? 0, cd: d?.cd ?? 0, left: 0, empty: !d });
        const src = d ? (d.hud ? hudArt(`skills/${d.hud}`) : d.icon) : '';
        sk.icon.hidden = !d;
        if (d) sk.icon.src = src;
        sk.icon.classList.toggle('big', !!d?.hud);
        sk.key.textContent = d?.key ?? '';
        sk.cnt.textContent = d?.count != null ? String(d.count) : '';
      });
    },
    setSlotState(i, left, cd, count, off) {
      const sk = SK[i];
      if (!sk) return;
      if (left !== sk.left) {
        sk.left = left;
        sk.cdEl.style.background = left > 0 && cd > 0 ? `conic-gradient(rgba(0,0,0,.65) ${(left / cd) * 360}deg, transparent 0)` : 'none';
        sk.cdn.textContent = left > 0 ? String(Math.ceil(left)) : '';
      }
      const cs = count != null ? String(count) : '';
      if (sk.cnt.textContent !== cs) sk.cnt.textContent = cs;
      if (off !== sk.off) { sk.off = off; sk.el.classList.toggle('off', off); }
    },
    setSlotActive(i, on) {
      const sk = SK[i];
      if (!sk || sk.active === on) return;
      sk.active = on;
      sk.frame.src = hudArt(on ? 'slot_selected' : 'slot_normal');
      sk.el.classList.toggle('active', on);
      // siedzenie = odpoczynek: buff regeneracji
      if (sk.k === 'X') { restT = 0; setBuffs(on ? [{ icon: 'regen', name: 'Odpoczynek: +100 zdrowia na minutę', time: '' }] : []); }
    },
    setVitals(hp, hpMax, mp, mpMax) { st.hp = hp; st.hpMax = hpMax; st.mp = mp; st.mpMax = mpMax; },
    setExp(exp, expMax) { st.xp = exp; st.xpMax = expMax; },
    setGold(g) { st.gold = g; gold.querySelector('b')!.textContent = fmtInt(g); goldT.textContent = fmtInt(g); },
    float(text, color) { floatText(text, color); },
    say(msg, author) {
      if (author) addLine({ ch: 'general', author, color: '#8af59a', html: msg });
      else sys(msg);
    },
    setCharacter(c) {
      st.name = c.name; st.level = c.level; st.title = c.title;
      st.hpMax = c.hpMax; st.hp = c.hpMax; st.mpMax = c.mpMax; st.mp = c.mpMax;
      st.xp = c.exp; st.xpMax = c.expMax; st.gold = c.gold;
      nameT.textContent = c.name;
      classT.textContent = c.className;
      levelT.textContent = String(c.level);
      np.querySelector('.npn')!.innerHTML = `${esc(c.name)} <span>${c.level}</span>`;
      avatar.src = c.portrait;
      goldT.textContent = fmtInt(c.gold);
      gold.querySelector('b')!.textContent = fmtInt(c.gold);
      lastHp = -1;
    },
    zone(name) { sys(`Wchodzisz: <span style="color:#f2d27a">${name}</span>`); },
    update(x, y, _zoom, dt) {
      if (st.hpGhost > st.hp / st.hpMax) st.hpGhost = Math.max(st.hp / st.hpMax, st.hpGhost - dt * 0.4);
      drawVitals();
      restT += dt;
      npHp.style.width = (st.hp / st.hpMax) * 100 + '%';
      npMp.style.width = (st.mp / st.mpMax) * 100 + '%';
      np.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 10)}px) translate(-50%, -100%)`;
      if (bubbleT > 0) {
        bubbleT -= dt;
        bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 62)}px) translate(-50%, -100%)`;
        if (bubbleT <= 0) bubble.style.display = 'none';
      }
      for (const fl of Array.from(floats.children) as HTMLElement[]) {
        const t = +fl.dataset.t! + dt;
        fl.dataset.t = String(t);
        if (t > 1.2) { fl.remove(); continue; }
        const k = 1 - Math.pow(1 - t / 1.2, 3);
        fl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 30 - k * 50)}px) translate(-50%, -100%)`;
        fl.style.opacity = String(t > 0.8 ? (1.2 - t) / 0.4 : 1);
      }
      stickT += dt;
      if (stickT > 0.3) { stickT = 0; if (stick && chatOpen && log.scrollTop + log.clientHeight < log.scrollHeight - 1) log.scrollTop = 1e9; }
      npcT += dt;
      if (npcT > 14) { npcT = 0; const [ch, a, t] = NPCS[npcI++ % NPCS.length]; addLine({ ch, author: a, html: t }); }
    },
  };
}
