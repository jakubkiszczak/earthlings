// Prawdziwy serwer Colyseus i klienci sieciowi (bez grafiki): wejście, odmowy, cofanie przeskoku, czat, druga karta.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client, type Room } from '@colyseus/sdk';
import { ROOM, type LootMsg, type PartyMsg, type Reward, type Snapshot } from '../src/logic/online';
import type { MobView } from '../src/logic/mobworld';
import { mobDef } from '../src/logic/combat';
import { Oracle } from '../server/oracle';
import { loadWorld } from '../server/world';
import { CLOSE_REPLACED, WorldRoom } from '../server/room';

const PORT = 2571, pose = { t: 0, cx: 1, cy: 1, u: 540, v: 732, h: 48, z: 0, f: 0, a: 'idle', k: 0, boat: false, up: false, hp: 1 };
const who = (name: string, key = `klucz-${name}`) => ({ key, name, race: 'human', cls: 'warrior', look: {}, gear: {}, level: 1, pose });
const W = loadWorld(new URL('../', import.meta.url));
let server: Server;
const enter = async (o: unknown) => {
  const room: Room = await new Client(`ws://127.0.0.1:${PORT}`).joinOrCreate(ROOM, o), got: Record<string, unknown[]> = {};
  room.reconnection.enabled = false;
  room.onMessage('*', (t, m) => { (got[String(t)] ??= []).push(m); });
  return { room, got };
};
const until = (f: () => boolean) => expect.poll(f, { timeout: 3000, interval: 20 }).toBe(true);

beforeAll(async () => {
  server = new Server({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport({}) });
  server.define(ROOM, WorldRoom, { map: W.map, mobs: W, oracle: new Oracle(async (q) => `I see: ${q}`) });
  await server.listen(PORT, '127.0.0.1');
  await matchMaker.createRoom(ROOM, {});
});
afterAll(() => server.gracefullyShutdown(false));

it('dwoje graczy w jednym świecie; oszust i druga karta', async () => {
  const a = await enter(who('Anna')), b = await enter(who('Bartek'));
  const snaps = () => (a.got.snap ?? []) as Snapshot[];
  await until(() => snaps().some((s) => s.enter.some((i) => i.name === 'Bartek')));
  expect(a.room.roomId).toBe(b.room.roomId);

  b.room.send('pose', { ...pose, u: 560 });
  await until(() => snaps().at(-1)!.poses[0]?.[1].u === 560);
  b.room.send('pose', { ...pose, cx: 3 });                                  // przeskok o dwie komórki
  await until(() => (b.got.fix ?? []).length === 1);
  expect(b.got.fix![0]).toEqual({ cx: 1, cy: 1, u: 560, v: 732 });
  b.room.send('pose', 'śmieci');

  for (let i = 0; i < 6; i++) b.room.send('chat', `hej ${i}`);
  await until(() => (b.got.sys ?? []).some((m) => String(m).includes('too fast')));
  expect((a.got.chat ?? []).length).toBe(4);

  await expect(enter(who('ANNA', 'ktoś-inny-1'))).rejects.toMatchObject({ code: 4002 });
  await expect(enter({ ...who('Celina'), race: 'smok' })).rejects.toMatchObject({ code: 4001 });

  let closed = 0;
  a.room.onLeave((c) => { closed = c; });
  const a2 = await enter(who('Anna'));
  await until(() => closed === CLOSE_REPLACED);
  await until(() => ((a2.got.snap ?? []) as Snapshot[]).some((s) => s.poses.length === 1));
  await b.room.leave();
  await until(() => (a2.got.sys ?? []).includes('Bartek leaves the world.'));
  await a2.room.leave();
});

