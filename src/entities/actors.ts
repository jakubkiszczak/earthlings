// Bohater (ruch po ścieżce, 8 kierunków z odbiciem lustrzanym) i pies idący jego śladem.
import { Container, Graphics, Sprite, type Text } from 'pixi.js';
import type { Atlas } from '../render/atlas';
import { CharSheet, type FrameSource } from '../chars/sheet';
import { nameLabel } from '../ui/worldlabel';
import { depthOf, screenDir } from '../world/view';
import { createJump, isJumping, jumpFrame, jumpStats, requestJump, shadowFor, stepJump, type JumpState } from '../logic/jump';
import type { WorldGrid } from '../world/grid';

export const HERO_SPEED = 96;   // jednostek świata na sekundę (+15%, +25%, potem ×1,3)
const DOG_SPEED = 112;
/** droga (jednostki świata) na jedną klatkę chodu – kroki zsynchronizowane z ruchem, bez ślizgania stóp */
const WALK_STRIDE = 9;
const TRAIL_MAX = 120;
const DOG_LAG = 18;      // ile próbek śladu pies zostaje w tyle

// oktant 0=E,1=SE,2=S,3=SW,4=W,5=NW,6=N,7=NE → klatki atlasu (W/SW/NW to odbicia)
const OCT_DIR = ['E', 'SE', 'S', 'SE', 'E', 'NE', 'N', 'NE'] as const;
/** oktant → kierunek w arkuszu 8-kierunkowym (paper doll) */
const DIR8 = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const;

interface Actor { c: Container; s: Sprite }

/** ścinanie: czasy klatek z paczki (ms), pętla */
const CHOP_MS = [300, 260, 90, 120, 120, 160, 260];
const CHOP_TOTAL = CHOP_MS.reduce((a, b) => a + b, 0) / 1000;
function chopFrame(t: number): number {
  let ms = (t % CHOP_TOTAL) * 1000;
  for (let k = 0; k < CHOP_MS.length; k++) { if (ms < CHOP_MS[k]) return k; ms -= CHOP_MS[k]; }
  return 0;
}

/** pływanie: postać zanurzona (widać górę ciała), fala wokół – do czasu animacji pływania */
const SWIM_SINK = 20;
class Swim {
  private readonly mask = new Graphics().rect(-70, -220, 140, 219).fill(0xffffff);
  private readonly ripple = new Graphics();
  on = false;
  constructor(private readonly a: Actor, private readonly w: number) {
    a.c.addChild(this.ripple, this.mask);
    this.mask.visible = false;
    this.ripple.visible = false;
  }
  set(on: boolean, t: number) {
    if (on !== this.on) {
      this.on = on;
      this.a.s.mask = on ? this.mask : null;
      this.mask.visible = on;
      this.ripple.visible = on;
      (this.a.c.children[0] as Sprite).visible = !on;      // cień
    }
    if (!on) return;
    const p = (t * 1.4) % 1;
    this.ripple.clear()
      .ellipse(0, -1, this.w + p * 6, 3 + p * 2).stroke({ width: 1, color: 0xe8f6ff, alpha: 0.7 * (1 - p) })
      .ellipse(0, -1, this.w, 3).stroke({ width: 1, color: 0xffffff, alpha: 0.85 });
  }
}

function makeActor(atlas: Atlas, layer: Container, shadowW: number): Actor {
  const c = new Container();
  const shadow = atlas.sprite('shadow');
  shadow.scale.set(shadowW, 1);
  const s = new Sprite();
  c.addChild(shadow, s);
  layer.addChild(c);
  return { c, s };
}

/** zIndex aktora w warstwie świata (nad terenem i obiektami o tym samym u+v) */
const actorZ = (u: number, v: number) => Math.round(depthOf(u, v)) * 10 + 6;

