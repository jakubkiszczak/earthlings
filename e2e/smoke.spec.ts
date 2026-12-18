import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('gra startuje w mieście, postać idzie, przejście do sąsiedniej komórki, brak błędów', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  // odtwarzacz audio pobiera muzykę kawałkami i przerywa zbędne żądania (ERR_ABORTED) – to nie błąd
  page.on('requestfailed', (r) => {
    if (r.resourceType() === 'media' && /ABORTED/.test(r.failure()?.errorText ?? '')) return;
    errors.push(`błąd pobrania: ${r.url()} (${r.failure()?.errorText})`);
  });

  await enterGame(page);
  await expect(page.locator('.fatal')).toHaveCount(0);
  await expect(page.locator('#hud .skill')).toHaveCount(21);   // 19 klawiszy tacy + LPM, PPM
  // HUD: ramka postaci, minimapa, czat, taca
  await expect(page.locator('.pname')).toContainText('Tester');
  await expect(page.getByLabel('Minimap', { exact: true })).toBeVisible();
  await page.keyboard.press('h');
  await expect(page.locator('.chatbox')).toBeHidden();
  await page.keyboard.press('h');
  await expect(page.locator('.chatbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.hsettings')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.hsettings')).not.toHaveClass(/open/);
  expect(await page.evaluate(() => window.__game!.cell())).toMatchObject({ cx: 1, cy: 1, name: 'Stilden' });
  await expect(page.locator('.mmlabel')).toHaveText('Stilden');

  // klawisz D (WSAD) → bohater rusza
  const before = await page.evaluate(() => window.__game!.hero());
  await page.keyboard.down('d');
  await page.waitForTimeout(1200);
  await page.keyboard.up('d');
  const after = await page.evaluate(() => window.__game!.hero());
  expect(Math.hypot(after.u - before.u, after.v - before.v)).toBeGreaterThan(3);

  await page.keyboard.press('i');
  await expect(page.locator('.inv2')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await page.screenshot({ path: 'test-results/miasto.png' });

  // wschodnia brama (droga wzdłuż u): przejście do komórki (2,1)
  await page.evaluate(() => { window.__game!.place(1250, 640); });
  expect(await page.evaluate(() => window.__game!.goTo(1300, 640))).toBe(true);
  await page.waitForFunction(() => window.__game!.cell().cx === 2 && !window.__game!.busy(), null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__game!.cell())).toMatchObject({ cx: 2, cy: 1, name: 'Eastfields' });
  const h = await page.evaluate(() => window.__game!.hero());
  expect(h.u).toBeGreaterThanOrEqual(0);
  expect(h.u).toBeLessThan(120);
  await expect(page.locator('.mmlabel')).toHaveText('Eastfields');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/wzgorza.png' });

  expect(errors).toEqual([]);
});
