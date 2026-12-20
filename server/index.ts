// Serwer wspólnego świata, kont i zapisu postaci. Uruchomienie: npm run server. Domyślnie słucha tylko na tym komputerze.
// Ustawienia wyłącznie w zmiennych środowiska – żadnych haseł ani kluczy w repozytorium:
//   HOST, PORT · DATABASE_URL (PostgreSQL; bez niego baza w DATA_DIR) · ALLOWED_ORIGINS (adresy gry) · TRUST_PROXY=1
//   ANTHROPIC_API_KEY (Dagastus) · GUESTS=on (wejście bez konta – tylko testy) · IMPORT=on|off (przenoszenie postaci z przeglądarki)
//   ADMIN_PORT (panel superadmina, domyślnie 2580), ADMIN_HOST (domyślnie 127.0.0.1), ADMIN=off – bez panelu
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ROOM } from '../src/logic/online';
import { Accounts, type Mailer } from './accounts';
import { AdminAuth, adminApp } from './admin';
import { accountApi } from './api';
import { Hub } from './hub';
import { Moderation } from './moderation';
import { openDb } from './db';
import { claudeAsk, Oracle } from './oracle';
import { WorldRoom } from './room';
import { loadWorld } from './world';

const env = process.env, port = Number(env.PORT ?? 2567), host = env.HOST ?? '127.0.0.1', local = host === '127.0.0.1' || host === 'localhost';
const data = env.DATA_DIR ?? '.data';
const world = loadWorld(new URL('../', import.meta.url)), db = await openDb(env, data === ':memory:' ? null : data);

// poczta: do czasu wyboru dostawcy wiadomości trafiają do plików na tym komputerze (tylko serwer lokalny)
const outbox: Mailer = async (to, subject, text) => {
  mkdirSync(`${data}/mail`, { recursive: true, mode: 0o700 });
  writeFileSync(`${data}/mail/${Date.now()}.txt`, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600 });
};
const mod = new Moderation(db), hub = new Hub();
await mod.closeOpenPlays();
await mod.sweep();
setInterval(() => void mod.sweep().catch(() => undefined), 6 * 3600_000).unref();
const accounts = new Accounts(db, { chests: world.chests, mail: local && data !== ':memory:' ? outbox : null, canImport: env.IMPORT ? env.IMPORT === 'on' : local, mod });

const ask = claudeAsk();
const server = new Server({
  greet: false, transport: new WebSocketTransport({ maxPayload: 8 * 1024, pingInterval: 5000, pingMaxRetries: 2 }),
  express: (app) => accountApi(app, accounts, { origins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean), trustProxy: env.TRUST_PROXY === '1', mod }),
});
server.define(ROOM, WorldRoom, { map: world.map, mobs: world, oracle: new Oracle(ask), accounts, guests: env.GUESTS === 'on', mod, hub });
server.onShutdown(() => accounts.close());
await server.listen(port, host);
await matchMaker.createRoom(ROOM, {});
console.log(`Glastemia – serwer wspólnego świata: ws://${host}:${port}`);
console.log(`Konta: baza ${db.kind === 'postgres' ? 'PostgreSQL (DATABASE_URL)' : `lokalna (${data})`}${env.GUESTS === 'on' ? ', goście wpuszczani' : ''}`);
if (env.ADMIN !== 'off') {
  const app = express(), aport = Number(env.ADMIN_PORT ?? 2580), ahost = env.ADMIN_HOST ?? '127.0.0.1';
  adminApp(app, { db, auth: new AdminAuth(db), accounts, mod, hub, trustProxy: env.TRUST_PROXY === '1', staticDir: fileURLToPath(new URL('../dist-admin/', import.meta.url)) });
  createServer(app).listen(aport, ahost, () => console.log(`Panel superadmina: http://${ahost}:${aport} (konto: npm run admin -- create <login>)`));
}
console.log(`Dagastus: ${ask ? 'odpowiada model Claude' : 'gotowe wskazówki (brak ANTHROPIC_API_KEY)'}`);
