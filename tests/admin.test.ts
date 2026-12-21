// Panel superadmina na prawdziwym serwerze (HTTP + Colyseus) i bazie w pamięci: logowanie z kodem TOTP, blokada z rozłączeniem,
// wyciszenie na czacie, dziennik, oddanie złota z ponownym potwierdzeniem, zgłoszenie błędu z gry.
import { createServer, type Server as Http } from 'node:http';
import { afterAll, beforeAll, expect, it } from 'vitest';
import express from 'express';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client } from '@colyseus/sdk';
import { Accounts } from '../server/accounts';
import { AdminAuth, adminApp, createAdmin, maskEmail } from '../server/admin';
import { accountApi } from '../server/api';
import { openDb, type Db } from '../server/db';
import { Hub } from '../server/hub';
import { Moderation } from '../server/moderation';
import { CLOSE_STAFF, WorldRoom } from '../server/room';
import { base32, checkTotp, totp, unbase32 } from '../server/totp';
import { loadWorld } from '../server/world';
import { ROOM } from '../src/logic/online';

const PORT = 2574, APORT = 2575, W = loadWorld(new URL('../', import.meta.url));
let server: Server, panel: Http, db: Db, secret = '', password = '';
type Reply = { status: number; j: any };
const call = async (base: string, method: string, path: string, body?: unknown, token?: string): Promise<Reply> => {
  const r = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, j: await r.json().catch(() => null) };
};
const game = (m: string, p: string, b?: unknown, t?: string) => call(`http://127.0.0.1:${PORT}/api`, m, p, b, t);
const adm = (m: string, p: string, b?: unknown, t?: string) => call(`http://127.0.0.1:${APORT}/admin-api`, m, p, b, t);
const PASS = 'zielony-smok-77';
const hero = (name: string) => ({ name, race: 'human', cls: 'warrior', look: {}, alloc: { str: 4, dex: 2, agi: 0, vit: 4, ene: 0, luc: 0 } });

beforeAll(async () => {
  db = await openDb({}, null);
  const mod = new Moderation(db), hub = new Hub();
  const A = new Accounts(db, { chests: W.chests, canImport: true, mod });
  server = new Server({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport({}), express: (app) => accountApi(app, A, { mod }) });
  server.define(ROOM, WorldRoom, { map: W.map, mobs: W, accounts: A, mod, hub });
  await server.listen(PORT);
  await matchMaker.createRoom(ROOM, {});
  const app = express();
  adminApp(app, { db, auth: new AdminAuth(db), accounts: A, mod, hub });
  panel = createServer(app).listen(APORT, '127.0.0.1');
  ({ secret, password } = await createAdmin(db, 'Kuba'));
}, 60_000);
afterAll(async () => { panel.close(); await server.gracefullyShutdown(false); await db.close(); });

it('TOTP: zgodny z RFC 6238 i base32 w obie strony', () => {
  // wektor z RFC 6238 (sekret „12345678901234567890”, t = 59 s → 94287082, ostatnie 6 cyfr)
  const s = base32(Buffer.from('12345678901234567890'));
  expect(totp(s, 59_000)).toBe('287082');
  expect(unbase32(s).toString()).toBe('12345678901234567890');
  expect(checkTotp(s, '287082', 59_000)).toBe(true);
  expect(checkTotp(s, '287083', 59_000)).toBe(false);
  expect(maskEmail('kowalski@example.com')).toBe('ko••••••@example.com');
});

it('logowanie do panelu wymaga hasła i kodu; konto gracza nie wpuszcza', async () => {
  expect((await adm('POST', '/login', { login: 'Kuba', password, code: '000000' })).status).toBe(401);
  expect((await adm('POST', '/login', { login: 'Kuba', password: 'zle', code: totp(secret) })).status).toBe(401);
  expect((await adm('GET', '/dashboard')).status).toBe(401);
  await game('POST', '/register', { login: 'gracz1', email: 'gracz1@example.com', password: PASS });
  expect((await adm('POST', '/login', { login: 'gracz1', password: PASS, code: totp(secret) })).status).toBe(401);
  const ok = await adm('POST', '/login', { login: 'Kuba', password, code: totp(secret) });
  expect(ok.status).toBe(200);
  expect((await adm('GET', '/dashboard', undefined, ok.j.token)).j).toMatchObject({ accounts: 1, online: 0 });
});

