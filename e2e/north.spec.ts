import { expect, test, type Page } from '@playwright/test';
import { enterGame, keepAlive } from './helpers';

const north = (page: Page, cmd: string, a?: number) => page.evaluate(([c, x]) => window.__game!.north(c as string, x as number | undefined), [cmd, a] as const);
type G = { id: number; order: number; dormant: boolean; waking: boolean; state: string };
const golems = (page: Page) => north(page, 'golems') as Promise<G[]>;
/** golemy „w walce”: budzą się, gonią albo wracają (nie posąg i nie gruz) */
const awake = (gs: G[]) => gs.filter((g) => !g.dormant && g.state !== 'dead');

test('północ: wąwóz z Meadows, Spider Hollows z pająkami, noc w Przesmyku, golemy budzą się po kolei', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Northman');
  await page.evaluate(() => window.__game!.peace(true));

  // Meadows → wąwozem przez klif do Spider Hollows (przejście przez krawędź komórki)
  await page.evaluate(() => window.__game!.warp(1, -1, 640, 60));
  await page.waitForFunction(() => window.__game!.cell().name === 'Meadows' && !window.__game!.busy());
  await page.evaluate(() => window.__game!.goTo(642, -60));
  await page.waitForFunction(() => window.__game!.cell().name === 'Spider Hollows', null, { timeout: 60_000 });
  await page.screenshot({ path: 'test-results/north_gorge.png' });

  // pająki w legowiskach (3 rodzaje), stałe miejsca z world.json
  await expect.poll(async () => ((await north(page, 'spiders')) as unknown[]).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(16);   // potwory stają klatkę po wczytaniu komórki
  const sp = (await north(page, 'spiders')) as { variant: string }[];
  expect(sp.length).toBeGreaterThanOrEqual(16);
  expect(new Set(sp.map((s) => s.variant))).toEqual(new Set(['venom', 'cave', 'crystal']));
  await page.evaluate(() => window.__game!.place(380, 1110));
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/north_spiders.png' });
  // wschodni kraniec Hollows: urwisko w mgle (zasłona + tło mgły zamiast gwiazd)
  await page.evaluate(() => window.__game!.place(1040, 840));
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/north_edge_fog.png' });
  await page.evaluate(() => window.__game!.place(380, 1110));
  // ugryzienie pająka jadowitego zatruwa
  await page.evaluate(() => window.__game!.peace(false));
  await keepAlive(page);
  await page.evaluate(() => window.__game!.place(250, 1060));
  // najbliższy pająk tuż przy bohaterze – ugryzienie bez czekania na podejście (wolne maszyny CI)
  await page.evaluate(() => {
    const g = window.__game!, h = g.hero();
    const s = (g.north('spiders') as { id: number; u: number; v: number }[]).sort((a, b) => Math.hypot(a.u - h.u, a.v - h.v) - Math.hypot(b.u - h.u, b.v - h.v))[0];
    g.moveMob(s.id, h.u + 22, h.v);
  });
  await page.waitForFunction(() => (window.__game!.north('poison') as number) > 0, null, { timeout: 60_000 });
  await page.evaluate(() => window.__game!.peace(true));

  // noc: na Meadows i u wylotu wąwozu dzień, ok. 7 kratek w głąb wąwozu (Spider Hollows) noc – cała północ
  await page.evaluate(() => window.__game!.warp(1, -1, 640, 300));
  await page.waitForFunction(() => window.__game!.cell().name === 'Meadows' && !window.__game!.busy());
  expect(await north(page, 'night')).toBe(0);
  await page.evaluate(() => window.__game!.place(640, 60));
  expect(await north(page, 'night')).toBe(0);
  await page.evaluate(() => window.__game!.warp(1, -2, 640, 640));
  await page.waitForFunction(() => window.__game!.cell().name === 'Spider Hollows' && !window.__game!.busy());
  expect(await north(page, 'night')).toBe(1);
  await page.evaluate(() => window.__game!.warp(1, -3, 620, 680));
  await page.waitForFunction(() => window.__game!.cell().name === 'Shadow Pass' && !window.__game!.busy());
  await page.evaluate(() => window.__game!.place(640, 380));
  expect(await north(page, 'night')).toBe(1);

  // golemy: pięć posągów; budzi się tylko pierwszy w kolejności, do którego podszedł bohater – jeden naraz
  await expect.poll(async () => (await golems(page)).length, { timeout: 15_000 }).toBe(5);
  let gs = await golems(page);
  expect(gs.length).toBe(5);
  expect(gs.every((g) => g.dormant)).toBe(true);
  await page.evaluate(() => window.__game!.peace(false));
  await page.evaluate(() => window.__game!.place(545, 285));
  await page.waitForFunction(() => (window.__game!.north('golems') as G[]).some((g) => !g.dormant), null, { timeout: 10_000 });
  gs = await golems(page);
  expect(awake(gs).map((g) => g.order)).toEqual([0]);
  await page.waitForFunction(() => (window.__game!.north('golems') as G[]).some((g) => g.state === 'chase'), null, { timeout: 10_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/north_pass.png' });
  // pierwszy rozbity → budzi się następny (drugi posąg jest w zasięgu)
  await north(page, 'kill', gs.find((g) => g.order === 0)!.id);
  await page.waitForFunction(() => (window.__game!.north('golems') as G[]).some((g) => g.order === 1 && !g.dormant), null, { timeout: 10_000 });
  gs = await golems(page);
  expect(awake(gs).map((g) => g.order)).toEqual([1]);
  expect(gs.find((g) => g.order === 0)!.state).toBe('dead');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/north_pass2.png' });

  expect(errors).toEqual([]);
});
