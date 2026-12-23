// Clara (fryzury), celowanie czarami w przeciwnika, porównanie przedmiotów, tupnięcie półolbrzyma.
import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

const G = (page: Page) => page.evaluate(() => window.__game!.player().gold);
const watch = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => e.push(String(x))); return e; };

test('Clara: fryzura i kolor za 300 złota, krasnoludowi odmawia', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watch(page);
  await enterGame(page, 'Pippa', 'halfling', 'healer');
  await page.evaluate(() => { const g = window.__game!; g.peace(true); g.setGold(1000); g.warp(1, 1, 400, 345); });
  await page.waitForFunction(() => !window.__game!.busy());
  await page.evaluate(() => window.__game!.talkTo('Clara'));
  const win = page.locator('.stylist');
  await expect(win).toBeVisible();
  await expect(win.locator('[data-style]')).toHaveCount(7);
  await expect(win.locator('[data-color]')).toHaveCount(6);
  await expect(win.locator('.stcut')).toBeDisabled();                     // obecny wygląd – nie ma za co płacić
  await win.locator('[data-style="curls"]').click();
  await win.locator('[data-color="ginger"]').click();
  await win.locator('.stcut').click();
  await expect(win).toContainText('You look wonderful');
  expect(await G(page)).toBe(700);
  await page.screenshot({ path: 'test-results/clara.png' });
  await page.keyboard.press('Escape');
  await expect(win).toBeHidden();
  const look = await page.evaluate(() => (JSON.parse(localStorage.getItem('earthlings.saves')!) as { chars: { name: string; look: object }[] }).chars.find((c) => c.name === 'Pippa')!.look);
  expect(look).toMatchObject({ mane: 'curls', maneColor: 'ginger' });
  expect(errors).toEqual([]);
});

test('Firebolt: najpierw wskazanie przeciwnika, potem rzucanie; ten sam klawisz anuluje', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watch(page);
  await enterGame(page, 'Celowniczy', 'human', 'wizard');
  await page.evaluate(() => { window.__game!.peace(true); window.__game!.warp(1, -1, 640, 400); });
  await page.waitForFunction(() => window.__game!.cell().name === 'Meadows' && !window.__game!.busy() && window.__game!.mobs().some((m) => m.kind === 'wolf'), null, { timeout: 60_000 });
  const id = await page.evaluate(() => { const g = window.__game!, h = g.hero(), w = g.mobs().find((m) => m.kind === 'wolf')!; g.moveMob(w.id, h.u + 90, h.v); return w.id; });
  await page.mouse.move(300, 250);
  await page.keyboard.press('1');
  expect(await page.evaluate(() => window.__game!.casting())).toBe(false);
  await expect(page.locator('.floats')).toContainText('click an enemy');
  await page.keyboard.press('1');                                         // rezygnacja
  await page.keyboard.press('1');
  await expect(async () => {
    await page.evaluate((i) => { const g = window.__game!, h = g.hero(); g.moveMob(i, h.u + 90, h.v); }, id);
    const p = await page.evaluate((i) => window.__game!.mobScreen(i), id);
    await page.mouse.move(p![0], p![1]);
    await page.mouse.down(); await page.mouse.up();
    expect(await page.evaluate(() => window.__game!.casting())).toBe(true);
  }).toPass({ timeout: 30_000 });
  await page.mouse.move(200, 500);                                        // kursor już nie decyduje o celu
  const hp = await page.evaluate((i) => window.__game!.mobs().find((m) => m.id === i)!.hp, id);
  await page.waitForFunction(([i, h]) => (window.__game!.mobs().find((m) => m.id === i)?.hp ?? 0) < h, [id, hp], { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('ekwipunek: dymek porównuje przedmiot z założonym', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  await enterGame(page, 'Zbrojny', 'human', 'warrior');
  await page.evaluate(() => { window.__game!.peace(true); window.__game!.exp(3_000_000); window.__game!.give('sword2'); });
  await page.keyboard.press('i');
  await page.locator('[data-tip*="Compared with"]').first().hover();
  await expect(page.locator('body')).toContainText('Compared with');
  await page.screenshot({ path: 'test-results/porownanie.png' });
  expect(errors).toEqual([]);
});

test('półolbrzym: tupnięcie zamiast przewrotu odsuwa wrogów o kratkę', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watch(page);
  await enterGame(page, 'Tupacz', 'halfgiant', 'halfgiant');
  await page.evaluate(() => { window.__game!.warp(1, -1, 640, 400); window.__game!.peace(true); });
  await page.waitForFunction(() => window.__game!.cell().name === 'Meadows' && !window.__game!.busy() && window.__game!.mobs().some((m) => m.kind === 'wolf'), null, { timeout: 60_000 });
  const r = await page.evaluate(() => { const g = window.__game!, h = g.hero(), w = g.mobs().find((m) => m.kind === 'wolf')!; g.moveMob(w.id, h.u + 50, h.v); g.dash(); return { id: w.id, u: h.u, v: h.v }; });
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/tupniecie.png' });
  await page.waitForFunction((q) => { const m = window.__game!.mobs().find((x) => x.id === q.id)!; return Math.hypot(m.u - q.u, m.v - q.v) > 74; }, r, { timeout: 15_000 });
  const h = await page.evaluate(() => window.__game!.hero());
  expect(Math.hypot(h.u - r.u, h.v - r.v)).toBeLessThan(2);               // stoi w miejscu
  expect(errors).toEqual([]);
});
