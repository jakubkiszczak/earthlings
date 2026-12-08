import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('kwiaty z donic przy katedrze: F zrywa bukiet, donica pusta, odrost po 20 s', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Ogrodnik');
  await page.evaluate(() => window.__game!.peace(true));
  const ps = await page.evaluate(() => window.__game!.planters());
  expect(ps.length).toBeGreaterThan(3);
  const p = ps[0];
  await page.evaluate(([u, v]) => window.__game!.place(u, v + 30), [p.u, p.v]);
  expect(await page.evaluate(() => window.__game!.interactLabel())).toBe('Pick flowers');
  const f0 = (await page.evaluate(() => window.__game!.mats())).flowers;
  await page.keyboard.press('f');
  expect((await page.evaluate(() => window.__game!.mats())).flowers).toBe(f0 + 1);
  expect((await page.evaluate(() => window.__game!.planters()))[0].empty).toBe(true);
  await page.screenshot({ path: 'test-results/donica.png' });
  // pusta donica – nic do zerwania (F nie dodaje kwiatów)
  expect(await page.evaluate(() => window.__game!.interactLabel())).not.toBe('Pick flowers');
  // czas gry w CI biegnie wolno (mało klatek, krok ≤ 0,1 s) – przesunięcie czasu donic
  await page.evaluate(() => window.__game!.planterTime(16));
  expect((await page.evaluate(() => window.__game!.planters()))[0].empty).toBe(true);
  await page.evaluate(() => window.__game!.planterTime(4));
  expect((await page.evaluate(() => window.__game!.planters()))[0].empty).toBe(false);
  expect(await page.evaluate(() => window.__game!.interactLabel())).toBe('Pick flowers');
  expect(errors).toEqual([]);
});
