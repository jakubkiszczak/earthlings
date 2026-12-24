// Wspólny świat (etap 2, krok 1): wiadomości między grą a serwerem, sprawdzanie danych od gracza i stan obecnych postaci.
// Czysta logika bez grafiki i bez sieci – używa jej serwer (server/), a typów i stałych także klient (src/net/).
import { inBank, type Bank } from './cells';
import { MAX_LEVEL, restyle, RACES, CLASSES, classAllowed, nameError, normalizeLook, type ClassId, type Look, type Race } from './character';
import { BALANCE } from '../data/balance';

const O = BALANCE.online;
/** komórki wnętrz (sklep, karczma, podziemia) mają cx od tej wartości */
export const INTERIOR_CX = 100;
export const ROOM = 'world';

export interface Place { cx: number; cy: number; u: number; v: number }
/** poza postaci: miejsce i to, co widać; klatkę chodu i oddechu liczy odbiorca */
export interface Pose extends Place {
  /** chwila nadania wg zegara nadawcy (s) – odbiorca odtwarza ruch w tym samym tempie mimo nierównych opóźnień */
  t: number;
  /** wysokość podstawy postaci nad zerem mapy (px) i uniesienie nad nią w skoku */
  h: number; z: number;
  /** kierunek w układzie świata: oktant 0–7 (0 = +u, 2 = +v); widok każdego gracza może być obrócony inaczej */
  f: number;
  /** animacja (np. walk, idle, atk) i numer klatki */
  a: string; k: number;
  /** w łodzi; na pomoście nad bramą */
  boat: boolean; up: boolean;
  /** zdrowie 0–1 */
  hp: number;
  /** katapulta gracza: u, v (globalnie), kąt (rad), klatka; pomaga przy maszynie innego gracza (id) */
  sg?: [number, number, number, number]; help?: string;
  /** balon: u, v (globalnie), kierunek (oktant), klatka, wysokość (px), 1 – gracz w koszu; tr – drzewo nad głową półolbrzyma (klatki atlasu po przecinku) */
  bl?: [number, number, number, number, number, 0 | 1]; tr?: string;
  /** w siodle: 1 – jazda, 2 – kłus (koń albo kucyk – z rasy) */
  mt?: 1 | 2;
}
export interface GearTiers { weapon: number; shield: number; armor: number; legs: number; helm: number; boots: number; gloves: number; wkind?: 'staff' | 'mace' | 'bow' | 'sword' }
export interface PlayerInfo { id: string; name: string; race: Race; cls: ClassId; look: Look; gear: GearTiers; level: number }
/** key – tajny identyfikator postaci z zapisu: ta sama postać z nowej karty zastępuje starą; nie trafia do innych graczy */
export interface JoinOptions { key: string; name: string; race: Race; cls: ClassId; look: Look; gear: GearTiers; level: number; pose: Pose }

/** co serwer wysyła jednemu graczowi w jednym takcie */
export interface Snapshot { enter: PlayerInfo[]; leave: string[]; poses: [string, Pose][] }

// ------------------------------------------------------------------ dane od gracza (nic nie jest brane na wiarę)
const num = (x: unknown, lo: number, hi: number): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null);
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' ? x as Record<string, unknown> : null);
const r1 = (x: number) => Math.round(x * 10) / 10;

