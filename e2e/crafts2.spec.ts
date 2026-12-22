import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

type G = { craft(cmd: string, a?: unknown): unknown };
const ready = (page: import('@playwright/test').Page) => page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });

test('kuźnia, górnictwo, stocznia, łódź i statek-widmo', async ({ page }) => {
  test.setTimeout(330_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Szkutnik');
  await page.evaluate(() => window.__game!.peace(true));

  // kuźnia przy bramie południowej: kowadło – gwoździe ze sztaby
  const anvil = await page.evaluate(() => (window.__game as unknown as G).craft('spot', 'forge:anvil') as { cx: number; cy: number; u: number; v: number });
  await page.evaluate((s) => window.__game!.warp(s.cx, s.cy, s.u, s.v - 20), anvil);
  await ready(page);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__game!.interactLabel())).toMatch(/Golin|anvil|Smelt/);
  await page.evaluate(() => { window.__game!.addMat('iron_bar'); (window.__game as unknown as G).craft('anvil'); (window.__game as unknown as G).craft('smithAct', 'forge:nails'); });
  await expect(page.locator('.mgsmith')).toContainText('FORGING: IRON NAILS');
  await page.screenshot({ path: 'test-results/kowadlo.png' });
  for (let i = 0; i < 8; i++) await page.evaluate(() => (window.__game as unknown as G).craft('smithHit'));
  await expect(page.locator('.mgsmith')).toContainText('FORGED!');
  expect(await page.evaluate(() => window.__game!.mats().nails)).toBeGreaterThanOrEqual(50);
  await page.evaluate(() => (window.__game as unknown as G).craft('smithClose'));

  // palenisko: 8 rud → 2 sztaby
  await page.evaluate(() => { for (let i = 0; i < 8; i++) window.__game!.addMat('iron_ore'); (window.__game as unknown as G).craft('smelt'); });
  await page.waitForFunction(() => window.__game!.mats().iron_bar === 2, null, { timeout: 30_000 });

  // stocznia w porcie: zapłata, 4 etapy, łódź w plecaku
  const yard = await page.evaluate(() => (window.__game as unknown as G).craft('spot', 'port:shipyard') as { cx: number; cy: number; u: number; v: number });
  await page.evaluate((s) => window.__game!.warp(s.cx, s.cy, s.u, s.v - 30), yard);
  await ready(page);
  await page.evaluate(() => {
    const gm = window.__game!;
    gm.setGold(500);
    for (let i = 0; i < 20; i++) gm.addMat('wood');
    for (let i = 0; i < 10; i++) gm.addMat('nails');
    gm.addMat('tar'); gm.addMat('tar');
    (gm as unknown as G).craft('yard');
    (gm as unknown as G).craft('yardAct', 'build');
  });
  await expect(page.locator('.mgship')).toContainText('STAGE 1: RIBS');
  await page.screenshot({ path: 'test-results/stocznia.png' });
  const st = await page.evaluate(() => { const c = (window.__game as unknown as G); for (let i = 0; i < 4; i++) c.craft('yardCheat', 95); return c.craft('yard?') as { mode: string; cls: number }; });
  expect(st).toMatchObject({ mode: 'result', cls: 3 });
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('bag'))).toContain('rowboat4');
  expect(await page.evaluate(() => window.__game!.crafting().shipbuilding.exp)).toBe(1500);
  await page.evaluate(() => (window.__game as unknown as G).craft('yardAct', 'take'));

  // łódź: rozłożenie nad wodą (10 s), pływanie, rozpad – zwój przepada, bohater w wodzie
  await page.evaluate((s) => window.__game!.warp(s.cx, s.cy, s.u - 60, s.v + 40), yard);
  await ready(page);
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('boatClick'))).toBe(true);
  await page.evaluate(() => (window.__game as unknown as G).craft('boatTime', 9.9));
  // zwój rozwinięty – łódź pusta przy brzegu; wsiadanie przytrzymaniem F
  await page.waitForFunction(() => ((window.__game as unknown as G).craft('boat') as { state: string }).state === 'moored', null, { timeout: 10_000 });
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('boat'))).toMatchObject({ boating: false });
  await page.evaluate(() => (window.__game as unknown as G).craft('boatHold', 'board'));
  await page.waitForFunction(() => ((window.__game as unknown as G).craft('boat') as { state: string }).state === 'on', null, { timeout: 10_000 });
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('boat'))).toMatchObject({ boating: true, hpMax: 280 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/lodz.png' });
  await page.evaluate(() => (window.__game as unknown as G).craft('boatDamage', 999));
  await page.waitForFunction(() => !((window.__game as unknown as G).craft('bag') as string[]).includes('rowboat4'), null, { timeout: 10_000 });
  expect(await page.evaluate(() => window.__game!.swimming())).toBe(true);

  // statek-widmo (Open Sea, za mgłą): wejście, skrzynia kapitana
  await page.evaluate(() => window.__game!.warp(2, 6, 594, 950));
  await ready(page);
  await page.waitForTimeout(400);              // portal uzbraja się, gdy gra zobaczy bohatera poza nim
  await page.evaluate(() => window.__game!.place(604, 912));
  await page.waitForFunction(() => window.__game!.cell().name === 'The Ghost Ship' && !window.__game!.busy(), null, { timeout: 60_000 });
  await page.evaluate(() => window.__game!.place(470, 70));
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__game!.interactLabel())).toBe("Open the captain's chest");
  await page.screenshot({ path: 'test-results/wrak.png' });
  await page.keyboard.press('f');
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('bag'))).toEqual(expect.arrayContaining(['spyglass', 'sword3', 'sea_map']));

  // górnictwo: kilof, kopanie najbliższego złoża (minigierka trafiona – 2× szybciej)
  // złoże najbliżej miasta (dalsze komórki w headless mają niski FPS – kopanie trwa wtedy dłużej)
  const ore = await page.evaluate(() => ((window.__game as unknown as G).craft('ores') as { gu: number; gv: number }[])
    .sort((a, b) => Math.hypot(a.gu - 1920, a.gv - 1920) - Math.hypot(b.gu - 1920, b.gv - 1920))[0]);
  await page.evaluate((o) => window.__game!.warp(Math.floor(o.gu / 1280), Math.floor(o.gv / 1280), o.gu - Math.floor(o.gu / 1280) * 1280 + 30, o.gv - Math.floor(o.gv / 1280) * 1280 + 30), ore);
  await ready(page);
  await page.evaluate(() => window.__game!.give('pick'));
  expect(await page.evaluate(() => (window.__game as unknown as G).craft('mineNearest'))).toBe(true);
  await page.waitForFunction(() => (window.__game as unknown as G).craft('mineState') != null, null, { timeout: 20_000 });
  await page.waitForFunction(() => (window.__game!.mats().iron_ore ?? 0) >= 1, null, { timeout: 120_000 });
  expect(errors).toEqual([]);
});
