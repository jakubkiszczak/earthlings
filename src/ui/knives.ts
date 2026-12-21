// Gry Stridera w karczmie: wybór gry (Tavern Siege – karty, Tavern Knives – noże) i okno rzucania nożami 1 na 1 o pulę
// złota (paczka 04_karczma_tavern_knives_noze, grafiki tools/forge_pack/minigame_art.py knives, napisy kodem).
// Rzut: mysz prowadzi kołyszący się celownik, klik zatrzymuje go, potem przytrzymaj i puść w zielonym polu siły.
import { BALANCE } from '../data/balance';
import { APPLE, KNIVES, ROUNDS, TARGET, aleMul, newKnives, nextRound, rivalAle, rivalThrow, roundOver, swayAmp, swayAt, throwKnife, total, turnOf, type KnivesGame, type Throw } from '../logic/knives';
import { payout, stakesFor } from '../logic/tavernsiege';
import { MiniWindow, mgImage, esc } from './miniwin';

export interface KnivesHost {
  playerName: string;
  level(): number;
  dex(): number;
  gold(): number;
  pay(n: number): boolean;
  win(n: number): void;
  result(won: boolean): void;
  /** dłoń w kolorze skóry rasy */
  hand(): 'orc' | 'light' | 'brown';
  /** wybrano karty */
  siege(): void;
  sound(kind: 'throw' | 'hit' | 'miss' | 'coin' | 'win' | 'lose'): void;
}
type Mode = 'choose' | 'stake' | 'ale' | 'aim' | 'power' | 'fly' | 'shown' | 'rival' | 'end';
const RIVAL = 'Strider', RIVAL_LEVEL = 4;
const FLY = 0.42, SHOW = 1.3;
const BAR = { x: 126, y: 208, w: 148 };

export class KnivesWindow extends MiniWindow {
  private mode: Mode = 'choose';
  private g: KnivesGame | null = null;
  private stake = 0;
  private t = 0;
  private cursor: [number, number] = [TARGET.x, TARGET.y];
  private aim: [number, number] = [TARGET.x, TARGET.y];
  private charge = -1;
  private flyT = 0;
  /** sekundy do automatycznego rzutu gracza */
  private left = 0;
  private shot: { aim: [number, number]; power: number; who: 0 | 1 } | null = null;
  private res: Throw | null = null;
  private wait = 0;
  private won = 0;
  private note = '';

  constructor(host: HTMLElement, private readonly h: KnivesHost) {
    super(host, 'mgknives');
    this.box.addEventListener('mousemove', (e) => { this.cursor = this.local(e); });
    this.box.addEventListener('mousedown', (e) => { if (e.button === 0 && !(e.target as HTMLElement).closest('button')) { this.cursor = this.local(e); this.press(); } });
    addEventListener('mouseup', () => { if (this.open) this.release(); });
  }

  /** wybór gry przy stole Stridera */
  challenge() { this.mode = 'choose'; this.g = null; this.note = ''; this.show(); this.render(); }

  protected key(e: KeyboardEvent, down: boolean) {
    if (e.key === 'Escape' && down && (this.mode === 'choose' || this.mode === 'stake' || this.mode === 'end')) { this.close(); return; }
    if (e.code !== 'Space' || e.repeat) return;
    e.preventDefault();
    if (down) this.press(); else this.release();
  }

  protected button(act: string, b: HTMLButtonElement) {
    const n = Number(b.dataset.n ?? 0);
    if (act === 'siege') { this.close(); this.h.siege(); }
    else if (act === 'knives' || act === 'again') { this.mode = 'stake'; this.note = ''; this.render(); }
    else if (act === 'leave') this.close();
    else if (act === 'stake') this.start(n);
    else if (act === 'ale') this.drink(n);
    else if (act === 'giveup' && this.g && this.mode !== 'end') { this.g.winner = 1; this.end(); }
  }

  start(stake: number) {
    if (!this.h.pay(stake)) { this.note = 'Not enough gold.'; this.render(); return; }
    this.h.sound('coin');
    this.stake = stake; this.g = newKnives(); this.res = null;
    this.mode = 'ale';
    this.render();
  }
  private drink(n: number) {
    if (!this.g || this.mode !== 'ale') return;
    this.g.ale = [Math.max(0, Math.min(3, n)), rivalAle(this.g, Math.random)];
    this.turn();
  }
  private turn() {
    const g = this.g!;
    this.res = null; this.charge = -1; this.left = BALANCE.knives.throwTime;
    if (turnOf(g) === 0) this.mode = 'aim'; else { this.mode = 'rival'; this.wait = 0.9; }
    this.render();
  }

