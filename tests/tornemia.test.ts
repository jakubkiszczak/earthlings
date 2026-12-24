// Tornemia: dane miasta z world.json, sklepy, osobny obszar online, chodzenie między ważnymi miejscami.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readPng } from '../server/png';
import { loadWorld } from '../server/world';
import { areaOf, mapPlaces, mapRegions } from '../src/data/mapplaces';
import { tornemiaFolk } from '../src/data/tornemia';
import { allianceFromSave, allianceGoal, allianceStep, allMet, leaderByName, leaderDialog, LEADERS, newAlliance, ODRIC, odricDialog } from '../src/logic/alliance';
import { MOBS, mobAgi, mobDef, type Mob } from '../src/logic/combat';
import { rollLoot } from '../src/logic/items';
import { bargeAlpha, BOAT_HALF, BOAT_LEN, gateArch, gateOpen, inHull, laneAt, mastDown, MOOR, PORT_LANES, riverAt, shove, trackAt } from '../src/logic/barges';
import { deckIn, isArched, type Deck } from '../src/logic/decks';
import { ITEMS } from '../src/logic/items';
import { passageOk, type Place } from '../src/logic/online';
import { buy, sellPrice, STALLS, STOCK } from '../src/logic/shop';
import { startInventory } from '../src/logic/items';
import type { WorldInfo } from '../src/types';

const root = new URL('../', import.meta.url), info = JSON.parse(readFileSync(new URL('assets/generated/world/world.json', root), 'utf8')) as WorldInfo;
const T = info.tornemia!, C = info.cellSize, g = (p: Place): [number, number] => [p.cx * C + p.u, p.cy * C + p.v];

