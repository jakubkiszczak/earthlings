// Adresy HTTP kont i zapisu (/api/…). Token sesji tylko w nagłówku Authorization, hasła tylko w treści żądania POST.
import express, { type Application, type Request, type Response } from 'express';
import { ApiError, Limiter, type Accounts } from './accounts';
import type { Moderation } from './moderation';

/** strony, z których gra może się łączyć: ten komputer i adresy z ALLOWED_ORIGINS (po przecinku) */
export const originAllowed = (o: string, list: string[]) => list.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);

export function accountApi(app: Application, A: Accounts, o: { origins?: string[]; trustProxy?: boolean; mod?: Moderation } = {}) {
  const bugsPerIp = new Limiter(6, 3600_000);
  const r = express.Router(), origins = o.origins ?? [];
  const ip = (q: Request) => (o.trustProxy ? String(q.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() : '') || q.socket.remoteAddress || '?';
  const token = (q: Request) => /^Bearer (.+)$/.exec(q.headers.authorization ?? '')?.[1];
  r.use((q, s, next) => {
    const from = q.headers.origin;
    s.setHeader('Vary', 'Origin');
    s.setHeader('Cache-Control', 'no-store');
    s.removeHeader('Access-Control-Allow-Origin');
    s.removeHeader('Access-Control-Allow-Credentials');
    if (from) {
      if (!originAllowed(from, origins)) { s.status(403).json({ error: 'This page may not use the game server.' }); return; }
      s.setHeader('Access-Control-Allow-Origin', from);
      s.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      s.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT');
      s.setHeader('Access-Control-Max-Age', '600');
    }
    if (q.method === 'OPTIONS') { s.status(204).end(); return; }
    next();
  });
  const small = express.json({ limit: '8kb' }), one = express.json({ limit: '80kb' }), many = express.json({ limit: '800kb' });
  const run = (f: (q: Request) => Promise<unknown>) => async (q: Request, s: Response) => {
    try { s.json((await f(q)) ?? {}); } catch (e) {
      if (e instanceof ApiError) { s.status(e.status).json({ error: e.message }); return; }
      console.error('Błąd kont:', e instanceof Error ? e.message : 'nieznany');          // bez treści żądania
      s.status(500).json({ error: 'The server has a problem. Try again later.' });
    }
  };
  /** żądanie zalogowanego gracza */
  const mine = (f: (account: string, q: Request) => Promise<unknown>) => run(async (q) => f(await A.session(token(q)), q));

  r.get('/info', run(async () => ({ accounts: true, reset: A.mailReady })));
  r.post('/register', small, run(async (q) => ({ token: await A.register(q.body ?? {}, ip(q)) })));
  r.post('/login', small, run(async (q) => ({ token: await A.login(q.body ?? {}, ip(q), String(q.headers['user-agent'] ?? '')) })));
  r.post('/logout', small, run(async (q) => A.logout(token(q))));
  r.post('/reset', small, run(async (q) => A.requestReset(q.body ?? {}, ip(q))));
  r.post('/reset/confirm', small, run(async (q) => A.confirmReset(q.body ?? {})));
  r.post('/password', small, mine(async (a, q) => ({ token: await A.changePassword(a, q.body ?? {}) })));
  r.get('/state', mine((a) => A.state(a)));
  r.post('/import', many, mine((a, q) => A.importAll(a, q.body ?? {})));
  r.post('/characters', small, mine((a, q) => A.create(a, q.body ?? {})));
  r.put('/characters/:id', one, mine((a, q) => A.save(a, q.params.id, q.body ?? {})));
  r.post('/characters/:id/delete', small, mine(async (a, q) => ({ deleteAt: await A.scheduleDelete(a, q.params.id, q.body?.password) })));
  r.post('/characters/:id/restore', small, mine((a, q) => A.cancelDelete(a, q.params.id)));
  // zgłoszenie błędu z gry (z kontem albo bez); trafia do panelu superadmina
  r.post('/bugs', express.json({ limit: '5300kb' }), run(async (q) => {
    if (!o.mod) throw new ApiError(503, 'Bug reports are not available on this server.');
    const b = q.body ?? {}, text = typeof b.text === 'string' ? b.text.trim() : '';
    if (text.length < 5) throw new ApiError(400, 'Describe the problem in a few words.');
    if (bugsPerIp.blocked(ip(q))) throw new ApiError(429, 'Too many reports from this address. Try again later.');
    bugsPerIp.hit(ip(q));
    const acc = token(q) ? await A.session(token(q)).catch(() => null) : null;
    await o.mod.bug(acc, typeof b.who === 'string' ? b.who : '', text, typeof b.place === 'string' ? b.place : '', typeof b.image === 'string' ? b.image : null, typeof b.video === 'string' ? b.video : null);
    return { ok: true };
  }));
  r.use((e: { status?: number }, _q: Request, s: Response, _n: unknown) => { s.status(e.status ?? 400).json({ error: 'The server did not understand the request.' }); });
  app.use('/api', r);
}
