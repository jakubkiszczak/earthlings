// Okno warsztatu oblężniczego w Stilden (paczka 02_minigra_warsztat_oblezniczy): wybór machiny i koszt, potem 3 etapy po 20 s:
// 1) rama – przeciągnij belki na obrysy, 2) zwijanie lin – SPACJA w rytm, napięcie w zielonym polu (za mocno – lina pęka),
// 3) próbny strzał – kąt strzałkami albo myszą, SPACJA: siła; liczy się najlepszy z 3 strzałów. Logika: src/logic/siegeworks.ts.
import { assetUrl } from '../assets';
import { BALANCE } from '../data/balance';
import { boatClassOf } from '../logic/shipyard';
import { MACHINES, MACHINES_SOON, SIEGE_CLASSES, SIEGE_STAGES, beamScore, shotRange, shotScore, siegeExp, siegeMissing, siegeScore, windTap, type SiegeRecipe, type SiegeStage } from '../logic/siegeworks';
import { MiniWindow, mgImage, esc } from './miniwin';

export interface SiegeworksHost {
  have(): { gold: number; mats: Record<string, number>; lvl: number };
  nameOf(mat: string): string;
  pay(r: SiegeRecipe): void;
  finish(r: SiegeRecipe, cls: number, score: number): string;
  sound(kind: 'good' | 'miss' | 'stage' | 'done' | 'shot'): void;
}

/** belka: obrys docelowy (środek, długość, kąt w stopniach) i miejsce na stosie */
interface Beam { tx: number; ty: number; len: number; deg: number; sx: number; sy: number }
const BEAMS: Beam[] = [
  { tx: 118, ty: 138, len: 118, deg: -20, sx: 326, sy: 84 },
  { tx: 164, ty: 160, len: 118, deg: -20, sx: 326, sy: 100 },
  { tx: 92, ty: 168, len: 56, deg: 26, sx: 300, sy: 118 },
  { tx: 142, ty: 149, len: 56, deg: 26, sx: 352, sy: 132 },
  { tx: 190, ty: 130, len: 56, deg: 26, sx: 300, sy: 146 },
];
let balloonImgs: HTMLImageElement[] | null = null;
const BALLOON = () => (balloonImgs ??= ['mob_balon_SE', 'mob_balon_SE_przod'].map((n) => { const i = new Image(); i.src = assetUrl(`art/siege/${n}.png`); return i; }));
const TURNS = 12, SHOTS = 3;
const GROUND = 188, MUZZLE: [number, number] = [84, 150];

export class WorkshopWindow extends MiniWindow {
  private mode: 'select' | 'stage' | 'result' = 'select';
  private recipe: SiegeRecipe = MACHINES[0];
  private si = 0;
  private time = 0;
  private scores: Record<SiegeStage, number> = { frame: 0, torsion: 0, shot: 0 };
  private tries: number[] = [];
  private msg = ''; private msgT = 0;
  private cursor: [number, number] = [0, 0];
  // rama
  private placed: boolean[] = []; private drag = -1; private grab: [number, number] = [0, 0]; private misses = 0;
  // liny
  private tension = 0;
  // strzał
  private angle = 45; private charge = -1; private aimKey = 0;
  private goal = 250;
  private flight: { t: number; x1: number; power: number; angle: number } | null = null;
  private marks: number[] = [];
  private result = '';
  private cls = 0;

  constructor(host: HTMLElement, private readonly h: SiegeworksHost) {
    super(host, 'mgsiege');
    this.box.addEventListener('mousedown', (e) => { if (e.button === 0) { this.cursor = this.local(e); this.press(); } });
    this.box.addEventListener('mousemove', (e) => {
      this.cursor = this.local(e);
      if (this.mode === 'stage' && this.stage.id === 'shot' && this.charge < 0 && !this.flight) this.aimAt(...this.cursor);
    });
    addEventListener('mouseup', () => { if (this.open) this.releaseMouse(); });
  }

  openWorkshop() { this.mode = 'select'; this.show(); this.render(); }
  private get stage() { return SIEGE_STAGES[this.si]; }