export function cleanPose(raw: unknown, size: number): Pose | null {
  const o = obj(raw);
  if (!o) return null;
  const cx = num(o.cx, -100, 1000), cy = num(o.cy, -100, 1000), u = num(o.u, -64, size + 64), v = num(o.v, -64, size + 64);
  const h = num(o.h, -200, 1000), z = num(o.z, -50, 400), f = num(o.f, 0, 7), k = num(o.k, 0, 99), hp = num(o.hp, 0, 1), t = num(o.t, 0, 1e9);
  if (cx === null || cy === null || u === null || v === null || h === null || z === null || f === null || k === null || hp === null || t === null) return null;
  if (![cx, cy, f, k].every(Number.isInteger) || typeof o.a !== 'string' || !/^[a-z]{2,10}$/.test(o.a)) return null;
  const s = Array.isArray(o.sg) && o.sg.length === 4 && o.sg.every((x) => num(x, -1e5, 1e6) !== null) ? (o.sg as number[]) : null;
  // maszyna tylko blisko właściciela, klatka z paczki
  const sg = s && Math.hypot(s[0] - cx * size - u, s[1] - cy * size - v) < 900 && num(s[3], 0, 14) !== null ? s : null;
  const q = Array.isArray(o.bl) && o.bl.length === 6 && o.bl.every((x) => num(x, -1e5, 1e6) !== null) ? (o.bl as number[]) : null;
  const bl = q && Math.hypot(q[0] - cx * size - u, q[1] - cy * size - v) < 900 && num(q[2], 0, 7) !== null && num(q[3], 0, 20) !== null && num(q[4], 0, 300) !== null && num(q[5], 0, 1) !== null ? q : null;
  const more = { ...(sg ? { sg: [Math.round(sg[0]), Math.round(sg[1]), Math.round(sg[2] * 100) / 100, Math.round(sg[3])] as [number, number, number, number] } : {}),
    ...(bl ? { bl: bl.map(Math.round) as NonNullable<Pose['bl']> } : {}), ...(typeof o.tr === 'string' && /^[\w,]{1,80}$/.test(o.tr) ? { tr: o.tr } : {}),
    ...(o.mt === 1 || o.mt === 2 ? { mt: o.mt as 1 | 2 } : {}),
    ...(typeof o.help === 'string' && o.help.length <= 32 ? { help: o.help } : {}) };
  return { ...more, t: Math.round(t * 1000) / 1000, cx, cy, u: r1(u), v: r1(v), h: Math.round(h), z: Math.round(z), f, a: o.a, k, boat: o.boat === true, up: o.up === true, hp: Math.round(hp * 100) / 100 };
}

export function cleanGear(raw: unknown): GearTiers {
  const o = obj(raw) ?? {};
  const t = (k: string) => { const n = num(o[k], 0, 10); return n !== null && Number.isInteger(n) ? n : 0; };
  const w = o.wkind;
  return { weapon: t('weapon'), shield: t('shield'), armor: t('armor'), legs: t('legs'), helm: t('helm'), boots: t('boots'), gloves: t('gloves'),
    wkind: w === 'staff' || w === 'mace' || w === 'bow' || w === 'sword' ? w : undefined };
}
/** to, czego serwer nie wie: najdalsze zauważenie (Kamuflaż – 0), Szczęście, zdrowie maksymalne – na słowo gracza do kroku 3 */
export interface Sense { cap?: number; luck: number; hpMax: number }
export function cleanSense(raw: unknown): Sense {
  const o = obj(raw) ?? {}, cap = num(o.cap, 0, 2000);
  return { ...(cap !== null ? { cap } : {}), luck: num(o.luck, 0, 300) ?? 0, hpMax: num(o.hpMax, 1, 60000) ?? 100 };
}
/** czyny wobec potworów zebrane z kilku klatek: [id, obrażenia] i [id, efekt] */
export interface Acts { hits: [number, number][]; fx: [number, import('./mobworld').Fx][] }
export function cleanActs(raw: unknown): Acts {
  const o = obj(raw) ?? {}, list = (x: unknown) => (Array.isArray(x) ? x.slice(0, 60).filter((e): e is [number, unknown] => Array.isArray(e) && Number.isInteger(e[0])) : []);
  return {
    hits: list(o.hits).filter((e): e is [number, number] => num(e[1], 0, 1e6) !== null),
    fx: list(o.fx).filter((e) => obj(e[1]) !== null) as Acts['fx'],
  };
}
/** nagroda za potwora: exp tego gracza i dane do zadań (rodzaj, miejsce) */
export interface Reward { mob: number; kind: import('./combat').MobKind; g: [number, number]; exp: number }
/** łup: rzut z serwera; shared – leży dla całego party, bierze pierwszy (wiadomości take / took) */
export interface LootMsg { id: number; g: [number, number]; roll: import('./items').LootRoll; shared: boolean }
export interface PartyMember { id: string; name: string; level: number; cls: ClassId; hp: number }
export interface PartyMsg { leader: string; exp: 'equal' | 'share'; loot: 'free' | 'random' | 'share'; members: PartyMember[]; /** za duża różnica poziomów do równego podziału */ gap: boolean }

