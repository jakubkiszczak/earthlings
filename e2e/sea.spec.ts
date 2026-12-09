import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

// Morze: wysepki (ląd do wejścia, bez potworów), skały (blokują pływanie), ryby (skoki, płetwy, grzbiety)
test('morze: wysepka do wejścia, ryby pokazują się i znikają', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page);
  await page.evaluate(() => window.__game!.peace(true));
  const islands = await page.evaluate(async () => (await (await fetch('./generated/world/world.json')).json()).seaIslands as [number, number, number][]);
  expect(islands.length).toBeGreaterThan(3);
  // najbliższa wysepka komórki 1,2: bohater stoi na lądzie (nie pływa)
  const C = 1280;
  const isl = islands.find(([u, v]) => Math.floor(u / C) === 1 && Math.floor(v / C) === 2) ?? islands[0];
  const [cx, cy] = [Math.floor(isl[0] / C), Math.floor(isl[1] / C)];
  await page.evaluate(([cx, cy, u, v]) => window.__game!.warp(cx, cy, u, v), [cx, cy, isl[0] - cx * C, isl[1] - cy * C]);
  await page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__game!.swimming())).toBe(false);
  // bez potworów na wysepce
  const mobs = await page.evaluate(() => window.__game!.mobs());
  for (const m of mobs) expect(Math.hypot(m.u - isl[0], m.v - isl[1])).toBeGreaterThan(isl[2] * 0.9);
  // ryby: każdy rodzaj daje się wywołać, po chwili znika
  for (const k of ['jump', 'bigjump', 'fin', 'shark', 'back']) {
    await page.evaluate((k) => window.__game!.seaLife(k), k);
  }
  expect(await page.evaluate(() => window.__game!.seaLife())).toBeGreaterThan(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/sea.png' });
  await page.waitForTimeout(8000);
  expect(await page.evaluate(() => window.__game!.seaLife())).toBeLessThanOrEqual(4);
  expect(errors).toEqual([]);
});
