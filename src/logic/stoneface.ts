// Quest „The Stone Face”, część w Stilden (czysta logika, teksty po angielsku). Drugi rozdział po zadaniu Liwii:
// plotki o kamiennej twarzy → Amara (transport nie dotarł, woźnica leży na piętrze karczmy) → Walle (pozwala z nim
// pomówić) → Tyson pod drzwiami chce chleba, ryby i tytoniu fajkowego → tytoń ma bardka Ellie: odmawia, Hanka radzi
// rzucić jej kwiaty, potem Ellie handluje (tytoń, lutnia) → woźnica krzyczy, Mitrandus każe uwarzyć miksturę
// uspokajającą (butelka od Amary + czerwone jagody z lasu + fioletowy muchomor z cmentarzyska, warzy Mailo w sklepie)
// → po miksturze woźnica opowiada o twarzy w Przesmyku Cieni (dalszy ciąg – mapa północna). Poboczne: Amara chce
// paczkę tytoniu dla siebie (nagroda).
// Rozmowa = Dialog z wyborami; wybór niesie efekty (Effect), które wykonuje gra (main.ts). Stan w zapisie postaci
// (char.quests.stoneface).
import { BALANCE } from '../data/balance';

export const SF_TITLE = 'The Stone Face';
export type SfWho = 'liwia' | 'amara' | 'walle' | 'tyson' | 'ellie' | 'hanka' | 'coachman' | 'mitrandus' | 'mailo';

export interface SfState {
  /** none – nie przyjęty, active – w toku, town – część w mieście skończona (dalej: Przesmyk Cieni) */
  stage: 'none' | 'active' | 'town';
  /** rozmowy odhaczone po kolei */
  amara: boolean; walle: boolean; tyson: boolean;
  /** Ellie: 0 – nic, 1 – odmówiła, 2 – Hanka poradziła kwiaty, 3 – kwiaty rzucone (handel otwarty) */
  ellie: 0 | 1 | 2 | 3;
  /** paczka tytoniu dla Amary: 0 – nie prosiła, 1 – prosi, 2 – oddana */
  parcel: 0 | 1 | 2;
  /** Tyson dostał chleb, rybę i tytoń */
  paid: boolean;
  /** woźnica: 0 – nie widziany, 1 – krzyczy, 2 – uleczony */
  coach: 0 | 1 | 2;
  /** Mitrandus podał przepis */
  recipe: boolean;
}

export const newStoneFace = (): SfState => ({ stage: 'none', amara: false, walle: false, tyson: false, ellie: 0, parcel: 0, paid: false, coach: 0, recipe: false });

/** stan z zapisu (nieznany / uszkodzony → nowy) */
export function stoneFaceFromSave(q: unknown): SfState {
  const s = newStoneFace();
  const o = q && typeof q === 'object' ? (q as Record<string, unknown>).stoneface : null;
  if (!o || typeof o !== 'object') return s;
  const r = o as Record<string, unknown>;
  if (r.stage === 'active' || r.stage === 'town') s.stage = r.stage;
  for (const k of ['amara', 'walle', 'tyson', 'paid', 'recipe'] as const) s[k] = r[k] === true;
  const int = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : 0);
  s.ellie = int(r.ellie, 3) as SfState['ellie'];
  s.parcel = int(r.parcel, 2) as SfState['parcel'];
  s.coach = int(r.coach, 2) as SfState['coach'];
  return s;
}

/** efekt wyboru: zabranie / danie materiału, złoto, doświadczenie, zmiana stanu, otwarcie handlu, wejście do pokoju */
export type Effect =
  | { take: string; n?: number }
  | { give: string; n?: number }
  | { gold: number }
  | { exp: number }
  | { set: Partial<SfState> }
  | { open: 'ellie' | 'market' | 'shop' }
  | { enter: 'room' }
  /** zadania obok kamiennej twarzy (zwój Meremora, pytania do Dagastusa, zlecenia „job:…” z jobs.ts) – wykonuje gra */
  | { run: 'meremorAccept' | 'meremorLater' | 'meremorDone' | 'askDagastus' | 'respec' | `job:${string}` | `ally:${string}` };
export interface Choice { label: string; fx?: Effect[]; next?: Dialog }
export interface Dialog { who: string; text: string; note?: string; choices: Choice[] }

