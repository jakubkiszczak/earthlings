// Konta na prawdziwym serwerze (HTTP + Colyseus) i bazie w pamięci: rejestracja, sesje, kod zmiany hasła, zapis, wejście do świata.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client } from '@colyseus/sdk';
import { Accounts } from '../server/accounts';
import { accountApi } from '../server/api';
import { openDb, type Db } from '../server/db';
import { NEED_ACCOUNT, WorldRoom } from '../server/room';
import { loadWorld } from '../server/world';
import type { PlayerInfo, Snapshot } from '../src/logic/online';
import { ROOM } from '../src/logic/online';
import type { SavedChar } from '../src/logic/save';

const PORT = 2573, W = loadWorld(new URL('../', import.meta.url)), mails: { to: string; text: string }[] = [];
let server: Server, db: Db, clock = 0;
const now = () => Date.now() + clock;
type Reply = { status: number; j: any; headers: Headers };
const api = async (method: string, path: string, body?: unknown, token?: string, headers: Record<string, string> = {}): Promise<Reply> => {
  const r = await fetch(`http://127.0.0.1:${PORT}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, j: await r.json().catch(() => null), headers: r.headers };
};
const PASS = 'zielony-smok-77', hero = (name: string) => ({ name, race: 'human', cls: 'warrior', look: {}, alloc: { str: 4, dex: 2, agi: 0, vit: 4, ene: 0, luc: 0 } });
const join = async (login: string) => (await api('POST', '/register', { login, email: `${login}@example.com`, password: PASS })).j.token as string;

beforeAll(async () => {
  db = await openDb({}, null);
  const A = new Accounts(db, { chests: W.chests, canImport: true, now, mail: async (to, _s, text) => { mails.push({ to, text }); } });
  server = new Server({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport({}), express: (app) => accountApi(app, A, { origins: ['https://gra.example'] }) });
  server.define(ROOM, WorldRoom, { map: W.map, mobs: W, accounts: A });
  await server.listen(PORT, '127.0.0.1');
  await matchMaker.createRoom(ROOM, {});
}, 60_000);
afterAll(async () => { await server.gracefullyShutdown(false); await db.close(); });

it('rejestracja, logowanie i wylogowanie; w bazie nie ma haseł ani tokenów', async () => {
  expect((await api('POST', '/register', { login: 'Ania', email: 'zły', password: PASS })).status).toBe(400);
  expect((await api('POST', '/register', { login: 'Ania', email: 'ania@example.com', password: 'krótkie' })).status).toBe(400);
  expect((await api('POST', '/register', { login: 'Ania', email: 'ania@example.com', password: 'password123' })).status).toBe(400);
  const token = await join('Ania');
  expect((await api('POST', '/register', { login: 'ANIA', email: 'inny@example.com', password: PASS })).status).toBe(409);
  const wrong = await api('POST', '/login', { login: 'Ania', password: 'złe-hasło-123' }), nobody = await api('POST', '/login', { login: 'Nikt', password: PASS });
  expect([wrong.status, wrong.j]).toEqual([nobody.status, nobody.j]);                            // odpowiedź nie zdradza, czy konto istnieje
  const t2 = (await api('POST', '/login', { login: 'ania@example.com', password: PASS })).j.token;
  expect((await api('GET', '/state', undefined, t2)).j).toMatchObject({ login: 'Ania', chars: [] });
  const dump = JSON.stringify([await db.q('select * from accounts'), await db.q('select * from sessions')]);
  for (const s of [PASS, token, t2]) expect(dump).not.toContain(s);
  expect(dump).toContain('$argon2id$');
  await api('POST', '/logout', {}, token);
  expect((await api('GET', '/state', undefined, token)).status).toBe(401);
  expect((await api('GET', '/state', undefined, t2)).status).toBe(200);
});

it('zgadywanie hasła jest blokowane, obca strona nie ma dostępu', async () => {
  await join('Basia');
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await api('POST', '/login', { login: 'Basia', password: `zgaduję-${i}-hasło` })).status;
  expect(last).toBe(429);
  expect((await api('POST', '/login', { login: 'Basia', password: PASS })).status).toBe(429);
  clock += 16 * 60_000;
  expect((await api('POST', '/login', { login: 'Basia', password: PASS })).status).toBe(200);
  expect((await api('GET', '/info', undefined, undefined, { Origin: 'https://zla.example' })).status).toBe(403);
  const ok = await api('GET', '/info', undefined, undefined, { Origin: 'https://gra.example' });
  expect([ok.status, ok.headers.get('access-control-allow-origin')]).toEqual([200, 'https://gra.example']);
});

it('zmiana hasła kodem z e-maila: kod jednorazowy, zamyka stare sesje', async () => {
  const old = await join('Celina'), reset = (o: object) => api('POST', '/reset/confirm', { email: 'celina@example.com', password: 'nowe-hasło-2026', ...o });
  const none = await api('POST', '/reset', { email: 'nie-ma@example.com' }), real = await api('POST', '/reset', { email: 'celina@example.com' });
  expect([none.status, none.j]).toEqual([real.status, real.j]);
  await expect.poll(() => mails.length).toBe(1);
  const code = /password: (\w{10})/.exec(mails[0].text)![1];
  expect((await reset({ code: 'AAAAAAAAAA' })).status).toBe(400);
  expect((await reset({ code })).status).toBe(200);
  expect((await reset({ code })).status).toBe(400);
  expect((await api('GET', '/state', undefined, old)).status).toBe(401);
  expect((await api('POST', '/login', { login: 'Celina', password: 'nowe-hasło-2026' })).status).toBe(200);
});

it('postacie: zawsze od zera, imię jedno na świat, cudzych nie widać, usunięcie za hasłem', async () => {
  const a = await join('Daria'), b = await join('Edek');
  const made = await api('POST', '/characters', { ...hero('Wiedźma'), level: 90, gold: 1e6 }, a);
  expect(made.j).toMatchObject({ name: 'Wiedźma', level: 1, gold: 0 });
  expect((await api('POST', '/characters', hero('WIEDŹMA'), b)).status).toBe(409);
  expect((await api('POST', '/characters', { ...hero('Siłacz'), alloc: { str: 99 } }, b)).status).toBe(400);
  const sa = (await api('GET', '/state', undefined, a)).j, sb = (await api('GET', '/state', undefined, b)).j;
  expect((await api('PUT', `/characters/${made.j.id}`, { writer: sb.writer, seq: 1, char: made.j }, b)).status).toBe(404);
  expect((await api('POST', `/characters/${made.j.id}/delete`, { password: PASS }, b)).status).toBe(404);

  // podrobiony zapis: serwer zostawia swój stan i mówi, co odrzucił
  const r = await api('PUT', `/characters/${made.j.id}`, { writer: sa.writer, seq: 1, char: { ...made.j, level: 60, gold: 99999 } }, a);
  expect(r.j.denied.length).toBeGreaterThan(0);
  expect((await api('GET', '/state', undefined, a)).j.chars[0]).toMatchObject({ level: 1, gold: 0 });
  // karta otwarta wcześniej nie nadpisze nowszej
  expect((await api('PUT', `/characters/${made.j.id}`, { writer: sa.writer, seq: 2, char: made.j }, a)).status).toBe(409);

  expect((await api('POST', `/characters/${made.j.id}/delete`, { password: 'nie-to-hasło' }, a)).status).toBe(403);
  expect((await api('POST', `/characters/${made.j.id}/delete`, { password: PASS }, a)).j.deleteAt).toBeGreaterThan(now());
  await api('POST', `/characters/${made.j.id}/restore`, {}, a);
  clock += 5 * 3600_000;
  expect((await api('GET', '/state', undefined, a)).j.chars).toHaveLength(1);
  await api('POST', `/characters/${made.j.id}/delete`, { password: PASS }, a);
  clock += 5 * 3600_000;
  expect((await api('GET', '/state', undefined, a)).j.chars).toHaveLength(0);
});

it('przeniesienie postaci z przeglądarki', async () => {
  const t = await join('Franek'), c = { ...hero('Dawny'), id: 'stare', look: {}, level: 7, exp: 1e9, gold: 321, pos: null, created: 1, played: 1 };
  const r = await api('POST', '/import', { chars: [c, { zły: 1 }], stash: { items: ['armor3'] } }, t);
  expect(r.j).toEqual({ added: ['Dawny'], taken: [] });
  const s = (await api('GET', '/state', undefined, t)).j;
  expect(s.chars[0]).toMatchObject({ name: 'Dawny', level: 7, gold: 321 });
  expect(s.stash.items[0]).toBe('armor3');
  expect((await api('POST', '/import', { chars: [c] }, t)).j.taken).toEqual(['Dawny']);
});

it('wspólny świat: tylko z kontem, dane postaci z bazy; łup z potwora da się zapisać', async () => {
  const t = await join('Grazyna'), g: SavedChar = (await api('POST', '/characters', hero('Łowczyni'), t)).j;
  const at = { t: 0, cx: 1, cy: 2, u: 640, v: 300, h: 48, z: 0, f: 0, a: 'idle', k: 0, boat: false, up: false, hp: 1 };
  const enter = (o: object) => new Client(`ws://127.0.0.1:${PORT}`).joinOrCreate(ROOM, { key: 'klucz-testowy', name: 'Podszywka', race: 'elf', cls: 'wizard', look: {}, gear: {}, level: 99, pose: at, ...o });
  await expect(enter({})).rejects.toMatchObject({ code: NEED_ACCOUNT });
  await expect(enter({ token: 'zmyślony', char: g.id })).rejects.toMatchObject({ code: NEED_ACCOUNT });

  const t2 = await join('Henia'), h: SavedChar = (await api('POST', '/characters', hero('Świadek'), t2)).j;
  const room = await enter({ token: t, char: g.id }), seen: PlayerInfo[] = [];
  const got: { reward: { mob: number; exp: number }[]; loot: { roll: { gold: number } }[]; mobs: { in: { id: number }[] }[] } = { reward: [], loot: [], mobs: [] };
  // nasłuch od razu po wejściu: potwory w zasięgu serwer wysyła raz, a wejście drugiego gracza może potrwać
  room.onMessage('*', (k, m) => { if (k === 'reward' || k === 'loot' || k === 'mobs') got[k].push(m as never); });
  const other = await enter({ token: t2, char: h.id });
  other.onMessage('*', (k, m) => { if (k === 'snap') seen.push(...(m as Snapshot).enter); });
  await expect.poll(() => seen.length, { timeout: 5000 }).toBeGreaterThan(0);
  expect(seen[0]).toMatchObject({ name: 'Łowczyni', race: 'human', cls: 'warrior', level: 1 });
  expect(JSON.stringify(seen)).not.toContain(t);

  // potwory pojawiają się losowo – w wolnym CI pierwszy wchodzi w zasięg wzroku nawet po kilku sekundach
  await expect.poll(() => got.mobs.flatMap((v) => v.in).length, { timeout: 15000 }).toBeGreaterThan(0);
  const ids = got.mobs.flatMap((v) => v.in).map((m) => m.id);
  for (let i = 0; i < 100 && !got.loot.length; i++) { room.send('act', { hits: ids.slice(0, 6).map((id) => [id, 500]), fx: [] }); await new Promise((r) => setTimeout(r, 60)); }
  await expect.poll(() => got.reward.length && got.loot.length, { timeout: 5000 }).toBeTruthy();
  await room.leave();
  const s = (await api('GET', '/state', undefined, t)).j, exp = got.reward.reduce((n, r) => n + r.exp, 0), gold = got.loot.reduce((n, l) => n + l.roll.gold, 0);
  const put = (seq: number, o: object) => api('PUT', `/characters/${g.id}`, { writer: s.writer, seq, char: { ...s.chars[0], ...o } }, t);
  // poziom z sumy: na pierwszym poziomie całe doświadczenie wpisane wprost
  expect((await put(1, { gold })).j.denied).toEqual([]);
  expect((await put(2, { gold: gold + 5000 })).j.denied).toEqual([expect.stringContaining('gold')]);
  expect(exp).toBeGreaterThan(0);
  await other.leave();
}, 30_000);
