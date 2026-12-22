import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

const sf = (page: Page, cmd: string, a?: unknown) => page.evaluate(([c, x]) => window.__game!.sf(c as string, x), [cmd, a] as const);
const state = (page: Page) => sf(page, 'state') as Promise<Record<string, unknown>>;
/** wybór w oknie rozmowy questu */
const choose = async (page: Page, label: string) => {
  await page.locator('.qdialog.on .qbtn', { hasText: label }).first().click();
};
/** przejście przez drzwi wnętrza (portal) i czekanie na wczytanie */
async function enter(page: Page, key: string, suffix: string) {
  const d = (await page.evaluate((k) => window.__game!.door(k), key))!;
  // piętro karczmy: portal u góry schodów – start u ich stóp
  const from = key === 'tavern_up' ? [292, 14] : [d.u, d.v + 26];
  await page.evaluate(([u, v, fu, fv]) => { window.__game!.place(fu, fv); window.__game!.goTo(u, v); }, [d.u, d.v, from[0], from[1]]);
  await page.waitForFunction((s) => window.__game!.cell().name.endsWith(s) && !window.__game!.busy(), suffix, { timeout: 40_000 });
}

test('quest „The Stone Face”: Liwia, Amara, Walle, Tyson, Ellie, Hanka, woźnica, Mitrandus, mikstura u Mailo', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Stoneface');
  await page.evaluate(() => window.__game!.peace(true));
  // przed księgą Liwia mówi o księdze; po – proponuje kamienną twarz
  await sf(page, 'liwiaDone');
  await page.evaluate(() => window.__game!.talkTo('Liwia'));
  await expect(page.locator('.qdialog.on')).toContainText('stone face');
  await page.screenshot({ path: 'test-results/sf_liwia.png' });
  await choose(page, "I'll help");
  await choose(page, 'I will');
  expect((await state(page)).stage).toBe('active');
  await expect(page.locator('.qtracker[data-q="stoneface"]')).toContainText('Ask Amara');
  // Amara → Walle
  await page.evaluate(() => window.__game!.talkTo('Amara'));
  await expect(page.locator('.qdialog.on')).toContainText('coachman');
  await choose(page, 'Thank you');
  await page.evaluate(() => window.__game!.talkTo('Walle'));
  await choose(page, 'Thank you, commander');
  expect(await state(page)).toMatchObject({ amara: true, walle: true });
  // karczma: Ellie odmawia, Hanka radzi kwiaty; piętro: Tyson
  await enter(page, 'tavern', 'Inn');
  await enter(page, 'tavern_up', 'Rooms');
  await sf(page, 'talkStaff', 'Tyson');
  await expect(page.locator('.qdialog.on')).toContainText('bread, a fish');
  await choose(page, 'Deal');
  await page.evaluate(() => { window.__game!.place(40, 160); window.__game!.goTo(14, 160); });
  await page.waitForFunction(() => window.__game!.cell().name.endsWith('Inn') && !window.__game!.busy(), null, { timeout: 40_000 });
  const el = (await page.evaluate(() => window.__game!.staff().find((x) => x.name.startsWith('Ellie'))))!;
  await page.evaluate(([u, v]) => window.__game!.place(u + 80, v + 20), [el.u, el.v]);
  await sf(page, 'talkStaff', 'Ellie');
  await expect(page.locator('.qdialog.on')).toContainText('Another drunk!?');
  await page.screenshot({ path: 'test-results/sf_ellie_odmawia.png' });
  await choose(page, 'Sorry');
  await sf(page, 'talkStaff', 'Hanka');
  await choose(page, 'Thanks, Hanka');
  await page.evaluate(() => window.__game!.addMat('flowers'));
  await sf(page, 'talkStaff', 'Ellie');
  await choose(page, 'Throw flowers');
  await choose(page, 'Trade');
  expect(await sf(page, 'shop')).toMatchObject({ open: true, ellie: true });
  await page.screenshot({ path: 'test-results/sf_ellie_handel.png' });
  await sf(page, 'closeShop');
  // zakupy (jak po handlu): tytoń, chleb, ryba
  await page.evaluate(() => { for (const m of ['tobacco', 'bread', 'fish']) window.__game!.addMat(m); });
  await enter(page, 'tavern_up', 'Rooms');
  await sf(page, 'talkStaff', 'Tyson');
  await choose(page, 'Give bread, fish and tobacco');
  await choose(page, 'Enter the room');
  await page.waitForFunction(() => (window.__game!.sf('room') as { inside: boolean }).inside && !window.__game!.busy(), null, { timeout: 20_000 });
  // woźnica od razu krzyczy
  await expect(page.locator('.qdialog.on')).toContainText('MITRANDUS');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/sf_woznica.png' });
  await choose(page, 'Leave him be');
  expect(await sf(page, 'coachBed')).toBe('bed_coach_lie');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/sf_pokoj_przed.png' });
  expect(await page.evaluate(() => window.__game!.interactLabel())).toMatch(/coachman|Leave the room/);
  // Mitrandus: przepis; składniki z mapy: muchomor na cmentarzysku, jagody w lesie
  await page.evaluate(() => { window.__game!.place(409, 104); });
  await page.keyboard.press('f');
  await page.waitForFunction(() => !(window.__game!.sf('room') as { inside: boolean }).inside && !window.__game!.busy(), null, { timeout: 20_000 });
  await page.evaluate(() => { window.__game!.place(40, 160); window.__game!.goTo(14, 160); });
  await page.waitForFunction(() => window.__game!.cell().name.endsWith('Inn') && !window.__game!.busy(), null, { timeout: 40_000 });
  await page.evaluate(() => { window.__game!.place(414, 360); window.__game!.goTo(414, 372); });
  await page.waitForFunction(() => window.__game!.cell().name === 'Stilden' && !window.__game!.busy(), null, { timeout: 40_000 });
  const m = (await page.evaluate(() => window.__game!.folk().find((f) => f.name === 'Mitrandus')))!;
  await page.evaluate(([u, v]) => window.__game!.place(u + 30, v), [m.u, m.v]);
  await page.evaluate(() => window.__game!.talkTo('Mitrandus'));
  await choose(page, 'I will bring them');
  expect((await state(page)).recipe).toBe(true);
  await page.evaluate(() => window.__game!.warp(-1, 3, 600, 200));
  await page.waitForFunction(() => (window.__game!.sf('forage') as { kind: string }[]).some((r) => r.kind === 'toad'), null, { timeout: 30_000 });
  const refs = await sf(page, 'forage') as { kind: string; u: number; v: number; cx: number; cy: number }[];
  const t = refs.find((r) => r.kind === 'toad')!;
  await page.evaluate(([cx, cy, u, v]) => window.__game!.warp(cx, cy, u + 20, v + 20), [t.cx, t.cy, t.u, t.v]);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/sf_muchomory.png' });
  expect(await page.evaluate(() => window.__game!.interactLabel())).toBe('Pick the purple toadstool');
  await page.keyboard.press('f');
  const b = (await sf(page, 'forage') as typeof refs).find((r) => r.kind === 'berry')!;
  // podejście z kilku stron – od strony drzewa F wybiera ścinanie (najbliższy cel)
  let lbl = '';
  for (const [du, dv] of [[24, 24], [-24, 24], [24, -24], [-24, -24]]) {
    await page.evaluate(([cx, cy, u, v]) => window.__game!.warp(cx, cy, u, v), [b.cx, b.cy, b.u + du, b.v + dv]);
    await page.waitForTimeout(600);
    lbl = await page.evaluate(() => window.__game!.interactLabel()) ?? '';
    if (lbl === 'Pick red berries') break;
  }
  expect(lbl).toBe('Pick red berries');
  await page.keyboard.press('f');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/sf_jagody.png' });
  const mats = await page.evaluate(() => window.__game!.mats());
  expect([mats.toadstool, mats.berries]).toEqual([1, 1]);
  // butelka od Amary, mikstura u Mailo
  await page.evaluate(() => window.__game!.addMat('bottle'));
  await page.evaluate(() => window.__game!.warp(1, 1, 640, 700));
  await enter(page, 'shop', 'Shop');
  await sf(page, 'talkStaff', 'Mailo');
  await choose(page, 'Brew the Calming Draught');
  expect((await page.evaluate(() => window.__game!.mats())).calm_draught).toBe(1);
  await choose(page, 'Thank you');
  await expect(page.locator('.qtracker[data-q="stoneface"]')).toContainText('coachman');
  // podanie mikstury → woźnica siada, część w mieście skończona
  await page.evaluate(() => { window.__game!.place(290, 210); window.__game!.goTo(290, 222); });
  await page.waitForFunction(() => window.__game!.cell().name === 'Stilden' && !window.__game!.busy(), null, { timeout: 40_000 });
  await enter(page, 'tavern', 'Inn');
  await enter(page, 'tavern_up', 'Rooms');
  await sf(page, 'talkStaff', 'Tyson');
  await choose(page, 'Enter the room');
  await page.waitForFunction(() => (window.__game!.sf('room') as { inside: boolean }).inside && !window.__game!.busy(), null, { timeout: 20_000 });
  const exp0 = (await page.evaluate(() => window.__game!.player())).exp;
  const r = (await sf(page, 'room') as { room: { bed: [number, number] } }).room;
  await page.evaluate(([u, v]) => window.__game!.place(u + 30, v + 40), r.bed);
  await page.keyboard.press('f');
  await choose(page, 'Give him the Calming Draught');
  await expect(page.locator('.qdialog.on')).toContainText('Shadow Pass');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/sf_woznica_siedzi.png' });
  expect(await sf(page, 'coachBed')).toBe('bed_coach_sit');
  expect(await state(page)).toMatchObject({ stage: 'town', coach: 2 });
  expect((await page.evaluate(() => window.__game!.player())).exp).toBeGreaterThan(exp0);
  await choose(page, 'Rest now');
  await expect(page.locator('.qtracker[data-q="stoneface"]')).toContainText('Tell Liwia');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/sf_pokoj_po.png' });
  expect(errors).toEqual([]);
});
