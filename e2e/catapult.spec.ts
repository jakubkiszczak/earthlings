import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

type Cat = { setup: boolean; manned: boolean; flying: boolean; aimed: boolean; wear: Record<string, number>; cat: { g: [number, number]; a: number; hp: number; hpMax: number; load: number } | null };
type G = { craft(a: string, b?: string): unknown; addItem(id: string): boolean };
const craft = <T>(p: Page, a: string, b?: string) => p.evaluate(([x, y]) => (window.__game as unknown as G).craft(x!, y), [a, b]) as Promise<T>;
const state = (p: Page) => craft<Cat>(p, 'catapult');

test('katapulta: rozstawienie za miastem, pchanie, strzał w potwora, złożenie z zużyciem', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Artylerzysta');
  await page.evaluate(() => { window.__game!.peace(true); window.__game!.give('catapult2'); });
  // w mieście nie wolno
  await craft(page, 'catapult', 'click');
  expect((await state(page)).setup).toBe(false);
  // polana na zachód od miasta: pierwsze miejsce, w którym maszyna się mieści
  await page.evaluate(() => window.__game!.warp(0, 1, 900, 640));
  await page.waitForFunction(() => window.__game!.cell().cx === 0 && !window.__game!.busy(), null, { timeout: 60_000 });
  for (const [u, v] of [[320, 632], [296, 608], [872, 608], [900, 640]]) {
    await page.evaluate(([a, b]) => window.__game!.place(a, b), [u, v]);
    await craft(page, 'catapult', 'click');
    if ((await state(page)).setup) break;
  }
  expect((await state(page)).setup).toBe(true);
  await craft(page, 'catapult', 'ready');
  await page.waitForFunction(() => !!((window.__game as unknown as { craft(a: string): { cat: unknown } }).craft('catapult')).cat);
  await page.keyboard.press('f');
  await page.waitForFunction(() => ((window.__game as unknown as { craft(a: string): { manned: boolean } }).craft('catapult')).manned);
  // pchanie
  const g0 = (await state(page)).cat!.g, log: string[] = [];
  let moved = 0;
  for (const k of ['w', 'a', 's', 'd']) {
    // obrót w stronę klawisza trwa do 1,8 s gry, a przeglądarka testowa bywa wolniejsza – czekamy na ruch, nie na zegar
    await page.keyboard.down(k);
    for (let i = 0; i < 40 && moved <= 10; i++) {
      await page.waitForTimeout(250);
      const c = (await state(page)).cat!;
      moved = Math.max(moved, Math.hypot(c.g[0] - g0[0], c.g[1] - g0[1]));
      if (i % 4 === 0) log.push(`${k} ${i * 250} ms: kąt ${c.a.toFixed(2)}, droga ${moved.toFixed(0)}`);
    }
    await page.keyboard.up(k);
    if (moved > 10) break;
  }
  expect(errors).toEqual([]);
  expect(moved, log.join('\n')).toBeGreaterThan(10);
  // strzał w stronę kursora
  await page.mouse.move(900, 250);
  await page.waitForFunction(() => ((window.__game as unknown as { craft(a: string): { aimed: boolean } }).craft('catapult')).aimed, null, { timeout: 15_000 });
  await craft(page, 'catapult', 'load');
  await page.screenshot({ path: 'test-results/catapult.png' });
  const hp = (await state(page)).cat!.hp;
  await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up();
  expect((await state(page)).cat!.hp).toBeLessThan(hp);
  await page.waitForFunction(() => !((window.__game as unknown as { craft(a: string): { flying: boolean } }).craft('catapult')).flying, null, { timeout: 20_000 });
  // zejście i złożenie
  await page.keyboard.press('f');
  await craft(page, 'catapult', 'click');
  const end = await state(page);
  expect(end.cat).toBeNull();
  expect(end.wear.catapult2).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
