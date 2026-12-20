// Konta i zapis postaci. Hasła tylko jako Argon2id, tokeny sesji i kody zmiany hasła w bazie tylko jako skrót SHA-256.
// Każdy zapis postaci przechodzi przez strażnika postępu (src/logic/guard.ts). Do dziennika serwera nie trafiają hasła, tokeny,
// kody ani adresy e-mail.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { BALANCE } from '../src/data/balance';
import { CLASSES, classAllowed, EXP_TO_NEXT, MAX_LEVEL, nameError, normalizeLook, RACES, START_POINTS, type Attributes } from '../src/logic/character';
import { sanitizeCrafting } from '../src/logic/crafting';
import { addTime, audit, newGrants, reachable, type Grants } from '../src/logic/guard';
import { sanitizeInventory } from '../src/logic/items';
import { DELETE_DELAY, MAX_CHARS, parseSave, SAVE_VERSION, type SavedChar } from '../src/logic/save';
import { sanitizeSkills, startSkills } from '../src/logic/skilltree';
import { parseStash, type Stash } from '../src/logic/stash';
import type { Db } from './db';
import type { Moderation } from './moderation';

const A = BALANCE.account;
export class ApiError extends Error { constructor(readonly status: number, message: string) { super(message); } }
/** wysyłka kodu zmiany hasła; null – poczta nie jest ustawiona */
export type Mailer = (to: string, subject: string, text: string) => Promise<void>;
export interface AccountState { login: string; chars: SavedChar[]; stash: Stash; /** znacznik zapisu: pisać może tylko ostatnio otwarta karta */ writer: string; canImport: boolean }
/** postać w świecie: zapis i to, co serwer już jej rozdał */
export interface Live { account: string; char: SavedChar; grants: Grants; entered: number; /** wiersz w plays (panel) */ play?: number }

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const key = (s: string) => s.normalize('NFKC').toLowerCase();
const str = (x: unknown, max: number) => (typeof x === 'string' && x.length <= max ? x : '');
const WEAK = new Set(['1234567890', '12345678910', 'qwertyuiop', 'password123', 'password1234', 'passwordpassword', 'glastemia123', '0123456789', '1q2w3e4r5t', 'qwerty12345', 'abcdefghij', 'iloveyou123']);
const CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** licznik prób w oknie czasu (w pamięci serwera) */
export class Limiter {
  private readonly hits = new Map<string, { n: number; until: number }>();
  constructor(private readonly max: number, private readonly ms: number, private readonly now = Date.now) {}
  blocked(k: string) { const h = this.hits.get(k); return !!h && h.until > this.now() && h.n >= this.max; }
  hit(k: string) {
    const t = this.now(), h = this.hits.get(k);
    if (this.hits.size > 10_000) for (const [x, y] of this.hits) if (y.until <= t) this.hits.delete(x);
    if (h && h.until > t) h.n++; else this.hits.set(k, { n: 1, until: t + this.ms });
  }
  clear(k: string) { this.hits.delete(k); }
}

export function passwordError(p: string, login = ''): string | null {
  if (p.length < A.passMin) return `The password must be at least ${A.passMin} characters long.`;
  if (p.length > A.passMax) return `The password can be at most ${A.passMax} characters long.`;
  if (WEAK.has(p.toLowerCase()) || new Set(p).size < 4 || (login && key(p).includes(key(login)))) return 'This password is too easy to guess.';
  return null;
}

export interface AccountOptions { mail?: Mailer | null; chests?: Record<string, number>; /** przenoszenie postaci z przeglądarki */ canImport?: boolean; now?: () => number; /** kary i ślady aktywności (panel superadmina) */ mod?: Moderation }

