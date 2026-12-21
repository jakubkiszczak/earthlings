// Panel superadmina – serwer (docs/claude/panel.md). Osobny port (ADMIN_PORT, domyślnie 2580, tylko ten komputer), osobne konta
// administracji (tworzone poleceniem npm run admin), logowanie hasłem i kodem z aplikacji (TOTP), sesja wygasa po 15 min bezczynności.
// Każde działanie trafia do dziennika (tabela audit), także samo obejrzenie pełnego e-maila, adresów IP i czatu.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { hash, verify } from '@node-rs/argon2';
import express, { type Application, type Request, type Response } from 'express';
import { nameError } from '../src/logic/character';
import { ITEMS } from '../src/logic/items';
import type { SavedChar } from '../src/logic/save';
import { ApiError, Limiter, type Accounts } from './accounts';
import type { Db } from './db';
import type { Hub } from './hub';
import { APPEAL, type Moderation, type PenaltyKind } from './moderation';
import { checkTotp, newSecret } from './totp';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const str = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
const key = (s: string) => s.normalize('NFKC').toLowerCase();
export const IDLE_MIN = 15, MAX_HOURS = 12;
/** e-mail w liście: początek i domena */
export const maskEmail = (e: string) => { const [u, d] = e.split('@'); return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, Math.min(6, u.length - 2)))}@${d ?? ''}`; };
const maskIp = (ip: string) => ip.includes(':') ? ip.split(':').slice(0, 3).join(':') + ':…' : ip.split('.').slice(0, 2).join('.') + '.•.•';

export interface Admin { id: string; login: string; role: string }

// ---------------------------------------------------------------- konta administracji
/** nowe konto administracji (polecenie na serwerze); zwraca hasło i sekret TOTP do jednorazowego pokazania */
export async function createAdmin(db: Db, login: string): Promise<{ password: string; secret: string }> {
  if (!/^[\p{L}\d_.-]{3,30}$/u.test(login)) throw new Error('Login: 3–30 liter, cyfr, kropek, myślników lub podkreśleń.');
  const password = randomBytes(18).toString('base64url'), secret = newSecret();
  const [row] = await db.q<{ id: string }>('insert into admins (login, login_key, pass, totp) values ($1, $2, $3, $4) on conflict do nothing returning id', [login, key(login), await hash(password), secret]);
  if (!row) throw new Error('Takie konto administracji już istnieje.');
  return { password, secret };
}

export class AdminAuth {
  private readonly fails = new Limiter(8, 15 * 60_000);
  private dummy: Promise<string> | null = null;
  constructor(private readonly db: Db, private readonly now: () => number = Date.now) {}

  async login(raw: { login?: unknown; password?: unknown; code?: unknown }, ip: string): Promise<string> {
    if (this.fails.blocked(ip)) throw new ApiError(429, 'too_many');
    const [row] = await this.db.q<{ id: string; pass: string; totp: string; disabled: boolean }>('select id, pass, totp, disabled from admins where login_key = $1', [key(str(raw.login, 60))]);
    const ok = await verify(row?.pass ?? await (this.dummy ??= hash(randomBytes(16).toString('hex'))), str(raw.password, 200)).catch(() => false);
    if (!row || !ok || row.disabled || !checkTotp(row.totp, raw.code, this.now())) { this.fails.hit(ip); throw new ApiError(401, 'bad_login'); }
    this.fails.clear(ip);
    const token = randomBytes(32).toString('base64url');
    await this.db.q('insert into admin_sessions (hash, admin_id) values ($1, $2)', [sha(token), row.id]);
    await this.db.q('update admins set seen_at = now() where id = $1', [row.id]);
    return token;
  }
  /** sesja: wygasa po IDLE_MIN bez ruchu albo MAX_HOURS od zalogowania */
  async session(token: string | undefined): Promise<Admin> {
    if (!token) throw new ApiError(401, 'no_session');
    const [row] = await this.db.q<Admin & { last_at: Date; created_at: Date }>('select a.id, a.login, a.role, s.last_at, s.created_at from admin_sessions s join admins a on a.id = s.admin_id where s.hash = $1 and not a.disabled', [sha(token)]);
    const t = this.now();
    if (!row || t - new Date(row.last_at).getTime() > IDLE_MIN * 60_000 || t - new Date(row.created_at).getTime() > MAX_HOURS * 3600_000) {
      if (row) await this.db.q('delete from admin_sessions where hash = $1', [sha(token)]);
      throw new ApiError(401, 'no_session');
    }
    await this.db.q('update admin_sessions set last_at = now() where hash = $1', [sha(token)]);
    return { id: row.id, login: row.login, role: row.role };
  }
  async logout(token: string | undefined) { if (token) await this.db.q('delete from admin_sessions where hash = $1', [sha(token)]); }
  /** ponowne potwierdzenie kodem (blokada stała, oddanie przedmiotów, usunięcie konta) */
  async confirm(admin: Admin, code: unknown) {
    const [row] = await this.db.q<{ totp: string }>('select totp from admins where id = $1', [admin.id]);
    if (!row || !checkTotp(row.totp, code, this.now())) throw new ApiError(403, 'bad_code');
  }
}

// ---------------------------------------------------------------- adresy panelu
export interface PanelDeps { db: Db; auth: AdminAuth; accounts: Accounts; mod: Moderation; hub: Hub; trustProxy?: boolean; staticDir?: string }

export function adminApp(app: Application, d: PanelDeps) {
  const { db, auth, accounts, mod, hub } = d, r = express.Router();
  const ip = (q: Request) => (d.trustProxy ? String(q.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() : '') || q.socket.remoteAddress || '?';
  const token = (q: Request) => /^Bearer (.+)$/.exec(q.headers.authorization ?? '')?.[1];
  app.disable('x-powered-by');
  app.use((_q, s, next) => {
    s.setHeader('X-Frame-Options', 'DENY');
    s.setHeader('Referrer-Policy', 'no-referrer');
    s.setHeader('X-Content-Type-Options', 'nosniff');
    s.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; media-src data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    next();
  });
  r.use((q, s, next) => {
    s.setHeader('Cache-Control', 'no-store');
    // żądania tylko z samego panelu (bez CORS); przeglądarka podaje Origin przy POST
    const o = q.headers.origin;
    if (o && o !== `${q.protocol}://${q.headers.host}`) { s.status(403).json({ error: 'origin' }); return; }
    next();
  });
  const body = express.json({ limit: '16kb' });
  const audit = (a: Admin, action: string, account: string | null, target: string, reason = '', before: unknown = null, after: unknown = null) =>
    db.q('insert into audit (admin_id, admin, action, account_id, target, before, after, reason) values ($1, $2, $3, $4, $5, $6, $7, $8)',
      [a.id, a.login, action, account, target.slice(0, 120), before === null ? null : JSON.stringify(before), after === null ? null : JSON.stringify(after), reason.slice(0, 500)]);
  const run = (f: (q: Request, a: Admin) => Promise<unknown>) => async (q: Request, s: Response) => {
    try { const a = await auth.session(token(q)); s.json((await f(q, a)) ?? {}); } catch (e) { fail(s, e); }
  };
  const fail = (s: Response, e: unknown) => {
    if (e instanceof ApiError) { s.status(e.status).json({ error: e.message }); return; }
    console.error('Panel:', e instanceof Error ? e.message : 'błąd');
    s.status(500).json({ error: 'server' });
  };
  const need = (reason: unknown) => { const t = str(reason, 500); if (t.length < 3) throw new ApiError(400, 'need_reason'); return t; };
  const account = async (id: string) => {
    const [row] = /^[0-9a-f-]{36}$/.test(id) ? await db.q<{ id: string; login: string; email: string; notes: string; created_at: Date; seen_at: Date }>('select id, login, email, notes, created_at, seen_at from accounts where id = $1', [id]) : [];
    if (!row) throw new ApiError(404, 'not_found');
    return row;
  };
  const charRow = async (id: string) => {
    const [row] = await db.q<{ id: string; account_id: string; name: string; data: SavedChar; delete_at: Date | null }>('select id, account_id, name, data, delete_at from characters where id = $1', [str(id, 40)]);
    if (!row) throw new ApiError(404, 'not_found');
    return row;
  };
  const offline = (id: string) => { if (accounts.isLive(id)) throw new ApiError(409, 'char_online'); };
  const online = () => hub.room?.online() ?? [];

  r.post('/login', body, async (q, s) => { try { s.json({ token: await auth.login(q.body ?? {}, ip(q)) }); } catch (e) { fail(s, e); } });
  r.post('/logout', async (q, s) => { await auth.logout(token(q)); s.json({}); });
  r.get('/me', run(async (_q, a) => ({ ...a, idle: IDLE_MIN, appeal: APPEAL })));

  // ---- pulpit
  r.get('/dashboard', run(async () => {
    const one = async (sql: string) => Number((await db.q<{ n: string }>(sql))[0]?.n ?? 0);
    const on = online();
    hub.note(on.length);
    const alerts = await db.q("select e.at, e.kind, e.detail, a.login, a.id as account_id from events e join accounts a on a.id = e.account_id where e.kind in ('alert', 'gold') and e.at > now() - interval '7 days' order by e.at desc limit 20");
    return {
      online: on.length, peak: hub.peak.n,
      accounts: await one('select count(*) as n from accounts'),
      newToday: await one("select count(*) as n from accounts where created_at > date_trunc('day', now())"),
      new7: await one("select count(*) as n from accounts where created_at > now() - interval '7 days'"),
      characters: await one('select count(*) as n from characters'),
      penalties: await one("select count(*) as n from penalties where lifted_at is null and kind in ('ban', 'mute') and (until is null or until > now())"),
      bugs: await one("select count(*) as n from bugs where status = 'new'"),
      server: { up: hub.room !== null, since: hub.started, closed: hub.closedAt, db: db.kind, backup: null as string | null },
      alerts,
    };
  }));

  // ---- gracze
  r.get('/players', run(async (q) => {
    const text = str(q.query.q, 60), f = str(q.query.f, 20), page = Math.max(0, Math.min(1000, Number(q.query.page) || 0));
    const where: string[] = [], args: unknown[] = [];
    if (text) { args.push(`%${key(text)}%`); where.push(`(a.login_key like $${args.length} or a.email_key like $${args.length} or exists (select 1 from characters c2 where c2.account_id = a.id and c2.name_key like $${args.length}))`); }
    const onIds = online().map((o) => o.account).filter((x): x is string => !!x);
    if (f === 'online') { args.push(onIds); where.push(`a.id = any($${args.length}::uuid[])`); }
    if (f === 'banned' || f === 'muted') where.push(`exists (select 1 from penalties p where p.account_id = a.id and p.kind = '${f === 'banned' ? 'ban' : 'mute'}' and p.lifted_at is null and (p.until is null or p.until > now()))`);
    if (f === 'new') where.push("a.created_at > now() - interval '7 days'");
    if (f === 'idle') where.push("a.seen_at < now() - interval '30 days'");
    const rows = await db.q<{ id: string; login: string; email: string; chars: string; top: number | null; seen_at: Date; created_at: Date; played: string | null; banned: boolean; muted: boolean }>(`
      select a.id, a.login, a.email, a.seen_at, a.created_at,
        (select count(*) from characters c where c.account_id = a.id) as chars,
        (select max(level) from characters c where c.account_id = a.id) as top,
        (select coalesce(sum(extract(epoch from (coalesce(p.ended_at, now()) - p.started_at))), 0) from plays p where p.account_id = a.id) as played,
        exists (select 1 from penalties p where p.account_id = a.id and p.kind = 'ban' and p.lifted_at is null and (p.until is null or p.until > now())) as banned,
        exists (select 1 from penalties p where p.account_id = a.id and p.kind = 'mute' and p.lifted_at is null and (p.until is null or p.until > now())) as muted
      from accounts a ${where.length ? 'where ' + where.join(' and ') : ''} order by a.seen_at desc limit 50 offset ${page * 50}`, args);
    return { rows: rows.map((x) => ({ ...x, email: maskEmail(x.email), chars: Number(x.chars), played: Math.round(Number(x.played ?? 0)), online: onIds.includes(x.id) })), page };
  }));

  r.get('/players/:id', run(async (q) => {
    const a = await account(String(q.params.id)), id = a.id;
    const chars = await db.q<{ id: string; name: string; race: string; cls: string; level: number; gold: string; data: SavedChar; played_at: Date; created_at: Date; delete_at: Date | null; imported: boolean }>('select id, name, race, cls, level, gold, data, played_at, created_at, delete_at, imported from characters where account_id = $1 order by played_at desc', [id]);
    const [stash] = await db.q<{ stash: unknown }>('select stash from accounts where id = $1', [id]);
    const on = online().filter((o) => o.account === id);
    return {
      account: { ...a, email: maskEmail(a.email) },
      online: on,
      characters: chars.map((c) => ({ ...c, gold: Number(c.gold), live: accounts.isLive(c.id) })),
      stash: stash?.stash ?? null,
      penalties: await db.q('select p.*, ad.login as by from penalties p left join admins ad on ad.id = p.admin_id where p.account_id = $1 order by p.created_at desc', [id]),
      plays: await db.q('select name, started_at, ended_at from plays where account_id = $1 order by started_at desc limit 50', [id]),
      events: await db.q('select at, kind, detail from events where account_id = $1 order by at desc limit 100', [id]),
      logins: (await db.q<{ at: Date; ip: string; agent: string; ok: boolean }>('select at, ip, agent, ok from logins where account_id = $1 order by at desc limit 50', [id])).map((l) => ({ ...l, ip: maskIp(l.ip) })),
      denials: await db.q('select d.at, d.what, c.name from denials d join characters c on c.id = d.character_id where c.account_id = $1 order by d.at desc limit 30', [id]),
    };
  }));
  // dane wrażliwe – osobno, każde obejrzenie w dzienniku
  r.get('/players/:id/private', run(async (q, adm) => {
    const a = await account(String(q.params.id));
    await audit(adm, 'view_private', a.id, a.login, 'e-mail and IP addresses');
    return { email: a.email, logins: await db.q('select at, ip, agent, ok from logins where account_id = $1 order by at desc limit 50', [a.id]) };
  }));
  r.get('/players/:id/chat', run(async (q, adm) => {
    const a = await account(String(q.params.id));
    await audit(adm, 'view_chat', a.id, a.login);
    return { rows: await db.q("select at, name, channel, text from chat where account_id = $1 and at > now() - interval '30 days' order by at desc limit 500", [a.id]) };
  }));
  r.post('/players/:id/notes', body, run(async (q, adm) => {
    const a = await account(String(q.params.id)), notes = str(q.body?.notes, 4000);
    await db.q('update accounts set notes = $2 where id = $1', [a.id, notes]);
    await audit(adm, 'notes', a.id, a.login, '', { notes: a.notes }, { notes });
  }));

  // ---- kary
  r.post('/players/:id/penalty', body, run(async (q, adm) => {
    const a = await account(String(q.params.id)), kind = str(q.body?.kind, 10) as PenaltyKind, reason = need(q.body?.reason);
    if (!['warn', 'mute', 'kick', 'ban'].includes(kind)) throw new ApiError(400, 'bad_kind');
    const min = Number(q.body?.minutes), timed = kind === 'mute' || kind === 'ban';
    const forever = kind === 'ban' && (q.body?.minutes === null || q.body?.minutes === undefined);
    if (timed && !forever && !(min > 0 && min <= 60 * 24 * 3650)) throw new ApiError(400, 'bad_time');
    if (kind === 'mute' && forever) throw new ApiError(400, 'bad_time');
    if (forever) await auth.confirm(adm, q.body?.code);
    const until = timed && !forever ? new Date(Date.now() + min * 60_000) : null;
    const id = await mod.punish(a.id, kind, reason, until, adm.id);
    await audit(adm, `penalty_${kind}`, a.id, a.login, reason, null, { id, until: until?.toISOString() ?? (forever ? 'forever' : null) });
    if (kind === 'ban') await accounts.dropSessions(a.id);
    return { id };
  }));
  r.post('/penalties/:pid/lift', body, run(async (q, adm) => {
    const reason = need(q.body?.reason), acc = await mod.lift(Number(q.params.pid), reason);
    if (!acc) throw new ApiError(404, 'not_found');
    const a = await account(acc);
    await audit(adm, 'penalty_lift', a.id, a.login, reason, { penalty: Number(q.params.pid) });
  }));
  r.post('/players/:id/logout', body, run(async (q, adm) => {
    const a = await account(String(q.params.id)), reason = need(q.body?.reason);
    await accounts.dropSessions(a.id);
    hub.room?.kick(a.id, 'You were logged out by the game team.');
    await audit(adm, 'logout_all', a.id, a.login, reason);
  }));
  r.post('/players/:id/reset', body, run(async (q, adm) => {
    const a = await account(String(q.params.id)), reason = need(q.body?.reason);
    await accounts.requestReset({ email: a.email }, 'panel');
    await audit(adm, 'password_reset', a.id, a.login, reason);
  }));

  // ---- poprawki postaci (tylko gdy postać jest poza światem)
  r.post('/characters/:cid/rename', body, run(async (q, adm) => {
    const c = await charRow(String(q.params.cid)), name = str(q.body?.name, 40), reason = need(q.body?.reason);
    offline(c.id);
    const err = nameError(name);
    if (err) throw new ApiError(400, err);
    const data = { ...c.data, name };
    const done = await db.q('update characters set name = $2, name_key = $3, data = $4 where id = $1 and not exists (select 1 from characters x where x.name_key = $3 and x.id <> $1) returning id', [c.id, name, key(name), JSON.stringify(data)]);
    if (!done.length) throw new ApiError(409, 'name_taken');
    await audit(adm, 'rename', c.account_id, c.name, reason, { name: c.name }, { name });
  }));
  r.post('/characters/:cid/restore', body, run(async (q, adm) => {
    const c = await charRow(String(q.params.cid)), reason = need(q.body?.reason);
    await db.q('update characters set delete_at = null where id = $1', [c.id]);
    await audit(adm, 'restore_char', c.account_id, c.name, reason, { delete_at: c.delete_at });
  }));
  r.post('/characters/:cid/give', body, run(async (q, adm) => {
    const c = await charRow(String(q.params.cid)), reason = need(q.body?.reason), gold = Math.floor(Number(q.body?.gold) || 0), item = str(q.body?.item, 40);
    offline(c.id);
    if (gold < 0 || gold > 10_000_000 || (!gold && !item) || (item && !Object.hasOwn(ITEMS, item))) throw new ApiError(400, 'bad_gift');
    await auth.confirm(adm, q.body?.code);
    const data = structuredClone(c.data) as SavedChar & { inv?: { bag?: (string | null)[] } };
    if (item) {
      const inv = (data.inv ??= {}), bag = (inv.bag ??= []), i = bag.indexOf(null);
      if (i >= 0) bag[i] = item; else if (bag.length < 40) bag.push(item); else throw new ApiError(409, 'bag_full');
    }
    data.gold = (data.gold ?? 0) + gold;
    await db.q('update characters set data = $2, gold = $3 where id = $1', [c.id, JSON.stringify(data), data.gold]);
    await audit(adm, 'give', c.account_id, c.name, reason, { gold: c.data.gold }, { gold: data.gold, item: item || null });
  }));

  // ---- dane osobowe
  r.get('/players/:id/export', run(async (q, adm) => {
    const a = await account(String(q.params.id)), id = a.id;
    await audit(adm, 'export', id, a.login);
    const all = async (sql: string) => db.q(sql, [id]);
    return {
      exported: new Date().toISOString(), account: a, characters: await all('select id, name, race, cls, level, gold, data, created_at, played_at from characters where account_id = $1'),
      logins: await all('select at, ip, agent, ok from logins where account_id = $1'), plays: await all('select name, started_at, ended_at from plays where account_id = $1'),
      events: await all('select at, kind, detail from events where account_id = $1'), chat: await all('select at, name, channel, text from chat where account_id = $1'),
      penalties: await all('select kind, reason, until, created_at, lifted_at from penalties where account_id = $1'), bugs: await all('select at, text, place from bugs where account_id = $1'),
    };
  }));
  r.post('/players/:id/delete', body, run(async (q, adm) => {
    const a = await account(String(q.params.id)), reason = need(q.body?.reason);
    await auth.confirm(adm, q.body?.code);
    hub.room?.kick(a.id, 'Your account was deleted.');
    // kaskada usuwa sesje, postacie, logowania (adresy IP), sesje gry, zdarzenia, czat i kary; zgłoszenia błędów tracą powiązanie
    await db.q('update bugs set who = $2 where account_id = $1', [a.id, 'deleted account']);
    await db.q('delete from accounts where id = $1', [a.id]);
    await audit(adm, 'delete_account', null, a.login, reason, { login: a.login });
  }));

  // ---- świat
  r.get('/world', run(async () => ({ online: online(), closed: hub.closedAt, up: hub.room !== null })));
  r.post('/world/announce', body, run(async (q, adm) => {
    const text = str(q.body?.text, 200);
    if (text.length < 2) throw new ApiError(400, 'need_text');
    if (!hub.room) throw new ApiError(503, 'no_game');
    hub.room.announce(text);
    await audit(adm, 'announce', null, '', text);
  }));
  r.post('/world/maintenance', body, run(async (q, adm) => {
    const s = Math.max(0, Math.min(3600, Math.floor(Number(q.body?.seconds) || 0))), msg = str(q.body?.message, 200);
    if (!hub.room) throw new ApiError(503, 'no_game');
    hub.room.maintenance(s, msg);
    await audit(adm, 'maintenance', null, '', msg, null, { seconds: s });
  }));
  r.post('/world/open', run(async (_q, adm) => { hub.closedAt = null; await audit(adm, 'open_world', null, ''); }));

  // ---- statystyki: gracze online w czasie (z sesji gry – tabela plays) i raport okresu
  /** zakres z zapytania: from/to (RRRR-MM-DD, to włącznie), najwyżej 400 dni; domyślnie ostatnie 7 dni */
  const range = (q: Request) => {
    const day = (x: unknown) => { const s = str(x, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) ? new Date(`${s}T00:00:00Z`) : null; };
    const to = new Date((day(q.query.to) ?? new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')).getTime() + 86400_000);
    const from = day(q.query.from) ?? new Date(to.getTime() - 7 * 86400_000);
    if (from >= to || to.getTime() - from.getTime() > 400 * 86400_000) throw new ApiError(400, 'bad_range');
    return { from, to };
  };
  r.get('/stats/online', run(async (q) => {
    const { from, to } = range(q), step = to.getTime() - from.getTime() <= 7 * 86400_000 ? 'hour' : 'day';
    // w każdym przedziale: ilu różnych graczy grało choć przez chwilę
    const rows = await db.q<{ t: Date; n: string }>(`
      select b.t, (select count(distinct p.account_id) from plays p where p.started_at < b.t + interval '1 ${step}' and coalesce(p.ended_at, now()) > b.t) as n
      from generate_series($1::timestamptz, $2::timestamptz - interval '1 ${step}', interval '1 ${step}') as b(t) where b.t <= now() order by b.t`, [from.toISOString(), to.toISOString()]);
    return { step, from, to, points: rows.map((x) => ({ t: x.t, n: Number(x.n) })) };
  }));
  r.get('/stats/report', run(async (q) => {
    const { from, to } = range(q), a = [from.toISOString(), to.toISOString()];
    // czas sesji przycięty do okresu
    const clip = `extract(epoch from (least(coalesce(p.ended_at, now()), $2::timestamptz) - greatest(p.started_at, $1::timestamptz)))`;
    const per = await db.q<{ id: string; login: string; sessions: string; secs: string; first: Date; last: Date }>(`
      select a.id, a.login, count(*) as sessions, sum(greatest(0, ${clip})) as secs, min(p.started_at) as first, max(coalesce(p.ended_at, now())) as last
      from plays p join accounts a on a.id = p.account_id
      where p.started_at < $2::timestamptz and coalesce(p.ended_at, now()) > $1::timestamptz group by a.id, a.login order by secs desc`, a);
    const [nw] = await db.q<{ n: string }>('select count(*) as n from accounts where created_at >= $1::timestamptz and created_at < $2::timestamptz', a);
    const players = per.length, sessions = per.reduce((s, x) => s + Number(x.sessions), 0), seconds = Math.round(per.reduce((s, x) => s + Number(x.secs), 0));
    return {
      from, to, players, sessions, seconds, newAccounts: Number(nw?.n ?? 0),
      avgPerPlayer: players ? Math.round(seconds / players) : 0, avgSession: sessions ? Math.round(seconds / sessions) : 0,
      rows: per.map((x) => ({ id: x.id, login: x.login, sessions: Number(x.sessions), seconds: Math.round(Number(x.secs)), first: x.first, last: x.last })),
    };
  }));

  // ---- dziennik i zgłoszenia błędów
  r.get('/audit', run(async (q) => {
    const text = str(q.query.q, 60), page = Math.max(0, Math.min(1000, Number(q.query.page) || 0));
    const args: unknown[] = [];
    let where = '';
    if (text) { args.push(`%${text.toLowerCase()}%`); where = 'where lower(admin) like $1 or lower(action) like $1 or lower(target) like $1 or lower(reason) like $1'; }
    return { rows: await db.q(`select id, admin, at, action, account_id, target, before, after, reason from audit ${where} order by at desc limit 100 offset ${page * 100}`, args), page };
  }));
  r.get('/bugs', run(async (q) => {
    const st = str(q.query.status, 12);
    return { rows: await db.q(`select id, account_id, who, at, text, place, status, note, image is not null as has_image, video is not null as has_video from bugs ${st ? 'where status = $1' : ''} order by at desc limit 200`, st ? [st] : []) };
  }));
  r.get('/bugs/:id/image', run(async (q) => {
    const [row] = await db.q<{ image: string | null }>('select image from bugs where id = $1', [Number(q.params.id) || 0]);
    return { image: row?.image ?? null };
  }));
  r.get('/bugs/:id/video', run(async (q) => {
    const [row] = await db.q<{ video: string | null }>('select video from bugs where id = $1', [Number(q.params.id) || 0]);
    return { video: row?.video ?? null };
  }));
  r.post('/bugs/:id', body, run(async (q, adm) => {
    const status = str(q.body?.status, 12), note = str(q.body?.note, 2000), id = Number(q.params.id) || 0;
    if (!['new', 'checking', 'fixed', 'rejected'].includes(status)) throw new ApiError(400, 'bad_status');
    const [old] = await db.q<{ status: string; note: string }>('select status, note from bugs where id = $1', [id]);
    if (!old) throw new ApiError(404, 'not_found');
    await db.q('update bugs set status = $2, note = $3 where id = $1', [id, status, note]);
    await audit(adm, 'bug', null, `#${id}`, '', old, { status, note });
  }));

  r.use((e: { status?: number }, _q: Request, s: Response, _n: unknown) => { s.status(e.status ?? 400).json({ error: 'bad_request' }); });
  app.use('/admin-api', r);
  // zbudowana strona panelu (npm run build:admin → dist-admin)
  if (d.staticDir && existsSync(d.staticDir)) {
    app.use(express.static(d.staticDir, { index: 'index.html', maxAge: 0 }));
  }
}
