import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('karczma: wejście przez portal, karczmarz mówi w dymku, wyjście; dym z komina', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page);
  await page.evaluate(() => window.__game!.peace(true));
  const door = (await page.evaluate(() => window.__game!.door('tavern')))!;
  expect(door).not.toBeNull();
  // przed karczmą (zrzut budynku z kominem i szyldem)
  await page.evaluate(([u, v]) => window.__game!.place(u - 20, v + 50), [door.u, door.v]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/karczma_zewn.png' });
  // portal przed drzwiami → wnętrze
  await page.evaluate(([u, v]) => { window.__game!.place(u, v + 30); window.__game!.goTo(u, v); }, [door.u, door.v]);
  await page.waitForFunction(() => window.__game!.cell().name.endsWith('Inn') && !window.__game!.busy(), null, { timeout: 40_000 });
  expect(await page.evaluate(() => window.__game!.npcName())).toBe('Bogumił the Innkeeper');
  // karczmarka chodzi po sali, bard gra na scenie; w karczmie własny podkład w pętli
  const staff0 = await page.evaluate(() => window.__game!.staff());
  expect(staff0.map((s) => s.name)).toEqual(['Hanka the Barmaid', 'Ellie the Bard', 'Strider']);
  await page.waitForTimeout(3000);
  const staff1 = await page.evaluate(() => window.__game!.staff());
  expect(Math.hypot(staff1[0].u - staff0[0].u, staff1[0].v - staff0[0].v)).toBeGreaterThan(5);
  expect(staff1[1].frame).toMatch(/_(play|sing)\d$/);
  expect(await page.evaluate(() => window.__game!.music().zone)).toBe('tavern');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/karczma.png' });
  // rozmowa z karczmarzem – dymek
  // stań przy barze (w wolnej przeglądarce CI przejście przez całą salę trwa długo) i porozmawiaj
  await page.evaluate(() => window.__game!.place(120, 140));
  await page.evaluate(() => window.__game!.talkToMerchant());
  const ale = page.locator('.qdialog.on .qbtn', { hasText: 'Buy ale' });       // najpierw propozycja zlecenia (jad skorpiona)
  await ale.click();
  await expect(page.locator('.wbubble')).toContainText('Innkeeper', { timeout: 60_000 });
  await page.screenshot({ path: 'test-results/karczma_rozmowa.png' });
  await page.locator('.shop .sclose').click();   // karczmarz sprzedaje ale
  await page.waitForTimeout(300);
  // kursor nad karczmarzem (zza baru) + LPM – kolejna kwestia
  const [nx, ny] = (await page.evaluate(() => window.__game!.npcScreen()))!;
  await page.mouse.move(nx + 14, ny);   // nie pod ramką postaci
  await page.mouse.move(nx + 15, ny);
  await page.mouse.down(); await page.mouse.up();
  await ale.click();
  await expect(page.locator('.wbubble').last()).toContainText('bear head', { timeout: 10_000 });
  await page.screenshot({ path: 'test-results/karczma_kursor.png' });
  await page.locator('.shop .sclose').click();
  // scena z bardem
  await page.evaluate(() => window.__game!.place(104, 286));
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/karczma_scena.png' });
  // krzesło przy stole i hoker przy barze: postać podchodzi i siada; X – wstaje obok
  expect(await page.evaluate(() => window.__game!.seats())).toBeGreaterThan(40);
  await page.evaluate(() => window.__game!.useSeat(0));
  await page.waitForFunction(() => window.__game!.onBench(), null, { timeout: 30_000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/karczma_krzeslo.png' });
  await page.keyboard.press('x');
  expect(await page.evaluate(() => window.__game!.sitting())).toBe(false);
  // wyjście portalem → miasto
  expect(await page.evaluate(() => window.__game!.goTo(414, 370))).toBe(true);
  await page.waitForFunction(() => window.__game!.cell().name === 'Stilden' && !window.__game!.busy(), null, { timeout: 40_000 });
  expect(errors).toEqual([]);
});
