import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { riverAt } from '../src/logic/barges';
import type { WorldInfo } from '../src/types';
import { enterGame } from './helpers';

const craft = (page: Page, c: string, a?: unknown) => page.evaluate(([k, x]) => (window.__game as unknown as { craft(c: string, a: unknown): unknown }).craft(k as string, x), [c, a]);
const cell = (page: Page) => page.evaluate(() => window.__game!.cell().name);
const ready = (page: Page, name: string) => page.waitForFunction((n) => window.__game!.cell().name === n && !window.__game!.busy(), name, { timeout: 60_000 });
function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

test('zwój Tornemii przenosi do stolicy; mapa miasta; Loftus wyjmuje duszę za 10 000 i odsyła do Stilden', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page);
  await enterGame(page, 'Stoliczny');
  await page.evaluate(() => { const g = window.__game!; g.peace(true); g.give('helm2+soul_wolf'); });
  await craft(page, 'tornemiaScroll', 'give');
  expect(await craft(page, 'tornemiaScroll', 'read')).toBe(1);
  await craft(page, 'townScroll', 'time');
  await ready(page, 'Tornemia');
  expect(await craft(page, 'tornemiaScroll')).toBe(0);
  expect(await craft(page, 'city')).toEqual({ on: true, crossbows: 16, guards: 14, area: 'tornemia' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/tornemia_plac.png' });
  await page.evaluate(() => window.__game!.quests('reveal', [54400, 1920], 2000));
  await page.keyboard.press('m');
  await expect(page.locator('.map.open .wmpoi[data-name="Royal Palace"]')).toHaveCount(1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tornemia_mapa.png' });
  await page.keyboard.press('m');
  // Loftus przy moście pałacu
  await page.evaluate(async () => { const g = window.__game! as unknown as { warp(a: number, b: number, u: number, v: number): Promise<void>; setGold(n: number): void }; await g.warp(42, 1, 787, 1290); g.setGold(12_000); });
  await ready(page, 'Tornemia');
  await page.waitForTimeout(500);
  await page.keyboard.press('f');
  const win = page.locator('.loftus');
  await expect(win).toBeVisible();
  await expect(win).toContainText('Wolf Soul');
  await page.screenshot({ path: 'test-results/tornemia_loftus.png' });
  await win.getByRole('button', { name: 'Remove' }).click();
  const ask = page.locator('.qtydlg.confirm');
  await expect(ask).toContainText('Remove the Wolf Soul from the');
  await ask.getByRole('button', { name: 'Yes' }).click();
  await expect(win).toContainText('None of your items holds a soul');
  await expect(win).toContainText('2,000');
  const inv = await page.evaluate(() => window.__game!.inv());
  expect(inv.bag).toContain('helm2');
  expect((inv as unknown as { mats: Record<string, number> }).mats.soul_wolf).toBe(1);
  await win.getByRole('button', { name: 'Send me to Stilden' }).click();
  await ready(page, 'Stilden');
  expect(errors).toEqual([]);
});

test('sklep z bronią, alchemik i karczma „Swan” z piętrem', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page);
  await enterGame(page, 'Kupiec');
  await page.evaluate(() => { const g = window.__game! as unknown as { peace(b: boolean): void; setGold(n: number): void }; g.peace(true); g.setGold(5000); });
  const go = async (cx: number, cy: number, u: number, v: number, off: [number, number], name: string) => {
    await page.evaluate(([a, b, x, y]) => (window.__game as unknown as { warp(a: number, b: number, u: number, v: number): Promise<void> }).warp(a, b, x, y), [cx, cy, u + off[0], v + off[1]]);
    await ready(page, 'Tornemia');
    await page.evaluate(([x, y]) => window.__game!.goTo(x, y), [u, v]);
    await page.waitForFunction(() => window.__game!.cell().name !== 'Tornemia' && !window.__game!.busy(), null, { timeout: 60_000 });
    expect(await cell(page)).toBe(name);
    await page.waitForTimeout(500);
  };
  await go(43, 1, 166.4, 342.4, [6, 40], 'The Crossed Blades');
  await page.evaluate(() => window.__game!.talkToMerchant());
  await page.waitForFunction(() => window.__game!.shopOpen(), null, { timeout: 30_000 });
  await expect(page.locator('.shop')).toContainText('Hadrian');
  await page.screenshot({ path: 'test-results/tornemia_bron.png' });
  await page.keyboard.press('Escape');
  await go(43, 1, 201.6, 828.8, [40, 6], 'The Green Alembic');
  await page.evaluate(() => window.__game!.talkToMerchant());
  await page.waitForFunction(() => window.__game!.shopOpen(), null, { timeout: 30_000 });
  await expect(page.locator('.shop')).toContainText('Scroll of Tornemia');
  await page.keyboard.press('Escape');
  await go(42, 2, 297.6, 326.4, [40, 6], 'The Gilded Swan');
  await page.screenshot({ path: 'test-results/tornemia_karczma.png' });
  expect(errors).toEqual([]);
});

