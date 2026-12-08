import { PlanterState } from '../logic/planters';
import type { PlanterRef, World } from '../world/world';

/** Donice z kwiatami w świecie: stan (logika w src/logic/planters.ts) → klatka sprite'a planter{k} / planter_e{k} */
export class PlanterManager {
  readonly state = new PlanterState();
  constructor(private readonly world: World) {}

  isEmpty(p: PlanterRef): boolean { return this.state.isEmpty(p.id); }

  /** zerwanie kwiatów; false, gdy donica jest pusta */
  pick(p: PlanterRef): boolean {
    if (!this.state.pick(p.id)) return false;
    this.sync();
    return true;
  }

  update(dt: number) {
    this.state.update(dt);
    this.sync();
  }

  /** klatki donic wczytanych komórek wg stanu (także po wczytaniu komórki na nowo) */
  private sync() {
    for (const p of this.world.planterRefs()) {
      const want = this.state.isEmpty(p.id) ? `planter_e${p.k}` : `planter${p.k}`;
      if (p.s.label !== want) { this.world.setFrame(p.s, want); p.s.label = want; }
    }
  }
}