export class Hero {
  u: number;
  v: number;
  path: [number, number][] = [];
  dir: string = 'NE';
  flip = false;
  moving = false;
  /** pozycja na obrazie świata (piksele, zaokrąglone) */
  sx = 0;
  sy = 0;
  readonly trail: [number, number][] = [];
  private readonly a: Actor;
  private readonly headMark: Graphics;
  private readonly swim: Swim;
  /** w morzu (ustawia gra co klatkę) */
  swimming = false;
  /** rąbanie drzewa: cykl klatek siekiery; chopHit – właśnie uderzyła (dźwięk) */
  chopping = false;
  chopHit = false;
  private chopT = 0;
  private swimT = 0;

  /** atlas – cień (wspólny atlas świata), sheet – klatki tej postaci */
  constructor(atlas: Atlas, layer: Container, start: [number, number], public sheet: FrameSource) {
    [this.u, this.v] = start;
    this.a = makeActor(atlas, layer, 1);
    this.headMark = new Graphics().poly([-3, 0, 3, 0, 0, 4]).fill(0xffd84a).stroke({ width: 1, color: 0x1a1210 });
    this.a.c.addChild(this.headMark);
    this.swim = new Swim(this.a, 12);
  }

  /** bieżąca klatka (do konturu zasłoniętej postaci) */
  frameName = 'hero_NE_idle0';

  /** kontener postaci w warstwie świata (do przeniesienia między komórkami) */
  get view(): Container { return this.a.c; }
  get body(): Sprite { return this.a.s; }

  teleport(to: [number, number]) {
    [this.u, this.v] = to;
    this.path = [];
    this.jumpS = null;
    this.trail.length = 0;
    this.seat = null;
  }

  /** przesunięcie układu współrzędnych (wejście do sąsiedniej komórki) – ścieżka zostaje zachowana */
  shift(du: number, dv: number) {
    this.u += du;
    this.v += dv;
    this.path = this.path.map(([u, v]) => [u + du, v + dv]);
    if (this.seat) this.seat.back = [this.seat.back[0] + du, this.seat.back[1] + dv];
    if (this.jumpS) { const J = this.jumpS; J.from = [J.from[0] + du, J.from[1] + dv]; J.to = [J.to[0] + du, J.to[1] + dv]; }
    for (const p of this.trail) { p[0] += du; p[1] += dv; }
  }

  /** czas od początku animacji ataku (s), <0 = brak */
  attackT = -1;
  dead = false;
  /** siedzi (odpoczynek) – nie chodzi */
  sitting = false;
  /** siedzi na ławce: miejsce wstania (obok ławki) i uniesienie postaci na siedzisko (px) */
  seat: { back: [number, number]; lift: number; front: boolean } | null = null;

  /** usiądź na ławce w punkcie (u, v) twarzą do (fu, fv); back – gdzie stanąć po wstaniu */
  takeSeat(u: number, v: number, fu: number, fv: number, back: [number, number], lift: number, front = true) {
    this.u = u; this.v = v; this.path = [];
    this.seat = { back, lift, front };
    this.faceTo(u + fu * 10, v + fv * 10);
  }

  leaveSeat() {
    if (!this.seat) return;
    [this.u, this.v] = this.seat.back;
    this.seat = null;
  }

  /** obrót w stronę punktu (u, v) */
  faceTo(u: number, v: number) {
    const du = u - this.u, dv = v - this.v, [sdx, sdy] = screenDir(du, dv);
    if (Math.hypot(sdx, sdy) < 0.2) return;
    this.faceScreen(sdx, sdy);
  }

  /** arkusz z 8 kierunkami (postać paper doll) – bez odbić lustrzanych, tarcza zawsze w lewej ręce */
  private get eightDir() { return 'eightDir' in this.sheet; }

  private faceScreen(sdx: number, sdy: number) {
    const oct = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
    if (this.eightDir) { this.dir = DIR8[oct]; this.flip = false; return; }
    this.dir = OCT_DIR[oct];
    this.flip = oct >= 3 && oct <= 5;
  }

  /** przebyta droga (do klatek chodu) */
  private walkDist = 0;

  attack() { this.attackT = 0; this.path = []; }

