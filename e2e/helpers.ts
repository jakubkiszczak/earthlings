import type { Page } from '@playwright/test';

/** wejście do gry z pominięciem kreatora: postać testowa (tworzona przy pierwszym użyciu) */
export async function enterGame(page: Page, name = "Tester", race: "human" | "elf" | "dwarf" | "minotaur" | "orc" | "undead" | "halfling" | "halfgiant" = "human", cls: string = "warrior") {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__menu);
  await page.evaluate(([n, r, c]) => window.__menu!.quickPlay(n, r as never, c as never), [name, race, cls]);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  // statek piracki pływa tylko w swoim teście (pirates.spec.ts) – gdzie indziej jego strzały psułyby scenariusz
  await page.evaluate(() => (window.__game as unknown as { craft(c: string, a: unknown): unknown }).craft('pirates', 'off'));
}

/** szybkość ataku ze Zwinności (3 s na start) – w wolnym CI bohater podleczany, żeby zdążył zabić wilka */
export async function keepAlive(page: Page) {
  await page.evaluate(() => setInterval(() => { const v = window.__game!.vitals(); if (!window.__game!.player().dead && v.hp > 0 && v.hp < v.hpMax / 2) window.__game!.hurt(-Math.round(v.hpMax / 2)); }, 300));
}
