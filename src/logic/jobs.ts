// Zlecenia mieszkańców Stilden (czysta logika, teksty po angielsku): Walle – obrona miasta (wilki i szkielety, obozy bandytów, ale dla
// strażników), Gorm – 15 pni drewna, Bogumił (karczmarz) – fiolka jadu skorpiona. Stan w zapisie postaci (char.quests.jobs). Rozmowa – Dialog jak w „The Stone Face”, wybory niosą
// efekt { run: 'job:accept:<id>' | 'job:done:<id>' | 'job:train' | 'job:trade' }, który wykonuje gra; nagrody (jobReward) zna też strażnik postępu na serwerze.
import { BALANCE } from '../data/balance';
import { CAMPS } from '../data/structures';
import type { ClassId, Race } from './character';
import { WOOD } from './crafting';
import { ITEMS, rareWeapon } from './items';
import type { Choice, Dialog } from './stoneface';

const B = BALANCE.jobs;
export const JOB_IDS = ['beasts', 'camps', 'ales', 'logs', 'venom'] as const;
export type JobId = (typeof JOB_IDS)[number];
export const JOB_TITLES: Record<JobId, string> = { beasts: 'Claws at the Gates', camps: 'Smoke on the Horizon', ales: 'A Round for the Guard', logs: 'Fifteen Good Logs', venom: 'The Family Tincture' };
export const WALLE_JOBS: JobId[] = ['beasts', 'camps', 'ales'];
/** n – liczniki: beasts { wolf, skeleton }, camps { nr obozu: zabici bandyci }, ales { nr strażnika: 1 } */
export interface JobState { stage: 'none' | 'active' | 'done'; n: Record<string, number> }
export type JobsState = Record<JobId, JobState>;
export interface JobCtx { count(id: string): number; /** strażnicy, którym należy się ale */ guards: number }

export function jobsFromSave(q: unknown): JobsState {
  const o = q && typeof q === 'object' ? ((q as Record<string, unknown>).jobs as Record<string, unknown> | null) : null;
  return Object.fromEntries(JOB_IDS.map((id) => {
    const r = (o && typeof o === 'object' ? o[id] : null) as { stage?: unknown; n?: unknown } | null;
    const n: Record<string, number> = {};
    if (r?.n && typeof r.n === 'object') for (const [k, v] of Object.entries(r.n).slice(0, 32)) if (/^[a-z0-9]{1,12}$/.test(k) && Number.isFinite(v)) n[k] = Math.max(0, Math.min(999, Math.floor(v as number)));
    return [id, { stage: r?.stage === 'active' || r?.stage === 'done' ? r.stage : 'none', n }];
  })) as JobsState;
}

/** obóz, do którego należy miejsce (bandyci gonią gracza kawałek od ogniska); −1 – żaden */
export function campAt(p: readonly [number, number]): number {
  let best = -1, bd: number = B.camps.radius;
  CAMPS.forEach((c, k) => { const d = Math.hypot(p[0] - c.g[0], p[1] - c.g[1]); if (d < bd) { bd = d; best = k; } });
  return best;
}
export const campsDown = (s: JobState) => Object.entries(s.n).filter(([, v]) => v >= B.camps.bandits).map(([k]) => Number(k));
export const alesGiven = (s: JobState) => Object.values(s.n).filter((v) => v > 0).length;

/** zabity potwór: komunikat o postępie albo null (zlecenia nie dotyczy) */
export function jobKill(s: JobsState, kind: string, pos: readonly [number, number]): string | null {
  const b = s.beasts;
  if (b.stage === 'active' && (kind === 'wolf' || kind === 'skeleton')) {
    const need = kind === 'wolf' ? B.beasts.wolves : B.beasts.skeletons;
    if ((b.n[kind] ?? 0) >= need) return null;
    b.n[kind] = (b.n[kind] ?? 0) + 1;
    return b.n[kind] === need || b.n[kind] % 5 === 0 ? `${kind === 'wolf' ? 'Wolves' : 'Skeletons'} ${b.n[kind]}/${need}` : '';
  }
  if (s.camps.stage === 'active' && kind === 'bandit') {
    const k = campAt(pos), n = s.camps.n;
    if (k < 0 || (n[k] ?? 0) >= B.camps.bandits) return null;
    n[k] = (n[k] ?? 0) + 1;
    return n[k] >= B.camps.bandits ? `Bandit camp destroyed ${Math.min(campsDown(s.camps).length, B.camps.camps)}/${B.camps.camps}` : `Bandits in this camp ${n[k]}/${B.camps.bandits}`;
  }
  return null;
}