test('targ w dwóch rzędach: siedmiu sprzedawców z różnym towarem; kusznik chodzi po murze; ławka na murze', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page);
  await enterGame(page, 'Targowy');
  await page.evaluate(() => { const g = window.__game! as unknown as { peace(b: boolean): void; setGold(n: number): void }; g.peace(true); g.setGold(500); });
  const warp = async (cx: number, cy: number, u: number, v: number) => {
    await page.evaluate(([a, b, x, y]) => (window.__game as unknown as { warp(a: number, b: number, u: number, v: number): Promise<void> }).warp(a, b, x, y), [cx, cy, u, v]);
    await ready(page, 'Tornemia');
    await page.waitForTimeout(400);
  };
  const goods: [number, number, string, string][] = [[332.8, 556, 'Posy Underbough', 'Apple'], [384, 556, 'Grukk Fishgut', 'Fish'], [435.2, 556, 'Maren', 'Bread'], [486.4, 556, 'Sylvaine', 'Rope'],
    [358.4, 831, 'Old Mortimer', 'Health Potion'], [409.6, 831, 'Brunna Claykiln', 'Empty Bottle'], [460.8, 831, 'Hurna Oakhide', 'Pickaxe']];
  for (const [u, v, who, what] of goods) {
    await warp(43, 1, u, v);
    if (who === 'Sylvaine') await page.screenshot({ path: 'test-results/tornemia_targ.png' });
    await page.keyboard.press('f');
    await expect(page.locator('.shop')).toContainText(what);
    await expect(page.locator('.shop')).toContainText(who);
    await page.keyboard.press('Escape');
  }
  // kusznik w tej komórce: po chwili jest gdzie indziej, wciąż na murze
  const bows = () => page.evaluate(() => window.__game!.folk().filter((f) => f.name === 'Crossbowman').map((f) => [f.u, f.v]));
  const a = await bows();
  await page.waitForFunction((p) => window.__game!.folk().filter((f) => f.name === 'Crossbowman').some((f, i) => Math.hypot(f.u - p[i][0], f.v - p[i][1]) > 20), a, { timeout: 60_000 });
  // ławka na murze: postać siada na koronie muru, a nie przy jego podnóżu
  await warp(43, 1, 1182, 961);
  const top = await page.evaluate(() => (window.__game as unknown as { hero(): { h: number } }).hero().h);
  expect(top).toBeGreaterThan(150);
  await page.evaluate(() => {
    const g = window.__game as unknown as { benches(): { u: number; v: number }[]; useBench(i: number): void };
    const d = g.benches().map((b) => Math.hypot(b.u - 1200, b.v - 964));
    g.useBench(d.indexOf(Math.min(...d)));
  });
  await page.waitForFunction(() => (window.__game as unknown as { onBench(): boolean }).onBench(), null, { timeout: 15_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/tornemia_lawka.png' });
  expect(errors).toEqual([]);
});

