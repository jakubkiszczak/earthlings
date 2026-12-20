// Prawdziwy serwer Colyseus i klienci sieciowi (bez grafiki): wejście, odmowy, cofanie przeskoku, czat, druga karta.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client, type Room } from '@colyseus/sdk';
import { onlineMap, ROOM, type RawWorld, type Snapshot } from '../src/logic/online';
import { CLOSE_REPLACED, WorldRoom } from '../server/room';

const PORT = 2571, pose = { t: 0, cx: 1, cy: 1, u: 540, v: 732, h: 48, z: 0, f: 0, a: 'idle', k: 0, boat: false, up: false, hp: 1 };
const who = (name: string, key = `klucz-${name}`) => ({ key, name, race: 'human', cls: 'warrior', look: {}, gear: {}, level: 1, pose });
let server: Server;
const enter = async (o: unknown) => {
  const room: Room = await new Client(`ws://127.0.0.1:${PORT}`).joinOrCreate(ROOM, o), got: Record<string, unknown[]> = {};
  room.reconnection.enabled = false;
  room.onMessage('*', (t, m) => { (got[String(t)] ??= []).push(m); });
  return { room, got };
};
const until = (f: () => boolean) => expect.poll(f, { timeout: 3000, interval: 20 }).toBe(true);

beforeAll(async () => {
  const world = JSON.parse(readFileSync('assets/generated/world/world.json', 'utf8')) as RawWorld;
  server = new Server({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport({}) });
  server.define(ROOM, WorldRoom, { map: onlineMap(world) });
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
