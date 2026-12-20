// Zadanie Mitrandusa „Meremor's Scroll” (czysta logika, teksty po angielsku): zwój prapradziada czarodzieja leży w skrzyni
// w Sunken Halls (drugi poziom katakumb cmentarza, tam gdzie wampiry). Po oddaniu zwoju: nagroda i wejście do katedry.
// Stan w zapisie postaci (char.quests.meremor). Okno rozmowy – to samo co w „The Stone Face” (src/game/stoneface.ts).
import { BALANCE } from '../data/balance';
import type { Dialog } from './stoneface';

export const MEREMOR_TITLE = "Meremor's Scroll";
/** wnętrze, w którym leży zwój (skrzynia na końcu poziomu) */
export const SCROLL_LEVEL = 'crypt2';
export interface MeremorState { stage: 'none' | 'active' | 'scroll' | 'done' }

export function meremorFromSave(q: unknown): MeremorState {
  const o = q && typeof q === 'object' ? ((q as Record<string, unknown>).meremor as Record<string, unknown> | null) : null;
  const s = o && typeof o === 'object' ? o.stage : null;
  return { stage: s === 'active' || s === 'scroll' || s === 'done' ? s : 'none' };
}

const R = BALANCE.meremor;
const reward = `${R.exp} experience, ${R.gold} gold and ${R.scrolls} Town Scrolls`;
const WHO = 'Mitrandus';

/** rozmowa z Mitrandusem o zwoju; null – zadanie skończone */
export function meremorDialog(s: MeremorState): Dialog | null {
  if (s.stage === 'none') {
    return {
      who: WHO, note: `Reward: ${reward}. The cathedral will open its doors to you.`,
      text: "My great-great-grandfather Meremor was a wizard too. His last notes were never found. I suspect the scroll lies in the catacombs under the graveyard, down where the vampires dwell. Would you look for it? Go well prepared – that place shows no mercy.",
      choices: [{ label: 'I will find it', fx: [{ run: 'meremorAccept' }] }, { label: 'Not now', fx: [{ run: 'meremorLater' }] }],
    };
  }
  if (s.stage === 'active') {
    return { who: WHO, text: "Any trace of Meremor's scroll? Search the deepest halls of the catacombs, among the vampires. He would have locked it away in something sturdy.", choices: [{ label: 'I am still looking' }] };
  }
  if (s.stage === 'scroll') {
    return {
      who: WHO, note: `You receive ${reward}.`, text: "This is his hand! Meremor's own notes… Thank you, friend. He writes of a seer named Dagastus who still walks the cathedral. From today its doors stand open to you.",
      choices: [{ label: 'Hand over the scroll', fx: [{ run: 'meremorDone' }] }],
    };
  }
  return null;
}

/** cel pod ramką postaci; null – brak zadania w toku */
export const meremorGoal = (s: MeremorState) => (s.stage === 'active' ? "Find Meremor's scroll in the Sunken Halls, below the graveyard crypt."
  : s.stage === 'scroll' ? "Bring Meremor's scroll to Mitrandus in Stilden." : null);
/** drzwi katedry: dla postaci, które oddały zwój */
export const cathedralOpen = (s: MeremorState) => s.stage === 'done';