const INFO = JSON.parse(readFileSync(new URL('../assets/generated/world/world.json', import.meta.url), 'utf8')) as WorldInfo;
type G = { warp(a: number, b: number, u: number, v: number): Promise<void>; goTo(u: number, v: number): void; hero(): { u: number; v: number; h: number }; peace(b: boolean): void };
/** idzie do punktu i zapisuje [u, v, h] po drodze */
const walk = (page: Page, u: number, v: number) => page.evaluate(async ([x, y]) => {
  const g = window.__game as unknown as G, out: [number, number, number][] = [], t0 = performance.now();
  g.goTo(x, y);
  while (performance.now() - t0 < 40_000) {
    const p = g.hero(); out.push([p.u, p.v, p.h]);
    if (Math.hypot(p.u - x, p.v - y) < 14) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  return out;
}, [u, v]);

test('most: po wierzchu na drugi brzeg i pod łukiem wpław; brama rzeczna otwiera się przed łodzią z załogą', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page), T = INFO.tornemia!, C = INFO.cellSize;
  await enterGame(page, 'Mostowy');
  await page.evaluate(() => (window.__game as unknown as G).peace(true));
  const [a, b] = T.bridges[0], v = (a + b) / 2, r = riverAt(T.river, v), cx = Math.floor(r / C), cy = Math.floor(v / C), u0 = r - cx * C, v0 = v - cy * C;
  const warp = async (u: number, w: number) => { await page.evaluate(([i, j, x, y]) => (window.__game as unknown as G).warp(i, j, x, y), [cx, cy, u, w]); await ready(page, 'Tornemia'); await page.waitForTimeout(400); };
  await warp(u0 - 230, v0);
  const over = await walk(page, u0 + 230, v0);
  expect(over.at(-1)![0]).toBeGreaterThan(u0 + 200);
  expect(Math.max(...over.filter((p) => Math.abs(p[0] - u0) < 30).map((p) => p[2]))).toBeGreaterThan(90);   // środek łuku, nie woda
  for (let i = 1; i < over.length; i++) expect(Math.abs(over[i][2] - over[i - 1][2])).toBeLessThan(26);      // bez skoków wysokości
  const at = (y: number) => riverAt(T.river, y + cy * C) - cx * C;
  await warp(at(v0 - 170), v0 - 170);
  const under = await walk(page, at(v0 + 170), v0 + 170);
  expect(under.at(-1)![1]).toBeGreaterThan(v0 + 140);
  expect(Math.max(...under.filter((p) => Math.abs(p[1] - v0) < 60).map((p) => p[2]))).toBeLessThan(45);      // cały czas w wodzie
  // brama rzeczna: łódź podpływa → krata w górę, odpływa → w dół
  const q = T.riverGates[0], gx = Math.floor(q.g[0] / C), gy = Math.floor(q.g[1] / C);
  await page.evaluate(([i, j, x, y]) => (window.__game as unknown as G).warp(i, j, x, y), [gx, gy, q.g[0] - gx * C - 200, q.g[1] - gy * C + 190]);
  await ready(page, 'Tornemia');
  type River = { gates: number[]; boats: { kind: number; v: number; dir: number; crew: number; sail: boolean }[] };
  const st = await craft(page, 'river') as River;
  // łódź spoza wczytanych komórek jest ukryta w całości (0), każda widoczna ma pełną załogę
  await expect.poll(async () => [...new Set((await craft(page, 'river') as River).boats.map((x) => x.crew).filter((n) => n))], { timeout: 20_000 }).toEqual([3]);
  for (let i = 0; i < st.boats.length; i++) await craft(page, 'river', [i, q.g[1] + 1200 + i * 300]);
  await expect.poll(async () => (await craft(page, 'river') as River).gates[0], { timeout: 20_000 }).toBe(0);
  await craft(page, 'river', [0, q.g[1]]);
  await expect.poll(async () => (await craft(page, 'river') as River).gates[0], { timeout: 20_000 }).toBeGreaterThan(40);
  await page.screenshot({ path: 'test-results/tornemia_brama.png' });
  expect(errors).toEqual([]);
});

