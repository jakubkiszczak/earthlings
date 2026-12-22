import { expect, test, type Page } from '@playwright/test';
import { enterGame, keepAlive } from './helpers';

/** wejście na Łąki (wilki) – z dala od strumienia (v ≈ 600–710), bohater obok najbliższego wilka; zwraca id wilka */
async function nearWolf(page: Page): Promise<number> {
  await page.evaluate(() => window.__game!.warp(1, -1, 640, 400));
  await page.waitForFunction(() => window.__game!.cell().name === 'Meadows' && !window.__game!.busy() && window.__game!.mobs().filter((m) => m.kind === 'wolf' && m.v > 0 && m.v < 540).length > 2, null, { timeout: 60_000 });
  const wolf = await page.evaluate(() => {
    const g = window.__game!;
    // wilk bez innych potworów w pobliżu (także miejsca maga 240 tekseli dalej) – drugi wilk przerywałby rzucanie czaru
    const all = g.mobs().filter((m) => m.state !== 'dead');
    const lonely = (w: { id: number; u: number; v: number }) => all.every((m) => m.id === w.id || (Math.hypot(m.u - w.u, m.v - w.v) > 300 && Math.hypot(m.u - (w.u - 240), m.v - w.v) > 300));
    const cand = g.mobs().filter((m) => m.kind === 'wolf' && m.v < 540).sort((a, b) => Math.hypot(a.u - 640, a.v - 400) - Math.hypot(b.u - 640, b.v - 400));
    const w = cand.find(lonely) ?? cand[0];
    return w;
  });
  expect(wolf, 'na Łąkach są wilki').toBeTruthy();
  await page.evaluate(([u, v]) => window.__game!.place(u - 24, v), [wolf.u, wolf.v]);
  return wolf.id;
}

test('wojownik zabija wilka: obrażenia, exp, odrodzenie po śmierci w mieście', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Wojak');
  await keepAlive(page);
  const id = await nearWolf(page);
  const wolfExp = await page.evaluate((i) => window.__game!.mobs().find((m) => m.id === i)!.exp, id);      // zależy od poziomu wilka
  await page.evaluate((i) => window.__game!.attack(i), id);
  await page.evaluate(() => window.__game!.skill(0));      // super uderzenie
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/walka_wojownik.png' });
  await page.waitForFunction(() => window.__game!.player().kills >= 1, null, { timeout: 90_000 });
  const p = await page.evaluate(() => window.__game!.player());
  expect(p.exp).toBe(wolfExp);
  expect(p.mana).toBeLessThan(80);

  // śmierć → okienko „Respawn” (bez automatycznego odrodzenia) → odrodzenie przy drzwiach katedry z pełnym zdrowiem
  await page.evaluate(() => window.__game!.hurt(99999));
  expect((await page.evaluate(() => window.__game!.player())).dead).toBe(true);
  await expect(page.locator('.respawn')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__game!.cell().name)).toBe('Meadows');       // dalej leży na Łąkach
  await page.locator('.respawn').getByRole('button', { name: 'Respawn' }).click();
  await page.waitForFunction(() => window.__game!.cell().name === 'Stilden' && !window.__game!.player().dead, null, { timeout: 60_000 });
  await expect(page.locator('.respawn')).toBeHidden();
  const after = await page.evaluate(() => window.__game!.player());
  expect(after.hp).toBe(after.hpMax);
  expect(errors).toEqual([]);
});

test('łowca: strzały, podwójny strzał zużywa 2 strzały, odrzut', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Strzelec', 'elf', 'hunter');
  await keepAlive(page);
  const id = await nearWolf(page);
  // wilk może zaatakować od razu (łowca odpowiada strzałami), więc liczymy od bieżącego stanu
  const arrows0 = (await page.evaluate(() => window.__game!.player())).arrows;
  expect(arrows0).toBeLessThanOrEqual(200);
  expect(arrows0).toBeGreaterThan(190);
  await page.evaluate((i) => window.__game!.attack(i), id);
  await page.evaluate(() => window.__game!.skill(0));      // podwójny strzał
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/walka_lowca.png' });
  await page.waitForFunction(() => window.__game!.player().kills >= 1, null, { timeout: 90_000 });
  const p = await page.evaluate(() => window.__game!.player());
  expect(p.arrows).toBeLessThanOrEqual(arrows0 - 2);
  expect(errors).toEqual([]);
});