  private amp() { return swayAmp(this.g!.ale[0], this.h.dex()); }
  /** celownik: mysz (w obrębie ściany) + kołysanie */
  private cross(): [number, number] {
    const [sx, sy] = swayAt(this.t, this.amp());
    return [Math.max(90, Math.min(350, this.cursor[0])) + sx, Math.max(34, Math.min(186, this.cursor[1])) + sy];
  }
  /** znacznik siły biegnie tam i z powrotem w cyklu BALANCE.knives.cycle */
  private power() { const c = BALANCE.knives.cycle, h = c / 2, k = this.charge % c; return k < h ? k / h : (c - k) / h; }

  private press() {
    if (this.mode === 'aim') { this.aim = this.cross(); this.mode = 'power'; this.charge = -1; this.render(); } else if (this.mode === 'power' && this.charge < 0) this.charge = 0;
  }
  private release() {
    if (this.mode !== 'power' || this.charge < 0) return;
    this.shoot(this.aim, this.power());
  }
  private shoot(aim: [number, number], power: number) {
    this.shot = { aim, power, who: turnOf(this.g!) };
    this.mode = 'fly'; this.flyT = 0; this.charge = -1;
    this.h.sound('throw');
    this.render();
  }
  private landed() {
    const g = this.g!;
    this.res = throwKnife(g, this.shot!.aim, this.shot!.power);
    this.h.sound(this.res.base ? 'hit' : 'miss');
    this.mode = 'shown'; this.wait = SHOW;
    this.render();
  }
  private after() {
    const g = this.g!;
    if (g.winner !== null) { this.end(); return; }
    if (roundOver(g)) {
      nextRound(g);
      if (g.winner !== null) { this.end(); return; }
      if (!g.playoff) { this.mode = 'ale'; this.res = null; this.render(); return; }
    }
    this.turn();
  }
  private end() {
    const won = this.g!.winner === 0;
    this.won = won ? payout(this.stake) : 0;
    if (won) this.h.win(this.won);
    this.h.result(won);
    this.h.sound(won ? 'win' : 'lose');
    this.mode = 'end';
    this.render();
  }

  state() { const g = this.g; return { open: this.open, mode: this.mode, round: g?.round ?? 0, thrown: g?.thrown ?? 0, turn: g ? turnOf(g) : 0, totals: g ? [total(g, 0), total(g, 1)] : [0, 0], playoff: !!g?.playoff, winner: g?.winner ?? null, won: this.won }; }
  /** testy: rzut gracza w punkt z siłą */
  /** testy: przewija czas gry o s sekund (pauzy po rzucie, lot noża, namysł rywala) niezależnie od liczby klatek */
  advance(s: number) { for (let k = 0; k < s / 0.05 && this.open; k++) this.tick(0.05); return this.mode; }
  cheatThrow(x: number, y: number, power = 0.7) { if (this.mode !== 'aim' && this.mode !== 'power') return false; this.shoot([x, y], power); return true; }

  protected tick(dt: number) {
    this.t += dt;
    if (this.mode === 'aim' || this.mode === 'power') {
      // czas na rzut: po throwTime nóż leci sam (siła z bieżącego znacznika, bez ładowania – za słabo)
      const sec = Math.ceil(this.left);
      if ((this.left -= dt) <= 0) { this.shoot(this.mode === 'aim' ? this.cross() : this.aim, this.charge >= 0 ? this.power() : 0); this.draw(); return; }
      if (Math.ceil(this.left) !== sec) this.render();
    }
    if (this.mode === 'power' && this.charge >= 0) this.charge += dt;
    else if (this.mode === 'rival' && (this.wait -= dt) <= 0) { const r = rivalThrow(this.g!, RIVAL_LEVEL, Math.random); this.shoot(r.aim, r.power); }
    else if (this.mode === 'fly' && (this.flyT += dt / FLY) >= 1) this.landed();
    else if (this.mode === 'shown' && (this.wait -= dt) <= 0) this.after();
    this.draw();
  }

  private img(name: string, x: number, y: number) { const i = mgImage(name); if (i.complete && i.naturalWidth) this.ctx.drawImage(i, Math.round(x), Math.round(y)); }
  private stuck(x: number, y: number, who: 0 | 1) {
    const left = x > TARGET.x, n = who ? 'rival' : 'you';                        // nóż pochylony do środka tarczy (dwa osobne rysunki)
    this.img(`knives_${n}_${left ? 'l' : 'r'}`, Math.round(x) - (left ? 8 : 2), Math.round(y) - 11);
  }

