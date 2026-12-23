import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('zlecenia Walle\'a i Gorma, dziennik z nawigacją, mapa odkrywana chodzeniem', async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Zleceniobiorca', 'orc', 'hunter');
  await page.evaluate(() => window.__game!.peace(true));
  const btn = (t: string | RegExp) => page.locator('.qdialog.on .qbtn', { hasText: t });
  const inv = () => page.evaluate(() => window.__game!.inv());
  // Walle: trzy zlecenia
  for (const [name, id] of [['Claws at the Gates', 'beasts'], ['Smoke on the Horizon', 'camps'], ['A Round for the Guard', 'ales']]) {
    await page.evaluate(() => window.__game!.talkTo('Walle'));
    await btn(name).click();
    await btn('Accept').click();
    await expect(page.locator(`.qtracker[data-q="${id}"]`)).toContainText(name);
  }
  // Gorm: 15 pni → stalowa siekiera i 300 PD ścinania
  await page.evaluate(() => window.__game!.talkTo('Gorm the Woodcutter'));
  await btn('Accept').click();
  await page.evaluate(() => { for (let i = 0; i < 15; i++) window.__game!.addMat(i % 2 ? 'wood' : 'oak_wood'); });
  await expect(page.locator('.qtracker[data-q="logs"]')).toContainText('Bring the logs');
  await page.evaluate(() => window.__game!.talkTo('Gorm the Woodcutter'));
  await btn('Take the reward').click();
  expect((await inv()).bag).toContain('axe2');
  expect((await inv() as unknown as { mats: Record<string, number> }).mats).toMatchObject({ wood: 0, oak_wood: 0 });
  // obozy: nagroda z rzadką bronią łowcy
  await page.evaluate(() => window.__game!.quests('count', 'camps', { 0: 3, 1: 3, 2: 3 }));
  const g0 = (await inv()).gold;
  await page.evaluate(() => window.__game!.talkTo('Walle'));
  await btn('Smoke on the Horizon (done!)').click();
  await btn('Take the reward').click();
  expect((await inv()).gold).toBe(g0 + 1000);
  expect((await inv()).bag).toContain('bow3');
  // karczmarz sprzedaje ale
  const door = (await page.evaluate(() => window.__game!.door('tavern')))!;
  await page.evaluate(([u, v]) => { window.__game!.place(u, v + 30); window.__game!.goTo(u, v); }, [door.u, door.v]);
  await page.waitForFunction(() => window.__game!.cell().name.endsWith('Inn') && !window.__game!.busy(), null, { timeout: 40_000 });
  await page.evaluate(() => { window.__game!.place(120, 140); window.__game!.talkToMerchant(); });
  await expect(page.locator('.qdialog.on')).toContainText('Bogumił');
  await btn('Buy ale').click();
  await expect(page.locator('.shop .shead')).toContainText('Bogumił');
  await page.locator('.shop [data-buy="ale"]').dragTo(page.locator('.shop .scart .sgrid'));
  await page.locator('.shop .sqty .qok').click();
  await expect(page.locator('.shop .scart .stotal')).toContainText('20 gold');
  await page.screenshot({ path: 'test-results/karczmarz_ale.png' });
  const gold = (await inv()).gold;
  await page.locator('.shop .sbuy').click();
  await expect.poll(async () => (await inv()).gold).toBe(gold - 20);
  await page.locator('.shop .sclose').click();
  // ale: bez kufla nic, z kuflami – każdy strażnik po jednym
  await page.evaluate(() => { for (let i = 0; i < 10; i++) window.__game!.addMat('ale'); for (let i = 0; i < 10; i++) { window.__game!.quests('ale', i); window.__game!.quests('ale', i); } });
  expect(await page.evaluate(() => window.__game!.quests().ready.ales)).toBe(true);
  // dziennik: schowanie z listy i nawigacja
  await page.keyboard.press('j');
  // zakładki: w toku (zlecenia Walle'a bez oddanego) i zrealizowane
  const tab = (t: string) => page.locator(`.questlog.open .qltab[data-tab="${t}"]`);
  await expect(tab('active')).toHaveText('Active (2)');
  await expect(page.locator('.questlog.open .qlrow')).toHaveCount(2);
  await tab('done').click();
  await expect(page.locator('.questlog.open .qlrow')).toHaveCount(2);
  await expect(page.locator('.questlog.open .qlrow[data-q="logs"].done')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/questlog_done.png' });
  await tab('active').click();
  await page.locator('.qlrow[data-q="beasts"] .qlbox').click();
  await expect(page.locator('.qtracker[data-q="beasts"]')).toHaveCount(0);
  await page.locator('.qlrow[data-q="ales"] .qlname').click();
  await page.locator('.qlbtn.nav').click();
  await page.waitForFunction(() => window.__game!.quests().arrows);
  await page.screenshot({ path: 'test-results/questlog.png' });
  // mapa: większość zakryta, cele zadań (wilki, szkielety, Walle) widoczne mimo to
  await page.keyboard.press('m');
  await expect(page.locator('.questlog.open')).toHaveCount(0);
  await expect(page.locator('.map.open .wmpoi.quest')).toHaveCount(7);
  await expect(page.locator('.map .wmpoi.danger')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/mapa_odkrywana.png' });
  await page.evaluate(() => window.__game!.quests('reveal', [2560, 1280], 6000));
  await expect(page.locator('.map .wmpoi.danger').first()).toBeAttached();
  expect(errors).toEqual([]);
});

test('mur zasłania strzały i czary, z muru strzela się dalej; oaza leczy i daje Zwinność', async ({ page }) => {
  test.setTimeout(420_000);
  await enterGame(page, 'Lucznik', 'elf', 'hunter');
  await page.evaluate(() => window.__game!.peace(true));
  await page.waitForFunction(() => window.__game!.mobs().some((m) => m.kind === 'wolf'));
  const id = await page.evaluate(() => window.__game!.mobs().find((m) => m.kind === 'wolf')!.id);
  const hp = () => page.evaluate((i) => window.__game!.mobs().find((m) => m.id === i)?.hp ?? 0, id);
  const shoot = (u: number, v: number, mv: number) => page.evaluate(([i, a, b, c]) => { window.__game!.place(a, b); window.__game!.moveMob(i, a, c); window.__game!.attack(i); }, [id, u, v, mv]);
  const h0 = await hp();
  for (let i = 0; i < 12; i++) { await shoot(430, 120, -20); await page.waitForTimeout(250); }
  expect(await hp()).toBe(h0);
  await expect.poll(async () => { await shoot(430, 56, -90); return hp(); }, { timeout: 120_000, intervals: [250] }).toBeLessThan(h0);
  // oaza
  const agi = await page.evaluate(() => window.__game!.attrs().agi);
  await page.evaluate(() => window.__game!.warp(1, 9, 890, 220));
  await page.waitForFunction(() => window.__game!.cell().cy === 9 && !window.__game!.busy(), null, { timeout: 60_000 });
  await page.evaluate(() => window.__game!.hurt(40));
  await expect.poll(() => page.evaluate(() => { const v = window.__game!.vitals(); return v.hp >= v.hpMax - 1; }), { timeout: 120_000 }).toBe(true);
  expect(await page.evaluate(() => window.__game!.attrs().agi)).toBe(agi + 10);
  await page.screenshot({ path: 'test-results/oaza.png' });
});