  /** ruch klawiszami (WSAD): kierunek w układzie świata (wektor jednostkowy) albo null */
  move: [number, number] | null = null;
  /** skok (paczka glastemia_skok): fazy i wysokość z w logic/jump.ts; w powietrzu postać leci po prostej from → to */
  private jumpS: { from: [number, number]; to: [number, number]; st: JumpState; air: number } | null = null;
  get jumping() { return !!this.jumpS; }
  /** właśnie wylądował (kurz, dźwięk) – ustawiane na jedną klatkę */
  landed = false;
  startJump(to: [number, number]) {
    const st = createJump();
    if (!requestJump(st)) return;
    this.path = [];
    this.jumpS = { from: [this.u, this.v], to, st, air: jumpStats().airtime };
    this.faceTo(to[0], to[1]);
  }
  private jumpZ = 0;

  /** krok ruchu klawiszami z kolizją: pole przechodnie i różnica wysokości ≤ 8 (jak ścieżki); ślizg wzdłuż przeszkód */
  private stepMove(grid: WorldGrid, du: number, dv: number): boolean {
    const h0 = grid.cellH(...grid.cellOf(this.u, this.v));
    const ok = (u: number, v: number) => {
      const h = grid.cellH(...grid.cellOf(u, v));
      return h > 0 && (h0 === 0 || Math.abs(h - h0) <= 8);
    };
    for (const [a, b] of [[du, dv], [du, 0], [0, dv]] as [number, number][]) {
      if ((a || b) && ok(this.u + a, this.v + b)) { this.u += a; this.v += b; return true; }
    }
    return false;
  }

  /** czas żółtej poświaty broni (umiejętność) */
  glowT = 0;
  glow() { this.glowT = 0.45; }

