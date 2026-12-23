// HUD v3 (paczka hud_v2): ramka postaci (lewy górny róg), czat (lewy dolny), taca umiejętności (środek dołu).
// Minimapa – osobny moduł (minimap.ts). Grafiki 1x z assets/art/ui/hud, każda grupa powiększana całkowicie (CSS zoom = skala),
// pozycje w pikselach natywnych jak w makiecie (640×300). Tekst pisany kodem (Jersey 15).
// Panel ekwipunku, dymki, napisy nad postacią – jak dotąd.
import { keyLabel, type BindKey } from '../logic/actions';
import type { Assets } from '../assets';
import type { GameBridge, HudApi } from '../types';
import { COLORS, hudArt, hudScale } from './hudscale';
import { sfx } from '../audio/sfx';
import { music } from '../audio/music';
import { InventoryWindow } from './inventory';
import './hud.css';

interface Skill {
  k: string; n: string; cd: number; mp: number; d: string; left: number; off: boolean;
  el: HTMLButtonElement; frame: HTMLImageElement; icon: HTMLImageElement; key: HTMLElement; cdEl: HTMLElement; cdn: HTMLElement; cnt: HTMLElement;
  active: boolean; empty: boolean;
}

export type ChatChannel = 'general' | 'party' | 'trade' | 'guild' | 'whisper' | 'system';
interface ChatLine { ch: ChatChannel; author?: string; color?: string; html: string; /** przykładowy wpis udawanego gracza */ fake?: boolean }

const CHANNEL_LABEL: Record<ChatChannel, string> = {
  general: 'General', party: 'Party', trade: 'Trade', guild: 'Guild', whisper: 'Whisper', system: 'System',
};
const TABS: { label: string; filter: ChatChannel[] }[] = [
  { label: 'General', filter: ['general', 'party', 'trade', 'guild', 'whisper', 'system'] },
  { label: 'Party', filter: ['party', 'whisper', 'system'] },
  { label: 'Trade', filter: ['trade'] },
  { label: 'Guild', filter: ['guild', 'system'] },
];

type ShortcutId = 'inventory' | 'attributes' | 'skilltree' | 'skills' | 'map' | 'questlog' | 'friends' | 'chat' | 'settings' | 'bug';
const SHORTCUTS: { id: ShortcutId; key: string; name: string }[] = [
  { id: 'inventory', key: 'I', name: 'Inventory' }, { id: 'attributes', key: 'C', name: 'Attributes' },
  { id: 'skilltree', key: 'N', name: 'Skill tree' }, { id: 'skills', key: 'K', name: 'Crafting skills' },
  { id: 'map', key: 'M', name: 'World map' }, { id: 'questlog', key: 'J', name: 'Quest log' }, { id: 'friends', key: 'P', name: 'Party' },
  { id: 'chat', key: 'H', name: 'Chat' }, { id: 'settings', key: 'Esc', name: 'Settings' },
  { id: 'bug', key: '', name: 'Report a bug' },
];
/** ikona robaczka 12×12 rysowana kodem w palecie ikon HUD (obrys, jasne wypełnienie, cień) */
const BUG_ICON = [
  '..o......o..', '...o....o...', '....oooo....', '...offffo...', '.ooffsfffoo.', 'o.offsfffo.o',
  '..offsfffo..', 'ooofssfffooo', '..offsfffo..', 'o.offsfffo.o', '...offffo...', '....oooo....',
];
let bugIconUrl = '';
const bugIcon = () => {
  if (bugIconUrl) return bugIconUrl;
  const c = document.createElement('canvas'); c.width = c.height = 12;
  const g = c.getContext('2d')!, pal: Record<string, string> = { o: '#120c0e', f: '#bec4ce', s: '#3c404c' };
  BUG_ICON.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
  return (bugIconUrl = c.toDataURL('image/png'));
};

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
const TRAY = { size: 20, gap: 2, backPad: 3, mouseGap: 8 };
/** układ tacy: górny rząd Q…Tab, dolny 1…0, obok dolnego przyciski myszy (LPM, PPM) */
const ROW_TOP: BindKey[] = ['Q', 'E', 'R', 'T', 'Z', 'C', 'Ctrl', 'Shift', 'Tab'];
const ROW_BOT: BindKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const STEP = TRAY.size + TRAY.gap;
const TRAY_W = ROW_BOT.length * STEP - TRAY.gap + TRAY.mouseGap + 2 * STEP - TRAY.gap;

