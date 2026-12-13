// Zasady wsiadania do łodzi (czysta logika – w etapie 2 sprawdza ją serwer).
// - właściciel wsiada pierwszy i zawsze steruje (crew[0]);
// - do cudzej łodzi wsiada się tylko, gdy łódź jest co najmniej 2-osobowa, właściciel jest w drużynie z wsiadającym
//   i już siedzi w łodzi, a jest wolne miejsce;
// - wysiadka właściciela wysadza całą załogę (łódź bez sternika nie płynie).

export interface BoatCrew {
  owner: string;
  /** liczba miejsc (łódź wiosłowa – 2) */
  capacity: number;
  /** kto siedzi w łodzi; crew[0] = sternik = właściciel */
  crew: string[];
}

/** miejsca w łodzi wiosłowej (paczka 05_lodzie: wioślarz i pasażer) */
export const ROWBOAT_SEATS = 2;

export const newCrew = (owner: string, capacity = ROWBOAT_SEATS): BoatCrew => ({ owner, capacity, crew: [] });

export type BoardCheck = { ok: true } | { ok: false; reason: string };

/** czy `who` może wsiąść; `party` – członkowie drużyny wsiadającego (bez niego samego) */
export function canBoard(b: BoatCrew, who: string, party: readonly string[] = []): BoardCheck {
  if (b.crew.includes(who)) return { ok: false, reason: 'You are already in the boat' };
  if (who === b.owner) return { ok: true };
  if (b.capacity < 2) return { ok: false, reason: 'This is not your boat' };
  if (!party.includes(b.owner)) return { ok: false, reason: "You must be in the owner's party to board" };
  if (!b.crew.includes(b.owner)) return { ok: false, reason: 'The owner must get in first' };
  if (b.crew.length >= b.capacity) return { ok: false, reason: 'The boat is full' };
  return { ok: true };
}

/** wsiadanie (po canBoard): właściciel zawsze na miejscu sternika */
export function board(b: BoatCrew, who: string, party: readonly string[] = []): BoardCheck {
  const c = canBoard(b, who, party);
  if (!c.ok) return c;
  if (who === b.owner) b.crew.unshift(who); else b.crew.push(who);
  return c;
}

/** wysiadanie; zwraca wszystkich, którzy opuszczają łódź (właściciel – cała załoga) */
export function leave(b: BoatCrew, who: string): string[] {
  if (!b.crew.includes(who)) return [];
  if (who === b.owner) { const all = b.crew; b.crew = []; return all; }
  b.crew = b.crew.filter((n) => n !== who);
  return [who];
}

/** kto steruje: tylko właściciel, gdy siedzi w łodzi */
export const helmsman = (b: BoatCrew): string | null => (b.crew[0] === b.owner ? b.owner : null);