test('unik pod środkowym przyciskiem myszy (łowca; wojownik ma obronę): 2 kafle, potem odnowienie 10 s', async ({ page }) => {
  test.setTimeout(120_000);
  await enterGame(page, 'Skoczek', 'elf', 'hunter');
  await page.evaluate(() => window.__game!.peace(true));
  const before = await page.evaluate(() => window.__game!.hero());
  // kliknięcie kółkiem na lewo od postaci (na prawo stoi fontanna na placu) – unik w stronę kursora
  await page.mouse.click(280, 400, { button: 'middle' });
  // poczekaj, aż odskok się skończy (w wolnej przeglądarce trwa dłużej niż 0,4 s)
  let after = await page.evaluate(() => window.__game!.hero());
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(300);
    const p = await page.evaluate(() => window.__game!.hero());
    if (Math.hypot(p.u - after.u, p.v - after.v) < 0.5 && Math.hypot(p.u - before.u, p.v - before.v) > 1) break;
    after = p;
  }
  const d = Math.hypot(after.u - before.u, after.v - before.v);
  expect(d).toBeGreaterThan(40);
  expect(d).toBeLessThanOrEqual(66);
  expect(await page.evaluate(() => window.__game!.dashReady())).toBe(false);
  // drugi odskok od razu nie działa
  await page.mouse.click(1000, 400, { button: 'middle' });
  await page.waitForTimeout(600);
  const again = await page.evaluate(() => window.__game!.hero());
  expect(Math.hypot(again.u - after.u, again.v - after.v)).toBeLessThan(2);
});

test('siedzenie: szybsza regeneracja, bez ataku, wstawanie po ataku potwora i klawiszem X', async ({ page }) => {
  test.setTimeout(120_000);
  await enterGame(page, 'Odpoczywa');
  await page.evaluate(() => window.__game!.hurt(150));
  await page.keyboard.press('x');
  expect(await page.evaluate(() => window.__game!.sitting())).toBe(true);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/siedzenie.png' });
  // ruch (WSAD) w siadzie: postać wstaje i idzie
  const p0 = await page.evaluate(() => window.__game!.hero());
  await page.keyboard.down('a');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__game!.sitting())).toBe(false);
  await page.waitForFunction((p) => { const h = window.__game!.hero(); return Math.hypot(h.u - p.u, h.v - p.v) > 10; }, p0, { timeout: 20_000 });
  await page.keyboard.up('a');
  await page.keyboard.press('x');
  expect(await page.evaluate(() => window.__game!.sitting())).toBe(true);
  // 100/min w siadzie + regeneracja z Witalności (60/min) ≈ 2,7 HP/s (czas gry; wolna przeglądarka – dłużej)
  const hp0 = (await page.evaluate(() => window.__game!.player())).hp;
  await page.waitForFunction((h) => window.__game!.player().hp > h + 5, hp0, { timeout: 30_000 });
  // umiejętność w siadzie nie działa
  await page.keyboard.press('1');
  await expect(page.locator('.floats')).toContainText('Stand up');
  // X – wstaje
  await page.keyboard.press('x');
  expect(await page.evaluate(() => window.__game!.sitting())).toBe(false);
  // obrażenia stawiają na nogi
  await page.keyboard.press('x');
  await page.evaluate(() => window.__game!.hurt(1));
  expect(await page.evaluate(() => window.__game!.sitting())).toBe(false);
});

