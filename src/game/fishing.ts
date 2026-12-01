// Łowienie ryb: łowiska w morzu i strumieniu (world.json → fishing), kręgi na wodzie w miejscu łowiska, 6 s łowienia
// wędką (klatki hero_<DIR>_fish0..18 – src/chars/fishing.ts), wynik losowany na starcie ze Szczęścia (logic/fishing.ts).
import { Graphics, type Container } from 'pixi.js';
import { FISH_CATCH, FISH_ESCAPE, FISH_FRAME_TIME } from '../chars/fishing';
import { BALANCE } from '../data/balance';
import type { World } from '../world/world';
import { depthOf } from '../world/view';

export interface FishSpot { u: number; v: number; h: number; /** wymagany poziom łowienia */ lvl: number }
interface Active {
  spot: FishSpot; seq: number[]; t: number; caught: boolean | null; /** tempo (minigierka trafiona – ×2) */ speed: number;
  /** losowanie wyniku (po minigierce – trafienie zwiększa szansę) */ decide: () => boolean;
}
/** wspólny początek osi złowionej i uciekłej ryby (zarzut, czekanie, branie, zacięcie) – wynik musi zapaść przed jego końcem */
const PREFIX = FISH_CATCH.findIndex((v, i) => FISH_ESCAPE[i] !== v);
const PREFIX_T = FISH_CATCH.slice(0, PREFIX).reduce((a, i) => a + FISH_FRAME_TIME[i], 0);

export class FishingManager {
  active: Active | null = null;
  private readonly marks: Graphics[];
  private t = 0;

  constructor(layer: Container, private readonly world: World, readonly spots: FishSpot[]) {
    this.marks = spots.map(() => { const g = new Graphics(); layer.addChild(g); return g; });
  }

  /** najbliższe łowisko w zasięgu (globalne teksele) */
  near(gu: number, gv: number): FishSpot | null {
    let best: FishSpot | null = null, bd: number = BALANCE.fishing.range;
    for (const s of this.spots) { const d = Math.hypot(s.u - gu, s.v - gv); if (d < bd) { bd = d; best = s; } }
    return best;
  }

  /** zarzut; wynik losuje decide() – po minigierce (resolve) albo najpóźniej przed końcem zacięcia */
  start(spot: FishSpot, decide: () => boolean) { this.active = { spot, seq: FISH_CATCH, t: 0, caught: null, speed: 1, decide }; }
  resolve() {
    const a = this.active;
    if (!a || a.caught != null) return;
    a.caught = a.decide();
    a.seq = a.caught ? FISH_CATCH : FISH_ESCAPE;
  }
  /** minigierka trafiona: łowienie dwa razy szybciej */
  hurry() { if (this.active) this.active.speed = 2; }
  cancel() { this.active = null; }

  /** klatka łowienia (indeks klatki paczki) albo -1 */
  frame(): number {
    const a = this.active;
    if (!a) return -1;
    let acc = 0;
    for (const i of a.seq) { acc += FISH_FRAME_TIME[i]; if (a.t < acc) return i; }
    return a.seq[a.seq.length - 1];
  }

  /** postęp łowienia; zwraca wynik po zakończeniu (true – złowiona, false – uciekła), inaczej null */
  update(dt: number): boolean | null {
    this.t += dt;
    this.drawMarks();
    const a = this.active;
    if (!a) return null;
    a.t += dt * a.speed;
    if (a.caught == null && a.t >= PREFIX_T - 0.05) this.resolve();
    const len = a.seq.reduce((s, i) => s + FISH_FRAME_TIME[i], 0);
    if (a.t < len) return null;
    this.active = null;
    return !!a.caught;
  }

  /** łowiska widoczne na wodzie: rozchodzące się kręgi i co jakiś czas pluśnięcie ryby */
  private drawMarks() {
    const C = this.world.size;
    this.spots.forEach((s, k) => {
      const g = this.marks[k];
      const on = !this.world.inInterior && this.world.isLoaded(Math.floor(s.u / C), Math.floor(s.v / C));
      g.visible = on;
      if (!on) return;
      const [x, y] = this.world.toScreenGlobalH(s.u, s.v, s.h);
      g.position.set(Math.round(x), Math.round(y));
      g.zIndex = Math.round(depthOf(s.u - this.world.cx * C, s.v - this.world.cy * C)) * 10 - 40;
      g.clear();
      const t = this.t + k * 1.7;
      for (let i = 0; i < 3; i++) {
        const p = ((t * 0.45 + i / 3) % 1), r = 4 + p * 14;
        g.ellipse(0, 0, Math.round(r), Math.round(r * 0.42)).stroke({ color: 0xd2ecf6, width: 1, alpha: 0.75 * (1 - p) });
      }
      // ryba wyskakuje co ok. 5 s
      const j = (t % 5.3) / 0.5;
      if (j < 1) {
        const fx = Math.round(-6 + j * 12), fy = Math.round(-Math.sin(j * Math.PI) * 9);
        g.rect(fx - 2, fy - 1, 5, 2).fill(0x5482a0);
        g.rect(fx - 2, fy - 1, 5, 1).fill(0x96c4d6);
        g.rect(fx + (j < 0.5 ? 3 : -3), fy - 1, 1, 2).fill(0x284660);
      }
    });
  }
}