export class Accounts {
  private readonly live = new Map<string, Live>();
  private readonly locks = new Map<string, Promise<unknown>>();
  private readonly fails: Limiter;
  /** próby na jeden login ze wszystkich adresów razem – wyższy próg, żeby obca osoba nie blokowała cudzego konta paroma próbami */
  private readonly logins: Limiter;
  private readonly fresh: Limiter;
  private readonly mails: Limiter;
  private readonly now: () => number;
  private dummy: Promise<string> | null = null;
  constructor(private readonly db: Db, private readonly o: AccountOptions = {}) {
    this.now = o.now ?? Date.now;
    this.fails = new Limiter(A.failMax, A.failMin * 60_000, this.now);
    this.logins = new Limiter(A.failMaxLogin, A.failMin * 60_000, this.now);
    this.fresh = new Limiter(A.registerPerHour, 3600_000, this.now);
    this.mails = new Limiter(3, 3600_000, this.now);
  }

  /** zmiany jednego konta po kolei */
  private lock<T>(id: string, f: () => Promise<T>): Promise<T> {
    const p = (this.locks.get(id) ?? Promise.resolve()).catch(() => undefined).then(f);
    const tail = p.catch(() => undefined).finally(() => { if (this.locks.get(id) === tail) this.locks.delete(id); });
    this.locks.set(id, tail);
    return p;
  }

