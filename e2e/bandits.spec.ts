import { expect, test, type Page } from '@playwright/test';
import { enterGame, keepAlive } from './helpers';

type B = { id: number; variant: string; state: string; seated: boolean; hp: number; frame: string; u: number; v: number };
const bandits = (page: Page) => page.evaluate(() => window.__game!.north('bandits')) as Promise<B[]>;

test('obóz bandytów: siedzą przy ogniu, wstają i walczą, 300 exp, łup z materiałami', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enterGame(page, 'Banditslayer');
  await page.evaluate(() => window.__game!.peace(true));
  await page.evaluate(() => window.__game!.warp(3, -1, 1040, 320));
  await page.waitForFunction(() => window.__game!.cell().name === 'Dark Forest' && !window.__game!.busy());

  // trzech przy ognisku: łucznik i dwie maczugi (obóz w Dark Forest, lokalnie 1040, 464)
  await page.waitForFunction(() => (window.__game!.north('bandits') as { u: number; v: number }[]).filter((b) => Math.hypot(b.u - 1040, b.v - 464) < 200).length >= 3, null, { timeout: 30_000 });
  const camp = (await bandits(page)).sort((a, b) => Math.hypot(a.u - 1040, a.v - 464) - Math.hypot(b.u - 1040, b.v - 464)).slice(0, 3);
  expect(camp.map((b) => b.variant).sort()).toEqual(['archer', 'club', 'club']);
  expect(camp.every((b) => b.seated && b.state === 'idle')).toBe(true);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/bandits_camp.png' });

  // zauważają bohatera i wstają
  await keepAlive(page);
  await page.evaluate(() => window.__game!.peace(false));
  const ids = camp.map((b) => b.id);
  await page.waitForFunction((i) => (window.__game!.north('bandits') as B[]).filter((b) => i.includes(b.id)).every((b) => !b.seated && b.state !== 'idle'), ids, { timeout: 30_000 });
  // łucznik strzela, strzała albo maczuga dosięga bohatera (trafienie, unik lub parowanie nie kończy walki)
  await page.waitForFunction(() => window.__game!.vitals().hp < window.__game!.vitals().hpMax, null, { timeout: 60_000 });
  await page.screenshot({ path: 'test-results/bandits_fight.png' });

  // zabity bandyta: pełne doświadczenie
  const club = camp.find((b) => b.variant === 'club')!.id;
  const full = await page.evaluate((i) => window.__game!.mobs().find((m) => m.id === i)!.exp, club);      // zależy od poziomu bandyty
  await page.evaluate((i) => { window.__game!.north('weaken', i); window.__game!.attack(i); }, club);
  // cel bywa gubiony (unik, powrót bandyty do ogniska) – atak ponawiany; przy ognisku odzyskuje pełne zdrowie, więc osłabiany za każdym razem
  await expect.poll(() => page.evaluate((i) => { const k = window.__game!.player().kills; if (!k) { window.__game!.north('weaken', i); window.__game!.attack(i); } return k; }, club), { timeout: 150_000, intervals: [1500] }).toBeGreaterThanOrEqual(1);
  const won = await page.evaluate(() => window.__game!.player());
  expect(won.level > 1 || won.exp >= full).toBe(true);

  // łup z obozu trafia do materiałów
  await page.evaluate(() => { window.__game!.peace(true); window.__game!.north('campLoot'); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/bandits_loot.png' });
  const { u, v } = await page.evaluate(() => window.__game!.hero());
  for (const [du, dv] of [[16, 0], [8, 14], [-8, 14], [-16, 0], [-8, -14], [8, -14], [0, 0]]) {
    await page.evaluate(([a, b]) => window.__game!.place(a, b), [u + du, v + dv]);
    await page.waitForTimeout(250);
  }
  await page.waitForFunction(() => { const m = window.__game!.mats(); return ['rope', 'canvas', 'tar', 'iron_bar', 'wicker', 'oil'].every((k) => (m[k] ?? 0) >= 1); }, null, { timeout: 20_000 });
  expect(errors).toEqual([]);
});
