// Przypisania akcji do przycisków myszy i klawiszy tacy (sterowanie WSAD). Czysta logika – bez grafiki i DOM.
// Akcje: zwykły atak, umiejętności klasy, unik, siad, mikstury, broń z plecaka (zmiana broni).
import type { ClassId, Race } from './character';
import { skillsOf, type SkillId } from './combat';
import { mountOf } from './mount';

export type ActionId = 'attack' | SkillId | 'dash' | 'parry' | 'sit' | 'mount' | 'pot:hp' | 'pot:mp' | `item:${string}`;

/** przyciski z akcją: mysz (LPM, PPM) i 19 klawiszy tacy */
export const MOUSE_KEYS = ['LMB', 'RMB'] as const;
export const TRAY_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'Q', 'E', 'R', 'T', 'Z', 'C', 'Ctrl', 'Shift', 'Tab'] as const;
export type BindKey = (typeof MOUSE_KEYS)[number] | (typeof TRAY_KEYS)[number];
export const BIND_KEYS: readonly BindKey[] = [...MOUSE_KEYS, ...TRAY_KEYS];
export type Binds = Partial<Record<BindKey, ActionId>>;

/** KeyboardEvent.code → klawisz tacy (tylko lewy Ctrl i lewy Shift) */
export function keyOfCode(code: string): BindKey | null {
  if (/^Digit\d$/.test(code)) return code.slice(5) as BindKey;
  const m: Record<string, BindKey> = {
    KeyQ: 'Q', KeyE: 'E', KeyR: 'R', KeyT: 'T', KeyZ: 'Z', KeyC: 'C', ControlLeft: 'Ctrl', ShiftLeft: 'Shift', Tab: 'Tab',
  };
  return m[code] ?? null;
}

/** krótki napis klawisza na tacy */
export const keyLabel = (k: BindKey) => (k === 'Shift' ? 'Shft' : k);

/** akcje do wyboru dla klasy (bez broni z plecaka – te dochodzą z ekwipunku) */
export function classActions(cls: ClassId, race: Race = 'human'): ActionId[] {
  // na miejscu uniku: wojownik – przewrót (obrona mieczem pasywna), minotaur-wojownik – szarża, czarodziej – teleport
  return ['attack', ...skillsOf(cls, race).map((s) => s.id), 'dash', 'sit', ...(mountOf(race) ? ['mount' as const] : []), 'pot:hp', 'pot:mp'];
}

/** domyślne przypisania: LPM – zwykły atak, PPM i 1 – umiejętność startowa, Q/E mikstury (kolejne umiejętności – autoBind przy nauce) */
export function defaultBinds(cls: ClassId, race: Race = 'human'): Binds {
  const a = skillsOf(cls, race)[0];
  // klasa bez własnych umiejętności (paczka v1 – puste drzewko): PPM – unik / przewrót / teleport zestawu klasy
  if (!a) return { LMB: 'attack', RMB: 'dash', Q: 'pot:hp', E: 'pot:mp' };
  return { LMB: 'attack', RMB: a.id, '1': a.id, Q: 'pot:hp', E: 'pot:mp' };
}

/** czy akcja jest poprawna dla klasy (broń: dowolny przedmiot – sprawdzany przy użyciu) */
export function validAction(a: unknown, cls: ClassId, race: Race = 'human'): a is ActionId {
  if (typeof a !== 'string') return false;
  if (a.startsWith('item:')) return a.length > 5;
  return classActions(cls, race).includes(a as ActionId);
}

/** przypisania z zapisu: nieznane klawisze i akcje innej klasy znikają; brak zapisu → domyślne */
export function sanitizeBinds(raw: unknown, cls: ClassId, race: Race = 'human'): Binds {
  if (!raw || typeof raw !== 'object') return defaultBinds(cls, race);
  const out: Binds = {};
  for (const k of BIND_KEYS) {
    let v = (raw as Record<string, unknown>)[k];
    if (v === 'parry') v = Object.values(raw as Record<string, unknown>).includes('dash') ? null : 'dash';   // obrona jest pasywna – na jej miejscu przewrót
    if (validAction(v, cls, race)) out[k] = v;
  }
  return out;
}

/** świeżo poznana umiejętność trafia na pierwszy wolny klawisz 1–0 (jeśli nigdzie jej jeszcze nie ma); zwraca klawisz */
export function autoBind(b: Binds, id: SkillId): BindKey | null {
  if (Object.values(b).includes(id)) return null;
  const k = TRAY_KEYS.slice(0, 10).find((x) => !b[x]);
  if (k) b[k] = id;
  return k ?? null;
}

/** odległość skoku (teksele): 3 kafle, powyżej 30 Zręczności +1 kafel za każde pełne 15 punktów */
export const jumpDistance = (dex: number, tile = 32) => (3 + Math.floor(Math.max(0, dex - 30) / 15)) * tile;
