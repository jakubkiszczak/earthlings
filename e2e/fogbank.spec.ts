import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

type G = { craft(cmd: string, a?: unknown): unknown };
const ready = (page: import('@playwright/test').Page) => page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });
const boat = (page: import('@playwright/test').Page) => page.evaluate(() => (window.__game as unknown as G).craft('boat') as { state: string });

test('bariera mgły: bez łodzi nie da się przejść, łodzią portal do Fog Bank i z powrotem', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Zeglarz');
  await page.evaluate(() => window.__game!.peace(true));
  // Riverbank przy barierze: wpłynięcie w portal wpław – zostajemy w Riverbank
  await page.evaluate(() => window.__game!.warp(1, 2, 640, 1180));
  await ready(page);
  await page.evaluate(() => window.__game!.place(640, 1240));
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__game!.cell().name)).toBe('Riverbank');
  // łódź: rozwinięcie, wsiadanie, portal → Fog Bank
  await page.evaluate(() => { window.__game!.place(640, 1180); window.__game!.give('rowboat2'); });
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('boatClick'))).toBe(true);
  await page.evaluate(() => (window.__game as unknown as G).craft('boatTime', 9.9));
  await page.waitForFunction(() => ((window.__game as unknown as G).craft('boat') as { state: string }).state === 'moored', null, { timeout: 10_000 });
  await page.evaluate(() => (window.__game as unknown as G).craft('boatHold', 'board'));
  await page.waitForFunction(() => ((window.__game as unknown as G).craft('boat') as { state: string }).state === 'on', null, { timeout: 10_000 });
  await page.evaluate(() => window.__game!.place(640, 1225));
  await page.waitForFunction(() => window.__game!.cell().name === 'Fog Bank' && !window.__game!.busy(), null, { timeout: 60_000 });
  expect((await boat(page)).state).toBe('on');
  await page.screenshot({ path: 'test-results/fogbank.png' });
  // z Fog Bank nie wypływa się przez krawędź – tylko portalem z powrotem
  await page.evaluate(() => window.__game!.place(640, 40));
  await page.waitForFunction(() => window.__game!.cell().name === 'Riverbank' && !window.__game!.busy(), null, { timeout: 60_000 });
  expect((await boat(page)).state).toBe('on');
  expect(errors).toEqual([]);
});
