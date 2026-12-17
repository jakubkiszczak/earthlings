import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

// mosty nad strumieniem (2× szerszy, pomosty 2× dłuższe): da się przejść z brzegu na brzeg
test('przejście przez mosty nad strumieniem', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Wedrowiec');
  await page.evaluate(() => window.__game!.peace(true));
  // (komórka, u mostu w komórce, v środka strumienia przy moście)
  for (const [cx, u, v] of [[-1, 700, 723], [1, 640, 750]] as const) {
    await page.evaluate(([cx, u, v]) => window.__game!.warp(cx, -1, u, v + 120), [cx, u, v]);
    await page.waitForFunction((c) => window.__game!.cell().cx === c && !window.__game!.busy(), cx, { timeout: 60_000 });
    expect(await page.evaluate(([u, v]) => window.__game!.goTo(u, v - 120), [u, v])).toBe(true);
    await page.waitForFunction((v) => window.__game!.hero().v < v - 100, v, { timeout: 90_000 });
    expect(await page.evaluate(() => window.__game!.swimming())).toBe(false);
  }
  expect(errors).toEqual([]);
});
