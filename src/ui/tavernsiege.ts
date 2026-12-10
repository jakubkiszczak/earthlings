// Tavern Siege – okno gry przy stole w karczmie (wyzwanie ze stawką i rozgrywka). Tło stołu, ilustracje kart i ikony
// z `assets/generated/tavern_siege/` (tools/tavern_siege.py), wieże i mury rysowane kodem na płótnie (wysokość = punkty),
// wszystkie napisy kodem. Układ w pikselach natywnych 400×225, powiększenie całkowite (CSS zoom).
import './tavernsiege.css';
import { assetUrl } from '../assets';
import {
  CARDS, RESOURCES, RULES, aiMove, canPlay, newGame, payout, play, stakesFor, winRate,
  type Game, type Res, type Side, type TavernStats,
} from '../logic/tavernsiege';

const W = 400, H = 225;
const RES_NAME: Record<Res, string> = { wood: 'Wood', iron: 'Iron', mana: 'Mana' };
const RES_ICON: Record<Res, string> = { wood: 'beam', iron: 'ingot', mana: 'gem' };
/** poziom gry Stridera (1–10) */
const STRIDER_LEVEL = 4;
/** opóźnienie ruchu przeciwnika (s) */
const AI_DELAY = 1.3;

interface Meta { cards: Record<string, number[]>; icons: Record<string, number[]> }
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// ------------------------------------------------------------------ animacja zagrania karty (paczka karczma_animacje_kart)
/** rodzaj efektu na stole: pocisk łukiem, taran po ziemi, salwa strzał, budowa, zasoby, czar */
type FxKind = 'shot' | 'balloon' | 'ram' | 'charge' | 'arrows' | 'brawl' | 'bricks' | 'stakes' | 'res' | 'drain' | 'bite';
interface CardFx { kind: FxKind; snd: string; impact: number }
/**
 * oś czasu paczki: 0–0,5 s wlot z talii (łuk 30 px, ease-out-back, skala 1 → 1,25, obrót karty Stridera 0,125–0,3 s),
 * 0,5–2,5 s efekt (lądowanie z przysiadem, błysk 0,18 s, pulsująca poświata, efekt karty, liczby zmieniają się
 * w chwili uderzenia `impact`), 2,5–3 s wylot na stos odrzuconych (łuk 24 px, skala 1,25 → 1).
 * Czasy uderzenia z paczki: katapulta 1,2, taran 1,15, murarze 0,95, palisada 0,65, kuźnia 1,05, ukąszenie 0,85;
 * pozostałe karty (bez animacji w paczce) – własne efekty w tym samym stylu.
 */
const CARD_FX: Record<string, CardFx> = {
  catapult: { kind: 'shot', snd: 'ts_atak_katapulta', impact: 1.2 },
  ram: { kind: 'ram', snd: 'ts_atak_taran', impact: 1.15 },
  masons: { kind: 'bricks', snd: 'ts_budowa_kamien', impact: 0.95 },
  palisade: { kind: 'stakes', snd: 'ts_budowa_mlotki', impact: 0.65 },
  forge: { kind: 'res', snd: 'ts_zasoby_kopalnia', impact: 1.05 },
  bite: { kind: 'bite', snd: 'ts_czar_klatwa', impact: 0.85 },
  brawl: { kind: 'brawl', snd: 'ts_atak_taran', impact: 1.0 },
  ladder: { kind: 'arrows', snd: 'ts_atak_strzaly', impact: 0.95 },
  balloon: { kind: 'balloon', snd: 'ts_atak_strzaly', impact: 1.3 },
  minotaur: { kind: 'charge', snd: 'ts_atak_oddzial', impact: 1.1 },
  sawmill: { kind: 'res', snd: 'ts_zasoby_drewno', impact: 0.95 },
  ale: { kind: 'res', snd: 'ts_zasoby_drewno', impact: 0.9 },
  portal: { kind: 'res', snd: 'ts_zasoby_mana', impact: 1.0 },
  levelup: { kind: 'res', snd: 'ts_zasoby_mana', impact: 1.05 },
  shaman: { kind: 'drain', snd: 'ts_czar_klatwa', impact: 0.9 },
};
const ANIM_T = 3.0, DISCARD_T = 0.7;
/** środek stołu (karta w skali 1,25), stos odrzuconych (= miejsce ostatniej karty), talia Stridera (poza oknem, u góry z prawej) */
const CENTER: [number, number] = [200, 90], PILE: [number, number] = [200, 73], FOE_DECK: [number, number] = [372, -50];
const CASTLE_X = [112, 288], BASE_Y = 126;
const RES_COL: Record<Res, string> = { wood: '#c8986e', iron: '#aab0c2', mana: '#be86fa' };
const easeOutBack = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; };
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const snap = (s: Side): Side => ({ ...s, res: { ...s.res }, prod: { ...s.prod }, hand: [...s.hand] });

