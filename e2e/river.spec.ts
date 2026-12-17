import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

// strumień: wskoczenie z brzegu, pływanie i przepłynięcie pod mostem (pomost to druga warstwa chodzenia)
test('strumień: wskoczenie z brzegu, pływanie pod mostem', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Plywak');
  await page.evaluate(() => window.__game!.peace(true));
  // kładka w komórce -1,-1: u = 700, środek strumienia v ≈ 633; start na brzegu (h 48) tuż nad korytem
  await page.evaluate(() => window.__game!.warp(-1, -1, 560, 524));
  await page.waitForFunction(() => window.__game!.cell().cx === -1 && !window.__game!.busy(), null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.__game!.swimming())).toBe(false);
  // z brzegu w dół (+v: S + A) – wskoczenie do wody (brzeg to niskie urwisko)
  await page.keyboard.down('s'); await page.keyboard.down('a');
  await page.waitForFunction(() => window.__game!.swimming(), null, { timeout: 30_000 });
  await page.keyboard.up('s'); await page.keyboard.up('a');
  // wzdłuż strumienia (+u: S + D) pod mostem
  const v0 = (await page.evaluate(() => window.__game!.hero())).v;
  await page.evaluate((v) => window.__game!.place(640, Math.max(v, 625)), v0);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__game!.swimming())).toBe(true);
  await page.keyboard.down('s'); await page.keyboard.down('d');
  await page.waitForFunction(() => window.__game!.hero().u > 700, null, { timeout: 30_000 });
  const under = await page.evaluate(() => window.__game!.hero());
  expect(under.upper).toBe(false);
  expect(await page.evaluate(() => window.__game!.swimming())).toBe(true);
  await page.screenshot({ path: 'test-results/pod_mostem.png' });
  await page.waitForFunction(() => window.__game!.hero().u > 730, null, { timeout: 30_000 });
  await page.keyboard.up('s'); await page.keyboard.up('d');
  expect(await page.evaluate(() => window.__game!.swimming())).toBe(true);
  expect(errors).toEqual([]);
});
