// Okno stoczni w porcie (szkutnictwo, paczka 01_minigra_budowa_lodzi): karta łodzi, panel „potrzeba / masz”, PAY AND BUILD,
// potem 4 etapy (~60 s): 1) wręgi – przytrzymaj SPACJĘ, puść na zielonym (6 wręg), 2) poszycie – LPM w rytm, gdy młotek
// jest na złotym polu (8 desek × 3 gwoździe, seria przyspiesza), 3) smołowanie – przytrzymaj LPM i prowadź pędzel wzdłuż
// szwu (4 szwy), 4) wodowanie – klikaj przecieki (10; reakcja < 0,8 s = 100%). Wynik: średnia ważona etapów → klasa łodzi.
// Budowa zawsze się udaje; logika i koszty: src/logic/shipyard.ts.
import { BOATS, BOAT_CLASSES, STAGES, boatClassOf, buildExp, buildScore, missing, type BoatRecipe, type StageId } from '../logic/shipyard';
import { MiniWindow, mgImage, esc } from './miniwin';

export interface ShipHost {
  have(): { gold: number; mats: Record<string, number>; lvl: number };
  nameOf(mat: string): string;
  /** zapłata (przed minigierką) */
  pay(r: BoatRecipe): void;
  /** gotowa łódź: zwój do plecaka, PD – zwraca opis */
  finish(r: BoatRecipe, cls: number, score: number): string;
  sound(kind: 'good' | 'miss' | 'stage' | 'done'): void;
}

interface Leak { x: number; y: number; t: number; done: boolean }
const RIBS = 6, NAILS = 24, SEAMS = 4, LEAKS = 10;
const TRACK = [70, 330], ZONES = [110, 190, 270];

export class ShipyardWindow extends MiniWindow {
  private mode: 'select' | 'stage' | 'result' = 'select';
  private recipe: BoatRecipe = BOATS[0];
  private si = 0;
  private time = 0;
  private scores: Record<StageId, number> = { ribs: 0, planking: 0, tarring: 0, launch: 0 };
  /** wyniki pojedynczych prób bieżącego etapu (0–100) */
  private tries: number[] = [];
  // wręgi
  private bend = -1;
  // poszycie
  private mx = TRACK[0]; private mdir = 1; private combo = 0;
  // smołowanie
  private seam: [number, number][] = []; private brush = 0; private off = 0; private down = false; private cursor: [number, number] = [0, 0];
  // wodowanie
  private leaks: Leak[] = []; private leakT = 0;
  private msg = ''; private msgT = 0;
  private result = '';
  private cls = 0;

  constructor(host: HTMLElement, private readonly h: ShipHost) {
    super(host, 'mgship');
    this.box.addEventListener('mousedown', (e) => { if (e.button === 0) { this.down = true; this.cursor = this.local(e); this.click(); } });
    addEventListener('mouseup', () => { this.down = false; });
    this.box.addEventListener('mousemove', (e) => { this.cursor = this.local(e); });
  }

  openYard() { this.mode = 'select'; this.show(); this.render(); }

  private get stage() { return STAGES[this.si]; }

  protected key(e: KeyboardEvent, down: boolean) {
    if (e.key === 'Escape' && down) { if (this.mode !== 'stage') this.close(); return; }
    if (this.mode !== 'stage' || this.stage.id !== 'ribs' || e.code !== 'Space') return;
    e.preventDefault();
    if (down && this.bend < 0 && !e.repeat) this.bend = 0;
    else if (!down && this.bend >= 0) this.releaseRib();
  }

  protected button(act: string) {
    if (act === 'leave') this.close();
    else if (act === 'build') {
      if (missing(this.recipe, this.h.have(), (m) => this.h.nameOf(m)).length) return;
      this.h.pay(this.recipe);
      this.scores = { ribs: 0, planking: 0, tarring: 0, launch: 0 };
      this.si = -1;
      this.mode = 'stage';
      this.next();
    } else if (act === 'take') this.close();
  }

  /** następny etap (albo wynik) */
  private next() {
    if (this.si >= 0) this.scores[this.stage.id] = this.stageScore();
    this.si++;
    if (this.si >= STAGES.length) { this.finish(); return; }
    this.time = this.stage.time;
    this.tries = [];
    this.bend = -1; this.mx = TRACK[0]; this.mdir = 1; this.combo = 0;
    this.brush = 0; this.off = 0; this.seam = this.makeSeam(0);
    this.leaks = []; this.leakT = 0.6;
    if (this.si > 0) this.h.sound('stage');
    this.render();
  }

