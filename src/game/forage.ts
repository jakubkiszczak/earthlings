// Muchomory (cmentarzysko) i krzaki z jagodami (las na zachód od Stilden) w świecie – quest „The Stone Face”.
// Stan: src/logic/forage.ts; miejsca: src/data/foragespots.ts (tools/forage_spots.py); grafiki z atlasu
// (toad{k}, berry{k} / berry_e{k} – tools/quest_props.py). Stawiane kodem, bez przeliczania komórek (jak złoża rudy).
import type { Container, Sprite } from 'pixi.js';
import { BERRY_SPOTS, TOAD_SPOTS } from '../data/foragespots';
import { newForage, pickBerries, pickToad, tickForage, type ForageState } from '../logic/forage';
import type { Rng } from '../logic/combat';
import type { Atlas } from '../render/atlas';
import { depthOf } from '../world/view';
import type { World } from '../world/world';

const BASE = 48;
export interface ForageRef { kind: 'toad' | 'berry'; i: number; gu: number; gv: number }

export class ForageManager {
  readonly state: ForageState;
  private readonly toads = new Map<number, Sprite>();
  private readonly bushes: Sprite[] = [];

  constructor(private readonly world: World, private readonly atlas: Atlas, private readonly layer: Container, private readonly rng: Rng) {
    this.state = newForage(TOAD_SPOTS.length, rng);
    for (const [, , k] of BERRY_SPOTS) {
      const s = atlas.sprite(`berry${k}`);
      s.label = `berry${k}`;
      layer.addChild(s);
      this.bushes.push(s);
    }
  }

  /** muchomory i krzaki z jagodami (do interakcji F) */
  refs(): ForageRef[] {
    if (this.world.inInterior) return [];
    const out: ForageRef[] = this.state.toads.map((i) => ({ kind: 'toad' as const, i, gu: TOAD_SPOTS[i][0], gv: TOAD_SPOTS[i][1] }));
    BERRY_SPOTS.forEach(([gu, gv], i) => { if (!this.state.picked.has(i)) out.push({ kind: 'berry', i, gu, gv }); });
    return out;
  }

  /** zebranie; false – już nie ma */
  pick(r: ForageRef): boolean {
    if (r.kind === 'toad') {
      if (!pickToad(this.state, r.i)) return false;
      this.toads.get(r.i)?.destroy();
      this.toads.delete(r.i);
      return true;
    }
    return pickBerries(this.state, r.i);
  }

  /** co klatkę: nowe muchomory, odrost jagód, położenie i widoczność; hero – pozycja globalna */
  update(dt: number, hero: [number, number]) {
    tickForage(this.state, dt, TOAD_SPOTS.length, this.rng, (i) => Math.hypot(TOAD_SPOTS[i][0] - hero[0], TOAD_SPOTS[i][1] - hero[1]) < 200);
    for (const i of this.state.toads) if (!this.toads.has(i)) {
      const s = this.atlas.sprite(`toad${TOAD_SPOTS[i][2]}`);
      this.layer.addChild(s);
      this.toads.set(i, s);
    }
    const C = this.world.size, inside = this.world.inInterior;
    const place = (s: Sprite, gu: number, gv: number) => {
      const on = !inside && this.world.isLoaded(Math.floor(gu / C), Math.floor(gv / C));
      s.visible = on;
      if (!on) return;
      const [x, y] = this.world.toScreenGlobalH(gu, gv, this.world.heightGlobal(gu, gv) || BASE);
      s.position.set(Math.round(x), Math.round(y));
      s.zIndex = Math.round(depthOf(gu - this.world.cx * C, gv - this.world.cy * C)) * 10 + 1;
    };
    for (const [i, s] of this.toads) place(s, TOAD_SPOTS[i][0], TOAD_SPOTS[i][1]);
    BERRY_SPOTS.forEach(([gu, gv, k], i) => {
      const s = this.bushes[i];
      const want = this.state.picked.has(i) ? `berry_e${k}` : `berry${k}`;
      if (s.label !== want) { this.atlas.setFrame(s, want); s.label = want; }
      place(s, gu, gv);
    });
  }
}
