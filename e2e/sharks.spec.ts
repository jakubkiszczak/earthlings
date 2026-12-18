import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

type Sharks = { wait: number | null; hunter: number | null; list: { id: number; hp: number; state: string; g: [number, number]; seen: boolean }[] };
type G = { craft(cmd: string, a?: unknown): unknown };
const craft = <T>(page: Page, cmd: string, a?: unknown) => page.evaluate(([c, x]) => (window.__game as unknown as G).craft(c as string, x), [cmd, a] as const) as Promise<T>;
const ready = (page: Page) => page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });

test('rekin podpływa do płynącego wpław i gryzie za 50; zwój powrotu przenosi do miasta', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Plywak');
  await page.evaluate(() => { for (let i = 0; i < 4; i++) window.__game!.exp(5000); });   // zdrowie na kilka ugryzień

  // wpław na otwartym morzu
  await page.evaluate(() => window.__game!.warp(1, 4, 640, 200));
  await ready(page);
  await page.waitForFunction(() => window.__game!.swimming(), null, { timeout: 20_000 });
  let s = await craft<Sharks>(page, 'sharks');
  expect(s.list).toHaveLength(6);
  expect(s.list.every((m) => m.hp === 300)).toBe(true);
  expect(s.wait).toBeGreaterThan(5);
  expect(s.wait).toBeLessThanOrEqual(25);

  const before = await page.evaluate(() => window.__game!.vitals().hp);
  await craft(page, 'sharks', 'hunt');
  await page.waitForFunction((hp) => window.__game!.vitals().hp <= hp - 40, before, { timeout: 60_000 });
  const after = await page.evaluate(() => window.__game!.vitals().hp);
  expect(before - after).toBeGreaterThanOrEqual(45);                                       // 50 minus regeneracja
  expect(before - after).toBeLessThanOrEqual(50);
  s = await craft<Sharks>(page, 'sharks');
  expect(s.list.find((m) => m.id === s.hunter)?.seen).toBe(true);
  await page.screenshot({ path: 'test-results/rekin.png' });

  // na wysepce rekin odpuszcza, a zwój można doczytać
  const islands = await page.evaluate(async () => (await (await fetch('./generated/world/world.json')).json()).seaIslands as [number, number, number][]);
  const [iu, iv] = islands[0], C = 1280, cx = Math.floor(iu / C), cy = Math.floor(iv / C);
  await page.evaluate(([a, b, c, d]) => window.__game!.warp(a, b, c, d), [cx, cy, iu - cx * C, iv - cy * C]);
  await ready(page);
  await page.waitForFunction(() => !window.__game!.swimming(), null, { timeout: 20_000 });
  expect((await craft<Sharks>(page, 'sharks')).hunter).toBeNull();

  // ruch przerywa czytanie – zwój zostaje
  await craft(page, 'townScroll', 'give');
  await craft(page, 'townScroll', 'read');
  expect((await craft<{ t: number; left: number }>(page, 'townScroll')).t).toBeGreaterThanOrEqual(0);
  await page.screenshot({ path: 'test-results/zwoj.png' });
  await page.keyboard.down('w');
  await page.waitForFunction(() => ((window.__game as unknown as G).craft('townScroll') as { t: number }).t < 0, null, { timeout: 20_000 });
  await page.keyboard.up('w');
  expect((await craft<{ left: number }>(page, 'townScroll')).left).toBe(1);

  // doczytany do końca – powrót do Stilden, zwój zużyty
  await craft(page, 'townScroll', 'read');
  await craft(page, 'townScroll', 'time');
  await page.waitForFunction(() => window.__game!.cell().name === 'Stilden' && !window.__game!.busy(), null, { timeout: 60_000 });
  expect((await craft<{ left: number }>(page, 'townScroll')).left).toBe(0);
  expect(errors).toEqual([]);
});
