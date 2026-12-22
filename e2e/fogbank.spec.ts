import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

type G = { craft(cmd: string, a?: unknown): unknown };
const ready = (page: import('@playwright/test').Page) => page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });
const boat = (page: import('@playwright/test').Page) => page.evaluate(() => (window.__game as unknown as G).craft('boat') as { state: string });

test('mgła na końcu morza: wpław nie da się przepłynąć, łodzią – na Open Sea i z powrotem', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Zeglarz');
  await page.evaluate(() => window.__game!.peace(true));
  const end = await page.evaluate(async () => (await (await fetch('./generated/world/world.json')).json()).seaEnd - 4 * 1280 as number);
  // Riverbank nie kończy się już mgłą: za nią druga komórka otwartego morza
  await page.evaluate(() => window.__game!.warp(1, 4, 640, 300));
  await ready(page);
  expect(await page.evaluate(() => window.__game!.cell().name)).toBe('Coastal Waters');
  await page.evaluate((v) => window.__game!.place(640, v), end - 30);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__game!.cell().name)).toBe('Coastal Waters');
  await page.evaluate((v) => window.__game!.place(640, v), end - 200);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/mgla.png' });
  // łódź: rozwinięcie, wsiadanie, w mgłę → Open Sea
  await page.evaluate(() => window.__game!.give('rowboat2'));
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('boatClick'))).toBe(true);
  await page.evaluate(() => (window.__game as unknown as G).craft('boatTime', 9.9));
  await page.waitForFunction(() => ((window.__game as unknown as G).craft('boat') as { state: string }).state === 'moored', null, { timeout: 10_000 });
  await page.evaluate(() => (window.__game as unknown as G).craft('boatHold', 'board'));
  await page.waitForFunction(() => ((window.__game as unknown as G).craft('boat') as { state: string }).state === 'on', null, { timeout: 10_000 });
  await page.evaluate((v) => window.__game!.place(640, v), end - 40);
  await page.waitForFunction(() => window.__game!.cell().name === 'Open Sea' && !window.__game!.busy(), null, { timeout: 60_000 });
  expect((await boat(page)).state).toBe('on');
  await page.screenshot({ path: 'test-results/opensea.png' });
  await page.evaluate(() => window.__game!.place(640, 30));
  await page.waitForFunction(() => window.__game!.cell().name === 'Coastal Waters' && !window.__game!.busy(), null, { timeout: 60_000 });
  expect((await boat(page)).state).toBe('on');
  expect(errors).toEqual([]);
});
