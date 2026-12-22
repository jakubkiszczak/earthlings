// Nawigacja do zadania: kilka bladych żółtych strzałek na ziemi, płynących od stóp bohatera w stronę następnego kroku.
import { Graphics } from 'pixi.js';

const N = 4, FROM = 46, GAP = 26, SPEED = 22, ALPHA = 0.42;

export class QuestGuide {
  readonly g = new Graphics();
  private t = 0;
  constructor() { this.g.zIndex = 1e9 - 5; this.g.visible = false; }

  /** p – stopy bohatera, to – cel (null – brak nawigacji), screen – rzut punktu komórki na obraz na wysokości bohatera */
  update(dt: number, p: [number, number], to: [number, number] | null, screen: (u: number, v: number) => [number, number]) {
    const d = to ? Math.hypot(to[0] - p[0], to[1] - p[1]) : 0;
    this.g.visible = !!to && d > FROM + 20;
    if (!this.g.visible) return;
    this.t = (this.t + dt * SPEED) % GAP;
    const e: [number, number] = [(to![0] - p[0]) / d, (to![1] - p[1]) / d], end = FROM + N * GAP;
    this.g.clear();
    for (let i = 0; i < N; i++) {
      const s = FROM + i * GAP + this.t;
      if (s > d - 10) break;
      const a = ALPHA * Math.min(1, (s - FROM) / GAP, (end - s) / GAP);
      const P = (along: number, side: number) => { const [x, y] = screen(p[0] + e[0] * (s + along) - e[1] * side, p[1] + e[1] * (s + along) + e[0] * side); return [Math.round(x), Math.round(y)]; };
      this.g.poly([P(8, 0), P(-4, 9), P(0, 0), P(-4, -9)].flat()).fill({ color: 0xffd84a, alpha: a });
    }
  }
}