interface Anim {
  t: number; dur: number; who: 0 | 1; card: string; discard: boolean; fx: CardFx;
  from: [number, number]; before: [Side, Side]; after: [Side, Side];
  el: HTMLElement; ghosts: HTMLElement[]; fired: Set<string>; hit: boolean; shake: number;
  parts: { x: number; y: number; vx: number; vy: number; life: number; c: string; s: number }[];
}

export interface SiegeHost {
  playerName: string; level: number;
  gold(): number;
  /** pobranie stawki (false – brak złota) */
  pay(n: number): boolean;
  /** wypłata wygranej */
  win(n: number): void;
  stats(): TavernStats;
  /** wynik meczu (statystyki, zapis) */
  result(won: boolean): void;
  sfx(name: string): void;
  /** próbka dźwięku z paczki karczma_dzwieki (ts_*) */
  sample(name: string, gain?: number): void;
  /** portrety obok imion (adresy obrazów 29×29) */
  portrait(): string;
  foePortrait(): string;
  onClose(): void;
}

export class TavernSiegeWindow {
  private readonly root = document.createElement('div');
  private readonly box = document.createElement('div');
  private meta: Meta | null = null;
  open = false;
  game: Game | null = null;
  private stake = 0;
  private timer = 0;
  private aiT = 0;
  private raf = 0;
  private last = 0;
  private msg = '';
  private ended = false;
  /** trwająca animacja zagrania (w tym czasie nie da się grać, zegar tury stoi) */
  private anim: Anim | null = null;
  /** karta leżąca na stosie odrzuconych (ostatnia po zakończeniu animacji) */
  private pile: { card: string; discarded: boolean } | null = null;
  private bg = new Image();
  /** dla testów: AI gra natychmiast, bez animacji */
  fast = false;

  constructor(host: HTMLElement, private readonly h: SiegeHost) {
    this.root.className = 'tsiege';
    this.box.className = 'tsbox';
    this.root.append(this.box);
    host.append(this.root);
    addEventListener('resize', () => this.fit());
    addEventListener('keydown', (e) => {
      if (!this.open || e.key !== 'Escape') return;
      e.stopPropagation();
      if (!this.game || this.ended) this.close(); else this.confirmLeave();
    }, true);
    this.box.addEventListener('contextmenu', (e) => e.preventDefault());
    this.bg.src = assetUrl('generated/tavern_siege/table.png');
    this.bg.onload = () => this.drawCastles();
    void fetch(assetUrl('generated/tavern_siege/tavern_siege.json')).then((r) => r.json()).then((m: Meta) => { this.meta = m; if (this.open) this.render(); }).catch(() => undefined);
  }

  private fit() {
    const k = Math.max(1, Math.floor(Math.min(innerWidth / W, innerHeight / H)));
    this.box.style.zoom = String(k);
  }

  /** wyzwanie: wybór stawki (Tavern Knives – wkrótce) */
  challenge() {
    this.open = true; this.game = null; this.ended = false; this.msg = ''; this.pile = null; this.anim = null;   // bez komunikatu z poprzedniej partii
    document.body.classList.add('tsiege-on');
    this.root.style.display = 'grid';
    this.fit();
    this.render();
  }

  close() {
    cancelAnimationFrame(this.raf);
    this.open = false; this.game = null;
    this.root.style.display = 'none';
    document.body.classList.remove('tsiege-on');
    this.h.onClose();
  }

  private start(stake: number) {
    if (!this.h.pay(stake)) { this.msg = 'Not enough gold.'; this.render(); return; }
    this.stake = stake; this.ended = false; this.msg = 'Your turn – play a card or discard one (right click).';
    this.game = newGame(Math.random, 0);
    this.pile = null; this.anim = null;
    this.timer = RULES.turnTime; this.aiT = 0;
    this.h.sfx('coin');
    this.last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
      this.update(dt);
      if (this.open && this.game) this.raf = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(tick);
    this.render();
  }

  private update(dt: number) {
    const g = this.game;
    if (!g) return;
    if (this.anim) { this.step(dt); return; }
    if (this.ended) return;
    if (g.turn === 1) {
      this.aiT += dt;
      if (this.aiT >= (this.fast ? 0 : AI_DELAY)) {
        this.aiT = 0;
        const m = aiMove(g, Math.random, STRIDER_LEVEL);
        this.msg = '';
        this.move(m.index, m.discard, FOE_DECK);
        this.msg = g.last ? `Strider ${g.last.discarded ? 'discarded' : 'played'} ${CARDS[g.last.card].name}.` : '';
        this.render();
      }
    } else {
      const s0 = Math.ceil(this.timer);
      this.timer -= dt;
      if (this.timer <= 0) {                                     // koniec czasu – odrzucenie pierwszej karty
        this.move(0, true, this.handPos(0));
        this.msg = 'Time is up – a card was discarded.';
        this.render();
      } else if (Math.ceil(this.timer) !== s0) this.renderTop();
    }
  }

