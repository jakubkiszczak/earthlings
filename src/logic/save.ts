// Zapis postaci w przeglądarce (localStorage): format wersjonowany, walidacja przy odczycie, maks. 3 postacie.
import {
  fitAllocation, CLASSES, classAllowed, MAX_LEVEL, RACES, normalizeLook, type Attributes, type ClassId, type Look, type Race,
} from './character';
import type { CellPos } from '../types';

export const SAVE_KEY = 'earthlings.saves';
export const SAVE_VERSION = 1;
export const MAX_CHARS = 9;

export interface SavedChar {
  id: string;
  name: string;
  race: Race;
  cls: ClassId;
  look: Look;
  /** punkty rozdzielone przez gracza (dodawane do bazowych z klasy i rasy) */
  alloc: Attributes;
  level: number;
  exp: number;
  gold: number;
  pos: CellPos | null;
  /** wersja mapy, z której jest `pos` (2 – świat 5×5); brak – dawna mapa 3×3 (movedCell) */
  map?: number;
  /** nierozdzielone punkty atrybutów (z awansów) */
  points?: number;
  /** drzewko umiejętności: rangi i wolne punkty (sanitizeSkills); brak – postać sprzed drzewka */
  skills?: unknown;
  /** strzały łowcy */
  arrows?: number;
  /** ekwipunek (sprawdzany przy wczytaniu przez sanitizeInventory) */
  inv?: unknown;
  /** stan zadań (sprawdzany przy wczytaniu, np. questFromSave) */
  quests?: unknown;
  /** rzemiosło: poziom i PD łowienia i ścinania (sanitizeCrafting) */
  crafting?: unknown;
  /** przypisania akcji do myszy i tacy (sprawdzane przy wczytaniu – sanitizeBinds) */
  binds?: unknown;
  /** gry karczemne: rozegrane, wygrane, przegrane (ranking) */
  tavern?: unknown;
  created: number;
  played: number;
  /** zaplanowane usunięcie (ms od epoki): po tym czasie postać znika ze wszystkim; do tego czasu można anulować */
  deleteAt?: number;
}

/** opóźnienie usunięcia postaci: 4 h (w tym czasie można je anulować) */
export const DELETE_DELAY = 4 * 3600 * 1000;

export interface SaveFile { version: number; chars: SavedChar[] }

/** postacie poza pulą punktów – tylko lokalne testowe (src/dev/testchar.ts, nie ma ich w repozytorium) */
export const freeRules: { skip: (c: SavedChar) => boolean } = { skip: () => false };

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const oneOf = <T extends string>(x: unknown, list: readonly T[]): x is T => typeof x === 'string' && (list as readonly string[]).includes(x);

function validChar(c: unknown): c is SavedChar {
  if (!c || typeof c !== 'object') return false;
  const o = c as Record<string, unknown>;
  // dawna klasa „minotaur” (przed klasami rasy minotaura) → minotaur-wojownik
  if (o.race === 'minotaur' && o.cls === 'minotaur') o.cls = 'warrior';
  const look = o.look as Record<string, unknown> | undefined;
  const alloc = o.alloc as Record<string, unknown> | undefined;
  return typeof o.id === 'string' && typeof o.name === 'string'
    && oneOf(o.race, Object.keys(RACES) as Race[]) && oneOf(o.cls, Object.keys(CLASSES) as ClassId[])
    && classAllowed(o.race as Race, o.cls as ClassId)
    && !!look && typeof look === 'object'
    && !!alloc && ['str', 'dex', 'vit', 'ene'].every((k) => isNum(alloc[k]))
    && isNum(o.level) && o.level >= 1 && o.level <= 100 && isNum(o.exp) && isNum(o.gold)
    && (o.points === undefined || isNum(o.points)) && (o.arrows === undefined || isNum(o.arrows)) && (o.deleteAt === undefined || isNum(o.deleteAt));
}

/** odczyt z tekstu (np. localStorage); uszkodzone wpisy są pomijane, nieznana wersja → pusty zapis */
export function parseSave(text: string | null): SaveFile {
  if (!text) return { version: SAVE_VERSION, chars: [] };
  try {
    const raw = JSON.parse(text) as { version?: unknown; chars?: unknown };
    if (raw.version !== SAVE_VERSION || !Array.isArray(raw.chars)) return { version: SAVE_VERSION, chars: [] };
    // wygląd poprawiany przy odczycie (także zapisy sprzed fryzur i koloru skóry)
    // Szczęście (atrybut od wersji z 5 atrybutami): starsze zapisy – 0 rozdzielonych punktów
    // Zwinność (wydzielona ze Zręczności): starsze zapisy dostają tyle punktów, ile miały w Zręczności – szybkość ataku i unik bez zmian
    const chars = raw.chars.filter(validChar).slice(0, MAX_CHARS)
      .map((c) => ({ ...c, look: normalizeLook(c.race, c.look), alloc: { ...c.alloc, agi: isNum(c.alloc.agi) ? c.alloc.agi : c.alloc.dex, luc: isNum(c.alloc.luc) ? c.alloc.luc : 0 } }))
      // atrybuty 1–99 i tyle punktów, ile daje poziom; rozdane ponad pulę (zapisy sprzed jej zmiany) wracają do rozdania
      .map((c) => { const level = Math.min(c.level, MAX_LEVEL); return { ...c, level, ...(freeRules.skip(c) ? {} : fitAllocation(c.race, c.cls, level, c.alloc)) }; });
    return { version: SAVE_VERSION, chars };
  } catch {
    return { version: SAVE_VERSION, chars: [] };
  }
}

export const serializeSave = (s: SaveFile): string => JSON.stringify({ version: SAVE_VERSION, chars: s.chars });

/** dostęp do localStorage z obsługą błędów (tryb prywatny, zablokowane dane) */
export class SaveStore {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()) {}

  load(): SaveFile {
    try { return parseSave(this.storage?.getItem(SAVE_KEY) ?? null); } catch { return parseSave(null); }
  }

  write(s: SaveFile): boolean {
    try { this.storage?.setItem(SAVE_KEY, serializeSave(s)); return !!this.storage; } catch { return false; }
  }

  list(): SavedChar[] { return this.load().chars; }

  upsert(c: SavedChar): boolean {
    const s = this.load();
    const i = s.chars.findIndex((x) => x.id === c.id);
    if (i >= 0) s.chars[i] = c;
    else if (s.chars.length < MAX_CHARS) s.chars.push(c);
    else return false;
    return this.write(s);
  }

  /** zaplanuj usunięcie za DELETE_DELAY (false – brak postaci) */
  scheduleDelete(id: string, now = Date.now()): boolean {
    const s = this.load(), c = s.chars.find((x) => x.id === id);
    if (!c) return false;
    c.deleteAt = now + DELETE_DELAY;
    return this.write(s);
  }

  cancelDelete(id: string): void {
    const s = this.load(), c = s.chars.find((x) => x.id === id);
    if (!c || c.deleteAt === undefined) return;
    delete c.deleteAt;
    this.write(s);
  }

  /** usuwa postacie, którym minął termin usunięcia; zwraca ich imiona */
  purge(now = Date.now()): string[] {
    const s = this.load(), gone = s.chars.filter((c) => c.deleteAt !== undefined && c.deleteAt <= now);
    if (!gone.length) return [];
    s.chars = s.chars.filter((c) => !gone.includes(c));
    this.write(s);
    return gone.map((c) => c.name);
  }

  remove(id: string): void {
    const s = this.load();
    s.chars = s.chars.filter((c) => c.id !== id);
    this.write(s);
  }
}

function safeStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