  private stageScore(): number {
    const n = { ribs: RIBS, planking: NAILS, tarring: SEAMS, launch: LEAKS }[this.stage.id];
    return Math.round(this.tries.reduce((s, x) => s + x, 0) / n);
  }

  private finish() {
    const sc = buildScore(this.scores);
    this.cls = boatClassOf(sc);
    this.result = this.h.finish(this.recipe, this.cls, sc);
    this.h.sound('done');
    this.mode = 'result';
    this.render();
  }

  private say(t: string) { this.msg = t; this.msgT = 0.8; this.render(); }
  private score(v: number) {
    this.tries.push(v);
    this.say(v >= 100 ? 'PERFECT!' : v >= 60 ? 'GOOD' : 'MISS');
    this.h.sound(v >= 60 ? 'good' : 'miss');
  }

  // ------------------------------------------------------------------ etap 1: wręgi (wskazówka na półokręgu 180° → 360°)
  private needle() { const k = this.bend % 2.4; return 180 + (k < 1.2 ? k : 2.4 - k) / 1.2 * 180; }
  private ribZone(a: number) { return Math.abs(a - 300) <= 11 ? 100 : Math.abs(a - 300) <= 28 ? 60 : 0; }
  private releaseRib() {
    this.score(this.ribZone(this.needle()));
    this.bend = -1;
    if (this.tries.length >= RIBS) this.next();
  }

  // ------------------------------------------------------------------ etap 2: poszycie (młotek przesuwa się po torze)
  private nailZone() {
    const d = Math.min(...ZONES.map((z) => Math.abs(this.mx - z)));
    return d <= 4 ? 100 : d <= 9 ? 60 : 0;
  }