  /** środek karty w ręce gracza (piksele okna) */
  private handPos(i: number): [number, number] { return [22 + 28 + i * 60, 142 + 39]; }

  /**
   * zagranie albo odrzucenie: logika od razu (stan „po”), na ekranie stan „przed” do chwili uderzenia;
   * karta leci z ręki / talii Stridera na stół, efekt, liczby, potem na stos odrzuconych
   */
  private move(i: number, discard: boolean, from: [number, number]) {
    const g = this.game!;
    const who = g.turn, id = g.sides[who].hand[i];
    const before = g.sides.map(snap) as [Side, Side];
    if (!id || !play(g, i, discard)) return false;
    if (this.fast) { this.pile = { card: id, discarded: discard }; this.h.sfx(discard ? 'click' : 'hit'); this.afterMove(); return true; }
    const el = document.createElement('div');
    el.className = 'tsfly';
    el.innerHTML = this.cardHtml(id, { dim: discard }) + '<div class="tsflash"></div><div class="tsback"></div>';
    const ghosts = discard ? [] : [0.35, 0.18].map((o) => { const gh = el.cloneNode(true) as HTMLElement; gh.classList.add('ghost'); gh.style.opacity = String(o); return gh; });
    this.anim = { t: 0, dur: discard ? DISCARD_T : ANIM_T, who, card: id, discard, fx: CARD_FX[id], from, before, after: g.sides.map(snap) as [Side, Side],
      el, ghosts, fired: new Set(), hit: false, shake: 0, parts: [] };
    this.h.sample('ts_karta_zagranie', discard ? 0.5 : 0.9);
    return true;
  }

  /** stan stron na ekranie (przed uderzeniem – sprzed ruchu) */
  private shown(): [Side, Side] | null {
    const a = this.anim;
    if (a && !a.hit) return a.before;
    return this.game?.sides ?? null;
  }

  /** położenie i skala lecącej karty w chwili t */
  private cardAt(a: Anim, t: number): { x: number; y: number; sx: number; sy: number; back: boolean } {
    if (a.discard) {
      const u = clamp01(t / a.dur), e = easeOut(u);
      return { x: a.from[0] + (PILE[0] - a.from[0]) * e, y: a.from[1] + (PILE[1] - a.from[1]) * e - 20 * Math.sin(Math.PI * u), sx: 1, sy: 1, back: false };
    }
    if (t < 0.5) {
      const u = clamp01(t / 0.5), e = easeOutBack(u), sc = 1 + 0.25 * Math.min(1, e);
      // karta Stridera wychodzi z talii rewersem i obraca się 0,125–0,3 s
      const flip = a.who === 1 && t >= 0.125 && t < 0.3 ? Math.abs(1 - 2 * (t - 0.125) / 0.175) : 1;
      return { x: a.from[0] + (CENTER[0] - a.from[0]) * e, y: a.from[1] + (CENTER[1] - a.from[1]) * e - 30 * Math.sin(Math.PI * u),
        sx: sc * Math.max(0.05, flip), sy: sc, back: a.who === 1 && t < 0.2125 };
    }
    if (t < 2.5) {
      const v = clamp01((t - 0.5) / 0.24), q = Math.sin(Math.PI * v) * (1 - v * 0.4);      // przysiad przy lądowaniu i odbicie
      return { x: CENTER[0], y: CENTER[1] + 3 * q, sx: 1.25 * (1 + 0.08 * q), sy: 1.25 * (1 - 0.12 * q), back: false };
    }
    const u = clamp01((t - 2.5) / 0.5), e = easeOut(u);
    return { x: CENTER[0] + (PILE[0] - CENTER[0]) * e, y: CENTER[1] + (PILE[1] - CENTER[1]) * e - 24 * Math.sin(Math.PI * u), sx: 1.25 - 0.25 * e, sy: 1.25 - 0.25 * e, back: false };
  }

  private placeCard(el: HTMLElement, p: { x: number; y: number; sx: number; sy: number; back: boolean }) {
    el.style.left = `${Math.round(p.x - 28)}px`;
    el.style.top = `${Math.round(p.y - 39)}px`;
    el.style.transform = `scale(${p.sx.toFixed(3)}, ${p.sy.toFixed(3)})`;
    el.classList.toggle('back', p.back);
  }

