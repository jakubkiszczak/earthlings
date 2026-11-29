import { expect, test } from '@playwright/test';

test('logowanie → menu → kreator → gra; zapis postaci i usuwanie', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Glastemia' })).toBeVisible();
  await expect(page.locator('.mver')).toContainText('wersja 0.1.0');
  await page.screenshot({ path: 'test-results/menu_login.png' });
  // logowanie jeszcze nie działa: „Zaloguj” wpuszcza zawsze, hasło nie jest nigdzie zapisywane
  await page.getByLabel('Login lub e-mail').fill('gracz');
  await page.getByLabel('Hasło').fill('sekret123');
  await page.getByRole('button', { name: 'Zaloguj' }).click();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('sekret123');
  await expect(page.getByRole('link', { name: 'Wesprzyj' })).toHaveAttribute('href', 'https://www.patreon.com/cw/glastemia');
  await page.screenshot({ path: 'test-results/menu_glowne.png' });
  // ustawienia gry: głośność muzyki i efektów zapisują się w przeglądarce
  await page.getByRole('button', { name: 'Ustawienia gry' }).click();
  await page.getByLabel('Głośność muzyki').fill('40');
  await page.getByLabel('Głośność efektów').fill('30');
  expect(await page.evaluate(() => [localStorage.getItem('glastemia.music'), localStorage.getItem('glastemia.volume')])).toEqual(['0.4', '0.3']);
  await page.getByRole('button', { name: 'Wróć' }).click();
  // ustawienia konta: zmiana hasła (na razie tylko komunikat)
  await page.getByRole('button', { name: 'Ustawienia konta' }).click();
  await page.getByRole('button', { name: 'Zmień hasło' }).click();
  await expect(page.locator('.note')).toContainText('Konta jeszcze nie działają');
  await page.getByRole('button', { name: 'Wróć' }).click();
  await page.getByRole('button', { name: 'Graj' }).click();
  await expect(page.locator('.slot.empty')).toHaveCount(3);
  await page.getByRole('button', { name: 'Nowa postać' }).click();

  // kreator: bez budowy ciała; kolor skóry, fryzura, kolor włosów, broda
  await expect(page.getByText('Budowa ciała')).toHaveCount(0);
  await page.getByRole('button', { name: 'Zarost', exact: true }).click();
  await expect(page.locator('.opt.on', { hasText: 'Zarost' })).toHaveCount(1);
  // elfka łowczyni, kok, blond, jasna skóra; broda zablokowana (elfy i kobiety)
  await page.getByRole('button', { name: 'Elf' }).click();
  await page.getByRole('button', { name: 'Łowca' }).click();
  await page.getByRole('button', { name: 'Kobieta' }).click();
  await page.getByRole('button', { name: 'Kok', exact: true }).click();
  await page.getByRole('button', { name: 'Blond' }).first().click();
  await expect(page.locator('.opt.on', { hasText: 'Jasna' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Długa', exact: true })).toBeDisabled();
  // bez nazwy i bez rozdzielonych punktów – błędy
  await page.getByRole('button', { name: 'Utwórz postać' }).click();
  await expect(page.locator('.err')).toContainText('3 znaki');
  await page.getByLabel('Nazwa postaci').fill('Lirael');
  await page.getByRole('button', { name: 'Utwórz postać' }).click();
  await expect(page.locator('.err')).toContainText('Rozdziel');
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Zręczność plus' }).click();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Energia plus' }).click();
  await expect(page.getByRole('button', { name: 'Siła plus' })).toBeDisabled();
  await expect(page.locator('.points b')).toHaveText('0');
  await expect(page.locator('.csum')).toContainText('Zdrowie 250');   // elf łowca: Witalność 15 → 250 HP
  await page.screenshot({ path: 'test-results/menu_kreator.png' });
  await page.getByRole('button', { name: 'Utwórz postać' }).click();

  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  await expect(page.locator('.pname')).toContainText('Lirael');
  await expect(page.locator('.pname')).toContainText('Łowca');
  await expect(page.locator('.lvl')).toHaveText('1');
  const look = await page.evaluate(() => JSON.parse(localStorage.getItem('earthlings.saves')!).chars[0].look);
  expect(look).toMatchObject({ gender: 'female', hair: 'bun', hairColor: 'blond', beard: 'none', skin: 'fair' });
  await page.screenshot({ path: 'test-results/menu_gra.png' });

  // zapis: po odświeżeniu postać jest na liście, z zapisaną pozycją
  await page.evaluate(() => window.__game!.place(700, 600));
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.getByRole('button', { name: 'Zaloguj' }).click();
  await page.getByRole('button', { name: 'Graj' }).click();
  await expect(page.locator('.slot .sname')).toHaveText(['Lirael']);
  await expect(page.locator('.slot canvas')).toHaveCount(1);          // podgląd jak w grze, bez ilustracji AI
  await expect(page.locator('.slot img')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/menu_wybor.png' });
  await page.getByRole('button', { name: 'Wejdź do gry' }).click();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  const h = await page.evaluate(() => window.__game!.hero());
  expect(Math.round(h.u)).toBe(700);

  // usuwanie z potwierdzeniem
  await page.reload();
  await page.getByRole('button', { name: 'Zaloguj' }).click();
  await page.getByRole('button', { name: 'Graj' }).click();
  await page.getByRole('button', { name: 'Usuń', exact: true }).click();
  await page.getByRole('button', { name: 'Usuń na zawsze' }).click();
  await expect(page.locator('.slot.empty')).toHaveCount(3);
  expect(errors).toEqual([]);
});
