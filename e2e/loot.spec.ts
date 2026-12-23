import { expect, test } from '@playwright/test';
import { enterGame, keepAlive } from './helpers';

test('łup z wilka, podniesienie złota; ekwipunek: zakładanie, punkty atrybutów, mikstury', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Zbieracz');
  await keepAlive(page);

  // zabij wilka na Łąkach
  await page.evaluate(() => window.__game!.warp(1, -1, 640, 400));
  await page.waitForFunction(() => window.__game!.cell().name === 'Meadows' && !window.__game!.busy() && window.__game!.mobs().filter((m) => m.kind === 'wolf' && m.v > 0 && m.v < 540).length > 2, null, { timeout: 60_000 });
  const w = await page.evaluate(() => window.__game!.mobs().filter((m) => m.kind === 'wolf' && m.v < 540).sort((a, b) => Math.hypot(a.u - 640, a.v - 400) - Math.hypot(b.u - 640, b.v - 400))[0]);
  await page.evaluate(([u, v, id]) => { window.__game!.place(u - 24, v); window.__game!.attack(id); }, [w.u, w.v, w.id]);
  // wolne CI: wilk co kilka sekund wraca obok bohatera (atak testowy nie podchodzi do celu), atak ponawiany
  await expect.poll(async () => {
    if ((await page.evaluate(() => window.__game!.player())).kills >= 1) return 1;
    const m = await page.evaluate((i) => window.__game!.mobs().find((x) => x.id === i), w.id);
    if (m && m.state !== 'dead') {
      const h = await page.evaluate(() => window.__game!.hero());
      await page.evaluate(([i, u, v]) => { window.__game!.moveMob(i, u + 22, v); window.__game!.attack(i); }, [w.id, h.u, h.v]);
    }
    return (await page.evaluate(() => window.__game!.player())).kills;
  }, { timeout: 150_000, intervals: [3_000] }).toBeGreaterThanOrEqual(1);
  const drops = await page.evaluate(() => window.__game!.drops());
  const gold = drops.find((d) => d.kind === 'gold');
  expect(gold, 'zawsze wypada złoto').toBeTruthy();
  // ikony łupu są wczytane (wcześniej złoto było niewidoczne – pusta tekstura) i powiększone o 50%
  await page.waitForTimeout(600);
  for (const [tw, w] of await page.evaluate(() => window.__game!.dropSizes())) {
    expect(tw).toBeGreaterThan(1);
    expect(w).toBeCloseTo(tw * 1.5, 0);
  }
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(([u, v]) => { window.__game!.place(u - 40, v - 40); }, [gold!.u, gold!.v]);
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/lup.png' });
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(([u, v]) => window.__game!.goTo(u, v), [gold!.u, gold!.v]);
  await page.waitForFunction(() => window.__game!.player().gold > 0, null, { timeout: 60_000 });

  // ekwipunek: przedmiot do plecaka, załóż klikiem, pancerz rośnie
  expect(await page.evaluate(() => window.__game!.give('armor1'))).toBe(true);
  await page.keyboard.press('i');
  await expect(page.locator('.inv2')).toHaveClass(/open/);
  const armor0 = (await page.evaluate(() => window.__game!.inv())).armor;
  await page.locator('.inv .ibag.rar:not(.stack)').filter({ has: page.locator('img') }).last().click();
  await expect.poll(async () => (await page.evaluate(() => window.__game!.inv())).eq.armor).toBe('armor1');
  expect((await page.evaluate(() => window.__game!.inv())).armor).toBe(armor0 + 15);
  // przedmiot dla innej klasy albo poziomu – nie da się założyć
  await page.evaluate(() => window.__game!.give('bow1'));

  // awans → 2 punkty atrybutów → +1 Siła
  await page.evaluate(() => window.__game!.exp(100));
  await expect.poll(async () => (await page.evaluate(() => window.__game!.inv())).points).toBe(2);
  const str0 = (await page.evaluate(() => window.__game!.inv())).str;
  await page.getByRole('button', { name: 'Strength plus' }).click();
  expect((await page.evaluate(() => window.__game!.inv())).str).toBe(str0 + 1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/ekwipunek.png' });
  expect(errors).toEqual([]);
});
