import type { Page } from '@playwright/test';

/** wejście do gry z pominięciem kreatora: postać testowa (tworzona przy pierwszym użyciu) */
export async function enterGame(page: Page, name = "Tester", race: "human" | "elf" | "dwarf" | "minotaur" | "orc" | "undead" | "halfling" = "human", cls: "warrior" | "hunter" | "wizard" | "healer" | "darkknight" = "warrior") {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__menu);
  await page.evaluate(([n, r, c]) => window.__menu!.quickPlay(n, r as never, c as never), [name, race, cls]);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
}

/** szybkość ataku ze Zwinności (3 s na start) – w wolnym CI bohater podleczany, żeby zdążył zabić wilka */
export async function keepAlive(page: Page) {
  await page.evaluate(() => setInterval(() => { const v = window.__game!.vitals(); if (!window.__game!.player().dead && v.hp > 0 && v.hp < v.hpMax / 2) window.__game!.hurt(-Math.round(v.hpMax / 2)); }, 300));
}
