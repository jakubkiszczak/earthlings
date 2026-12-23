import { expect, test } from '@playwright/test';
import { enterGame, keepAlive } from './helpers';

test('miasto: strażnicy bronią bram, skrzynia przy fontannie, wnętrze sklepu', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Mieszczanin');
  await page.evaluate(() => window.__game!.peace(true));
  expect(await page.evaluate(() => window.__game!.guards().length)).toBe(10);    // 8 przy bramach + 2 na patrolu
  // mieszkańcy: młoda kobieta i dziadek, kliknięcie → kwestia na czacie
  const folk = await page.evaluate(() => window.__game!.folk().filter((f) => f.u < 20_000));      // dalej na wschód – mieszkańcy Tornemii
  expect(folk.map((f) => f.name).sort()).toEqual(['Amara', 'Captain Borro', 'Clara', 'Golin', 'Gorm the Woodcutter', 'Liwia', 'Mitrandus', 'Stephen', 'Walle']);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/miasto_fontanna.png' });

  // skrzynia: przedmiot z plecaka do skrzyni; zapis wspólny dla konta (osobny klucz)
  await page.evaluate(() => window.__game!.give('helm2'));
  await page.evaluate(() => window.__game!.openStash());
  await page.waitForFunction(() => window.__game!.stashOpen(), null, { timeout: 60_000 });
  // skrzynia otwiera ekwipunek obok siebie; przedmiot przeciągany (drag & drop) z plecaka do skrzyni i z powrotem
  await expect(page.locator('.inv.open')).toBeVisible();
  await expect(page.locator('.stash2')).toBeVisible();
  await page.locator('.inv .ibag[data-key^="bag:"]').first().dragTo(page.locator('.stash2 .sgrid'));
  await expect(page.locator('.stash2 .sslot.full')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('glastemia.stash')!).items)).toContain('helm2');
  // najechanie: statystyki przedmiotu
  await page.locator('.stash2 .sslot.full').hover();
  await expect(page.locator('.tip')).toContainText('Iron Helmet');
  await expect(page.locator('.tip')).toContainText('Armor');
  await page.screenshot({ path: 'test-results/skrzynia.png' });
  await page.locator('.stash2 .sslot.full').dragTo(page.locator('.inv .igrid .ibag').nth(5));
  await expect(page.locator('.stash2 .sslot.full')).toHaveCount(0);
  await page.locator('.inv .ibag[data-key^="bag:"]').first().dragTo(page.locator('.stash2 .sgrid'));
  await expect(page.locator('.stash2 .sslot.full')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.stash2')).toBeHidden();
  await expect(page.locator('.inv.open')).toHaveCount(0);

  // strażnik: potwór podprowadzony pod wschodnią bramę ginie
  await page.evaluate(() => window.__game!.warp(2, 1, 60, 640));
  await page.waitForFunction(() => window.__game!.cell().cx === 2 && !window.__game!.busy() && window.__game!.mobs().length > 5, null, { timeout: 60_000 });
  // wilk albo szkielet (zombie ma teraz 300 HP – strażnik potrzebuje więcej czasu)
  const mob = await page.evaluate(() => { const l = window.__game!.mobs(); return l.find((m) => m.kind !== 'zombie') ?? l[0]; });
  const g = await page.evaluate(() => window.__game!.guards().sort((a, b) => b.u - a.u)[0]);
  // bez peace(): w nim potwór po każdym ciosie wraca do pełnego zdrowia (calmMob) i ginie tylko od dwóch strażników naraz
  await keepAlive(page);
  await page.evaluate(() => window.__game!.peace(false));
  // potwór może odejść spod bramy (ucieczka, pościg) – co kilka sekund odprowadzamy go z powrotem
  await expect.poll(async () => {
    const st = await page.evaluate((id) => window.__game!.mobState(id), mob.id);
    if (st !== 'dead') await page.evaluate(([id, u, v]) => window.__game!.moveMob(id, u + 40, v), [mob.id, g.u, g.v]);
    return st;
  }, { timeout: 120_000, intervals: [4_000] }).toBe('dead');
  await page.evaluate(() => window.__game!.peace(true));
  await page.screenshot({ path: 'test-results/straznik.png' });

  // wnętrze sklepu z wyposażeniem; wejście i wyjście bez ekranu wczytywania (krótkie wygaszenie)
  let sawLoading = false;
  await page.exposeFunction('__sawLoading', () => { sawLoading = true; });
  await page.evaluate(() => {
    const ls = document.querySelector('.loading-screen')!;
    new MutationObserver(() => { if (ls.classList.contains('on')) (window as unknown as { __sawLoading(): void }).__sawLoading(); }).observe(ls, { attributes: true });
  });
  await page.evaluate(() => { void window.__game!.warp(1, 1, 200, 140); });
  await page.waitForFunction(() => window.__game!.cell().cx === 1 && !window.__game!.busy(), null, { timeout: 60_000 });
  sawLoading = false;
  await page.evaluate(() => { void window.__game!.warp(100, 100, 200, 140); });
  await page.waitForFunction(() => window.__game!.cell().name === 'Shop' && !window.__game!.busy(), null, { timeout: 60_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/sklep_wnetrze.png' });
  const t0 = Date.now();
  await page.evaluate(() => { void window.__game!.warp(1, 1, 200, 140); });
  await page.waitForFunction(() => window.__game!.cell().cx === 1 && !window.__game!.busy(), null, { timeout: 60_000 });
  expect(Date.now() - t0).toBeLessThan(6000);    // miasto zostało w pamięci (bez pobierania)
  expect(sawLoading).toBe(false);
  expect(errors).toEqual([]);
});
