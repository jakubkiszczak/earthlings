import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { newStoneFace, sfDialog, sfObjective, stoneFaceFromSave, type Choice, type Dialog, type SfState, type SfWho } from '../src/logic/stoneface';

/** gracz testowy: plecak (liczniki), złoto, doświadczenie, otwarte okna */
function player(liwiaDone = true) {
  const mats: Record<string, number> = {};
  const p = { s: newStoneFace(), mats, gold: 0, exp: 0, opened: [] as string[], entered: 0,
    ctx: { count: (id: string) => mats[id] ?? 0, liwiaDone } };
  return p;
}
type P = ReturnType<typeof player>;
/** wykonanie wyboru (jak main.ts): efekty po kolei, potem kolejny dialog */
function pick(p: P, c: Choice): Dialog | null {
  for (const f of c.fx ?? []) {
    if ('take' in f) { expect(p.mats[f.take] ?? 0).toBeGreaterThanOrEqual(f.n ?? 1); p.mats[f.take] -= f.n ?? 1; }
    else if ('give' in f) p.mats[f.give] = (p.mats[f.give] ?? 0) + (f.n ?? 1);
    else if ('gold' in f) p.gold += f.gold;
    else if ('exp' in f) p.exp += f.exp;
    else if ('set' in f) Object.assign(p.s, f.set);
    else if ('open' in f) p.opened.push(f.open);
    else if ('enter' in f) p.entered++;
  }
  return c.next ?? null;
}
/** rozmowa z postacią i wybór opcji o etykiecie zaczynającej się od `label` */
function talk(p: P, who: SfWho, label?: string): Dialog {
  const dl = sfDialog(p.s, who, p.ctx);
  expect(dl, `${who} powinien mieć dialog`).not.toBeNull();
  if (label) {
    const c = dl!.choices.find((x) => x.label.startsWith(label));
    expect(c, `${who}: brak opcji „${label}” w ${dl!.choices.map((x) => x.label)}`).toBeTruthy();
    const next = pick(p, c!);
    if (next) pick(p, next.choices[0].fx?.some((f) => 'enter' in f) ? { label: '' } : next.choices[0]);
  }
  return dl!;
}

