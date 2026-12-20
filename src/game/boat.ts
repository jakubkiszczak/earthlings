// Łódź wiosłowa (paczka 05_lodzie, assets/art/boats/): zwój „<Klasa> Rowboat” w plecaku. Klik przy wodzie – ekwipunek
// się zamyka, 10 s rozwijania zwoju (przerywa cios potwora i ruch), potem łódź pojawia się na wodzie przy brzegu (pusta,
// „moored”). Wsiadanie i wysiadanie – przytrzymanie F przez 3 s (także na środku morza: z łodzi do wody i z wody do łodzi).
// W łodzi: WSAD tylko po wodzie, bez walki, skoku i uniku; wiosła pracują tylko w ruchu, w miejscu leżą w wodzie.
// Ponowny klik w zwój – zwinięcie. Wytrzymałość wg klasy (BOAT_CLASSES.durability × BALANCE.boat.hp); zniszczona –
// animacja rozpadu, zwój przepada, bohater ląduje w wodzie.
import { Texture, Rectangle, Container, Sprite } from 'pixi.js';
import { assetUrl } from '../assets';
import { BALANCE } from '../data/balance';
import { BOAT_CLASSES } from '../logic/shipyard';
import type { Hero } from '../entities/actors';
import { newCrew, board as crewBoard, leave as crewLeave, type BoatCrew, type BoardCheck } from '../logic/boarding';

const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
interface BoatMeta {
  cell: [number, number]; anchor: [number, number]; frames: number; frame_times: number[];
  animations: { sail: number[]; destroy: number[] };
  crew_slots_px_per_frame: Record<string, ([number, number][] | null)[]>;
}

/** klasa łodzi ze zwoju rowboat1..4 (0 – Flimsy … 3 – Masterwork) */
export const boatClassOfItem = (id: string) => Math.max(0, Math.min(3, Number(id.replace(/\D/g, '')) - 1 || 0));
export const isBoatItem = (id: string | null | undefined) => !!id && /^rowboat[1-4]$/.test(id);

export class Boat {
  private meta: BoatMeta | null = null;
  private back: Record<string, Texture[]> = {};
  private front: Record<string, Texture[]> = {};
  /** stan: brak, rozwijanie zwoju (czas), pusta na wodzie, z bohaterem, rozpad */
  state: 'none' | 'unpack' | 'moored' | 'on' | 'sink' = 'none';
  /** pusta łódź na wodzie: pozycja globalna (teksele świata) i kierunek */
  g: [number, number] = [0, 0];
  dir = 'S';
  /** pusta łódź – osobne sprite'y w warstwie świata (tył + przód) */
  readonly moored = new Container();
  private readonly mBack = new Sprite();
  private readonly mFront = new Sprite();
  unpackT = 0;
  item = '';
  hp = 0;
  hpMax = 0;
  private t = 0;
  private sinkT = 0;
  /** właściciel i załoga (src/logic/boarding.ts) – właściciel wsiada pierwszy i steruje */
  crew: BoatCrew = newCrew('');
  /** imię bohatera (właściciela łodzi rozwiniętej z jego zwoju) */
  heroName = '';
  constructor(private readonly hero: Hero) {
    this.moored.addChild(this.mBack, this.mFront);
    this.moored.visible = false;
  }

  async load() {
    try {
      const m = (await (await fetch(assetUrl('art/boats/lodzie.json'))).json()) as { boats: Record<string, BoatMeta> };
      this.meta = m.boats['1'];
      const [W, H] = this.meta.cell;
      const cut = async (url: string) => {
        const img = new Image();
        img.src = assetUrl(url);
        await img.decode();
        const base = Texture.from(img);
        base.source.scaleMode = 'nearest';
        return Array.from({ length: this.meta!.frames }, (_, k) => new Texture({ source: base.source, frame: new Rectangle(k * W, 0, W, H) }));
      };
      await Promise.all(DIRS.map(async (d) => {
        this.back[d] = await cut(`art/boats/lodz_1_${d}.png`);
        this.front[d] = await cut(`art/boats/lodz_1_${d}_przod.png`);
      }));
      for (const s of [this.hero.boatBack, this.hero.boatFront, this.mBack, this.mFront]) s.anchor.set(this.meta.anchor[0] / W, this.meta.anchor[1] / H);
    } catch (e) { console.warn('Łodzie niedostępne', e); }
  }

  get ready() { return !!this.meta; }
  get busy() { return this.state !== 'none'; }

  /** start rozwijania zwoju: at – miejsce na wodzie (globalnie), gdzie pojawi się łódź */
  startUnpack(item: string, at: [number, number]) {
    this.item = item;
    this.g = at;
    this.state = 'unpack';
    this.unpackT = 0;
  }
  cancelUnpack() { if (this.state === 'unpack') this.state = 'none'; }

  /** koniec rozwijania: pusta łódź na wodzie (bohater wsiada sam – F) */
  launch(dir: string) {
    const k = boatClassOfItem(this.item);
    this.hpMax = this.hp = Math.round(BALANCE.boat.hp * BOAT_CLASSES[k].durability);
    this.state = 'moored';
    this.dir = dir;
    this.crew = newCrew(this.heroName);
  }
  /** czy bohater może wsiąść (prototyp solo: drużyna pusta) */
  boardCheck(party: readonly string[] = []): BoardCheck {
    const c = { ...this.crew, crew: [...this.crew.crew] };
    return crewBoard(c, this.heroName, party);
  }