  // ------------------------------------------------------------------ etap 3: smołowanie (szew – łamana po kadłubie)
  private makeSeam(k: number): [number, number][] {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, x = 110 + t * 120;                                        // wzdłuż burty kadłuba (boat_hull przy 50, 68)
      pts.push([x, 133 + k * 5 - t * 8 + Math.sin(t * Math.PI) * 3]);
    }
    return pts;
  }

  /** klik / przytrzymanie LPM */
  private click() {
    if (this.mode !== 'stage') return;
    const id = this.stage.id;
    if (id === 'planking') {
      const v = this.nailZone();
      this.combo = v >= 60 ? this.combo + 1 : 0;
      this.score(v);
      if (this.tries.length >= NAILS) this.next();
    } else if (id === 'launch') {
      const [x, y] = this.cursor;
      const l = this.leaks.find((q) => !q.done && Math.hypot(q.x - x, q.y - y) < 9);
      if (!l) return;
      l.done = true;
      this.score(l.t <= 0.8 ? 100 : Math.max(0, Math.round(100 - (l.t - 0.8) / 1.7 * 100)));
      if (this.tries.length >= LEAKS) this.next();
    }
  }

  /** stan do testów i hak „perfekcyjnej” gry */
  state() { return { mode: this.mode, stage: this.mode === 'stage' ? this.stage.id : null, tries: this.tries.length, cls: this.cls, scores: { ...this.scores } }; }
  /** testy: zalicza bieżący etap z wynikiem v */
  cheatStage(v: number) {
    if (this.mode !== 'stage') return;
    const n = { ribs: RIBS, planking: NAILS, tarring: SEAMS, launch: LEAKS }[this.stage.id];
    while (this.tries.length < n) this.tries.push(v);
    this.next();
  }

  protected tick(dt: number) {
    if (this.msgT > 0 && (this.msgT = Math.max(0, this.msgT - dt)) === 0) this.render();
    if (this.mode === 'stage') {
      this.time -= dt;
      const id = this.stage.id;
      if (id === 'ribs' && this.bend >= 0) this.bend += dt;
      if (id === 'planking') {
        const sp = 90 * (1 + Math.min(1, this.combo * 0.06));
        this.mx += this.mdir * sp * dt;
        if (this.mx > TRACK[1]) { this.mx = TRACK[1]; this.mdir = -1; } else if (this.mx < TRACK[0]) { this.mx = TRACK[0]; this.mdir = 1; }
      }
      if (id === 'tarring' && this.down) {
        const p = this.seam[Math.min(this.seam.length - 1, Math.floor(this.brush))];
        const d = Math.hypot(p[0] - this.cursor[0], p[1] - this.cursor[1]);
        if (d < 8) this.brush += dt * 14; else this.off += dt;
        if (this.brush >= this.seam.length - 1) {
          this.tries.push(Math.max(0, Math.round(100 - this.off * 60)));
          this.h.sound('good');
          this.brush = 0; this.off = 0;
          if (this.tries.length >= SEAMS) { this.next(); return; }
          this.seam = this.makeSeam(this.tries.length);
          this.render();
        }
      }
      if (id === 'launch') {
        for (const l of this.leaks) if (!l.done) { l.t += dt; if (l.t > 2.5) { l.done = true; this.score(0); } }
        if (this.tries.length >= LEAKS) { this.next(); return; }
        this.leakT -= dt;
        if (this.leakT <= 0 && this.leaks.length < LEAKS) {
          this.leaks.push({ x: 150 + Math.random() * 110, y: 128 + Math.random() * 22, t: 0, done: false });
          this.leakT = 0.7 + Math.random() * 0.5;
        }
      }
      if (this.time <= 0) { this.next(); return; }
    }
    this.draw();
    if (this.mode === 'stage') this.timer();
  }

  private timer() {
    const el = this.ui.querySelector<HTMLElement>('.mgtime');
    if (el) el.textContent = `0:${String(Math.max(0, Math.ceil(this.time))).padStart(2, '0')}`;
  }

  private draw() {
    const c = this.ctx;
    const st = this.mode === 'stage' ? this.stage.id : this.mode === 'result' ? 'launch' : 'select';
    const sea = st === 'launch';
    const bg = mgImage(sea ? 'sea_bg' : 'ship_bg');
    if (bg.complete) c.drawImage(bg, 0, 0);
    const boat = mgImage(st === 'ribs' || st === 'select' ? 'boat_frame' : st === 'planking' ? 'boat_plank' : st === 'tarring' ? 'boat_hull' : 'boat_full');
    if (boat.complete) {
      if (this.mode === 'result') c.drawImage(boat, 300 - 130, 160 - 92);
      else if (sea) c.drawImage(boat, 210 - 130, 150 - 92);
      else c.drawImage(boat, 170 - 120, 152 - 84);
    }
    if (this.mode !== 'stage') return;
    if (st !== 'launch') this.panel(4, 30, 116, st === 'tarring' ? 18 : 30);     // licznik etapu (lewy górny róg)
    if (st === 'ribs') {
      this.panel(262, 48, 130, 146);
      // miernik: półokrąg ze strefami, wskazówka
      const gx = 327, gy = 176, R = 30;
      for (let a = 180; a < 360; a += 1) {
        const z = this.ribZone(a);
        c.fillStyle = z === 100 ? '#60ba48' : z === 60 ? '#dcbe46' : '#964634';
        for (let dr = 0; dr < 5; dr++) c.fillRect(Math.round(gx + (R - dr) * Math.cos(a * Math.PI / 180)), Math.round(gy + (R - dr) * Math.sin(a * Math.PI / 180)), 1, 1);
      }
      const a = (this.bend >= 0 ? this.needle() : 180) * Math.PI / 180;
      c.strokeStyle = '#281810'; c.lineWidth = 2; c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + (R - 2) * Math.cos(a), gy + (R - 2) * Math.sin(a)); c.stroke();
      // wygięta deska na formie
      const bendK = this.bend >= 0 ? (this.needle() - 180) / 180 : 0;
      c.fillStyle = '#c4925c';
      for (let i = 0; i <= 80; i++) { const t = i / 80; c.fillRect(Math.round(287 + t * 80), Math.round(120 - Math.sin(t * Math.PI) * 18 * bendK), 2, 3); }
      for (let k = 0; k < RIBS; k++) { const v = this.tries[k]; c.fillStyle = '#281810'; c.fillRect(10 + k * 17, 46, 14, 6); c.fillStyle = v === undefined ? '#6e5a46' : v >= 100 ? '#60ba48' : v >= 60 ? '#dcbe46' : '#964634'; c.fillRect(11 + k * 17, 47, 12, 4); }
    } else if (st === 'planking') {
      this.panel(60, 160, 280, 34, true);
      const ty = 172;
      c.fillStyle = '#1e120c'; c.fillRect(TRACK[0], ty, TRACK[1] - TRACK[0], 12);
      c.fillStyle = '#58463a'; c.fillRect(TRACK[0] + 1, ty + 1, TRACK[1] - TRACK[0] - 2, 10);
      for (const z of ZONES) { c.fillStyle = '#dcbe46'; c.fillRect(z - 9, ty + 1, 18, 10); c.fillStyle = '#ffd048'; c.fillRect(z - 4, ty + 1, 8, 10); }
      c.fillStyle = '#faf6e8'; c.fillRect(Math.round(this.mx) - 1, ty - 3, 2, 18);
      for (let k = 0; k < 8; k++) { const done = this.tries.length > k * 3 + 2; c.fillStyle = done ? '#b0b6c6' : '#8a7a62'; c.fillRect(10 + k * 13, 44, 9, 3); c.fillRect(13 + k * 13, 47, 3, 6); }
    } else if (st === 'tarring') {
      const n = this.seam.length, done = Math.floor(this.brush);
      this.seam.forEach(([x, y], i) => {
        c.fillStyle = i < done ? '#1a161a' : (Math.floor(i / 3) % 2 ? '#fff0aa' : '#ffd048');
        c.fillRect(Math.round(x), Math.round(y), 2, 2);
      });
      const [bx, by] = this.seam[Math.min(n - 1, done)];
      c.strokeStyle = '#ffd048'; c.lineWidth = 1; c.beginPath(); c.arc(bx + 1, by + 1, 6, 0, Math.PI * 2); c.stroke();
      // pędzel przy kursorze
      const [cx, cy] = this.cursor;
      c.fillStyle = '#6a4a30'; c.fillRect(Math.round(cx) + 2, Math.round(cy) - 12, 2, 10);
      c.fillStyle = '#1a161a'; c.fillRect(Math.round(cx), Math.round(cy) - 3, 6, 4);
    } else if (st === 'launch') {
      for (const l of this.leaks) {
        if (l.done) { c.fillStyle = '#8a6a40'; c.fillRect(Math.round(l.x) - 3, Math.round(l.y) - 2, 7, 5); continue; }
        c.fillStyle = '#b4dcf0';
        for (let j = 0; j < 6; j++) c.fillRect(Math.round(l.x) + j * 2 - 5, Math.round(l.y) - 6 - (6 - Math.abs(j - 3)) * 2, 2, (6 - Math.abs(j - 3)) * 2);
        c.strokeStyle = l.t < 0.8 ? '#ffd048' : '#ce4034'; c.beginPath(); c.ellipse(l.x, l.y - 4, 9, 6, 0, 0, Math.PI * 2); c.stroke();
      }
      this.panel(4, 30, 128, 42);
      const water = this.leaks.filter((l) => !l.done).length / 4;
      this.bar(12, 60, 110, 6, Math.min(1, water), '#4a8ad0', '#28405a');
    }
  }

  render() {
    if (this.mode === 'select') {
      const have = this.h.have(), r = this.recipe;
      const miss = missing(r, have, (m) => this.h.nameOf(m));
      const row = (name: string, need: number, has: number) => `<div class="mgrow"><span>${esc(name)}</span><b class="${has >= need ? 'mggreen' : 'mgred'}">${has}</b><span>/ ${need}</span></div>`;
      const cards = BOATS.map((b) => `<div class="mgcard on" style="width:84px"><div class="mgt">${esc(b.name)}</div><div>${b.seats} seat</div><div class="mgdim">Shipbuilding ${b.lvl}</div></div>`).join('')
        + ['2-seat boat', 'Sailboat', 'Big sailboat'].map((n) => `<div class="mgcard" style="width:84px;opacity:.55"><div class="mgt">${n}</div><div class="mgdim">coming soon</div></div>`).join('');
      this.ui.innerHTML = `<div class="mgp mgt" style="left:4px;top:4px;width:210px">THE SHIPYARD – CHOOSE A BOAT</div>`
        + `<div style="left:4px;top:30px;display:flex;flex-direction:column;gap:4px">${cards}</div>`
        + `<div class="mgp" style="left:250px;top:30px;width:138px"><div class="mgt">${esc(r.name.toUpperCase())} – YOU NEED</div>`
        + row('Gold', r.gold, have.gold) + Object.entries(r.mats).map(([m, n]) => row(this.h.nameOf(m), n, have.mats[m] ?? 0)).join('')
        + row('Shipbuilding level', r.lvl, have.lvl)
        + `<div class="mgdim" style="margin-top:3px">~60 s, 4 stages. The build always succeeds – your skill decides how sturdy the boat is. Reward: ${r.exp} exp.</div>`
        + `<div class="${miss.length ? 'mgred' : 'mggreen'}" style="margin-top:2px">${miss.length ? `Missing: ${esc(miss.join(', '))}` : 'Everything is ready.'}</div></div>`
        + `<button class="mgbtn" data-act="build" style="left:250px;top:180px"${miss.length ? ' disabled' : ''}>PAY AND BUILD</button>`
        + `<button class="mgbtn alt" data-act="leave" style="left:350px;top:204px">LEAVE</button>`;
      return;
    }
    if (this.mode === 'stage') {
      const s = this.stage, done = this.tries.length;
      const count = { ribs: `RIB ${Math.min(RIBS, done + 1)}/${RIBS}`, planking: `PLANK ${Math.min(8, Math.floor(done / 3) + 1)}/8 · NAIL ${done % 3 + 1}/3`, tarring: `SEAM ${Math.min(SEAMS, done + 1)}/${SEAMS}`, launch: `PLUGGED ${done}/${LEAKS}` }[s.id];
      const hint = { ribs: 'HOLD [SPACE], RELEASE WHEN THE NEEDLE IS IN THE GREEN', planking: 'CLICK [LMB] WHEN THE HAMMER IS ON GOLD – KEEP THE RHYTHM',
        tarring: 'HOLD [LMB] AND DRAG THE BRUSH ALONG THE GLOWING SEAM', launch: 'CLICK THE LEAKS BEFORE THE BOAT FILLS UP!' }[s.id];
      this.ui.innerHTML = `<div class="mgp mgt" style="left:4px;top:4px;width:210px">STAGE ${this.si + 1}: ${s.name.toUpperCase()}</div>`
        + `<div class="mgp mgt" style="left:330px;top:4px;width:58px;text-align:center">⏱ <span class="mgtime">0:${String(Math.ceil(this.time)).padStart(2, '0')}</span></div>`
        + `<div class="mgt" style="left:10px;top:${s.id === 'launch' ? 36 : 34}px">${count}</div>`
        + (s.id === 'planking' ? `<div class="mgt mggold" style="left:250px;top:185px">COMBO ×${this.combo}</div>` : '')
        + (s.id === 'launch' ? `<div style="left:12px;top:50px">WATER IN BOAT</div>` : '')
        + (this.msgT > 0 ? `<div class="mgbig ${this.msg === 'MISS' ? 'mgred' : this.msg === 'PERFECT!' ? 'mggold' : 'mgwhite'}" style="left:120px;top:40px;width:140px">${this.msg}</div>` : '')
        + `<div class="mgp dark mgt" style="left:6px;top:204px;width:378px;text-align:center">${hint}</div>`
        + `<div class="mgclick" style="left:0;top:22px;width:400px;height:180px"></div>`;
      return;
    }
    const sc = buildScore(this.scores), k = this.cls, B = BOAT_CLASSES[k];
    this.ui.innerHTML = `<div class="mgp" style="left:12px;top:12px;width:210px">`
      + `<div class="mgbig ${k === 3 ? 'mggold' : ''}" style="position:static;${k === 3 ? '' : 'color:#402a1a'}">${esc(B.name.toUpperCase())} ${esc(this.recipe.name.toUpperCase())}!</div>`
      + `<div class="mgbig" style="position:static;color:#402a1a">SCORE ${sc}%</div>`
      + STAGES.map((s) => `<div class="mgrow"><span>${s.name} (${Math.round(s.weight * 100)}%)</span><b>${this.scores[s.id]}%</b><span></span></div>`).join('')
      + `<div class="mgrow"><span>Durability</span><b>${Math.round(B.durability * 100)}%</b><span></span></div>`
      + `<div class="mgp" style="position:static;margin-top:4px;background:#ffd048">${esc(this.result)}</div>`
      + `<div class="mgdim" style="margin-top:3px">Flimsy 0–49% · Solid 50–74% · Sturdy 75–89% · Masterwork 90–100% (golden mark, extra exp: ${buildExp(this.recipe, 3)})</div></div>`
      + `<button class="mgbtn" data-act="take" style="left:300px;top:204px">TAKE THE BOAT</button>`;
  }
}
