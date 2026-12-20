// Konto gracza po stronie gry: logowanie i zapis postaci na serwerze (server/api.ts). Token sesji tylko w sessionStorage tej karty
// (znika po jej zamknięciu), hasła nigdzie nie są zapisywane. Bez konta gra działa jak dawniej – zapis w przeglądarce.
import { SaveStore, type SaveFile, type SavedChar, SAVE_VERSION } from '../logic/save';
import { parseStash, STASH_KEY, type Stash } from '../logic/stash';

const TOKEN_KEY = 'glastemia.token';
export class NetError extends Error { constructor(readonly status: number, message: string) { super(message); } }
interface State { login: string; chars: SavedChar[]; stash: Stash; writer: string; canImport: boolean }
const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');

export class Account {
  private token: string | null = null;
  private s: State | null = null;
  private seq = 0;
  /** zmieniona postać czeka na wysłanie (zawsze najnowszy stan) */
  private dirty: SavedChar | null = null;
  private dirtyStash = false;
  private sending: Promise<void> | null = null;
  private retryT = 0;
  private closed = false;
  private leaving = false;
  /** komunikat dla gracza w świecie */
  onNotice: (text: string) => void = () => undefined;
  private warned = false;

  /** ws – adres serwera świata (ws://… albo wss://…) */
  constructor(private readonly ws: string) {
    try { this.token = sessionStorage.getItem(TOKEN_KEY); } catch { /* brak pamięci sesji */ }
    // zamykanie strony: ostatni zapis musi przeżyć stronę (keepalive); gra zapisuje się w tych samych zdarzeniach, po nas
    const leave = () => { this.leaving = true; setTimeout(() => { this.leaving = false; }, 3000); };
    addEventListener('beforeunload', leave);
    addEventListener('pagehide', leave);
  }

  get active() { return !!this.s; }
  get login() { return this.s?.login ?? ''; }
  get canImport() { return !!this.s?.canImport; }
  get hasToken() { return !!this.token; }
  get chars(): SavedChar[] { return this.s?.chars ?? []; }
  set chars(c: SavedChar[]) { if (this.s) this.s.chars = c; }
  /** dane wejścia do wspólnego świata */
  ticket(id: string) { return this.s && this.token ? { token: this.token, char: id } : null; }

  private async call<T>(method: string, path: string, body?: unknown, keepalive = false): Promise<T> {
    let r: Response;
    try {
      r = await fetch(`${this.ws.replace(/^ws/, 'http').replace(/\/$/, '')}/api${path}`, {
        method, keepalive, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: keepalive ? undefined : AbortSignal.timeout(15_000),
      });
    } catch { throw new NetError(0, 'The game server is not responding.'); }
    const j = (await r.json().catch(() => ({}))) as T & { error?: string };
    if (!r.ok) throw new NetError(r.status, j.error ?? 'The game server has a problem. Try again later.');
    return j;
  }
  private keep(token: string | null) {
    this.token = token;
    try { if (token) sessionStorage.setItem(TOKEN_KEY, token); else sessionStorage.removeItem(TOKEN_KEY); } catch { /* sesja tylko w pamięci */ }
  }

  /** czy serwer odpowiada; reset – czy wysyła kody zmiany hasła */
  info() { return this.call<{ accounts: boolean; reset: boolean }>('GET', '/info'); }
  /** stan konta; od tej chwili zapisuje ta karta */
  async load(): Promise<void> {
    try { this.s = await this.call<State>('GET', '/state'); } catch (e) { if (e instanceof NetError && e.status === 401) this.keep(null); throw e; }
    this.s.stash = parseStash(JSON.stringify(this.s.stash));
    this.seq = 0; this.closed = false; this.dirty = null; this.dirtyStash = false;
  }
  async signIn(login: string, password: string) { this.keep((await this.call<{ token: string }>('POST', '/login', { login, password })).token); await this.load(); }
  async signUp(login: string, email: string, password: string) { this.keep((await this.call<{ token: string }>('POST', '/register', { login, email, password })).token); await this.load(); }
  async signOut() { const p = this.call('POST', '/logout', {}).catch(() => undefined); this.s = null; await p; this.keep(null); }
  askReset(email: string) { return this.call('POST', '/reset', { email }); }
  doReset(email: string, code: string, password: string) { return this.call('POST', '/reset/confirm', { email, code, password }); }
  async changePassword(current: string, password: string) { this.keep((await this.call<{ token: string }>('POST', '/password', { current, password })).token); }

