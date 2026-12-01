// Łowienie ryb – czysta logika: szansa złowienia (Szczęście, minigierka) i losowanie gatunku (poziom łowiska, rzadkość).
//
// Zasady (balans – najrzadsze ryby mają zostać rzadkie i drogie):
// 1. Czy coś bierze: 20% przy startowym Szczęściu (5), +1 pkt % za każdy punkt Szczęścia, +10 pkt % po trafieniu
//    w zielone pole minigierki; od 5% do 95%.
// 2. Jaki gatunek: łowisko poziomu S ma ryby ze wszystkich poziomów 1…S. Waga poziomu t = q^(t−1) – każdy wyższy
//    poziom jest rzadszy (q = 0,6 przy Szczęściu 5, +0,005 za punkt, maks. 0,75). Na łowisku 10: przy q = 0,6 ryby
//    poziomu 10 to ok. 0,4% połowów, przy q = 0,75 – ok. 2%; ryby poziomu 1 to 40% / 27%.
// 3. W obrębie poziomu droższy gatunek jest rzadszy: waga = (najtańszy / cena)^0,7 – rekin to ok. 1/5 ryb poziomu 10,
//    czyli 0,08–0,4% połowów na najlepszym łowisku.
import { BALANCE } from '../data/balance';
import { FISH, type FishDef } from './crafting';
import type { Rng } from './combat';

/** szansa złowienia ryby: 20% przy startowym Szczęściu (5), +1% za każdy punkt Szczęścia; trafiona minigierka +10% */
export function fishChance(luck: number, green = false): number {
  const f = BALANCE.fishing;
  return Math.min(f.max, Math.max(f.min, f.base + f.perLuck * (luck - f.fromLuck) + (green ? f.greenBonus : 0))) / 100;
}

/** współczynnik rzadkości q: im większy, tym częściej wyższe (rzadsze) poziomy ryb */
export function rareFactor(luck: number): number {
  const f = BALANCE.fishing;
  return Math.min(f.rareMax, Math.max(f.rareMin, f.rare + f.rarePerLuck * (luck - f.fromLuck)));
}

/** szanse gatunków na łowisku poziomu spotLvl (suma 1) */
export function fishOdds(spotLvl: number, luck: number): { fish: FishDef; p: number }[] {
  const q = rareFactor(luck), pow = BALANCE.fishing.valuePow;
  const out: { fish: FishDef; w: number }[] = [];
  for (let t = 1; t <= spotLvl; t++) {
    const tier = FISH.filter((x) => x.lvl === t);
    const cheap = Math.min(...tier.map((x) => x.value));
    const ws = tier.map((x) => (cheap / x.value) ** pow);
    const sum = ws.reduce((a, b) => a + b, 0);
    tier.forEach((x, i) => out.push({ fish: x, w: (q ** (t - 1) * ws[i]) / sum }));
  }
  const total = out.reduce((a, b) => a + b.w, 0);
  return out.map((o) => ({ fish: o.fish, p: o.w / total }));
}

/** losowanie złowionego gatunku */
export function rollFish(spotLvl: number, luck: number, rng: Rng): FishDef {
  const odds = fishOdds(spotLvl, luck);
  let r = rng();
  for (const o of odds) { r -= o.p; if (r <= 0) return o.fish; }
  return odds[odds.length - 1].fish;
}
