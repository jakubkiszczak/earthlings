// Bohater (ruch po ścieżce, 8 kierunków z odbiciem lustrzanym) i pies idący jego śladem.
import { isArched, isBridge } from '../logic/decks';
import { MountView, riderFrame } from '../game/mount';
import type { Race } from '../logic/character';
import type { MountKind } from '../logic/mount';
import { packSheet, type PackLook } from '../chars/racepack';
import { citySheet } from '../chars/cityfolk';
import { Container, Graphics, Sprite, type Text, type Texture } from 'pixi.js';
import type { Atlas } from '../render/atlas';
import { CharSheet, type FrameSource } from '../chars/sheet';
import { nameLabel } from '../ui/worldlabel';
import { npcSheet, type NpcName } from '../chars/npcpack';
import { depthOf, screenDir, unrotVec } from '../world/view';
import { BALANCE } from '../data/balance';
import { createJump, isJumping, jumpCfgFor, jumpFrame, jumpStats, requestJump, shadowFor, stepJump, type JumpCfg, type JumpState } from '../logic/jump';
import { WorldGrid } from '../world/grid';
import { CROUCH, GLOW, levelUpFrame, type LevelUpFx } from '../render/levelup';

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

/** zamach mieczem: klatki paczki ułożone w ciągły łuk ostrza (atk0 – w tył nad ramieniem, pow0 – pionowo w górę,
 *  atk1 – poziomo do przodu, pow2 – w dół przed sobą) i granice czasu każdej klatki (s, atak trwa 0,35 s) */
const SWING = ['atk0', 'pow0', 'atk1', 'pow2'];
const SWING_T = [0.06, 0.12, 0.22, 1];
/** czas stania w miejscu przy strzale z łuku (s) – cała animacja strzału */
const SHOT_HOLD = 0.35;

/** zIndex bohatera w bramie (nad wszystkim w warstwie głębi) */
const GATE_TOP = 1e9;
/** postać w koszu balonu: nad murami i budynkami (tył balonu o 1 niżej, przód o 1 wyżej) */
export const FLY_Z = 1e9 + 10;

