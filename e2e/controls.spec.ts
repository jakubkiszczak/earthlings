import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('sterowanie: WSAD, skok spacją (3 kafle), LPM – atak w stronę kursora, przypisanie akcji do PPM, F – interakcja', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Sterowanie');
  await page.evaluate(() => window.__game!.peace(true));

  // W – w górę ekranu: u i v maleją po równo (widok północny)
  const a = await page.evaluate(() => window.__game!.hero());
  await page.keyboard.down('w');
  await page.waitForTimeout(350);          // krótko – przy pełnych 60 kl./s dalej stoi już przeszkoda
  await page.keyboard.up('w');
  const b = await page.evaluate(() => window.__game!.hero());
  expect(b.u).toBeLessThan(a.u - 5);
  expect(b.v).toBeLessThan(a.v - 5);
  expect(Math.abs((a.u - b.u) - (a.v - b.v))).toBeLessThan(3);

  // spacja: skok z klatkami z paczki, ok. 3 kafle (96 tekseli) w stronę ruchu (D – w prawo ekranu)
  // skok z otwartej łąki – miejsce po chodzeniu zależy od szybkości maszyny (w CI trafiało na przeszkodę)
  const home = await page.evaluate(() => ({ ...window.__game!.cell(), ...window.__game!.hero() }));
  await page.evaluate(() => window.__game!.warp(1, -1, 400, 400));
  await page.waitForFunction(() => !window.__game!.busy());
  await page.keyboard.down('d');
  await page.waitForTimeout(150);
  const c = await page.evaluate(() => window.__game!.hero());
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__game!.heroFrame().includes('_jump'), null, { timeout: 5_000 });
  await page.keyboard.up('d');
  await page.waitForFunction(() => !window.__game!.heroFrame().includes('_jump'), null, { timeout: 10_000 });
  const d = await page.evaluate(() => window.__game!.hero());
  // skok zatrzymuje się przed przeszkodą (ławka, donica), więc tylko „wyraźnie dalej niż krok”; pełny dystans – test jednostkowy
  expect(Math.hypot(d.u - c.u, d.v - c.v)).toBeGreaterThan(40);
  expect(Math.hypot(d.u - c.u, d.v - c.v)).toBeLessThanOrEqual(112); // 96 + kilka kroków przed odbiciem

  // taca: LPM – zwykły atak; zmiana PPM w okienku na drugą umiejętność
  await expect(page.locator('.tray .skill[data-key="LMB"] .ic')).toBeVisible();
  expect(await page.evaluate(() => { window.__game!.exp(20_000); window.__game!.learn('parry'); return window.__game!.learn('knockdown'); })).toBe(true);          // w okienku są tylko poznane umiejętności
  await page.locator('.tray .skill[data-key="RMB"]').click();
  await expect(page.locator('.picker')).toHaveClass(/open/);
  await page.locator('.picker .prow', { hasText: 'Knockdown' }).click();
  expect(await page.evaluate(() => window.__game!.binds().RMB)).toBe('knockdown');

  // LPM bez potwora: zamach w powietrze, postać obraca się w stronę kursora (prawo ekranu → E)
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width - 60, vp.height / 2 - 10);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__game!.heroDir())).toBe('E');
  // przy kursorze kółko odnowienia ciosu (wojownik: ok. 3 s do następnego LPM)
  expect(await page.evaluate(() => window.__game!.cursorRing())).toMatch(/^cooldown:/);
  await page.screenshot({ path: 'test-results/cursor_ring.png' });

  // powrót do miasta
  await page.evaluate((h) => window.__game!.warp(h.cx, h.cy, h.u, h.v), home);
  await page.waitForFunction(() => !window.__game!.busy());

  // F przy Mitrandusie: rozmowa (pełne zdrowie i mana)
  const m = await page.evaluate(() => window.__game!.folk().find((f) => f.name === 'Mitrandus')!);
  await page.evaluate(([u, v]) => window.__game!.place(u + 24, v), [m.u, m.v]);
  await page.evaluate(() => window.__game!.hurt(40));
  await page.waitForTimeout(300);
  await page.keyboard.press('f');
  await page.waitForFunction(() => { const v = window.__game!.vitals(); return v.hp >= v.hpMax; }, null, { timeout: 5_000 });
  expect(errors).toEqual([]);
});
