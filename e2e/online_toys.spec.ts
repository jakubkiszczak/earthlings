import { expect, test, type Browser, type Page } from '@playwright/test';
import { enterGame } from './helpers';

// Balon i wyrwane drzewo na ekranie drugiego gracza (zrzuty do obejrzenia).
type G = { craft(a: string, b?: string): Record<string, unknown>; chopNearest(): boolean };
const craft = (p: Page, a: string, b?: string) => p.evaluate(([x, y]) => (window.__game as unknown as G).craft(x!, y), [a, b]);

async function player(browser: Browser, name: string, race: 'human' | 'halfgiant', cls: string) {
  const page = await (await browser.newContext()).newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { if (!location.search) history.replaceState(null, '', '?server=2568'); });
  await enterGame(page, name, race, cls);
  await expect.poll(() => page.evaluate(() => window.__game!.online().connected), { timeout: 30_000 }).toBe(true);
  await page.evaluate(() => window.__game!.peace(true));
  // serwer cofa zbyt długie skoki (balance.online: maxSpeed × lag) – za miasto w krótkich odcinkach, z przerwami
  const u0 = await page.evaluate(() => window.__game!.hero().u);
  for (let g = 1280 + u0 - 400; ; g = Math.max(900, g - 400)) {
    await page.waitForTimeout(3_500);
    await page.evaluate(([cx, u]) => window.__game!.warp(cx!, 1, u!, 640), [Math.floor(g / 1280), g % 1280]);
    await page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });
    if (g <= 900) break;
  }
  await page.waitForTimeout(3_500);
  expect(await page.evaluate(() => window.__game!.cell().cx)).toBe(0);
  return { page, errors };
}

test('drugi gracz widzi balon w locie i drzewo nad głową półolbrzyma', async ({ browser }) => {
  test.setTimeout(400_000);
  const a = await player(browser, 'Widz', 'human', 'warrior'), b = await player(browser, 'Olbrzym', 'halfgiant', 'halfgiant');
  const near = async (d: number) => {
    const h = await b.page.evaluate(() => window.__game!.hero());
    await a.page.evaluate(([u, v]) => window.__game!.place(u, v), [h.u + d, h.v + d]);
    await expect.poll(() => a.page.evaluate(() => window.__game!.online().players.some((p) => p.name === 'Olbrzym' && p.shown)), { timeout: 60_000 }).toBe(true);
    await a.page.mouse.move(640, 400);
    for (let i = 0; i < 4; i++) { await a.page.mouse.wheel(0, 400); await a.page.waitForTimeout(150); }   // widok oddalony
    await a.page.waitForTimeout(1500);
  };
  expect(await b.page.evaluate(() => (window.__game as unknown as G).chopNearest())).toBe(true);
  await expect.poll(async () => (await craft(b.page, 'uproot')).held, { timeout: 60_000 }).toBe(true);
  await b.page.evaluate(() => window.__game!.place(872, 608));           // na otwarte miejsce, z drzewem nad głową
  await near(50);
  await a.page.screenshot({ path: 'test-results/online_tree.png' });
  await b.page.keyboard.press('f');                                    // odkłada drzewo
  await expect.poll(async () => (await craft(b.page, 'uproot')).held, { timeout: 20_000 }).toBe(false);

  // drugi gracz widzi jeźdźca na koniu
  await a.page.evaluate(() => { window.__game!.exp(3_000_000); window.__game!.mount('toggle'); });
  await expect.poll(() => b.page.evaluate(() => window.__game!.online().players.find((p) => p.name === 'Widz')?.frame ?? ''), { timeout: 30_000 }).toContain('~');
  await b.page.waitForTimeout(500);
  await b.page.screenshot({ path: 'test-results/online_mount.png' });
  await a.page.evaluate(() => window.__game!.mount('toggle'));

  await b.page.evaluate(() => window.__game!.give('balloon2'));
  for (const [u, v] of [[872, 608], [900, 640], [840, 640]]) {
    await b.page.evaluate(([x, y]) => window.__game!.place(x, y), [u, v]);
    await craft(b.page, 'balloon', 'click');
    if ((await craft(b.page, 'balloon')).setup) break;
    await b.page.waitForTimeout(2_000);
  }
  await craft(b.page, 'balloon', 'ready');
  await expect.poll(async () => (await craft(b.page, 'balloon')).state, { timeout: 60_000 }).toBe('ground');
  await near(-110);
  await a.page.screenshot({ path: 'test-results/online_balloon_ground.png' });
  await craft(b.page, 'balloon', 'up');
  await expect.poll(async () => (await craft(b.page, 'balloon')).state, { timeout: 60_000 }).toBe('fly');
  await a.page.waitForTimeout(2500);
  await a.page.screenshot({ path: 'test-results/online_balloon_fly.png' });
  expect([...a.errors, ...b.errors]).toEqual([]);
  // wspólny serwer testów: gracze nie mogą zostać w świecie dla następnego pliku
  await a.page.context().close(); await b.page.context().close();
});
