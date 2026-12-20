import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('minotaur w kreatorze: sierść, rogi, klasy wojownik i łowca, druid i szaman wkrótce (do obejrzenia)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  await page.getByLabel('Username or e-mail').fill('gracz');
  await page.getByLabel('Password').fill('sekret123');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'New character' }).click();
  await page.getByRole('button', { name: 'Minotaur' }).click();
  await expect(page.getByRole('button', { name: 'Warrior' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Hunter' })).toBeEnabled();
  await page.getByRole('button', { name: /Druid/ }).click();
  await expect(page.getByRole('button', { name: 'Coming soon', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Warrior' }).click();
  await expect(page.getByRole('button', { name: 'Create character' })).toBeEnabled();
  await page.getByRole('button', { name: 'Spotted' }).click();
  await expect(page.getByRole('button', { name: 'Spotted' })).toHaveClass(/on/);
  await page.getByRole('button', { name: 'Horns: next' }).click();
  await expect(page.getByText('2 / 7')).toBeVisible();
  await expect(page.getByText('Hairstyle')).toBeHidden();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/minotaur_kreator.png' });
  expect(errors).toEqual([]);
});

for (const cls of ['warrior', 'hunter'] as const) {
  test(`minotaur-${cls} wchodzi do gry z własnym arkuszem`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await enterGame(page, cls === 'warrior' ? 'Byk' : 'Strzelec', 'minotaur', cls);
    expect(await page.evaluate(() => window.__game!.heroFrame())).toMatch(/^hero_(S|SE|E|NE|N|NW|W|SW)_/);
    const binds = await page.evaluate(() => Object.values(window.__game!.binds()));
    expect(binds).toContain(cls === 'warrior' ? 'power' : 'double');
    expect(binds).not.toContain('rotatoro');                    // dopiero po nauce w drzewku
    await page.screenshot({ path: `test-results/minotaur_${cls}.png` });
    expect(errors).toEqual([]);
  });
}
