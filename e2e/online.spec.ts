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
  const port = 2570, start = () => spawn('node', ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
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