  /** wsiadanie: bohater do łodzi (zwraca globalne miejsce łodzi) */
  board(): [number, number] {
    crewBoard(this.crew, this.heroName);
    this.state = 'on';
    this.hero.boating = true;
    this.hero.dir = this.dir;
    this.moored.visible = false;
    return this.g;
  }

  /** wysiadanie: łódź zostaje pusta na wodzie w miejscu bohatera (g – globalnie) */
  leave(g: [number, number]) {
    crewLeave(this.crew, this.heroName);
    this.state = 'moored';
    this.g = g;
    this.dir = this.hero.dir;
    this.hero.boating = false;
    this.hide();
  }

  /** zwinięcie (zwój zostaje w plecaku) */
  pack() {
    this.state = 'none';
    this.hero.boating = false;
    this.hide();
    this.moored.visible = false;
  }

  /** obrażenia łodzi; true – rozpadła się */
  damage(n: number): boolean {
    if (this.state !== 'on') return false;
    this.hp = Math.max(0, this.hp - n);
    if (this.hp > 0) return false;
    this.state = 'sink';
    this.sinkT = 0;
    this.hero.boating = false;
    return true;
  }

  /** łódź innego gracza: klatki dla kierunku i fazy wiosła (−1 – w miejscu), kotwica i miejsce na ławce; null – brak grafik */
  look(d: string, k: number): { back: Texture; front: Texture; anchor: [number, number]; seat: [number, number] } | null {
    const m = this.meta;
    if (!m || !this.back[d] || !this.front[d]) return null;
    const f = k < 0 ? this.restFrame : m.animations.sail[k % m.animations.sail.length], s = m.crew_slots_px_per_frame[d]?.[f]?.[0] ?? [0, -4];
    return { back: this.back[d][f], front: this.front[d][f], anchor: [m.anchor[0] / m.cell[0], m.anchor[1] / m.cell[1]], seat: [Math.round(s[0]), Math.round(s[1]) + BALANCE.boat.seatDrop] };
  }

  private hide() { this.hero.boatBack.visible = this.hero.boatFront.visible = false; }

  /** klatka „wiosła w wodzie” (napęd – pióra zanurzone) */
  private get restFrame() { return this.meta!.animations.sail[1]; }

  /** pusta łódź: pozycja na ekranie (x, y) i głębia z gry; null – poza bieżącą komórką */
  updateMoored(t: number, place: ((gu: number, gv: number) => [number, number, number] | null) | null) {
    const m = this.meta;
    const p = m && this.state === 'moored' && place ? place(this.g[0], this.g[1]) : null;
    this.moored.visible = !!p;
    if (!p || !m) return;
    const d = (DIRS as readonly string[]).includes(this.dir) ? this.dir : 'S', f = this.restFrame;
    this.mBack.texture = this.back[d][f];
    this.mFront.texture = this.front[d][f];
    this.moored.position.set(p[0], p[1] + Math.round(Math.sin(t * 1.6)));   // kołysanie na fali
    this.moored.zIndex = p[2];
  }

  /** klatki łodzi i miejsce bohatera na ławce */
  update(dt: number) {
    const m = this.meta, h = this.hero;
    if (!m || (this.state !== 'on' && this.state !== 'sink')) { this.hide(); h.rowK = -1; return; }
    const d = (DIRS as readonly string[]).includes(h.dir) ? h.dir : 'S';
    if (this.state === 'sink') {
      this.sinkT += dt;
      const ds = m.animations.destroy;
      let acc = 0, f = ds[ds.length - 1];
      for (const k of ds) { acc += m.frame_times[k]; if (this.sinkT < acc) { f = k; break; } }
      h.boatBack.texture = this.back[d][f];
      h.boatBack.y = h.boatFront.y = 0;
      h.boatBack.visible = true;
      h.boatFront.visible = false;
      h.boatBack.alpha = h.boatFront.alpha = this.sinkT > acc ? Math.max(0, 1 - (this.sinkT - acc) / 1.5) : 1;
      if (this.sinkT > acc + 1.5) { this.state = 'none'; this.hide(); h.boatBack.alpha = 1; }
      return;
    }
    // wiosłowanie: pętla 4 klatek tylko w ruchu (dłuższy, spokojniejszy cykl); w miejscu wiosła leżą w wodzie (klatka napędu)
    const sail = m.animations.sail;
    let f = this.restFrame, k4 = -1;
    if (h.moving) {
      this.t += dt * 0.6;
      let acc = 0;
      const tot = sail.reduce((s, k) => s + m.frame_times[k], 0);
      const tt = this.t % tot;
      for (const [i, k] of sail.entries()) { acc += m.frame_times[k]; if (tt < acc) { f = k; k4 = i; break; } }
    } else this.t = 0;
    h.rowK = k4;
    h.boatBack.texture = this.back[d][f];
    h.boatFront.texture = this.front[d][f];
    h.boatBack.visible = h.boatFront.visible = true;
    h.boatBack.alpha = h.boatFront.alpha = 1;
    const slot = m.crew_slots_px_per_frame[d]?.[f]?.[0] ?? [0, -4];
    // w miejscu – lekkie kołysanie całej łodzi z bohaterem
    const bob = h.moving ? 0 : Math.round(Math.sin(performance.now() / 1000 * 1.6));
    h.boatSeat = [Math.round(slot[0]), Math.round(slot[1]) + BALANCE.boat.seatDrop + bob];
    h.boatBack.y = h.boatFront.y = bob;
  }
}


