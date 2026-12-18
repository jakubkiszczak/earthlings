// Napisy i ważne miejsca na mapie świata (M). Współrzędne globalne (teksele).
import type { MapPlace, MapState } from '../ui/worldmap';
import type { WorldInfo } from '../types';
import { CAMPS, CAVE_MOUTH, FORGE, GHOST_DOOR, PORT, WORKSHOP } from './structures';

/** nazwy krain w środku komórek; morze podpisane raz */
export function mapRegions(info: WorldInfo): MapState['regions'] {
  const C = info.cellSize;
  return info.cells.filter((c) => !c.frame && (c.biome !== 'sea' || c.cx === 1))
    .map((c) => ({ name: c.name, g: [(c.cx + 0.5) * C, (c.cy + (c.biome === 'sea' ? 0.25 : 0.5)) * C] as [number, number], town: c.biome === 'town' }));
}

export function mapPlaces(info: WorldInfo): MapPlace[] {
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
  return out;
}
