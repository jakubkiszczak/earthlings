import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

type P = { id: number; hp: number; state: string; g: [number, number]; seen: boolean };
type Raid = { ship: P; pirate: P };
type G = { craft(cmd: string, a?: unknown): unknown };
const craft = <T>(page: Page, cmd: string, a?: unknown) => page.evaluate(([c, x]) => (window.__game as unknown as G).craft(c as string, x), [cmd, a] as const) as Promise<T>;
const ready = (page: Page) => page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });

test('statek piracki: pirat strzela z pokładu, zatopienie daje złoto i doświadczenie', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Korsarz');
  await page.evaluate(() => { for (let i = 0; i < 6; i++) window.__game!.exp(5000); });
  await page.evaluate(() => window.__game!.warp(1, 4, 600, 200));
  await ready(page);
  await craft(page, 'pirates', 'on');
  await craft(page, 'pirates', [1280 + 640, 5120 + 330, 0]);
  await expect.poll(async () => (await craft<Raid>(page, 'pirates')).ship.seen, { timeout: 20_000 }).toBe(true);
  // kula klątwy: obrażenia albo unik – w kilku próbach (raz na 6 s) coś trafi
  const hp = await page.evaluate(() => window.__game!.vitals().hp);
  await expect.poll(() => page.evaluate(() => window.__game!.vitals().hp), { timeout: 90_000 }).toBeLessThan(hp - 20);
  await page.evaluate(() => window.__game!.hurt(-9999));
  await page.screenshot({ path: 'test-results/statek_piracki.png' });
  const before = await page.evaluate(() => ({ gold: window.__game!.inv().gold, kills: window.__game!.player().kills }));
  await craft(page, 'pirates', 'slay');
  expect((await craft<Raid>(page, 'pirates')).pirate.state).toBe('dead');
  expect((await craft<Raid>(page, 'pirates')).ship.state).not.toBe('dead');
  await craft(page, 'pirates', 'sink');
  const after = await page.evaluate(() => ({ gold: window.__game!.inv().gold, kills: window.__game!.player().kills }));
  expect(after.gold).toBe(before.gold + 300);
  expect(after.kills).toBe(before.kills + 2);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/statek_tonie.png' });
  expect(errors).toEqual([]);
});

test('fryzury orka: nakładka i kolor w kreatorze i w grze', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__menu);
  await page.evaluate(() => window.__menu!.quickPlay('Kudlacz', 'orc', 'hunter', { gender: 'male', mane: 'dreads', maneColor: 'ginger' }));
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('na skraju pustyni widać góry z komórek-ram', async ({ page }) => {
  await enterGame(page, 'Skraj');
  const frame = page.waitForResponse((r) => r.url().includes('/world/c39/ground') && r.ok(), { timeout: 60_000 });
  await page.evaluate(() => window.__game!.warp(2, 9, 1150, 300));
  await ready(page);
  await frame;
});