  /** krok animacji: karta, smugi, błysk, poświata, dźwięki, uderzenie (liczby, napisy, wstrząs), cząstki */
  private step(dt: number) {
    const a = this.anim!;
    a.t += dt;
    const t = a.t;
    const once = (k: string, at: number, f: () => void) => { if (t >= at && !a.fired.has(k)) { a.fired.add(k); f(); } };
    if (!a.discard) {
      once('slap', 0.5, () => this.h.sfx('click'));
      once('fx', 0.6, () => { if (a.fx) this.h.sample(a.fx.snd); this.spawn(a); });
      once('hit', a.fx?.impact ?? 1, () => this.impact(a));
      once('out', 2.5, () => this.h.sample('ts_karta_zagranie', 0.5));
    }
    this.placeCard(a.el, this.cardAt(a, t));
    a.ghosts.forEach((gh, k) => {
      const tt = t - 0.05 * (k + 1), fly = !a.discard && ((tt > 0 && tt < 0.5) || (tt > 2.5 && t < a.dur));
      gh.style.display = fly ? '' : 'none';
      if (fly) this.placeCard(gh, this.cardAt(a, tt));
    });
    const fl = a.el.querySelector<HTMLElement>('.tsflash');
    if (fl) fl.style.opacity = !a.discard && t >= 0.5 && t < 0.68 ? String(1 - (t - 0.5) / 0.18) : '0';
    const c = CARDS[a.card];
    a.el.style.boxShadow = !a.discard && t >= 0.5 && t < 2.5 ? `0 0 ${Math.round(4 + 3 * Math.sin((t - 0.5) * 9))}px 1px ${RES_COL[c.res]}` : '';
    // cząstki: grawitacja i czas życia
    for (const p of a.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 140 * dt; p.life -= dt; }
    a.parts = a.parts.filter((p) => p.life > 0);
    const cv = this.box.querySelector<HTMLCanvasElement>('.tscv');
    if (cv) cv.style.transform = a.shake > 0 ? `translate(${a.shake % 2 ? 2 : -2}px, ${a.shake % 3 === 0 ? 1 : 0}px)` : '';
    if (a.shake > 0 && dt > 0) a.shake--;
    this.drawCastles();
    if (t >= a.dur) {
      this.anim = null;
      this.pile = { card: a.card, discarded: a.discard };
      if (cv) cv.style.transform = '';
      this.afterMove();
    }
  }

  /** chwila uderzenia: liczby na ekranie zmieniają się, napisy +/− nad wieżami i zasobami, dźwięk wyniku, wstrząs */
  private impact(a: Anim) {
    a.hit = true;
    let hurt = false, built = false;
    a.after.forEach((s, k) => {
      const b = a.before[k], cx = CASTLE_X[k];
      const dT = s.tower - b.tower, dW = s.wall - b.wall;
      if (dT) this.popup(`${dT > 0 ? '+' : ''}${dT}`, cx, BASE_Y - Math.min(RULES.winTower, Math.max(b.tower, s.tower)) * 1.5 - 30, dT > 0);
      if (dW) this.popup(`${dW > 0 ? '+' : ''}${dW}`, cx - 30, BASE_Y - Math.min(40, Math.max(b.wall, s.wall)) * 1.2 - 12, dW > 0);
      // napisy zasobów tylko ze skutku karty: bez kosztu karty i bez produkcji nowej tury (startTurn rywala)
      const switched = this.game!.turn !== a.who;
      RESOURCES.forEach((r, j) => {
        const dp = s.prod[r] - b.prod[r];
        const cost = k === a.who && CARDS[a.card].res === r ? CARDS[a.card].cost : 0;
        const prod = switched && k !== a.who ? b.prod[r] : 0;
        const eff = s.res[r] - b.res[r] + cost - prod;
        if (dp) this.popup(`+${dp}/turn`, k ? 352 : 46, 36 + j * 9, true);
        else if (eff) this.popup(`${eff > 0 ? '+' : ''}${eff}`, k ? 352 : 46, 36 + j * 9, eff > 0);
      });
      if (dT < 0 || dW < 0) { hurt = true; this.burst(a, cx, BASE_Y - Math.max(4, Math.min(s.wall, 40) * 1.2), 14, '#b8a890'); }
      if (dT > 0 || dW > 0) built = true;
    });
    if (hurt) { this.h.sample('ts_wynik_trafienie_wiezy'); a.shake = 6; }
    else if (built) this.h.sample('ts_budowa_ukonczona', 0.8);
    this.render();
  }

  private popup(text: string, x: number, y: number, good: boolean) {
    const p = document.createElement('div');
    p.className = `tspop ${good ? 'up' : 'down'}`;
    p.textContent = text;
    p.style.left = `${Math.round(x - 20)}px`;
    p.style.top = `${Math.round(y)}px`;
    this.popups.push(p);
    setTimeout(() => { p.remove(); this.popups = this.popups.filter((q) => q !== p); }, 1100);
    this.box.append(p);
  }
  private popups: HTMLElement[] = [];

