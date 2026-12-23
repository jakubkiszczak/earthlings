import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

// mniejszy ekran: test rysuje procesorem, a rzucanie Meteoru trwa 12 s gry
test.use({ viewport: { width: 960, height: 600 } });

// Umiejętności z drzewka i nowe rasy. Potwór stawiany obok bohatera; wybór umiejętności po id (window.__game.skills().order).
function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_CONNECTION_REFUSED|WebSocket/.test(m.text())) errors.push(m.text()); });
  return errors;
}
/** poziom 100, całe drzewko na randze 1, łąka z wilkami, potwory nie atakują */
async function master(page: Page) {
  await page.evaluate(() => {
    const g = window.__game!;
    g.exp(30_000_000);
    for (let k = 0; k < 6; k++) for (const id of g.skills().order) if (!g.skills().ranks[id]) g.learn(id);
    for (let k = 0; k < 5; k++) for (const id of g.skills().order) if ((g.skills().ranks[id] ?? 0) < 5) g.learn(id);
    for (let k = 0; k < 6; k++) for (const id of g.skills().order) if (!g.skills().ranks[id]) g.learn(id);
  });
}
const game = <T>(page: Page, fn: () => T) => page.evaluate(fn);
/** najbliższy wilk (dalszy przegrywałby z nim wybór celu) postawiony (du, dv) od bohatera; zwraca id */
async function mobAt(page: Page, du: number, dv: number): Promise<number> {
  return page.evaluate(([du, dv]) => {
    const g = window.__game!, h = g.hero(), m = g.mobs().filter((x) => x.kind === 'wolf' && x.state !== 'dead').sort((a, b) => Math.hypot(a.u - h.u, a.v - h.v) - Math.hypot(b.u - h.u, b.v - h.v))[0];
    g.moveMob(m.id, h.u + du, h.v + dv);
    return m.id;
  }, [du, dv]);
}
const hp = (page: Page, id: number) => page.evaluate((i) => window.__game!.mobs().find((m) => m.id === i)?.hp ?? 0, id);
/** najniższe zdrowie potwora od wywołania watchHp – co klatkę, bo trafiony wilk przy peace() wraca do domu i szybko się leczy */
const watchHp = (page: Page, id: number) => page.evaluate((i) => {
  const w = window as unknown as { __low: number; __lowId: number };
  const at = () => window.__game!.mobs().find((m) => m.id === i && m.state !== 'dead')?.hp ?? 0;
  w.__lowId = i; w.__low = at();
  const f = () => { if (w.__lowId !== i) return; w.__low = Math.min(w.__low, at()); requestAnimationFrame(f); };
  f();
}, id);
const lowest = (page: Page) => page.evaluate(() => (window as unknown as { __low: number }).__low);
async function aimAt(page: Page, id: number) {
  const p = await page.evaluate((i) => window.__game!.mobScreen(i), id);
  if (p) await page.mouse.move(p[0], p[1] - 20);
}
/** pełna mana i umiejętność w potwora o danym id (bez id – w kursor) */
const use = (page: Page, id: string, mob?: number, du?: number) => page.evaluate(([s, m, du]) => {
  const g = window.__game!, h = g.hero();
  if (m != null && du != null) g.moveMob(m, h.u + du, h.v);          // du – cel tuż przed użyciem z powrotem na miejscu (zdążyłby odejść)
  g.refill(); g.cast(s, m);
  // cios działa od razu – odczyt, zanim potwór przy peace() zdąży wrócić do domu i się wyleczyć
  const w = window as unknown as { __low: number; __lowId: number };
  if (m != null && m === w.__lowId) w.__low = Math.min(w.__low, g.mobs().find((x) => x.id === m && x.state !== 'dead')?.hp ?? 0);
}, [id, mob, du] as const);
/** do końca rzucania cel stoi (du, dv) od bohatera, kursor nad nim */
async function hold(page: Page, id: number, du: number) {
  for (let n = 0; n < 400 && await page.evaluate(() => window.__game!.casting()); n++) {
    await page.evaluate(([i, du]) => { const g = window.__game!, h = g.hero(); g.moveMob(i, h.u + du, h.v); }, [id, du]);
    await aimAt(page, id);
    await page.waitForTimeout(120);
  }
  expect(await page.evaluate(() => window.__game!.casting())).toBe(false);
}
/** poza ciosem i strzałem */
const idle = (page: Page) => expect.poll(() => page.evaluate(() => /_idle/.test(window.__game!.heroFrame()) && !window.__game!.casting()), LONG).toBe(true);
const LONG = { timeout: 60_000 };
async function toWolves(page: Page) {
  await page.evaluate(() => { window.__game!.peace(true); return window.__game!.warp(1, -1, 640, 400); });
  await page.waitForFunction(() => window.__game!.cell().name === 'Meadows' && !window.__game!.busy() && window.__game!.mobs().filter((m) => m.kind === 'wolf' && m.v > 0 && m.v < 540).length > 2, null, { timeout: 60_000 });
  // pusty kawałek łąki: pozostałe potwory daleko, żeby cele były tylko te postawione przez test
  await page.evaluate(() => {
    const g = window.__game!, w = g.mobs().filter((m) => m.kind === 'wolf' && m.v < 540).sort((a, b) => Math.hypot(a.u - 640, a.v - 400) - Math.hypot(b.u - 640, b.v - 400))[0];
    // z dala od legowiska: potwór 8 tekseli od domu leczyłby się do pełna w tej samej klatce, w której dostał
    g.place(w.u - 24, w.v + 50);
  });
}

