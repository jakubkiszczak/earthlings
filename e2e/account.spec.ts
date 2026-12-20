import { expect, test } from '@playwright/test';

// Konto w przeglądarce: rejestracja, postać zapisana na serwerze, powrót po przeładowaniu, odrzucenie podrobionego postępu.
test('konto: rejestracja, postać na serwerze, powrót do gry', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [], id = Date.now().toString(36), name = `Kto ${id.slice(-5)}`;
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { if (!location.search) history.replaceState(null, '', '?server=2568'); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Username').fill(`gracz_${id}`);
  await page.getByLabel('E-mail').fill(`gracz_${id}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('zielony-smok-77');
  await page.getByLabel('Repeat password').fill('inne-haslo-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText('do not match');
  await page.getByLabel('Repeat password').fill('zielony-smok-77');
  await page.screenshot({ path: 'test-results/account-register.png' });
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`Logged in as gracz_${id}`)).toBeVisible();

  // postać przez to samo API, którego używa kreator; hasła i tokenu nie ma w localStorage
  await page.evaluate(async (n) => {
    const r = await fetch('http://localhost:2568/api/characters', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem('glastemia.token')}` },
      body: JSON.stringify({ name: n, race: 'human', cls: 'warrior', look: {}, alloc: { str: 4, dex: 2, agi: 0, vit: 4, ene: 0, luc: 0 } }) });
    if (!r.ok) throw new Error(String(r.status));
  }, name);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('zielony-smok');
  const enter = async () => {
    await page.getByRole('button', { name: 'Join and play' }).click();
    await expect(page.locator('.slot .sname')).toHaveText([name]);
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 90_000 });
    await expect.poll(() => page.evaluate(() => window.__game!.online().connected), { timeout: 30_000 }).toBe(true);
  };
  await page.reload();
  await enter();

  // złoto wzięte znikąd: serwer nie przyjmuje, po powrocie jest stan z serwera
  await page.evaluate(() => window.__game!.setGold(50_000));
  await page.evaluate(() => dispatchEvent(new Event('beforeunload')));
  await expect(page.locator('.clog')).toContainText('did not accept part of your progress', { timeout: 30_000 });
  await page.reload();
  await page.getByRole('button', { name: 'Join and play' }).click();
  await expect(page.locator('.slot .sname')).toHaveText([name]);
  await page.screenshot({ path: 'test-results/account-select.png' });
  const gold = await page.evaluate(async () => (await (await fetch('http://localhost:2568/api/state', { headers: { Authorization: `Bearer ${sessionStorage.getItem('glastemia.token')}` } })).json()).chars[0].gold);
  expect(gold).toBeLessThan(1000);
  expect(errors).toEqual([]);
});