/** drewno każdego rodzaju liczy się do zlecenia Gorma */
export const logCount = (c: Pick<JobCtx, 'count'>) => WOOD.reduce((a, w) => a + c.count(w.id), 0);
/** które pnie oddać (najtańsze najpierw) */
export function logsToGive(count: (id: string) => number, need: number = B.logs.logs): Record<string, number> {
  const out: Record<string, number> = {};
  for (const w of WOOD) { const k = Math.min(need, count(w.id)); if (k > 0) { out[w.id] = k; need -= k; } }
  return out;
}

export function jobReady(id: JobId, s: JobsState, c: JobCtx): boolean {
  const j = s[id];
  if (j.stage !== 'active') return false;
  if (id === 'beasts') return (j.n.wolf ?? 0) >= B.beasts.wolves && (j.n.skeleton ?? 0) >= B.beasts.skeletons;
  if (id === 'camps') return campsDown(j).length >= B.camps.camps;
  if (id === 'ales') return alesGiven(j) >= c.guards;
  if (id === 'venom') return c.count('scorpion_venom') > 0;
  return logCount(c) >= B.logs.logs;
}

export interface JobReward { exp: number; gold: number; items: Record<string, number>; /** PD ścinania */ woodcutting: number }
export function jobReward(id: JobId, cls: ClassId, race: Race): JobReward {
  if (id === 'beasts') return { exp: B.beasts.exp, gold: B.beasts.gold, items: {}, woodcutting: 0 };
  if (id === 'camps') return { exp: B.camps.exp, gold: B.camps.gold, items: { [rareWeapon(cls, race)]: 1 }, woodcutting: 0 };
  if (id === 'ales') return { exp: B.ales.exp, gold: B.ales.gold, items: { town_scroll: B.ales.scrolls }, woodcutting: 0 };
  if (id === 'venom') return { exp: B.venom.exp, gold: B.venom.gold, items: { ale: B.venom.ale }, woodcutting: 0 };
  return { exp: 0, gold: 0, items: { [B.logs.axe]: 1 }, woodcutting: B.logs.exp };
}
export function rewardText(r: JobReward): string {
  const out = [r.exp && `${r.exp} experience`, r.gold && `${r.gold} gold`, ...Object.entries(r.items).map(([id, n]) => (n > 1 ? `${n} × ${ITEMS[id].name}` : ITEMS[id].name)), r.woodcutting && `${r.woodcutting} woodcutting experience`].filter(Boolean) as string[];
  return out.length > 1 ? `${out.slice(0, -1).join(', ')} and ${out[out.length - 1]}` : out[0] ?? '';
}

/** cel zlecenia (lista po lewej, dziennik); null – nie jest w toku */
export function jobGoal(id: JobId, s: JobsState, c: JobCtx): string | null {
  const j = s[id];
  if (j.stage !== 'active') return null;
  if (jobReady(id, s, c)) return id === 'logs' ? 'Bring the logs to Gorm by the west gate.' : id === 'venom' ? 'Bring the venom to Bogumił at the inn.' : 'Report to Walle on the north wall.';
  if (id === 'beasts') return `Slay wolves ${j.n.wolf ?? 0}/${B.beasts.wolves} and skeletons ${j.n.skeleton ?? 0}/${B.beasts.skeletons}.`;
  if (id === 'camps') return `Destroy bandit camps: ${campsDown(j).length}/${B.camps.camps}.`;
  if (id === 'ales') {
    const left = c.guards - alesGiven(j);
    return c.count('ale') > 0 ? `Hand an ale to every guard: ${alesGiven(j)}/${c.guards}.` : `Buy ale from the innkeeper (${left} more) for the guards: ${alesGiven(j)}/${c.guards}.`;
  }
  if (id === 'venom') return 'Get a vial of scorpion venom. Giant scorpions of the southern desert carry it.';
  return `Collect logs of wood: ${logCount(c)}/${B.logs.logs}.`;
}

