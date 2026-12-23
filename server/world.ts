// Wczytanie mapy dla serwera: siatki chodzenia komórek z assets/generated/world, poprawione o budowle stawiane kodem.
import { existsSync, readFileSync } from 'node:fs';
import { STRUCT_FOLK, STRUCTS } from '../src/data/structures';
import { MobMap, type CellGrid } from '../src/logic/mobmap';
import type { DungeonSpawn, SpawnInfo } from '../src/logic/mobspawn';
import { INTERIOR_CX, onlineMap, type OnlineMap, type RawWorld } from '../src/logic/online';
import { structPatch, type Footprint } from '../src/logic/structcells';
import { readPng } from './png';

export interface ServerWorld {
  map: OnlineMap; mobs: MobMap;
  cells: { cx: number; cy: number; biome: string }[];
  dungeons: { cx: number; cy: number; d: DungeonSpawn }[];
  /** posterunki strażników miasta (globalnie) */
  guards: [number, number][];
  /** mieszkańcy miasta walczący z potworami (stylistka Clara siedzi na ławce i nie walczy) */
  folk: { kind: string; g: [number, number] }[];
  /** komórka wnętrza katedry (rozmowa z Dagastusem) */
  cathedral: { cx: number; cy: number } | null;
  /** skrzynie w podziemiach: id → poziom podziemi */
  chests: Record<string, number>;
}
type Raw = Omit<RawWorld, 'cells' | 'interiors'> & SpawnInfo & {
  cells: { cx: number; cy: number; biome: string; dir: string; frame?: unknown }[];
  interiors?: Record<string, { dir: string; dungeon?: DungeonSpawn & { chests?: { id: string }[] } }>;
  seaH?: number; streamH?: number; guards?: { cx: number; cy: number; u: number; v: number }[]; folk?: { cx: number; cy: number; u: number; v: number; kind: string }[];
};

export function loadWorld(root: URL): ServerWorld {
  const dir = new URL('assets/generated/world/', root), json = <T>(u: URL) => JSON.parse(readFileSync(u, 'utf8')) as T;
  const raw = json<Raw>(new URL('world.json', dir)), C = raw.cellSize, grids = new Map<string, CellGrid>();
  const built = STRUCTS.map((def) => ({ def, meta: json<Footprint>(new URL(`assets/art/props/${def.art ?? def.id}/${def.art ?? def.id}.json`, root)) }));
  const patch = structPatch(built, C);
  const load = (cx: number, cy: number, name: string) => {
    const walk = new URL(`${name}/walk.png`, dir);
    if (!existsSync(walk)) return;
    const m = json<{ NC: number; CELL: number; OFF: number; decks?: number[][] }>(new URL(`${name}/meta.json`, dir)), g: CellGrid = { NC: m.NC, CELL: m.CELL, OFF: m.OFF, px: readPng(readFileSync(walk)).px, decks: m.decks ?? [] };
    if (cx < INTERIOR_CX) patch(cx, cy, {
      cellH: (i, j) => (i < 0 || j < 0 || i >= g.NC || j >= g.NC ? 0 : g.px[(j * g.NC + i) * 4]),
      setCell: (i, j, h) => { if (i >= 0 && j >= 0 && i < g.NC && j < g.NC) g.px[(j * g.NC + i) * 4] = h; },
    });
    grids.set(`${cx},${cy}`, g);
  };
  const cells = raw.cells.filter((c) => !c.frame);
  for (const c of cells) load(c.cx, c.cy, c.dir);
  const dungeons: ServerWorld['dungeons'] = [];
  Object.values(raw.interiors ?? {}).forEach((it, k) => {
    const cx = INTERIOR_CX + k * 10, cy = INTERIOR_CX;
    if (!it.dungeon) return;
    load(cx, cy, it.dir);
    dungeons.push({ cx, cy, d: it.dungeon });
  });
  const cat = Object.keys(raw.interiors ?? {}).indexOf('cathedral');
  const chests = Object.fromEntries(Object.values(raw.interiors ?? {}).flatMap((it) => (it.dungeon?.chests ?? []).map((c) => [c.id, it.dungeon!.level])));
  return {
    chests, cathedral: cat < 0 ? null : { cx: INTERIOR_CX + cat * 10, cy: INTERIOR_CX },
    map: onlineMap(raw as unknown as RawWorld), mobs: new MobMap(C, raw, grids, [raw.seaH, raw.streamH].filter((h): h is number => h != null)),
    cells: cells.map(({ cx, cy, biome }) => ({ cx, cy, biome })), dungeons,
    guards: (raw.guards ?? []).map((g) => [g.cx * C + g.u, g.cy * C + g.v]),
    folk: [...(raw.folk ?? []), ...STRUCT_FOLK].filter((f) => f.cx === 1 && f.cy === 1 && f.kind !== 'stylist').map((f) => ({ kind: f.kind, g: [f.cx * C + f.u, f.cy * C + f.v] })),
  };
}
