import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('zadanie Liwii: okno dialogu, odmowa, przyjęcie, księga, nagroda', async ({ page }) => {
  test.setTimeout(120_000);
  await enterGame(page, 'Questor');
  const dlg = page.getByRole('dialog', { name: 'Liwia' });
  // odmowa
  await page.evaluate(() => window.__game!.talkTo('Liwia'));
  await expect(dlg).toContainText('Hey, you! You have to help me!');
  await expect(dlg).toContainText("Liwia's Ring");
  await page.screenshot({ path: 'test-results/liwia_dialog.png' });
  await page.getByRole('button', { name: "I don't have time for this now" }).click();
  await page.getByRole('button', { name: 'Goodbye' }).click();
  expect((await page.evaluate(() => window.__game!.quest())).stage).toBe('none');
  // przyjęcie
  await page.evaluate(() => window.__game!.talkTo('Liwia'));
  await page.getByRole('button', { name: 'Accept' }).click();
  expect(await page.evaluate(() => window.__game!.quest())).toMatchObject({ stage: 'active', kills: 0, dialog: false });
  await expect(page.locator('.qtracker[data-q="liwia"]')).toContainText('0/10');
  // księga (jak z 10. zombie) – podnosi się sama
  await page.evaluate(() => { window.__game!.questSetKills(10); window.__game!.questDropBook(); });
  await page.waitForFunction(() => window.__game!.quest().stage === 'book', null, { timeout: 30_000 });
  await expect(page.locator('.qtracker[data-q="liwia"]')).toContainText('Bring the book back');
  // oddanie: 100 złota, pierścień, 300 PD
  const gold0 = (await page.evaluate(() => window.__game!.inv())).gold;
  await page.evaluate(() => window.__game!.talkTo('Liwia'));
  await page.getByRole('button', { name: 'Hand over the book' }).click();
  expect((await page.evaluate(() => window.__game!.quest())).stage).toBe('done');
  const inv = await page.evaluate(() => window.__game!.inv());
  expect(inv.gold).toBe(gold0 + 100);
  expect(inv.bag).toContain('ring2');
  await expect(page.locator('.qtracker[data-q="liwia"]')).toBeHidden();
});