test('siedziba rady: dowódca i dwoje radnych, rozmowa, powrót na ulicę', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page);
  await enterGame(page, 'Radny');
  await page.evaluate(() => (window.__game as unknown as G).peace(true));
  for (const key of ['human', 'dwarf', 'minotaur']) {
    const h = INFO.interiors![`hall_${key}`], d = h.door!, k = h.back!;
    await page.evaluate(([a, b, x, y]) => (window.__game as unknown as G).warp(a, b, x, y), [d.cx, d.cy, d.u + k[0], d.v + k[1] + (k[1] > k[0] ? 14 : 0)]);
    await ready(page, 'Tornemia');
    await page.evaluate(([x, y]) => (window.__game as unknown as G).goTo(x, y), [d.u, d.v]);
    await ready(page, h.name);
    const names = await page.evaluate(() => window.__game!.staff().map((f) => f.name));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/tornemia_rada_${key}.png` });
    expect(names).toEqual(h.staff!.map((x) => x.name));
    const boss = h.staff![0];
    await page.evaluate(([x, y]) => (window.__game as unknown as G).goTo(x, y), [boss.u, boss.v + 34]);
    await expect.poll(() => page.evaluate(() => window.__game!.interactLabel()), { timeout: 20_000 }).toContain(`Talk to ${boss.name}`);
    // wyjście: bohater staje przed drzwiami i może odejść (przed Horn Hall stały kiedyś skrzynie)
    await page.evaluate(([x, y]) => (window.__game as unknown as G).goTo(x, y), h.exit);
    await ready(page, 'Tornemia');
    const from = await page.evaluate(() => window.__game!.hero());
    await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/tornemia_rada_${key}_wyjscie.png` });
    await page.evaluate(([x, y]) => (window.__game as unknown as G).goTo(x, y), k[1] > k[0] ? [from.u, from.v + 48] : [from.u + 48, from.v]);
    await expect.poll(() => page.evaluate(([x, y]) => { const q = window.__game!.hero(); return Math.hypot(q.u - x, q.v - y); }, [from.u, from.v]), { timeout: 10_000 }).toBeGreaterThan(36);
  }
  expect(errors).toEqual([]);
});