/** co gracz ma: liczba sztuk materiału; czy zadanie Liwii jest skończone */
export interface SfCtx { count(id: string): number; liwiaDone: boolean }

/** ryba dla Tysona: z targu albo własny połów (każdy gatunek) */
export const fishOf = (c: SfCtx, ids: string[]) => ids.find((id) => c.count(id) > 0) ?? null;
/** składniki mikstury uspokajającej */
export const DRAUGHT = ['bottle', 'berries', 'toadstool'] as const;

const close = (label = 'Goodbye'): Choice => ({ label });
const NAMES: Record<SfWho, string> = {
  liwia: 'Liwia', amara: 'Amara', walle: 'Walle', tyson: 'Tyson', ellie: 'Ellie', hanka: 'Hanka', coachman: 'The Coachman', mitrandus: 'Mitrandus', mailo: 'Mailo the Merchant',
};
const d = (who: SfWho, text: string, choices: Choice[], note?: string): Dialog => ({ who: NAMES[who], text, choices, ...(note ? { note } : {}) });

/** rozmowa w ramach zadania; null – postać nie ma nic do powiedzenia o zadaniu (zwykła rozmowa / handel).
 *  fishIds – id ryb, które Tyson przyjmie (ryba z targu i z łowienia) */
export function sfDialog(s: SfState, who: SfWho, c: SfCtx, fishIds: string[] = ['fish']): Dialog | null {
  const R = BALANCE.stoneface;
  if (s.stage === 'none') {
    if (who !== 'liwia' || !c.liwiaDone) return null;
    return d('liwia', 'You know, I did not come to Stilden for a book. In the capital they whisper about a giant stone face carved into '
      + 'a cliff somewhere in the north – a face that stares back. Have you heard anything about it?', [
      { label: "I'll help you find out", fx: [{ set: { stage: 'active' } }],
        next: d('liwia', 'Wonderful! Ask around in town. Amara at the market hears every rumour first.', [close('I will')]) },
      { label: 'Not now', next: d('liwia', 'Pity. Come back if you change your mind.', [close()]) },
    ]);
  }
  if (s.stage === 'town') {
    if (who === 'liwia') return d('liwia', 'A stone face that hypnotises travellers, beyond the statues of the Shadow Pass… So the rumours were true. '
      + 'The road north is not safe yet – I will tell you when we can go.', [close()]);
    if (who === 'coachman') return d('coachman', 'The face… green leaves for hair, eyes like wells. I am not going back there. Never.', [close()]);
    return null;
  }
  // stage === 'active'
  switch (who) {
    case 'liwia':
      return d('liwia', 'Any news about the stone face? Ask around in town – Amara, the guards, the inn.', [close("I'm on it")]);
    case 'amara': {
      if (!s.amara) {
        return d('amara', 'The stone face? Oh, it is no fairy tale. The merchant caravan from the north never arrived – only the coachman came '
          + 'back, white as chalk. He is lying in a room upstairs at the inn. Mitrandus tries to calm him, but… Commander Walle '
          + 'on the north wall knows more.', [{ label: 'Thank you', fx: [{ set: { amara: true } }] }]);
      }
      if (s.tyson && !s.paid && s.parcel === 0) {
        return d('amara', 'Pipe tobacco? I have none – it was on that very caravan. Ellie, the bard at the inn, always has a pouch hidden '
          + 'away. If you get some, bring one for me too, will you? I will pay you well.',
        [{ label: 'I will', fx: [{ set: { parcel: 1 } }] }, { label: 'Trade', fx: [{ set: { parcel: 1 } }, { open: 'market' }] }]);
      }
      if (s.parcel === 1 && c.count('tobacco') > 0) {
        return d('amara', 'Is that pipe tobacco? Bless you! Here, as promised.', [
          { label: `Give her the tobacco (+${R.parcelGold} gold)`, fx: [{ take: 'tobacco' }, { gold: R.parcelGold }, { exp: R.parcelExp }, { set: { parcel: 2 } }] },
          { label: 'Not yet' }]);
      }
      if (s.recipe && s.coach < 2 && c.count('bottle') === 0) {
        return d('amara', 'An empty bottle for Mitrandus\' brew? I sell them – take a look.', [{ label: 'Trade', fx: [{ open: 'market' }] }, close()]);
      }
      return null;
    }
    case 'walle':
      if (!s.amara) return null;
      if (!s.walle) {
        return d('walle', 'The caravan? Gone, somewhere past the northern mountains. The coachman is the only one who came back. '
          + 'I posted Tyson at his door – nobody bothers him. But if you can get some sense out of the poor man, go ahead. '
          + 'Tell Tyson I sent you.', [{ label: 'Thank you, commander', fx: [{ set: { walle: true } }] }]);
      }
      return d('walle', 'Tyson guards the coachman\'s room upstairs at the inn. Tell him I sent you.', [close()]);
    case 'tyson': {
      if (!s.walle) return d('tyson', 'Nobody goes in. Commander\'s orders.', [close()]);
      if (s.paid) {
        return d('tyson', 'Go on in. And keep your voice down.', [{ label: 'Enter the room', fx: [{ enter: 'room' }] }, close('Not now')]);
      }
      const fish = fishOf(c, fishIds);
      const missing = [c.count('bread') > 0 ? '' : 'bread', fish ? '' : 'a fish', c.count('tobacco') > 0 ? '' : 'pipe tobacco'].filter(Boolean);
      if (!s.tyson) {
        return d('tyson', 'Walle sent you? Fine. But I am on the twelfth hour of my watch and nobody brought me a bite. '
          + 'Bring me a loaf of bread, a fish and a pinch of pipe tobacco – then you can go in.',
        [{ label: 'Deal', fx: [{ set: { tyson: true } }] }], 'Bread and fish: Amara at the market, or catch a fish yourself.');
      }
      if (missing.length) return d('tyson', `Still waiting for ${missing.join(', ')}.`, [close()], 'Bread and fish: Amara at the market. Pipe tobacco: ask around at the inn.');
      return d('tyson', 'Bread, fish and tobacco! You are a good soul. The door is yours.', [
        { label: 'Give bread, fish and tobacco', fx: [{ take: 'bread' }, { take: fish! }, { take: 'tobacco' }, { set: { paid: true } }],
          next: d('tyson', 'Go on in. And keep your voice down.', [{ label: 'Enter the room', fx: [{ enter: 'room' }] }, close('Not now')]) },
        close('Not yet')]);
    }
    case 'ellie':
      if (s.ellie === 3) return d('ellie', 'My knight of the flowers! Tobacco? Or perhaps a lute?', [{ label: 'Trade', fx: [{ open: 'ellie' }] }, close()]);
      if (!s.tyson) return null;
      if (s.ellie === 2 && c.count('flowers') > 0) {
        return d('ellie', '…', [{ label: 'Throw flowers onto the stage', fx: [{ take: 'flowers' }, { set: { ellie: 3 } }],
          next: d('ellie', 'Flowers! For me? Oh, how sweet… Now, what can I do for you? Pipe tobacco? I might have a pouch or two backstage.',
            [{ label: 'Trade', fx: [{ open: 'ellie' }] }, close()]) }, close('Not now')]);
      }
      return d('ellie', "Another drunk!? I don't take orders! I sing here! Talk to Hanka!",
        [{ label: 'Sorry', fx: s.ellie === 0 ? [{ set: { ellie: 1 } }] : [] }],
        s.ellie === 2 ? 'Hanka said Ellie loves flowers – throw her a bouquet while she sings.' : undefined);
    case 'hanka':
      if (s.ellie !== 1) return null;
      return d('hanka', 'Ellie? Ha! She keeps tobacco backstage, sure. But she never sells to anyone who just walks up. '
        + 'Throw her some flowers while she sings – that melts her heart every time. Amara sells bouquets, or pick some at the cathedral.',
      [{ label: 'Thanks, Hanka', fx: [{ set: { ellie: 2 } }] }]);
    case 'coachman':
      if (s.coach === 0) {
        return d('coachman', 'NO! Get away! The eyes… the EYES! Mitrandus! MITRANDUS!', [{ label: 'Leave him be', fx: [{ set: { coach: 1 } }] }],
          'The coachman is out of his mind. Maybe Mitrandus can help him.');
      }
      if (s.coach === 1 && c.count('calm_draught') > 0) {
        return d('coachman', 'Don\'t look at it… don\'t look…', [{ label: 'Give him the Calming Draught', fx: [{ take: 'calm_draught' }, { set: { coach: 2, stage: 'town' } }, { exp: R.cureExp }, { gold: R.cureGold }],
          next: d('coachman', '…Thank you. My head is clearer now. We came from the north, through the Shadow Pass, past the old statues. '
            + 'On the cliff there was a face – a stone face, overgrown with leaves. It looked at me and I could not look away… '
            + 'The others walked towards it. I ran. I will never go back there. Never.', [close('Rest now')],
          `Quest part completed. You receive ${R.cureGold} gold and ${R.cureExp} experience. Tell Liwia what you learned.`) }]);
      }
      return d('coachman', 'The eyes… in the leaves…', [close('Leave him be')], s.recipe ? 'Bring him the Calming Draught.' : 'Ask Mitrandus for help.');
    case 'mitrandus':
      if (s.coach === 0) return null;
      if (!s.recipe) {
        return d('mitrandus', 'The coachman? His mind is on the edge. Words won\'t reach him – but a calming draught might. Bring red berries '
          + 'from the forest west of town and a purple toadstool from the graveyard, and an empty bottle from Amara. Mailo '
          + 'knows how to brew it in his shop.', [{ label: 'I will bring them', fx: [{ set: { recipe: true } }] }]);
      }
      if (s.coach === 1) return d('mitrandus', 'Red berries from the forest, a purple toadstool from the graveyard, an empty bottle from Amara – Mailo will brew it.', [close()]);
      return null;
    case 'mailo': {
      if (!s.recipe || s.coach === 2 || c.count('calm_draught') > 0) return null;
      const miss = DRAUGHT.filter((id) => c.count(id) === 0);
      if (miss.length) {
        const names: Record<string, string> = { bottle: 'an empty bottle (Amara)', berries: 'red berries (forest)', toadstool: 'a purple toadstool (graveyard)' };
        return d('mailo', `A calming draught for Mitrandus? I can brew it, but I need ${miss.map((m) => names[m]).join(', ')}.`, [{ label: 'Trade', fx: [{ open: 'shop' }] }, close()]);
      }
      return d('mailo', 'Berries, toadstool and a bottle – a calming draught, eh? Give me a moment.', [
        { label: 'Brew the Calming Draught', fx: [...DRAUGHT.map((id) => ({ take: id })), { give: 'calm_draught' }],
          next: d('mailo', 'There you go. Do not drink it yourself – unless you want to sleep for a week.', [close('Thank you')]) },
        { label: 'Trade', fx: [{ open: 'shop' }] }]);
    }
  }
  return null;
}