export const cleanLevel = (x: unknown): number => { const n = num(x, 1, MAX_LEVEL); return n !== null ? Math.floor(n) : 1; };

/** dane wejścia do świata albo powód odmowy (tekst dla gracza – po angielsku) */
export function cleanJoin(raw: unknown, size: number): { ok: JoinOptions } | { error: string } {
  const o = obj(raw), bad = { error: 'The character data is damaged.' };
  if (!o || typeof o.key !== 'string' || o.key.length < 8 || o.key.length > 64 || typeof o.name !== 'string') return bad;
  const err = nameError(o.name);
  if (err) return { error: err };
  if (typeof o.race !== 'string' || !Object.hasOwn(RACES, o.race) || typeof o.cls !== 'string' || !Object.hasOwn(CLASSES, o.cls)) return bad;
  const race = o.race as Race, cls = o.cls as ClassId, pose = cleanPose(o.pose, size);
  if (!classAllowed(race, cls) || !pose) return bad;
  return { ok: { key: o.key, name: o.name.trim(), race, cls, look: normalizeLook(race, obj(o.look) ?? {}), gear: cleanGear(o.gear), level: cleanLevel(o.level), pose } };
}

/** treść czatu: jedna linia bez znaków sterujących, przycięta; pusta → null (znaczniki HTML unieszkodliwia HUD) */
export function cleanChat(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.slice(0, 1000).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return s ? [...s].slice(0, O.chat.max).join('') : null;
}

// ------------------------------------------------------------------ mapa dla serwera: istniejące komórki i przejścia
/** przejście: skąd wolno (null – zewsząd, np. odrodzenie) i dokąd */
export interface Passage { from: Place | null; to: Place }
export interface OnlineMap {
  size: number;
  cells: Set<string>;
  passages: Passage[];
  seaEnd?: number;
  fogBank?: Bank;
  /** stolica z okolicami: osobny obszar komórek (land) */
  tornemia?: Capital;
}
interface Capital { land: { cx: number; cy: number; w: number; h: number } }
interface RawInterior { spawn: number[]; exit: number[]; parent?: string; door?: { cx: number; cy: number; u: number; v: number }; back?: number[] }
export interface RawWorld {
  cellSize: number; cells: { cx: number; cy: number; frame?: unknown }[]; interiors?: Record<string, RawInterior>;
  start: Place; respawn?: Place; shop?: Place; seaEnd?: number; fogBank?: Bank;
  tornemia?: Capital & { start: Place };
}
const cellKey = (cx: number, cy: number) => `${cx},${cy}`;

/** z world.json; numery komórek wnętrz jak w World (co 10 od INTERIOR_CX) */
export function onlineMap(w: RawWorld): OnlineMap {
  const cells = new Set(w.cells.filter((c) => !c.frame).map((c) => cellKey(c.cx, c.cy)));
  const passages: Passage[] = [{ from: null, to: w.start }, { from: null, to: w.respawn ?? w.start }];
  if (w.tornemia) passages.push({ from: null, to: w.tornemia.start });               // Zwój Tornemii
  const keys = Object.keys(w.interiors ?? {});
  const cellOf = (key: string) => ({ cx: INTERIOR_CX + keys.indexOf(key) * 10, cy: INTERIOR_CX });
  for (const key of keys) {
    const it = w.interiors![key], c = cellOf(key);
    cells.add(cellKey(c.cx, c.cy));
    const d = it.door ?? w.shop;
    if (!d) continue;
    const door: Place = { ...d, ...(it.parent ? cellOf(it.parent) : {}) }, back = it.back ?? [22, 6];
    passages.push({ from: door, to: { ...c, u: it.spawn[0], v: it.spawn[1] } });
    passages.push({ from: { ...c, u: it.exit[0], v: it.exit[1] }, to: { ...door, u: door.u + back[0], v: door.v + back[1] } });
  }
  return { size: w.cellSize, cells, passages, seaEnd: w.seaEnd, fogBank: w.fogBank, tornemia: w.tornemia };
}