/** promień kadłuba łodzi (teksele) – tyle wody wokół środka łodzi musi być wolne */
export const BOAT_HULL = 28;
/** punkty nad łodzią na ekranie: [w górę, w bok] w tekselach osi widoku (ekran: y = −t, x = ±2w) */
const BOAT_UP: [number, number][] = [[20, 0], [32, 0], [26, 14], [26, -14], [14, 22], [14, -22]];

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
  /** łowienie ryb: klatka paczki 0–18 (hero_<DIR>_fish<k>) albo -1 */
  fishFrame = -1;
  private chopT = 0;
  private swimT = 0;
  /** animacja awansu (paczka levelup_komplet): czas od startu albo -1; warstwy efektu i złota poświata postaci */
  private lvlT = -1;
  private lvlFx: LevelUpFx | null = null;
  private readonly lvlBack = new Sprite();
  private readonly lvlFront = new Sprite();
  private readonly lvlGlow = new Sprite();
  /** przewrót wojownika: postęp 0–1 albo -1; kierunek obrotu (1 – zgodnie z zegarem, w prawo na ekranie) */
  rollK = -1;
  rollDir = 1;
  /** łódź wokół bohatera (src/game/boat.ts): tył pod postacią, przód (burta) nad nią */
  readonly boatBack = new Sprite();
  readonly boatFront = new Sprite();

  /** atlas – cień (wspólny atlas świata), sheet – klatki tej postaci */
  constructor(atlas: Atlas, layer: Container, start: [number, number], public sheet: FrameSource) {
    [this.u, this.v] = start;
    this.a = makeActor(atlas, layer, 1);
    this.headMark = new Graphics().poly([-3, 0, 3, 0, 0, 4]).fill(0xffd84a).stroke({ width: 1, color: 0x1a1210 });
    this.a.c.addChild(this.headMark);
    this.swim = new Swim(this.a, 12);
    this.lvlGlow.blendMode = 'add';
    this.lvlGlow.tint = 0xffc850;
    this.a.c.addChildAt(this.lvlBack, 1);                             // nad cieniem (children[0]), pod postacią
    this.a.c.addChildAt(this.lvlGlow, this.a.c.getChildIndex(this.a.s) + 1);
    this.a.c.addChildAt(this.lvlFront, this.a.c.getChildIndex(this.lvlGlow) + 1);
    for (const sp of [this.lvlBack, this.lvlFront, this.lvlGlow]) sp.visible = false;
    this.a.c.addChildAt(this.boatBack, 1);
    this.a.c.addChildAt(this.boatFront, this.a.c.getChildIndex(this.a.s) + 1);
    this.boatBack.visible = this.boatFront.visible = false;
    this.a.c.addChildAt(this.mount.back, 1);
    this.a.c.addChildAt(this.mount.front, this.a.c.getChildIndex(this.a.s) + 1);
    this.a.c.addChildAt(this.mount.legs, this.a.c.getChildIndex(this.mount.front) + 1);
    this.mask.anchor.set(0.5, 0.95); this.mask.visible = false;
    this.a.c.addChild(this.mask);
  }

  /** start animacji zdobycia poziomu (ok. 1,9 s); bez paczki – nic */
  levelUp(fx: LevelUpFx | null) {
    if (!fx) return;
    this.lvlFx = fx;
    this.lvlT = 0;
    this.lvlBack.anchor.set(fx.feet[0] / fx.cell[0], fx.feet[1] / fx.cell[1]);
    this.lvlFront.anchor.copyFrom(this.lvlBack.anchor);
  }

  /** trwa animacja awansu (test) */
  get levelingUp() { return this.lvlT >= 0; }

  /** bieżąca klatka (do konturu zasłoniętej postaci) */
  frameName = 'hero_NE_idle0';

  /** kontener postaci w warstwie świata (do przeniesienia między komórkami) */
  get view(): Container { return this.a.c; }
  get body(): Sprite { return this.a.s; }

  teleport(to: [number, number]) {
    [this.u, this.v] = to;
    this.upper = false;
    this.path = [];
    this.jumpS = null;
    this.dropZ = 0; this.climbZ = 0; this.climbT = 0; this.flyH = null;
    this.trail.length = 0;
    this.seat = null;
  }

  /** po obrocie widoku: ten sam kierunek świata, nowy kierunek na ekranie */
  reface(dir: string) { if (this.eightDir) this.dir = dir; }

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
    this.faceVec = [du, dv];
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

  /** swing – cios bronią wręcz: pełny łuk z 4 klatek (zamach w tył, nad głową, przód, dół) zamiast 2-klatkowego pchnięcia */
  attack(swing = false, hold = false) { this.attackT = 0; this.path = []; this.swing = swing; if (hold) this.holdT = SHOT_HOLD; }
  /** strzał z łuku: postać stoi w miejscu przez cały strzał (WSAD nie przesuwa) */
  holdT = 0;
  /** czar / teleport w toku: postać stoi w miejscu niezależnie od długości klatki */
  rooted = false;
  private swing = false;
  /** czar czarodzieja: klatka z osi czasu paczki (np. 'atk0', 'pow3'); null – zwykła animacja */
  castFrame: string | null = null;
  /** Kamuflaż łowcy: zamiast postaci widać element otoczenia */
  disguise: Texture | null = null;
  private readonly mask = new Sprite();
  /** kierunek patrzenia w układzie świata */
  faceVec: [number, number] = [1, 0];
  /** teleport czarodzieja: klatka 0–7 (hero_<DIR>_tp<k>), −1 – brak */
  tpFrame = -1;
  /** obrona mieczem (parowanie): krótka poza z ostrzem uniesionym przed sobą */
  parry() { this.parryT = 0.3; }
  private parryT = 0;

  /** pcha machinę: miejsce ustawia gra, tu tylko chód (prędkość w tekselach na s; 0 – stoi) i kierunek patrzenia (układ świata) */
  crewing: { dir: [number, number]; speed: number } | null = null;
  /** półolbrzym z drzewem (arkusz *_tree): 'hold' – stoi albo idzie z drzewem nad głową, liczba – klatka wyrywania i rzutu */
  carry: 'hold' | number | null = null;
  /** w siodle: rodzaj wierzchowca i czy kłusuje (src/game/mount.ts) */
  riding: { kind: MountKind; canter: boolean } | null = null;
  private readonly mount = new MountView();
  /** uniesienie w siodle (px) – paski, imię i znacznik nad głową */
  rideLift = 0;
  /** rasa jeźdźca – każda ma własne nogi w siodle */
  rideRace: Race = 'human';
  /** w balonie (src/game/balloon.ts): uniesienie postaci nad ziemię (px), prędkość (× chód), dokąd wolno lecieć */
  flying: { lift: number; speed: number; can: (u: number, v: number) => boolean } | null = null;
  private flyH: number | null = null;
  /** ruch klawiszami (WSAD): kierunek w układzie świata (wektor jednostkowy) albo null */
  move: [number, number] | null = null;
  /** skok (paczka glastemia_skok): fazy i wysokość z w logic/jump.ts; w powietrzu postać leci po prostej from → to */
  private jumpS: { from: [number, number]; to: [number, number]; st: JumpState; air: number; h0: number; dh: number; cfg: JumpCfg } | null = null;
  get jumping() { return !!this.jumpS; }
  /** właśnie wylądował (kurz, dźwięk) – ustawiane na jedną klatkę */
  landed = false;
  /** różnica wysokości ostatniego lądowania (px, dodatnia – w dół) */
  landedDrop = 0;
  /** h0 – wysokość miejsca odbicia, dh – lądowania względem niego (taras wyżej +24, zeskok – ujemna) */
  startJump(to: [number, number], h0: number, dh = 0) {
    const st = createJump(), cfg = jumpCfgFor(dh);
    if (!requestJump(st, cfg, dh)) return;
    this.path = [];
    this.jumpS = { from: [this.u, this.v], to, st, air: jumpStats(cfg, dh).airtime, h0, dh, cfg };
    this.faceTo(to[0], to[1]);
  }
  private jumpZ = 0;
  /** uniesienie nad podstawę (px): skok albo siedzisko – dla innych graczy */
  get lift() { return this.jumpZ + (this.seat && this.sitting ? this.seat.lift : 0) + (this.flying?.lift ?? 0); }
  /** schodzenie z tarasu bez skoku: ile px nad ziemią jeszcze jest postać i prędkość spadania */
  private dropZ = 0;
  private dropV = 0;
  /** wchodzenie na taras bez skoku: ile px pod docelową wysokością jeszcze jest postać i pozostały czas (s) – idzie wtedy wolniej */
  private climbZ = 0;
  climbT = 0;
  /** wolno zejść o taras niżej zwykłym krokiem (świat i podziemia; w budynkach nie) */
  canDrop = true;
  /** odległość cienia od podstawy postaci (px ekranu) – w skoku i spadaniu cień leży na ziemi */
  private shadowDy = 0;

  /** krok ruchu klawiszami z kolizją: pole przechodnie i różnica wysokości ≤ 8 (jak ścieżki); ślizg wzdłuż przeszkód */
  private stepMove(grid: WorldGrid, du: number, dv: number): boolean {
    const h0 = grid.heroCellH(this.u, this.v, this.upper);
    // pomost nad bramą: wejście z tej samej wysokości (z dachu baszty), pod pomostem zwykła siatka
    // łódź: cały obrys kadłuba (środek + 8 punktów w promieniu BOAT_HULL i 8 w połowie) na wodzie, bez pomostów (molo, mosty)
    const hullOk = (u: number, v: number) => {
      for (let k = -1; k < 16; k++) {
        const a = k * Math.PI / 4, r = k < 0 ? 0 : k < 8 ? BOAT_HULL : BOAT_HULL / 2;
        const pu = u + Math.cos(a) * r, pv = v + Math.sin(a) * r;
        if (grid.lowOver(pu, pv) || !WorldGrid.isSwim(grid.cellH(...grid.cellOf(pu, pv)))) return false;
      }
      // sprite łodzi (dziób, wiosła) sięga na ekranie wyżej niż obrys w świecie – w górę ekranu (−p, −q widoku) do 32 px
      for (const [t, w] of BOAT_UP) {
        const [a, b] = unrotVec(-t + w, -t - w), pu = u + a, pv = v + b;
        if (grid.lowOver(pu, pv) || !WorldGrid.isSwim(grid.cellH(...grid.cellOf(pu, pv)))) return false;
      }
      return true;
    };
    const hull0 = this.boating && hullOk(this.u, this.v);
    const ok = (u: number, v: number): boolean | null => {
      // łódź tylko po wodzie, z dala od przeszkód; gdy już stoi za blisko (wodowanie przy brzegu) – może odpłynąć po samej wodzie
      if (this.boating) return hullOk(u, v) || (!hull0 && !grid.lowOver(u, v) && WorldGrid.isSwim(grid.cellH(...grid.cellOf(u, v)))) ? false : null;
      const d = grid.deckAt(u, v);
      if (d && (this.upper || Math.abs(d[4] + 1 - h0) <= 8)) return true;
      const h = grid.cellH(...grid.cellOf(u, v));
      // z mostu nad strumieniem nie da się spaść ani zeskoczyć do wody – schodzi się tylko na końcach, na brzeg
      if (this.upper && WorldGrid.isSwim(h)) return null;
      // do wody (strumień – brzegi to niskie urwiska) da się wskoczyć i z niej wyjść: próg do 16
      const tol = WorldGrid.isSwim(h) || WorldGrid.isSwim(h0) ? 16 : 8;
      // w dół: także z krawędzi tarasu; w górę – tylko skokiem albo łagodnym zboczem
      const down = this.canDrop && !WorldGrid.isSwim(h) ? BALANCE.terrain.stepDown : tol;
      // na niewielkie wzniesienie (jeden taras) wchodzi sam, zwalniając (climbT); w budynkach i z wody – nie
      const up = this.canDrop && !WorldGrid.isSwim(h) && !WorldGrid.isSwim(h0) ? Math.max(tol, BALANCE.terrain.stepUp) : tol;
      return h > 0 && (h0 === 0 || (h - h0 <= up && h0 - h <= Math.max(tol, down))) ? false : null;
    };
    for (const [a, b] of [[du, dv], [du, 0], [0, dv]] as [number, number][]) {
      const r = (a || b) ? ok(this.u + a, this.v + b) : null;
      if (r !== null) {
        this.u += a; this.v += b; this.upper = r;
        const fall = h0 - grid.heroCellH(this.u, this.v, r);
        if (h0 > 0 && fall > 16) { this.dropZ += fall; this.dropV = 0; }
        if (h0 > 0 && fall < -8 && fall >= -BALANCE.terrain.stepUp) { this.climbZ -= fall; this.climbT = BALANCE.terrain.climb.time; }
        return true;
      }
    }
    return false;
  }
  /** bohater na pomoście nad bramą (druga warstwa chodzenia) */
  upper = false;
  /** ścieżka prowadzi wpław pod mostem – nie wchodzi na pomost */
  pathLow = false;
  /** w łodzi (src/game/boat.ts): siedzi, pływa tylko po wodzie; boatSeat – przesunięcie miejsca od kotwicy łodzi (px) */
  boating = false;
  boatSeat: [number, number] = [0, 0];
  /** faza wiosłowania 0–3 (klatki hero_<DIR>_row<k>), -1 – wiosła w wodzie, bez ruchu */
  rowK = -1;
  /**
   * głębia w wodzie przy niskim pomoście (most nad strumieniem to jeden długi sprite z głębią środka − 60): pod mostem
   * i po jego dalszej stronie – za mostem, po bliższej – przed nim (inaczej głowa prześwituje przez pomost); null – zwykła
   */
  private bridgeZ(grid: WorldGrid): number | null {
    const M = 48;
    for (const d of grid.decks()) {
      if (!isBridge(d) || isArched(d)) continue;             // pod łukowatym mostem zwykła głębia – zasłania go sam most
      const alongV = d[3] - d[2] > d[1] - d[0];
      const [a0, a1, c0, c1] = alongV ? [d[2], d[3], d[0], d[1]] : [d[0], d[1], d[2], d[3]];
      const along = alongV ? this.v : this.u, across = alongV ? this.u : this.v;
      if (along < a0 - 8 || along >= a1 + 8 || across < c0 - M || across >= c1 + M) continue;
      const uc = (d[0] + d[1]) / 2, vc = (d[2] + d[3]) / 2, dc = depthOf(uc, vc), az = actorZ(this.u, this.v);
      // przy końcach mostu (u stóp rampy i obok niej, na lądzie poza korytem) postać zawsze nad mostem – niska balustrada
      // rampy ucinała jej nogi; pod pomostem (pływanie korytem) – pod mostem
      const mid = (a0 + a1) / 2, half = (a1 - a0) / 2;
      if (Math.abs(along - mid) > half - 52) return Math.max(az, Math.round(dc - 58) * 10);
      if (across >= c0 && across < c1) return Math.min(az, Math.round(dc - 61) * 10);
      // strona mostu: przesunięcie w poprzek mostu zmniejsza głębię → dalsza strona
      const behind = (alongV ? depthOf(this.u, vc) : depthOf(uc, this.v)) < dc;
      return behind ? Math.min(az, Math.round(dc - 61) * 10) : Math.max(az, Math.round(dc - 58) * 10);
    }
    return null;
  }
  /** ekran i głębia bohatera z uwzględnieniem pomostu */
  private place(grid: WorldGrid): [number, number, number] {
    const d = this.upper ? grid.deckAt(this.u, this.v) : null;
    if (!d) {
      this.upper = false;
      const [x, y] = grid.toScreen(this.u, this.v, true);
      // pod mostem (pływanie strumieniem) – pod sprite'em mostu (most ma głębię środka − 60)
      return [x, y, this.bridgeZ(grid) ?? actorZ(this.u, this.v)];
    }
    const [x, y] = grid.toScreenAt(this.u, this.v, d[4], true);
    if (isArched(d)) return [x, y, actorZ(this.u, this.v)];
    return [x, y, Math.max(actorZ(this.u, this.v), Math.round(grid.deckDepth(d, depthOf)) * 10 + 7)];
  }

  /** czas żółtej poświaty broni (umiejętność) */
  glowT = 0;
  glow() { this.glowT = 0.45; }

  update(grid: WorldGrid, t: number, at: number, dt: number, speed: number) {
    this.moving = false;
    if (this.attackT >= 0) { this.attackT += dt; if (this.attackT > 0.35) this.attackT = -1; }
    this.glowT = Math.max(0, this.glowT - dt);
    this.parryT = Math.max(0, this.parryT - dt);
    this.holdT = Math.max(0, this.holdT - dt);
    if (this.dead || this.sitting) { this.path = []; this.move = null; }
    this.jumpZ = 0;
    this.landed = false;
    if (this.dropZ > 0) {
      this.dropV += 950 * dt;
      this.dropZ -= this.dropV * dt;
      if (this.dropZ <= 0) { this.dropZ = 0; this.landed = true; this.landedDrop = 0; }
    }
    if (this.crewing) {
      this.path = []; this.move = null;
      if (this.crewing.speed > 0) { this.walkDist += this.crewing.speed * dt; this.moving = true; }
      const [sdx, sdy] = screenDir(this.crewing.dir[0], this.crewing.dir[1]);
      if (Math.hypot(sdx, sdy) > 0.2) this.faceScreen(sdx, sdy);
    }
    if (this.climbT > 0) {
      const k = Math.min(1, dt / this.climbT);
      this.climbZ -= this.climbZ * k;
      this.climbT = Math.max(0, this.climbT - dt);
    } else this.climbZ = 0;
    if (this.disguise) { this.path = []; this.move = null; }   // kamuflaż: stoi w miejscu
    let jf = -1;
    if (this.flying) {
      this.path = []; this.jumpS = null; this.dropZ = this.climbZ = 0; this.upper = false;
      if (this.move) {
        const sp = HERO_SPEED * this.flying.speed * dt, [a, b] = [this.move[0] * sp, this.move[1] * sp];
        for (const [du, dv] of [[a, b], [a, 0], [0, b]]) if ((du || dv) && this.flying.can(this.u + du, this.v + dv)) { this.u += du; this.v += dv; this.moving = true; break; }
        const [sdx, sdy] = screenDir(this.move[0], this.move[1]);
        if (Math.hypot(sdx, sdy) > 0.2) this.faceScreen(sdx, sdy);
      }
    } else if (this.jumpS) {
      // skok: przysiad, lot (pozycja po prostej wg czasu lotu, wysokość z fizyki), lądowanie, powrót
      const J = this.jumpS, ev = stepJump(J.st, Math.min(dt, 0.05), J.cfg);
      if (J.st.phase === 'air' || ev.includes('landed')) {
        const k = J.st.phase === 'air' ? Math.min(1, J.st.airT / J.air) : 1;
        this.u = J.from[0] + (J.to[0] - J.from[0]) * k;
        this.v = J.from[1] + (J.to[1] - J.from[1]) * k;
      }
      if (ev.includes('landed')) { this.landed = true; this.landedDrop = -J.dh; const d = grid.deckAt(this.u, this.v); if (d && isBridge(d)) this.upper = true; }
      jf = jumpFrame(J.st, J.cfg);
      if (!isJumping(J.st)) { this.jumpS = null; jf = -1; }
    } else if (this.move && this.holdT <= 0 && !this.rooted) {
      this.path = [];
      const sp = HERO_SPEED * speed * (this.climbT > 0 ? BALANCE.terrain.climb.speed : 1) * dt;
      // krok w odcinkach po ≤ 3 teksele: przy małej liczbie klatek długi krok obejmowałby dwa stopnie schodów naraz (za wysoko – blokada)
      const n = this.boating ? 1 : Math.max(1, Math.ceil(sp / 3)), climb0 = this.climbT;
      let went = false;
      for (let i = 0; i < n && this.stepMove(grid, this.move[0] * sp / n, this.move[1] * sp / n); i++) { went = true; if (this.climbT > climb0) break; }
      if (went) {
        this.walkDist += sp;
        this.moving = true;
        this.trail.push([this.u, this.v]);
        if (this.trail.length > TRAIL_MAX) this.trail.shift();
      }
      // w czasie ataku postać patrzy w stronę celu (ustawioną przy ataku), potem w stronę ruchu
      if (this.attackT < 0) { const [sdx, sdy] = screenDir(this.move[0], this.move[1]); if (Math.hypot(sdx, sdy) > 0.2) this.faceScreen(sdx, sdy); }
    }
    if (this.path.length && this.attackT < 0 && !this.jumpS && !this.rooted) {
      const [tu, tv] = this.path[0];
      const du = tu - this.u, dv = tv - this.v, dist = Math.hypot(du, dv);
      const sp = HERO_SPEED * speed * dt;
      this.walkDist += Math.min(sp, dist);
      if (dist <= sp) { this.u = tu; this.v = tv; this.path.shift(); }
      else { this.u += (du / dist) * sp; this.v += (dv / dist) * sp; }
      // ścieżka przez most nad strumieniem prowadzi po pomoście (nie wodą pod nim)
      const bd = grid.deckAt(this.u, this.v);
      if (bd && isBridge(bd) && !this.pathLow) this.upper = true;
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
    const atkF = e8 && 'has' in this.sheet && (this.sheet as { has(n: string): boolean }).has(`hero_${this.dir}_shoot0`) ? `shoot${k4}` : e8 && this.glowT > 0 ? `pow${k4}`
      : e8 && this.swing ? ((this.sheet as { swing?: string[] }).swing ?? SWING)[Math.min(3, SWING_T.findIndex((x) => this.attackT < x))] : this.attackT < 0.14 ? `${e8 ? 'atk' : g}0` : `${e8 ? 'atk' : g}1`;
    const fi = this.attackT >= 0 ? atkF : this.parryT > 0 && e8 ? 'pow0'
      : this.moving && !this.flying ? `walk${Math.floor(this.walkDist / WALK_STRIDE) % 4}` : `idle${Math.floor(at * 1.6) % 2}`;
    const hasJ = jf >= 0 && (!('has' in this.sheet) || (this.sheet as { has(n: string): boolean }).has(`hero_${this.dir}_jump${jf}`));
    const has0 = (n: string) => !('has' in this.sheet) || (this.sheet as { has(n: string): boolean }).has(n);
    // czar (oś czasu z paczki) i teleport czarodzieja mają pierwszeństwo przed zwykłym atakiem
    const lk = this.lvlFx && this.lvlT >= 0 ? levelUpFrame(this.lvlFx, this.lvlT) : -1;
    const crouch = lk >= 0 && CROUCH.has(lk) && !this.moving && e8 && has0(`hero_${this.dir}_jump0`);
    const spellF = crouch && this.attackT < 0 && this.tpFrame < 0 && !this.castFrame ? 'jump0'
      : !this.dead && this.tpFrame >= 0 && has0(`hero_${this.dir}_tp${this.tpFrame}`) ? `tp${this.tpFrame}`
      : !this.dead && this.castFrame && has0(`hero_${this.dir}_${this.castFrame}`) ? this.castFrame : null;
    this.frameName = this.dead ? (e8 ? `hero_${this.dir}_dead` : 'hero_dead') : this.boating ? (has0(`hero_${this.dir}_row0`) ? `hero_${this.dir}_row${this.rowK < 0 ? 1 : this.rowK}` : `hero_${this.dir}_sit0`)
      : this.carry !== null && has0(`hero_${this.dir}_tree0`) ? `hero_${this.dir}_tree${this.carry !== 'hold' ? this.carry : this.moving ? 6 + Math.floor(this.walkDist / WALK_STRIDE) % 4 : 4 + Math.floor(at * 1.6) % 2}`
      : this.sitting ? `hero_${this.dir}_sit${Math.floor(at * 1.2) % 2}`
      : spellF ? `hero_${this.dir}_${spellF}` : hasJ ? `hero_${this.dir}_jump${jf}` : `hero_${this.dir}_${fi}`;
    this.sheet.setFrame(this.a.s, this.frameName);
    this.a.s.scale.x = this.flip && !this.dead ? -1 : 1;
    this.headMark.visible = !this.dead;
    // pozycja bez zaokrąglania do pikseli świata: przy zoomie ×3 krok co 1 piksel świata to skok o 3 px ekranu
    // (postać „przeskakuje”); roundPixels i tak przyciąga do pikseli ekranu
    const [x, ground, z] = this.place(grid);
    // skok między tarasami: podstawa (kamera, kontener) płynie od wysokości odbicia do lądowania, cień zostaje na ziemi
    let y = ground - this.dropZ + this.climbZ;
    // balon płynie nad przeszkodami: podstawa podąża łagodnie za wysokością terenu (pola bez wysokości – mury, drzewa – pomija)
    if (this.flying) {
      const h = grid.heightAt(this.u, this.v), c = grid.cellH(...grid.cellOf(this.u, this.v));
      this.flyH = this.flyH === null ? h : c > 0 ? this.flyH + (h - this.flyH) * (1 - Math.exp(-3 * dt)) : this.flyH;
      y = grid.toScreenAt(this.u, this.v, this.flyH, true)[1];
    } else this.flyH = null;
    if (this.jumpS) {
      const J = this.jumpS, base = J.dh * (J.st.phase === 'air' ? Math.min(1, J.st.airT / J.air) : J.st.phase === 'anticipation' ? 0 : 1);
      y = grid.toScreenAt(this.u, this.v, J.h0 + base, true)[1];
      this.jumpZ = Math.round(J.st.z - base);
    }
    this.shadowDy = ground + this.climbZ - y;
    this.sx = x;
    this.sy = y;
    // przy katapulcie: postać przechylona ku belce (ręce na maszynie), przy pchaniu i obracaniu lekko kołysze się w rytm kroków
    let lx = 0, ly = 0;
    if (this.crewing) {
      const [cx, cy] = screenDir(this.crewing.dir[0], this.crewing.dir[1]), n = Math.hypot(cx, cy) || 1, k = 3 + (this.crewing.speed > 0 ? Math.sin(this.walkDist / 9) : 0);
      lx = Math.round((cx / n) * k); ly = Math.round((cy / n) * k * 0.5);
    }
    this.a.c.position.set(this.sx + lx, this.sy + ly);
    // na ławce zawsze przed nią (siedzisko z drugiej strony zasłaniałoby postać)
    // na pomoście nad bramą – zawsze nad murem i basztami; w przejściu pod nim zwykła głębia (mur zasłania, kontur Xray)
    this.a.c.zIndex = this.flying ? FLY_Z : grid.inGateZone(this.u, this.v, this.upper) ? GATE_TOP : z + (this.seat?.front && this.sitting ? 100 : 0);
    const swim = this.swimming && !this.dead && !this.boating;
    // klatki z paczki akcji (pływanie: unoszenie się 4 kl./s, kraul 7 kl./s; ścinanie: 7 klatek o różnym czasie)
    const has = (n: string) => !('has' in this.sheet) || (this.sheet as { has(n: string): boolean }).has(n);
    const swimPack = swim && this.eightDir && has(`hero_${this.dir}_swim0`);
    this.chopHit = false;
    if (swimPack) {
      this.swimT += dt;
      this.frameName = this.moving ? `hero_${this.dir}_swim${Math.floor(this.swimT * 7) % 8}` : `hero_${this.dir}_swimidle${Math.floor(this.swimT * 4) % 4}`;
      this.sheet.setFrame(this.a.s, this.frameName);
      this.a.s.scale.x = 1;
    } else if (this.fishFrame >= 0 && !this.dead && this.eightDir && has(`hero_${this.dir}_fish0`)) {
      this.frameName = `hero_${this.dir}_fish${this.fishFrame}`;
      this.sheet.setFrame(this.a.s, this.frameName);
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
    shadow.visible = !swim && !this.boating && !this.flying && !(this.tpFrame >= 2 && this.tpFrame <= 5);   // cień – nie na wodzie ani w słupie światła teleportu; w skoku maleje
    shadow.y = Math.round(this.shadowDy);
    const sh = shadowFor(this.jumpZ);
    shadow.alpha = this.jumpZ > 0 ? sh.alpha / 0.45 : 1;
    shadow.scale.set(this.jumpZ > 0 ? sh.scale : 1);
    this.a.s.y = (swim && !swimPack ? SWIM_SINK + Math.round(Math.sin(t * 3)) : this.boating ? this.boatSeat[1] : this.seat && this.sitting ? -this.seat.lift : 0) - this.jumpZ - (this.flying?.lift ?? 0);
    this.a.s.x = this.boating ? this.boatSeat[0] : 0;
    // w siodle: koń za i przed postacią, postać od pasa w górę
    let rise = 0;
    const seatAt = this.riding && !this.dead ? this.mount.draw(this.riding.kind, this.dir, this.moving, this.riding.canter, this.walkDist, t, this.sheet as CharSheet, this.rideRace) : null;
    if (seatAt && this.riding) {
      this.frameName = riderFrame(this.frameName, this.sheet);
      this.sheet.setFrame(this.a.s, this.frameName);
      this.a.s.position.set(seatAt[0], seatAt[1]);
      rise = -seatAt[1];
      shadow.scale.set(this.riding.kind === 'pony' ? 1.5 : 1.9);
    } else this.mount.hide();
    this.rideLift = rise;
    // znacznik nad głową: na siedzisku razem z uniesieniem postaci, nad niższą (siedzącą) głową
    const seatUp = this.seat && this.sitting ? this.seat.lift - 16 : 0;
    this.headMark.position.set(0, ((this.sheet as { markY?: number }).markY ?? -74) - seatUp - rise - (this.flying?.lift ?? 0) + (swim ? (swimPack ? 48 : SWIM_SINK) : 0) + Math.round(Math.sin(t * 4)));
    this.mask.visible = !!this.disguise && !this.dead;
    if (this.disguise) this.mask.texture = this.disguise;
    this.a.s.visible = !this.mask.visible;
    if (this.mask.visible) this.headMark.visible = false;
    this.updateRoll(has);
    this.updateLevelUp(dt);
  }

  /** przewrót: przykucnięcie (jump0), cztery ćwierćobroty klatki wokół środka ciała (bez rozmycia pikseli), przykucnięcie */
  private updateRoll(has: (n: string) => boolean) {
    const s = this.a.s, k = this.rollK;
    if (k < 0 || this.dead || this.swimming || this.boating) {
      if (s.rotation !== 0) s.rotation = 0;
      return;
    }
    if (has(`hero_${this.dir}_jump0`)) { this.frameName = `hero_${this.dir}_jump0`; this.sheet.setFrame(s, this.frameName); }
    const q = k < 0.12 || k > 0.88 ? 0 : Math.min(4, 1 + Math.floor(((k - 0.12) / 0.76) * 4)) % 4;
    const th = this.rollDir * q * Math.PI / 2, hc = 20;                  // obrót wokół środka ciała (hc nad stopami)
    s.rotation = th;
    s.x += -hc * Math.sin(th);
    s.y += -hc + hc * Math.cos(th);
  }

  private updateLevelUp(dt: number) {
    const fx = this.lvlFx;
    const k = fx && this.lvlT >= 0 && !this.dead ? levelUpFrame(fx, this.lvlT) : -1;
    if (k < 0) {
      this.lvlT = -1;
      for (const sp of [this.lvlBack, this.lvlFront, this.lvlGlow]) sp.visible = false;
      return;
    }
    this.lvlT += dt;
    const d = fx!.back[this.dir] ? this.dir : 'S';
    this.lvlBack.texture = fx!.back[d][k];
    this.lvlFront.texture = fx!.front[d][k];
    this.lvlBack.visible = this.lvlFront.visible = true;
    // złota poświata: addytywna kopia bieżącej klatki postaci
    const s = this.a.s, g = this.lvlGlow;
    g.texture = s.texture;
    g.anchor.copyFrom(s.anchor);
    g.position.copyFrom(s.position);
    g.scale.copyFrom(s.scale);
    g.alpha = GLOW[k] ?? 0;
    g.visible = g.alpha > 0 && s.visible;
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

/** NPC we wnętrzu: kupiec, karczmarz, karczmarka (chodzi po trasie), bard (gra na lutni) */
export interface NpcDef {
  name: string;
  u: number; v: number;
  /** wysokość podłogi (NPC może stać poza siatką chodzenia, np. za ladą albo na scenie) */
  h: number;
  /** postać z paczki assets/art/npc (karczmarz, karczmarka, sklepikarz, bard); bez paczki – generator */
  pack?: NpcName;
  role?: 'shop' | 'inn' | 'talk' | 'game';
  /** postać z paczki ras zamiast paczki NPC (Dagastus – nieumarły czarodziej); pliki wczytuje main.ts przed wejściem */
  look?: PackLook;
  /** wygląd mieszkańca Tornemii (chars/cityfolk.ts → LOOKS): rady ras; wczytuje main.ts przed wejściem */
  city?: string;
  /** kierunek patrzenia, gdy gracz jest daleko */
  face?: [number, number];
  /** gra na lutni (bard): pętla gry, co jakiś czas śpiew */
  /** play – bard z lutnią; pipe – Strider pyka fajkę na krześle (krzesło w klatkach) */
  anim?: 'play' | 'pipe';
  /** trasa: punkty (u, v, postój w s) i prędkość (jednostki świata / s) */
  route?: { pts: [number, number, number][]; speed: number };
  /** za ladą (u < behind.u) postać jest rysowana pod ladą (zIndex poniżej obiektu o głębokości behind.z) */
  behind?: { u: number; v1?: number; z: number };
  /** stoi na podeście (scena): rysowany nad obiektem o głębokości above */
  above?: number;
  lines?: string[];
  /** okrzyki co minutę (Strider zaprasza do gry) – kolejno, z dymkiem i na czacie */
  shouts?: string[];
}

/** czasy klatek pykania fajki (paczka npc_tropiciel: odpoczynek, uniesienie, zaciągnięcie, wydmuchnięcie) */
const PIPE_T = [0.5, 0.5, 0.14, 0.14, 0.24, 0.24, 0.14, 0.18, 0.2, 0.26];
const PIPE_SUM = PIPE_T.reduce((a, b) => a + b, 0);
/** klatka cyklu fajki; między cyklami dłuższy odpoczynek (klatki 0–1 przez 3 s) */
function pipeFrame(at: number): number {
  let t = at % (PIPE_SUM + 3);
  if (t < 3) return Math.floor(t / 0.5) % 2;
  t -= 3;
  for (let k = 0; k < PIPE_T.length; k++) { if (t < PIPE_T[k]) return k; t -= PIPE_T[k]; }
  return 0;
}

export class Npc {
  frameName = '';
  private readonly a: Actor;
  readonly sheet: CharSheet;
  readonly label: Text;
  private readonly e8: boolean;
  u: number;
  v: number;
  private face: [number, number];
  private ri = 0;
  private wait = 0.5;
  private dist = 0;
  private moving = false;
  line = 0;
  /** rozmawia – stoi w miejscu i patrzy na gracza */
  hold = false;

  constructor(atlas: Atlas, layer: Container, readonly def: NpcDef) {
    const pack = def.city ? citySheet(def.city) : def.look ? packSheet(def.look, { weapon: 1 }) : def.pack ? npcSheet(def.pack) : null;
    const none = { weapon: 0, shield: 0, armor: 0, helm: 0, boots: 0, gloves: 0 };
    this.sheet = pack ?? new CharSheet(def.role === 'inn'
      ? { race: 'human', cls: 'warrior', hair: 'bald', build: 'stocky', beard: 'long', gear: none }
      : { race: 'human', cls: 'warrior', hair: 'brown', build: 'stocky', beard: 'mustache', gear: none });
    this.e8 = !!pack;
    this.u = def.u; this.v = def.v;
    this.face = def.face ?? [1, 1];
    if (def.route) this.ri = 1 % def.route.pts.length;      // stoi w pierwszym punkcie trasy – idzie do drugiego
    this.a = makeActor(atlas, layer, 1);
    this.label = nameLabel(def.name);
    this.a.c.addChild(this.label);
  }

  get name() { return this.def.name; }
  get role() { return this.def.role ?? 'talk'; }
  get view(): Container { return this.a.c; }
  get body(): Sprite { return this.a.s; }

  /** krok trasy (karczmarka): idzie prosto do kolejnego punktu, stoi w nim pause s; gracz na drodze – czeka */
  private walk(dt: number, hero: [number, number]) {
    const r = this.def.route!;
    this.moving = false;
    if (this.wait > 0) { this.wait -= dt; return; }
    const [tu, tv, pause] = r.pts[this.ri];
    const du = tu - this.u, dv = tv - this.v, d = Math.hypot(du, dv);
    const hu = hero[0] - this.u, hv = hero[1] - this.v;
    if (Math.hypot(hu, hv) < 26 && hu * du + hv * dv > 0) { this.face = [hu, hv]; return; }
    const sp = r.speed * dt;
    if (d > 0.01) this.face = [du, dv];
    if (d <= sp) {
      this.u = tu; this.v = tv; this.dist += d;
      this.ri = (this.ri + 1) % r.pts.length;
      this.wait = pause;
    } else { this.u += (du / d) * sp; this.v += (dv / d) * sp; this.dist += sp; }
    this.moving = true;
  }

  /** hero – pozycja gracza (lokalnie we wnętrzu): stojący NPC w pobliżu zwraca się do niego */
  update(grid: WorldGrid, at: number, dt = 0, hero: [number, number] = [1e9, 1e9]) {
    if (this.def.route && !this.hold) this.walk(dt, hero);
    else this.moving = false;
    let name: string;
    if (!this.e8) name = `hero_SE_idle${Math.floor(at * 1.4) % 2}`;
    else if (this.def.anim === 'play') {
      // bard: gra na lutni (7 kl./s), co 14 s śpiewa przez 6 s; patrzy na salę
      const sing = at % 14 > 8;
      name = `hero_${this.dirOf(this.def.face ?? [1, 0])}_${sing ? 'sing' : 'play'}${Math.floor(at * 7) % 4}`;
    } else if (this.def.anim === 'pipe') {
      // Strider: cykl pykania fajki na siedząco (czasy klatek z paczki), patrzy w stronę stołu
      name = `hero_${this.dirOf(this.def.face ?? [1, 0])}_sit${pipeFrame(at)}`;
    } else {
      const near = Math.hypot(hero[0] - this.u, hero[1] - this.v) < 200;
      if (!this.moving && near) this.face = [hero[0] - this.u, hero[1] - this.v];
      else if (!this.moving && !this.def.route) this.face = this.def.face ?? [1, 1];
      const dir = this.dirOf(this.face);
      name = this.moving ? `hero_${dir}_walk${Math.floor(this.dist / 9) % 4}` : `hero_${dir}_idle${Math.floor(at * 1.4) % 2}`;
    }
    if (name !== this.frameName) { this.frameName = name; this.sheet.setFrame(this.a.s, name); }
    const [x, y] = grid.toScreenAt(this.u, this.v, this.def.h);
    this.a.c.position.set(Math.round(x), Math.round(y));
    let z = actorZ(this.u, this.v);
    const b = this.def.behind;
    if (b && this.u < b.u && this.v < (b.v1 ?? 1e9)) z = Math.min(z, b.z * 10 - 1);
    if (this.def.above != null) z = Math.max(z, this.def.above * 10 + 6);
    this.a.c.zIndex = z;
  }

  private dirOf(f: [number, number]) {
    const [sdx, sdy] = screenDir(f[0], f[1]);
    const oct = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
    return DIR8[oct];
  }

  /** czy punkt widoku (kursor) jest nad postacią */
  hit(wx: number, wy: number) {
    const c = this.a.c;
    return Math.abs(wx - c.x) <= 16 && wy <= c.y + 2 && wy >= c.y - 58;
  }

  /** kolejna kwestia */
  speak(): string { const l = this.def.lines ?? ['Hello, traveller!']; return l[this.line++ % l.length]; }

  destroy() { this.a.c.destroy({ children: true }); }
}