/** cel zadania do licznika pod ramką postaci (pusty – zadanie nieaktywne) */
export function sfObjective(s: SfState, c: SfCtx, fishIds: string[] = ['fish']): string {
  if (s.stage === 'none') return '';
  if (s.stage === 'town') return 'Tell Liwia about the stone face in the Shadow Pass.';
  if (!s.amara) return 'Ask Amara at the market about the stone face.';
  if (!s.walle) return 'Talk to Commander Walle on the north wall.';
  if (!s.tyson) return 'Talk to Tyson upstairs at the inn.';
  if (!s.paid) {
    const need = [c.count('bread') ? '' : 'bread', fishOf(c, fishIds) ? '' : 'fish', c.count('tobacco') ? '' : 'pipe tobacco'].filter(Boolean);
    if (!need.length) return 'Give Tyson the bread, fish and tobacco.';
    if (need.includes('pipe tobacco')) {
      if (s.ellie === 0) return `Bring Tyson ${need.join(', ')}. Ellie at the inn may have tobacco.`;
      if (s.ellie === 1) return 'Ellie won\'t talk to you. Ask Hanka at the inn.';
      if (s.ellie === 2) return 'Throw Ellie a bouquet of flowers while she sings.';
    }
    return `Bring Tyson ${need.join(', ')}.`;
  }
  if (s.coach === 0) return 'Talk to the coachman in the locked room.';
  if (!s.recipe) return 'Ask Mitrandus to help the coachman.';
  if (c.count('calm_draught') === 0) {
    const miss = DRAUGHT.filter((id) => c.count(id) === 0);
    if (!miss.length) return 'Ask Mailo in the shop to brew the Calming Draught.';
    const names: Record<string, string> = { bottle: 'an empty bottle', berries: 'red berries', toadstool: 'a purple toadstool' };
    return `Gather ${miss.map((m) => names[m]).join(', ')} for the Calming Draught.`;
  }
  return 'Give the Calming Draught to the coachman.';
}