const PITCH: Record<JobId, string> = {
  beasts: `Wolves and skeletons creep closer to the gates every night. Cut down ${B.beasts.wolves} wolves and ${B.beasts.skeletons} skeletons, and Stilden will sleep better.`,
  camps: `Bandits have pitched their camps along the roads. Smoke them out: destroy ${B.camps.camps} camps, down to the last man. I have marked them on your map.`,
  ales: `My people stand on the walls day and night and their spirits are low. Buy ale from the innkeeper, ${B.ales.price} gold a mug, and hand one to every guard.`,
  logs: `My back is not what it was. Bring me ${B.logs.logs} logs of wood, any kind will do, and I will give you a proper steel axe and teach you a trick or two.`,
  venom: 'I am working on a new drink. In our family archive I found a recipe for a very fine tincture, and it calls for the venom of a giant scorpion. They live in the desert beyond the Open Sea. Bring me one small vial and I will pay you well.',
};
const THANKS: Record<JobId, string> = {
  beasts: 'The howling has stopped. You have done this town a great service.',
  camps: 'Three camps burned out! The merchants will drink to your health. Take this from our armoury, it should fit your hand.',
  ales: 'Did you hear them singing on the walls? I have not heard that in months. Thank you.',
  logs: 'Fine timber! Here, a steel axe, as promised. And hold it lower, like this. See? Goes twice as deep.',
  venom: 'By my grandfather\'s beard, that is the real thing! One drop per barrel, the recipe says. One drop! Here is your gold, and the ale is on me.',
};
const back = (label = 'Goodbye'): Choice => ({ label });

function offer(who: string, id: JobId, cls: ClassId, race: Race): Dialog {
  return { who, text: PITCH[id], note: `Reward: ${rewardText(jobReward(id, cls, race))}.`, choices: [{ label: 'Accept', fx: [{ run: `job:accept:${id}` }] }, back('Not now')] };
}
const handIn = (who: string, id: JobId, cls: ClassId, race: Race): Dialog =>
  ({ who, text: THANKS[id], note: `You receive ${rewardText(jobReward(id, cls, race))}.`, choices: [{ label: 'Take the reward', fx: [{ run: `job:done:${id}` }] }] });

/** Walle: lista zleceń obrony miasta; null – wszystkie wykonane */
export function walleDialog(s: JobsState, c: JobCtx, cls: ClassId, race: Race): Dialog | null {
  const open = WALLE_JOBS.filter((id) => s[id].stage !== 'done');
  if (!open.length) return null;
  return {
    who: 'Walle', text: open.length === WALLE_JOBS.length && open.every((id) => s[id].stage === 'none') ? 'Stilden needs every pair of hands. Will you help me defend the city?' : 'Good to see you. How goes the defence of Stilden?',
    choices: [...open.map((id): Choice => (jobReady(id, s, c) ? { label: `${JOB_TITLES[id]} (done!)`, next: handIn('Walle', id, cls, race) }
      : s[id].stage === 'none' ? { label: `${JOB_TITLES[id]} (new)`, next: offer('Walle', id, cls, race) }
        : { label: JOB_TITLES[id], next: { who: 'Walle', text: PITCH[id], note: jobGoal(id, s, c)!, choices: [back('I am on it')] } })), back()],
  };
}
/** Gorm: zlecenie na drewno obok nauki ścinania; null – wykonane (zostaje sama nauka) */
export function gormDialog(s: JobsState, c: JobCtx, cls: ClassId, race: Race): Dialog | null {
  const who = 'Gorm the Woodcutter', train: Choice = { label: 'Train woodcutting', fx: [{ run: 'job:train' }] };
  if (s.logs.stage === 'done') return null;
  if (jobReady('logs', s, c)) { const d = handIn(who, 'logs', cls, race); return { ...d, choices: [...d.choices, train] }; }
  if (s.logs.stage === 'none') { const d = offer(who, 'logs', cls, race); return { ...d, choices: [d.choices[0], train, d.choices[1]] }; }
  return { who, text: 'How are those logs coming along? Any tree outside the walls will do.', note: jobGoal('logs', s, c)!, choices: [train, back('I am on it')] };
}
/** karczmarz Bogumił: jad skorpiona obok handlu; null – wykonane (zostaje sam handel) */
export function innDialog(s: JobsState, c: JobCtx, cls: ClassId, race: Race): Dialog | null {
  const who = 'Bogumił', trade: Choice = { label: 'Buy ale', fx: [{ run: 'job:trade' }] };
  if (s.venom.stage === 'done') return null;
  if (jobReady('venom', s, c)) { const d = handIn(who, 'venom', cls, race); return { ...d, choices: [...d.choices, trade] }; }
  if (s.venom.stage === 'none') { const d = offer(who, 'venom', cls, race); return { ...d, choices: [d.choices[0], trade, d.choices[1]] }; }
  return { who, text: 'Any luck with the scorpions? Mind the stinger, and keep the vial closed.', note: jobGoal('venom', s, c)!, choices: [trade, back('I am on it')] };
}
/** znak nad głową: 'offer' – nowe zlecenie, 'turnin' – można oddać */
export function jobMark(ids: readonly JobId[], s: JobsState, c: JobCtx): 'offer' | 'turnin' | null {
  return ids.some((id) => jobReady(id, s, c)) ? 'turnin' : ids.some((id) => s[id].stage === 'none') ? 'offer' : null;
}
