import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

// Wycieczka po 25 komórkach: każda się wczytuje, ma przechodni teren w środku, zrzut ekranu do oceny.
test('wszystkie komórki świata 5×5 wczytują się bez błędów', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page);
  for (let cy = -1; cy < 4; cy++) for (let cx = -1; cx < 4; cx++) {
    // w pobliżu środka da się dokądś pójść (gdy start wypada w zagłębieniu, np. piwnica ruin – drugi punkt startu)
    let ok = false;
    for (const [su, sv] of [[640, 520], [640, 800]]) {
      await page.evaluate(([x, y, u, v]) => window.__game!.warp(x, y, u, v), [cx, cy, su, sv]);
      await page.waitForFunction(([x, y]) => { const c = window.__game!.cell(); return c.cx === x && c.cy === y && !window.__game!.busy(); }, [cx, cy]);
      ok = await page.evaluate(([u0, v0]) => [[60, 80], [-80, -60], [80, -100], [-140, 120]].some(([du, dv]) => window.__game!.goTo(u0 + du, v0 + dv)), [su, sv]);
      if (ok) break;
    }
    expect(ok, `komórka ${cx},${cy}: brak drogi w pobliżu środka`).toBe(true);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/komorka_${cx}${cy}.png` });
  }
  expect(errors).toEqual([]);
});
