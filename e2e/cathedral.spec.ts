// Zadanie Mitrandusa (zwój Meremora) i katedra w Stilden z jasnowidzem Dagastusem (solo – gotowe wskazówki).
import { expect, test } from '@playwright/test';
import { enterGame } from './helpers';

test('zwój Meremora: prośba, skrzynia w Sunken Halls, nagroda, katedra i pytanie do Dagastusa', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enterGame(page, 'Pielgrzym');
  const mere = (a?: string) => page.evaluate((x) => window.__game!.craft('meremor', x) as { stage: string; asking: boolean; seer: { u: number; v: number } | null }, a);
  const cell = () => page.evaluate(() => window.__game!.cell());
  const idle = () => page.waitForFunction(() => !window.__game!.busy());
  const door: [number, number] = [478, 900];
  await page.evaluate(() => window.__game!.peace(true));

  // przed zadaniem drzwi katedry są zamknięte
  await page.evaluate(([u, v]) => window.__game!.warp(1, 1, u + 60, v), door);
  await idle();
  await page.evaluate(([u, v]) => window.__game!.goTo(u, v), door);
  await page.waitForFunction(([u]) => Math.abs(window.__game!.hero().u - u) < 6, door);
  expect((await cell()).name).toBe('Stilden');

  // Mitrandus prosi o zwój
  await mere('active');
  await expect(page.locator('.qtracker[data-q="meremor"]')).toContainText("Meremor's Scroll");
  const at = await page.evaluate(async () => {
    const w = await (await fetch('generated/world/world.json')).json();
    const k = Object.keys(w.interiors), c = w.interiors.crypt2.dungeon.chests[0];
    return { cx: 100 + k.indexOf('crypt2') * 10, u: c.u as number, v: c.v as number };
  });
  await page.evaluate((c) => window.__game!.warp(c.cx, 100, c.u, c.v - 36), at);
  await idle();
  await page.keyboard.press('f');
  await expect.poll(async () => (await mere()).stage).toBe('scroll');

  // oddanie zwoju: okno rozmowy i nagroda
  await page.evaluate(() => window.__game!.warp(1, 1, 700, 700));
  await idle();
  const before = await page.evaluate(() => window.__game!.player().gold);
  await page.evaluate(() => window.__game!.talkTo('Mitrandus'));
  await page.getByRole('button', { name: 'Hand over the scroll' }).click();
  expect((await mere()).stage).toBe('done');
  expect(await page.evaluate(() => window.__game!.player().gold)).toBe(before + 1000);

  // wejście do katedry przez drzwi
  await page.evaluate(([u, v]) => window.__game!.warp(1, 1, u + 60, v), door);
  await idle();
  await page.evaluate(([u, v]) => window.__game!.goTo(u, v), door);
  await page.waitForFunction(() => window.__game!.cell().name === 'Cathedral', null, { timeout: 60_000 });
  await idle();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/cathedral.png' });

  // pytanie na czacie
  const s = (await mere()).seer!;
  await page.evaluate((p) => window.__game!.place(p.u + 40, p.v), s);
  await page.evaluate(() => window.__game!.sf('talkStaff', 'Dagastus'));
  await page.screenshot({ path: 'test-results/dagastus_dialog.png' });
  await page.getByRole('button', { name: 'Ask a question' }).click();
  await page.keyboard.type('Where are the vampires?');
  await page.keyboard.press('Enter');
  await expect(page.locator('.chatbox')).toContainText('Under the graveyard', { timeout: 20_000 });
  await page.screenshot({ path: 'test-results/dagastus.png' });

  // reset za 3000 złota: atrybuty do 1, punkty wracają; bez złota – odmowa
  const paid = async (gold: number) => {
    await page.evaluate((g) => { window.__game!.setGold(g); window.__game!.sf('talkStaff', 'Dagastus'); }, gold);
    await page.getByRole('button', { name: /Reset my skills/ }).click();
    await page.getByRole('button', { name: 'Pay 3000 gold' }).click();
    return page.evaluate(() => window.__game!.player().gold);
  };
  expect(await paid(2000)).toBe(2000);
  await page.keyboard.press('Escape');
  expect(await paid(3500)).toBe(500);
  await expect(page.locator('.chatbox')).toContainText('Your road starts anew');
  await page.screenshot({ path: 'test-results/dagastus_reset.png' });

  // wyjście na plac
  await page.evaluate(() => window.__game!.goTo(682, 176));
  await page.waitForFunction(() => window.__game!.cell().name === 'Stilden', null, { timeout: 60_000 });
  expect((await mere()).asking).toBe(false);
  expect(errors).toEqual([]);
});
