import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('miasto: ławki, Mitrandus leczy, strażnicy patrolują', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Ławnik');
  await page.evaluate(() => window.__game!.peace(true));

  // Mitrandus: rozmowa przywraca całe HP i manę
  await page.evaluate(() => window.__game!.hurt(120));
  const hurt = await page.evaluate(() => window.__game!.vitals());
  expect(hurt.hp).toBeLessThan(hurt.hpMax);
  await page.evaluate(() => window.__game!.talkTo('Mitrandus'));
  const healed = await page.evaluate(() => window.__game!.vitals());
  expect(healed.hp).toBe(healed.hpMax);
  expect(healed.mana).toBe(healed.manaMax);

  // patrol: dwaj strażnicy w mieście chodzą
  const g0 = await page.evaluate(() => window.__game!.guards().slice(8));
  expect(g0.length).toBe(2);
  await page.waitForFunction((g0) => window.__game!.guards().slice(8).some((g, i) => Math.hypot(g.u - g0[i].u, g.v - g0[i].v) > 10), g0, { timeout: 30_000 });

  // ławka: podejście i siad na siedzisku; wstanie (X) obok ławki
  const benches = await page.evaluate(() => window.__game!.benches());
  expect(benches.length).toBe(7);
  await page.evaluate(() => window.__game!.useBench(0));
  await page.waitForFunction(() => window.__game!.onBench(), null, { timeout: 30_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/lawka.png' });
  await page.keyboard.press('x');
  expect(await page.evaluate(() => window.__game!.sitting())).toBe(false);
  const h = await page.evaluate(() => window.__game!.hero());
  expect(Math.hypot(h.u - benches[0].u, h.v - benches[0].v)).toBeGreaterThan(12);
  expect(errors).toEqual([]);
});