describe('Tornemia', () => {
  it('25 komórek osobnej krainy (miasto 3 × 3 i okolice); każdy sklep ma własne wnętrze', () => {
    expect(info.cells.filter((c) => c.group === 'tornemia')).toHaveLength(25);
    expect([T.land.w, T.land.h]).toEqual([5, 5]);
    for (const c of info.cells.filter((x) => x.group === 'tornemia')) for (const r of ['', '_r1', '_r2', '_r3']) expect(existsSync(new URL(`assets/generated/world/${c.dir}/meta${r}.json`, root))).toBe(true);
    expect(Object.values(info.interiors!).filter((i) => i.stock).map((i) => i.stock)).toEqual(['weapons', 'armour', 'jewels', 'alchemist']);
    expect(new Set(Object.values(info.interiors!).filter((i) => i.stock).map((i) => i.dir)).size).toBe(4);
    expect(T.guards).toHaveLength(10);
    expect(T.crossbows).toHaveLength(16);
    expect([T.wells.length, T.stalls.length, T.lions.length]).toEqual([6, 7, 4]);
    const wall = T.benches.map(g).filter((p) => Math.abs(Math.hypot(p[0] - T.center[0], p[1] - T.center[1]) - T.radius) < 28);
    expect(wall).toHaveLength(18);                         // ławki na murze co ok. 20 kafli
  });
  it('mapa: miasto na własnym planie, nie na mapie świata', () => {
    expect(areaOf(info, T.center)).toBe('tornemia');
    expect(areaOf(info, [1920, 1920])).toBe('map');
    expect(mapRegions(info).some((r) => r.name === 'Tornemia')).toBe(false);
    expect(mapRegions(info, 'tornemia').map((r) => r.name).sort()).toEqual(['Amberwood', "Leviathan's Rib", 'Millbrook Fields', 'Saltreed Coast', 'Thistledown Hills', 'Tornemia']);
    expect(areaOf(info, T.village.center)).toBe('tornemia');
    expect(mapPlaces(info, 'tornemia').map((p) => p.name)).toEqual(expect.arrayContaining(['Royal Palace', 'Grand Cathedral', 'Royal Barracks', 'River port']));
  });
  it('sklepy: ceny rosną z poziomem, odsprzedaż zawsze tańsza od zakupu', () => {
    for (const o of [...Object.values(STOCK), ...Object.values(STALLS)].flat()) {
      expect(o.price).toBeGreaterThan(0);
      const id = o.item ?? o.mat;
      if (id) { expect(ITEMS[id]).toBeDefined(); expect(sellPrice(id)).toBeLessThanOrEqual(o.price); }
    }
    expect(STOCK.weapons.find((o) => o.id === 'sword3')!.price).toBe(480 * 4);
    const w = { gold: 100, arrows: 0, inv: startInventory('warrior'), cls: 'warrior' as const }, n = w.inv.hpPot;
    expect(buy(w, 'hpPot', STOCK.alchemist)).toBeNull();
    expect([w.gold, w.inv.hpPot]).toEqual([75, n + 1]);
  });
  it('targ: siedmiu sprzedawców w dwóch rzędach, wszystkie rasy różnych ras (bez półolbrzyma) i każdy ma inny towar', () => {
    const f = tornemiaFolk(info).filter((x) => x.kind === 'trader');
    expect(f).toHaveLength(7);
    expect(new Set(f.map((x) => x.look)).size).toBe(7);
    expect(new Set(T.stalls.map((q) => q.cy * C + q.v)).size).toBe(2);
    for (const x of f) expect(STALLS[x.shop!]?.length, x.name).toBeGreaterThan(0);
  });
  it('łodzie płyną środkiem rzeki pod mostami (maszt w dół), nikną dopiero za murem na skraju krainy', () => {
    expect(riverAt(T.river, T.river[5][1])).toBeCloseTo(T.river[5][0]);
    const [a, b] = T.bridges[0];
    expect(bargeAlpha((a + b) / 2, 0, 3840)).toBe(1);
    expect(bargeAlpha(0, 0, 3840)).toBe(0);
    expect(mastDown((a + b) / 2, T.bridges)).toBe(true);
    expect(mastDown(b + 300, T.bridges)).toBe(false);
  });
  it('bramy rzeczne: dwie, otwierają się przed łodzią i zamykają za nią; kadłub mieści się pod łukiem', () => {
    expect(T.riverGates).toHaveLength(2);
    for (const q of T.riverGates) {
      expect(Math.abs(Math.hypot(q.g[0] - T.center[0], q.g[1] - T.center[1]) - T.radius)).toBeLessThan(4);
      expect(Math.abs(riverAt(T.river, q.g[1]) - q.g[0])).toBeLessThan(6);
      expect(gateArch(q, laneAt(q.g[1], T.riverGates) + 21)).toBeGreaterThan(100);          // dziób i burta z zapasem nad pokładem
    }
    const at = (v: number, dir: 1 | -1) => gateOpen(1000, [{ v, dir }]);
    expect([at(700, 1), at(1000 - BOAT_LEN - 40, 1), at(1000, 1), at(1000 + BOAT_LEN, 1), at(1200, 1), at(1200, -1), at(800, -1)]).toEqual([false, true, true, true, false, true, false]);
  });
  it('łódź zsuwa pływaka z drogi na bok i płynie dalej; od burty nie da się wejść; przy brzegu spycha na drugą stronę', () => {
    const water = () => true, pad = 10, dt = 1 / 60;
    for (const x0 of [-20, -3, 0, 7, 25]) {
      let p: [number, number] = [x0, 200], far = 0;
      for (let v = 0; v < 400; v += 20 * dt) {
        const to = shove({ g: [0, v], d: [0, 1] }, p, pad, water, 420 * dt);
        if (!to) continue;
        far = Math.max(far, Math.hypot(to[0] - p[0], to[1] - p[1]));
        p = to;
        expect(inHull({ g: [0, v], d: [0, 1] }, p, pad)).toBe(false);
      }
      expect(p[1]).toBeCloseTo(200);                                    // tylko w bok, nie ciągnie ze sobą
      expect(Math.abs(p[0])).toBeCloseTo(BOAT_HALF + pad, 0);
      expect(far).toBeLessThan(1);                                      // płynnie, bez przeskoków
    }
    // pływak prze w burtę z pełną prędkością
    let q: [number, number] = [60, 0];
    for (let i = 0; i < 200; i++) { q = [q[0] - 1.5, q[1]]; q = shove({ g: [0, 0], d: [0, 1] }, q, pad, water, 420 * dt) ?? q; }
    expect(q[0]).toBeCloseTo(BOAT_HALF + pad);
    // po prawej brzeg: na lewą burtę
    let w: [number, number] = [5, 0];
    for (let i = 0; i < 60; i++) w = shove({ g: [0, 0], d: [0, 1] }, w, pad, (u) => u < 20, 420 * dt) ?? w;
    expect(w[0]).toBeCloseTo(-BOAT_HALF - pad);
  });
  it('dystrykty: siedem siedzib rad z dowódcą i radą, mieszkańcy ras i miejsca na mapie', () => {
    const halls = Object.entries(info.interiors!).filter(([k]) => k.startsWith('hall_'));
    expect(halls.map(([k]) => k.slice(5)).sort()).toEqual(['dwarf', 'elf', 'halfling', 'human', 'minotaur', 'orc', 'undead']);
    for (const [k, h] of halls) {
      expect(h.staff, k).toHaveLength(3);
      expect(h.staff![0].city).toMatch(/^chief/);
      expect(existsSync(new URL(`assets/generated/world/${h.dir}/meta.json`, root))).toBe(true);
      expect(mapPlaces(info, 'tornemia').some((p) => p.name.startsWith(h.name))).toBe(true);
    }
    const all = [...halls.flatMap(([, h]) => h.staff!.map((x) => x.name)), ...tornemiaFolk(info).filter((f) => f.kind !== 'crossbow').map((f) => f.name)];
    expect(new Set(all).size).toBe(all.length);              // nikt nie jest w dwóch miejscach naraz
    expect(tornemiaFolk(info).filter((f) => f.kind === 'citizen')).toHaveLength(21);
  });
  it('łodzie mijają zacumowane przy pomostach i siebie nawzajem, nie wychodząc z rzeki', () => {
    const port: [number, number] = [Math.min(...T.jetties.map((j) => j[1])), Math.max(...T.jetties.map((j) => j[1]))], v0 = T.river[0][1], v1 = T.river[T.river.length - 1][1];
    let was: [number, number] | null = null;
    for (let v = v0; v <= v1; v += 8) {
      const a = trackAt(v, -1, T.riverGates, port), b = trackAt(v, 1, T.riverGates, port);
      expect(b - a).toBeGreaterThan(2 * BOAT_HALF);                      // dwie łodzie obok siebie
      expect(Math.max(-a, b) + BOAT_HALF).toBeLessThan(T.riverHalf);
      if (v > port[0] - BOAT_LEN && v < port[1] + BOAT_LEN) for (const j of T.jetties) if (Math.abs(j[1] - v) < BOAT_LEN) expect(riverAt(T.river, v) + a - BOAT_HALF - (j[0] - MOOR + BOAT_LEN)).toBeGreaterThan(0);
      if (T.bridges.some(([p, q]) => v > p - 20 && v < q + 20)) expect(Math.max(-a, b) + BOAT_HALF).toBeLessThan(124);      // pod łukiem mostu (BR_ARCH = 128)
      if (was) expect(Math.max(Math.abs(was[0] - a), Math.abs(was[1] - b))).toBeLessThan(4);      // łagodny łuk
      was = [a, b];
    }
    expect(PORT_LANES.down - PORT_LANES.up).toBeGreaterThan(2 * BOAT_HALF);
  });
  it('zadanie Odrica: siedmiu przywódców (w siedzibach i w wiosce), powrót, nagroda raz', () => {
    expect(new Set(LEADERS.map((l) => l.race)).size).toBe(7);
    const folk = tornemiaFolk(info).map((f) => f.name);
    for (const l of LEADERS) {
      if (l.hall) expect(info.interiors![l.hall].staff![0].name).toBe(l.name); else expect(folk).toContain(l.name);
      expect(leaderByName(l.name)).toBe(l.race);
    }
    expect(info.interiors!.palace.staff!.some((x) => x.name === ODRIC)).toBe(true);
    const s = newAlliance();
    expect([allianceStep(s, 'met:elf'), allianceStep(s, 'report'), leaderDialog(s, 'elf'), allianceGoal(s)]).toEqual([null, null, null, null]);
    expect(odricDialog(s).choices.some((c) => c.fx)).toBe(true);
    expect(allianceStep(s, 'start')).not.toBeNull();
    expect(allianceStep(s, 'start')).toBeNull();
    for (const l of LEADERS) { expect(leaderDialog(s, l.race)!.choices[0].fx).toEqual([{ run: `ally:met:${l.race}` }]); expect(allianceStep(s, `met:${l.race}`)!.exp).toBeGreaterThan(0); expect(allianceStep(s, `met:${l.race}`)).toBeNull(); }
    expect(allMet(s)).toBe(true);
    expect(allianceStep(s, 'report')!.gold).toBeGreaterThan(0);
    expect(allianceStep(s, 'report')).toBeNull();
    expect(allianceFromSave(JSON.parse(JSON.stringify({ alliance: s })))).toEqual(s);
    expect(allianceFromSave({ alliance: { stage: 'reported', met: ['elf', 'x', 7] } })).toEqual({ stage: 'active', met: ['elf'] });
    expect(allianceFromSave({ alliance: 'x' })).toEqual(newAlliance());
  });
  it('motyl: 1 pkt życia i zero obrażeń na każdym poziomie, Zwinność 300, latający pyłek w połowie przypadków', () => {
    const m = (level: number) => ({ kind: 'butterfly', level }) as unknown as Mob;
    for (const l of [7, 8, 10]) { expect(mobDef(m(l))).toMatchObject({ hp: 1, dmg: 0 }); expect(mobAgi(m(l))).toBe(300); }
    expect(MOBS.butterfly.aggro).toBe(0);
    expect([rollLoot('butterfly', 0, () => 0.49), rollLoot('butterfly', 0, () => 0.51)]).toEqual([
      { gold: 0, hpPot: false, mpPot: false, item: null, mats: ['flying_powder'] }, { gold: 0, hpPot: false, mpPot: false, item: null }]);
  });


  it('pałac: cztery piętra jedno nad drugim; z wejścia dojdzie się do schodów, każdej osoby, trasy straży i krzesła', () => {
    const I = info.interiors!, keys = ['palace', 'palace_2', 'palace_3', 'palace_4'], miss: string[] = [];
    expect(keys.map((k) => I[k].parent)).toEqual([undefined, 'palace', 'palace_2', 'palace_3']);
    const all = keys.flatMap((k) => I[k].staff!);
    expect(all.filter((x) => x.name === 'Royal Guard').length).toBeLessThan(28);                    // połowa dawnej straży
    expect(all.some((x) => /^(King|Queen) /.test(x.name))).toBe(false);   // tron jest pusty
    for (const [n, key] of keys.entries()) {
      const it = I[key], dir = new URL(`assets/generated/world/${it.dir}/`, root);
      const m = JSON.parse(readFileSync(new URL('meta.json', dir), 'utf8')) as { NC: number; CELL: number; OFF: number }, px = readPng(readFileSync(new URL('walk.png', dir))).px;
      const H = (i: number, j: number) => (i < 0 || j < 0 || i >= m.NC || j >= m.NC ? 0 : px[(j * m.NC + i) * 4]), at = (u: number, v: number): [number, number] => [Math.floor((u + m.OFF) / m.CELL), Math.floor((v + m.OFF) / m.CELL)];
      const seen = new Uint8Array(m.NC * m.NC), todo = [at(it.spawn[0], it.spawn[1])];
      expect(H(...todo[0]), key).toBe(it.floor! + 1);
      seen[todo[0][1] * m.NC + todo[0][0]] = 1;
      while (todo.length) {
        const [i, j] = todo.pop()!;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b, h = H(x, y); if (!h || seen[y * m.NC + x] || Math.abs(h - H(i, j)) > 8) continue; seen[y * m.NC + x] = 1; todo.push([x, y]); }
      }
      const near = (what: string, u: number, v: number, r: number) => { const [i, j] = at(u, v); for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (seen[(j + y) * m.NC + i + x]) return; miss.push(`${key}: ${what} ${u},${v}`); };
      near('wyjście', it.exit[0], it.exit[1], 1);
      const up = keys[n + 1] && I[keys[n + 1]];
      if (up) {                                              // drzwi piętra i miejsce po zejściu
        near('schody', up.door!.u, up.door!.v, 1);
        near('zejście', up.door!.u + up.back![0], up.door!.v + up.back![1], 1);
        expect(H(...at(up.door!.u, up.door!.v))).toBeGreaterThan(it.floor! + 60);
      }
      for (const q of it.staff!) {
        near(q.name, q.u, q.v, 7);
        for (const [u, v] of q.route?.pts ?? []) near(`trasa ${q.name}`, u, v, 1);
      }
      for (const q of it.seats ?? []) near('krzesło', q.u, q.v, 5);
    }
    expect(miss).toEqual([]);
  });

  const W = loadWorld(root);
  it('serwer: zwój wpuszcza zewsząd do miasta, a pieszo z krain się nie wejdzie', () => {
    const wild: Place = { cx: 3, cy: 1, u: 600, v: 600 };
    expect(passageOk(W.map, wild, T.start)).toBe(true);
    expect(passageOk(W.map, wild, { ...T.loftus })).toBe(false);
    expect(passageOk(W.map, T.start, info.start)).toBe(true);
  });
  it('z miejsca po zwoju dojdzie się do każdych drzwi, bramy, Loftusa, portu i mieszkańców', () => {
    const A = T.land, N = (C * A.w) / 4, h = new Uint8Array(N * N), low = new Uint8Array(N * N), u0 = A.cx * C, v0 = A.cy * C;     // miasto i okolice
    const grid = (W.mobs as unknown as { grids: Map<string, { NC: number; OFF: number; CELL: number; px: Uint8Array; decks: number[][] }> }).grids;
    for (let cj = 0; cj < A.h; cj++) for (let ci = 0; ci < A.w; ci++) {
      const q = grid.get(`${A.cx + ci},${A.cy + cj}`)!;
      for (let j = 0; j < C / 4; j++) for (let i = 0; i < C / 4; i++) {
        const k = (cj * C / 4 + j) * N + ci * C / 4 + i, d = deckIn((q.decks as unknown as Deck[]).filter(isArched), i * 4 + 2, j * 4 + 2);
        low[k] = q.px[((j + q.OFF / 4) * q.NC + i + q.OFF / 4) * 4];
        h[k] = d ? Math.round(d[4]) + 1 : low[k];              // most: po wierzchu
      }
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
    // wyjście z wnętrza stawia bohatera dokładnie w tym punkcie: musi być wolny (z zapasem) i połączony z miastem
    for (const [key, i] of Object.entries(info.interiors!)) if (i.door && i.back && i.door.cx >= T.cx && i.door.cx < 100) {
      const [u, v] = g(i.door), k = at([u + i.back[0], v + i.back[1]]);
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (!seen[k + y * N + x]) { miss.push(`wyjście ${key}: ${x * 4},${y * 4}`); y = 9; break; }
    }
    for (const f of tornemiaFolk(info)) if (!near(g(f), f.kind === 'crossbow' ? 3 : 8)) miss.push(`${f.name} ${f.cx},${f.cy},${f.u},${f.v}`);
    for (const [name, p] of [['wioska', T.village.center], ['wrota podziemi', T.gate], ...T.mills.map((m) => ['wiatrak', m]), ...T.pastures.map((q) => ['pastwisko', [q.g[0] + q.w / 2, q.g[1] + q.h / 2]])] as [string, [number, number]][]) if (!near(p, 12)) miss.push(`${name} ${p}`);
    for (const [u, v] of T.gates) if (!near([u, v])) miss.push(`brama ${u},${v}`);
    for (const p of [...T.guards, ...T.benches]) if (!near(g(p), 8)) miss.push(`straż/ławka ${g(p)}`);
    for (const p of T.patrols) for (const [u, v] of p.route) if (!near([p.cx * C + u, p.cy * C + v])) miss.push(`patrol ${p.cx},${p.cy} ${u},${v}`);
    // patrole kuszników: cały łuk na murze, bez spadków i ścian po drodze
    for (const f of tornemiaFolk(info)) if (f.arc) for (let k = -1; k <= 1; k += 0.05) {
      const a = f.arc.a + k * f.arc.half, p = [f.arc.c[0] + Math.cos(a) * f.arc.r, f.arc.c[1] + Math.sin(a) * f.arc.r] as const;
      if (h[at(p)] !== 48 + 156 + 1) miss.push(`mur ${a.toFixed(2)}: ${h[at(p)]}`);
    }
    // mosty: po wierzchu z brzegu na brzeg, a pod łukiem woda na przestrzał
    for (const [a, b] of T.bridges) {
      const v = (a + b) / 2, r = riverAt(T.river, v);
      for (let u = -240; u <= 240; u += 4) if (!seen[at([r + u, v])]) miss.push(`most ${v}: przerwa ${u}`);
      for (let y = a - 120; y <= b + 120; y += 4) { const x = low[at([riverAt(T.river, y) + 24, y])]; if (x !== 35) miss.push(`pod mostem ${v}: ${y} ${x}`); }   // tuż za końcem pomostów portu
    }
    // brama rzeczna: po obu stronach woda, nad łukiem korona muru (wpław z miasta się nie wypłynie, łodzie płyną dołem)
    for (const q of T.riverGates) for (let y = q.g[1] - 120; y <= q.g[1] + 120; y += 4) {
      const x = low[at([riverAt(T.river, y), y])];
      if (x !== (Math.abs(y - q.g[1]) < 24 ? 205 : 35) && Math.abs(Math.abs(y - q.g[1]) - 36) > 12) miss.push(`brama rzeczna: ${y - q.g[1]} ${x}`);
    }
    expect(miss).toEqual([]);
  });
});
