import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

type G = { craft(a: string, b?: string): unknown; chopNearest(): boolean };
const craft = <T>(p: Page, a: string, b?: string) => p.evaluate(([x, y]) => (window.__game as unknown as G).craft(x!, y), [a, b]) as Promise<T>;
type Up = { pulling: boolean; held: boolean; throwing: boolean; flying: boolean; frame: string; range: number };
const wait = (p: Page, f: string, ms = 60_000) => p.waitForFunction((k) => { const s = (window.__game as unknown as G).craft('uproot') as Record<string, unknown>; return k.startsWith('!') ? !s[k.slice(1)] : !!s[k]; }, f, { timeout: ms });

test('półolbrzym wyrywa drzewo, niesie je nad głową i rzuca', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Drwal', 'halfgiant', 'halfgiant');
  await page.evaluate(() => { window.__game!.peace(true); return window.__game!.warp(0, 1, 900, 640); });
  await page.waitForFunction(() => window.__game!.cell().cx === 0 && !window.__game!.busy(), null, { timeout: 60_000 });
  expect(await page.evaluate(() => (window.__game as unknown as G).chopNearest())).toBe(true);
  await wait(page, 'pulling');
  await page.waitForFunction(() => ((window.__game as unknown as G).craft('uproot') as { p: number }).p > 0.4);
  await page.screenshot({ path: 'test-results/uproot_pull.png' });
  await wait(page, 'held');
  await page.mouse.move(860, 330);
  await page.waitForTimeout(400);
  expect((await craft<Up>(page, 'uproot')).frame).toMatch(/_tree[45]$/);
  await page.screenshot({ path: 'test-results/uproot_hold.png' });
  await page.keyboard.down('a');
  await page.waitForFunction(() => /_tree[6-9]$/.test(((window.__game as unknown as G).craft('uproot') as { frame: string }).frame), null, { timeout: 30_000 });
  await page.screenshot({ path: 'test-results/uproot_walk.png' });
  await page.keyboard.up('a');
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up();
  await wait(page, 'flying');
  await page.screenshot({ path: 'test-results/uproot_fly.png' });
  await wait(page, '!flying'); await wait(page, '!throwing');
  expect((await craft<Up>(page, 'uproot')).held).toBe(false);
  expect(errors).toEqual([]);
});

test('wchodzi na niewielki taras bez skoku, zwalniając', async ({ page }) => {
  test.setTimeout(180_000);
  await enterGame(page, 'Piechur');
  let t: { u: number; v: number; lo: number; hi: number } | null = null;
  for (const [cx, cy] of [[0, 1], [2, 1], [1, 0], [0, 2], [2, 2]]) {
    await page.evaluate(([a, b]) => { window.__game!.peace(true); return window.__game!.warp(a, b, 900, 640); }, [cx, cy]);
    await page.waitForFunction(([a, b]) => window.__game!.cell().cx === a && window.__game!.cell().cy === b && !window.__game!.busy(), [cx, cy], { timeout: 60_000 });
    if ((t = await craft(page, 'terrace'))) break;
  }
  expect(t).not.toBeNull();
  expect((await page.evaluate(() => window.__game!.hero())).h).toBeCloseTo(t!.lo, 0);
  // −v to w widoku ekranu góra-prawo
  await page.keyboard.down('w'); await page.keyboard.down('d');
  const log: string[] = [];
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    await page.waitForTimeout(500);
    const h = await page.evaluate(() => window.__game!.hero());
    up = h.h >= t!.hi - 1;
    log.push(`${h.u.toFixed(0)},${h.v.toFixed(0)} h=${h.h.toFixed(0)}`);
  }
  expect(up, `${JSON.stringify(t)}\n${log.join('\n')}`).toBe(true);
  await page.screenshot({ path: 'test-results/climb.png' });
  await page.keyboard.up('w'); await page.keyboard.up('d');
});
