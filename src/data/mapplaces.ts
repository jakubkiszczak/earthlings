// Napisy i ważne miejsca na mapie świata (M). Współrzędne globalne (teksele).
import type { MapPlace, MapState } from '../ui/worldmap';
import type { WorldInfo } from '../types';
import { CAMPS, CAVE_MOUTH, FORGE, GHOST_DOOR, PORT, WORKSHOP } from './structures';

/** nazwy krain w środku komórek; morze podpisane raz. Za mgłą (south) – po jednym napisie na krainę z wielu komórek */
export function mapRegions(info: WorldInfo, south = false): MapState['regions'] {
  const C = info.cellSize;
  if (south) {
    const by = new Map<string, [number, number][]>(), of = new Map<string, [number, number][]>();
    for (const c of info.cells) if (c.isolated && !c.frame) of.set(c.name, [...(of.get(c.name) ?? []), [c.cx, c.cy]]);
    for (const c of info.cells) if (c.isolated && !c.frame) by.set(c.name, [...(by.get(c.name) ?? []), [(c.cx + 0.5) * C, (c.cy + 0.5) * C]]);
    return [...by].map(([name, p]) => ({ name, g: [0, 1].map((k) => p.reduce((a, q) => a + q[k], 0) / p.length) as [number, number], cells: of.get(name)! }));
  }
  return info.cells.filter((c) => !c.frame && !c.isolated && (c.biome !== 'sea' || c.cx === 1))
    .map((c) => ({ name: c.name, g: [(c.cx + 0.5) * C, (c.cy + (c.biome === 'sea' ? 0.25 : 0.5)) * C] as [number, number], town: c.biome === 'town', cells: c.biome === 'sea' ? info.cells.filter((x) => x.name === c.name).map((x): [number, number] => [x.cx, x.cy]) : [[c.cx, c.cy]] }));
}

export function mapPlaces(info: WorldInfo, south = false): MapPlace[] {
  const C = info.cellSize, out: MapPlace[] = [];
  const g = (p: { cx: number; cy: number; u: number; v: number }): [number, number] => [p.cx * C + p.u, p.cy * C + p.v];
  const I = info.interiors ?? {};
  if (info.respawn) out.push({ name: 'Cathedral', kind: 'town', g: g(info.respawn) });
  if (I.shop?.door) out.push({ name: "Mailo's Shop", kind: 'town', g: g(I.shop.door) });
  if (I.tavern?.door) out.push({ name: 'The Golden Tankard Inn', kind: 'town', g: g(I.tavern.door) });
  out.push({ name: 'Forge (Golin)', kind: 'work', g: FORGE.g }, { name: 'Siege workshop', kind: 'work', g: WORKSHOP.g }, { name: 'Port and shipyard', kind: 'work', g: PORT.g });
  if (I.crypt1?.door) out.push({ name: 'Sunken Crypt', kind: 'danger', g: g(I.crypt1.door) });
  if (I.cave1?.door) out.push({ name: 'Ironroot Cave', kind: 'danger', g: CAVE_MOUTH.g });
  out.push({ name: 'The Ghost Ship', kind: 'danger', g: GHOST_DOOR });
  for (const c of CAMPS) out.push({ name: 'Bandit camp', kind: 'danger', g: c.g });
  // wszystko za mgłą leży na południe od końca wód przybrzeżnych
  return out.filter((p) => p.g[1] > (info.seaEnd ?? Infinity) === south);
}
