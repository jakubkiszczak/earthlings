// Serwer wspólnego świata (etap 2). Uruchomienie: npm run server. Domyślnie słucha tylko na tym komputerze;
// HOST i PORT w zmiennych środowiska. Nie ma tu haseł ani kluczy – konta i baza dojdą w kroku 3.
import { readFileSync } from 'node:fs';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { onlineMap, ROOM, type RawWorld } from '../src/logic/online';
import { WorldRoom } from './room';

const port = Number(process.env.PORT ?? 2567), host = process.env.HOST ?? '127.0.0.1';
const world = JSON.parse(readFileSync(new URL('../assets/generated/world/world.json', import.meta.url), 'utf8')) as RawWorld;

const server = new Server({ greet: false, transport: new WebSocketTransport({ maxPayload: 8 * 1024, pingInterval: 5000, pingMaxRetries: 2 }) });
server.define(ROOM, WorldRoom, { map: onlineMap(world) });
await server.listen(port, host);
await matchMaker.createRoom(ROOM, {});
console.log(`Glastemia – serwer wspólnego świata: ws://${host}:${port}`);
