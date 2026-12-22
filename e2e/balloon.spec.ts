import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

type Ball = { setup: boolean; state: string | null; k: number; g: [number, number] | null; flying: boolean; bombCd: number };
type G = { craft(a: string, b?: string): Ball };
const ball = (p: Page, b?: string) => p.evaluate((y) => (window.__game as unknown as G).craft('balloon', y), b);
const until = (p: Page, st: string) => p.waitForFunction((s) => (window.__game as unknown as G).craft('balloon').state === s, st, { timeout: 60_000 });

test('balon bojowy: pompowanie za miastem, start, lot, bomba, lądowanie', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Aeronauta');
  await page.evaluate(() => { window.__game!.peace(true); window.__game!.give('balloon2'); });
  await ball(page, 'click');
  expect((await ball(page)).setup).toBe(false);                      // w mieście nie wolno
  await page.evaluate(() => window.__game!.warp(0, 1, 900, 640));
  await page.waitForFunction(() => window.__game!.cell().cx === 0 && !window.__game!.busy(), null, { timeout: 60_000 });
  for (const [u, v] of [[320, 632], [296, 608], [872, 608], [900, 640]]) {
    await page.evaluate(([a, b]) => window.__game!.place(a, b), [u, v]);
    await ball(page, 'click');
    if ((await ball(page)).setup) break;
  }
  expect((await ball(page)).setup).toBe(true);
  await ball(page, 'ready');
  await until(page, 'ground');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/balloon_ground.png' });
  await page.keyboard.press('f');
  await until(page, 'fly');
  const g0 = (await ball(page)).g!;
  await page.keyboard.down('d');
  await page.waitForFunction(([a, b]) => { const g = (window.__game as unknown as G).craft('balloon').g!; return Math.hypot(g[0] - a, g[1] - b) > 260; }, g0, { timeout: 90_000 });
  await page.screenshot({ path: 'test-results/balloon_fly.png' });
  await page.keyboard.up('d');
  await page.waitForFunction(() => (window.__game as unknown as G).craft('balloon').bombCd <= 0, null, { timeout: 40_000 });
  await ball(page, 'bomb');
  expect((await ball(page)).bombCd).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/balloon_bomb.png' });
  // lądowanie: tam, gdzie jest równo (powrót w stronę startu, próba co chwilę)
  await page.keyboard.down('a');
  for (let i = 0; i < 80 && (await ball(page)).state === 'fly'; i++) { await ball(page, 'land'); await page.waitForTimeout(400); }
  await page.keyboard.up('a');
  await until(page, 'ground');
  expect((await ball(page)).flying).toBe(false);
  await page.screenshot({ path: 'test-results/balloon_landed.png' });
  await ball(page, 'click');
  expect((await ball(page)).state).toBeNull();
  expect(errors).toEqual([]);
});
