import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('łowienie ryb wędką nad morzem (6 s), jedzenie ryby, straganiarka na targu', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Rybak');
  await page.evaluate(() => window.__game!.peace(true));
  // straganiarka na placu: handel jedzeniem i kwiatami
  expect((await page.evaluate(() => window.__game!.folk())).map((f) => f.name)).toContain('Amara');
  const am = (await page.evaluate(() => window.__game!.folk())).find((f) => f.name === 'Amara')!;
  await page.evaluate(([u, v]) => window.__game!.place(u + 40, v), [am.u, am.v]);
  await page.evaluate(() => window.__game!.talkTo('Amara'));
  await expect(page.locator('.shop')).toContainText('Amara the Grocer');
  await expect(page.locator('.shop')).toContainText('Potato');
  await page.locator('.shop .sclose').click();
  // łowisko w morzu: bohater na plaży, kawałek od łowiska
  const spots = await page.evaluate(() => window.__game!.fishSpots());
  expect(spots.length).toBeGreaterThan(5);
  const sea = spots.filter((s) => s.v > 2560).sort((a, b) => a.u - b.u)[1];
  const cx = Math.floor(sea.u / 1280), cy = Math.floor(sea.v / 1280);
  await page.evaluate(([cx, cy, u, v]) => window.__game!.warp(cx, cy, u, v), [cx, cy, sea.u - cx * 1280, sea.v - 85 - cy * 1280]);
  await page.waitForFunction((c) => window.__game!.cell().cy === c && !window.__game!.busy(), cy, { timeout: 60_000 });
  // bez wędki – komunikat
  expect(await page.evaluate(() => window.__game!.fishNear())).toContain('needs a fishing rod');
  await expect(page.locator('.floats')).toContainText('You need a fishing rod');
  expect(await page.evaluate(() => window.__game!.give('rod'))).toBe(true);
  expect(await page.evaluate(() => window.__game!.fishNear())).toBe('Fish');
  await page.waitForFunction(() => window.__game!.fishState().frame.includes('_fish'), null, { timeout: 10_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/lowienie.png' });
  await page.waitForFunction(() => !window.__game!.fishState().active, null, { timeout: 40_000 });
  // ryba: +20 HP, +3 Siły i Witalności
  await page.evaluate(() => window.__game!.addMat('fish'));
  const a0 = await page.evaluate(() => window.__game!.attrs());
  await page.evaluate(() => window.__game!.eat('fish'));
  const a1 = await page.evaluate(() => window.__game!.attrs());
  expect(a1.str - a0.str).toBe(3);
  expect(a1.vit - a0.vit).toBe(3);
  expect(errors).toEqual([]);
});
