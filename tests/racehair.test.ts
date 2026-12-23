import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AIMED, SKILL_DEFS } from '../src/data/skills';
import { canRestyle, defaultLook, normalizeLook, RACE_HAIR, restyle } from '../src/logic/character';

describe('fryzury ras z gotowych arkuszy', () => {
  it('niziołek: 6 nowych fryzur i 6 kolorów, bez brody; nieumarły: 8 fryzur – biały, czarny, siwy', () => {
    const h = RACE_HAIR.halfling!, u = RACE_HAIR.undead!;
    expect([h.styles.length - 1, h.colors.length]).toEqual([6, 6]);
    expect([u.styles.length - 1, u.colors.map((c) => c.id).sort().join()]).toEqual([8, 'black,gray,white']);
    expect(normalizeLook('halfling', { gender: 'male', beard: 'long' }).beard).toBe('none');
  });
  it('każda fryzura ma arkusz dla obu płci', () => {
    for (const r of ['orc', 'halfling', 'undead'] as const) for (const s of RACE_HAIR[r]!.styles) for (const g of ['m', 'f'])
      if (s.id !== 'class') expect(existsSync(`assets/art/hero_races/${r}_hair/${s.id}_${g}.png`), `${r} ${s.id}_${g}`).toBe(true);
  });
  it('nieznana fryzura i kolor – domyślne danej rasy', () => {
    expect(normalizeLook('undead', { mane: 'curls', maneColor: 'ginger' })).toMatchObject({ mane: 'class', maneColor: 'black' });
    expect(normalizeLook('halfling', { mane: 'curls', maneColor: 'ginger' })).toMatchObject({ mane: 'curls', maneColor: 'ginger' });
  });
  it('stylistka zmienia tylko włosy; minotaura, krasnoluda i półolbrzyma nie obsługuje', () => {
    const l = defaultLook('undead');
    expect(restyle('undead', l, { mane: 'crest', maneColor: 'white', gender: 'female' })).toMatchObject({ mane: 'crest', maneColor: 'white', gender: l.gender });
    expect((['human', 'elf', 'orc', 'halfling', 'undead', 'minotaur', 'dwarf', 'halfgiant'] as const).filter((r) => !canRestyle(r))).toEqual(['minotaur', 'dwarf', 'halfgiant']);
  });
});

describe('celowanie czarami', () => {
  it('Firebolt, Slow i podobne wymagają wskazania wroga, obszarowe – miejsca; każdy istnieje', () => {
    expect([AIMED.firebolt, AIMED.slow, AIMED.meteor, AIMED.heal]).toEqual(['enemy', 'enemy', 'point', undefined]);
    for (const id of Object.keys(AIMED)) expect(SKILL_DEFS).toHaveProperty(id);
  });
});