  // ---------------------------------------------------------------- wejście
  async register(raw: { login?: unknown; email?: unknown; password?: unknown }, ip: string): Promise<string> {
    const login = str(raw.login, 40).trim(), email = str(raw.email, 254).trim(), password = str(raw.password, 1000);
    if (!/^[\p{L}\d_-]{3,20}$/u.test(login)) throw new ApiError(400, 'The username must have 3 to 20 letters, digits, dashes or underscores.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ApiError(400, 'Enter a valid e-mail address.');
    const bad = passwordError(password, login);
    if (bad) throw new ApiError(400, bad);
    if (this.fresh.blocked(ip)) throw new ApiError(429, 'Too many new accounts from this address. Try again later.');
    this.fresh.hit(ip);
    const pass = await hash(password);
    const [row] = await this.db.q<{ id: string }>('insert into accounts (login, login_key, email, email_key, pass) values ($1, $2, $3, $4, $5) on conflict do nothing returning id', [login, key(login), email, key(email), pass]);
    if (!row) throw new ApiError(409, 'This username or e-mail is already in use.');
    return this.open(row.id);
  }

  async login(raw: { login?: unknown; password?: unknown }, ip: string, agent = ''): Promise<string> {
    const login = key(str(raw.login, 254).trim()), password = str(raw.password, 1000), mark = `ip:${ip}`;
    if (this.fails.blocked(mark) || this.logins.blocked(login)) throw new ApiError(429, 'Too many failed attempts. Try again in a few minutes.');
    const [row] = login ? await this.db.q<{ id: string; pass: string }>('select id, pass from accounts where login_key = $1 or email_key = $1 limit 1', [login]) : [];
    // także bez konta liczymy skrót – czas odpowiedzi nie zdradza, czy konto istnieje
    const ok = await verify(row?.pass ?? await (this.dummy ??= hash(randomBytes(16).toString('hex'))), password).catch(() => false);
    if (!row || !ok) { this.fails.hit(mark); this.logins.hit(login); await this.o.mod?.login(row?.id ?? null, ip, agent, false); throw new ApiError(401, 'Wrong username or password.'); }
    this.logins.clear(login);
    await this.o.mod?.login(row.id, ip, agent, true);
    const ban = await this.o.mod?.banned(row.id);
    if (ban) throw new ApiError(403, ban);
    return this.open(row.id);
  }

  private async open(account: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.db.q('delete from sessions where expires_at < now()');
    await this.db.q('insert into sessions (hash, account_id, expires_at) values ($1, $2, $3)', [sha(token), account, new Date(this.now() + A.sessionDays * 86400_000)]);
    await this.db.q('update accounts set seen_at = now() where id = $1', [account]);
    return token;
  }
  /** konto zalogowanego gracza */
  async session(token: unknown): Promise<string> {
    const t = str(token, 100);
    const [row] = t ? await this.db.q<{ account_id: string }>('select account_id from sessions where hash = $1 and expires_at > $2', [sha(t), new Date(this.now())]) : [];
    if (!row) throw new ApiError(401, 'Your session has ended. Log in again.');
    return row.account_id;
  }
  async logout(token: unknown) { await this.db.q('delete from sessions where hash = $1', [sha(str(token, 100))]); }

  /** hasło konta (usunięcie postaci, zmiana hasła) – z tym samym limitem prób co logowanie */
  private async confirm(account: string, password: unknown) {
    const mark = `acc:${account}`;
    if (this.fails.blocked(mark)) throw new ApiError(429, 'Too many failed attempts. Try again in a few minutes.');
    const [row] = await this.db.q<{ pass: string }>('select pass from accounts where id = $1', [account]);
    if (!row || !(await verify(row.pass, str(password, 1000)).catch(() => false))) { this.fails.hit(mark); throw new ApiError(403, 'Wrong password.'); }
    this.fails.clear(mark);
  }
  /** nowe hasło zamyka wszystkie pozostałe sesje */
  private async setPassword(account: string, password: unknown) {
    const p = str(password, 1000), [row] = await this.db.q<{ login: string }>('select login from accounts where id = $1', [account]), bad = passwordError(p, row?.login);
    if (bad) throw new ApiError(400, bad);
    await this.db.q('update accounts set pass = $2 where id = $1', [account, await hash(p)]);
    await this.db.q('delete from sessions where account_id = $1', [account]);
    await this.db.q('delete from resets where account_id = $1', [account]);
  }
  async changePassword(account: string, raw: { current?: unknown; password?: unknown }): Promise<string> {
    await this.confirm(account, raw.current);
    await this.setPassword(account, raw.password);
    return this.open(account);
  }

  get mailReady() { return !!this.o.mail; }
  /** kod zmiany hasła na e-mail; odpowiedź zawsze taka sama – nie zdradza, czy konto istnieje */
  async requestReset(raw: { email?: unknown }, ip: string) {
    if (!this.o.mail) throw new ApiError(503, 'Password reset by e-mail is not available yet.');
    const email = key(str(raw.email, 254).trim());
    if (this.mails.blocked(`ip:${ip}`) || this.mails.blocked(email)) return;
    this.mails.hit(`ip:${ip}`); this.mails.hit(email);
    const [row] = await this.db.q<{ id: string; email: string; login: string }>('select id, email, login from accounts where email_key = $1', [email]);
    if (!row) return;
    const code = Array.from({ length: 10 }, () => CODE[randomInt(CODE.length)]).join('');
    await this.db.q(`insert into resets (account_id, hash, expires_at) values ($1, $2, $3)
      on conflict (account_id) do update set hash = excluded.hash, expires_at = excluded.expires_at, tries = 0`, [row.id, sha(code), new Date(this.now() + A.codeMin * 60_000)]);
    // bez czekania: czas odpowiedzi nie zdradza, że kod wyszedł
    void this.o.mail(row.email, 'Glastemia: password reset', `Hello ${row.login},\n\nyour code to set a new password: ${code}\nIt works once, for ${A.codeMin} minutes.\n\nIf you did not ask for it, ignore this message.`)
      .catch(() => console.error('Nie udało się wysłać wiadomości z kodem zmiany hasła'));
  }
  async confirmReset(raw: { email?: unknown; code?: unknown; password?: unknown }) {
    const bad = new ApiError(400, 'The code is wrong or has expired.');
    const [row] = await this.db.q<{ account_id: string; hash: string; login: string }>(`update resets r set tries = tries + 1 from accounts a
      where a.id = r.account_id and a.email_key = $1 and r.expires_at > $2 and r.tries < $3 returning r.account_id, r.hash, a.login`, [key(str(raw.email, 254).trim()), new Date(this.now()), A.codeTries]);
    if (!row || !same(row.hash, sha(str(raw.code, 40).replace(/\s/g, '').toUpperCase()))) throw bad;
    await this.setPassword(row.account_id, raw.password);
  }

  // ---------------------------------------------------------------- postacie
  private async chars(account: string): Promise<SavedChar[]> {
    const rows = await this.db.q<{ data: SavedChar; delete_at: Date | null }>('select data, delete_at from characters where account_id = $1 order by created_at, id', [account]);
    return rows.map((r) => { const c = { ...r.data }; delete c.deleteAt; return r.delete_at ? { ...c, deleteAt: new Date(r.delete_at).getTime() } : c; });
  }
  private async one(account: string, id: unknown) {
    const [row] = await this.db.q<{ data: SavedChar; grants: Grants; delete_at: Date | null }>('select data, grants, delete_at from characters where account_id = $1 and id = $2', [account, str(id, 64)]);
    if (!row) throw new ApiError(404, 'There is no such character on this account.');
    return row;
  }

  /** stan konta dla menu gry; od tej chwili zapisuje tylko ta karta */
  state(account: string): Promise<AccountState> {
    return this.lock(account, async () => {
      await this.db.q('delete from characters where account_id = $1 and delete_at <= $2', [account, new Date(this.now())]);
      const writer = randomBytes(12).toString('base64url');
      const [row] = await this.db.q<{ login: string; stash: unknown }>('update accounts set writer = $2, seq = 0 where id = $1 returning login, stash', [account, writer]);
      return { login: row.login, chars: await this.chars(account), stash: parseStash(JSON.stringify(row.stash)), writer, canImport: !!this.o.canImport };
    });
  }

  private async insert(account: string, c: SavedChar, imported: boolean) {
    const n = (await this.db.q('select 1 from characters where account_id = $1', [account])).length;
    if (n >= MAX_CHARS) throw new ApiError(409, `You can have up to ${MAX_CHARS} characters.`);
    const [row] = await this.db.q(`insert into characters (id, account_id, name, name_key, race, cls, level, gold, data, grants, imported)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict do nothing returning id`,
    [c.id, account, c.name, key(c.name), c.race, c.cls, c.level, c.gold, JSON.stringify(c), JSON.stringify(newGrants()), imported]);
    return !!row;
  }
  /** nowa postać zawsze od zera: z przeglądarki bierzemy tylko imię, rasę, klasę, wygląd i rozdane punkty */
  create(account: string, raw: Partial<SavedChar>): Promise<SavedChar> {
    return this.lock(account, async () => {
      const name = str(raw.name, 40).trim(), err = nameError(name), { race, cls } = raw;
      if (err) throw new ApiError(400, err);
      if (!race || !cls || !Object.hasOwn(RACES, race) || !Object.hasOwn(CLASSES, cls) || !classAllowed(race, cls)) throw new ApiError(400, 'This race and class do not go together.');
      const alloc = Object.fromEntries(['str', 'dex', 'agi', 'vit', 'ene', 'luc'].map((k) => { const n = (raw.alloc as unknown as Record<string, unknown> | undefined)?.[k]; return [k, Number.isInteger(n) && (n as number) >= 0 ? n : 0]; })) as unknown as Attributes;
      if (Object.values(alloc).reduce((a, b) => a + b, 0) !== START_POINTS) throw new ApiError(400, 'Spend all attribute points.');
      const t = this.now();
      const c: SavedChar = { id: randomBytes(12).toString('base64url'), name, race, cls, look: normalizeLook(race, raw.look ?? {}), alloc, level: 1, exp: 0, gold: 0, pos: null, created: t, played: t, skills: startSkills(cls, race) };
      if (!(await this.insert(account, c, false))) throw new ApiError(409, 'This name is already taken.');
      return c;
    });
  }

  /** przeniesienie postaci z przeglądarki (zapis niesprawdzony przez serwer – dlatego tylko, gdy serwer na to pozwala) */
  importAll(account: string, raw: { chars?: unknown; stash?: unknown }): Promise<{ added: string[]; taken: string[] }> {
    if (!this.o.canImport) throw new ApiError(403, 'Moving characters is closed on this server.');
    return this.lock(account, async () => {
      const added: string[] = [], taken: string[] = [];
      for (const c of parseSave(JSON.stringify({ version: SAVE_VERSION, chars: raw.chars })).chars) {
        if (nameError(c.name)) { taken.push(c.name.slice(0, 16)); continue; }
        const level = Math.floor(c.level), exp = level >= MAX_LEVEL ? 0 : Math.min(Math.max(0, Math.floor(c.exp)), EXP_TO_NEXT[level] - 1);
        const clean: SavedChar = { id: randomBytes(12).toString('base64url'), name: c.name.trim(), race: c.race, cls: c.cls, look: c.look, alloc: c.alloc, level, exp, gold: Math.max(0, Math.floor(c.gold)),
          pos: c.pos, map: c.map, points: Math.max(0, Math.floor(c.points ?? 0)), skills: sanitizeSkills(c.skills, c.cls, c.race, level), ...(c.arrows === undefined ? {} : { arrows: Math.max(0, Math.floor(c.arrows)) }),
          inv: sanitizeInventory(c.inv, c.cls, c.race), quests: c.quests, crafting: sanitizeCrafting(c.crafting), binds: c.binds, tavern: c.tavern, created: this.now(), played: this.now() };
        if (JSON.stringify(clean).length > 60_000) { taken.push(clean.name); continue; }
        (await this.insert(account, clean, true) ? added : taken).push(clean.name);
      }
      // wspólna skrzynia: tylko na puste miejsca
      const s = parseStash(JSON.stringify(raw.stash ?? null)), [row] = await this.db.q<{ stash: unknown }>('select stash from accounts where id = $1', [account]), now = parseStash(JSON.stringify(row.stash));
      if (added.length && now.items.every((x) => !x)) await this.db.q('update accounts set stash = $2 where id = $1', [account, JSON.stringify(s)]);
      return { added, taken };
    });
  }

  /** usunięcie z opóźnieniem 4 h, potwierdzone hasłem */
  async scheduleDelete(account: string, id: unknown, password: unknown): Promise<number> {
    await this.confirm(account, password);
    await this.one(account, id);
    const at = this.now() + DELETE_DELAY;
    await this.db.q('update characters set delete_at = $3 where account_id = $1 and id = $2', [account, id, new Date(at)]);
    return at;
  }
  async cancelDelete(account: string, id: unknown) {
    await this.one(account, id);
    await this.db.q('update characters set delete_at = null where account_id = $1 and id = $2', [account, id]);
  }

  /** zapis postaci (i skrzyni przy fontannie); zwraca, czego serwer nie przyjął */
  save(account: string, id: unknown, raw: { writer?: unknown; seq?: unknown; char?: unknown; stash?: unknown }): Promise<{ denied: string[] }> {
    return this.lock(account, async () => {
      const [acc] = await this.db.q<{ stash: unknown; writer: string | null; seq: string | number }>('select stash, writer, seq from accounts where id = $1', [account]);
      if (!acc?.writer || typeof raw.writer !== 'string' || !same(acc.writer, raw.writer)) throw new ApiError(409, 'This account is open in another tab.');
      const seq = Number.isSafeInteger(raw.seq) ? (raw.seq as number) : 0;
      if (seq <= Number(acc.seq)) return { denied: [] };            // starszy zapis dotarł po nowszym
      const row = await this.one(account, id), live = this.live.get(id as string);
      const next = parseSave(JSON.stringify({ version: SAVE_VERSION, chars: [raw.char] })).chars[0];
      if (!next) throw new ApiError(400, 'The character data is damaged.');
      const before = parseStash(JSON.stringify(acc.stash));
      const was = live?.char ?? row.data;
      if (live) this.clock(live);
      const r = audit(live?.char ?? row.data, next, before, raw.stash === undefined ? null : parseStash(JSON.stringify(raw.stash)), live?.grants ?? row.grants, this.o.chests ?? {});
      r.char.played = this.now();
      // od razu, przed zapisem do bazy: łup rozdany w trakcie zapisu dopisze się do nowego stanu
      if (live) { live.char = r.char; live.grants = r.grants; }
      if (JSON.stringify(r.char).length > 60_000) throw new ApiError(413, 'The character data is too large.');
      await this.db.q('update characters set data = $3, grants = $4, level = $5, gold = $6, played_at = now() where account_id = $1 and id = $2', [account, id, JSON.stringify(r.char), JSON.stringify(r.grants), r.char.level, r.char.gold]);
      await this.db.q('update accounts set seq = $2, stash = $3 where id = $1', [account, seq, JSON.stringify(r.stash)]);
      if (r.denied.length) await this.db.q('insert into denials (character_id, what) values ($1, $2)', [id, r.denied.join('; ').slice(0, 500)]);
      // zdarzenia do karty gracza w panelu
      const M = this.o.mod;
      if (M) {
        if (r.char.level > was.level) await M.event(account, row.data.id, 'level', `${r.char.name}: level ${was.level} → ${r.char.level}`);
        if (r.char.gold - was.gold >= 5000) await M.event(account, row.data.id, 'gold', `${r.char.name}: gold +${r.char.gold - was.gold} (now ${r.char.gold})`);
        if (r.denied.length) await M.event(account, row.data.id, 'alert', `${r.char.name}: progress refused – ${r.denied.join('; ')}`);
      }
      return { denied: r.denied };
    });
  }

  // ---------------------------------------------------------------- świat
  /** wejście postaci do świata */
  async enter(token: unknown, id: unknown): Promise<Live> {
    const account = await this.session(token);
    return this.lock(account, async () => {
      const row = await this.one(account, id);
      if (row.delete_at) throw new ApiError(403, 'This character is being deleted.');
      const ban = await this.o.mod?.banned(account);
      if (ban) throw new ApiError(403, ban);
      const old = this.live.get(id as string);
      if (old) this.clock(old);
      const l: Live = { account, char: row.data, grants: old?.grants ?? { ...newGrants(), ...row.grants }, entered: this.now() };
      if (old?.play) await this.o.mod?.stop(old.play);
      l.play = await this.o.mod?.play(account, row.data.id, row.data.name);
      this.live.set(id as string, l);
      return l;
    });
  }
  /** wyjście: niewykorzystany łup i czas zostają w bazie */
  async leave(l: Live) {
    const id = l.char.id;
    if (this.live.get(id) !== l) return;                            // ta sama postać weszła już na nowo
    this.clock(l);
    this.live.delete(id);
    if (l.play) await this.o.mod?.stop(l.play);
    await this.lock(l.account, () => this.db.q('update characters set grants = $2 where id = $1', [id, JSON.stringify(l.grants)]));
  }
  private clock(l: Live) { const t = this.now(); addTime(l.grants, Math.max(0, t - l.entered) / 1000); l.entered = t; }
  levelCap(l: Live) { return reachable(l.char, l.grants); }
  /** panel: czy postać jest teraz w świecie (poprawki tylko poza grą) */
  isLive(id: string) { return this.live.has(id); }
  /** panel: wylogowanie konta ze wszystkich urządzeń */
  async dropSessions(account: string) { await this.db.q('delete from sessions where account_id = $1', [account]); }
  /** przed zamknięciem serwera */
  async close() { for (const l of [...this.live.values()]) await this.leave(l); await this.db.close(); }
}
