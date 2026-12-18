import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

const cell = (page: Page) => page.evaluate(() => window.__game!.cell().name);
const idle = (page: Page) => page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 30_000 });
/** dojście do portalu (lokalnie w komórce) i czekanie na nowe miejsce */
async function through(page: Page, from: [number, number], to: [number, number], name: string) {
  await page.evaluate(([u, v]) => window.__game!.place(u, v), from);
  await page.waitForTimeout(300);
  await page.evaluate(([u, v]) => window.__game!.goTo(u, v), to);
  await expect.poll(() => cell(page), { timeout: 30_000 }).toBe(name);
  await idle(page);
}

test('katakumby: wejście z cmentarza, dwa poziomy, 3 wampiry, powrót', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page);
  await page.evaluate(() => { window.__game!.peace(true); return window.__game!.warp(-1, 3, 300, 166); });
  await through(page, [300, 166], [254, 146], 'Sunken Crypt');
  expect(await page.evaluate(() => window.__game!.mobs().map((m) => m.kind))).toEqual(expect.arrayContaining(['wraith', 'bat']));
  await through(page, [1040, 1130], [1040, 1196], 'Sunken Halls');
  expect(await page.evaluate(() => window.__game!.mobs().filter((m) => m.kind === 'vampire').length)).toBe(3);
  await page.screenshot({ path: 'test-results/katakumby.png' });
  await through(page, [150, 170], [96, 144], 'Sunken Crypt');
  await through(page, [150, 180], [96, 144], 'Graveyard');
  expect(errors).toEqual([]);
});

test('jaskinia: wejście pod Stormhornem, trzy poziomy, skrzynia raz na postać', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page);
  await page.evaluate(() => { window.__game!.peace(true); return window.__game!.warp(3, 0, 672, 1250); });
  await through(page, [672, 1250], [672, 1212], 'Ironroot Cave');
  await through(page, [1008, 1130], [1008, 1196], 'The Chasm');
  await page.evaluate(() => window.__game!.place(1200, 880));
  await expect.poll(() => page.evaluate(() => window.__game!.interactLabel())).toBe('Open the chest');
  await page.keyboard.press('f');
  await expect.poll(() => page.evaluate(() => window.__game!.gold())).toBeGreaterThanOrEqual(600);
  expect(await page.evaluate(() => window.__game!.interactLabel())).toBe('The chest is empty');
  await through(page, [125, 1040], [51, 1040], 'Iron Diggings');
  const kinds = await page.evaluate(() => [...new Set(window.__game!.mobs().map((m) => m.kind))].sort());
  expect(kinds).toEqual(['bat', 'goblin', 'goblin_shaman', 'goblin_sniper']);
  await page.screenshot({ path: 'test-results/jaskinia.png' });
  await through(page, [1168, 150], [1168, 77], 'The Chasm');
  expect(errors).toEqual([]);
});

test('skok na taras i zeskok (podnóże Stormhornu)', async ({ page }) => {
  test.setTimeout(180_000);
  await enterGame(page);
  await page.evaluate(() => { window.__game!.peace(true); return window.__game!.warp(3, 0, 424, 1164); });
  await idle(page);
  const h = () => page.evaluate(() => window.__game!.hero().h);
  /** skok w stronę kursora: dir −1 – na północ (w górę ekranu, w prawo), +1 – na południe */
  const leap = async (v: number, dir: number) => {
    await page.evaluate((x) => window.__game!.place(424, x), v);
    await page.waitForTimeout(600);
    const [x, y] = await page.evaluate(() => window.__game!.heroScreen());
    await page.mouse.move(x - dir * 200, y + dir * 100);
    await page.keyboard.press('Space');
  };
  await leap(1142, -1);
  await expect.poll(h, { timeout: 30_000 }).toBe(72);
  // skok ma odnowienie – ponawiany, aż się uda
  // (leap przestawia bohatera i przerwałby lot, a przy 2 klatkach/s lot trwa kilka sekund – najpierw czekamy na lądowanie)
  await expect(async () => { await leap(1114, 1); await expect.poll(h, { timeout: 12_000 }).toBe(48); }).toPass({ timeout: 90_000 });
});
