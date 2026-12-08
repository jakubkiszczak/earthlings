import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('awans: animacja z paczki levelup_komplet, zdrowie +5% bieżącego (bez pełnego leczenia)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Awans', 'elf', 'hunter');
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(() => window.__game!.hurt(100));
  const v0 = await page.evaluate(() => window.__game!.vitals());
  await page.evaluate(() => window.__game!.exp(1000));
  expect(await page.evaluate(() => window.__game!.player().level)).toBe(2);
  expect(await page.evaluate(() => window.__game!.levelingUp())).toBe(true);
  const v1 = await page.evaluate(() => window.__game!.vitals());
  expect(v1.hp).toBeLessThan(v1.hpMax);                                   // nie leczy do pełna
  expect(v1.hp).toBeGreaterThanOrEqual(Math.round(v0.hp * 1.05) - 1);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/levelup.png' });
  await page.waitForFunction(() => !window.__game!.levelingUp(), null, { timeout: 30_000 });
  expect(errors).toEqual([]);
});
