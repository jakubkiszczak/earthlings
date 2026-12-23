import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('łowienie ryb wędką nad morzem (6 s), jedzenie ryby, straganiarka na targu', async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Rybak');
  await page.evaluate(() => window.__game!.peace(true));
  // straganiarka na placu: handel jedzeniem i kwiatami
  expect((await page.evaluate(() => window.__game!.folk())).map((f) => f.name)).toContain('Amara');
  const am = (await page.evaluate(() => window.__game!.folk())).find((f) => f.name === 'Amara')!;
  await page.evaluate(([u, v]) => window.__game!.place(u + 40, v), [am.u, am.v]);
  await page.evaluate(() => window.__game!.talkTo('Amara'));
  await expect(page.locator('.shop')).toContainText('Amara the Grocer');
  await expect(page.locator('.shop')).toContainText('Potato');
  // straganiarka też skupuje wszystko (hełm z plecaka) i otwiera ekwipunek obok
  await page.evaluate(() => window.__game!.give('helm1'));
  await expect(page.locator('.shop .shero')).toBeVisible();
  const hi = (await page.evaluate(() => window.__game!.inv())).bag.indexOf('helm1');
  await page.evaluate((i) => window.__game!.tradeAdd(`bag:${i}`), hi);
  expect(await page.evaluate(() => window.__game!.trade())).toEqual([`bag:${hi}`]);
  await page.locator('.shop .ssell').click();
  await expect.poll(async () => (await page.evaluate(() => window.__game!.inv())).bag).not.toContain('helm1');
  await page.locator('.shop .sclose').click();
  // łowisko w morzu: bohater na plaży, kawałek od łowiska
  const spots = await page.evaluate(() => window.__game!.fishSpots());
  expect(spots.length).toBeGreaterThan(5);
  const sea = spots.filter((s) => s.v > 2560 && s.lvl === 1)[0];
  const cx = Math.floor(sea.u / 1280), cy = Math.floor(sea.v / 1280);
  await page.evaluate(([cx, cy, u, v]) => window.__game!.warp(cx, cy, u, v), [cx, cy, sea.u - cx * 1280, sea.v - 85 - cy * 1280]);
  await page.waitForFunction((c) => window.__game!.cell().cy === c && !window.__game!.busy(), cy, { timeout: 60_000 });
  // bez wędki – komunikat
  expect(await page.evaluate(() => window.__game!.fishNear())).toContain('needs a fishing rod');
  await expect(page.locator('.floats')).toContainText('You need a fishing rod');
  expect(await page.evaluate(() => window.__game!.give('rod'))).toBe(true);
  expect(await page.evaluate(() => window.__game!.fishNear())).toBe('Fish (level 1 spot)');
  await page.waitForFunction(() => window.__game!.fishState().frame.includes('_fish'), null, { timeout: 30_000 });
  // minigierka: spacja – trafienie (dwa razy szybciej) albo pudło; skok nie następuje
  expect(await page.evaluate(() => window.__game!.minigame())).toBe(true);
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => window.__game!.minigame())).toBe(false);
  expect(await page.evaluate(() => window.__game!.fishState().active)).toBe(true);        // spacja nie skacze (skok przerwałby łowienie)
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/lowienie.png' });
  await page.waitForFunction(() => !window.__game!.fishState().active, null, { timeout: 120_000 });
  // 10 PD za połów; trafiona minigierka (losowe położenie znacznika przy spacji) – ×3
  expect([10, 30]).toContain((await page.evaluate(() => window.__game!.crafting())).fishing.exp);
  // atak (LPM) przerywa łowienie
  expect(await page.evaluate(() => window.__game!.fishNear())).toBe('Fish (level 1 spot)');
  await page.waitForFunction(() => window.__game!.fishState().active, null, { timeout: 30_000 });
  // obrót widoku nie przerywa łowienia
  await page.keyboard.press('.');
  await page.waitForFunction(() => window.__game!.rot() !== 0 && !window.__game!.busy(), null, { timeout: 60_000 });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__game!.fishState().active)).toBe(true);
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width / 2 + 60, vp.height / 2 - 120);
  await page.waitForFunction(() => !window.__game!.fishState().active, null, { timeout: 5_000 });
  await expect(page.locator('.floats')).toContainText('You stop fishing');
  // okno umiejętności (K): łowienie i ścinanie, poziom 1
  await page.keyboard.press('k');
  await expect(page.locator('.craft')).toContainText('Fishing');
  await expect(page.locator('.craft')).toContainText('Woodcutting');
  await expect(page.locator('.craft')).toContainText('Bleak');
  await page.keyboard.press('k');
  // trener: przy 300 PD i 5000 złota uczy poziomu 2 za 2000
  await page.evaluate(() => { window.__game!.setCraftExp('fishing', 300); window.__game!.setGold(5000); });
  // Stephen łowi na molo portu Riverbank
  await page.evaluate(() => window.__game!.warp(1, 3, 760, 400));
  await page.waitForFunction(() => window.__game!.cell().name === 'Riverbank' && !window.__game!.busy(), null, { timeout: 60_000 });
  const st = await page.evaluate(() => window.__game!.folk().find((f) => f.name === 'Stephen')!);
  await page.evaluate(([u, v]) => window.__game!.place(u, v - 24), [st.u, st.v]);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__game!.talkTo('Stephen'));
  await page.locator('.craft .ctrain[data-train="fishing"]').click();
  expect((await page.evaluate(() => window.__game!.crafting())).fishing.lvl).toBe(2);
  expect((await page.evaluate(() => window.__game!.player())).gold).toBe(3000);
  await page.screenshot({ path: 'test-results/trener.png' });
  // ryba: +20 HP, +3 Siły i Witalności
  await page.evaluate(() => window.__game!.addMat('fish'));
  const a0 = await page.evaluate(() => window.__game!.attrs());
  await page.evaluate(() => window.__game!.eat('fish'));
  const a1 = await page.evaluate(() => window.__game!.attrs());
  expect(a1.str - a0.str).toBe(3);
  expect(a1.vit - a0.vit).toBe(3);
  expect(errors).toEqual([]);
});
