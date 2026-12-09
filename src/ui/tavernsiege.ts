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
  /** dla testów: AI gra natychmiast */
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
    void fetch(assetUrl('generated/tavern_siege/tavern_siege.json')).then((r) => r.json()).then((m: Meta) => { this.meta = m; if (this.open) this.render(); }).catch(() => undefined);
  }

  private fit() {
    const k = Math.max(1, Math.floor(Math.min(innerWidth / W, innerHeight / H)));
    this.box.style.zoom = String(k);
  }

  /** wyzwanie: wybór stawki (Tavern Knives – wkrótce) */
  challenge() {
    this.open = true; this.game = null; this.ended = false;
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
    if (!g || this.ended) return;
    if (g.turn === 1) {
      this.aiT += dt;
      if (this.aiT >= (this.fast ? 0 : AI_DELAY)) {
        this.aiT = 0;
        const m = aiMove(g, Math.random, STRIDER_LEVEL);
        play(g, m.index, m.discard);
        this.h.sfx(m.discard ? 'click' : 'hit');
        this.msg = g.last ? `Strider ${g.last.discarded ? 'discarded' : 'played'} ${CARDS[g.last.card].name}.` : '';
        this.afterMove();
      }
    } else {
      const s0 = Math.ceil(this.timer);
      this.timer -= dt;
      if (this.timer <= 0) {                                     // koniec czasu – odrzucenie pierwszej karty
        play(g, 0, true);
        this.msg = 'Time is up – a card was discarded.';
        this.afterMove();
      } else if (Math.ceil(this.timer) !== s0) this.renderTop();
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
    if (!g || this.ended || g.turn !== 0) return false;
    const id = g.sides[0].hand[i];
    if (!discard && id && !canPlay(g.sides[0], id)) { this.msg = `Not enough ${RES_NAME[CARDS[id].res].toLowerCase()}.`; this.render(); return false; }
    if (!play(g, i, discard)) return false;
    this.h.sfx(discard ? 'click' : 'hit');
    this.msg = discard ? `You discarded ${CARDS[id].name}.` : `You played ${CARDS[id].name}.` + (CARDS[id].again && g.winner == null ? ' Play again!' : '');
    this.afterMove();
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

  private cardHtml(id: string, opts: { i?: number; dim?: boolean; big?: boolean } = {}) {
    const c = CARDS[id], f = this.meta?.cards[c.id];
    const art = f ? `<div class="tsart" style="background-position:-${f[0]}px -${f[1]}px"></div>` : '<div class="tsart"></div>';
    return `<div class="tscard ${c.res}${opts.dim ? ' dim' : ''}"${opts.i != null ? ` data-i="${opts.i}"` : ''} title="${esc(c.name)}: ${esc(c.lines.join(', '))} (${c.cost} ${RES_NAME[c.res].toLowerCase()})">` +
      `<div class="tsname">${esc(c.name)}</div>${art}<div class="tstext">${c.lines.map(esc).join('<br>')}</div><div class="tscost">${this.ico(RES_ICON[c.res])}${c.cost}</div></div>`;
  }

  private resPanel(s: Side, x: number) {
    return `<div class="tspanel tsres" style="left:${x}px;top:30px">` +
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
    const [me, foe] = g.sides, pot = this.stake * 2;
    let html = `<canvas class="tscv" width="${W}" height="${H}"></canvas>` +
      `<div class="tspanel tsname1" style="left:4px;top:4px">${this.ico('person')}${esc(this.h.playerName)} · Lv ${this.h.level}</div>` +
      `<div class="tspanel tsname1" style="left:260px;top:4px">${this.ico('person')}Strider · Tavern player</div>` +
      `<div class="tspanel dark tspot">${this.ico('coin')}<span class="gold">POT ${pot.toLocaleString('en-US')}</span><div class="tsturn"></div></div>` +
      this.resPanel(me, 4) + this.resPanel(foe, 310);
    if (g.last) html += `<div class="tslast">${this.cardHtml(g.last.card, { dim: g.last.discarded })}${g.last.discarded ? '<div class="tsdisc">DISCARDED</div>' : ''}</div>`;
    html += `<div class="tsmsg">${esc(this.msg)}</div>`;
    html += `<div class="tshand">${me.hand.map((id, i) => this.cardHtml(id, { i, dim: !canPlay(me, id) || g.turn !== 0 || this.ended })).join('')}</div>`;
    html += `<div class="tshint">LMB – play · RMB – discard</div>`;
    if (!this.ended) html += `<button class="tsbtn tsgiveup">Surrender</button>`;
    if (this.ended) {
      const won = g.winner === 0;
      html += `<div class="tspanel tsend"><div class="tstitle ${won ? 'gold' : 'red'}">${won ? 'VICTORY!' : 'DEFEAT'}</div>` +
        `<div>${won ? `You win ${payout(this.stake).toLocaleString('en-US')} gold <small>(pot ${pot}, tavern takes 5%)</small>` : `Strider takes the pot of ${pot} gold.`}</div>` +
        `<div class="tsbtns"><button class="tsbtn tsagain">Play again</button><button class="tsbtn tsleave">Leave the table</button></div></div>`;
    }
    this.box.innerHTML = html;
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
    const bg = new Image();
    bg.src = assetUrl('generated/tavern_siege/table.png');
    const draw = () => {
      g.clearRect(0, 0, W, H);
      g.drawImage(bg, 0, 0);
      const s = this.game?.sides;
      if (s) { castle(g, 112, 126, s[0].tower, s[0].wall, '#3c9646'); castle(g, 288, 126, s[1].tower, s[1].wall, '#9650be'); }
    };
    if (bg.complete && bg.naturalWidth) draw(); else bg.onload = draw;
  }
}

/** wieża z cegieł (wysokość ∝ punkty, do 50) i mur przed nią – port `castle()` z generatora paczki */
function castle(g: CanvasRenderingContext2D, cx: number, base: number, tower: number, wall: number, flag: string) {
  const th = Math.round(Math.min(RULES.winTower, tower) * 1.5), wh = Math.round(Math.min(40, wall) * 1.2);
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
