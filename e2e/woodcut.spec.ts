import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('siekiera ze sklepu, ścinanie drzewa (pasek, przewrócenie, pieniek), drewno; morze – pływanie', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Drwal');
  // bez siekiery – komunikat
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(() => window.__game!.warp(-1, 1, 640, 640));
  await page.waitForFunction(() => window.__game!.cell().name === 'Forest' && !window.__game!.busy(), null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.__game!.chopNearest())).toBe(true);
  await expect(page.locator('.floats')).toContainText('You need an axe');
  // z siekierą: rąbanie 10 s czasu gry, drzewo leży, wypada drewno
  expect(await page.evaluate(() => window.__game!.give('axe'))).toBe(true);
  expect(await page.evaluate(() => window.__game!.chopNearest())).toBe(true);
  await page.waitForFunction(() => (window.__game!.chopState() as { p: number }).p > 0.05, null, { timeout: 60_000 });
  await page.screenshot({ path: 'test-results/scinanie.png' });
  await page.waitForFunction(() => window.__game!.trees() === 1, null, { timeout: 150_000 });
  const wood = await page.evaluate(() => window.__game!.drops().find((d) => d.item === 'wood'));
  // kłody leżą na przechodnim polu obok pnia; te pod nogami bohatera podnoszą się od razu
  expect(!!wood || await page.evaluate(() => window.__game!.mats().wood >= 1), 'z drzewa wypada drewno').toBe(true);
  if (wood) await page.evaluate(([u, v]) => window.__game!.place(u, v), [wood.u, wood.v]);
  await page.waitForFunction(() => window.__game!.mats().wood >= 1, null, { timeout: 30_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/pieniek.png' });

  // morze na południu: bohater wchodzi do wody i pływa
  await page.evaluate(() => window.__game!.warp(1, 3, 300, 1100));   // (640, 1100) – statek-widmo
  await page.waitForFunction(() => window.__game!.cell().cy === 3 && !window.__game!.busy(), null, { timeout: 60_000 });
  await page.waitForFunction(() => window.__game!.swimming(), null, { timeout: 20_000 });
  // w wodzie: bez ataków i umiejętności
  await page.evaluate(() => window.__game!.skill(0));
  await expect(page.locator('.floats')).toContainText("You can't fight while swimming");
  await page.screenshot({ path: 'test-results/morze.png' });
  expect(errors).toEqual([]);
});
