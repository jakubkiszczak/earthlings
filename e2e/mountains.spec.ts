import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

// góry, na które da się wejść: pochylniami z podnóża na szczyt (Southfields – 2 poziomy) i widok ze szczytu Highlands
test('wejście na górę: z podnóża pochylniami na szczyt', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Climber');
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(() => window.__game!.warp(1, 2, 890, 110));
  await page.waitForFunction(() => window.__game!.cell().name === 'Southfields' && !window.__game!.busy());
  expect((await page.evaluate(() => window.__game!.hero())).h).toBe(48);
  expect(await page.evaluate(() => window.__game!.goTo(960, 400))).toBe(true);
  await page.waitForFunction(() => window.__game!.hero().h === 96, null, { timeout: 60_000 });
  await page.screenshot({ path: 'test-results/gora_mala.png' });
  // najwyższa góra: szczyt 8 poziomów nad ziemią
  await page.evaluate(() => window.__game!.warp(2, 2, 650, 660));
  await page.waitForFunction(() => window.__game!.cell().name === 'Highlands' && !window.__game!.busy());
  expect((await page.evaluate(() => window.__game!.hero())).h).toBe(240);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/gora_szczyt.png' });
  expect(errors).toEqual([]);
});