  async create(c: SavedChar): Promise<SavedChar> {
    const made = await this.call<SavedChar>('POST', '/characters', { name: c.name, race: c.race, cls: c.cls, look: c.look, alloc: c.alloc });
    this.chars = [...this.chars, made];
    return made;
  }
  async remove(id: string, password: string) { const { deleteAt } = await this.call<{ deleteAt: number }>('POST', `/characters/${id}/delete`, { password }); this.chars = this.chars.map((c) => (c.id === id ? { ...c, deleteAt } : c)); }
  async restore(id: string) { await this.call('POST', `/characters/${id}/restore`, {}); this.chars = this.chars.map((c) => { const { deleteAt: _, ...rest } = c; return c.id === id ? rest : c; }); }
  async importAll(chars: SavedChar[], stash: Stash) { const r = await this.call<{ added: string[]; taken: string[] }>('POST', '/import', { chars, stash }); await this.load(); return r; }

  // ---------------------------------------------------------------- zapis w tle
  touch(c: SavedChar) { this.dirty = c; this.kick(); }
  get stash(): Stash { return { items: [...(this.s?.stash.items ?? [])] }; }
  /** skrzynia idzie razem z najbliższym zapisem postaci (gra zapisuje ją zaraz po skrzyni) */
  set stash(s: Stash) { if (this.s) { this.s.stash = s; this.dirtyStash = true; } }

  private kick() {
    if (this.sending || this.closed || this.retryT) return;
    // mikrozadanie: skrzynia i postać zmienione w jednej chwili idą jednym zapisem
    this.sending = Promise.resolve().then(async () => { while (this.dirty && !this.closed) await this.put(); })
      .catch((e) => this.failed(e)).finally(() => { this.sending = null; });
  }
  private async put() {
    const c = this.dirty, st = this.dirtyStash;
    if (!c || !this.s) return;
    this.dirty = null; this.dirtyStash = false;
    try {
      const r = await this.call<{ denied: string[] }>('PUT', `/characters/${c.id}`, { writer: this.s.writer, seq: ++this.seq, char: c, ...(st ? { stash: this.s.stash } : {}) }, this.leaving);
      this.warned = false;
      if (r.denied?.length) { console.warn('Serwer nie przyjął części postępu:', r.denied.join('; ')); this.onNotice('The server did not accept part of your progress. After the next login you will see the saved state.'); }
    } catch (e) { this.dirty ??= c; this.dirtyStash ||= st; throw e; }
  }
  private failed(e: unknown) {
    const st = e instanceof NetError ? e.status : 0;
    if ([401, 403, 404, 409].includes(st)) { this.closed = true; this.onNotice(`${errText(e)} Your progress here is no longer saved.`); return; }
    if (!this.warned) { this.warned = true; this.onNotice('Your progress could not be saved. Trying again…'); }
    this.retryT = window.setTimeout(() => { this.retryT = 0; if (this.dirty) this.kick(); }, 5000);
  }
  /** czeka na wysłanie zapisu (przed wyjściem do menu) */
  /** zgłoszenie błędu (z kontem albo bez) – trafia do panelu superadmina */
  bug(b: { text: string; place: string; who: string; image: string | null; video: string | null }) { return this.call<{ ok: boolean }>('POST', '/bugs', b); }

  async flush(ms = 5000) {
    if (this.retryT) { clearTimeout(this.retryT); this.retryT = 0; }
    if (this.dirty) this.kick();
    await Promise.race([(async () => { while (this.sending) await this.sending; })(), new Promise((r) => setTimeout(r, ms))]);
  }
}

/** zapis gry: konto na serwerze albo przeglądarka – menu i gra nie muszą wiedzieć, które */
export class GameStore extends SaveStore {
  constructor(readonly account: Account | null) { super(); }
  get online() { return !!this.account?.active; }
  override load(): SaveFile { return this.online ? { version: SAVE_VERSION, chars: this.account!.chars.map((c) => ({ ...c })) } : super.load(); }
  override write(s: SaveFile): boolean { if (!this.online) return super.write(s); this.account!.chars = s.chars; return true; }
  override upsert(c: SavedChar): boolean { const ok = super.upsert(c); if (ok && this.online) this.account!.touch(c); return ok; }
  /** postacie zapisane w tej przeglądarce (do przeniesienia na konto) */
  localChars(): SavedChar[] { return super.load().chars; }
  localStash(): Stash { try { return parseStash(localStorage.getItem(STASH_KEY)); } catch { return parseStash(null); } }
  /** pamięć dla skrzyni przy fontannie (StashStore) */
  stashStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
    const a = this.account;
    return this.online && a ? { getItem: () => JSON.stringify(a.stash), setItem: (_k, v) => { a.stash = parseStash(v); } } : undefined;
  }
}
export { errText };
