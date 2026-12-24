// Dziennik zadań (czysta logika): jedna lista ze wszystkich zadań (Liwia, The Stone Face, zwój Meremora, zlecenia Walle'a, Gorma i Bogumiła),
// cele na mapie i do nawigacji oraz ustawienia gracza (quests.log): co widać na liście po lewej i dokąd prowadzą strzałki.
import { BALANCE } from '../data/balance';
import { CAMPS } from '../data/structures';
import { ALLIANCE_TITLE, allianceGoal, allMet, LEADERS, ODRIC, type AllyState } from './alliance';
import type { ClassId, Race } from './character';
import { alesGiven, campsDown, jobGoal, JOB_IDS, JOB_TITLES, jobReady, jobReward, rewardText, type JobId, type JobsState } from './jobs';
import { MEREMOR_TITLE, meremorGoal, SCROLL_LEVEL, type MeremorState } from './meremor';
import { DRAUGHT, fishOf, SF_TITLE, sfObjective, type SfState } from './stoneface';

export type QuestId = 'liwia' | 'stoneface' | 'meremor' | 'alliance' | JobId;
export const QUEST_IDS: QuestId[] = ['liwia', 'stoneface', 'meremor', 'alliance', ...JOB_IDS];
/** cel: miejsce w świecie (g – teksele) albo w budynku / podziemiach (klucz wnętrza i punkt w nim) */
export type Spot = { g: [number, number] } | { in: string; at: [number, number] };
export interface QuestEntry { id: QuestId; title: string; giver: string; done: boolean; goal: string; story: string; reward: string; spots: Spot[] }

export interface LogState { /** zadania schowane z listy po lewej */ off: QuestId[]; /** zadanie, do którego prowadzą strzałki */ nav: QuestId | null }
export function logFromSave(q: unknown): LogState {
  const o = (q && typeof q === 'object' ? (q as Record<string, unknown>).log : null) as { off?: unknown; nav?: unknown } | null, ok = (x: unknown): x is QuestId => QUEST_IDS.includes(x as QuestId);
  return { off: Array.isArray(o?.off) ? [...new Set(o.off.filter(ok))] : [], nav: ok(o?.nav) ? o.nav : null };
}

export interface LogCtx {
  liwia: { stage: string; kills: number; need: number }; sf: SfState; mere: MeremorState; ally: AllyState; jobs: JobsState;
  cls: ClassId; race: Race; count(id: string): number; fishIds: string[];
  /** strażnicy: gdzie teraz stoją (kolejność jak liczniki zlecenia) */
  guards: [number, number][];
  folk(name: string): [number, number]; staff(room: string, name: string): [number, number];
  graveyard: [number, number]; berries: [number, number][]; toadstools: [number, number][]; scroll: [number, number];
}
const cell = (cx: number, cy: number): Spot => ({ g: [(cx + 0.5) * 1280, (cy + 0.5) * 1280] });

function sfSpots(c: LogCtx): Spot[] {
  const s = c.sf, who = (n: string): Spot[] => [{ g: c.folk(n) }], inn = (n: string, room = 'tavern'): Spot[] => [{ in: room, at: c.staff(room, n) }], n = c.count;
  if (s.stage === 'town') return who('Liwia');
  if (!s.amara) return who('Amara');
  if (!s.walle) return who('Walle');
  if (!s.tyson) return inn('Tyson', 'tavern_up');
  if (!s.paid) {
    if (!n('tobacco')) return s.ellie === 1 ? inn('Hanka') : s.ellie === 2 && !n('flowers') ? who('Amara') : inn('Ellie');
    return n('bread') && fishOf({ count: n, liwiaDone: true }, c.fishIds) ? inn('Tyson', 'tavern_up') : who('Amara');
  }
  if (s.coach === 0) return inn('Tyson', 'tavern_up');
  if (!s.recipe) return who('Mitrandus');
  if (n('calm_draught')) return inn('Tyson', 'tavern_up');
  if (DRAUGHT.every((id) => n(id) > 0)) return [{ in: 'shop', at: c.staff('shop', 'Mailo') }];
  return [...(n('berries') ? [] : c.berries.map((g) => ({ g }))), ...(n('toadstool') ? [] : c.toadstools.map((g) => ({ g }))), ...(n('bottle') ? [] : who('Amara'))];
}