test('drzewko: nauka za punkty, nowa umiejętność na pasku, zapis', async ({ page }) => {
  const errors = watch(page);
  await enterGame(page, 'Uczen', 'human', 'hunter');
  expect((await game(page, () => window.__game!.skills())).ranks).toEqual({ double: 1 });
  await page.evaluate(() => window.__game!.exp(400));                 // poziom 3: dwa punkty
  expect((await game(page, () => window.__game!.skills())).points).toBe(2);
  await page.keyboard.press('n');
  await page.locator('.stnode[data-id="double"]').click();
  await page.locator('.stlearn').click();
  await expect(page.locator('.stnode[data-id="double"] .strank')).toHaveText('2/5');
  await page.screenshot({ path: 'test-results/drzewko.png' });
  // przeciągnięcie umiejętności z okna na tacę
  await page.locator('.stnode[data-id="double"]').dragTo(page.locator('.tray .skill[data-key="5"]'));
  expect((await game(page, () => window.__game!.binds()))['5']).toBe('double');
  await page.keyboard.press('n');
  await master(page);
  const s = await game(page, () => window.__game!.skills());
  expect(s.order.every((id) => s.ranks[id] > 0)).toBe(true);
  expect(Object.values(await game(page, () => window.__game!.binds()))).toContain('push');
  await page.reload();
  await enterGame(page, 'Uczen', 'human', 'hunter');
  expect((await game(page, () => window.__game!.skills())).ranks).toEqual(s.ranks);
  expect(errors).toEqual([]);
});

test('wojownik: Wirujący atak, Rzut łańcuchem, Piękna seria', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watch(page);
  await enterGame(page, 'Siekacz', 'human', 'warrior');
  await toWolves(page); await master(page);
  let id = await mobAt(page, 30, 0), h0 = await hp(page, id);
  await watchHp(page, id);
  await use(page, 'whirl', id, 30);
  await expect.poll(() => lowest(page), LONG).toBeLessThan(h0);
  await expect.poll(() => page.evaluate(() => /_idle/.test(window.__game!.heroFrame())), LONG).toBe(true);
  id = await mobAt(page, 150, 0); h0 = await hp(page, id);
  await aimAt(page, id);
  await watchHp(page, id);
  await use(page, 'chain', id, 150);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/um_lancuch.png' });
  await expect.poll(() => lowest(page), LONG).toBeLessThan(h0);
  id = await mobAt(page, 30, 0); h0 = await hp(page, id);
  await aimAt(page, id);
  await idle(page);
  await watchHp(page, id);
  await use(page, 'flurry', id, 30);
  expect((await game(page, () => window.__game!.skills())).combo).toBe(true);
  await expect.poll(() => lowest(page), LONG).toBeLessThan(h0);
  await page.screenshot({ path: 'test-results/um_seria.png' });
  await page.keyboard.down('d'); 
  await expect.poll(async () => (await game(page, () => window.__game!.skills())).combo, LONG).toBe(false);        // ruch przerywa
  await page.keyboard.up('d');
  expect(errors).toEqual([]);
});

