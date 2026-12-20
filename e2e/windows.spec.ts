import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

type G = { craft(cmd: string, a?: unknown): unknown };
const ready = (page: import('@playwright/test').Page) => page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });

test('mapa (M), drzewko (N), osobne wyciszenie muzyki i efektów', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Kartograf');
  await page.keyboard.press('m');
  await expect(page.locator('.artwin.open')).toContainText('WORLD MAP');
  await expect(page.locator('.artwin.open')).toContainText('Stilden');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/mapa.png' });
  await page.keyboard.press('n');
  expect(await page.evaluate(() => window.__game!.windows())).toEqual({ map: false, tree: true });
  await expect(page.locator('.skilltree .stnode').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/drzewko.png' });
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.__game!.windows())).toEqual({ map: false, tree: false });
  // ustawienia: M nie wycisza, każdy przełącznik działa osobno
  await page.keyboard.press('Escape');
  const music = page.getByLabel('Mute music'), fx = page.getByLabel('Mute sound effects');
  await expect(music).not.toBeChecked();
  await music.check();
  await expect(fx).not.toBeChecked();
  await fx.check();
  await music.uncheck();
  await expect(fx).toBeChecked();
  expect(errors).toEqual([]);
});

test('warsztat oblężniczy: zapłata, 3 etapy, katapulta w plecaku', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Inzynier');
  await page.evaluate(() => window.__game!.peace(true));
  const s = await page.evaluate(() => (window.__game as unknown as G).craft('spot', 'workshop:siege') as { cx: number; cy: number; u: number; v: number });
  await page.evaluate((p) => window.__game!.warp(p.cx, p.cy, p.u, p.v), s);
  await ready(page);
  await expect.poll(() => page.evaluate(() => window.__game!.interactLabel()), { timeout: 20_000 }).toMatch(/siege machine/);
  await page.screenshot({ path: 'test-results/warsztat.png' });
  await page.evaluate(() => {
    const gm = window.__game!;
    gm.setGold(500);
    for (const [m, n] of [['wood', 40], ['rope', 12], ['iron_bar', 8], ['nails', 40]] as const) while ((gm.mats()[m] ?? 0) < n) gm.addMat(m);
    (gm as unknown as G).craft('siege');
    (gm as unknown as G).craft('siegeAct', 'build');
  });
  await expect(page.locator('.mgsiege')).toContainText('STAGE 1');
  await page.screenshot({ path: 'test-results/katapulta.png' });
  const st = await page.evaluate(() => { const c = window.__game as unknown as G; for (let i = 0; i < 3; i++) c.craft('siegeCheat', 95); return c.craft('siege?'); });
  expect(st).toMatchObject({ mode: 'result', cls: 3 });
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('bag'))).toContain('catapult4');
  expect(await page.evaluate(() => (window.__game!.crafting() as unknown as Record<string, { exp: number }>).siegecraft.exp)).toBe(1500);
  expect(errors).toEqual([]);
});

test('Tavern Knives: wybór gry u Stridera, cała partia, wygrana pula', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Nozownik');
  await page.evaluate(() => { const g = window.__game!; g.setGold(100); g.knives('open'); });
  await expect(page.locator('.mgknives')).toContainText('TAVERN SIEGE');
  await page.getByRole('button', { name: 'THROW KNIVES' }).click();
  await page.evaluate(() => window.__game!.knives('stake', 10));
  for (let i = 0; i < 600; i++) {
    const s = await page.evaluate(() => {
      const g = window.__game!, q = g.knives('state');
      if (q.mode === 'ale') [...document.querySelectorAll<HTMLButtonElement>('.mgknives button')].find((b) => b.textContent!.includes('3 mugs'))!.click();
      else if (q.mode === 'aim') g.knives('throw', 200, 104, 0.7);
      else if (q.mode === 'shown' || q.mode === 'fly' || q.mode === 'rival') return g.knives('advance', 2);   // bez czekania na klatki (wolny CI)
      return q;
    });
    if (s.mode === 'end') break;
    await page.waitForTimeout(300);
  }
  expect(await page.evaluate(() => window.__game!.knives('state'))).toMatchObject({ mode: 'end', winner: 0, won: 19 });
  await page.screenshot({ path: 'test-results/noze.png' });
  expect(errors).toEqual([]);
});

test('statek-widmo: 3 upiory i 3 szkielety, walka dozwolona', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Egzorcysta');
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(() => window.__game!.warp(130, 100, 56, 150));
  await ready(page);
  await page.waitForFunction(() => window.__game!.mobs().filter((m) => m.u >= 0 && m.u < 1280).length === 6, null, { timeout: 30_000 });
  const kinds = await page.evaluate(() => window.__game!.mobs().filter((m) => m.u >= 0 && m.u < 1280).map((m) => m.kind).sort());
  expect(kinds).toEqual(['skeleton', 'skeleton', 'skeleton', 'wraith', 'wraith', 'wraith']);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/statek_widmo.png' });
  expect(errors).toEqual([]);
});
