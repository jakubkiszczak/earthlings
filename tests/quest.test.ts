import { describe, expect, it } from 'vitest';
import { QUEST_KILLS, questFromSave, questKill } from '../src/game/quest';

describe('zadanie Liwii', () => {
  it('stan z zapisu: brak lub uszkodzony → nowe zadanie', () => {
    expect(questFromSave(undefined)).toEqual({ stage: 'none', kills: 0 });
    expect(questFromSave({ liwia: { stage: 'xx', kills: 'a' } })).toEqual({ stage: 'none', kills: 0 });
    expect(questFromSave({ liwia: { stage: 'active', kills: 4 } })).toEqual({ stage: 'active', kills: 4 });
  });
  it('księga wypada z 10. zombie, tylko przy przyjętym zadaniu', () => {
    const q = questFromSave(undefined);
    expect(questKill(q)).toBe(false);
    expect(q.kills).toBe(0);
    q.stage = 'active';
    for (let i = 1; i < QUEST_KILLS; i++) expect(questKill(q)).toBe(false);
    expect(questKill(q)).toBe(true);
  });
});