test('łowca: Deszcz strzał, Przebijająca, Paraliżująca, Kamuflaż', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watch(page);
  await enterGame(page, 'Lucznik', 'human', 'hunter');
  await toWolves(page); await master(page);
  // Headshot kosztuje 100 many – trochę Inteligencji
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Intelligence plus')!; for (let i = 0; i < 20; i++) b.click(); });
  const id = await mobAt(page, 120, 0);
  for (const s of ['shower', 'pierce']) {
    const h0 = await hp(page, id), a0 = (await game(page, () => window.__game!.player())).arrows;
    await aimAt(page, id);
    await watchHp(page, id);
    await use(page, s, id);
    await page.waitForTimeout(450);
    await page.screenshot({ path: `test-results/um_${s}.png` });
    await expect.poll(() => lowest(page), LONG).toBeLessThan(h0);
    expect((await game(page, () => window.__game!.player())).arrows).toBeLessThan(a0);
    await idle(page);
  }
  const id2 = await mobAt(page, 130, 0);
  await aimAt(page, id2);
  await use(page, 'paralyse', id2);
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/um_paraliz.png' });
  await idle(page);
  // Headshot: 5 s celowania, potem jedna strzała (trafia z szansą 20%+)
  const a1 = (await game(page, () => window.__game!.player())).arrows, id3 = await mobAt(page, 130, 0);
  await aimAt(page, id3);
  await use(page, 'headshot', id3);
  expect(await game(page, () => window.__game!.casting())).toBe(true);
  await hold(page, id3, 130);
  await expect.poll(async () => (await game(page, () => window.__game!.player())).arrows, LONG).toBe(a1 - 1);
  await idle(page);
  await use(page, 'camouflage');
  expect((await game(page, () => window.__game!.skills())).camo).toBe(true);
  // w kamuflażu nie da się chodzić ani skakać
  const at0 = await game(page, () => window.__game!.hero());
  await page.keyboard.down('d'); await page.keyboard.press('Space'); await page.waitForTimeout(500); await page.keyboard.up('d');
  const at1 = await game(page, () => window.__game!.hero());
  expect([at1.u, at1.v]).toEqual([at0.u, at0.v]);
  await page.screenshot({ path: 'test-results/um_kamuflaz.png' });
  await use(page, 'camouflage');
  expect((await game(page, () => window.__game!.skills())).camo).toBe(false);
  expect(errors).toEqual([]);
});

test('czarodziej: Ściana ognia, Meteor, Lodowa strzała, Chodzenie po wodzie', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = watch(page);
  await enterGame(page, 'Magik', 'human', 'wizard');
  await toWolves(page); await master(page);
  const id = await mobAt(page, 130, 0);
  for (const [s, shot] of [['icearrow', 900], ['firewall', 700], ['meteor', 350]] as const) {
    const h0 = await hp(page, id);
    await aimAt(page, id);
    await watchHp(page, id);
    await use(page, s, id);
    expect(await game(page, () => window.__game!.casting())).toBe(true);
    await hold(page, id, 130);
    await page.waitForTimeout(shot);
    await page.screenshot({ path: `test-results/um_${s}.png` });
    await expect.poll(() => lowest(page), LONG).toBeLessThan(h0);
    await idle(page);
  }
  await use(page, 'waterwalk');
  expect((await game(page, () => window.__game!.skills())).waterWalk).toBe(true);
  await page.evaluate(() => window.__game!.warp(1, 4, 640, 200));
  await page.waitForFunction(() => !window.__game!.busy(), null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  expect(await game(page, () => window.__game!.swimming())).toBe(false);
  await page.screenshot({ path: 'test-results/um_woda.png' });
  await use(page, 'waterwalk');
  await expect.poll(() => game(page, () => window.__game!.swimming())).toBe(true);
  expect(errors).toEqual([]);
});

