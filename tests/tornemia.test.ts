// Tornemia: dane miasta z world.json, sklepy, osobny obszar online, chodzenie między ważnymi miejscami.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadWorld } from '../server/world';
import { areaOf, mapPlaces, mapRegions } from '../src/data/mapplaces';
import { tornemiaFolk } from '../src/data/tornemia';
import { bargeAlpha, riverAt } from '../src/logic/barges';
import { ITEMS } from '../src/logic/items';
import { passageOk, type Place } from '../src/logic/online';
import { buy, sellPrice, STOCK } from '../src/logic/shop';
import { startInventory } from '../src/logic/items';
import type { WorldInfo } from '../src/types';

const root = new URL('../', import.meta.url), info = JSON.parse(readFileSync(new URL('assets/generated/world/world.json', root), 'utf8')) as WorldInfo;
const T = info.tornemia!, C = info.cellSize, g = (p: Place): [number, number] => [p.cx * C + p.u, p.cy * C + p.v];

describe('Tornemia', () => {
  it('9 komórek osobnej krainy; te same drzwi wiodą do różnych sklepów', () => {
    expect(info.cells.filter((c) => c.group === 'tornemia')).toHaveLength(9);
    for (const c of info.cells.filter((x) => x.group === 'tornemia')) for (const r of ['', '_r1', '_r2', '_r3']) expect(existsSync(new URL(`assets/generated/world/${c.dir}/meta${r}.json`, root))).toBe(true);
    expect(Object.values(info.interiors!).filter((i) => i.stock).map((i) => i.stock)).toEqual(['weapons', 'armour', 'jewels', 'alchemist']);
    expect(T.guards).toHaveLength(10);
    expect(T.crossbows).toHaveLength(16);
  });
  it('mapa: miasto na własnym planie, nie na mapie świata', () => {
    expect(areaOf(info, T.center)).toBe('tornemia');
    expect(areaOf(info, [1920, 1920])).toBe('map');
    expect(mapRegions(info).some((r) => r.name === 'Tornemia')).toBe(false);
    expect(mapRegions(info, 'tornemia').map((r) => r.name)).toEqual(['Tornemia']);
    expect(mapPlaces(info, 'tornemia').map((p) => p.name)).toEqual(expect.arrayContaining(['Royal Palace', 'Grand Cathedral', 'Royal Barracks', 'River port']));
  });
  it('sklepy: ceny rosną z poziomem, odsprzedaż zawsze tańsza od zakupu', () => {
    for (const o of Object.values(STOCK).flat()) {
      expect(o.price).toBeGreaterThan(0);
      const id = o.item ?? o.mat;
      if (id) { expect(ITEMS[id]).toBeDefined(); expect(sellPrice(id)).toBeLessThanOrEqual(o.price); }
    }
    expect(STOCK.weapons.find((o) => o.id === 'sword3')!.price).toBe(480 * 4);
    const w = { gold: 100, arrows: 0, inv: startInventory('warrior'), cls: 'warrior' as const }, n = w.inv.hpPot;
    expect(buy(w, 'hpPot', STOCK.alchemist)).toBeNull();
    expect([w.gold, w.inv.hpPot]).toEqual([75, n + 1]);
  });
  it('łodzie płyną środkiem rzeki i nikną pod mostami i przy kratach', () => {
    expect(riverAt(T.river, T.river[5][1])).toBeCloseTo(T.river[5][0]);
    const [a, b] = T.bridges[0];
    expect(bargeAlpha((a + b) / 2, T.bridges, 0, 3840)).toBe(0);
    expect(bargeAlpha(b + 300, T.bridges, 0, 3840)).toBe(1);
    expect(bargeAlpha(0, T.bridges, 0, 3840)).toBe(0);
  });

  const W = loadWorld(root);
  it('serwer: zwój wpuszcza zewsząd do miasta, a pieszo z krain się nie wejdzie', () => {
    const wild: Place = { cx: 3, cy: 1, u: 600, v: 600 };
    expect(passageOk(W.map, wild, T.start)).toBe(true);
    expect(passageOk(W.map, wild, { ...T.loftus })).toBe(false);
    expect(passageOk(W.map, T.start, info.start)).toBe(true);
  });
  it('z miejsca po zwoju dojdzie się do każdych drzwi, bramy, Loftusa, portu i mieszkańców', () => {
    const N = (C * T.n) / 4, h = new Uint8Array(N * N), u0 = T.cx * C, v0 = T.cy * C;
    const grid = (W.mobs as unknown as { grids: Map<string, { NC: number; OFF: number; CELL: number; px: Uint8Array; decks: number[][] }> }).grids;
    for (let cj = 0; cj < T.n; cj++) for (let ci = 0; ci < T.n; ci++) {
      const q = grid.get(`${T.cx + ci},${T.cy + cj}`)!;
      for (let j = 0; j < C / 4; j++) for (let i = 0; i < C / 4; i++) h[(cj * C / 4 + j) * N + ci * C / 4 + i] = q.px[((j + q.OFF / 4) * q.NC + i + q.OFF / 4) * 4];
    }
    const at = ([u, v]: readonly [number, number]) => Math.floor((v - v0) / 4) * N + Math.floor((u - u0) / 4), seen = new Uint8Array(N * N), todo = [at(g(T.start))];
    expect(h[todo[0]]).toBe(49);
    seen[todo[0]] = 1;
    while (todo.length) {
      const k = todo.pop()!;
      for (const d of [1, -1, N, -N]) { const n = k + d; if (n < 0 || n >= N * N || seen[n] || !h[n] || Math.abs(h[n] - h[k]) > 12) continue; seen[n] = 1; todo.push(n); }
    }
    const near = (p: readonly [number, number], r = 6) => { const k = at(p); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (seen[k + j * N + i]) return true; return false; };
    const miss: string[] = [];
    for (const [key, i] of Object.entries(info.interiors!)) if (i.door && i.door.cx >= T.cx && i.door.cx < 100 && !near(g(i.door))) miss.push(key);
    for (const f of tornemiaFolk(info)) if (!near(g(f), f.kind === 'crossbow' ? 3 : 8)) miss.push(`${f.name} ${f.cx},${f.cy},${f.u},${f.v}`);
    for (const [u, v] of T.gates) if (!near([u, v])) miss.push(`brama ${u},${v}`);
    for (const p of [...T.guards, ...T.benches]) if (!near(g(p), 8)) miss.push(`straż/ławka ${g(p)}`);
    for (const p of T.patrols) for (const [u, v] of p.route) if (!near([p.cx * C + u, p.cy * C + v])) miss.push(`patrol ${p.cx},${p.cy} ${u},${v}`);
    expect(miss).toEqual([]);
  });
});
