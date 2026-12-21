// Panel superadmina – strona (docs/claude/panel.md). Ekrany: Pulpit, Gracze, Karta gracza, Świat, Dziennik, Zgłoszone błędy.
// Token sesji tylko w sessionStorage tej karty; wszystkie teksty z serwera wstawiane z ucieczką (esc).
import { errText, getLang, setLang, t, type Key } from './i18n';

type J = Record<string, any>;   // odpowiedzi serwera panelu (kształt w server/admin.ts)
const TOKEN = 'panel.token';
const app = document.getElementById('app')!;
const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmt = (d: unknown) => (d ? new Date(String(d)).toLocaleString(getLang() === 'pl' ? 'pl-PL' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '–');
const dur = (s: number) => { s = Math.max(0, Math.round(s)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d} ${t('d')} ${h} ${t('h')}` : h ? `${h} ${t('h')} ${m} ${t('min')}` : `${m} ${t('min')}`; };
const ago = (d: unknown) => (d ? `${dur((Date.now() - new Date(String(d)).getTime()) / 1000)} ${t('ago')}` : '–');

class Fail extends Error { constructor(readonly code: string) { super(code); } }
async function api(path: string, body?: unknown): Promise<J> {
  const tok = sessionStorage.getItem(TOKEN);
  const r = await fetch(`/admin-api${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { ...(tok ? { Authorization: `Bearer ${tok}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { sessionStorage.removeItem(TOKEN); loginScreen(errText('no_session')); throw new Fail('no_session'); }
  if (!r.ok) throw new Fail(j.error ?? 'other');
  return j;
}
const toast = (text: string, bad = false) => {
  const el = document.createElement('div');
  el.className = `toast${bad ? ' bad' : ''}`; el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 3500);
};
const tryDo = async (f: () => Promise<unknown>, ok = t('done')) => { try { await f(); toast(ok); return true; } catch (e) { if (!(e instanceof Fail && e.code === 'no_session')) toast(errText(e instanceof Fail ? e.code : 'other'), true); return false; } };

// ---------------------------------------------------------------- ikony (proste kształty, bez cudzych grafik)
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  dash: svg('<path d="M4 20V10l8-6 8 6v10"/><path d="M9 20v-6h6v6"/>'),
  players: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14c3 0 5 2 5 5"/>'),
  world: svg('<path d="M12 3c3 4 3 14 0 18M12 3c-3 4-3 14 0 18"/><circle cx="12" cy="12" r="9"/><path d="M3.5 9h17M3.5 15h17"/>'),
  audit: svg('<path d="M7 3h9l4 4v14H7z"/><path d="M16 3v4h4M10 11h7M10 15h7M10 19h4"/><path d="M4 6v15"/>'),
  bugs: svg('<ellipse cx="12" cy="13" rx="5" ry="6.5"/><path d="M12 6.5V20M7 10H3M21 10h-4M7 16H3.5M20.5 16H17M9 4l1.5 2.5M15 4l-1.5 2.5"/>'),
  leaf: svg('<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19l8-8"/>'),
  lantern: svg('<path d="M9 5h6M12 2v3M8 8h8l-1 11H9z"/><path d="M12 11v5"/>'),
  chart: svg('<path d="M4 20V4M4 20h16"/><path d="M7 15l4-5 3 3 5-7"/>'),
  owl: svg('<circle cx="9" cy="10" r="2.5"/><circle cx="15" cy="10" r="2.5"/><path d="M5 6l3 2M19 6l-3 2M6 10c0 6 2.5 10 6 10s6-4 6-10M11 14l1 1.5 1-1.5"/>'),
};

// ---------------------------------------------------------------- logowanie
function loginScreen(msg = '') {
  document.body.className = 'is-login';
  app.innerHTML = `<form class="login card-dark" autocomplete="on">
    <div class="brand big"><span class="crest">${ICON.lantern}</span><div><b>Glastemia</b><small>${esc(t('title'))}</small></div></div>
    <label>${esc(t('login'))}<input name="login" autocomplete="username" required></label>
    <label>${esc(t('password'))}<input name="password" type="password" autocomplete="current-password" required></label>
    <label>${esc(t('code'))}<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label>
    <p class="err" role="alert">${esc(msg)}</p>
    <button class="btn gold">${esc(t('signIn'))}</button>
    <p class="hint">${esc(t('loginHint'))}</p>
    ${langSwitch()}
  </form>`;
  const f = app.querySelector('form')!;
  bindLang();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)) as Record<string, string>;
    try { const r = await api('/login', d); sessionStorage.setItem(TOKEN, r.token); location.hash = '#/dash'; void boot(); } catch (er) { f.querySelector('.err')!.textContent = errText(er instanceof Fail ? er.code : 'other'); }
  });
}
const langSwitch = () => `<div class="lang"><button type="button" data-lang="pl" class="${getLang() === 'pl' ? 'on' : ''}">PL</button><button type="button" data-lang="en" class="${getLang() === 'en' ? 'on' : ''}">EN</button></div>`;
function bindLang() { app.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => { setLang(b.dataset.lang as 'pl' | 'en'); void (sessionStorage.getItem(TOKEN) ? route() : loginScreen()); })); }

// ---------------------------------------------------------------- szkielet
let me: J | null = null;
const NAV: [string, Key, string][] = [['dash', 'nav_dash', ICON.dash], ['players', 'nav_players', ICON.players], ['stats', 'nav_stats', ICON.chart], ['world', 'nav_world', ICON.world], ['audit', 'nav_audit', ICON.audit], ['bugs', 'nav_bugs', ICON.bugs]];
function shell(active: string, crumb: string, body: string) {
  document.body.className = '';
  app.innerHTML = `<aside class="side">
      <div class="brand"><span class="crest">${ICON.lantern}</span><div><b>Glastemia</b><small>${esc(t('title'))}</small></div></div>
      <nav>${NAV.map(([id, k, ic]) => `<a href="#/${id}" class="${active === id ? 'on' : ''}">${ic}<span>${esc(t(k))}</span></a>`).join('')}</nav>
      <div class="whoami"><span class="avatar"><span>${esc((me?.login ?? '?').slice(0, 1).toUpperCase())}</span></span><div><b>${esc(me?.login)}</b><small>superadmin</small></div></div>
    </aside>
    <header class="top"><div class="crumb"><span class="dot"></span>Glastemia<span class="dot"></span>${esc(crumb)}</div>
      <form class="qsearch"><input name="q" placeholder="${esc(t('search'))}" aria-label="${esc(t('search'))}"></form>
      ${langSwitch()}<button class="btn ghost" id="out">${esc(t('signOut'))}</button></header>
    <main class="main">${body}</main>`;
  bindLang();
  app.querySelector('#out')!.addEventListener('click', async () => { await api('/logout', {}).catch(() => undefined); sessionStorage.removeItem(TOKEN); loginScreen(); });
  app.querySelector<HTMLFormElement>('.qsearch')!.addEventListener('submit', (e) => { e.preventDefault(); const q = new FormData(e.target as HTMLFormElement).get('q'); location.hash = `#/players?q=${encodeURIComponent(String(q ?? ''))}`; });
}

// ---------------------------------------------------------------- pulpit
async function dash() {
  const d = await api('/dashboard');
  const stat = (n: unknown, k: Key, ic: string, extra = '') => `<div class="stat"><div class="sv">${esc(n)}</div><div class="sk">${esc(t(k))}</div><span class="si">${ic}</span>${extra}</div>`;
  const s = d.server;
  shell('dash', t('nav_dash'), `
    <section class="hero"><div class="stats">
      ${stat(d.online, 'online', ICON.players, `<div class="sub">${esc(t('peak'))}: ${esc(d.peak)}</div>`)}
      ${stat(d.accounts, 'accounts', ICON.leaf, `<div class="sub">${esc(t('newToday'))}: ${esc(d.newToday)} · ${esc(t('new7'))}: ${esc(d.new7)}</div>`)}
      ${stat(d.penalties, 'penalties', ICON.lantern, `<div class="sub">${esc(t('chars'))}: ${esc(d.characters)}</div>`)}
      ${stat(d.bugs, 'bugsNew', ICON.bugs, '<div class="sub"><a href="#/bugs">→</a></div>')}
    </div></section>
    <div class="grid2">
      <section class="card"><h2>${esc(t('server'))}</h2>
        <dl class="kv"><dt>${esc(t('status'))}</dt><dd><span class="pill ${s.up ? 'ok' : 'bad'}">${esc(s.up ? t('up') : t('down'))}</span></dd>
        <dt>${esc(t('uptime'))}</dt><dd>${esc(dur((Date.now() - s.since) / 1000))}</dd>
        <dt>${esc(t('db'))}</dt><dd>${esc(s.db === 'postgres' ? 'PostgreSQL' : 'PGlite')}</dd>
        <dt>${esc(t('backup'))}</dt><dd>${esc(s.backup ?? t('none'))}</dd></dl>
        ${s.closed ? `<p class="warnline">${esc(t('closed'))}</p>` : ''}
      </section>
      <section class="card"><h2>${esc(t('alerts'))}</h2>
        ${d.alerts.length ? `<ul class="feed">${d.alerts.map((a: J) => `<li><span class="pill ${a.kind === 'alert' ? 'bad' : 'warn'}">${esc(a.kind)}</span> <a href="#/player/${esc(a.account_id)}">${esc(a.login)}</a> – ${esc(a.detail)} <time>${esc(ago(a.at))}</time></li>`).join('')}</ul>` : `<p class="muted">${esc(t('noAlerts'))}</p>`}
      </section>
    </div>
    <section class="card"><h2>${esc(t('onlineChart'))} <small class="muted">· ${esc(t('r_7'))}</small></h2><div class="chart" id="dchart"></div><a class="btn ghost sm" href="#/stats">${esc(t('nav_stats'))} →</a></section>
    <section class="card guide"><span class="owl">${ICON.owl}</span><div><h2>${esc(t('guide'))}</h2><p>${esc(t('guideText'))} ${esc(t('idle', { n: me?.idle ?? 15 }))}</p></div></section>`);
  const c = await api('/stats/online');
  lineChart(app.querySelector('#dchart')!, c);
}

// ---------------------------------------------------------------- gracze
async function players(params: URLSearchParams) {
  const q = params.get('q') ?? '', f = params.get('f') ?? '', page = Number(params.get('page') ?? 0);
  const d = await api(`/players?q=${encodeURIComponent(q)}&f=${encodeURIComponent(f)}&page=${page}`);
  const filters: [string, Key][] = [['', 'f_all'], ['online', 'f_online'], ['banned', 'f_banned'], ['muted', 'f_muted'], ['new', 'f_new'], ['idle', 'f_idle']];
  const status = (r: J) => (r.banned ? `<span class="pill bad">${esc(t('st_ban'))}</span>` : r.muted ? `<span class="pill warn">${esc(t('st_mute'))}</span>` : r.online ? `<span class="pill ok">${esc(t('st_on'))}</span>` : `<span class="pill">${esc(t('st_ok'))}</span>`);
  shell('players', t('nav_players'), `
    <section class="card">
      <div class="toolbar"><form class="search"><input name="q" value="${esc(q)}" placeholder="${esc(t('search'))}" aria-label="${esc(t('search'))}"><button class="btn">${esc(t('nav_players'))}</button></form>
      <div class="chips">${filters.map(([id, k]) => `<a class="chip ${f === id ? 'on' : ''}" href="#/players?q=${encodeURIComponent(q)}&f=${id}">${esc(t(k))}</a>`).join('')}</div></div>
      <div class="toolbar"><label class="chk"><input type="checkbox" id="selall"> ${esc(t('selAll'))}</label><span class="muted" id="selcount">${esc(t('selected', { n: 0 }))}</span><button class="btn sm" id="csv" disabled>${esc(t('exportSel'))}</button></div>
      <table class="tbl"><thead><tr><th></th><th>${esc(t('col_login'))}</th><th>${esc(t('col_email'))}</th><th>${esc(t('col_chars'))}</th><th>${esc(t('col_top'))}</th><th>${esc(t('col_played'))}</th><th>${esc(t('col_seen'))}</th><th>${esc(t('col_status'))}</th></tr></thead>
      <tbody>${d.rows.length ? d.rows.map((r: J) => `<tr data-id="${esc(r.id)}" tabindex="0"><td class="pick"><input type="checkbox" data-pick="${esc(r.id)}" aria-label="${esc(r.login)}"></td><td><b>${esc(r.login)}</b></td><td class="muted">${esc(r.email)}</td><td>${esc(r.chars)}</td><td>${esc(r.top ?? '–')}</td><td>${esc(dur(r.played))}</td><td>${esc(ago(r.seen_at))}</td><td>${status(r)}</td></tr>`).join('') : `<tr><td colspan="8" class="muted">${esc(t('noRows'))}</td></tr>`}</tbody></table>
      ${d.rows.length === 50 ? `<a class="btn ghost" href="#/players?q=${encodeURIComponent(q)}&f=${f}&page=${page + 1}">${esc(t('more'))}</a>` : ''}
    </section>`);
  app.querySelector<HTMLFormElement>('form.search')!.addEventListener('submit', (e) => { e.preventDefault(); location.hash = `#/players?q=${encodeURIComponent(String(new FormData(e.target as HTMLFormElement).get('q') ?? ''))}&f=${f}`; });
  // zaznaczanie i eksport do CSV (dane z listy: konto, e-mail w skrócie, postacie, poziom, czas gry, daty, status)
  const picks = [...app.querySelectorAll<HTMLInputElement>('[data-pick]')], csvBtn = app.querySelector<HTMLButtonElement>('#csv')!;
  const recount = () => { const n = picks.filter((x) => x.checked).length; app.querySelector('#selcount')!.textContent = t('selected', { n }); csvBtn.disabled = !n; };
  picks.forEach((x) => { x.addEventListener('click', (e) => e.stopPropagation()); x.addEventListener('change', recount); });
  app.querySelector<HTMLInputElement>('#selall')!.addEventListener('change', (e) => { picks.forEach((x) => { x.checked = (e.target as HTMLInputElement).checked; }); recount(); });
  csvBtn.addEventListener('click', () => {
    const on = new Set(picks.filter((x) => x.checked).map((x) => x.dataset.pick));
    const st = (r: J) => (r.banned ? 'banned' : r.muted ? 'muted' : r.online ? 'online' : 'active');
    download(`players_${today()}.csv`, csv([['login', 'email', 'characters', 'top_level', 'play_time_h', 'last_seen', 'registered', 'status'],
      ...d.rows.filter((r: J) => on.has(r.id)).map((r: J) => [r.login, r.email, r.chars, r.top ?? '', (r.played / 3600).toFixed(2), iso(r.seen_at), iso(r.created_at), st(r)])]));
  });
  app.querySelectorAll<HTMLTableRowElement>('tr[data-id]').forEach((tr) => { const go = () => { location.hash = `#/player/${tr.dataset.id}`; }; tr.addEventListener('click', go); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); });
}

// ---------------------------------------------------------------- statystyki: wykres graczy online i raport okresu
const today = () => new Date().toISOString().slice(0, 10);
const iso = (d: unknown) => (d ? new Date(String(d)).toISOString().replace('T', ' ').slice(0, 16) : '');
/** CSV z separatorem „;” (Excel w polskich ustawieniach) i BOM; komórki zaczynające się od = + - @ dostają apostrof (wstrzykiwanie formuł) */
function csv(rows: unknown[][]): string {
  const cell = (v: unknown) => { let x = String(v ?? ''); if (/^[=+\-@\t\r]/.test(x)) x = `'${x}`; return /[;"\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  return '\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** wykres liniowy z polem (jedna seria – bez legendy), oś czasu i liczby graczy, kursor z dymkiem; SVG rysowane kodem */
function lineChart(el: HTMLElement, d: J) {
  const pts: { t: number; n: number }[] = d.points.map((p: J) => ({ t: new Date(p.t).getTime(), n: p.n }));
  if (!pts.length) { el.innerHTML = `<p class="muted">${esc(t('noRows'))}</p>`; return; }
  const W = 760, H = 220, L = 34, R = 10, T = 12, B = 26, max = Math.max(1, ...pts.map((p) => p.n));
  // równe podziałki osi: krok 1, 2, 5, 10, 20, 50… tak, by wyszło najwyżej 5 przedziałów
  const step = [1, 2, 5].flatMap((m) => [1, 10, 100, 1000, 10000].map((e) => m * e)).sort((a, b) => a - b).find((s) => Math.ceil(max / s) <= 5) ?? 100000;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1, x = (v: number) => L + ((v - t0) / Math.max(1, t1 - t0)) * (W - L - R), y = (n: number) => T + (1 - n / top) * (H - T - B);
  const hour = d.step === 'hour', lab = (v: number) => new Date(v).toLocaleString(getLang() === 'pl' ? 'pl-PL' : 'en-GB', hour ? { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit', year: '2-digit' });
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.n).toFixed(1)}`).join('');
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step), nx = Math.min(6, pts.length);
  const xt = Array.from({ length: nx }, (_, i) => pts[Math.round((i * (pts.length - 1)) / Math.max(1, nx - 1))].t);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('onlineChart'))}">
    ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${xt.map((v, i) => `<text class="ax" x="${x(v)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === nx - 1 ? 'end' : 'middle'}">${esc(lab(v))}</text>`).join('')}
    <path class="area" d="${line}L${x(t1)},${y(0)}L${x(t0)},${y(0)}Z"/><path class="line" d="${line}"/>
    <line class="cross" y1="${T}" y2="${H - B}" style="display:none"/><circle class="dot" r="4" style="display:none"/>
    <rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></svg><div class="tip" style="display:none"></div>
    <details class="tview"><summary>${esc(t('tableView'))}</summary><table class="tbl"><tbody>${pts.slice().reverse().map((p) => `<tr><td>${esc(lab(p.t))}</td><td>${esc(t('playersAt', { n: p.n }))}</td></tr>`).join('')}</tbody></table></details>`;
  const svgEl = el.querySelector('svg')!, cross = svgEl.querySelector<SVGLineElement>('.cross')!, dot = svgEl.querySelector<SVGCircleElement>('.dot')!, tip = el.querySelector<HTMLDivElement>('.tip')!;
  const hit = svgEl.querySelector('.hit')!;
  hit.addEventListener('mousemove', (e) => {
    const r = svgEl.getBoundingClientRect(), vx = (((e as MouseEvent).clientX - r.left) / r.width) * W;
    const p = pts.reduce((a, b) => (Math.abs(x(b.t) - vx) < Math.abs(x(a.t) - vx) ? b : a));
    cross.setAttribute('x1', String(x(p.t))); cross.setAttribute('x2', String(x(p.t))); cross.style.display = '';
    dot.setAttribute('cx', String(x(p.t))); dot.setAttribute('cy', String(y(p.n))); dot.style.display = '';
    tip.innerHTML = `<b>${esc(t('playersAt', { n: p.n }))}</b><small>${esc(lab(p.t))}</small>`; tip.style.display = '';
    const px = (x(p.t) / W) * r.width; tip.style.left = `${Math.min(r.width - 150, Math.max(0, px + 10))}px`; tip.style.top = `${(y(p.n) / H) * r.height - 40}px`;
  });
  hit.addEventListener('mouseleave', () => { cross.style.display = 'none'; dot.style.display = 'none'; tip.style.display = 'none'; });
}
async function stats(params: URLSearchParams) {
  const now = new Date(), ymd = (d: Date) => d.toISOString().slice(0, 10);
  const from = params.get('from') ?? ymd(new Date(now.getTime() - 6 * 86400_000)), to = params.get('to') ?? today();
  const qs = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const [c, r] = await Promise.all([api(`/stats/online?${qs}`), api(`/stats/report?${qs}`)]);
  const preset = (k: Key, a: string, b: string) => `<a class="chip ${from === a && to === b ? 'on' : ''}" href="#/stats?from=${a}&to=${b}">${esc(t(k))}</a>`;
  const y = now.getUTCFullYear(), m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const stat = (n: string, k: Key) => `<div class="stat"><div class="sv">${esc(n)}</div><div class="sk">${esc(t(k))}</div></div>`;
  shell('stats', t('nav_stats'), `
    <section class="card"><div class="toolbar">
      <form class="range"><label>${esc(t('from'))} <input type="date" name="from" value="${esc(from)}" required></label><label>${esc(t('to'))} <input type="date" name="to" value="${esc(to)}" required></label><button class="btn">${esc(t('show'))}</button></form>
      <div class="chips">${preset('r_7', ymd(new Date(now.getTime() - 6 * 86400_000)), today())}${preset('r_30', ymd(new Date(now.getTime() - 29 * 86400_000)), today())}${preset('r_month', `${y}-${m}-01`, today())}${preset('r_year', `${y}-01-01`, today())}</div></div>
      <h2>${esc(t('onlineChart'))} <small class="muted">· ${esc(c.step === 'hour' ? t('perHour') : t('perDay'))}</small></h2><div class="chart" id="schart"></div></section>
    <section class="hero"><div class="stats six">
      ${stat(String(r.players), 'r_players')}${stat(String(r.sessions), 'r_sessions')}${stat(dur(r.seconds), 'r_time')}
      ${stat(dur(r.avgPerPlayer), 'r_avgPlayer')}${stat(dur(r.avgSession), 'r_avgSession')}${stat(String(r.newAccounts), 'r_new')}
    </div></section>
    <section class="card"><div class="toolbar"><h2>${esc(t('report'))} <small class="muted">${esc(from)} – ${esc(to)}</small></h2><button class="btn sm" id="repcsv">${esc(t('exportCsv'))}</button></div>
      <table class="tbl"><thead><tr><th>${esc(t('col_login'))}</th><th>${esc(t('r_sessions'))}</th><th>${esc(t('col_played'))}</th><th>${esc(t('first'))}</th><th>${esc(t('last'))}</th></tr></thead>
      <tbody>${r.rows.length ? r.rows.map((x: J) => `<tr data-id="${esc(x.id)}" tabindex="0"><td><b>${esc(x.login)}</b></td><td>${esc(x.sessions)}</td><td>${esc(dur(x.seconds))}</td><td>${esc(fmt(x.first))}</td><td>${esc(fmt(x.last))}</td></tr>`).join('') : `<tr><td colspan="5" class="muted">${esc(t('noRows'))}</td></tr>`}</tbody></table></section>`);
  lineChart(app.querySelector('#schart')!, c);
  app.querySelector<HTMLFormElement>('form.range')!.addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target as HTMLFormElement); location.hash = `#/stats?from=${f.get('from')}&to=${f.get('to')}`; });
  app.querySelectorAll<HTMLTableRowElement>('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => { location.hash = `#/player/${tr.dataset.id}`; }));
  app.querySelector('#repcsv')!.addEventListener('click', () => {
    const h = (s: number) => (s / 3600).toFixed(2);
    download(`report_${from}_${to}.csv`, csv([
      ['period_from', from], ['period_to', to], ['players', r.players], ['sessions', r.sessions], ['play_time_h', h(r.seconds)],
      ['avg_per_player_h', h(r.avgPerPlayer)], ['avg_session_h', h(r.avgSession)], ['new_accounts', r.newAccounts], [],
      ['login', 'sessions', 'play_time_h', 'first_session', 'last_session'], ...r.rows.map((x: J) => [x.login, x.sessions, h(x.seconds), iso(x.first), iso(x.last)]),
      [], ['time', 'players_online'], ...c.points.map((p: J) => [iso(p.t), p.n])]));
  });
}

// ---------------------------------------------------------------- karta gracza
const KIND: Record<string, Key> = { warn: 'warn', mute: 'mute', kick: 'kick', ban: 'ban' };
function charCard(c: J): string {
  const dta = c.data ?? {}, inv = dta.inv ?? {}, eq = inv.eq ?? {}, bag = (inv.bag ?? []).filter(Boolean), alloc = dta.alloc ?? {};
  const quests = dta.quests ? Object.keys(dta.quests) : [], skills = dta.skills?.ranks ? Object.entries(dta.skills.ranks).map(([k, v]) => `${k} ${v}`) : [];
  const pos = dta.pos ? `${dta.pos.cx ?? '?'},${dta.pos.cy ?? '?'} (${Math.round(dta.pos.u ?? 0)}, ${Math.round(dta.pos.v ?? 0)})` : '–';
  return `<details class="char"><summary><b>${esc(c.name)}</b> <span class="muted">${esc(c.race)} · ${esc(c.cls)}</span> <span class="lv">${esc(t('level'))} ${esc(c.level)}</span> <span class="gold">${esc(c.gold)} ${esc(t('gold'))}</span>
      ${c.live ? `<span class="pill ok">${esc(t('inWorld'))}</span>` : ''}${c.delete_at ? `<span class="pill bad">${esc(t('toDelete'))}</span>` : ''}</summary>
    <dl class="kv"><dt>${esc(t('place'))}</dt><dd>${esc(pos)}</dd>
      <dt>${esc(t('attrs'))}</dt><dd>${esc(Object.entries(alloc).map(([k, v]) => `${k} +${v}`).join(' · ') || '–')}${dta.points ? ` · ${esc(dta.points)} free` : ''}</dd>
      <dt>${esc(t('gear'))}</dt><dd>${esc(Object.entries(eq).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ') || '–')}</dd>
      <dt>${esc(t('bag'))}</dt><dd>${esc(bag.join(', ') || '–')}</dd>
      <dt>${esc(t('skills'))}</dt><dd>${esc(skills.join(' · ') || '–')}</dd>
      <dt>${esc(t('quests'))}</dt><dd>${esc(quests.join(', ') || '–')}</dd>
      <dt>${esc(t('registered'))}</dt><dd>${esc(fmt(c.created_at))} · ${esc(t('col_seen'))}: ${esc(ago(c.played_at))}</dd></dl>
    <div class="row"><button class="btn sm" data-cact="rename" data-cid="${esc(c.id)}">${esc(t('rename'))}</button><button class="btn sm" data-cact="give" data-cid="${esc(c.id)}">${esc(t('give'))}</button>
      ${c.delete_at ? `<button class="btn sm" data-cact="restore" data-cid="${esc(c.id)}">${esc(t('restore'))}</button>` : ''}</div></details>`;
}
async function player(id: string) {
  const d = await api(`/players/${encodeURIComponent(id)}`), a = d.account;
  const active = d.penalties.filter((p: J) => !p.lifted_at && (p.kind === 'ban' || p.kind === 'mute') && (!p.until || new Date(p.until) > new Date()));
  shell('players', a.login, `
    <a class="back" href="#/players">${esc(t('back'))}</a>
    <section class="card head"><div><h1>${esc(a.login)}</h1><p class="muted"><span id="email">${esc(a.email)}</span> · ${esc(t('registered'))}: ${esc(fmt(a.created_at))} · ${esc(t('col_seen'))}: ${esc(ago(a.seen_at))}</p>
      <p>${active.map((p: J) => `<span class="pill ${p.kind === 'ban' ? 'bad' : 'warn'}">${esc(t(KIND[p.kind]))} ${p.until ? `${esc(t('until'))} ${esc(fmt(p.until))}` : esc(t('forever'))}</span>`).join(' ')}${d.online.length ? `<span class="pill ok">${esc(t('st_on'))}: ${esc(d.online.map((o: J) => o.name).join(', '))}</span>` : ''}</p>
      <button class="btn ghost sm" id="private">${esc(t('showPrivate'))}</button> <small class="muted">${esc(t('privateNote'))}</small></div>
      <div class="acts"><h3>${esc(t('actions'))}</h3>
        ${(['warn', 'mute', 'kick', 'ban'] as const).map((k) => `<button class="btn ${k === 'ban' ? 'red' : ''}" data-pen="${k}">${esc(t(k))}</button>`).join('')}
        <button class="btn" data-act="logout">${esc(t('logoutAll'))}</button><button class="btn" data-act="reset">${esc(t('sendReset'))}</button>
        <button class="btn" data-act="export">${esc(t('exportData'))}</button><button class="btn red" data-act="delete">${esc(t('deleteAccount'))}</button></div></section>
    <div class="grid2">
      <section class="card"><h2>${esc(t('characters'))}</h2>${d.characters.map(charCard).join('') || `<p class="muted">${esc(t('noRows'))}</p>`}
        <h3>${esc(t('stash'))}</h3><p class="muted">${esc((d.stash?.items ?? []).filter(Boolean).join(', ') || '–')}</p></section>
      <section class="card"><h2>${esc(t('notes'))}</h2><textarea id="notes" rows="5" maxlength="4000">${esc(a.notes)}</textarea><button class="btn sm" id="savenotes">${esc(t('save'))}</button>
        <h2>${esc(t('history'))}</h2>${d.penalties.length ? `<ul class="feed">${d.penalties.map((p: J) => `<li><span class="pill ${p.kind === 'ban' ? 'bad' : p.kind === 'warn' ? '' : 'warn'}">${esc(t(KIND[p.kind] ?? 'warn'))}</span> ${esc(p.reason)} <time>${esc(fmt(p.created_at))}${p.until ? ` → ${esc(fmt(p.until))}` : ''} · ${esc(p.by ?? '')}</time>
          ${p.lifted_at ? `<em class="muted">${esc(t('lifted'))}: ${esc(p.lift_reason)}</em>` : (p.kind === 'ban' || p.kind === 'mute') ? `<button class="btn sm" data-lift="${esc(p.id)}">${esc(t('lift'))}</button>` : ''}</li>`).join('')}</ul>` : `<p class="muted">${esc(t('noRows'))}</p>`}</section>
    </div>
    <div class="grid2">
      <section class="card"><h2>${esc(t('events'))}</h2>${list(d.events, (e) => `<span class="pill ${e.kind === 'alert' ? 'bad' : e.kind === 'gold' ? 'warn' : 'ok'}">${esc(e.kind)}</span> ${esc(e.detail)} <time>${esc(fmt(e.at))}</time>`)}
        <h2>${esc(t('denials'))}</h2>${list(d.denials, (e) => `${esc(e.name)}: ${esc(e.what)} <time>${esc(fmt(e.at))}</time>`)}</section>
      <section class="card"><h2>${esc(t('sessions'))}</h2>${list(d.plays, (p) => `<b>${esc(p.name)}</b> ${esc(fmt(p.started_at))} → ${p.ended_at ? esc(fmt(p.ended_at)) : `<span class="pill ok">${esc(t('now'))}</span>`} <time>${esc(dur(((p.ended_at ? new Date(p.ended_at) : new Date()).getTime() - new Date(p.started_at).getTime()) / 1000))}</time>`)}
        <h2>${esc(t('logins'))}</h2><div id="logins">${list(d.logins, (l) => `<span class="pill ${l.ok ? 'ok' : 'bad'}">${esc(l.ok ? t('ok') : t('failed'))}</span> ${esc(fmt(l.at))} · ${esc(l.ip)} · <span class="muted">${esc(String(l.agent).slice(0, 60))}</span>`)}</div></section>
    </div>
    <section class="card"><h2>${esc(t('chat'))}</h2><div id="chat"><button class="btn ghost sm" id="showchat">${esc(t('showChat'))}</button> <small class="muted">${esc(t('privateNote'))}</small></div></section>`);

  const reload = () => void player(id);
  app.querySelector('#savenotes')!.addEventListener('click', () => void tryDo(() => api(`/players/${id}/notes`, { notes: (app.querySelector('#notes') as HTMLTextAreaElement).value }), t('saved')));
  app.querySelector('#private')!.addEventListener('click', async () => {
    const p = await api(`/players/${id}/private`);
    app.querySelector('#email')!.textContent = p.email;
    app.querySelector('#logins')!.innerHTML = list(p.logins, (l) => `<span class="pill ${l.ok ? 'ok' : 'bad'}">${esc(l.ok ? t('ok') : t('failed'))}</span> ${esc(fmt(l.at))} · ${esc(l.ip)} · <span class="muted">${esc(String(l.agent).slice(0, 80))}</span>`);
  });
  app.querySelector('#showchat')!.addEventListener('click', async () => {
    const c = await api(`/players/${id}/chat`);
    app.querySelector('#chat')!.innerHTML = list(c.rows, (m) => `<time>${esc(fmt(m.at))}</time> <span class="pill">${esc(m.channel)}</span> <b>${esc(m.name)}:</b> ${esc(m.text)}`);
  });
  app.querySelectorAll<HTMLButtonElement>('[data-pen]').forEach((b) => b.addEventListener('click', () => penaltyDialog(id, b.dataset.pen!, reload)));
  app.querySelectorAll<HTMLButtonElement>('[data-lift]').forEach((b) => b.addEventListener('click', () => dialog(t('lift'), [reasonField()], (v) => api(`/penalties/${b.dataset.lift}/lift`, v), reload)));
  app.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => b.addEventListener('click', async () => {
    const act = b.dataset.act!;
    if (act === 'export') {
      const data = await api(`/players/${id}/export`), url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = `glastemia-${a.login}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      return;
    }
    if (act === 'delete') dialog(t('deleteAccount'), [`<p class="warnline">${esc(t('deleteWarn'))}</p>`, reasonField(), codeField()], (v) => api(`/players/${id}/delete`, v), () => { location.hash = '#/players'; });
    else dialog(t(act === 'logout' ? 'logoutAll' : 'sendReset'), [reasonField()], (v) => api(`/players/${id}/${act}`, v), reload);
  }));
  app.querySelectorAll<HTMLButtonElement>('[data-cact]').forEach((b) => b.addEventListener('click', () => {
    const cid = b.dataset.cid!, act = b.dataset.cact!;
    if (act === 'rename') dialog(t('rename'), [`<label>${esc(t('newName'))}<input name="name" required maxlength="16"></label>`, reasonField()], (v) => api(`/characters/${cid}/rename`, v), reload);
    if (act === 'restore') dialog(t('restore'), [reasonField()], (v) => api(`/characters/${cid}/restore`, v), reload);
    if (act === 'give') dialog(t('give'), [`<label>${esc(t('gold'))}<input name="gold" type="number" min="0" max="10000000" value="0"></label>`, `<label>${esc(t('itemId'))}<input name="item" maxlength="40"></label>`, reasonField(), codeField()],
      (v) => api(`/characters/${cid}/give`, { ...v, gold: Number(v.gold) || 0 }), reload);
  }));
}
const list = (rows: J[], f: (r: J) => string) => (rows.length ? `<ul class="feed">${rows.map((r) => `<li>${f(r)}</li>`).join('')}</ul>` : `<p class="muted">${esc(t('noRows'))}</p>`);
const reasonField = () => `<label>${esc(t('reason'))}<textarea name="reason" rows="3" required minlength="3" maxlength="500"></textarea></label>`;
const codeField = () => `<label>${esc(t('needCode'))}<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label>`;

function penaltyDialog(id: string, kind: string, done: () => void) {
  const timed = kind === 'mute' || kind === 'ban';
  const opts = kind === 'mute' ? [[60, '1 h'], [1440, '24 h'], [10080, '7 d']] : [[1440, '24 h'], [10080, '7 d'], [43200, '30 d'], [0, t('forever')]];
  const fields = [
    ...(timed ? [`<fieldset class="times"><legend>${esc(t('duration'))}</legend>${opts.map(([m, l], i) => `<label class="radio"><input type="radio" name="dur" value="${m}" ${i === 0 ? 'checked' : ''}>${esc(l)}</label>`).join('')}
      <label class="radio"><input type="radio" name="dur" value="custom">${esc(t('custom'))} <input name="minutes" type="number" min="1" class="tiny"></label></fieldset>`] : []),
    reasonField(),
    ...(kind === 'ban' ? [`<div class="codebox" hidden>${codeField().replace(' required', '')}</div>`] : []),
  ];
  const box = dialog(t(KIND[kind]), fields, (v) => {
    const minutes = !timed ? undefined : v.dur === 'custom' ? Number(v.minutes) : Number(v.dur) || null;
    return api(`/players/${id}/penalty`, { kind, reason: v.reason, minutes, code: v.code });
  }, done, t('warnSent'));
  // blokada stała wymaga ponownego potwierdzenia kodem
  const cb = box.querySelector<HTMLElement>('.codebox');
  box.querySelectorAll<HTMLInputElement>('input[name=dur]').forEach((r) => r.addEventListener('change', () => { if (cb) cb.hidden = r.value !== '0' || !r.checked; }));
}

/** okno z formularzem; wysyła wartości pól, po sukcesie zamyka się i woła done */
function dialog(title: string, fields: string[], send: (v: Record<string, string>) => Promise<unknown>, done: () => void, ok = t('done')): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<form class="card-dark dlg" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${fields.join('')}<div class="row end"><button type="button" class="btn ghost" data-x>${esc(t('cancel'))}</button><button class="btn gold">${esc(t('confirm'))}</button></div></form>`;
  document.body.append(wrap);
  const f = wrap.querySelector('form')!, close = () => wrap.remove();
  wrap.querySelector('[data-x]')!.addEventListener('click', close);
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (await tryDo(() => send(Object.fromEntries(new FormData(f)) as Record<string, string>), ok)) { close(); done(); }
  });
  (f.querySelector('input:not([type=radio]), textarea') as HTMLElement | null)?.focus();
  return wrap;
}

// ---------------------------------------------------------------- świat
async function world() {
  const d = await api('/world');
  shell('world', t('nav_world'), `
    <div class="grid2">
      <section class="card"><h2>${esc(t('announce'))}</h2><form id="ann"><input name="text" maxlength="200" required><button class="btn gold">${esc(t('send'))}</button></form></section>
      <section class="card"><h2>${esc(t('maintenance'))}</h2>${d.closed ? `<p class="warnline">${esc(t('closed'))}</p><button class="btn" id="open">${esc(t('openWorld'))}</button>` : ''}
        <form id="mnt"><label>${esc(t('seconds'))}<input name="seconds" type="number" min="0" max="3600" value="60"></label><label>${esc(t('message'))}<input name="message" maxlength="200"></label><button class="btn red">${esc(t('start'))}</button></form></section>
    </div>
    <section class="card"><h2>${esc(t('world'))} · ${esc(d.online.length)}</h2>${d.up ? '' : `<p class="warnline">${esc(t('noGame'))}</p>`}
      <table class="tbl"><thead><tr><th>${esc(t('characters'))}</th><th>${esc(t('level'))}</th><th>${esc(t('place'))}</th><th>${esc(t('party'))}</th></tr></thead>
      <tbody>${d.online.map((o: J) => `<tr ${o.account ? `data-id="${esc(o.account)}" tabindex="0"` : ''}><td><b>${esc(o.name)}</b> <span class="muted">${esc(o.race)} · ${esc(o.cls)}</span></td><td>${esc(o.level)}</td><td>${esc(o.cell.join(', '))}</td><td>${esc(o.party ?? '–')}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">${esc(t('noRows'))}</td></tr>`}</tbody></table></section>`);
  const form = (sel: string, path: string, after = () => void world()) => app.querySelector<HTMLFormElement>(sel)?.addEventListener('submit', async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target as HTMLFormElement)); if (await tryDo(() => api(path, v))) after(); });
  form('#ann', '/world/announce', () => undefined);
  form('#mnt', '/world/maintenance');
  app.querySelector('#open')?.addEventListener('click', async () => { if (await tryDo(() => api('/world/open', {}))) void world(); });
  app.querySelectorAll<HTMLTableRowElement>('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => { location.hash = `#/player/${tr.dataset.id}`; }));
}

// ---------------------------------------------------------------- dziennik
async function auditLog(params: URLSearchParams) {
  const q = params.get('q') ?? '', d = await api(`/audit?q=${encodeURIComponent(q)}`);
  const change = (r: J) => [r.before ? `<code>${esc(JSON.stringify(r.before))}</code>` : '', r.after ? `→ <code>${esc(JSON.stringify(r.after))}</code>` : ''].join(' ');
  shell('audit', t('nav_audit'), `<section class="card"><div class="toolbar"><form class="search"><input name="q" value="${esc(q)}" aria-label="${esc(t('search'))}"><button class="btn">${esc(t('nav_audit'))}</button></form><small class="muted">${esc(t('auditHint'))}</small></div>
    <table class="tbl"><thead><tr><th>${esc(t('when'))}</th><th>${esc(t('who'))}</th><th>${esc(t('what'))}</th><th>${esc(t('target'))}</th><th>${esc(t('why'))}</th><th>${esc(t('change'))}</th></tr></thead>
    <tbody>${d.rows.map((r: J) => `<tr><td>${esc(fmt(r.at))}</td><td>${esc(r.admin)}</td><td><span class="pill">${esc(r.action)}</span></td><td>${r.account_id ? `<a href="#/player/${esc(r.account_id)}">${esc(r.target || '→')}</a>` : esc(r.target)}</td><td>${esc(r.reason)}</td><td class="small">${change(r)}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${esc(t('noRows'))}</td></tr>`}</tbody></table></section>`);
  app.querySelector<HTMLFormElement>('form.search')!.addEventListener('submit', (e) => { e.preventDefault(); location.hash = `#/audit?q=${encodeURIComponent(String(new FormData(e.target as HTMLFormElement).get('q') ?? ''))}`; });
}

// ---------------------------------------------------------------- zgłoszone błędy
async function bugs(params: URLSearchParams) {
  const st = params.get('status') ?? '', d = await api(`/bugs${st ? `?status=${st}` : ''}`);
  const S: [string, Key][] = [['', 'f_all'], ['new', 'b_new'], ['checking', 'b_checking'], ['fixed', 'b_fixed'], ['rejected', 'b_rejected']];
  shell('bugs', t('nav_bugs'), `<section class="card"><h2>${esc(t('bugs'))}</h2><div class="chips">${S.map(([id, k]) => `<a class="chip ${st === id ? 'on' : ''}" href="#/bugs?status=${id}">${esc(t(k))}</a>`).join('')}</div>
    ${d.rows.map((b: J) => `<article class="bug" data-id="${esc(b.id)}"><header><b>#${esc(b.id)}</b> ${b.account_id ? `<a href="#/player/${esc(b.account_id)}">${esc(b.who || '?')}</a>` : esc(b.who || '?')} <time>${esc(fmt(b.at))}</time> <span class="muted">${esc(b.place)}</span></header>
      <p>${esc(b.text)}</p>${b.has_image ? `<button class="btn ghost sm" data-img>${esc(t('screenshot'))}</button><div class="shot"></div>` : ''}${b.has_video ? `<button class="btn ghost sm" data-vid>${esc(t('video'))}</button><div class="clip"></div>` : ''}
      <div class="row"><select name="status">${S.slice(1).map(([id, k]) => `<option value="${id}" ${b.status === id ? 'selected' : ''}>${esc(t(k))}</option>`).join('')}</select>
      <input name="note" value="${esc(b.note)}" placeholder="${esc(t('note'))}" maxlength="2000"><button class="btn sm" data-save>${esc(t('save'))}</button></div></article>`).join('') || `<p class="muted">${esc(t('noRows'))}</p>`}</section>`);
  app.querySelectorAll<HTMLElement>('article.bug').forEach((a) => {
    const id = a.dataset.id!;
    a.querySelector('[data-img]')?.addEventListener('click', async () => {
      const r = await api(`/bugs/${id}/image`);
      if (typeof r.image === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(r.image)) { const img = new Image(); img.src = r.image; img.alt = t('screenshot'); a.querySelector('.shot')!.replaceChildren(img); }
    });
    a.querySelector('[data-vid]')?.addEventListener('click', async () => {
      const r = await api(`/bugs/${id}/video`);
      if (typeof r.video === 'string' && /^data:video\/(webm|mp4)[;,]/.test(r.video)) { const v = document.createElement('video'); v.src = r.video; v.controls = true; v.loop = true; v.muted = true; v.autoplay = true; a.querySelector('.clip')!.replaceChildren(v); }
    });
    a.querySelector('[data-save]')!.addEventListener('click', () => void tryDo(() => api(`/bugs/${id}`, { status: (a.querySelector('select') as HTMLSelectElement).value, note: (a.querySelector('input[name=note]') as HTMLInputElement).value }), t('saved')));
  });
}

// ---------------------------------------------------------------- nawigacja
async function route() {
  const [path, qs] = (location.hash.slice(2) || 'dash').split('?'), params = new URLSearchParams(qs ?? ''), [screen, arg] = path.split('/');
  try {
    if (screen === 'players') await players(params);
    else if (screen === 'player' && arg) await player(decodeURIComponent(arg));
    else if (screen === 'stats') await stats(params);
    else if (screen === 'world') await world();
    else if (screen === 'audit') await auditLog(params);
    else if (screen === 'bugs') await bugs(params);
    else await dash();
  } catch (e) { if (!(e instanceof Fail && e.code === 'no_session')) toast(errText(e instanceof Fail ? e.code : 'other'), true); }
}
async function boot() {
  setLang(getLang());
  if (!sessionStorage.getItem(TOKEN)) { loginScreen(); return; }
  try { me = await api('/me'); } catch { return; }
  await route();
}
window.addEventListener('hashchange', () => { if (sessionStorage.getItem(TOKEN)) void route(); });
void boot();