  protected key(e: KeyboardEvent, down: boolean) {
    if (e.key === 'Escape' && down) { if (this.mode !== 'stage') this.close(); return; }
    if (this.mode !== 'stage') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (this.stage.id === 'torsion' && down) this.wind();
      if (this.stage.id === 'shot') { if (down) this.startCharge(); else this.fire(); }
    }
    if (this.stage.id === 'shot' && /^(ArrowUp|ArrowDown|KeyW|KeyS)$/.test(e.code)) { e.preventDefault(); this.aimKey = down ? (/Up|W$/.test(e.code) ? 1 : -1) : 0; }
  }

  protected button(act: string) {
    const pick = act.startsWith('pick:') && this.mode === 'select' ? MACHINES.find((m) => m.id === act.slice(5)) : undefined;
    if (pick) { this.recipe = pick; this.render(); return; }
    if (act === 'leave' || act === 'take') this.close();
    else if (act === 'build') {
      if (siegeMissing(this.recipe, this.h.have(), (m) => this.h.nameOf(m)).length) return;
      this.h.pay(this.recipe);
      this.scores = { frame: 0, torsion: 0, shot: 0 };
      this.si = -1; this.mode = 'stage';
      this.next();
    }
  }

  private next() {
    if (this.si >= 0) this.scores[this.stage.id] = this.stageScore();
    this.si++;
    if (this.si >= SIEGE_STAGES.length) { this.finish(); return; }
    this.time = this.stage.time;
    this.tries = [];
    this.msgT = 0;
    this.placed = BEAMS.map(() => false); this.drag = -1; this.misses = 0;
    this.tension = 0;
    this.angle = 45; this.charge = -1; this.aimKey = 0; this.flight = null; this.marks = [];
    this.goal = 190 + Math.round(Math.random() * 130);
    if (this.si > 0) this.h.sound('stage');
    this.render();
  }

  private stageScore(): number {
    const sum = this.tries.reduce((s, x) => s + x, 0);
    return this.stage.id === 'shot' ? Math.max(0, ...this.tries) : Math.round(sum / (this.stage.id === 'frame' ? BEAMS.length : TURNS));
  }

  private finish() {
    const sc = siegeScore(this.scores);
    this.cls = boatClassOf(sc);
    this.result = this.h.finish(this.recipe, this.cls, sc);
    this.h.sound('done');
    this.mode = 'result';
    this.render();
  }

  private say(t: string) { this.msg = t; this.msgT = 0.8; this.render(); }
  private add(v: number, text = v >= 95 ? 'PERFECT!' : v >= 60 ? 'GOOD' : 'MISS') {
    this.tries.push(v);
    this.h.sound(v >= 60 ? 'good' : 'miss');
    this.say(text);
  }

  // ------------------------------------------------------------------ etap 1: rama
  private press() {
    if (this.mode !== 'stage') return;
    if (this.stage.id === 'frame') {
      const [x, y] = this.cursor;
      let best = -1, bd = 9;
      BEAMS.forEach((b, i) => {
        if (this.placed[i]) return;
        const a = (b.deg * Math.PI) / 180, dx = x - b.sx, dy = y - b.sy;
        const l = dx * Math.cos(a) + dy * Math.sin(a), q = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
        if (Math.abs(l) < b.len / 2 + 3 && q < bd) { bd = q; best = i; }
      });
      if (best >= 0) { this.drag = best; this.grab = [x - BEAMS[best].sx, y - BEAMS[best].sy]; }
    } else if (this.stage.id === 'torsion') this.wind();
    else this.startCharge();
  }
  private releaseMouse() {
    if (this.mode !== 'stage') return;
    if (this.stage.id === 'shot') { this.fire(); return; }
    if (this.stage.id !== 'frame' || this.drag < 0) return;
    this.drop(this.drag, this.cursor[0] - this.grab[0], this.cursor[1] - this.grab[1]);
  }
  /** belki tej samej długości są wymienne – liczy się najbliższy wolny obrys */
  private drop(i: number, x: number, y: number) {
    this.drag = -1;
    const b = BEAMS[i];
    let slot = -1, d = Infinity;
    BEAMS.forEach((q, k) => { const e = Math.hypot(q.tx - x, q.ty - y); if (!this.placed[k] && q.len === b.len && e < d) { d = e; slot = k; } });
    const v = beamScore(d, this.misses);
    if (v === null) { this.misses++; this.h.sound('miss'); this.say('NOT THERE'); return; }
    // obrys zajęty przez belkę z innego miejsca stosu: zamiana numerów, żeby ze stosu zniknęła ta podniesiona
    if (slot !== i) { const s = [BEAMS[i].sx, BEAMS[i].sy]; [BEAMS[i].sx, BEAMS[i].sy] = [BEAMS[slot].sx, BEAMS[slot].sy]; [BEAMS[slot].sx, BEAMS[slot].sy] = s as [number, number]; }
    this.placed[slot] = true; this.misses = 0;
    this.add(v);
    if (this.placed.every(Boolean)) this.next();
  }

  // ------------------------------------------------------------------ etap 2: liny
  private wind() {
    const r = windTap(this.tension);
    this.tension = r.t;
    if (r.score === null) { this.h.sound('good'); this.render(); return; }
    this.add(r.score, r.snap ? 'SNAP!' : r.score === 100 ? 'IN THE GREEN!' : 'TOO LOOSE');
    if (this.tries.length >= TURNS) this.next();
  }

  // ------------------------------------------------------------------ etap 3: próbny strzał
  private aimAt(x: number, y: number) {
    const a = (Math.atan2(MUZZLE[1] - y, Math.max(1, x - MUZZLE[0])) * 180) / Math.PI;
    this.angle = Math.max(20, Math.min(75, Math.round(a)));
  }
  private startCharge() { if (!this.flight && this.charge < 0) this.charge = 0; }
  private power() { const k = this.charge % 2.4; return k < 1.2 ? k / 1.2 : (2.4 - k) / 1.2; }
  private fire() {
    if (this.charge < 0 || this.flight) return;
    const p = this.power();
    this.charge = -1;
    this.flight = { t: 0, x1: MUZZLE[0] + shotRange(this.angle, p), power: p, angle: this.angle };
    this.h.sound('shot');
  }
  private land() {
    const f = this.flight!;
    this.flight = null;
    this.marks.push(f.x1);
    const off = f.x1 - this.goal, v = shotScore(off);
    this.add(v, v >= 95 ? 'DIRECT HIT!' : v >= 60 ? 'CLOSE!' : off < 0 ? 'TOO SHORT' : 'TOO FAR');
    if (this.tries.length >= SHOTS || v >= 95) this.next();
  }

  state() { return { mode: this.mode, stage: this.mode === 'stage' ? this.stage.id : null, tries: this.tries.length, cls: this.cls, scores: { ...this.scores } }; }
  /** testy: zalicza bieżący etap z wynikiem v */
  cheatStage(v: number) {
    if (this.mode !== 'stage') return;
    this.tries = Array.from({ length: this.stage.id === 'frame' ? BEAMS.length : this.stage.id === 'torsion' ? TURNS : SHOTS }, () => v);
    this.next();
  }

  protected tick(dt: number) {
    if (this.msgT > 0 && (this.msgT = Math.max(0, this.msgT - dt)) === 0) this.render();
    if (this.mode === 'stage') {
      if (!this.flight) this.time -= dt;
      this.tension = Math.max(0, this.tension - BALANCE.siegeworks.decay * dt);
      if (this.charge >= 0) this.charge += dt;
      if (this.aimKey && this.charge < 0) this.angle = Math.max(20, Math.min(75, this.angle + this.aimKey * 40 * dt));
      if (this.flight && (this.flight.t += dt / 1.1) >= 1) { this.land(); if (this.mode !== 'stage') return; }
      if (this.time <= 0) { this.next(); if (this.mode !== 'stage') return; }
    }
    this.draw();
    const el = this.ui.querySelector<HTMLElement>('.mgtime');
    if (el) el.textContent = `0:${String(Math.max(0, Math.ceil(this.time))).padStart(2, '0')}`;
  }

  private img(name: string, x: number, y: number) { const i = mgImage(name); if (i.complete && i.naturalWidth) this.ctx.drawImage(i, Math.round(x), Math.round(y)); }
  /** balon w oknie: klatka 8 (na ziemi) z arkusza gry, tył i przód kosza */
  private balloon(cx: number, y: number) {
    for (const im of BALLOON()) if (im.complete && im.naturalWidth) this.ctx.drawImage(im, 8 * 352, 0, 352, 424, Math.round(cx - 176), y - 386, 352, 424);
  }
  private foot(name: string, cx: number, y: number) { const i = mgImage(name); this.img(name, cx - i.naturalWidth / 2, y - i.naturalHeight); }

  /** belka pikselami (bez wygładzania): pasy drewna wzdłuż, ciemny kontur; ghost – sam przerywany obrys */
  private beam(cx: number, cy: number, len: number, deg: number, ghost = false) {
    const c = this.ctx, a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), R = len / 2;
    const ext = Math.ceil(R + 6);
    for (let y = -ext; y <= ext; y++) for (let x = -ext; x <= ext; x++) {
      const l = x * ca + y * sa, q = -x * sa + y * ca;
      if (Math.abs(l) > R || Math.abs(q) > 4.5) continue;
      const edge = Math.abs(l) > R - 1.2 || Math.abs(q) > 3.4;
      if (ghost) { if (!edge || Math.floor((l + R) / 4) % 2) continue; c.fillStyle = '#ffd048'; }
      else c.fillStyle = edge ? '#2a180e' : q < -1.4 ? '#d8a468' : q > 1.6 ? '#8a5a30' : Math.floor(l * 0.23 + q * 2.1) % 5 === 0 ? '#a06c3c' : '#b8824a';
      c.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
    }
    if (!ghost) for (const s of [-1, 1]) { c.fillStyle = '#4a4a56'; c.fillRect(Math.round(cx + s * (R - 7) * ca), Math.round(cy + s * (R - 7) * sa), 2, 2); }
  }

  private draw() {
    const c = this.ctx, st = this.mode === 'stage' ? this.stage.id : this.mode;
    this.img(st === 'shot' ? 'siege_field' : 'siege_bg', 0, 0);
    if (st === 'select') { this.recipe.id === 'balloon' ? this.balloon(178, 204) : this.foot('catapult_cocked', 178, 196); return; }
    if (st === 'result' && this.recipe.id === 'balloon') { this.balloon(318, 204); return; }
    if (st === 'result') { this.foot('catapult_cocked', 310, 190); return; }
    if (st === 'frame') {
      BEAMS.forEach((b, i) => { if (!this.placed[i]) this.beam(b.tx, b.ty, b.len, b.deg, true); });
      BEAMS.forEach((b, i) => { if (this.placed[i]) this.beam(b.tx, b.ty, b.len, b.deg); });
      BEAMS.forEach((b, i) => { if (!this.placed[i] && i !== this.drag) this.beam(b.sx, b.sy, b.len, b.deg); });
      if (this.drag >= 0) this.beam(this.cursor[0] - this.grab[0], this.cursor[1] - this.grab[1], BEAMS[this.drag].len, BEAMS[this.drag].deg);
    } else if (st === 'torsion') {
      this.foot('catapult_cocked', 150, 196);
      this.panel(300, 48, 92, 146);
      const x = 338, y0 = 68, y1 = 170, G = BALANCE.siegeworks;
      c.fillStyle = '#281810'; c.fillRect(x - 1, y0 - 1, 18, y1 - y0 + 2);
      for (let y = y0; y < y1; y++) { const t = (y1 - y) / (y1 - y0); c.fillStyle = t > G.green[1] ? '#964634' : t >= G.green[0] ? '#60ba48' : t >= G.yellow ? '#dcbe46' : '#5a4638'; c.fillRect(x, y, 16, 1); }
      const yy = Math.round(y1 - this.tension * (y1 - y0));
      c.fillStyle = '#faf6e8'; c.fillRect(x - 5, yy - 1, 26, 3); c.fillStyle = '#281810'; c.fillRect(x - 5, yy, 26, 1);
      this.panel(4, 30, 122, 30);
      for (let k = 0; k < TURNS; k++) { const v = this.tries[k]; c.fillStyle = '#281810'; c.fillRect(10 + k * 9, 46, 8, 7); c.fillStyle = v === undefined ? '#6e5a46' : v === 100 ? '#60ba48' : v ? '#dcbe46' : '#964634'; c.fillRect(11 + k * 9, 47, 6, 5); }
    } else if (st === 'shot') {
      // cel: drewniana tarcza na stojaku, znaczniki poprzednich strzałów
      const gx = this.goal;
      c.fillStyle = '#4a2e1a'; c.fillRect(gx - 8, GROUND - 4, 2, 6); c.fillRect(gx + 6, GROUND - 4, 2, 6);
      for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) { const d = Math.hypot(x, y); if (d > 11) continue; c.fillStyle = d > 10 ? '#2a180e' : d > 7 ? '#d8b276' : d > 3.5 ? '#c44230' : '#f0d8a0'; c.fillRect(gx + x, GROUND - 13 + y, 1, 1); }
      for (const m of this.marks) { c.fillStyle = '#4a3420'; c.fillRect(Math.round(m) - 3, GROUND + 1, 7, 2); c.fillStyle = '#8a8a94'; c.fillRect(Math.round(m) - 1, GROUND - 2, 4, 3); }
      this.foot(this.flight ? 'catapult_small_fired' : 'catapult_small', 64, 200);
      // celownik: kropki w kierunku strzału
      const a = (this.angle * Math.PI) / 180;
      if (!this.flight) for (let k = 2; k < 9; k++) { c.fillStyle = k % 2 ? '#faf6e8' : '#281810'; c.fillRect(Math.round(MUZZLE[0] + Math.cos(a) * k * 6), Math.round(MUZZLE[1] - Math.sin(a) * k * 6), 2, 2); }
      if (this.flight) {
        const f = this.flight, t = Math.min(1, f.t), R = f.x1 - MUZZLE[0], top = R * Math.tan((f.angle * Math.PI) / 180) / 4;
        const x = MUZZLE[0] + R * t, y = MUZZLE[1] + (GROUND - MUZZLE[1]) * t - 4 * top * t * (1 - t);
        c.fillStyle = '#2a2a32'; c.fillRect(Math.round(x) - 3, Math.round(y) - 3, 7, 7); c.fillStyle = '#9a9aa6'; c.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4); c.fillStyle = '#c8c8d2'; c.fillRect(Math.round(x) - 2, Math.round(y) - 2, 2, 2);
      }
      this.panel(4, 30, 122, 42);
      this.bar(44, 48, 76, 6, this.charge >= 0 ? this.power() : 0, '#e0a040');
    }
  }

  render() {
    if (this.mode === 'select') {
      const have = this.h.have(), r = this.recipe;
      const miss = siegeMissing(r, have, (m) => this.h.nameOf(m));
      const row = (name: string, need: number, has: number) => `<div class="mgrow"><span>${esc(name)}</span><b class="${has >= need ? 'mggreen' : 'mgred'}">${has}</b><span>/ ${need}</span></div>`;
      this.ui.innerHTML = `<div class="mgp mgt" style="left:4px;top:4px;width:210px">SIEGE WORKSHOP – CHOOSE A MACHINE</div>`
        + `<div style="left:4px;top:30px;display:flex;flex-direction:column;gap:4px">${MACHINES.map((b) => `<div class="mgcard${b === r ? ' on' : ''}" data-act="pick:${b.id}" style="width:84px;cursor:pointer"><div class="mgt">${esc(b.name)}</div><div class="mgdim">Siegecraft ${b.lvl}</div></div>`).join('')}`
        + `${MACHINES_SOON.map((n) => `<div class="mgcard" style="width:84px;opacity:.75"><div class="mgt">${n}</div><div class="mgdim">coming soon</div></div>`).join('')}</div>`
        + `<div class="mgp" style="left:250px;top:30px;width:138px"><div class="mgt">${esc(r.name.toUpperCase())} – YOU NEED</div>`
        + row('Gold', r.gold, have.gold) + Object.entries(r.mats).map(([m, n]) => row(this.h.nameOf(m), n, have.mats[m] ?? 0)).join('')
        + row('Siegecraft level', r.lvl, have.lvl)
        + `<div class="mgdim" style="margin-top:3px">~60 s, 3 stages. The build always succeeds – your skill decides how ${r.id === 'balloon' ? 'fast the balloon flies' : 'sturdy the machine is'}. Reward: ${r.exp} exp.</div>`
        + `<div class="${miss.length ? 'mgred' : 'mggreen'}" style="margin-top:2px">${miss.length ? `Missing: ${esc(miss.join(', '))}` : 'Everything is ready.'}</div></div>`
        + `<button class="mgbtn" data-act="build" style="left:250px;top:204px"${miss.length ? ' disabled' : ''}>PAY AND BUILD</button>`
        + `<button class="mgbtn alt" data-act="leave" style="left:354px;top:204px">LEAVE</button>`;
      return;
    }
    if (this.mode === 'stage') {
      const s = this.stage, n = this.tries.length;
      const hint = { frame: 'DRAG THE BEAMS ONTO THE GOLDEN OUTLINES', torsion: 'TAP [SPACE] IN RHYTHM – KEEP THE TENSION IN THE GREEN', shot: 'AIM WITH THE MOUSE OR [↑][↓], HOLD [SPACE] FOR POWER, RELEASE TO FIRE' }[s.id];
      this.ui.innerHTML = `<div class="mgp mgt" style="left:4px;top:4px;width:210px">STAGE ${this.si + 1}: ${s.name.toUpperCase()}</div>`
        + `<div class="mgp mgt" style="left:330px;top:4px;width:58px;text-align:center">⏱ <span class="mgtime">0:${String(Math.max(0, Math.ceil(this.time))).padStart(2, '0')}</span></div>`
        + (s.id === 'frame' ? `<div class="mgp mgt" style="left:4px;top:30px">BEAMS ${n}/${BEAMS.length}</div>` : '')
        + (s.id === 'torsion' ? `<div class="mgt" style="left:10px;top:34px">TURNS ${n}/${TURNS}</div><div class="mgt" style="left:300px;top:53px;width:92px;text-align:center">TENSION</div><div class="mgt mgred" style="left:308px;top:70px">SNAP</div>` : '')
        + (s.id === 'shot' ? `<div class="mgt" style="left:10px;top:34px">SHOT ${Math.min(SHOTS, n + 1)}/${SHOTS} – THE BEST ONE COUNTS</div><div class="mgt" style="left:10px;top:47px">POWER</div><div style="left:10px;top:60px">Best so far: ${n ? Math.max(...this.tries) : 0}%</div>` : '')
        + (this.msgT > 0 ? `<div class="mgbig ${/MISS|SNAP|NOT|TOO/.test(this.msg) ? 'mgred' : /PERFECT|DIRECT|GREEN/.test(this.msg) ? 'mggold' : 'mgwhite'}" style="left:130px;top:40px;width:140px">${this.msg}</div>` : '')
        + `<div class="mgp dark mgt" style="left:6px;top:208px;width:388px;box-sizing:border-box;text-align:center">${hint}</div>`
        + `<div class="mgclick" style="left:0;top:22px;width:400px;height:184px"></div>`;
      return;
    }
    const sc = siegeScore(this.scores), k = this.cls, B = SIEGE_CLASSES[k];
    this.ui.innerHTML = `<div class="mgp" style="left:12px;top:12px;width:210px">`
      + `<div class="mgbig ${k === 3 ? 'mggold' : ''}" style="position:static;${k === 3 ? '' : 'color:#402a1a;text-shadow:none'}">${esc(B.name.toUpperCase())} ${esc(this.recipe.name.toUpperCase())}!</div>`
      + `<div class="mgbig" style="position:static;color:#402a1a;text-shadow:none">SCORE ${sc}%</div>`
      + SIEGE_STAGES.map((s) => `<div class="mgrow"><span>${s.name} (${Math.round(s.weight * 100)}%)</span><b>${this.scores[s.id]}%</b><span></span></div>`).join('')
      + (this.recipe.id === 'balloon' ? `<div class="mgrow"><span>Flight speed</span><b>+${Math.round((BALANCE.balloon.speed[k] - 1) * 100)}%</b><span></span></div>` : `<div class="mgrow"><span>Durability</span><b>${Math.round(B.durability * 100)}%</b><span></span></div>`)
      + `<div class="mgp" style="position:static;margin-top:4px;background:#ffd048">${esc(this.result)}</div>`
      + `<div class="mgdim" style="margin-top:3px">Flimsy 0–49% · Solid 50–74% · Sturdy 75–89% · Masterwork 90–100% (extra exp: ${siegeExp(this.recipe, 3)})</div></div>`
      + `<button class="mgbtn" data-act="take" style="left:286px;top:204px">TAKE THE ${esc(this.recipe.id.toUpperCase())}</button>`;
  }
}
