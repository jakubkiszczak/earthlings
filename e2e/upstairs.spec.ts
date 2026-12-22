import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('mur: pomost nad bramą łączy baszty, pod nim przejście przez bramę', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page);
  await page.evaluate(() => window.__game!.peace(true));
  // dach zachodniej baszty przy bramie północnej (lokalnie: u = 562, v = 56), pomost u 590–690, wschodnia baszta u ≈ 718
  await page.evaluate(() => window.__game!.place(566, 56));
  await page.waitForTimeout(400);
  const h0 = (await page.evaluate(() => window.__game!.hero())).h;
  expect(h0).toBe(208);
  // ruch wzdłuż +u (prawo + dół ekranu w widoku 0) po pomoście na drugą basztę
  await page.keyboard.down('d'); await page.keyboard.down('s');
  await page.waitForFunction(() => window.__game!.hero().upper, null, { timeout: 20_000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/mur_pomost.png' });
  await page.waitForFunction(() => window.__game!.hero().u > 705, null, { timeout: 30_000 });
  await page.keyboard.up('d'); await page.keyboard.up('s');
  const h1 = await page.evaluate(() => window.__game!.hero());
  expect(h1.upper).toBe(false);
  expect(h1.h).toBe(208);
  // pod pomostem – brama dalej przechodnia (ziemia)
  await page.evaluate(() => window.__game!.place(640, 96));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__game!.goTo(640, 16))).toBe(true);
  await page.waitForFunction(() => window.__game!.hero().v < 31, null, { timeout: 30_000 });
  expect((await page.evaluate(() => window.__game!.hero())).h).toBe(48);
  await page.screenshot({ path: 'test-results/mur_pod_pomostem.png' });
  expect(errors).toEqual([]);
});

test('karczma: schody na piętro, korytarz z 8 pokojami, Tyson przed zamkniętym pokojem', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page);
  await page.evaluate(() => window.__game!.peace(true));
  const door = (await page.evaluate(() => window.__game!.door('tavern')))!;
  await page.evaluate(([u, v]) => { window.__game!.place(u, v + 30); window.__game!.goTo(u, v); }, [door.u, door.v]);
  await page.waitForFunction(() => window.__game!.cell().name.endsWith('Inn') && !window.__game!.busy(), null, { timeout: 40_000 });
  // podejście tuż przy poręczy (obok stopni) też prowadzi na górę
  await page.evaluate(() => window.__game!.place(286, 30));
  await page.keyboard.down('d'); await page.keyboard.down('s');
  await page.waitForFunction(() => window.__game!.hero().h > 60, null, { timeout: 20_000 });
  await page.keyboard.up('d'); await page.keyboard.up('s');
  await page.waitForFunction(() => !window.__game!.busy());
  if (await page.evaluate(() => window.__game!.cell().name.endsWith('Inn'))) await page.evaluate(() => window.__game!.place(284, 60));
  // portal na podeście u góry schodów: bohater wchodzi po stopniach (siatka z wysokością) → piętro
  const up = (await page.evaluate(() => window.__game!.door('tavern_up')))!;
  expect(up).not.toBeNull();
  await page.evaluate(() => window.__game!.place(292, 14));
  await page.evaluate(() => window.__game!.goTo(360, 14));
  await page.waitForFunction(() => window.__game!.hero().u > 352, null, { timeout: 20_000 });
  await page.screenshot({ path: 'test-results/karczma_schody.png' });
  await page.evaluate(([u, v]) => { window.__game!.goTo(u, v); }, [up.u, up.v]);
  await page.waitForFunction(() => window.__game!.cell().name.endsWith('Rooms') && !window.__game!.busy(), null, { timeout: 40_000 });
  expect((await page.evaluate(() => window.__game!.staff())).map((s) => s.name)).toEqual(['Tyson']);
  expect(await page.evaluate(() => window.__game!.seats())).toBe(8);
  expect(await page.evaluate(() => window.__game!.music().zone)).toBe('tavern');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/karczma_pietro.png' });
  // pokój otwarty – da się wejść; zamknięty (tylny rząd, ostatni) – nie
  expect(await page.evaluate(() => window.__game!.goTo(70, 90))).toBe(true);
  expect(await page.evaluate(() => window.__game!.goTo(400, 70))).toBe(false);
  await page.evaluate(() => window.__game!.place(330, 250));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/karczma_pokoj.png' });
  // wyjście portalem → karczma (przed schodami)
  await page.evaluate(() => window.__game!.place(40, 160));
  expect(await page.evaluate(() => window.__game!.goTo(14, 160))).toBe(true);
  await page.waitForFunction(() => window.__game!.cell().name.endsWith('Inn') && !window.__game!.busy(), null, { timeout: 40_000 });
  expect(errors).toEqual([]);
});