describe('quest „The Stone Face” – część w Stilden', () => {
  it('stan z zapisu: brak lub uszkodzony → nowy', () => {
    expect(stoneFaceFromSave(undefined)).toEqual(newStoneFace());
    expect(stoneFaceFromSave({ stoneface: { stage: 'x', ellie: 9, coach: -1, paid: 'tak' } })).toEqual(newStoneFace());
    const s: SfState = { ...newStoneFace(), stage: 'active', amara: true, ellie: 2, parcel: 1, coach: 1 };
    expect(stoneFaceFromSave({ stoneface: JSON.parse(JSON.stringify(s)) })).toEqual(s);
  });

  it('Liwia proponuje zadanie dopiero po swojej księdze; odmowa nie zmienia stanu', () => {
    expect(sfDialog(newStoneFace(), 'liwia', { count: () => 0, liwiaDone: false })).toBeNull();
    const p = player();
    talk(p, 'liwia', 'Not now');
    expect(p.s.stage).toBe('none');
    talk(p, 'liwia', "I'll help");
    expect(p.s.stage).toBe('active');
  });

  it('pozostali bez zadania – zwykła rozmowa', () => {
    const p = player();
    for (const w of ['amara', 'walle', 'tyson', 'ellie', 'hanka', 'coachman', 'mitrandus', 'mailo'] as SfWho[]) expect(sfDialog(p.s, w, p.ctx)).toBeNull();
  });

  it('cały przebieg: Amara → Walle → Tyson → Ellie, Hanka, kwiaty → woźnica → Mitrandus → mikstura → wspomnienie', () => {
    const p = player();
    talk(p, 'liwia', "I'll help");
    expect(sfObjective(p.s, p.ctx)).toMatch(/Amara/);
    expect(sfDialog(p.s, 'walle', p.ctx)).toBeNull();                 // najpierw Amara
    talk(p, 'amara', 'Thank you');
    expect(talk(p, 'tyson').text).toMatch(/Nobody goes in/);           // bez zgody Walle
    talk(p, 'walle', 'Thank you');
    talk(p, 'tyson', 'Deal');
    expect(p.s.tyson).toBe(true);
    expect(sfObjective(p.s, p.ctx)).toMatch(/bread, fish, pipe tobacco/);
    // Amara nie ma tytoniu, prosi o paczkę dla siebie
    talk(p, 'amara', 'I will');
    expect(p.s.parcel).toBe(1);
    // Ellie odmawia, Hanka radzi kwiaty
    expect(sfDialog(p.s, 'hanka', p.ctx)).toBeNull();
    talk(p, 'ellie', 'Sorry');
    expect(p.s.ellie).toBe(1);
    expect(sfObjective(p.s, p.ctx)).toMatch(/Hanka/);
    talk(p, 'hanka', 'Thanks');
    expect(p.s.ellie).toBe(2);
    expect(talk(p, 'ellie').choices.some((c) => c.label.startsWith('Throw'))).toBe(false);   // bez kwiatów
    p.mats.flowers = 1;
    talk(p, 'ellie', 'Throw flowers');
    expect(p.s.ellie).toBe(3);
    expect(p.mats.flowers).toBe(0);
    talk(p, 'ellie', 'Trade');
    expect(p.opened).toContain('ellie');
    // zakupy: 2 × tytoń, chleb, ryba z łowienia
    p.mats.tobacco = 2; p.mats.bread = 1;
    expect(sfDialog(p.s, 'tyson', p.ctx)!.text).toMatch(/Still waiting for a fish/);
    p.mats.f_perch = 1;
    const fishIds = ['fish', 'f_perch'];
    const dl = sfDialog(p.s, 'tyson', p.ctx, fishIds)!;
    pick(p, dl.choices.find((c) => c.label.startsWith('Give'))!);
    expect(p.s.paid).toBe(true);
    expect([p.mats.bread, p.mats.f_perch, p.mats.tobacco]).toEqual([0, 0, 1]);
    // paczka dla Amary
    talk(p, 'amara', 'Give her the tobacco');
    expect(p.s.parcel).toBe(2);
    expect(p.gold).toBe(BALANCE.stoneface.parcelGold);
    // woźnica krzyczy → Mitrandus → składniki → Mailo
    talk(p, 'tyson', 'Enter the room');
    expect(p.entered).toBe(1);
    talk(p, 'coachman', 'Leave him be');
    expect(p.s.coach).toBe(1);
    talk(p, 'mitrandus', 'I will bring');
    expect(p.s.recipe).toBe(true);
    expect(sfObjective(p.s, p.ctx)).toMatch(/empty bottle, red berries, a purple toadstool/);
    expect(sfDialog(p.s, 'mailo', p.ctx)!.text).toMatch(/I need an empty bottle/);
    p.mats.bottle = 1; p.mats.berries = 2; p.mats.toadstool = 1;
    talk(p, 'mailo', 'Brew');
    expect([p.mats.bottle, p.mats.berries, p.mats.toadstool, p.mats.calm_draught]).toEqual([0, 1, 0, 1]);
    expect(sfObjective(p.s, p.ctx)).toMatch(/coachman/);
    talk(p, 'coachman', 'Give him');
    expect(p.s.coach).toBe(2);
    expect(p.s.stage).toBe('town');
    expect(p.exp).toBe(BALANCE.stoneface.parcelExp + BALANCE.stoneface.cureExp);
    expect(sfObjective(p.s, p.ctx)).toMatch(/Liwia/);
    expect(sfDialog(p.s, 'liwia', p.ctx)!.text).toMatch(/Shadow Pass/);
    expect(sfDialog(p.s, 'mailo', p.ctx)).toBeNull();
  });
});