function jobSpots(id: JobId, c: LogCtx): Spot[] {
  const j = c.jobs[id], ctx = { count: c.count, guards: c.guards.length }, B = BALANCE.jobs;
  if (id === 'venom') return jobReady(id, c.jobs, ctx) ? [{ in: 'tavern', at: c.staff('tavern', 'Bogumi') }] : [cell(1, 8), cell(2, 8), cell(1, 9), cell(2, 9)];
  if (jobReady(id, c.jobs, ctx)) return [{ g: c.folk(id === 'logs' ? 'Gorm the Woodcutter' : 'Walle') }];
  if (id === 'beasts') return [...((j.n.wolf ?? 0) < B.beasts.wolves ? [cell(1, 0), cell(2, 1), cell(1, 2)] : []), ...((j.n.skeleton ?? 0) < B.beasts.skeletons ? [cell(-1, -1), cell(3, 1), cell(-1, 0)] : [])];
  if (id === 'camps') { const down = campsDown(j); return CAMPS.flatMap((k, i) => (down.includes(i) ? [] : [{ g: [k.g[0], k.g[1]] as [number, number] }])); }
  if (id === 'ales') return c.count('ale') > 0 ? c.guards.flatMap((g, i) => (j.n[i] ? [] : [{ g }])) : [{ in: 'tavern', at: c.staff('tavern', 'Bogumi') }];
  return [cell(0, 1), cell(0, 0), cell(0, 2)];
}

/** zadania przyjęte i skończone (w toku najpierw) */
export function questEntries(c: LogCtx): QuestEntry[] {
  const out: QuestEntry[] = [], ctx = { count: c.count, guards: c.guards.length }, S = BALANCE.stoneface, M = BALANCE.meremor;
  if (c.liwia.stage !== 'none') out.push({
    id: 'liwia', title: "Liwia's Magic Book", giver: 'Liwia', done: c.liwia.stage === 'done', reward: "100 gold, Liwia's Ring and 300 experience",
    story: 'Liwia lost her magic book at the graveyard. One of the zombies must have taken it.',
    goal: c.liwia.stage === 'book' ? 'Bring the book back to Liwia.' : `Slay zombies at the graveyard: ${Math.min(c.liwia.kills, c.liwia.need)}/${c.liwia.need}`,
    spots: [{ g: c.liwia.stage === 'book' ? c.folk('Liwia') : c.graveyard }],
  });
  if (c.sf.stage !== 'none') out.push({
    id: 'stoneface', title: SF_TITLE, giver: 'Liwia', done: false, reward: `${S.cureGold} gold and ${S.cureExp} experience`,
    story: 'Travellers whisper about a giant stone face in the north. The coachman of the lost caravan has seen it.',
    goal: sfObjective(c.sf, { count: c.count, liwiaDone: true }, c.fishIds), spots: sfSpots(c),
  });
  if (c.mere.stage !== 'none') out.push({
    id: 'meremor', title: MEREMOR_TITLE, giver: 'Mitrandus', done: c.mere.stage === 'done', reward: `${M.exp} experience, ${M.gold} gold and ${M.scrolls} Town Scrolls`,
    story: "The last notes of Mitrandus' ancestor lie locked away in the catacombs under the graveyard.",
    goal: meremorGoal(c.mere) ?? '', spots: c.mere.stage === 'scroll' ? [{ g: c.folk('Mitrandus') }] : [{ in: SCROLL_LEVEL, at: c.scroll }],
  });
  if (c.ally.stage !== 'none') out.push({
    id: 'alliance', title: ALLIANCE_TITLE, giver: ODRIC, done: false, reward: `${BALANCE.alliance.gold} gold and ${BALANCE.alliance.exp} experience`,
    story: 'Seven peoples quarrel over the empty throne of Tornemia while something climbs from the deepest caves. Win the word of every leader, so that their finest mages and warriors can open the gate to the underground together.',
    goal: allianceGoal(c.ally) ?? '',
    spots: c.ally.stage === 'reported' ? [] : allMet(c.ally) ? [{ in: 'palace', at: c.staff('palace', ODRIC) }]
      : LEADERS.filter((l) => !c.ally.met.includes(l.race)).map((l): Spot => (l.hall ? { in: l.hall, at: c.staff(l.hall, l.name) } : { g: c.folk(l.name) })),
  });
  const STORY: Record<JobId, string> = {
    beasts: 'Wolves and skeletons creep closer to the gates of Stilden every night.', camps: 'Bandits have pitched their camps along the roads.',
    ales: 'The guards of Stilden are tired and their spirits are low. A mug of ale will help.', logs: 'Gorm needs timber, and any tree outside the walls will do.',
    venom: 'The innkeeper found an old family recipe for a tincture made with the venom of a giant scorpion.',
  };
  for (const id of JOB_IDS) if (c.jobs[id].stage !== 'none') out.push({
    id, title: JOB_TITLES[id], giver: id === 'logs' ? 'Gorm the Woodcutter' : id === 'venom' ? 'Bogumił' : 'Walle', done: c.jobs[id].stage === 'done', reward: rewardText(jobReward(id, c.cls, c.race)), story: STORY[id],
    goal: jobGoal(id, c.jobs, ctx) ?? '', spots: c.jobs[id].stage === 'active' ? jobSpots(id, c) : [],
  });
  for (const q of out) if (q.done) { q.goal = 'Completed.'; q.spots = []; }
  return out.sort((a, b) => Number(a.done) - Number(b.done));
}
export { alesGiven };
