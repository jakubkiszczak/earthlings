import { spawn } from 'node:child_process';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { enterGame } from './helpers';

// Wspólny świat: dwie osobne przeglądarki na tym samym serwerze (port – playwright.config.ts).
const PORT = 2568;

async function player(browser: Browser, name: string, race: 'human' | 'elf', cls: 'warrior' | 'hunter', port = PORT) {
  const ctx = await browser.newContext(), page = await ctx.newPage(), errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((p) => { if (!location.search) history.replaceState(null, '', `?server=${p}`); }, port);
  await enterGame(page, name, race, cls);
  await expect.poll(() => page.evaluate(() => window.__game!.online().connected), { timeout: 30_000 }).toBe(true);
  return { ctx, page, errors };
}
const sees = (page: Page, name: string) => page.evaluate((n) => window.__game!.online().players.find((p) => p.name === n && p.shown) ?? null, name);
const pos = (page: Page) => page.evaluate(() => { const c = window.__game!.cell(), h = window.__game!.hero(); return { u: c.cx * 1280 + h.u, v: c.cy * 1280 + h.v }; });

test('wspólny świat: dwoje graczy widzi się nawzajem, ruch i czat; wyjście usuwa postać', async ({ browser }) => {
  test.setTimeout(300_000);
  const a = await player(browser, 'Alicja', 'human', 'warrior'), b = await player(browser, 'Borys', 'elf', 'hunter');
  await expect.poll(async () => !!(await sees(a.page, 'Borys')) && !!(await sees(b.page, 'Alicja')), { timeout: 60_000 }).toBe(true);

  // ruch: B kończy w tym samym miejscu na ekranie A
  const from = await pos(b.page), h = await b.page.evaluate(() => window.__game!.hero());
  await b.page.evaluate(([u, v]) => window.__game!.goTo(u + 90, v + 40), [h.u, h.v]);
  await expect.poll(async () => { const p = await pos(b.page); return Math.hypot(p.u - from.u, p.v - from.v); }, { timeout: 60_000 }).toBeGreaterThan(50);
  await expect.poll(async () => { const p = await pos(b.page), q = await sees(a.page, 'Borys'); return q ? Math.hypot(p.u - q.u, p.v - q.v) : 1e9; }, { timeout: 60_000 }).toBeLessThan(4);

  // czat: zwykły tekst, bez HTML
  await b.page.keyboard.press('Enter');
  await b.page.keyboard.type('hello <img src=x> there');
  await b.page.keyboard.press('Enter');
  await expect(a.page.locator('.clog')).toContainText('Borys: hello <img src=x> there', { timeout: 30_000 });
  expect(await a.page.locator('.clog img').count()).toBe(0);
  await a.page.screenshot({ path: 'test-results/online.png' });

  // portal sklepu: serwer przyjmuje przejście (bez cofania), a z ulicy nie widać gracza we wnętrzu
  await b.page.evaluate(() => { const d = window.__game!.door('shop')!; window.__game!.goTo(d.u, d.v); });
  await expect.poll(() => b.page.evaluate(() => window.__game!.cell().cx), { timeout: 90_000 }).toBeGreaterThanOrEqual(100);
  await expect.poll(() => a.page.evaluate(() => window.__game!.online().players.length), { timeout: 30_000 }).toBe(0);
  expect(await b.page.evaluate(() => window.__game!.cell().cx)).toBeGreaterThanOrEqual(100);

  await b.ctx.close();
  await expect.poll(() => a.page.evaluate(() => window.__game!.online().players.length), { timeout: 30_000 }).toBe(0);
  await expect(a.page.locator('.clog')).toContainText('Borys leaves the world.');
  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.ctx.close();
});

test('wspólny świat: po awarii serwera gra trwa solo i sama wraca', async ({ browser }) => {
  test.setTimeout(240_000);
  const port = 2570, start = () => spawn('node', ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port), GUESTS: 'on', DATA_DIR: ':memory:', ADMIN: 'off', DAGASTUS_AI: 'off' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const ready = (p: ReturnType<typeof start>) => new Promise<void>((ok) => p.stdout!.once('data', () => ok()));
  let srv = start();
  try {
    await ready(srv);
    const a = await player(browser, 'Alicja', 'human', 'warrior', port);
    srv.kill('SIGKILL');
    await expect(a.page.locator('.clog')).toContainText('Connection to the shared world lost', { timeout: 30_000 });
    expect(await a.page.evaluate(() => window.__game!.online().connected)).toBe(false);
    srv = start();
    await ready(srv);
    await expect.poll(() => a.page.evaluate(() => window.__game!.online().connected), { timeout: 60_000 }).toBe(true);
    await a.ctx.close();
  } finally { srv.kill('SIGKILL'); }
});

test('wspólne potwory i party: ten sam potwór u obojga, zaproszenie w oknie, czat party', async ({ browser }) => {
  test.setTimeout(300_000);
  type On = { id: string; shared: boolean; party: { members: unknown[]; exp: string; loot: string } | null };
  const on = (p: Page) => p.evaluate(() => window.__game!.online() as unknown as On);
  const a = await player(browser, 'Alicja', 'human', 'warrior'), b = await player(browser, 'Borys', 'elf', 'hunter');
  await expect.poll(async () => !!(await sees(a.page, 'Borys')) && !!(await sees(b.page, 'Alicja')), { timeout: 60_000 }).toBe(true);
  expect((await on(a.page)).shared).toBe(true);

  // ustawienia przy zakładaniu, zaproszenie, dołączenie
  await a.page.keyboard.press('p');
  await a.page.locator('.partywin label', { hasText: 'Random' }).click();
  await a.page.locator('.partywin button', { hasText: 'Create party' }).click();
  await a.page.locator('.partywin button', { hasText: 'Invite' }).click({ timeout: 30_000 });
  await expect(b.page.locator('.partyask')).toContainText('Alicja invites you', { timeout: 30_000 });
  await expect(b.page.locator('.partyask')).toContainText('Loot: Random');
  await b.page.screenshot({ path: 'test-results/party_invite.png' });
  await b.page.locator('.partyask button', { hasText: 'Join' }).click();
  await expect.poll(async () => (await on(b.page)).party?.members.length, { timeout: 30_000 }).toBe(2);
  expect((await on(b.page)).party).toMatchObject({ exp: 'equal', loot: 'random' });
  await expect(a.page.locator('.partybar')).toContainText('Borys', { timeout: 30_000 });
  await a.page.screenshot({ path: 'test-results/party.png' });

  // te same potwory (numery z serwera) u obojga
  const ids = (p: Page) => p.evaluate(() => window.__game!.mobs().map((m) => m.id));
  await expect.poll(async () => { const x = await ids(a.page), y = new Set(await ids(b.page)); return x.filter((i) => i >= 1000 && y.has(i)).length; }, { timeout: 60_000 }).toBeGreaterThan(0);
  expect((await ids(a.page)).filter((i) => i >= 500 && i < 1000)).toEqual([]);

  // lider zmienia podział, drużyna go widzi; wyjście rozwiązuje
  await a.page.locator('.partywin label', { hasText: 'By contribution' }).first().click();
  await expect.poll(async () => (await on(b.page)).party?.exp, { timeout: 30_000 }).toBe('share');
  await a.page.locator('.partywin button', { hasText: 'Leave party' }).click();
  await expect.poll(async () => (await on(a.page)).party, { timeout: 30_000 }).toBe(null);
  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.ctx.close(); await b.ctx.close();
});
