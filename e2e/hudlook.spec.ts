import { test } from '@playwright/test';
import { enterGame } from './helpers';

// zrzuty HUD w dwóch rozdzielczościach (przegląd czytelności; bez asercji)
for (const [w, h] of [[1920, 950], [1280, 720]] as const) {
  test(`HUD ${w}×${h}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await enterGame(page);
    await page.evaluate(() => window.__game!.peace(true));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/hud_${w}.png` });
    await page.keyboard.press('i');
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/inv_${w}.png` });
  });
}