  private draw() {
    const c = this.ctx, g = this.g;
    this.img('knives_bg', 0, 0);
    if (!g || g.apple) {
      c.fillStyle = '#3c3840'; c.fillRect(APPLE.x - 4, APPLE.y - 22, 8, 2);
      c.fillStyle = '#6e5034'; c.fillRect(APPLE.x - 1, APPLE.y - 20, 2, 14);
      this.img('knives_apple', APPLE.x - 6, APPLE.y - 9);
    }
    if (!g || this.mode === 'end') { c.fillStyle = 'rgba(8,5,3,.55)'; c.fillRect(0, 0, 400, 225); return; }
    for (const k of g.knives) this.stuck(k.x, k.y, k.who);
    if (this.mode === 'aim' || this.mode === 'power') {
      const [x, y] = (this.mode === 'aim' ? this.cross() : this.aim).map(Math.round), col = this.mode === 'aim' ? '#faf6e8' : '#ffd048';
      if (this.mode === 'aim') {
        c.fillStyle = 'rgba(255,255,255,.4)';
        const bx = Math.max(90, Math.min(350, this.cursor[0])), by = Math.max(34, Math.min(186, this.cursor[1]));
        for (let i = 0; i < 48; i++) { const [sx, sy] = swayAt((i / 48) * ((2 * Math.PI) / 1.3), this.amp()); c.fillRect(Math.round(bx + sx), Math.round(by + sy), 1, 1); }
      }
      for (const [dx, dy, w, h] of [[-9, 0, 5, 1], [5, 0, 5, 1], [0, -9, 1, 5], [0, 5, 1, 5]]) { c.fillStyle = '#140c08'; c.fillRect(x + dx - 1, y + dy - 1, w + 2, h + 2); c.fillStyle = col; c.fillRect(x + dx, y + dy, w, h); }
      c.fillStyle = '#ce4034'; c.fillRect(x, y, 1, 1);
      this.img(`knives_hand_${this.h.hand()}`, 286, 148 - (this.mode === 'power' && this.charge >= 0 ? Math.round(this.power() * 12) : 0));
    }
    if (this.mode === 'power') {
      const p = this.charge >= 0 ? this.power() : 0, [lo, hi] = BALANCE.knives.green;
      c.fillStyle = '#1e120c'; c.fillRect(BAR.x - 1, BAR.y - 1, BAR.w + 2, 11);
      for (let i = 0; i < BAR.w; i++) { const t = i / BAR.w; c.fillStyle = t < lo ? '#be963c' : t <= hi ? '#60ba48' : '#ce4034'; c.fillRect(BAR.x + i, BAR.y, 1, 9); }
      const mx = BAR.x + Math.round(p * BAR.w);
      c.fillStyle = '#1e120c'; c.fillRect(mx - 2, BAR.y - 4, 5, 17); c.fillStyle = '#faf6e8'; c.fillRect(mx - 1, BAR.y - 3, 3, 15);
    }
    if (this.mode === 'fly' && this.shot) {
      // lot: nóż obraca się krokami co 45° i maleje skokowo (2× → 1×), bez wygładzania
      const t = Math.min(1, this.flyT), me = this.shot.who === 0, [ax, ay] = this.shot.aim, sx = me ? 290 : 110, sy = 190;
      const ty = ay + Math.max(0, BALANCE.knives.green[0] - this.shot.power) * BALANCE.knives.drop;
      const x = sx + (ax - sx) * t, y = sy + (ty - sy) * t - 26 * Math.sin(Math.PI * t), k = t < 0.4 ? 2 : 1;
      const im = mgImage(`knives_${me ? 'you' : 'rival'}_fly`);
      if (im.complete && im.naturalWidth) { c.save(); c.imageSmoothingEnabled = false; c.translate(Math.round(x), Math.round(y)); c.rotate(-Math.floor(t * 8) * Math.PI / 4); c.drawImage(im, -im.naturalWidth * k / 2, -im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k); c.restore(); }
    }
    if (this.mode === 'shown' && this.res) {
      const { x, y } = this.res, f = SHOW - this.wait;
      if (this.res.base && f < 0.3) for (let a = 0; a < 8; a++) { c.fillStyle = '#fff0c8'; const r = 8 + f * 26; c.fillRect(Math.round(x + r * Math.cos(a * Math.PI / 4)), Math.round(y + r * Math.sin(a * Math.PI / 4)), 2, 2); }
      if (!this.res.base) {                                                       // nóż odbity albo w ścianie – spada
        const yy = Math.min(190, y + f * f * 420);
        this.img(`knives_${this.shot!.who ? 'rival' : 'you'}_fly`, x - 21, yy);
      }
    }
    // piwo obu graczy
    this.panel(4, 58, 62, 34); this.panel(332, 58, 62, 34);
    for (let k = 0; k < 3; k++) { this.img(`knives_mug${k < g.ale[0] ? 1 : 0}`, 10 + k * 18, 74); this.img(`knives_mug${k < g.ale[1] ? 1 : 0}`, 338 + k * 18, 74); }
  }