test('czarodziej: Firebolt (4 s rzucania w miejscu, podpalenie), teleport zamiast uniku', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Mag', 'human', 'wizard');
  const id = await nearWolf(page);
  // pozostałe potwory daleko (na Łąkach przy strumieniu jest legowisko wilków – goniły maga i przerywały czar)
  await page.evaluate((i) => { const g = window.__game!; g.mobs().forEach((m, k) => { if (m.id !== i) g.moveMob(m.id, 1240, 40 + k * 6); }); }, id);
  // bez trybu pokoju: w nim potwór „traci” gracza i od razu wraca do pełnego zdrowia (calmMob);
  // wilk trzymany 240 tekseli od maga (poza zasięgiem zauważenia 192, w zasięgu Firebolta 256) – atak przerwałby rzucanie
  await page.evaluate((i) => window.__game!.place(window.__game!.mobs().find((m) => m.id === i)!.u - 240, window.__game!.mobs().find((m) => m.id === i)!.v), id);
  const hold = async () => { const h = await page.evaluate(() => window.__game!.hero()); await page.evaluate(([i, u, v]) => window.__game!.moveMob(i, u + 240, v), [id, h.u, h.v]); };
  // kamera oddalona o poziom (×2) – przy ×3 wilk 240 tekseli dalej jest poza ekranem i kursor nie stanie nad nim
  await page.mouse.move(640, 300); await page.mouse.wheel(0, 200); await page.waitForTimeout(400);
  await hold();
  const mana0 = (await page.evaluate(() => window.__game!.player())).mana;
  const hp0 = (await page.evaluate((i) => window.__game!.mobs().find((m) => m.id === i)!.hp, id));
  // Firebolt spada tam, gdzie na koniec rzucania jest kursor – kursor nad wilkiem
  const aimAt = async () => { const p = await page.evaluate((i) => window.__game!.mobScreen(i), id); if (p) await page.mouse.move(p[0], p[1]); };
  await aimAt();
  await page.evaluate(() => window.__game!.skill(0));
  expect(await page.evaluate(() => window.__game!.casting())).toBe(true);
  expect(mana0 - (await page.evaluate(() => window.__game!.player())).mana).toBeGreaterThanOrEqual(24);
  // rzucanie: postać stoi w miejscu (WSAD nie przesuwa), pocisk dopiero po ok. 4 s
  const p0 = await page.evaluate(() => window.__game!.hero());
  await page.keyboard.down('a');
  for (let k = 0; k < 6; k++) { await hold(); await page.waitForTimeout(250); }
  await page.keyboard.up('a');
  const p1 = await page.evaluate(() => window.__game!.hero());
  expect(Math.hypot(p1.u - p0.u, p1.v - p0.v)).toBeLessThan(1);
  expect(await page.evaluate(() => window.__game!.casting())).toBe(true);           // po ok. 1,5 s – jeszcze rzuca
  expect(await page.evaluate((i) => window.__game!.mobs().find((m) => m.id === i)!.hp, id)).toBe(hp0);
  await page.screenshot({ path: 'test-results/czarodziej_firebolt.png' });
  // do końca rzucania wilk stoi w miejscu, kursor nad nim
  while (await page.evaluate(() => window.__game!.casting())) { await hold(); await aimAt(); await page.waitForTimeout(150); }
  // trafienie 47 (krytyk – więcej) i podpalenie
  await page.waitForFunction(([i, h]) => window.__game!.mobs().find((m) => m.id === i)!.hp < h, [id, hp0], { timeout: 30_000 });
  expect(await page.evaluate((i) => window.__game!.mobBurn(i), id)).toBeGreaterThan(0);
  await page.waitForFunction((i) => window.__game!.mobBurn(i) <= 0, id, { timeout: 30_000 });
  const hp = await page.evaluate((i) => window.__game!.mobs().find((m) => m.id === i)?.hp ?? 0, id);
  expect(hp).toBeLessThanOrEqual(hp0 - 47 - 3 * 7);          // Inteligencja 21: 21 × 1,5 × 1,5 i 3 s po 21/3
  // teleport (środkowy przycisk): przeskok, potem odnowienie
  await page.waitForFunction(() => !window.__game!.casting(), null, { timeout: 10_000 });
  const t0 = await page.evaluate(() => window.__game!.hero());
  await page.evaluate(() => window.__game!.dash());
  await page.waitForFunction(() => window.__game!.heroFrame().includes('_tp'), null, { timeout: 5_000 });
  await page.waitForFunction(() => !window.__game!.heroFrame().includes('_tp'), null, { timeout: 10_000 });
  const t1 = await page.evaluate(() => window.__game!.hero());
  expect(Math.hypot(t1.u - t0.u, t1.v - t0.v)).toBeGreaterThan(20);
  expect(await page.evaluate(() => window.__game!.dashReady())).toBe(false);
  expect(errors).toEqual([]);
});

test('krasnolud-uzdrowiciel: maczuga, Leczenie siebie, Błogosławieństwo, bije wilka maczugą', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Krasnal', 'dwarf', 'healer');
  expect((await page.evaluate(() => window.__game!.inv())).eq.weapon).toBe('mace1');
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(() => window.__game!.hurt(120));
  const hurt = (await page.evaluate(() => window.__game!.vitals())).hp;
  // Leczenie (PPM): kursor zmienia się w celownik, kliknięcie na własną postać leczy
  const vp = page.viewportSize()!;
  await page.mouse.move(vp.width / 2 + 150, vp.height / 2);
  await page.mouse.click(vp.width / 2 + 150, vp.height / 2, { button: 'right' });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('body > canvas')!).cursor)).toContain('url(');
  const hs = await page.evaluate(() => window.__game!.heroScreen());
  await page.mouse.click(hs[0], hs[1]);
  await expect.poll(async () => (await page.evaluate(() => window.__game!.vitals())).hp).toBeGreaterThan(hurt + 25);          // Leczenie 30 przy 20 Inteligencji
  let mana0 = 0;
  await page.evaluate(() => { window.__game!.exp(20_000); window.__game!.learn('bless'); });
  mana0 = (await page.evaluate(() => window.__game!.vitals())).mana;
  await page.evaluate(() => window.__game!.skill(1));          // Błogosławieństwo siły (20 many)
  expect(mana0 - (await page.evaluate(() => window.__game!.vitals())).mana).toBeGreaterThanOrEqual(19);
  await page.evaluate(() => window.__game!.peace(false));
  const id = await nearWolf(page);
  await page.evaluate((i) => window.__game!.attack(i), id);
  // wilk przestawiany obok bohatera (atak testowy nie podchodzi do celu); maczuga zbija mu zdrowie
  await expect.poll(async () => {
    const m = await page.evaluate((i) => window.__game!.mobs().find((x) => x.id === i), id);
    if (!m || m.state === 'dead') return 0;
    const h = await page.evaluate(() => window.__game!.hero());
    await page.evaluate(([i, u, v]) => window.__game!.moveMob(i, u + 20, v), [id, h.u, h.v]);
    await page.evaluate((i) => window.__game!.attack(i), id);
    return m.hp;
  }, { timeout: 120_000, intervals: [3_000] }).toBeLessThan(104);
  await page.screenshot({ path: 'test-results/krasnolud_uzdrowiciel.png' });
  expect(errors).toEqual([]);
});