  update(grid: WorldGrid, t: number, at: number, dt: number, speed: number) {
    this.moving = false;
    if (this.attackT >= 0) { this.attackT += dt; if (this.attackT > 0.35) this.attackT = -1; }
    this.glowT = Math.max(0, this.glowT - dt);
    if (this.dead || this.sitting) { this.path = []; this.move = null; }
    this.jumpZ = 0;
    this.landed = false;
    let jf = -1;
    if (this.jumpS) {
      // skok: przysiad, lot (pozycja po prostej wg czasu lotu, wysokość z fizyki), lądowanie, powrót
      const J = this.jumpS, ev = stepJump(J.st, Math.min(dt, 0.05));
      if (J.st.phase === 'air' || ev.includes('landed')) {
        const k = J.st.phase === 'air' ? Math.min(1, J.st.airT / J.air) : 1;
        this.u = J.from[0] + (J.to[0] - J.from[0]) * k;
        this.v = J.from[1] + (J.to[1] - J.from[1]) * k;
      }
      if (ev.includes('landed')) this.landed = true;
      this.jumpZ = Math.round(J.st.z);
      jf = jumpFrame(J.st);
      if (!isJumping(J.st)) { this.jumpS = null; jf = -1; }
    } else if (this.move) {
      this.path = [];
      const sp = HERO_SPEED * speed * dt;
      if (this.stepMove(grid, this.move[0] * sp, this.move[1] * sp)) {
        this.walkDist += sp;
        this.moving = true;
        this.trail.push([this.u, this.v]);
        if (this.trail.length > TRAIL_MAX) this.trail.shift();
      }
      // w czasie ataku postać patrzy w stronę celu (ustawioną przy ataku), potem w stronę ruchu
      if (this.attackT < 0) { const [sdx, sdy] = screenDir(this.move[0], this.move[1]); if (Math.hypot(sdx, sdy) > 0.2) this.faceScreen(sdx, sdy); }
    }
    if (this.path.length && this.attackT < 0 && !this.jumpS) {
      const [tu, tv] = this.path[0];
      const du = tu - this.u, dv = tv - this.v, dist = Math.hypot(du, dv);
      const sp = HERO_SPEED * speed * dt;
      this.walkDist += Math.min(sp, dist);
      if (dist <= sp) { this.u = tu; this.v = tv; this.path.shift(); }
      else { this.u += (du / dist) * sp; this.v += (dv / dist) * sp; }
      const [sdx, sdy] = screenDir(du, dv);
      if (Math.hypot(sdx, sdy) > 0.2) this.faceScreen(sdx, sdy);
      this.moving = true;
      this.trail.push([this.u, this.v]);
      if (this.trail.length > TRAIL_MAX) this.trail.shift();
    }
    const e8 = this.eightDir;
    const g = this.glowT > 0 ? 'atkg' : 'atk';
    // atak: 2 klatki; umiejętność (poświata) w postaci paper doll – mocne uderzenie, 4 klatki
    const k4 = Math.min(3, Math.floor((this.attackT / 0.35) * 4));
    // z łukiem (arkusz ma klatki strzału) atak i umiejętności to strzał: 4 klatki
    const atkF = e8 && 'has' in this.sheet && (this.sheet as { has(n: string): boolean }).has(`hero_${this.dir}_shoot0`) ? `shoot${k4}` : e8 && this.glowT > 0 ? `pow${k4}` : this.attackT < 0.14 ? `${e8 ? 'atk' : g}0` : `${e8 ? 'atk' : g}1`;
    const fi = this.attackT >= 0 ? atkF
      : this.moving ? `walk${Math.floor(this.walkDist / WALK_STRIDE) % 4}` : `idle${Math.floor(at * 1.6) % 2}`;
    const hasJ = jf >= 0 && (!('has' in this.sheet) || (this.sheet as { has(n: string): boolean }).has(`hero_${this.dir}_jump${jf}`));
    this.frameName = this.dead ? (e8 ? `hero_${this.dir}_dead` : 'hero_dead') : this.sitting ? `hero_${this.dir}_sit${Math.floor(at * 1.2) % 2}`
      : hasJ ? `hero_${this.dir}_jump${jf}` : `hero_${this.dir}_${fi}`;
    this.sheet.setFrame(this.a.s, this.frameName);
    this.a.s.scale.x = this.flip && !this.dead ? -1 : 1;
    this.headMark.visible = !this.dead;
    // pozycja bez zaokrąglania do pikseli świata: przy zoomie ×3 krok co 1 piksel świata to skok o 3 px ekranu
    // (postać „przeskakuje”); roundPixels i tak przyciąga do pikseli ekranu
    const [x, y] = grid.toScreen(this.u, this.v, true);
    this.sx = x;
    this.sy = y;
    this.a.c.position.set(this.sx, this.sy);
    // na ławce zawsze przed nią (siedzisko z drugiej strony zasłaniałoby postać)
    this.a.c.zIndex = actorZ(this.u, this.v) + (this.seat?.front && this.sitting ? 100 : 0);
    const swim = this.swimming && !this.dead;
    // klatki z paczki akcji (pływanie: unoszenie się 4 kl./s, kraul 7 kl./s; ścinanie: 7 klatek o różnym czasie)
    const has = (n: string) => !('has' in this.sheet) || (this.sheet as { has(n: string): boolean }).has(n);
    const swimPack = swim && this.eightDir && has(`hero_${this.dir}_swim0`);
    this.chopHit = false;
    if (swimPack) {
      this.swimT += dt;
      this.frameName = this.moving ? `hero_${this.dir}_swim${Math.floor(this.swimT * 7) % 8}` : `hero_${this.dir}_swimidle${Math.floor(this.swimT * 4) % 4}`;
      this.sheet.setFrame(this.a.s, this.frameName);
      this.a.s.scale.x = 1;
    } else if (this.chopping && !this.dead && this.eightDir && has(`hero_${this.dir}_chop0`)) {
      const k0 = chopFrame(this.chopT);
      this.chopT += dt;
      const k = chopFrame(this.chopT);
      if (k === 3 && k0 !== 3) this.chopHit = true;
      this.frameName = `hero_${this.dir}_chop${k}`;
      this.sheet.setFrame(this.a.s, this.frameName);
    } else this.chopT = 0;
    this.swim.set(swim && !swimPack, t);
    const shadow = this.a.c.children[0] as Sprite;
    shadow.visible = !swim;                                        // cień – nie na wodzie; w skoku maleje i blednie
    const sh = shadowFor(this.jumpZ);
    shadow.alpha = this.jumpZ > 0 ? sh.alpha / 0.45 : 1;
    shadow.scale.set(this.jumpZ > 0 ? sh.scale : 1);
    this.a.s.y = (swim && !swimPack ? SWIM_SINK + Math.round(Math.sin(t * 3)) : this.seat && this.sitting ? -this.seat.lift : 0) - this.jumpZ;
    this.headMark.position.set(0, -74 + (swim ? (swimPack ? 48 : SWIM_SINK) : 0) + Math.round(Math.sin(t * 4)));
  }
}