test('czarodziej: żywiołaki ziemi, ognia, wody i powietrza; Spowolnienie, Łańcuch piorunów, Icenova, Ognista kula, Implozja, Wicher, Portal', async ({ page }) => {
  test.setTimeout(900_000);
  const errors = watch(page);
  await enterGame(page, 'Przywolywacz', 'human', 'wizard');
  await toWolves(page); await master(page);
  // przywołanie kosztuje 400 many – punkty atrybutów w Inteligencję
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Intelligence plus')!; for (let i = 0; i < 90; i++) b.click(); });
  // czas gry w przeglądarce testowej płynie kilka razy wolniej – 10 s rzucania to ponad minuta
  const casting = () => expect.poll(() => game(page, () => window.__game!.casting()), { timeout: 240_000 }).toBe(false);
  await use(page, 'earthelem');
  expect(await game(page, () => window.__game!.casting())).toBe(true);
  await casting();
  await expect.poll(() => game(page, () => window.__game!.pets().length), LONG).toBe(1);
  // pozostałe bez rzucania (to samo przywołanie): żyje tylko ostatni, poprzedni umiera
  for (const el of ['water', 'air', 'fire']) {
    await page.evaluate((e) => window.__game!.summon(e), el);
    await expect.poll(() => game(page, () => window.__game!.pets().filter((p) => p.anim !== 'death').map((p) => p.el).join()), LONG).toBe(el);
  }
  await expect.poll(() => game(page, () => window.__game!.pets().every((p) => p.anim !== 'summon')), LONG).toBe(true);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/um_zywiolaki.png' });
  // żywiołaki same atakują wilka przy bohaterze
  // (żywiołaki mogły już zabić najbliższego wilka – bierzemy żywego z pełnym zdrowiem)
  let id = 0, h0 = 0;
  for (let n = 0; n < 20 && !h0; n++) { id = await mobAt(page, 110, 0); h0 = await hp(page, id); }
  await watchHp(page, id);
  await expect.poll(async () => (await lowest(page)) < h0 || !(await hp(page, id)), LONG).toBe(true);
  await page.screenshot({ path: 'test-results/um_zywiolaki_walka.png' });
  expect((await game(page, () => window.__game!.pets())).every((p) => p.hp > 0 && p.life > 30)).toBe(true);
  // czary w potwora: każdy zadaje obrażenia (żywiołaki odwołane – zabijałyby cele testu)
  await page.evaluate(() => window.__game!.summon('off'));
  await page.waitForTimeout(3000);
  for (const s of ['chainlight', 'icenova', 'fireball', 'implosion'] as const) {
    let w = 0, before = 0;                                           // wilk mógł właśnie umierać – bierzemy żywego
    for (let n = 0; n < 20 && !before; n++) { w = await mobAt(page, s === 'icenova' ? 70 : 120, 0); before = await hp(page, w); }
    await aimAt(page, w);
    await watchHp(page, w);
    await use(page, s, w);
    await hold(page, w, s === 'icenova' ? 70 : 120);
    await page.waitForTimeout(s === 'implosion' ? 2200 : 900);
    await page.screenshot({ path: `test-results/um_${s}.png` });
    await expect.poll(() => lowest(page), LONG).toBeLessThan(before);
  }
  // Spowolnienie (natychmiast) i Wicher – wilk odlatuje dalej od bohatera
  const w = await mobAt(page, 90, 0);
  await aimAt(page, w);
  await use(page, 'slow', w);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/um_slow.png' });
  const d0 = await page.evaluate((i) => { const g = window.__game!, h = g.hero(), m = g.mobs().find((x) => x.id === i)!; return Math.hypot(m.u - h.u, m.v - h.v); }, w);
  await aimAt(page, w);
  await use(page, 'gale', w);
  await hold(page, w, 90);
  await page.waitForTimeout(400);
  const d1 = await page.evaluate((i) => { const g = window.__game!, h = g.hero(), m = g.mobs().find((x) => x.id === i)!; return Math.hypot(m.u - h.u, m.v - h.v); }, w);
  expect(d1).toBeGreaterThan(d0 + 60);
  // Portal: otwiera się obok bohatera
  await use(page, 'portal');
  await casting();
  expect(await game(page, () => window.__game!.portalOpen())).toBe(true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/um_portal.png' });
  expect(errors).toEqual([]);
});

test('mroczny rycerz: Ostrze cieni, Mroczna tarcza, Klątwa, teleport', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watch(page);
  await enterGame(page, 'Mrok', 'elf', 'darkknight');
  await toWolves(page); await master(page);
  const id = await mobAt(page, 26, 0), h0 = await hp(page, id);
  await aimAt(page, id);
  await watchHp(page, id);
  await use(page, 'shadowblade', id, 26);
  await expect.poll(() => lowest(page), LONG).toBeLessThan(h0);
  await idle(page);
  const id2 = await mobAt(page, 100, 0);
  await aimAt(page, id2);
  await use(page, 'curse', id2);
  await hold(page, id2, 100);
  await idle(page);
  await use(page, 'darkshield');
  await expect.poll(async () => (await game(page, () => window.__game!.skills())).dark, LONG).toBeGreaterThan(20);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/um_mrok.png' });
  const p0 = await game(page, () => window.__game!.hero());
  await page.evaluate(() => window.__game!.dash());
  await expect.poll(async () => { const p = await game(page, () => window.__game!.hero()); return Math.hypot(p.u - p0.u, p.v - p0.v); }).toBeGreaterThan(40);
  expect(errors).toEqual([]);
});