/** punkt we wspólnym układzie (świat ciągły; wnętrza leżą daleko od niego i od siebie) */
export const globalOf = (p: Place, size: number): [number, number] => [p.cx * size + p.u, p.cy * size + p.v];
const dist = (a: Place, b: Place, size: number) => { const [x, y] = globalOf(a, size), [s, t] = globalOf(b, size); return Math.hypot(x - s, y - t); };
const inside = (p: Place) => p.cx >= INTERIOR_CX;
const bankOf = (m: OnlineMap, p: Place) => inBank(m.fogBank, p.cx, p.cy);
const capital = (m: OnlineMap, p: Place) => !!m.tornemia && p.cx >= m.tornemia.land.cx && p.cx < m.tornemia.land.cx + m.tornemia.land.w && p.cy >= m.tornemia.land.cy && p.cy < m.tornemia.land.cy + m.tornemia.land.h;
/** ten sam obszar: świat ciągły, jedno wnętrze, Open Sea z pustynią albo Tornemia */
const sameSpace = (m: OnlineMap, a: Place, b: Place) =>
  (inside(a) || inside(b) ? a.cx === b.cx && a.cy === b.cy : bankOf(m, a) === bankOf(m, b) && capital(m, a) === capital(m, b));

/** czy wolno przenieść się z a do b przejściem (portal, odrodzenie, zwój, mgła na morzu) */
export function passageOk(m: OnlineMap, a: Place, b: Place): boolean {
  const near = (p: Place, q: Place) => sameSpace(m, p, q) && dist(p, q, m.size) <= O.passage;
  if (m.passages.some((p) => near(p.to, b) && (!p.from || near(p.from, a)))) return true;
  if (!m.fogBank || m.seaEnd == null || inside(a) || inside(b) || capital(m, a) || capital(m, b)) return false;
  const atSea = (p: Place) => !bankOf(m, p) && p.cy * m.size + p.v > m.seaEnd! - O.fog && p.cy * m.size + p.v <= m.seaEnd! + O.fog;
  const atBank = (p: Place) => bankOf(m, p) && p.cy === m.fogBank!.cy && p.v < O.fog;
  return (atSea(a) && atBank(b)) || (atBank(a) && atSea(b));
}

// ------------------------------------------------------------------ obecni gracze
interface Player { info: PlayerInfo; key: string; pose: Pose; moved: number; budget: number; sees: Map<string, number>; ver: number; chat: number; chatT: number; fixT: number;
  /** Flying Powder: do kiedy wolno jeden skok w obrębie komórki i kiedy był ostatni */
  powder: number; powderT: number }
export type MoveResult = 'ok' | 'ignored' | Place;

export class Presence {
  private readonly players = new Map<string, Player>();
  constructor(readonly map: OnlineMap) {}

  get count() { return this.players.size; }
  info(id: string): PlayerInfo | undefined { return this.players.get(id)?.info; }
  pose(id: string): Pose | undefined { return this.players.get(id)?.pose; }
  exists(p: Place) { return this.map.cells.has(cellKey(p.cx, p.cy)); }

  /** kto zajmuje imię: inna postać → 'taken'; ta sama postać (key) → id starego połączenia do zamknięcia */
  conflict(o: JoinOptions): 'taken' | { replace: string } | null {
    for (const [id, p] of this.players) {
      if (p.key === o.key) return { replace: id };
      if (p.info.name.toLowerCase() === o.name.toLowerCase()) return 'taken';
    }
    return null;
  }

