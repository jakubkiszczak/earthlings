import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

const mount = (p: Page, a?: 'toggle' | 'gallop') => p.evaluate((x) => window.__game!.mount(x), a);
const field = async (p: Page, cx: number, cy: number, u: number, v: number) => {
  await p.evaluate(([a, b, c, d]) => { window.__game!.peace(true); return window.__game!.warp(a, b, c, d); }, [cx, cy, u, v]);
  await p.waitForFunction(([a, b]) => window.__game!.cell().cx === a && window.__game!.cell().cy === b && !window.__game!.busy(), [cx, cy], { timeout: 60_000 });
};

test('koń: od 25 poziomu, kłus zamiast skoku i uniku, walka z siodła dopiero po nauce', async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Jezdziec', 'human', 'warrior');
  await field(page, 1, 9, 400, 900);
  await page.keyboard.press('g');
  expect((await mount(page)).riding).toBeNull();                                  // 1. poziom – za wcześnie
  await page.evaluate(() => window.__game!.exp(3_000_000));
  await page.keyboard.press('g');
  await expect.poll(async () => (await mount(page)).riding).toEqual({ kind: 'horse', canter: false });
  await page.waitForFunction(() => window.__game!.heroFrame().includes('~'));      // jeździec w siodle (nogi rysuje koń)
  // bez umiejętności: cios nie wychodzi
  await page.mouse.move(700, 400);
  await page.mouse.down(); await page.waitForTimeout(400); await page.mouse.up();
  expect(await page.evaluate(() => window.__game!.heroFrame())).not.toContain('atk');
  expect(await page.evaluate(() => window.__game!.learn('horseman'))).toBe(true);
  await page.mouse.down();
  await page.waitForFunction(() => /_(atk|pow|swing)/.test(window.__game!.heroFrame()), null, { timeout: 30_000 });
  await page.mouse.up();
  expect((await mount(page)).riding).not.toBeNull();
  // spacja – kłus (nie skok), raz na 10 s
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__game!.mount().riding?.canter === true);
  expect((await mount(page)).cd).toBeGreaterThan(5);
  await page.waitForFunction(() => window.__game!.mount().riding?.canter === false, null, { timeout: 60_000 });
  // siad – zsiada
  await page.keyboard.press('x');
  await expect.poll(async () => (await mount(page)).riding).toBeNull();
  expect(errors).toEqual([]);
});

test('półolbrzym nie jeździ, a drzewo wyrywa raz na 30 s', async ({ page }) => {
  test.setTimeout(420_000);
  await enterGame(page, 'Olbrzymek', 'halfgiant', 'halfgiant');
  await page.evaluate(() => window.__game!.exp(3_000_000));
  await field(page, 0, 1, 900, 640);
  expect((await mount(page, 'toggle')).riding).toBeNull();
  type G = { craft(a: string, b?: string): { held: boolean; pulling: boolean }; chopNearest(): boolean };
  const held = (on: boolean) => page.waitForFunction((x) => (window.__game as unknown as G).craft('uproot').held === x, on, { timeout: 150_000 });
  await page.evaluate(() => (window.__game as unknown as G).chopNearest());
  await held(true);
  await page.keyboard.press('f');
  await held(false);
  await page.evaluate(() => (window.__game as unknown as G).chopNearest());
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => { const s = (window.__game as unknown as G).craft('uproot'); return s.held || s.pulling; })).toBe(false);
});

test('obrót widoku nie przerywa ścinania ani drogi; z drzewa wypada 1–3 kłód do podniesienia', async ({ page }) => {
  test.setTimeout(420_000);
  await enterGame(page, 'Drwalka', 'human', 'warrior');
  await field(page, 0, 1, 900, 640);
  await page.evaluate(() => window.__game!.give('axe'));
  expect(await page.evaluate(() => window.__game!.chopNearest())).toBe(true);
  await page.waitForFunction(() => (window.__game!.chopState() as { p: number; path: number }).p > 0.1, null, { timeout: 60_000 });
  const p0 = await page.evaluate(() => (window.__game!.chopState() as { p: number; path: number }).p);
  await page.keyboard.press('.');
  await page.waitForFunction(() => window.__game!.rot() !== 0 && !window.__game!.busy(), null, { timeout: 60_000 });
  await page.waitForFunction((p) => (window.__game!.chopState() as { p: number; path: number }).p > p, p0, { timeout: 30_000 });
  // kłody leżą obok pnia, na przechodnim polu; wejście na nie je podnosi
  const wood = () => page.evaluate(() => (window.__game!.inv() as unknown as { mats: Record<string, number> }).mats.wood ?? 0);
  const logs = () => page.evaluate(() => window.__game!.drops().filter((d) => d.item === 'wood'));
  const w0 = await wood();
  await page.waitForFunction((w) => window.__game!.drops().some((d) => d.item === 'wood') || ((window.__game!.inv() as unknown as { mats: Record<string, number> }).mats.wood ?? 0) > w, w0, { timeout: 90_000 });
  // jeden odczyt: kłoda podniesiona między dwoma liczyłaby się podwójnie
  const total = await page.evaluate((w) => window.__game!.drops().filter((d) => d.item === 'wood').length + ((window.__game!.inv() as unknown as { mats: Record<string, number> }).mats.wood ?? 0) - w, w0);
  expect(total).toBeGreaterThanOrEqual(1);
  expect(total).toBeLessThanOrEqual(3);
  for (let i = 0; i < 6 && (await logs()).length; i++) {
    const d = (await logs())[0];
    await page.evaluate(([u, v]) => window.__game!.place(u, v), [d.u, d.v]);
    await expect.poll(async () => (await logs()).some((x) => x.id === d.id), { timeout: 20_000 }).toBe(false);
  }
  expect((await wood()) - w0).toBe(total);
  // droga po kliknięciu trwa mimo obrotu
  await page.evaluate(() => { const h = window.__game!.player() as unknown as { u: number; v: number }; window.__game!.goTo(h.u + 200, h.v); });
  if (await page.evaluate(() => (window.__game!.chopState() as { p: number; path: number }).path) > 0) {
    const r0 = await page.evaluate(() => window.__game!.rot());
    await page.keyboard.press('.');
    await page.waitForFunction((r) => window.__game!.rot() !== r, r0, { timeout: 60_000 });
    expect(await page.evaluate(() => (window.__game!.chopState() as { p: number; path: number }).path)).toBeGreaterThan(0);
  }
});

test('obrót widoku nie przerywa rzucania czaru', async ({ page }) => {
  test.setTimeout(300_000);
  await enterGame(page, 'Zaklinacz', 'human', 'wizard');
  await field(page, 1, 9, 400, 900);
  await page.mouse.move(700, 400);
  await page.evaluate(() => window.__game!.skill(0));                               // Firebolt – długie rzucanie (bez wskazywania celu)
  await page.waitForFunction(() => window.__game!.casting());
  await page.keyboard.press('.');
  await page.waitForFunction(() => window.__game!.rot() !== 0 && !window.__game!.busy(), null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.__game!.casting())).toBe(true);
  await expect(page.locator('.floats')).not.toContainText('interrupted');
});
