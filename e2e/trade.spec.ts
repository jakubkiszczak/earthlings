import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('sklep: kupiec, kupno strzał i butów, sprzedaż przeciąganiem do okna handlu', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Kupujacy', 'elf', 'hunter');
  await page.evaluate(() => window.__game!.peace(true));
  // złoto ze sprzedaży: dajemy zbroję płytową (wartość 600 → 150 zł) i sprzedajemy ją
  await page.evaluate(() => window.__game!.give('armor3'));
  await page.evaluate(() => window.__game!.warp(100, 100, 200, 160));
  await page.waitForFunction(() => window.__game!.cell().name === 'Shop' && !window.__game!.busy(), null, { timeout: 60_000 });
  await page.evaluate(() => window.__game!.talkToMerchant());
  await page.waitForFunction(() => window.__game!.shopOpen(), null, { timeout: 60_000 });
  await expect(page.locator('.shop .shead')).toContainText('Merchant');
  await page.screenshot({ path: 'test-results/sklep_handel.png' });

  const gold0 = (await page.evaluate(() => window.__game!.player())).gold;
  // sprzedaż przeciąganiem: sklep otwiera ekwipunek, zbroję z plecaka przeciągamy do okna handlu
  const bi = (await page.evaluate(() => window.__game!.inv())).bag.indexOf('armor3');
  await page.locator(`.ibag[data-key="bag:${bi}"]`).dragTo(page.locator('.shop .strade .sgrid'));
  await expect.poll(async () => page.evaluate(() => window.__game!.trade())).toEqual([`bag:${bi}`]);
  await expect(page.locator('.shop .strade .stotal')).toContainText('150 gold');
  // klik w przedmiot w oknie handlu – wraca do plecaka; ponownie odłożony (klik w plecaku) i sprzedany przyciskiem Sell
  await page.locator('.shop .sslot.full').first().click();
  expect(await page.evaluate(() => window.__game!.trade())).toEqual([]);
  await page.locator(`.ibag[data-key="bag:${bi}"]`).click();
  expect(await page.evaluate(() => window.__game!.trade())).toEqual([`bag:${bi}`]);
  await page.screenshot({ path: 'test-results/sklep_okno_handlu.png' });
  await page.locator('.shop .ssell').click();
  await expect.poll(async () => (await page.evaluate(() => window.__game!.player())).gold).toBe(gold0 + 150);
  expect((await page.evaluate(() => window.__game!.inv())).bag).not.toContain('armor3');

  // kupno przeciąganiem: strzały przeciągnięte do koszyka, buty kliknięte; suma i przycisk Buy
  const a0 = (await page.evaluate(() => window.__game!.player())).arrows;
  await page.locator('.shop [data-buy="arrows"]').dragTo(page.locator('.shop .scart .sgrid'));
  await expect(page.locator('.shop .scart .sslot.full')).toHaveCount(1);
  await page.locator('.shop [data-buy="boots1"]').click();
  await expect(page.locator('.shop .scart .stotal')).toContainText('60 gold');
  await page.screenshot({ path: 'test-results/sklep_koszyk.png' });
  await page.locator('.shop .sbuy').click();
  await expect.poll(async () => (await page.evaluate(() => window.__game!.player())).arrows).toBe(a0 + 100);
  await expect.poll(async () => (await page.evaluate(() => window.__game!.inv())).bag).toContain('boots1');
  await expect(page.locator('.shop .scart .sslot.full')).toHaveCount(0);
  expect((await page.evaluate(() => window.__game!.player())).gold).toBe(gold0 + 150 - 10 - 50);
  // na Buty wędrowca (250) brakuje złota – koszyk zostaje, komunikat
  await page.locator('.shop [data-buy="boots2"]').click();
  await page.locator('.shop .sbuy').click();
  await expect(page.locator('.shop .smsg')).toContainText('more gold');
  await expect(page.locator('.shop .scart .sslot.full')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/sklep_po_zakupach.png' });

  // Esc zamyka okno
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.__game!.shopOpen())).toBe(false);
  expect(errors).toEqual([]);
});
