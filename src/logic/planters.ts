import { BALANCE } from '../data/balance';

/** Kwiaty z donic: F przy donicy zrywa bukiet, donica zostaje pusta i odrasta po BALANCE.flowerRegrow s. Bez grafiki. */
export class PlanterState {
  /** id donicy → sekundy do odrośnięcia */
  private readonly empty = new Map<string, number>();

  isEmpty(id: string): boolean { return this.empty.has(id); }

  /** zerwanie kwiatów; false, gdy donica jest pusta */
  pick(id: string): boolean {
    if (this.empty.has(id)) return false;
    this.empty.set(id, BALANCE.flowerRegrow);
    return true;
  }

  /** upływ czasu; zwraca id donic, w których kwiaty właśnie odrosły */
  update(dt: number): string[] {
    const grown: string[] = [];
    for (const [id, t] of this.empty) {
      if (t - dt <= 0) { this.empty.delete(id); grown.push(id); } else this.empty.set(id, t - dt);
    }
    return grown;
  }
}
