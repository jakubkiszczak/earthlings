import { expect, test } from '@playwright/test';

test('logowanie → menu → kreator → gra; zapis postaci i usuwanie', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Glastemia' })).toBeVisible();
  await expect(page.locator('.mver')).toContainText('version 0.1.0');
  await page.screenshot({ path: 'test-results/menu_login.png' });
  // logowanie jeszcze nie działa: „Zaloguj” wpuszcza zawsze, hasło nie jest nigdzie zapisywane
  await page.getByLabel('Username or e-mail').fill('gracz');
  await page.getByLabel('Password').fill('sekret123');
  await page.getByRole('button', { name: 'Log in' }).click();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('sekret123');
  await expect(page.getByRole('link', { name: 'Support us' })).toHaveAttribute('href', 'https://www.patreon.com/cw/glastemia');
  await page.screenshot({ path: 'test-results/menu_glowne.png' });
  // ustawienia gry: głośność muzyki i efektów zapisują się w przeglądarce
  await page.getByRole('button', { name: 'Game settings' }).click();
  await page.getByLabel('Music volume').fill('40');
  await page.getByLabel('Sound effects volume').fill('30');
  expect(await page.evaluate(() => [localStorage.getItem('glastemia.music'), localStorage.getItem('glastemia.volume')])).toEqual(['0.4', '0.3']);
  await page.getByRole('button', { name: 'Back' }).click();
  // ustawienia konta: zmiana hasła (na razie tylko komunikat)
  await page.getByRole('button', { name: 'Account settings' }).click();
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.locator('.note')).toContainText('Accounts are not available yet');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('.slot.empty')).toHaveCount(3);
  await page.getByRole('button', { name: 'New character' }).click();

  // kreator: bez budowy ciała; kolor skóry, fryzura, kolor włosów, broda
  await expect(page.getByText('Build')).toHaveCount(0);
  await page.getByRole('button', { name: 'Stubble', exact: true }).click();
  await expect(page.locator('.opt.on', { hasText: 'Stubble' })).toHaveCount(1);
  // elfka łowczyni, kok, blond, jasna skóra; broda zablokowana (elfy i kobiety)
  await page.getByRole('button', { name: 'Elf' }).click();
  await page.getByRole('button', { name: 'Hunter' }).click();
  await page.getByRole('button', { name: 'Female' }).click();
  await page.getByRole('button', { name: 'Bun', exact: true }).click();
  await page.getByRole('button', { name: 'Blond' }).first().click();
  await expect(page.locator('.opt.on', { hasText: 'Fair' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Long beard', exact: true })).toBeDisabled();
  // bez nazwy i bez rozdzielonych punktów – błędy
  await page.getByRole('button', { name: 'Create character' }).click();
  await expect(page.locator('.err')).toContainText('3 characters');
  await page.getByLabel('Character name').fill('Lirael');
  await page.getByRole('button', { name: 'Create character' }).click();
  await expect(page.locator('.err')).toContainText('Spend all');
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Dexterity plus' }).click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Intelligence plus' }).click();
  await expect(page.getByRole('button', { name: 'Strength plus' })).toBeDisabled();
  await expect(page.locator('.points b')).toHaveText('0');
  await expect(page.locator('.csum')).toContainText('Health 250');   // elf łowca: Witalność 15 → 250 HP
  await page.screenshot({ path: 'test-results/menu_kreator.png' });
  await page.getByRole('button', { name: 'Create character' }).click();

  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  await expect(page.locator('.pname')).toContainText('Lirael');
  await expect(page.locator('.pname')).toContainText('Hunter');
  await expect(page.locator('.expp')).toContainText('Lv 1');
  const look = await page.evaluate(() => JSON.parse(localStorage.getItem('earthlings.saves')!).chars[0].look);
  expect(look).toMatchObject({ gender: 'female', hair: 'bun', hairColor: 'blond', beard: 'none', skin: 'fair' });
  await page.screenshot({ path: 'test-results/menu_gra.png' });

  // zapis: po odświeżeniu postać jest na liście, z zapisaną pozycją
  await page.evaluate(() => window.__game!.place(700, 600));
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('.slot .sname')).toHaveText(['Lirael']);
  await expect(page.locator('.slot canvas')).toHaveCount(1);          // podgląd jak w grze, bez ilustracji AI
  await expect(page.locator('.slot img')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/menu_wybor.png' });
  await page.getByRole('button', { name: 'Enter the game' }).click();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  const h = await page.evaluate(() => window.__game!.hero());
  expect(Math.round(h.u)).toBe(700);

  // Esc → „Exit to menu”: zapis i powrót do wyboru postaci (bez logowania)
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Exit to menu' }).click();
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.slot .sname')).toHaveText(['Lirael']);

  // usuwanie z potwierdzeniem
  await page.reload();
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete forever' }).click();
  await expect(page.locator('.slot.empty')).toHaveCount(3);
  expect(errors).toEqual([]);
});