test('pałac: wielka brama, Odric przed pustym tronem daje zadanie, cztery piętra schodami i powrót na plac', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watch(page), I = INFO.interiors!, floors = ['palace', 'palace_2', 'palace_3', 'palace_4'].map((k) => I[k]), d = I.palace.door!;
  await enterGame(page, 'Dworzanin');
  await page.evaluate(() => (window.__game as unknown as G).peace(true));
  const goTo = (u: number, v: number) => page.evaluate(([x, y]) => (window.__game as unknown as G).goTo(x, y), [u, v]);
  await page.evaluate(([a, b, x, y]) => (window.__game as unknown as G).warp(a, b, x, y), [d.cx, d.cy, d.u, d.v + 90]);
  await ready(page, 'Tornemia');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/palac_brama.png' });
  await goTo(d.u, d.v);
  await ready(page, floors[0].name);
  expect(await page.evaluate(() => window.__game!.staff().map((f) => f.name))).toEqual(floors[0].staff!.map((x) => x.name));
  const odric = floors[0].staff!.find((x) => x.name === 'Chancellor Odric')!;
  await goTo(odric.u, odric.v + 40);
  await expect.poll(() => page.evaluate(() => window.__game!.interactLabel()), { timeout: 30_000 }).toContain(`Talk to ${odric.name}`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/palac_1.png' });
  const ally = () => page.evaluate(() => (window.__game as unknown as { sf(c: string): { stage: string; met: string[] } }).sf('ally'));
  expect((await ally()).stage).toBe('none');
  await page.keyboard.press('f');
  await page.getByRole('button', { name: 'I will speak with them' }).click();
  await page.getByRole('button', { name: 'I will find them all' }).click();
  expect((await ally()).stage).toBe('active');
  for (let n = 1; n < 4; n++) {
    await goTo(floors[n].door!.u, floors[n].door!.v);
    await ready(page, floors[n].name);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/palac_${n + 1}.png` });
  }
  for (let n = 3; n >= 0; n--) {
    await goTo(floors[n].exit[0], floors[n].exit[1]);
    await ready(page, n ? floors[n - 1].name : 'Tornemia');
  }
  expect(errors).toEqual([]);
});

test('łódź na rzece zsuwa pływaka na bok i płynie dalej, a wioślarz krzyczy', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page), T = INFO.tornemia!, C = INFO.cellSize;
  await enterGame(page, 'Plywak');
  await page.evaluate(() => (window.__game as unknown as G).peace(true));
  type Boat = { u: number; v: number; dir: number };
  const river = async (a?: unknown) => (await craft(page, 'river', a) as { boats: Boat[] }).boats, v = (T.bridges[0][1] + T.bridges[1][0]) / 2, cy = Math.floor(v / C);
  const b0 = (await river())[0], side = b0.u - riverAt(T.river, b0.v), u = riverAt(T.river, v) + side, cx = Math.floor(u / C);
  await page.evaluate(([i, j, x, y]) => (window.__game as unknown as G).warp(i, j, x, y), [cx, cy, u - cx * C, v - cy * C]);
  await ready(page, 'Tornemia');
  await river([0, v - b0.dir * 170]);
  const start = await page.evaluate(() => window.__game!.hero()), from = (await river())[0].v;
  await expect(page.locator('body')).toContainText("Don't block the boat", { timeout: 30_000 });
  await page.screenshot({ path: 'test-results/tornemia_lodz_spycha.png' });
  await expect.poll(async () => Math.abs((await river())[0].v - from), { timeout: 40_000 }).toBeGreaterThan(230);        // nie stanęła
  const end = await page.evaluate(() => window.__game!.hero());
  expect(Math.abs(end.u - start.u)).toBeGreaterThan(12);
  expect(errors).toEqual([]);
});

test('okolice Tornemii: przejście przez bramę, wzgórza z motylami, pastwisko, wioska półolbrzymów i rozmowa z wodzem', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watch(page), T = INFO.tornemia!, C = INFO.cellSize;
  await enterGame(page, 'Wedrowiec');
  await page.evaluate(() => (window.__game as unknown as G).peace(true));
  const warp = (g: [number, number]) => page.evaluate(([a, b, x, y]) => (window.__game as unknown as G).warp(a, b, x, y), [Math.floor(g[0] / C), Math.floor(g[1] / C), g[0] % C, ((g[1] % C) + C) % C]);
  type Q = { stage: string; met: string[]; herd: { kind: string; g: [number, number]; act: string; on: boolean }[] };
  const ally = () => page.evaluate(() => (window.__game as unknown as { sf(c: string): unknown }).sf('ally')) as Promise<Q>;
  // piechotą przez wschodnią bramę na łąki
  const gate = T.gates.find((q) => q[2] === 'u' && q[0] > T.center[0])!;
  await warp([gate[0] - 60, gate[1]]);
  await ready(page, 'Tornemia');
  await page.evaluate(() => { const h = window.__game!.hero(); (window.__game as unknown as G).goTo(h.u + 170, h.v); });
  await expect.poll(() => page.evaluate(() => { const g = window.__game!, h = g.hero(), c = g.cell(); return c.cx * 1280 + h.u; }), { timeout: 20_000 }).toBeGreaterThan(gate[0] + 60);
  await ready(page, 'Amberwood');                    // za bramą wczytuje się sąsiednia komórka
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/okolice_brama.png' });
  // pastwisko: zwierzęta chodzą tylko w ogrodzeniu
  const past = T.pastures[0];
  await warp([past.g[0] + past.w / 2, past.g[1] + past.h + 90]);
  await ready(page, 'Millbrook Fields');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'test-results/okolice_pastwisko.png' });
  const herd = (await ally()).herd.filter((x) => x.on);
  expect(herd.length).toBeGreaterThanOrEqual(past.n);
  for (const x of herd) expect(T.pastures.some((q) => x.g[0] >= q.g[0] && x.g[0] <= q.g[0] + q.w && x.g[1] >= q.g[1] && x.g[1] <= q.g[1] + q.h)).toBe(true);
  const kinds = await page.evaluate(() => window.__game!.mobs().map((m) => m.kind as string));
  expect(kinds).toContain('butterfly');
  // wioska: bez potworów, wódz rozmawia o sojuszu
  await warp([T.village.center[0], T.village.center[1] + 40]);
  await ready(page, "Leviathan's Rib");
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/okolice_wioska.png' });
  await page.evaluate(() => { const g = window.__game as unknown as { sf(c: string): unknown }; g.sf('allyStart'); });
  await page.evaluate(([x, y]) => (window.__game as unknown as G).goTo(x, y), [(T.center[0] + (141.8 - 60) * 32) % C, (T.center[1] + (132.6 - 60) * 32 + 40) % C]);
  await expect.poll(() => page.evaluate(() => window.__game!.interactLabel()), { timeout: 20_000 }).toContain('Chief Brannoc');
  await page.keyboard.press('f');
  await page.getByRole('button', { name: 'He wants you at the table, as an equal.' }).click();
  await page.screenshot({ path: 'test-results/okolice_wodz.png' });
  expect((await ally()).met).toEqual(['halfgiant']);
  expect(errors).toEqual([]);
});