it('wspólny potwór: party dzieli exp po równo, wspólny łup bierze jedna osoba, leczenie dochodzi', async () => {
  // dwie postacie na łące na południe od miasta, obok potworów
  const at = { ...pose, cx: 1, cy: 2, u: 640, v: 300 };
  const a = await enter({ ...who('Dorota'), level: 20, pose: at }), b = await enter({ ...who('Eryk'), level: 10, cls: 'healer', pose: { ...at, u: 660 } });
  const last = <T>(g: Record<string, unknown[]>, k: string) => (g[k] ?? []).at(-1) as T;
  const idB = () => ((a.got.snap ?? []) as Snapshot[]).flatMap((s) => s.enter).find((i) => i.name === 'Eryk')?.id;
  await until(() => !!idB());
  a.room.send('party', { op: 'create', rules: { exp: 'equal', loot: 'free' } });
  await until(() => !!last<PartyMsg>(a.got, 'party'));
  a.room.send('party', { op: 'invite', to: idB() });
  await until(() => (b.got.invite ?? []).length === 1);
  b.room.send('party', { op: 'answer', yes: true });
  await until(() => last<PartyMsg>(b.got, 'party')?.members.length === 2);

  const seen = (g: Record<string, unknown[]>) => ((g.mobs ?? []) as MobView[]).flatMap((v) => v.in);
  await until(() => seen(a.got).length > 0 && seen(b.got).length > 0);
  // ten sam potwór u obojga
  const m = seen(a.got).filter((x) => Math.hypot(x.p[1] - 1280 - 640, x.p[2] - 2560 - 300) < 700 && seen(b.got).some((y) => y.id === x.id))[0], def = mobDef({ kind: m.k, level: m.l });
  for (let i = 0; i < 40 && !a.got.reward?.some((r) => (r as Reward).mob === m.id); i++) { a.room.send('act', { hits: [[m.id, 500]], fx: [] }); await new Promise((r) => setTimeout(r, 60)); }
  const reward = (g: Record<string, unknown[]>) => ((g.reward ?? []) as Reward[]).find((r) => r.mob === m.id);
  await until(() => !!reward(a.got) && !!reward(b.got));
  expect(reward(a.got)!.exp).toBe(Math.round(def.exp / 2));
  expect(reward(b.got)!.exp).toBe(reward(a.got)!.exp);

  // wspólny łup: oboje go widzą, złoto bierze tylko pierwszy w zasięgu
  await until(() => !!last<LootMsg>(a.got, 'loot') && !!last<LootMsg>(b.got, 'loot'));
  const l = last<LootMsg>(a.got, 'loot');
  expect(l.shared).toBe(true);
  expect(last<LootMsg>(b.got, 'loot').id).toBe(l.id);
  const before = (a.got.took ?? []).length;
  a.room.send('take', [l.id, 99]); a.room.send('take', 'śmieci');
  const near = Math.hypot(l.g[0] - 1280 - 640, l.g[1] - 2560 - 300) <= 120;
  a.room.send('take', [l.id, 0]); b.room.send('take', [l.id, 0]);
  await new Promise((r) => setTimeout(r, 200));
  expect((a.got.took ?? []).length - before).toBe(near ? 1 : 0);

  // leczenie innego gracza: tylko uzdrowiciel
  a.room.send('aid', { to: idB(), kind: 'heal', n: 50 });
  const idA = last<PartyMsg>(b.got, 'party').leader;
  b.room.send('aid', { to: idA, kind: 'heal', n: 50 });
  await until(() => (a.got.aid ?? []).length === 1);
  expect(a.got.aid![0]).toEqual({ from: 'Eryk', kind: 'heal', n: 50 });
  expect(b.got.aid ?? []).toEqual([]);

  await b.room.leave();
  await until(() => last<PartyMsg>(a.got, 'party').members.length === 1);
  await a.room.leave();
}, 20_000);

it('pytanie do Dagastusa: odpowiedź tylko dla pytającego i tylko z katedry', async () => {
  const at = { ...pose, ...W.cathedral!, u: 600, v: 176 };
  const a = await enter({ ...who('Felicja'), pose: at }), b = await enter({ ...who('Gustaw'), pose: at }), c = await enter(who('Henryk'));
  await until(() => [a, b, c].every((x) => (x.got.hello ?? []).length === 1));
  c.room.send('ask', 'from the square');                                   // z placu – bez odpowiedzi
  a.room.send('ask', { zły: 'typ' });
  a.room.send('ask', 'where is the fog?');
  await until(() => (a.got.oracle ?? []).length === 1);
  expect(a.got.oracle).toEqual(['I see: where is the fog?']);
  await new Promise((f) => setTimeout(f, 150));
  expect([b.got.oracle, c.got.oracle, b.got.chat]).toEqual([undefined, undefined, undefined]);
  for (const x of [a, b, c]) await x.room.leave();
});
