// Wielkie zadanie kanclerza Odrica (czysta logika): siedem ras spiera się o pusty tron Tornemii, a wspólny wróg wychodzi z najgłębszych
// jaskiń. Rozdział I: rozmowa z siedmioma przywódcami (sześć dystryktów i wioska półolbrzymów Leviathan's Rib) i powrót do Odrica.
// Ludzi reprezentuje sam Odric. Zadania, których przywódcy żądają jako dowodu, dojdą w rozdziale II (arkusz autora).
import { BALANCE } from '../data/balance';
import type { Race } from './character';
import type { Choice, Dialog } from './stoneface';

export const ALLIANCE_TITLE = 'Seven Peoples, One Enemy';
export const ODRIC = 'Chancellor Odric';
export type AllyRace = Exclude<Race, 'human'>;
export interface Leader { race: AllyRace; name: string; people: string; /** wnętrze siedziby; null – na świecie (wioska) */ hall: string | null; place: string }
/** przywódcy w kolejności listy w dzienniku */
export const LEADERS: readonly Leader[] = [
  { race: 'elf', name: 'Lady Caelwyn', people: 'the elves', hall: 'hall_elf', place: 'Silverleaf Gardens' },
  { race: 'orc', name: 'Warchief Morgath Ironjaw', people: 'the orcs', hall: 'hall_orc', place: 'Tusk Yard' },
  { race: 'undead', name: 'Lord Vesper Ashmoor', people: 'the undead', hall: 'hall_undead', place: 'Pale Quarter' },
  { race: 'halfling', name: 'Mayor Barnaby Thistlefoot', people: 'the halflings', hall: 'hall_halfling', place: 'Barrel Row' },
  { race: 'minotaur', name: 'Harbour Lord Tauron', people: 'the minotaurs', hall: 'hall_minotaur', place: "Horn's Wharf" },
  { race: 'dwarf', name: 'Thane Durgan Copperbeard', people: 'the dwarves', hall: 'hall_dwarf', place: 'Anvil Bank' },
  { race: 'halfgiant', name: 'Chief Brannoc Tidebreaker', people: 'the half-giants', hall: null, place: "Leviathan's Rib" },
];

export interface AllyState { stage: 'none' | 'active' | 'reported'; /** z kim już rozmawiał */ met: AllyRace[] }
export const newAlliance = (): AllyState => ({ stage: 'none', met: [] });
/** stan z zapisu (nieznany / uszkodzony → nowy) */
export function allianceFromSave(q: unknown): AllyState {
  const o = q && typeof q === 'object' ? (q as Record<string, unknown>).alliance : null;
  if (!o || typeof o !== 'object') return newAlliance();
  const r = o as { stage?: unknown; met?: unknown }, stage = r.stage === 'active' || r.stage === 'reported' ? r.stage : 'none';
  if (stage === 'none') return newAlliance();
  const met = LEADERS.map((l) => l.race).filter((x) => Array.isArray(r.met) && r.met.includes(x));
  return { stage: stage === 'reported' && met.length < LEADERS.length ? 'active' : stage, met };
}
export const allMet = (s: AllyState) => LEADERS.every((l) => s.met.includes(l.race));

/** krok zadania (efekt rozmowy: `ally:start`, `ally:met:<rasa>`, `ally:report`); zwraca nagrodę albo null, gdy krok nie pasuje do stanu */
export function allianceStep(s: AllyState, step: string): { exp: number; gold: number } | null {
  const R = BALANCE.alliance;
  if (step === 'start' && s.stage === 'none') { s.stage = 'active'; return { exp: 0, gold: 0 }; }
  if (step.startsWith('met:') && s.stage === 'active') {
    const l = LEADERS.find((x) => x.race === step.slice(4));
    if (!l || s.met.includes(l.race)) return null;
    s.met.push(l.race);
    return { exp: R.talkExp, gold: 0 };
  }
  if (step === 'report' && s.stage === 'active' && allMet(s)) { s.stage = 'reported'; return { exp: R.exp, gold: R.gold }; }
  return null;
}

export function allianceGoal(s: AllyState): string | null {
  if (s.stage === 'none') return null;
  if (s.stage === 'reported') return 'Odric is weighing what the leaders demand. Come back to him later.';
  if (allMet(s)) return 'Return to Chancellor Odric in the Royal Palace.';
  const left = LEADERS.filter((l) => !s.met.includes(l.race));
  return `Speak with the leaders of the seven peoples: ${s.met.length}/${LEADERS.length}. Still to see: ${left.map((l) => `${l.name} (${l.place})`).join(', ')}.`;
}