it('blokada rozłącza gracza, nie wpuszcza go ponownie i trafia do dziennika; wyciszenie blokuje czat', async () => {
  const tok = (await adm('POST', '/login', { login: 'Kuba', password, code: totp(secret) })).j.token as string;
  const player = (await game('POST', '/register', { login: 'psotnik', email: 'psotnik@example.com', password: PASS })).j.token as string;
  const c = (await game('POST', '/characters', hero('Psotnik'), player)).j;
  const st = await game('GET', '/state', undefined, player);
  expect(st.status).toBe(200);
  const list = (await adm('GET', '/players?q=psot', undefined, tok)).j.rows;
  expect(list).toHaveLength(1);
  expect(list[0].email).not.toContain('psotnik@');
  const id = list[0].id as string;

  // wejście do świata, czat zapisany w panelu
  const client = new Client(`ws://127.0.0.1:${PORT}`);
  const room = await client.joinOrCreate(ROOM, { token: player, char: c.id, key: 'klucz-testowy', name: 'x', race: 'human', cls: 'warrior', look: {}, gear: {}, level: 1, pose: { t: 0, cx: 1, cy: 2, u: 640, v: 300, h: 48, z: 0, f: 0, a: 'idle', k: 0, boat: false, up: false, hp: 1 } });
  const sys: string[] = [], staff: { kind: string; text: string }[] = [];
  room.onMessage('sys', (m: string) => sys.push(m));
  room.onMessage('staff', (m: { kind: string; text: string }) => staff.push(m));
  room.onMessage('*', () => undefined);
  await new Promise((r) => setTimeout(r, 300));
  room.send('chat', 'hello everyone');
  await expect.poll(async () => (await adm('GET', `/players/${id}/chat`, undefined, tok)).j.rows.length).toBe(1);

  // wyciszenie: wiadomość nie przechodzi, gracz dostaje powód
  expect((await adm('POST', `/players/${id}/penalty`, { kind: 'mute', reason: 'spam', minutes: 60 }, tok)).status).toBe(200);
  await new Promise((r) => setTimeout(r, 1100));
  room.send('chat', 'still here');
  await expect.poll(() => sys.some((m) => m.includes('You are muted'))).toBe(true);
  expect((await adm('GET', `/players/${id}/chat`, undefined, tok)).j.rows).toHaveLength(1);

  // blokada bez powodu – odrzucona; stała blokada wymaga kodu
  expect((await adm('POST', `/players/${id}/penalty`, { kind: 'ban', reason: '' , minutes: 60 }, tok)).j.error).toBe('need_reason');
  expect((await adm('POST', `/players/${id}/penalty`, { kind: 'ban', reason: 'cheating', minutes: null }, tok)).j.error).toBe('bad_code');
  const left = new Promise<number>((r) => room.onLeave((code) => r(code)));
  expect((await adm('POST', `/players/${id}/penalty`, { kind: 'ban', reason: 'cheating', minutes: null, code: totp(secret) }, tok)).status).toBe(200);
  expect(await left).toBe(CLOSE_STAFF);
  expect(staff.at(-1)?.text).toContain('blocked');
  const again = await game('POST', '/login', { login: 'psotnik', password: PASS });
  expect(again.status).toBe(403);
  expect(again.j.error).toContain('glastemia.com/contact');
  const card = (await adm('GET', `/players/${id}`, undefined, tok)).j;
  expect(card.penalties.map((p: { kind: string }) => p.kind)).toEqual(['ban', 'mute']);
  expect(card.plays).toHaveLength(1);
  expect(card.logins.length).toBeGreaterThan(0);

  // zdjęcie blokady przywraca logowanie
  const ban = card.penalties[0].id;
  expect((await adm('POST', `/penalties/${ban}/lift`, { reason: 'appeal accepted' }, tok)).status).toBe(200);
  expect((await game('POST', '/login', { login: 'psotnik', password: PASS })).status).toBe(200);
  const log = (await adm('GET', '/audit', undefined, tok)).j.rows.map((r: { action: string }) => r.action);
  expect(log).toEqual(expect.arrayContaining(['view_chat', 'penalty_mute', 'penalty_ban', 'penalty_lift']));
}, 30_000);