export class Dog {
  u: number;
  v: number;
  private readonly a: Actor;
  private readonly swim: Swim;
  swimming = false;

  constructor(private readonly atlas: Atlas, layer: Container, start: [number, number]) {
    [this.u, this.v] = start;
    this.a = makeActor(atlas, layer, 0.7);
    this.swim = new Swim(this.a, 7);
  }

  get view(): Container { return this.a.c; }

  teleport(to: [number, number]) { [this.u, this.v] = to; }

  shift(du: number, dv: number) { this.u += du; this.v += dv; }

  update(grid: WorldGrid, trail: [number, number][], at: number, dt: number, speed: number) {
    let frame = 'dog0';
    if (trail.length > DOG_LAG) {
      const [gu, gv] = trail[trail.length - DOG_LAG];
      const du = gu - this.u, dv = gv - this.v, d = Math.hypot(du, dv);
      if (d > 1) {
        const sp = Math.min(d, DOG_SPEED * speed * dt);
        this.u += (du / d) * sp;
        this.v += (dv / d) * sp;
        this.a.s.scale.x = du - dv > 0 ? -1 : 1;
        frame = `dog${Math.floor(at * 10) % 2}`;
      }
    }
    this.atlas.setFrame(this.a.s, frame);
    const [x, y] = grid.toScreen(this.u, this.v, true);
    this.a.c.position.set(x, y);
    this.a.c.zIndex = actorZ(this.u, this.v);
    this.swim.set(this.swimming, at);
    this.a.s.y = this.swimming ? 6 : 0;
  }
}

/** NPC stojący w miejscu (np. kupiec za ladą): oddech 2 klatki, zwrócony w stronę SE; wygląd z generatora postaci. */
export class Npc {
  frameName = '';
  private readonly a: Actor;
  readonly sheet: CharSheet;
  readonly label: Text;

  /** h – wysokość podłogi (NPC może stać poza siatką chodzenia, np. za ladą); role – kupiec albo karczmarz */
  constructor(atlas: Atlas, layer: Container, public u: number, public v: number, private readonly h: number,
    readonly role: 'shop' | 'inn' = 'shop', readonly name = 'Bronek the Merchant') {
    const none = { weapon: 0, shield: 0, armor: 0, helm: 0, boots: 0, gloves: 0 };
    this.sheet = new CharSheet(role === 'inn'
      ? { race: 'human', cls: 'warrior', hair: 'bald', build: 'stocky', beard: 'long', gear: none }
      : { race: 'human', cls: 'warrior', hair: 'brown', build: 'stocky', beard: 'mustache', gear: none });
    this.a = makeActor(atlas, layer, 1);
    this.label = nameLabel(name);
    this.a.c.addChild(this.label);
  }

  get view(): Container { return this.a.c; }
  get body(): Sprite { return this.a.s; }

  update(grid: WorldGrid, at: number) {
    const name = `hero_SE_idle${Math.floor(at * 1.4) % 2}`;
    if (name !== this.frameName) { this.frameName = name; this.sheet.setFrame(this.a.s, name); }
    const [x, y] = grid.toScreenAt(this.u, this.v, this.h);
    this.a.c.position.set(Math.round(x), Math.round(y));
    this.a.c.zIndex = actorZ(this.u, this.v);
  }

  destroy() { this.a.c.destroy({ children: true }); }
}
