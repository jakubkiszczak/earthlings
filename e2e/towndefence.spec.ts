import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('mieszkańcy walczą z potworami, które weszły do miasta', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enterGame(page);
  await page.evaluate(() => { window.__game!.peace(true); window.__game!.warp(0, 1, 1100, 640); });
  await page.waitForFunction(() => !window.__game!.busy() && window.__game!.mobs().filter((m) => m.kind === 'wolf').length > 1, null, { timeout: 60_000 });
  const ids = await page.evaluate(() => window.__game!.mobs().filter((m) => m.kind === 'wolf').slice(0, 2).map((m) => m.id));
  expect(ids).toHaveLength(2);
  await page.evaluate(() => window.__game!.warp(1, 1, 330, 640));
  await page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });
  const gorm = () => page.evaluate(() => window.__game!.folk().find((f) => f.name === 'Gorm the Woodcutter')!);
  const a = await gorm();
  await page.evaluate((id) => window.__game!.moveMob(id, 300, 640), ids[0]);
  // Gorm rusza z toporem, Walle rzuca włóczniami z muru
  await expect.poll(async () => { const b = await gorm(); return Math.hypot(b.u - a.u, b.v - a.v); }, { timeout: 60_000 }).toBeGreaterThan(20);
  await page.screenshot({ path: 'test-results/obrona-miasta.png' });
  await expect.poll(() => page.evaluate((id) => window.__game!.mobState(id), ids[0]), { timeout: 90_000 }).toBe('dead');
  // po walce wraca na swoje miejsce
  await expect.poll(async () => { const b = await gorm(); return Math.hypot(b.u - a.u, b.v - a.v); }, { timeout: 90_000 }).toBeLessThan(5);
  expect(errors).toEqual([]);
});