/** powiadomienie o tej samej treści najwyżej raz na tyle ms */
const FLOAT_EVERY = 5000;

export function createHud(assets: Assets, game: GameBridge): HudApi {
  void assets;
  const st = { hp: 1, hpMax: 1, mp: 1, mpMax: 1, xp: 0, xpMax: 1, gold: 0, name: '', title: '', level: 1, hpGhost: 0, points: 0 };
  const hud = document.querySelector<HTMLElement>('#hud')!;
  let s = hudScale();

  // ---------------- podpowiedzi
  const tipEl = el('div', 'tip panel9');
  /** element, nad którym wisi podpowiedź – gdy zniknie z DOM (przerysowane okno), podpowiedź też znika */
  let tipOwner: HTMLElement | null = null;
  const hideTip = () => { tipEl.style.display = 'none'; tipOwner = null; };
  addEventListener('pointermove', () => { if (tipOwner && !tipOwner.isConnected) hideTip(); }, true);
  addEventListener('pointerdown', () => { if (tipOwner && !tipOwner.isConnected) hideTip(); }, true);
  function tip(node: HTMLElement, fn: () => string) {
    node.addEventListener('mouseenter', () => { const h = fn(); if (!h) return; tipEl.innerHTML = h; tipEl.style.display = 'block'; tipOwner = node; });
    node.addEventListener('click', () => queueMicrotask(() => { if (!node.isConnected) hideTip(); }));
    node.addEventListener('mousemove', (e) => {
      const r = tipEl.getBoundingClientRect();
      tipEl.style.left = Math.min(innerWidth - r.width - 8, e.clientX + 16) + 'px';
      tipEl.style.top = Math.max(8, e.clientY - r.height - 12) + 'px';
    });
    node.addEventListener('mouseleave', hideTip);
    node.addEventListener('dragstart', hideTip);       // przeciąganie przedmiotu
  }

  // ---------------- grupy (zoom = skala)
  const gTL = el('div', 'hg tl'), gBL = el('div', 'hg bl'), gBC = el('div', 'hg bc');
  hud.append(gTL, gBL, gBC);

  // ================= ramka postaci (lewy górny róg)
  const plate = at(el('div', 'plate9 hit'), 3, 3, 190, 50);
  // bez portretu: nazwa, paski i przyciski od lewej krawędzi ramki; poziom przy pasku doświadczenia
  const nameRow = at(el('div', 't pname'), 7, 3);
  const nameT = el('span', 'pn'), classT = el('span', 'pc');
  nameRow.append(nameT, classT);
  const coin = at(img(hudArt('icons/gold')), 152, 6);
  const goldT = at(el('div', 't r gold', '0'), 60, 3, 129);
  const bar = (x: number, y: number, w: number, h: number, cls: string) => {
    const b = at(el('div', 'bar ' + cls), x, y, w, h);
    const ghost = el('i', 'ghost'), fill = el('i', 'fill');
    b.append(ghost, fill);
    return { b, ghost, fill };
  };
  const hpB = bar(7, 14, 183, 7, 'hp'), spB = bar(7, 22, 183, 7, 'sp'), expB = bar(7, 30, 183, 3, 'exp');
  const hpT = at(el('div', 't c bt'), 7, 13, 183), spT = at(el('div', 't c bt'), 7, 21, 183);
  const expT = at(el('div', 't r expp'), 136, 36, 53);
  gTL.append(plate, nameRow, coin, goldT, hpB.b, spB.b, expB.b, hpT, spT, expT);
  tip(nameRow, () => `<b>${esc(st.name)}</b><br>${esc(st.title)} · level ${st.level}`);
  tip(hpB.b, () => `<b style="color:#ff6a6a">Health</b><br>${Math.round(st.hp)} / ${st.hpMax}`);
  tip(spB.b, () => `<b style="color:#6aa8ff">Mana</b><br>${Math.round(st.mp)} / ${st.mpMax}`);
  tip(expB.b, () => `Experience: ${fmtInt(st.xp)} / ${fmtInt(st.xpMax)} XP`);
  tip(expT, () => `Experience: ${fmtInt(st.xp)} / ${fmtInt(st.xpMax)} XP`);
  tip(goldT, () => `Gold: ${fmtInt(st.gold)}`);

  // przyciski skrótów
  const btns = new Map<ShortcutId, { b: HTMLButtonElement; bg: HTMLImageElement; badge: HTMLImageElement; base: string }>();
  SHORTCUTS.forEach(({ id, key, name }, i) => {
    const x = 7 + i * 14, y = 35;
    const b = at(el('button', 'sbtn hit'), x, y, 14, 14);
    b.setAttribute('aria-label', key ? `${name} (${key})` : name);
    const bg = img(hudArt('btn_normal'), 'bg'), ic = img(id === 'bug' ? bugIcon() : hudArt(`icons/${id}`), 'ic'), badge = img(hudArt('badge'), 'badge');
    badge.hidden = true;
    b.append(bg, ic, badge);
    const o = { b, bg, badge, base: 'btn_normal' };
    b.addEventListener('mouseenter', () => { bg.src = hudArt('btn_hover'); });
    b.addEventListener('mouseleave', () => { bg.src = hudArt(o.base); });
    b.addEventListener('pointerdown', () => { bg.src = hudArt('btn_pressed'); });
    b.addEventListener('click', () => { bg.src = hudArt('btn_hover'); shortcut(id); });
    tip(b, () => key ? `<b>${name}</b> <span class="t-dim">[${key}]</span>` : `<b>${name}</b> <span class="t-dim">screenshot or 10 s video</span>`);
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

  // aktywne buffy wg klucza (odpoczynek, Tarcza magii); okno ekwipunku odświeżane tylko przy zmianie listy
  const active = new Map<string, { icon: string; name: string; time?: string }>();
  let activeKeys = '';
  function setBuff(key: string, b: { icon: string; name: string; time?: string; debuff?: boolean } | null) {
    if (b) active.set(key, b); else active.delete(key);
    const list = [...active.values()];
    setBuffs(list.map((x) => ({ ...x, time: x.time ?? '' })));
    const ks = list.map((x) => x.icon).join();
    if (ks !== activeKeys) { activeKeys = ks; invWin.setBuffs(list.map((x) => ({ icon: hudArt(`buffs/${x.icon}`), name: x.name }))); }
  }

  // ---------------- tabliczka nad postacią, dymek, teksty
  const np = el('div', 'nameplate', `<div class="npn"></div><div class="mini hp"><i></i></div><div class="mini mp"><i></i></div>`);
  const npHp = np.querySelector<HTMLElement>('.mini.hp i')!, npMp = np.querySelector<HTMLElement>('.mini.mp i')!;
  const bubble = el('div', 'bubble'), floats = el('div', 'floats');
  hud.append(np, bubble, floats);
  let bubbleT = 0;
  // te same powiadomienia (np. „You can't fight indoors”, „Jump ready in 3 s”) najwyżej raz na 5 s; liczby nie różnicują
  const floatSeen = new Map<string, number>();
  const floatText = (txt: string, color: string) => {
    const key = txt.replace(/\d+/g, '#'), now = performance.now();
    if (now - (floatSeen.get(key) ?? -1e9) < FLOAT_EVERY) return;
    floatSeen.set(key, now);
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
  collapse.setAttribute('aria-label', 'Hide chat (H)');
  const sep = at(el('div', 'csep'), 6, cy(-61), 160, 1);
  const log = at(el('div', 'clog hit'), 7, cy(-60), 159, 45);
  const inp = at(el('input', 'chatin hit'), 6, cy(-13), 160, 9) as HTMLInputElement;
  inp.maxLength = 120;
  const CHAT_HINT = 'Type a message… (Enter)';
  inp.placeholder = CHAT_HINT;
  inp.setAttribute('aria-label', 'Chat message');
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
    ['party', 'Eryk', 'waiting by the tower'], ['trade', 'Thrain', 'selling iron ore x40'], ['general', 'Lysa', 'anyone seen the kraken by the cliffs?'],
  ];
  demo.forEach(([ch, a, t]) => addLine({ ch, author: a, html: t, fake: true }));
  sys('Welcome to Glastemia. WSAD to walk, F to talk.');
  const NPCS: [ChatChannel, string, string][] = [
    ['general', 'Grom', 'where is the blacksmith?'], ['trade', 'Mira', 'buying wolf pelts'],
    ['party', 'Eryk', 'heading to the ruins, want to join?'], ['guild', 'Borin', 'raid at 8 pm'], ['general', 'Thrain', 'lovely weather by the water'],
  ];
  let npcT = 0, npcI = 0, fakeChat = true;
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
        const party = !fakeChat && TABS[tab].label === 'Party';
        addLine({ ch: party ? 'party' : 'general', author: st.name, color: '#f2d27a', html: esc(v) });
        api.onChat?.(v, party);
        bubble.textContent = v;
        bubble.style.display = 'block';
        bubbleT = 4;
      }
      inp.value = '';
      inp.blur();
    } else if (e.key === 'Escape') inp.blur();
  });

  // ================= taca (środek dołu): 19 klawiszy + LPM/PPM; kliknięcie miejsca – okienko wyboru akcji
  const TH = 2 * STEP + 2 * TRAY.backPad + 1;
  const trayEl = el('div', 'tray');
  const x0 = TRAY.backPad;
  trayEl.append(at(el('div', 'tback hit'), 0, 0, TRAY_W + TRAY.backPad * 2, TH));
  const SK = new Map<BindKey, Skill>();
  const slotAt = (k: BindKey, x: number, y: number, mouse = false) => {
    const b = at(el('button', 'skill hit' + (mouse ? ' mouse' : '')), x, y, TRAY.size, TRAY.size);
    const frame = img(hudArt('slot_normal'), 'frame'), icon = img('', 'ic');
    icon.hidden = true;
    const cdEl = el('span', 'cd'), cdn = el('span', 't cdn'), cnt = el('span', 't cnt'), key = el('span', 't key', keyLabel(k));
    b.append(frame, icon, cdEl, cdn, cnt, key);
    const sk: Skill = { k, n: '', cd: 0, mp: 0, d: '', left: 0, off: false, el: b, frame, icon, key, cdEl, cdn, cnt, active: false, empty: true };
    b.dataset.key = k;
    b.addEventListener('mouseenter', () => { if (!sk.active) frame.src = hudArt('slot_hover'); });
    b.addEventListener('mouseleave', () => { frame.src = hudArt(sk.active ? 'slot_selected' : 'slot_normal'); });
    b.addEventListener('click', (e) => { e.stopPropagation(); openPicker(k, b); });
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); game.bind(k, null); });
    // umiejętność przeciągnięta z drzewka (N)
    const over = (e: DragEvent) => { if (!document.body.classList.contains('skilldrag')) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; frame.src = hudArt('slot_hover'); };
    b.addEventListener('dragenter', over);
    b.addEventListener('dragover', over);
    b.addEventListener('dragleave', () => { frame.src = hudArt(sk.active ? 'slot_selected' : 'slot_normal'); });
    b.addEventListener('drop', (e) => {
      const id = /^skill:(\w+)$/.exec(e.dataTransfer?.getData('text/plain') ?? '')?.[1];
      frame.src = hudArt(sk.active ? 'slot_selected' : 'slot_normal');
      if (!id) return;
      e.preventDefault(); e.stopPropagation();
      sfx.play('click');
      game.bindSkill(k, id);
    });
    tip(b, () => (sk.n ? `<b class="t-rare">${sk.n}</b> <span class="t-dim">[${keyLabel(k)}]</span><br>${sk.mp ? `Mana: ${sk.mp} · ` : ''}${sk.cd ? `Cooldown: ${sk.cd} s` : ''}<br><span class="t-dim">${sk.d}</span><br><span class="t-dim">Click to change · right-click to clear · drag skills here from the skill tree (N)</span>`
      : `<span class="t-dim">Empty slot [${keyLabel(k)}]<br>Click to assign</span>`));
    trayEl.append(b);
    SK.set(k, sk);
  };
  ROW_TOP.forEach((k, i) => slotAt(k, x0 + i * STEP, TRAY.backPad));
  ROW_BOT.forEach((k, i) => slotAt(k, x0 + i * STEP, TRAY.backPad + STEP));
  const mx = x0 + ROW_BOT.length * STEP - TRAY.gap + TRAY.mouseGap;
  slotAt('LMB', mx, TRAY.backPad + STEP, true);
  slotAt('RMB', mx + STEP, TRAY.backPad + STEP, true);
  trayEl.append(at(el('div', 't c mlab', 'Mouse'), mx, TRAY.backPad + 6, 2 * STEP - TRAY.gap));
  gBC.append(trayEl);
  const BC_W = TRAY_W + TRAY.backPad * 2;

  // okienko wyboru akcji dla miejsca tacy (umiejętności, zwykły atak, unik, siad, mikstury, broń z plecaka)
  const picker = el('div', 'picker panel9');
  hud.append(picker);
  let pickKey: BindKey | null = null;
  function closePicker() { picker.classList.remove('open'); pickKey = null; }
  function openPicker(k: BindKey, anchor: HTMLElement) {
    if (pickKey === k) { closePicker(); return; }
    pickKey = k;
    picker.innerHTML = `<div class="ph">${k === 'LMB' ? 'Left mouse button' : k === 'RMB' ? 'Right mouse button' : `Slot [${keyLabel(k)}]`}</div>`;
    for (const o of game.bindOptions(k)) {
      const row = el('button', 'prow' + (o.current ? ' cur' : ''));
      const ic = img(o.hud ? hudArt(`skills/${o.hud}`) : o.icon, 'pic');
      row.append(ic, el('span', 'pn', esc(o.name)));
      row.addEventListener('click', (e) => { e.stopPropagation(); game.bind(k, o.action); closePicker(); });
      picker.append(row);
    }
    const clr = el('button', 'prow clr', '<span class="pn">Clear slot</span>');
    clr.addEventListener('click', (e) => { e.stopPropagation(); game.bind(k, null); closePicker(); });
    picker.append(clr);
    const r = anchor.getBoundingClientRect();
    picker.classList.add('open');
    const pr = picker.getBoundingClientRect();
    picker.style.left = Math.max(8, Math.min(innerWidth - pr.width - 8, r.left + r.width / 2 - pr.width / 2)) + 'px';
    picker.style.top = Math.max(8, r.top - pr.height - 8) + 'px';
  }
  addEventListener('pointerdown', (e) => { if (pickKey && !picker.contains(e.target as Node)) closePicker(); });
  function flash(k: BindKey) {
    const sk = SK.get(k);
    if (!sk || !sk.n) return;
    sk.el.classList.add('press');
    setTimeout(() => sk.el.classList.remove('press'), 120);
  }

  // ================= ekwipunek (okno wg projektu B2 – src/ui/inventory.ts)
  const invWin = new InventoryWindow(hud, game, tip);
  const inv = invWin.root;
  const invOpen = (on?: boolean) => invWin.toggle(on);
  invWin.onToggle = (o) => {
    setBase('inventory', o ? 'btn_active' : 'btn_normal');
    setBase('attributes', o ? 'btn_active' : 'btn_normal');
    if (o) syncInvPlayer();
  };
  const syncInvPlayer = () => invWin.setPlayer({ name: st.name, level: st.level, xp: st.xp, xpMax: st.xpMax, hp: st.hp, hpMax: st.hpMax, mp: st.mp, mpMax: st.mpMax });

  // ================= ustawienia (Esc)
  const sets = el('div', 'hsettings panel9');
  sets.innerHTML = '<div class="hs-t">Settings</div>';
  const slider = (label: string, get: () => number, set: (v: number) => void) => {
    const l = el('label', 'hs-row', `<span>${label}</span>`);
    const r = document.createElement('input');
    r.type = 'range'; r.min = '0'; r.max = '100'; r.value = String(Math.round(get() * 100));
    r.setAttribute('aria-label', label);
    r.addEventListener('input', () => set(Number(r.value) / 100));
    l.append(r);
    return l;
  };
  /** przełącznik wyciszenia: osobno muzyka i osobno efekty */
  const mute = (label: string, get: () => boolean, set: (on: boolean) => void) => {
    const l = el('label', 'hs-row', `<span>${label}</span>`);
    const c = document.createElement('input');
    c.type = 'checkbox'; c.checked = get();
    c.setAttribute('aria-label', label);
    c.addEventListener('change', () => { set(c.checked); c.blur(); });
    l.append(c);
    return l;
  };
  const closeSets = el('button', 'mbtn', 'Close');
  closeSets.addEventListener('click', () => setsOpen(false));
  const bugBtn = el('button', 'mbtn', 'Report a bug');
  bugBtn.addEventListener('click', () => { setsOpen(false); game.reportBug(); });
  const exitBtn = el('button', 'mbtn hs-exit', 'Exit to menu');
  exitBtn.addEventListener('click', () => game.exitToMenu());
  sets.append(
    el('div', 'hs-h', 'Music'),
    slider('Music volume', () => music.volume, (v) => music.setVolume(v)),
    mute('Mute music', () => music.isMuted, (on) => music.setMuted(on)),
    el('div', 'hs-h', 'Sound effects'),
    slider('Sound effects volume', () => sfx.volume, (v) => sfx.setVolume(v)),
    mute('Mute sound effects', () => sfx.isMuted, (on) => sfx.setMuted(on)),
    el('div', 'hs-note', 'Shortcuts: I inventory · C attributes · N skill tree · K crafting · M map · J quests · H chat · X sit · G mount · , . rotate view'), bugBtn, exitBtn, closeSets,
  );
  hud.append(sets);
  const setsOpen = (on: boolean) => { sets.classList.toggle('open', on); setBase('settings', on ? 'btn_active' : 'btn_normal'); };

  function shortcut(id: ShortcutId) {
    sfx.play('click');
    if (id === 'inventory' || id === 'attributes') invOpen();
    else if (id === 'chat') setChatOpen(!chatOpen);
    else if (id === 'settings') setsOpen(!sets.classList.contains('open'));
    else if (id === 'bug') game.reportBug();
    else if (id === 'skills') game.openCrafting();
    else if (id === 'skilltree') game.openSkillTree();
    else if (id === 'map') game.openMap();
    else if (id === 'questlog') game.openQuestLog();
    else if (id === 'friends') api.onParty?.();
  }

  hud.append(tipEl);

  // ---------------- układ (skala całkowita)
  function layout() {
    s = hudScale();
    hud.style.setProperty('--s', String(s));
    for (const g of [gTL, gBL, gBC]) { g.style.zoom = String(s); g.style.setProperty('--ol', `${1.5 / s}px`); }
    gBC.style.left = Math.round((innerWidth / s - BC_W) / 2) + 'px';
    gBC.style.width = BC_W + 'px';
    gBC.style.height = TH + 'px';
    gBL.style.height = CH + 'px';
  }
  layout();
  addEventListener('resize', layout);

  // ---------------- paski
  const setBar = (b: { fill: HTMLElement; ghost: HTMLElement }, f: number, ghost = 0) => {
    b.fill.style.width = `${Math.max(0, Math.min(1, f)) * 100}%`;
    b.ghost.style.width = `${Math.max(0, Math.min(1, ghost)) * 100}%`;
  };
  let lastHp = -1, lastMp = -1, lastXp = -1, lastLvl = -1;
  function drawVitals() {
    const f = st.hp / st.hpMax;
    if (f !== lastHp) { hpT.textContent = `${Math.ceil(st.hp)} / ${st.hpMax}`; }
    if (st.mp / st.mpMax !== lastMp) { lastMp = st.mp / st.mpMax; setBar(spB, lastMp); spT.textContent = `${Math.ceil(st.mp)} / ${st.mpMax}`; }
    const xf = st.xp / st.xpMax;
    if (xf !== lastXp || st.level !== lastLvl) { lastXp = xf; lastLvl = st.level; setBar(expB, xf); expT.textContent = `Lv ${st.level} · ${(xf * 100).toFixed(1).replace('.', ',')}%`; }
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
    if (k === 'h') { shortcut('chat'); return; }
    if (k === 'k') { shortcut('skills'); return; }
    if (k === 'n') { shortcut('skilltree'); return; }
    if (k === 'm') { shortcut('map'); return; }
    if (k === 'j') { shortcut('questlog'); return; }
    if (k === 'p') { shortcut('friends'); return; }
    // klawisze tacy, ruch (WSAD), skok, interakcja (F) – obsługuje gra
  });

  // ---------------- pętla HUD
  let restT = 0, resting = false;
  const api: HudApi = {
    onChat: null,
    onParty: null,
    chat(author, text, party) { addLine({ ch: party ? 'party' : 'general', author, html: esc(text) }); },
    askChat(hint) {
      inp.placeholder = hint ?? CHAT_HINT;
      if (hint) { setChatOpen(true); inp.focus(); }
    },
    realChat() {
      fakeChat = false;
      for (let i = lines.length - 1; i >= 0; i--) if (lines[i].fake) lines.splice(i, 1);
      renderChat();
    },
    setInventory(v) {
      invWin.set(v);
      st.points = v.points;
      btns.get('attributes')!.badge.hidden = v.points <= 0;
      st.gold = v.gold;
      goldT.textContent = fmtInt(v.gold);
    },
    setHeroSheet(sheet) { invWin.setSheet(sheet); },
    toggleInventory() { invOpen(); },
    showInventory(on) { if (invWin.open !== on) invOpen(on); },
    inventoryRect() { return invWin.open ? inv.getBoundingClientRect() : null; },
    tip,
    setSlots(defs) {
      for (const [k, sk] of SK) {
        const d = defs[k] ?? null;
        Object.assign(sk, { n: d?.name ?? '', d: d?.desc ?? '', mp: d?.mana ?? 0, cd: d?.cd ?? 0, left: -1, empty: !d });
        sk.icon.hidden = !d;
        if (d) sk.icon.src = d.hud ? hudArt(`skills/${d.hud}`) : d.icon;
        sk.icon.classList.toggle('big', !!d?.hud);
        sk.cnt.textContent = d?.count != null ? String(d.count) : '';
        sk.el.classList.toggle('empty', !d);
      }
    },
    setSlotState(k, left, cd, count, off) {
      const sk = SK.get(k);
      if (!sk || sk.empty) return;
      if (left !== sk.left) {
        sk.left = left;
        sk.cdEl.style.background = left > 0 && cd > 0 ? `conic-gradient(rgba(0,0,0,.65) ${(left / cd) * 360}deg, transparent 0)` : 'none';
        sk.cdn.textContent = left > 0 ? String(Math.ceil(left)) : '';
      }
      const cs = count != null ? String(count) : '';
      if (sk.cnt.textContent !== cs) sk.cnt.textContent = cs;
      if (off !== sk.off) { sk.off = off; sk.el.classList.toggle('off', off); }
    },
    setSlotActive(k, on) {
      const sk = SK.get(k);
      if (!sk || sk.active === on) return;
      sk.active = on;
      sk.frame.src = hudArt(on ? 'slot_selected' : 'slot_normal');
      sk.el.classList.toggle('active', on);
    },
    setResting(on) {
      if (on === resting) return;
      resting = on;
      restT = 0;
      setBuff('rest', on ? { icon: 'regen', name: 'Resting: +100 health per minute' } : null);
    },
    flash(k) { flash(k); },
    setBuff(key, b) { setBuff(key, b); },
    setVitals(hp, hpMax, mp, mpMax) { st.hp = hp; st.hpMax = hpMax; st.mp = mp; st.mpMax = mpMax; },
    setExp(exp, expMax) { st.xp = exp; st.xpMax = expMax; },
    setGold(g) { st.gold = g; goldT.textContent = fmtInt(g); },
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
      np.querySelector('.npn')!.innerHTML = `${esc(c.name)} <span>${c.level}</span>`;
      goldT.textContent = fmtInt(c.gold);
      lastHp = -1;
    },
    zone(name) { sys(`Entering: <span style="color:#f2d27a">${name}</span>`); },
    update(x, y, _zoom, dt) {
      if (invWin.open) { invWin.update(dt); syncInvPlayer(); }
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
      if (fakeChat && npcT > 14) { npcT = 0; const [ch, a, t] = NPCS[npcI++ % NPCS.length]; addLine({ ch, author: a, html: t }); }
    },
  };
  return api;
}
