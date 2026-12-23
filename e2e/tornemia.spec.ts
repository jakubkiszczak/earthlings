import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

const craft = (page: Page, c: string, a?: unknown) => page.evaluate(([k, x]) => (window.__game as unknown as { craft(c: string, a: unknown): unknown }).craft(k as string, x), [c, a]);
const cell = (page: Page) => page.evaluate(() => window.__game!.cell().name);
const ready = (page: Page, name: string) => page.waitForFunction((n) => window.__game!.cell().name === n && !window.__game!.busy(), name, { timeout: 60_000 });
function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

test('zwój Tornemii przenosi do stolicy; mapa miasta; Loftus wyjmuje duszę za 10 000 i odsyła do Stilden', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page);
  await enterGame(page, 'Stoliczny');
  await page.evaluate(() => { const g = window.__game!; g.peace(true); g.give('helm2+soul_wolf'); });
  await craft(page, 'tornemiaScroll', 'give');
  expect(await craft(page, 'tornemiaScroll', 'read')).toBe(1);
  await craft(page, 'townScroll', 'time');
  await ready(page, 'Tornemia');
  expect(await craft(page, 'tornemiaScroll')).toBe(0);
  expect(await craft(page, 'city')).toEqual({ on: true, crossbows: 16, guards: 14, area: 'tornemia' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/tornemia_plac.png' });
  await page.evaluate(() => window.__game!.quests('reveal', [54400, 1920], 2000));
  await page.keyboard.press('m');
  await expect(page.locator('.map.open .wmpoi[data-name="Royal Palace"]')).toHaveCount(1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tornemia_mapa.png' });
  await page.keyboard.press('m');
  // Loftus przy moście pałacu
  await page.evaluate(async () => { const g = window.__game! as unknown as { warp(a: number, b: number, u: number, v: number): Promise<void>; setGold(n: number): void }; await g.warp(42, 1, 787, 1290); g.setGold(12_000); });
  await ready(page, 'Tornemia');
  await page.waitForTimeout(500);
  await page.keyboard.press('f');
  const win = page.locator('.loftus');
  await expect(win).toBeVisible();
  await expect(win).toContainText('Wolf Soul');
  await page.screenshot({ path: 'test-results/tornemia_loftus.png' });
  await win.getByRole('button', { name: 'Remove' }).click();
  const ask = page.locator('.qtydlg.confirm');
  await expect(ask).toContainText('Remove the Wolf Soul from the');
  await ask.getByRole('button', { name: 'Yes' }).click();
  await expect(win).toContainText('None of your items holds a soul');
  await expect(win).toContainText('2,000');
  const inv = await page.evaluate(() => window.__game!.inv());
  expect(inv.bag).toContain('helm2');
  expect((inv as unknown as { mats: Record<string, number> }).mats.soul_wolf).toBe(1);
  await win.getByRole('button', { name: 'Send me to Stilden' }).click();
  await ready(page, 'Stilden');
  expect(errors).toEqual([]);
});

test('sklep z bronią, alchemik i karczma „Swan” z piętrem', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page);
  await enterGame(page, 'Kupiec');
  await page.evaluate(() => { const g = window.__game! as unknown as { peace(b: boolean): void; setGold(n: number): void }; g.peace(true); g.setGold(5000); });
  const go = async (cx: number, cy: number, u: number, v: number, off: [number, number], name: string) => {
    await page.evaluate(([a, b, x, y]) => (window.__game as unknown as { warp(a: number, b: number, u: number, v: number): Promise<void> }).warp(a, b, x, y), [cx, cy, u + off[0], v + off[1]]);
    await ready(page, 'Tornemia');
    await page.evaluate(([x, y]) => window.__game!.goTo(x, y), [u, v]);
    await page.waitForFunction(() => window.__game!.cell().name !== 'Tornemia' && !window.__game!.busy(), null, { timeout: 60_000 });
    expect(await cell(page)).toBe(name);
    await page.waitForTimeout(500);
  };
  await go(43, 1, 166.4, 342.4, [6, 40], 'The Crossed Blades');
  await page.evaluate(() => window.__game!.talkToMerchant());
  await page.waitForFunction(() => window.__game!.shopOpen(), null, { timeout: 30_000 });
  await expect(page.locator('.shop')).toContainText('Hadrian');
  await page.screenshot({ path: 'test-results/tornemia_bron.png' });
  await page.keyboard.press('Escape');
  await go(43, 1, 201.6, 828.8, [40, 6], 'The Green Alembic');
  await page.evaluate(() => window.__game!.talkToMerchant());
  await page.waitForFunction(() => window.__game!.shopOpen(), null, { timeout: 30_000 });
  await expect(page.locator('.shop')).toContainText('Scroll of Tornemia');
  await page.keyboard.press('Escape');
  await go(42, 2, 297.6, 326.4, [40, 6], 'The Gilded Swan');
  await page.screenshot({ path: 'test-results/tornemia_karczma.png' });
  expect(errors).toEqual([]);
});
