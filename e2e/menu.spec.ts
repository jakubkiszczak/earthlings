import { expect, test } from '@playwright/test';

test('logowanie → menu → kreator → gra; zapis postaci i usuwanie', async ({ page }) => {
  test.setTimeout(300_000);                      // wolny runner CI: dwa wczytania gry i przeładowania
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
  // do usuwania postaci: w sesji tylko skrót hasła (PBKDF2), nigdy samo hasło
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('sekret123');
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('glastemia.session') ?? '')).toContain('hash');       // skrót liczy się chwilę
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
  await expect(page.locator('.slot.empty')).toHaveCount(9);
  await page.getByRole('button', { name: 'New character' }).click();

  // kreator: okno jak ekwipunek; 30 fryzur, 30 kolorów włosów i brody (przewijanie strzałkami), ciemna skóra, opis klasy
  await expect(page.locator('.iwtitle', { hasText: 'New character' })).toBeVisible();
  await expect(page.getByText('Build')).toBeHidden();          // budowa – tylko półolbrzym
  await expect(page.locator('.carousel').first()).toContainText('1 / 30');
  await expect(page.locator('.carousel').nth(1)).toContainText('Brown 1 / 30');
  await expect(page.locator('.clsinfo')).toContainText('front-line fighter');
  await page.getByRole('button', { name: 'Wizard' }).click();
  await expect(page.locator('.clsinfo')).toContainText('spellcaster');
  await page.getByRole('button', { name: 'Hairstyle: previous' }).click();
  await expect(page.locator('.carousel').first()).toContainText('Bald');
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.getByRole('button', { name: 'Beard: next' }).click();
  await expect(page.locator('.carousel').nth(2)).toContainText('Stubble');
  await page.getByRole('button', { name: 'Beard colour: previous' }).click();
  await expect(page.locator('.carousel').nth(3)).toContainText('Lilac 30 / 30');
  await page.screenshot({ path: 'test-results/menu_kreator_mag.png' });
  // elfka łowczyni, kok, blond, jasna skóra; broda zablokowana (elfy i kobiety)
  await page.getByRole('button', { name: 'Elf' }).click();
  await page.getByRole('button', { name: 'Hunter' }).click();
  await page.getByRole('button', { name: 'Female' }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Hairstyle: next' }).click();
  await expect(page.locator('.carousel').first()).toContainText('Bun');
  await page.getByTitle('Blond').first().click();
  await expect(page.locator('.opt.on', { hasText: 'Fair' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Beard: next' })).toBeDisabled();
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
  await expect(page.locator('.csum')).toContainText('Health 210');   // elf łowca: Witalność 11 → 210 HP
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
  await expect(page.locator('.iwtitle', { hasText: 'Choose your character' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.slot .sname')).toHaveText(['Lirael']);

  // usuwanie: hasło konta, czerwone ostrzeżenie, usunięcie po 4 h z licznikiem; można anulować
  await page.reload();
  await page.getByLabel('Password').fill('sekret123');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.iwwarn')).toContainText('cannot be undone');
  await page.getByLabel('Account password').fill('zle-haslo');
  await page.getByRole('button', { name: 'Delete forever' }).click();
  await expect(page.locator('.iwdelete')).toContainText('Wrong password');
  await page.getByLabel('Account password').fill('sekret123');
  await page.getByRole('button', { name: 'Delete forever' }).click();
  await expect(page.locator('.stimer')).toContainText(/3 h 59 min/);
  await expect(page.getByRole('button', { name: 'Enter the game' })).toBeDisabled();
  await page.screenshot({ path: 'test-results/menu_usuwanie.png' });
  await page.getByRole('button', { name: 'Cancel deletion' }).click();
  await expect(page.locator('.stimer')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enter the game' })).toBeEnabled();
  // po upływie terminu postać znika
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByLabel('Account password').fill('sekret123');
  await page.getByRole('button', { name: 'Delete forever' }).click();
  await expect(page.locator('.stimer')).toBeVisible();                 // hasło sprawdza się chwilę (skrót)
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('earthlings.saves')!); s.chars[0].deleteAt = Date.now() + 1500; localStorage.setItem('earthlings.saves', JSON.stringify(s)); });
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('.slot.empty')).toHaveCount(9, { timeout: 10_000 });
  expect(errors).toEqual([]);
});
