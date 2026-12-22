// Rozmieszczenie potworów (czysta logika): 30 na komórkę poza miastem, legowiska, posągi, obozy, podziemia; odrodzenie w losowym
// miejscu. Ta sama dla gry solo (src/game/mobs.ts) i dla serwera (src/logic/mobworld.ts).
import { BALANCE } from '../data/balance';
import { calmZone, CAMPS, CAMP_SEATS, campPoint } from '../data/structures';
import { makeBandit, makeMob, pickKind, rollLevel, seeded, spawnPoints, zoneLevels, type Mob, type MobKind, type Rng, type Vec } from './combat';

export interface SpawnInfo {
  cemetery?: { u0: number; u1: number; v0: number; v1: number };
  north?: { lairs: { cx: number; cy: number; u: number; v: number; kind: string }[]; statues: { cx: number; cy: number; u: number; v: number; order: number }[] };
  seaIslands?: [number, number, number][];
}
export interface SpawnMap {
  size: number; info: SpawnInfo;
  /** ląd w komórce (lokalne u, v) */
  land(cx: number, cy: number, u: number, v: number): boolean;
}
export interface DungeonSpawn { group: string; level: number; mobs: { kind: string; u: number; v: number }[] }

/** komórki bez potworów z losowania */
export const quietBiome = (biome: string) => biome === 'interior' || biome === 'town' || biome === 'peaks' || biome === 'sea';
const onIsland = (W: SpawnMap, gu: number, gv: number) => (W.info.seaIslands ?? []).some(([u, v, r]) => Math.hypot(gu - u, gv - v) < r);

/** test „w ogrodzeniu cmentarza” (lokalne u, v komórki cx, cy), null gdy cmentarz nie sięga tej komórki */
function cemIn(W: SpawnMap, cx: number, cy: number): ((u: number, v: number) => boolean) | null {
  const z = W.info.cemetery, C = W.size;
  if (!z || z.u1 < cx * C || z.u0 > (cx + 1) * C || z.v1 < cy * C || z.v0 > (cy + 1) * C) return null;
  return (u, v) => { const gu = cx * C + u, gv = cy * C + v; return gu > z.u0 + 24 && gu < z.u1 - 24 && gv > z.v0 + 24 && gv < z.v1 - 24; };
}

export function seedDungeon(d: DungeonSpawn, cx: number, cy: number, size: number, id: () => number): Mob[] {
  const rng = seeded(cx * 7919 + cy * 104729 + 29);
  return d.mobs.map((s) => {
    const m = makeMob(id(), s.kind as MobKind, [cx, cy], [cx * size + s.u, cy * size + s.v], rollLevel(zoneLevels(`${d.group}${d.level}`), rng));
    m.fixed = true; m.wanderT = (m.id % 7) * 0.6;
    return m;
  });
}

/** potwory jednej komórki świata, zawsze te same dla tej samej mapy */
export function seedCell(c: { cx: number; cy: number; biome: string }, W: SpawnMap, id: () => number): Mob[] {
  if (quietBiome(c.biome)) return [];
  const C = W.size, out: Mob[] = [], cell: [number, number] = [c.cx, c.cy];
  const at = (u: number, v: number): Vec => [c.cx * C + u, c.cy * C + v];
  const N = W.info.north, zone = zoneLevels(c.biome, c.cx, c.cy), lrng = seeded(c.cx * 7919 + c.cy * 104729 + 31);
  // północ: pająki w legowiskach, golemy na posągach – stałe miejsca z world.json (bez losowania)
  if (c.biome === 'hollows' || c.biome === 'pass') {
    for (const l of N?.lairs ?? []) {
      if (l.cx !== c.cx || l.cy !== c.cy) continue;
      const m = makeMob(id(), 'spider', cell, at(l.u, l.v), rollLevel(zone, lrng));
      m.variant = l.kind; m.fixed = true; m.wanderT = (m.id % 7) * 0.6;
      out.push(m);
    }
    for (const st of N?.statues ?? []) {
      if (st.cx !== c.cx || st.cy !== c.cy) continue;
      const m = makeMob(id(), 'golem', cell, at(st.u, st.v), rollLevel(zone, lrng));
      m.order = st.order;
      out.push(m);
    }
    return out;
  }
  const rng = seeded(c.cx * 7919 + c.cy * 104729 + 17), n = c.biome === 'desert' ? BALANCE.desertPerCell : BALANCE.mobsPerCell;
  const walk = (u: number, v: number) => { const g = at(u, v); return W.land(c.cx, c.cy, u, v) && !onIsland(W, g[0], g[1]) && !calmZone(g[0], g[1]); };
  // cmentarzysko: 2/3 potworów komórki w ogrodzeniu
  const cem = cemIn(W, c.cx, c.cy);
  const pts = cem
    ? [...spawnPoints(C, Math.ceil(n * 2 / 3), (u, v) => walk(u, v) && cem(u, v), rng, 40), ...spawnPoints(C, Math.floor(n / 3), walk, rng)]
    : spawnPoints(C, n, walk, rng);
  // przerzedzenie (mobThin): z każdego rodzaju odpada stała część, z przesunięciem zależnym od komórki – razem na mapie dokładnie tyle
  const seen: Record<string, number> = {}, phase = seeded(c.cx * 7919 + c.cy * 104729 + 53)();
  const thin = (kind: string) => { const k = BALANCE.mobThin[kind] ?? 0, n = seen[kind] ?? 0; seen[kind] = n + 1; return Math.floor((n + 1) * k + phase) > Math.floor(n * k + phase); };
  for (const p of pts) {
    const kind = pickKind(c.biome, rng());
    if (!kind || thin(kind)) continue;
    const m = makeMob(id(), kind, cell, at(p[0], p[1]), rollLevel(zone, lrng));
    m.wanderT = rng() * 4;
    out.push(m);
  }
  // obozy bandytów: trzech przy ognisku – łucznik i dwóch z maczugami
  CAMPS.forEach((camp, k) => {
    if (Math.floor(camp.g[0] / C) !== c.cx || Math.floor(camp.g[1] / C) !== c.cy) return;
    const fire = campPoint(camp, 'fire');
    CAMP_SEATS.forEach((seat, i) => out.push(makeBandit(id(), cell, campPoint(camp, seat), fire, k, i === 0, rollLevel(zoneLevels(c.biome === 'desert' ? 'desertcamp' : 'camp'), lrng))));
  });
  return out;
}

/** losowe przechodnie miejsce w komórce domowej, z dala od graczy (zombie cmentarza – w ogrodzeniu) */
export function respawnSpot(m: Mob, W: SpawnMap, players: Vec[], rng: Rng): Vec | null {
  const C = W.size, [cx, cy] = m.cell, cem = m.kind === 'zombie' ? cemIn(W, cx, cy) : null;
  for (let i = 0; i < 120; i++) {
    const u = 48 + rng() * (C - 96), v = 48 + rng() * (C - 96);
    if (cem && i < 100 && !cem(u, v)) continue;
    const p: Vec = [cx * C + u, cy * C + v];
    if (W.land(cx, cy, u, v) && !onIsland(W, p[0], p[1]) && !calmZone(p[0], p[1]) && players.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 256)) return p;
  }
  return null;
}
