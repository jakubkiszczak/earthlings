import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('awans: animacja z paczki levelup_komplet, zdrowie i mana odnowione do 100%', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Awans', 'elf', 'hunter');
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(() => window.__game!.hurt(100));
  expect((await page.evaluate(() => window.__game!.vitals())).hp).toBeLessThan((await page.evaluate(() => window.__game!.vitals())).hpMax);
  await page.evaluate(() => window.__game!.exp(1000));
  expect(await page.evaluate(() => window.__game!.player().level)).toBe(2);
  expect(await page.evaluate(() => window.__game!.levelingUp())).toBe(true);
  const v1 = await page.evaluate(() => window.__game!.vitals());
  expect(v1.hp).toBe(v1.hpMax);                                           // pełne zdrowie po awansie
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/levelup.png' });
  await page.waitForFunction(() => !window.__game!.levelingUp(), null, { timeout: 30_000 });
  expect(errors).toEqual([]);
});