it('poprawki: złoto i przedmiot z kodem, zmiana imienia, podgląd danych prywatnych w dzienniku, eksport i usunięcie konta', async () => {
  const tok = (await adm('POST', '/login', { login: 'Kuba', password, code: totp(secret) })).j.token as string;
  const player = (await game('POST', '/register', { login: 'nowy', email: 'nowy@example.com', password: PASS })).j.token as string;
  const c = (await game('POST', '/characters', hero('Nowik'), player)).j;
  const id = (await adm('GET', '/players?q=nowy', undefined, tok)).j.rows[0].id as string;
  expect((await adm('POST', `/characters/${c.id}/give`, { gold: 500, item: 'catapult4', reason: 'lost in a bug' }, tok)).j.error).toBe('bad_code');
  expect((await adm('POST', `/characters/${c.id}/give`, { gold: 500, item: 'catapult4', reason: 'lost in a bug', code: totp(secret) }, tok)).status).toBe(200);
  expect((await adm('POST', `/characters/${c.id}/rename`, { name: 'Nowak', reason: 'offensive name' }, tok)).status).toBe(200);
  const ch = (await adm('GET', `/players/${id}`, undefined, tok)).j.characters[0];
  expect(ch).toMatchObject({ name: 'Nowak', gold: 500 });
  expect(ch.data.inv.bag).toContain('catapult4');
  expect((await adm('GET', `/players/${id}/private`, undefined, tok)).j.email).toBe('nowy@example.com');
  expect((await adm('GET', `/players/${id}/export`, undefined, tok)).j.characters).toHaveLength(1);
  // zgłoszenie błędu z gry
  expect((await game('POST', '/bugs', { text: 'The bridge is missing', place: '1,1', who: 'Nowak' }, player)).status).toBe(200);
  const clip = 'data:video/webm;base64,' + Buffer.alloc(3000, 7).toString('base64');
  expect((await game('POST', '/bugs', { text: 'Falling through the floor', place: '1,2', who: 'Nowak', video: clip, image: 'data:text/html;base64,PGI+' }, player)).status).toBe(200);
  const rows = (await adm('GET', '/bugs', undefined, tok)).j.rows, bug = rows.find((r: { text: string }) => r.text === 'The bridge is missing');
  const vid = rows.find((r: { text: string }) => r.text === 'Falling through the floor');
  expect(vid).toMatchObject({ has_video: true, has_image: false });
  expect((await adm('GET', `/bugs/${vid.id}/video`, undefined, tok)).j.video).toBe(clip);
  expect(bug).toMatchObject({ text: 'The bridge is missing', status: 'new', account_id: id });
  expect((await adm('POST', `/bugs/${bug.id}`, { status: 'fixed', note: 'ok' }, tok)).status).toBe(200);
  // usunięcie konta: znika e-mail i logowania, dziennik zostaje
  expect((await adm('POST', `/players/${id}/delete`, { reason: 'player request', code: totp(secret) }, tok)).status).toBe(200);
  expect(await db.q('select 1 from accounts where id = $1', [id])).toHaveLength(0);
  expect(await db.q('select 1 from logins where account_id = $1', [id])).toHaveLength(0);
  const log = (await adm('GET', '/audit', undefined, tok)).j.rows.map((r: { action: string }) => r.action);
  expect(log).toEqual(expect.arrayContaining(['give', 'view_private', 'export', 'delete_account']));
}, 30_000);

it('statystyki: gracze online w czasie i raport okresu z sesji gry', async () => {
  const tok = (await adm('POST', '/login', { login: 'Kuba', password, code: totp(secret) })).j.token as string;
  const player = (await game('POST', '/register', { login: 'staty', email: 'staty@example.com', password: PASS })).j.token as string;
  expect(player).toBeTruthy();
  const [acc] = await db.q<{ id: string }>("select id from accounts where login = 'staty'");
  // dwie sesje: wczoraj 10:00–11:30 i 12:00–12:30 (UTC); okres – tylko wczoraj
  const y = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  await db.q("insert into plays (account_id, character_id, name, started_at, ended_at) values ($1, 'c1', 'Staty', $2::timestamptz, $3::timestamptz), ($1, 'c1', 'Staty', $4::timestamptz, $5::timestamptz)",
    [acc.id, `${y}T10:00:00Z`, `${y}T11:30:00Z`, `${y}T12:00:00Z`, `${y}T12:30:00Z`]);
  const on = (await adm('GET', `/stats/online?from=${y}&to=${y}`, undefined, tok)).j;
  expect(on.step).toBe('hour');
  expect(on.points).toHaveLength(24);
  const at = (h: number) => on.points.find((p: { t: string }) => new Date(p.t).getUTCHours() === h).n;
  expect([at(9), at(10), at(11), at(12), at(13)]).toEqual([0, 1, 1, 1, 0]);
  const rep = (await adm('GET', `/stats/report?from=${y}&to=${y}`, undefined, tok)).j;
  const me = rep.rows.find((r: { login: string }) => r.login === 'staty');
  expect(me).toMatchObject({ sessions: 2, seconds: 7200 });
  expect(rep.players).toBeGreaterThanOrEqual(1);
  expect(rep.avgSession).toBeGreaterThan(0);
  expect((await adm('GET', '/stats/report?from=2020-01-01&to=2026-01-01', undefined, tok)).status).toBe(400);
  expect((await adm('GET', '/stats/online', undefined)).status).toBe(401);
}, 30_000);