const close = (label = 'Goodbye'): Choice => ({ label });
export function odricDialog(s: AllyState): Dialog {
  const d = (text: string, choices: Choice[], note?: string): Dialog => ({ who: ODRIC, text, choices, ...(note ? { note } : {}) });
  if (s.stage === 'none') {
    const accept: Choice = { label: 'I will speak with them', fx: [{ run: 'ally:start' }],
      next: d('Then hurry. Six of the leaders keep halls in the districts of this city. The seventh, the chief of the half-giants, was never given one. '
        + "You will find his people on the coast beyond the south gate, in a village they call Leviathan's Rib.", [close('I will find them all')], 'The leaders are marked on the map (M). The Quest Log (J) can lead you to each of them.') };
    const enemy = d('Miners first heard it: scratching, far below the deepest shaft. Then the deep caves went silent, all of them, in one night. '
      + 'Something down there is climbing, and it wants the surface. One people cannot stop it. Seven might.', [accept, close('I need time to think')]);
    return d('Look behind me, traveller. Two empty thrones, and seven peoples sharpening their blades over them. Madness! '
      + 'While they quarrel over a chair, the ground beneath it is waking up.', [{ label: 'What do you mean?', next: enemy }, accept, close('Not my quarrel')]);
  }
  if (s.stage === 'reported') {
    return d('Every one of them wants proof that the others will truly stand beside them. I am weighing their demands. When I know what each will accept, I will send you out again. '
      + 'And when all seven swear, we gather their finest mages and warriors and open the sealed gate to the underground.', [close('I will be ready')]);
  }
  if (allMet(s)) {
    return d('You have seen all seven? And? … I feared as much. Nobody refuses, and nobody dares to be first. Still, a door that is not slammed is a door half open.',
      [{ label: 'They want proof', fx: [{ run: 'ally:report' }],
        next: d('Then proof they shall have. Rest now. I will study their demands and send you out again. When all seven swear, their finest mages and warriors will open the sealed gate, '
          + 'and we shall meet that evil in its own dark.', [close('I will be ready')], `Chapter one completed. You receive ${BALANCE.alliance.gold} gold and ${BALANCE.alliance.exp} experience.`) }]);
  }
  return d(`${s.met.length ? `${s.met.length} of seven. Good.` : 'Seven leaders, seven tempers.'} Remind them that the enemy below will not ask who sat on the throne.`, [close("I'm on it")], allianceGoal(s) ?? undefined);
}

/** co mówi przywódca: na prośbę, na przekonywanie i czego chce, zanim da słowo */
const SAY: Record<AllyRace, [ask: string, press: string, reply: string]> = {
  elf: ['An alliance? We watched three of them rise and rot in this very garden. The orcs felled our eastern groves. Why should we bleed for them now?',
    'The roots will die first, my lady.', 'You speak of roots. The oldest tree has been restless, that much is true. Show me that the others would guard what grows, not only what glitters. Then ask me again.'],
  orc: ['Ha! Soft council wants orc axes. When fight is done, soft council forgets orc names. Morgath has heard this song.',
    'The enemy below is worthy of an orc.', 'Worthy, you say? Hrm. Morgath likes that. But orc does not run in front so others hide behind. Show Morgath the others will bleed too. Then orc comes.'],
  undead: ['Unite the living and the dead? They cross the street when we pass. They would let us hold the line, and bury us afterwards. Again.',
    'What is coming will not spare the dead.', 'No. It would not. I have heard it whisper in the crypts, and it knows our names. Bring me proof that we would be allies and not merely shields. I have time. You do not.'],
  halfling: ["War? Before supper? My dear friend, we brew, we bake, we do not battle! And who would listen to us at that table? They can't even see us over it!",
    'Your cellars are the closest to the deep.', 'Oh. Oh dear. The cellars. There has been scratching behind the lower barrels… Prove to me that the tall folk would really have us at the table, and Barrel Row will be there. With pies.'],
  minotaur: ['The harbour feeds this city, and the city thanks us with tolls. Now you want our horns as well? Bring me a better offer.',
    'No river will flow over a broken land.', 'Hm. The water did run black for a day last month. My people carry their load, but never alone. Show me that the others will lift their share. Then we talk.'],
  dwarf: ['We dug those shafts, and we sealed the deepest one ourselves. And who called us cowards for it? Every beard and beardless in this city!',
    'Then you know what is down there.', 'Aye. I know. That is why I will not send my clan down with folk who break and run. Bring me proof the others can hold a line and keep a promise. Stone remembers. So do I.'],
  halfgiant: ['Seven districts in that city, and not one door high enough for us. They remember the half-giants when the roof is falling, eh? What does your chancellor want, little one?',
    'He wants you at the table, as an equal.', 'As an equal. Hah! Pretty words, and the tide takes words. The Leviathan was killed by many hands, and its ribs still shelter us. Show me those many hands, and mine will be among them.'],
};
/** rozmowa z przywódcą; null – nic nowego do powiedzenia (zwykłe kwestie) */
export function leaderDialog(s: AllyState, race: AllyRace): Dialog | null {
  const l = LEADERS.find((x) => x.race === race)!;
  if (s.stage === 'none') return null;
  const [ask, press, reply] = SAY[race], d = (text: string, choices: Choice[]): Dialog => ({ who: l.name, text, choices });
  if (s.met.includes(race)) return d('You have my answer. Proof first, then my word.', [close('I will bring it')]);
  return d(ask, [{ label: press, fx: [{ run: `ally:met:${race}` }], next: d(reply, [close('You will have your proof')]) }, close('I will come back')]);
}
export const leaderByName = (name: string): AllyRace | null => LEADERS.find((l) => l.name === name)?.race ?? null;