  /** chmura pyłu / drzazg w punkcie */
  private burst(a: Anim, x: number, y: number, n: number, c: string) {
    for (let k = 0; k < n; k++) {
      const ang = Math.PI * (1 + Math.random()), sp = 30 + Math.random() * 50;
      a.parts.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0.5 + Math.random() * 0.4, c, s: Math.random() < 0.3 ? 2 : 1 });
    }
  }

  /** początek efektu karty (0,6 s): przy zasobach iskry w kolorze zasobu nad kartą */
  private spawn(a: Anim) {
    if (a.fx?.kind !== 'res') return;
    const c = CARDS[a.card];
    for (let j = 0; j < 12; j++) {
      a.parts.push({ x: CENTER[0] - 20 + Math.random() * 40, y: CENTER[1] - 30, vx: (Math.random() - 0.5) * 50, vy: -50 - Math.random() * 50, life: 0.9, c: a.card === 'ale' || a.card === 'levelup' ? RES_COL[RESOURCES[j % 3]] : RES_COL[c.res], s: 2 });
    }
  }

  /** efekt karty na płótnie (od 0,6 s do chwili uderzenia) */
  private drawFx(g: CanvasRenderingContext2D, a: Anim) {
    const R = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
    for (const p of a.parts) R(p.x, p.y, p.s, p.s, p.c);
    if (a.discard || !a.fx) return;
    const t0 = 0.6, t1 = a.fx.impact, u = clamp01((a.t - t0) / Math.max(0.05, t1 - t0));
    if (a.t < t0 || a.t > t1) return;
    const me = a.who, foe = 1 - me, ax = CASTLE_X[me], tx = CASTLE_X[foe], dir = Math.sign(tx - ax);
    const s = a.before, wallY = (k: number) => BASE_Y - Math.min(40, s[k].wall) * 1.2, towY = (k: number) => BASE_Y - Math.min(RULES.winTower, s[k].tower) * 1.5;
    const lerp = (p: number, q: number) => p + (q - p) * u;
    switch (a.fx.kind) {
      case 'shot': {                                                 // kamień z katapulty łukiem nad stołem
        const x = lerp(ax, tx - dir * 10), y = lerp(BASE_Y - 30, wallY(foe) - 6) - 46 * Math.sin(Math.PI * u);
        R(x - 2, y - 2, 4, 4, '#5a5660'); R(x - 1, y - 2, 2, 1, '#8c8890');
        R(x - dir * 5, y + 1, 2, 1, '#b8a890'); break;
      }
      case 'balloon': {                                              // balon wojenny nad murem, zrzuca ładunek na wieżę
        const x = lerp(ax, tx), y = 40 - 8 * Math.sin(Math.PI * u);
        g.fillStyle = '#c83a3a'; g.beginPath(); g.arc(Math.round(x), Math.round(y), 6, 0, Math.PI * 2); g.fill();
        R(x - 1, y - 6, 2, 12, '#e8c050'); R(x - 3, y + 9, 6, 3, '#7a4a24'); R(x - 3, y + 6, 1, 3, '#3a2818'); R(x + 2, y + 6, 1, 3, '#3a2818');
        if (u > 0.8) R(x - 1, y + 12 + (towY(foe) - y - 12) * (u - 0.8) * 5, 2, 3, '#3a3434');
        break;
      }
      case 'ram': case 'charge': {                                   // taran / szarża minotaura po ziemi do muru
        const x = lerp(ax + dir * 20, tx - dir * 26), y = BASE_Y - 6;
        if (a.fx.kind === 'ram') { R(x - 8, y - 4, 16, 5, '#7a4a24'); R(x + dir * 8 - 1, y - 4, 3, 5, '#8a8e98'); R(x - 6, y + 1, 3, 3, '#3a2818'); R(x + 3, y + 1, 3, 3, '#3a2818'); }
        else { R(x - 3, y - 12, 7, 9, '#6a4428'); R(x - 2, y - 16, 5, 5, '#5a3820'); R(x - 4, y - 17, 2, 2, '#e8dcc0'); R(x + 3, y - 17, 2, 2, '#e8dcc0'); R(x - 3, y - 3, 2, 4, '#4a2c18'); R(x + 2, y - 3, 2, 4, '#4a2c18'); }
        if (Math.floor(a.t * 20) % 2) R(x - dir * 10, y + 2, 2, 1, '#b8a890');
        break;
      }
      case 'arrows': case 'brawl': {                                 // salwa strzał (drabina) / kufle w bójce na oba mury
        for (let j = 0; j < 5; j++) {
          const uu = clamp01(u * 1.2 - j * 0.05), x = ax + (tx - dir * 22 - ax) * uu, y = BASE_Y - 30 - j * 3 + (wallY(foe) - BASE_Y + 34) * uu - 30 * Math.sin(Math.PI * uu);
          if (a.fx.kind === 'arrows') { R(x - dir * 3, y, 5, 1, '#5a3820'); R(x + dir * 2, y - 1, 1, 3, '#d8d0c0'); }
          else { const bx = j % 2 ? tx + (ax - tx) * uu : x; R(bx - 1, y - 2, 3, 4, '#e8c050'); R(bx - 1, y - 3, 3, 1, '#fff8e0'); }
        }
        break;
      }
      case 'bricks': case 'stakes': {                                // kamienie spadają na wieżę / pale wbijane w mur
        for (let j = 0; j < 4; j++) {
          const uu = clamp01(u * 1.3 - j * 0.1), x = ax - 9 + j * 6, top = a.fx.kind === 'bricks' ? towY(me) : wallY(me);
          const y = 10 + (top - 14) * uu * uu;
          if (a.fx.kind === 'bricks') { R(x, y, 5, 3, '#969298'); R(x, y, 5, 1, '#c8c4cc'); } else { R(x - 12, y, 2, 10, '#8a5a2c'); R(x - 12, y, 2, 2, '#c08a52'); }
        }
        break;
      }
      case 'res': break;
      case 'drain': case 'bite': {                                   // kula czaru od rywala do rzucającego
        const bite = a.fx.kind === 'bite';
        const fy = bite ? towY(foe) + 6 : 56, my = bite ? towY(me) + 6 : 56;
        const fx0 = bite ? tx : foe ? 349 : 43, mx0 = bite ? ax : me ? 349 : 43;
        const x = fx0 + (mx0 - fx0) * u, y = fy + (my - fy) * u - 20 * Math.sin(Math.PI * u), c = bite ? '#d83a4a' : '#8ae07a';
        g.globalAlpha = 0.45; g.fillStyle = c; g.beginPath(); g.arc(Math.round(x), Math.round(y), 5, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        R(x - 2, y - 2, 4, 4, c); R(x - 1, y - 1, 2, 2, '#ffffff');
        break;
      }
    }
  }

  private afterMove() {
    const g = this.game!;
    if (g.turn === 0) this.timer = RULES.turnTime;
    if (g.winner != null) this.finish(g.winner === 0);
    this.render();
  }

  private finish(won: boolean) {
    this.ended = true;
    if (won) this.h.win(payout(this.stake));
    this.h.result(won);
    this.h.sfx(won ? 'levelup' : 'death');
  }

  /** zagranie karty gracza (discard – prawy klik) */
  playCard(i: number, discard = false) {
    const g = this.game;
    if (!g || this.ended || g.turn !== 0 || this.anim) return false;
    const id = g.sides[0].hand[i];
    if (!discard && id && !canPlay(g.sides[0], id)) { this.msg = `Not enough ${RES_NAME[CARDS[id].res].toLowerCase()}.`; this.render(); return false; }
    if (!this.move(i, discard, this.handPos(i))) return false;
    this.msg = discard ? `You discarded ${CARDS[id].name}.` : `You played ${CARDS[id].name}.` + (CARDS[id].again && g.winner == null ? ' Play again!' : '');
    this.render();
    return true;
  }

  private confirmLeave() {
    if (!this.game || this.ended) { this.close(); return; }
    this.msg = 'Leaving now forfeits the match. Press “Surrender” to confirm.';
    this.render();
  }

  private surrender() {
    const g = this.game;
    if (!g || this.ended) return;
    g.winner = 1;
    this.msg = 'You surrendered.';
    this.finish(false);
    this.render();
  }

  // ------------------------------------------------------------------ rysowanie
  private ico(n: string) {
    const f = this.meta?.icons[n];
    return f ? `<i class="tsi" style="background-position:-${f[0]}px -${f[1]}px"></i>` : '';
  }

  private cardHtml(id: string, opts: { i?: number; dim?: boolean; big?: boolean; low?: boolean } = {}) {
    const c = CARDS[id], f = this.meta?.cards[c.id];
    const art = f ? `<div class="tsart" style="background-position:-${f[0]}px -${f[1]}px"></div>` : '<div class="tsart"></div>';
    return `<div class="tscard ${c.res}${opts.dim ? ' dim' : ''}${opts.low ? ' low' : ''}"${opts.i != null ? ` data-i="${opts.i}"` : ''} title="${esc(c.name)}: ${esc(c.lines.join(', '))} (${c.cost} ${RES_NAME[c.res].toLowerCase()})">` +
      `<div class="tsname">${esc(c.name)}</div>${art}<div class="tstext">${c.lines.map(esc).join('<br>')}</div><div class="tscost">${this.ico(RES_ICON[c.res])}${c.cost}</div></div>`;
  }

  private resPanel(s: Side, x: number) {
    return `<div class="tspanel tsres" style="left:${x}px;top:36px">` +
      RESOURCES.map((r) => `<div class="tsrow">${this.ico(RES_ICON[r])}<span>${RES_NAME[r]}</span><b>${s.res[r]}</b><em>+${s.prod[r]}</em></div>`).join('') +
      `<div class="tsline"></div><div class="tsrow"><span>Tower</span><b>${s.tower}</b></div><div class="tsrow"><span>Wall</span><b>${s.wall}</b></div></div>`;
  }

  private renderTop() {
    const t = this.box.querySelector('.tsturn');
    const g = this.game;
    if (t && g) t.textContent = this.ended ? 'GAME OVER' : g.turn === 0 ? `YOUR TURN  0:${String(Math.max(0, Math.ceil(this.timer))).padStart(2, '0')}` : 'STRIDER’S TURN';
  }

  render() {
    if (!this.open) return;
    const g = this.game;
    if (!g) { this.renderChallenge(); return; }
    const [me] = g.sides, pot = this.stake * 2;
    const [sme, sfoe] = this.shown() ?? g.sides;
    let html = `<canvas class="tscv" width="${W}" height="${H}"></canvas>` +
      `<img class="tsava" style="left:4px;top:2px" src="${this.h.portrait()}" alt="">` +
      `<div class="tspanel tsname1" style="left:37px;top:4px">${esc(this.h.playerName)} · Lv ${this.h.level}</div>` +
      `<img class="tsava" style="left:367px;top:2px" src="${this.h.foePortrait()}" alt="">` +
      `<div class="tspanel tsname1 r" style="left:247px;top:4px">Strider · Tavern player</div>` +
      `<div class="tspanel dark tspot">${this.ico('coin')}<span class="gold">POT ${pot.toLocaleString('en-US')}</span><div class="tsturn"></div></div>` +
      this.resPanel(sme, 4) + this.resPanel(sfoe, 310);
    const pl = this.pile;
    if (pl) html += `<div class="tslast">${this.cardHtml(pl.card, { dim: pl.discarded })}${pl.discarded ? '<div class="tsdisc">DISCARDED</div>' : ''}</div>`;
    html += `<div class="tsmsg">${esc(this.msg)}</div>`;
    // karty, na które nie stać – lekko schowane w dół
    html += `<div class="tshand">${me.hand.map((id, i) => this.cardHtml(id, { i, dim: !canPlay(me, id) || g.turn !== 0 || this.ended || !!this.anim, low: !canPlay(me, id) })).join('')}</div>`;
    html += `<div class="tshint">LMB – play · RMB – discard</div>`;
    if (!this.ended) html += `<button class="tsbtn tsgiveup">Surrender</button>`;
    if (this.ended && !this.anim) {
      const won = g.winner === 0;
      html += `<div class="tspanel tsend"><div class="tstitle ${won ? 'gold' : 'red'}">${won ? 'VICTORY!' : 'DEFEAT'}</div>` +
        `<div>${won ? `You win ${payout(this.stake).toLocaleString('en-US')} gold <small>(pot ${pot}, tavern takes 5%)</small>` : `Strider takes the pot of ${pot} gold.`}</div>` +
        `<div class="tsbtns"><button class="tsbtn tsagain">Play again</button><button class="tsbtn tsleave">Leave the table</button></div></div>`;
    }
    this.box.innerHTML = html;
    if (this.anim) { this.box.append(...this.anim.ghosts, this.anim.el); this.step(0); }
    this.renderTop();
    this.drawCastles();
    this.box.querySelectorAll<HTMLElement>('.tshand .tscard').forEach((el) => {
      const i = Number(el.dataset.i);
      el.addEventListener('click', () => this.playCard(i));
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.playCard(i, true); });
    });
    this.box.querySelector('.tsgiveup')?.addEventListener('click', () => this.surrender());
    this.box.querySelector('.tsleave')?.addEventListener('click', () => this.close());
    this.box.querySelector('.tsagain')?.addEventListener('click', () => { this.game = null; this.ended = false; this.msg = ''; this.render(); });
  }

  private renderChallenge() {
    const st = this.h.stats(), stakes = stakesFor(this.h.level, this.h.gold());
    this.box.innerHTML = `<canvas class="tscv" width="${W}" height="${H}"></canvas><div class="tspanel tschal">` +
      `<img class="tsportrait" src="${assetUrl('art/npc/npc_strider_portret_ramka.png')}" alt="">` +
      `<div class="tstitle gold">TAVERN SIEGE</div>` +
      `<div class="tssub">“Gold on the table, towers on the cards. Build yours, knock mine down.”</div>` +
      `<div class="tsrules">Each player has a tower (20) and a wall (10). Cards cost wood, iron or mana; production comes every turn. ` +
      `Win by raising your tower to ${RULES.winTower}, razing Strider's tower or hoarding ${RULES.winRes} of one resource. ` +
      `The winner takes the pot minus 5% for the tavern.</div>` +
      `<div class="tsstats">Games ${st.games} · Wins ${st.wins} · Losses ${st.losses} · Win rate ${winRate(st)}%</div>` +
      `<div class="tsstake">Stake: ${stakes.length ? stakes.map((s) => `<button class="tsbtn tsst" data-s="${s}">${s} gold</button>`).join('') : '<span class="red">You need at least 10 gold.</span>'}</div>` +
      `<div class="tsbtns"><button class="tsbtn" disabled title="Coming soon">Tavern Knives (soon)</button><button class="tsbtn tsleave">Not now</button></div>` +
      `<div class="tsmsg2 red">${esc(this.msg)}</div></div>`;
    this.drawCastles();
    this.box.querySelectorAll<HTMLElement>('.tsst').forEach((b) => b.addEventListener('click', () => { this.msg = ''; this.start(Number(b.dataset.s)); }));
    this.box.querySelector('.tsleave')?.addEventListener('click', () => this.close());
  }

  /** tło stołu, wieże (wysokość = punkty wieży) i mury przed nimi */
  private drawCastles() {
    const cv = this.box.querySelector<HTMLCanvasElement>('.tscv');
    if (!cv) return;
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    if (this.bg.complete && this.bg.naturalWidth) g.drawImage(this.bg, 0, 0);
    const a = this.anim, s = this.game?.sides;
    if (!s) return;
    // po uderzeniu wieże i mury rosną / maleją płynnie (ease-out 0,4 s)
    const k = a && a.hit ? easeOut(clamp01((a.t - (a.fx?.impact ?? 0)) / 0.4)) : 1;
    const v = (j: 0 | 1, f: 'tower' | 'wall') => (a ? a.before[j][f] + (a.after[j][f] - a.before[j][f]) * (a.hit ? k : 0) : s[j][f]);
    castle(g, CASTLE_X[0], BASE_Y, v(0, 'tower'), v(0, 'wall'), '#3c9646');
    castle(g, CASTLE_X[1], BASE_Y, v(1, 'tower'), v(1, 'wall'), '#9650be');
    if (a) this.drawFx(g, a);
  }
}