  join(id: string, o: JoinOptions, now: number) {
    const { key, pose, ...rest } = o;
    this.players.set(id, { info: { id, ...rest }, key, pose, moved: now, budget: O.maxSpeed, sees: new Map(), ver: 0, chat: O.chat.burst, chatT: now, fixT: -1e9, powder: -1e9, powderT: -1e9 });
  }
  leave(id: string) { this.players.delete(id); }

  /** nowa poza od gracza; za daleko jak na upływ czasu i bez przejścia → miejsce, do którego gra ma cofnąć postać */
  move(id: string, pose: Pose, now: number): MoveResult {
    const p = this.players.get(id);
    if (!p) return 'ignored';
    p.budget = Math.min(O.maxSpeed * O.lag, p.budget + O.maxSpeed * Math.max(0, now - p.moved));
    p.moved = now;
    const d = dist(p.pose, pose, this.map.size), walk = sameSpace(this.map, p.pose, pose) && d <= p.budget;
    const powder = !walk && now <= p.powder && p.pose.cx === pose.cx && p.pose.cy === pose.cy;
    if (this.exists(pose) && (walk || powder || passageOk(this.map, p.pose, pose))) {
      if (walk) p.budget -= d;
      if (powder) p.powder = -1e9;
      p.pose = pose;
      return 'ok';
    }
    if (now - p.fixT < O.fixEvery) return 'ignored';
    p.fixT = now;
    const { cx, cy, u, v } = p.pose;
    return { cx, cy, u, v };
  }

  /** gracz użył Flying Powder: jeden skok w obrębie tej samej komórki, nie częściej niż co przerwę (ilość proszku – na wiarę do kroku 3) */
  usePowder(id: string, now: number) {
    const p = this.players.get(id);
    if (!p || now - p.powderT < BALANCE.flyingPowder.cooldown * 0.8) return;
    p.powderT = now;
    p.powder = now + 2;
  }

  /** zmiana wyposażenia albo poziomu – widzący gracza dostaną nowy opis */
  update(id: string, gear: GearTiers, level: number, look?: Partial<Look>) {
    const p = this.players.get(id);
    if (!p) return;
    p.info = { ...p.info, gear, level, ...(look ? { look: restyle(p.info.race, p.info.look, look) } : {}) };
    p.ver++;
  }

  /** stały klucz postaci (nie połączenia) */
  keyOf(id: string): string | null { return this.players.get(id)?.key ?? null; }

  /** limit czatu: seria `burst` wiadomości, potem jedna co `every` s */
  mayChat(id: string, now: number): boolean {
    const p = this.players.get(id);
    if (!p) return false;
    p.chat = Math.min(O.chat.burst, p.chat + Math.max(0, now - p.chatT) / O.chat.every);
    p.chatT = now;
    if (p.chat < 1) return false;
    p.chat--;
    return true;
  }

  /** co zmieniło się dla gracza od poprzedniego taktu: kto się pojawił, kto zniknął i pozy widocznych */
  snapshot(id: string): Snapshot {
    const me = this.players.get(id), out: Snapshot = { enter: [], leave: [], poses: [] };
    if (!me) return out;
    for (const seen of [...me.sees.keys()]) if (!this.players.has(seen)) { me.sees.delete(seen); out.leave.push(seen); }
    for (const [oid, p] of this.players) {
      if (oid === id) continue;
      const ver = me.sees.get(oid);
      // znika trochę dalej, niż się pojawia – bez migania na granicy zasięgu
      const vis = sameSpace(this.map, me.pose, p.pose) && dist(me.pose, p.pose, this.map.size) <= O.sight + (ver === undefined ? 0 : O.sightKeep);
      if (!vis) { if (ver !== undefined) { me.sees.delete(oid); out.leave.push(oid); } continue; }
      if (ver !== p.ver) { me.sees.set(oid, p.ver); out.enter.push(p.info); }
      out.poses.push([oid, p.pose]);
    }
    return out;
  }
}
