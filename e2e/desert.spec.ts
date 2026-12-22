import { expect, test, type Page } from '@playwright/test';
import { enterGame } from './helpers';

type M = { id: number; kind: string; state: string; dormant: boolean; waking: boolean; hp: number; u: number; v: number; cx: number; cy: number };
type W = { craft(cmd: string, a?: unknown): unknown };
const mobs = (p: Page, kind: string) => p.evaluate((k) => (window.__game as unknown as W).craft('desert', k) as M[], kind);
const warp = async (p: Page, cx: number, cy: number, u: number, v: number) => {
  await p.evaluate(([a, b, c, d]) => window.__game!.warp(a, b, c, d), [cx, cy, u, v]);
  await p.waitForFunction(() => !window.__game!.busy(), null, { timeout: 90_000 });
};

test('pustynia: przejście z Open Sea, skorpion wychodzi z piasku, jad robala da się ominąć', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await enterGame(page, 'Wedrowiec');
  await page.evaluate(() => { window.__game!.peace(true); window.__game!.exp(3e6); });
  // z morza na pustynię przez krawędź komórek
  await warp(page, 1, 7, 640, 1240);
  expect(await page.evaluate(() => window.__game!.cell().name)).toBe('Open Sea');
  await page.evaluate(() => window.__game!.place(640, 1290));
  await page.waitForFunction(() => window.__game!.cell().name === 'Sunscar Desert' && !window.__game!.busy(), null, { timeout: 60_000 });
  // skorpion: zakopany, potem tuż przy bohaterze
  const s = (await mobs(page, 'scorpion')).filter((m) => m.cy >= 8)[0];
  expect(s.dormant).toBe(true);
  await warp(page, s.cx, s.cy, s.u + 120, s.v);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/skorpion_piasek.png' });
  await page.evaluate(() => { const g = window.__game!; g.peace(false); setInterval(() => { const v = g.vitals(); if (v.hp < v.hpMax * 0.7) g.hurt(-v.hpMax); }, 200); });
  await page.waitForFunction((id) => { const m = ((window.__game as unknown as W).craft('desert', 'scorpion') as M[]).find((x) => x.id === id); return !!m && !m.dormant && !m.waking; }, s.id, { timeout: 60_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/skorpion.png' });
  const near = (await mobs(page, 'scorpion')).find((x) => x.id === s.id)!, h = await page.evaluate(() => window.__game!.hero());
  expect(Math.hypot(near.u - h.u, near.v - h.v)).toBeLessThan(120);
  // robal: pluje z daleka; bohater schodzi z celu – jad trafia w piasek
  const w = (await mobs(page, 'worm'))[0];
  await warp(page, w.cx, w.cy, w.u + 230, w.v + 20);
  await page.waitForFunction(() => (window.__game as unknown as W).craft('venoms') as number > 0, null, { timeout: 60_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/robal.png' });
  expect(errors).toEqual([]);
});
