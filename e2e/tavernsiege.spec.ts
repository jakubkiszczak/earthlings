import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('Tavern Siege: Strider przy stole, wyzwanie ze stawką, rozgrywka do końca, statystyki', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page);
  await page.evaluate(() => { window.__game!.peace(true); window.__game!.setGold(500); });
  const door = (await page.evaluate(() => window.__game!.door('tavern')))!;
  await page.evaluate(([u, v]) => { window.__game!.place(u, v + 30); window.__game!.goTo(u, v); }, [door.u, door.v]);
  await page.waitForFunction(() => window.__game!.cell().name.endsWith('Inn') && !window.__game!.busy(), null, { timeout: 40_000 });
  const st = await page.evaluate(() => window.__game!.staff());
  const strider = st.find((s) => s.name === 'Strider')!;
  expect(strider).toBeTruthy();
  expect(strider.frame).toMatch(/_sit\d$/);
  // podejście do Stridera i F – okno wyzwania
  await page.evaluate(([u, v]) => window.__game!.place(u + 14, v - 22), [strider.u, strider.v]);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/strider.png' });
  await page.keyboard.press('f');
  await page.getByRole('button', { name: 'PLAY CARDS' }).click();
  await expect(page.locator('.tsiege .tschal')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.tsiege .tsstats')).toContainText('Games 0');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/tavern_siege_wyzwanie.png' });
  const gold0 = await page.evaluate(() => window.__game!.gold());
  await page.locator('.tsiege .tsst[data-s="10"]').click();
  await expect(page.locator('.tsiege .tshand .tscard')).toHaveCount(6);
  expect(await page.evaluate(() => window.__game!.gold())).toBe(gold0 - 10);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/tavern_siege.png' });
  await expect(page.locator('.tsiege .tsava')).toHaveCount(2);
  // zagranie z animacją (3 s): karta leci na stół, efekt, liczby przy uderzeniu, karta na stos odrzuconych
  const first = page.locator('.tsiege .tshand .tscard:not(.dim)').first();
  if (await first.count()) {
    await first.click();
    await expect(page.locator('.tsiege .tsfly:not(.ghost)')).toHaveCount(1);
    await page.waitForTimeout(1350);
    await page.screenshot({ path: 'test-results/tavern_siege_anim.png' });
    await expect(page.locator('.tsiege .tsfly')).toHaveCount(0, { timeout: 25_000 });
    await expect(page.locator('.tsiege .tslast .tscard')).toHaveCount(1);
  }
  // gramy: zagrywalna karta albo odrzucenie (PPM) pierwszej; przeciwnik gra od razu
  await page.evaluate(() => window.__game!.siege('fast'));
  for (let k = 0; k < 300; k++) {
    if (await page.locator('.tsiege .tsend').count()) break;
    const playable = page.locator('.tsiege .tshand .tscard:not(.dim)');
    if (await playable.count()) await playable.first().click();
    else if (await page.evaluate(() => (window.__game!.siege('state') as { turn: number } | null)?.turn === 0)) await page.locator('.tsiege .tshand .tscard').first().click({ button: 'right' });
    await page.waitForTimeout(40);
  }
  await expect(page.locator('.tsiege .tsend')).toBeVisible();
  await page.screenshot({ path: 'test-results/tavern_siege_koniec.png' });
  const won = (await page.locator('.tsiege .tsend .tstitle').textContent())!.includes('VICTORY');
  expect(await page.evaluate(() => window.__game!.gold())).toBe(gold0 - 10 + (won ? 19 : 0));
  await page.locator('.tsiege .tsagain').click();
  await expect(page.locator('.tsiege .tsstats')).toContainText('Games 1');
  await page.locator('.tsiege .tsleave').click();
  await expect(page.locator('.tsiege')).toBeHidden();
  // ponowna rozmowa ze Striderem – bez komunikatu o ostatniej karcie z poprzedniej partii
  await page.keyboard.press('f');
  await page.getByRole('button', { name: 'PLAY CARDS' }).click();
  await expect(page.locator('.tsiege .tschal')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.tsiege .tsmsg2')).toHaveText('');
  await page.locator('.tsiege .tsleave').click();
  expect(errors).toEqual([]);
});