  render() {
    const g = this.g, gold = this.h.gold();
    if (this.mode === 'choose') {
      this.ui.innerHTML = `<div class="mgp" style="left:90px;top:40px;width:212px;text-align:center"><div class="mgbig" style="position:static;color:#402a1a;text-shadow:none">STRIDER'S TABLE</div>`
        + `<div>Two games, one pot. What shall we play?</div></div>`
        + `<div class="mgcard" style="left:84px;top:84px;width:106px;height:58px"><div class="mgt">TAVERN SIEGE</div><div>A card duel: build your tower, break the rival's wall.</div></div>`
        + `<div class="mgcard" style="left:208px;top:84px;width:106px;height:58px"><div class="mgt">TAVERN KNIVES</div><div>Three rounds, three knives each. Steady hand wins.</div></div>`
        + `<button class="mgbtn" data-act="siege" style="left:112px;top:128px">PLAY CARDS</button><button class="mgbtn" data-act="knives" style="left:234px;top:128px">THROW KNIVES</button>`
        + `<button class="mgbtn alt" data-act="leave" style="left:184px;top:160px">LEAVE</button>`;
      return;
    }
    if (this.mode === 'stake') {
      const st = stakesFor(this.h.level(), gold);
      this.ui.innerHTML = `<div class="mgp" style="left:80px;top:26px;width:232px"><div class="mgbig" style="position:static;color:#402a1a;text-shadow:none">TAVERN KNIVES</div>`
        + `<div>3 rounds, 3 knives each. Rings: 10 / 25 / 50 / 100. The apple: +75. Knock out a rival's knife: +25.</div>`
        + `<div style="margin-top:2px">The mouse leads the swaying aim. Click to lock it, then HOLD and RELEASE in the green: too weak lands low, too strong bounces off.</div>`
        + `<div style="margin-top:2px">Ale before a round multiplies your points – and your sway. The winner takes the pot (the house keeps 5%).</div></div>`
        + `<div class="mgt mgwhite" style="left:84px;top:112px">YOUR GOLD: ${gold} – CHOOSE THE STAKE</div>`
        + `<div style="left:84px;top:126px;width:236px;display:flex;flex-wrap:wrap;gap:5px">${st.length ? st.map((s) => `<button class="mgbtn" data-act="stake" data-n="${s}">${s} gold</button>`).join('') : '<span class="mgwhite">You need at least 10 gold to play.</span>'}</div>`
        + (this.note ? `<div class="mgred mgt" style="left:84px;top:162px">${esc(this.note)}</div>` : '')
        + `<button class="mgbtn alt" data-act="leave" style="left:184px;top:180px">LEAVE</button>`;
      return;
    }
    if (!g) return;
    const pts = (w: 0 | 1) => g.scores[w].map((v, i) => `<span style="width:20px;text-align:center">${this.mode === 'end' || i < g.round || (i === g.round && (g.thrown > 0 || g.playoff)) ? v : '–'}</span>`).join('');
    const table = `<div style="display:flex"><span style="width:56px"></span>${[1, 2, 3].map((r) => `<span style="width:20px;text-align:center" class="${r - 1 === g.round ? 'mgred' : 'mgdim'}">${r}</span>`).join('')}<span style="width:28px;text-align:right">total</span></div>`
      + ([0, 1] as const).map((w) => `<div style="display:flex"><span style="width:56px;overflow:hidden;white-space:nowrap">${esc(w ? RIVAL : this.h.playerName)}</span>${pts(w)}<b style="width:28px;text-align:right">${total(g, w)}</b></div>`).join('');
    if (this.mode === 'end') {
      const won = g.winner === 0;
      this.ui.innerHTML = `<div class="mgp" style="left:110px;top:34px;width:172px"><div class="mgbig" style="position:static;text-shadow:none;color:${won ? '#286e28' : '#ce4034'}">${won ? 'YOU WIN!' : `${RIVAL.toUpperCase()} WINS`}</div>`
        + `${table}<div class="mgrow" style="margin-top:4px"><span>Your best throw</span><b>${g.best}</b><span></span></div>`
        + `<div class="mgp" style="position:static;margin-top:4px;background:${won ? '#ffd048' : '#ceb27e'}">${won ? `+${this.won} gold` : `You lost ${this.stake} gold`}</div></div>`
        + `<button class="mgbtn" data-act="again" style="left:132px;top:140px">REMATCH</button><button class="mgbtn alt" data-act="leave" style="left:224px;top:140px">LEAVE</button>`;
      return;
    }
    const me = turnOf(g) === 0, left = (w: 0 | 1) => (g.playoff ? 1 : KNIVES - Math.floor((g.thrown + (turnOf({ ...g, thrown: 0 }) === w ? 1 : 0)) / 2));
    const side = (w: 0 | 1, x: number) => `<div class="mgt" style="left:${x + 4}px;top:61px;width:54px"><span style="color:${w ? '#7a3a9a' : '#286e28'}">ALE ×${aleMul(g.ale[w])}</span></div><div class="mgp mgt" style="left:${x}px;top:96px;width:54px">KNIVES ${Math.max(0, left(w))}</div>`;
    let mid = '';
    if (this.mode === 'shown' && this.res) {
      const L = this.res, who = this.shot!.who;
      const head = L.kind === 'bounce' ? 'BOUNCED OFF!' : L.kind === 'miss' ? 'MISSED!' : L.kind === 'apple' ? 'THE APPLE!' : L.base === 100 ? 'BULLSEYE!' : `${L.base}`;
      mid = `<div class="mgp dark" style="left:132px;top:30px;width:130px;text-align:center"><div class="mgbig ${L.base ? 'mggold' : 'mgred'}" style="position:static">${head}</div>`
        + (L.pts ? `<div>${L.base} ×${aleMul(g.ale[who])}${L.split ? ` + ${BALANCE.knives.split} SPLIT` : ''} = ${L.pts}</div>` : '<div>0 points</div>') + '</div>';
    }
    const secs = ` (${Math.max(0, Math.ceil(this.left))} S)`;
    const hint = { aim: 'MOVE THE MOUSE TO AIM – CLICK TO LOCK' + secs, power: 'HOLD – RELEASE IN THE GREEN' + secs, rival: `${RIVAL.toUpperCase()} TAKES AIM…`, fly: '', shown: '', ale: '' }[this.mode as 'aim'] ?? '';
    this.ui.innerHTML = `<div class="mgp" style="left:4px;top:4px;width:150px">${table}</div>`
      + `<div class="mgp dark mgt" style="left:166px;top:4px;width:64px;text-align:center"><span class="mggold">POT ${this.stake * 2}</span></div>`
      + `<div class="mgp mgt" style="left:300px;top:4px;width:88px;text-align:center">${g.playoff ? 'PLAYOFF – ONE KNIFE' : `ROUND ${g.round + 1} OF ${ROUNDS}`}</div>`
      + side(0, 4) + side(1, 332)
      + `<div class="mgt mgwhite" style="left:${TARGET.x - 8}px;top:${TARGET.y - 58}px;width:16px;text-align:center">10</div><div class="mgt mgwhite" style="left:${TARGET.x - 8}px;top:${TARGET.y - 42}px;width:16px;text-align:center">25</div><div class="mgt mgwhite" style="left:${TARGET.x - 8}px;top:${TARGET.y - 25}px;width:16px;text-align:center">50</div>` + mid
      + (g.apple ? `<div class="mgt mggold" style="left:${APPLE.x - 10}px;top:${APPLE.y + 9}px;width:20px;text-align:center">+75</div>` : '')
      + (this.mode === 'power' ? `<div class="mgt mgwhite" style="left:${BAR.x - 30}px;top:${BAR.y}px">POWER</div>` : '')
      + (hint ? `<div class="mgt ${me ? 'mgwhite' : 'mggold'}" style="left:100px;top:192px;width:200px;text-align:center">${hint}</div>` : '')
      + `<div class="mgclick" style="left:0;top:22px;width:400px;height:203px"></div>`
      + (this.mode === 'ale' ? `<div class="mgp" style="left:112px;top:70px;width:170px;height:72px;text-align:center"><div class="mgt">ROUND ${g.round + 1} – ALE FIRST?</div><div>More ale: more points for every hit, but a much wider sway.</div></div>`
        + [0, 1, 2, 3].map((n) => `<button class="mgbtn${n ? '' : ' alt'}" data-act="ale" data-n="${n}" style="left:${118 + n * 41}px;top:108px;width:36px;padding:2px 0">${n ? `${n} mug${n > 1 ? 's' : ''}` : 'No ale'}<br>×${aleMul(n)}</button>`).join('') : '')
      + `<button class="mgbtn alt" data-act="giveup" style="left:4px;top:208px">GIVE UP</button>`;
  }
}