for (const [race, cls] of [['orc', 'warrior'], ['orc', 'hunter'], ['undead', 'warrior'], ['undead', 'wizard'], ['undead', 'darkknight'], ['halfling', 'wizard'], ['halfling', 'healer'],
  // nowe klasy (paczka v1): walczą zestawem istniejącej klasy (KIT)
  ['human', 'bard'], ['elf', 'druid'], ['dwarf', 'champion'], ['orc', 'shaman'], ['halfling', 'necromancer'], ['minotaur', 'shaman'], ['halfgiant', 'halfgiant']] as const) {
  test(`${race}-${cls} wchodzi do gry z własnym arkuszem`, async ({ page }) => {
    const errors = watch(page);
    await enterGame(page, `T${race}${cls}`.slice(0, 16), race, cls);
    expect(await game(page, () => window.__game!.heroFrame())).toMatch(/^hero_(S|SE|E|NE|N|NW|W|SW)_/);
    await page.keyboard.down('s'); await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/rasa_${race}_${cls}.png` });
    await page.keyboard.up('s');
    expect(errors).toEqual([]);
  });
}

test('kreator: wszystkie rasy i klasy z arkusza do utworzenia, półolbrzym w trzech budowach', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByLabel('Username or e-mail').fill('gracz');
  await page.getByLabel('Password').fill('sekret123');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'New character' }).click();
  for (const [race, cls] of [['Orc', 'Champion'], ['Undead', 'Necromancer'], ['Halfling', 'Bard'], ['Dwarf', 'Paladin'], ['Elf', 'Druid'], ['Human', 'Assassin']] as const) {
    await page.getByRole('button', { name: race, exact: true }).click();
    await page.getByRole('button', { name: cls, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Create character' })).toBeEnabled();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/kreator_${race}_${cls}.png` });
  }
  await expect(page.getByRole('button', { name: 'Coming soon', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Half-Giant', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Create character' })).toBeEnabled();
  await page.getByRole('button', { name: 'Stone Colossus' }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/kreator_pololbrzym.png' });
  expect(errors).toEqual([]);
});