/** wieża z cegieł (wysokość ∝ punkty, do 50) i mur przed nią – port `castle()` z generatora paczki */
function castle(g: CanvasRenderingContext2D, cx: number, base: number, tower: number, wall: number, flag: string) {
  const th = Math.round(Math.min(RULES.winTower, Math.max(0, tower)) * 1.5), wh = Math.round(Math.min(40, Math.max(0, wall)) * 1.2);
  const R = (x0: number, y0: number, x1: number, y1: number, c: string) => { g.fillStyle = c; g.fillRect(x0, y0, x1 - x0, y1 - y0); };
  const x0 = cx - 13;
  if (th > 0) {
    for (let y = base - th; y < base; y++) for (let x = x0; x < x0 + 26; x++) {
      const brick = (y - base) % 6 === 0 || (x - x0 + (Math.floor((base - y) / 6) % 2 ? 6 : 0)) % 12 === 0;
      g.fillStyle = brick ? '#605c64' : x < x0 + 9 ? '#969298' : x < x0 + 20 ? '#807c84' : '#6c6870';
      g.fillRect(x, y, 1, 1);
    }
    for (let k = 0; k < 4; k++) R(x0 - 2 + k * 8, base - th - 5, x0 + 3 + k * 8, base - th, '#8c8890');
    R(x0 - 2, base - th - 1, x0 + 28, base - th + 1, '#605c64');
    if (th > 18) { R(cx - 3, base - th + 8, cx + 3, base - th + 16, '#281e1e'); R(cx - 2, base - th + 9, cx + 2, base - th + 15, '#ffc85a'); }
    R(cx, base - th - 18, cx + 1, base - th - 5, '#3c281a');
    R(cx + 1, base - th - 18, cx + 10, base - th - 12, flag);
  } else {
    for (let k = 0; k < 7; k++) R(cx - 14 + k * 4, base - 3 - (k % 3), cx - 11 + k * 4, base, '#807c84');   // gruzy
  }
  const wx0 = cx - 22;
  for (let y = base - wh; y < base; y++) for (let x = wx0; x < wx0 + 44; x++) {
    const brick = (y - base) % 5 === 0 || (x - wx0 + (Math.floor((base - y) / 5) % 2 ? 5 : 0)) % 10 === 0;
    g.fillStyle = brick ? '#6e5c48' : '#a88c68';
    g.fillRect(x, y, 1, 1);
  }
  if (wh > 0) for (let k = 0; k < 6; k++) R(wx0 + k * 8, base - wh - 3, wx0 + 5 + k * 8, base - wh, '#b0946e');
  R(wx0 - 4, base, wx0 + 48, base + 3, '#463c34');
}
