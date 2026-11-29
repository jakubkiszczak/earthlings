import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('muzyka stref: wioska w murach miasta, po wyjściu cichnie (5 s), poza miastem własny utwór', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Grajek');
  await page.evaluate(() => window.__game!.peace(true));
  // na placu: muzyka narasta i gra
  await page.waitForFunction(() => { const m = window.__game!.music(); return m.inTown && m.playing && m.fade > 0.9; }, null, { timeout: 60_000 });
  // za murem: wycisza się przez ok. 5 s, potem pauza
  await page.evaluate(() => window.__game!.place(640, 1240));
  await page.waitForFunction(() => { const m = window.__game!.music(); return !m.inTown && m.fade < 0.9 && m.fade > 0; }, null, { timeout: 10_000 });
  await page.waitForFunction(() => { const m = window.__game!.music(); return m.fade === 0 && !m.playing; }, null, { timeout: 60_000 });
  // poza miastem gra muzyka „poza miastem”
  await page.waitForFunction(() => { const m = window.__game!.music(); return m.zone === 'wild' && m.zones.wild.playing; }, null, { timeout: 30_000 });
  // powrót – znów gra
  await page.evaluate(() => window.__game!.place(640, 760));
  await page.waitForFunction(() => window.__game!.music().playing, null, { timeout: 15_000 });
  expect(errors).toEqual([]);
});
