import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('dusza: przeciągnięcie na przedmiot, pytanie tak / nie, bonus i brak miejsca', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Duszek');
  await page.evaluate(() => { const g = window.__game!; g.peace(true); g.give('soul_wolf'); g.give('soul_scorpion'); g.give('helm2'); g.exp(5000); });
  await page.keyboard.press('i');
  const inv = () => page.evaluate(() => window.__game!.inv());
  const soul = page.locator('.inv .ibag.stack').first();      // kolejność jak w plecaku: wilk, potem skorpion
  const weapon = page.locator('.inv .ieq[data-key="sword"]'), helm = page.locator('.inv .ibag[data-key^="bag:"]').first(), ask = page.locator('.qtydlg.confirm');
  // „nie” – nic się nie dzieje
  await soul.dragTo(weapon);
  await expect(ask).toContainText('Are you sure you want to put the Wolf Soul into the');
  await expect(ask).toContainText('+2 Agility');
  await page.screenshot({ path: 'test-results/dusza_pytanie.png' });
  await ask.getByRole('button', { name: 'No' }).click();
  await expect(ask).toBeHidden();
  expect((await inv()).eq.weapon).not.toContain('soul');
  // „tak” – dusza w broni, atrybut rośnie
  const agi = () => page.evaluate(() => window.__game!.attrs().agi), agi0 = await agi();
  await soul.dragTo(weapon);
  await ask.getByRole('button', { name: 'Yes' }).click();
  await expect.poll(async () => (await inv()).eq.weapon).toContain('+soul_wolf');
  expect(await agi()).toBe(agi0 + 2);
  // drugi slot w hełmie z plecaka: skorpion daje tam odporność
  await soul.dragTo(weapon);
  await expect(page.locator('.floats')).toContainText('no free soul slot');
  await soul.dragTo(helm);
  await expect(ask).toContainText('+10% poison resistance');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await inv()).bag.filter(Boolean)).toContain('helm2+soul_scorpion');
  await helm.hover();
  await expect(page.locator('body')).toContainText('Soul slots: 1 of 2 used');
  await page.screenshot({ path: 'test-results/dusza_hełm.png' });
  await helm.click();
  await expect.poll(async () => (await inv()).eq.helm).toBe('helm2+soul_scorpion');
  expect(errors).toEqual([]);
});
