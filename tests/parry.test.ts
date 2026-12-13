import { describe, expect, it } from 'vitest';
import { calmMob, canParry, makeMob, MOBS, parryChance, PARRY_CD, updateMob, type MobEvent, type Vec } from '../src/logic/combat';
import { classActions, sanitizeBinds } from '../src/logic/actions';

const open = () => true;
const fixed = (x: number) => () => x;

describe('obrona wojownika (parowanie)', () => {
  it('szansa 30% + 3% za każde pełne 10 Zręczności, raz na 5 s', () => {
    expect(parryChance(0)).toBe(30);
    expect(parryChance(9)).toBe(30);
    expect(parryChance(10)).toBe(33);
    expect(parryChance(25)).toBe(36);
    expect(parryChance(100)).toBe(60);
    expect(PARRY_CD).toBe(5);
  });
  it('broni przed ciosem i strzałą, nie przed magią', () => {
    expect(canParry('slash')).toBe(true);
    expect(canParry('blunt')).toBe(true);
    expect(canParry('arrow')).toBe(true);
    expect(canParry('magic')).toBe(false);
    expect(canParry('fire')).toBe(false);
  });
  it('wojownik ma przewrót (na miejscu uniku), obrona jest pasywna; stare przypisanie obrony → przewrót', () => {
    expect(classActions('warrior')).not.toContain('parry');
    expect(classActions('warrior')).toContain('dash');
    expect(classActions('hunter')).toContain('dash');
    expect(sanitizeBinds({ RMB: 'dash', '3': 'parry' }, 'warrior')).toEqual({ RMB: 'dash' });
    expect(sanitizeBinds({ '3': 'parry' }, 'warrior')).toEqual({ '3': 'dash' });
  });
});

describe('potwór po zabiciu gracza', () => {
  it('zostaje tam, gdzie stał (bez powrotu i teleportu do domu), z pełnym zdrowiem', () => {
    const m = makeMob(1, 'wolf', [0, 0], [0, 0]);
    m.state = 'chase'; m.pos = [400, 120]; m.hp = 10;
    const ev: MobEvent[] = [];
    updateMob(m, 0.1, { pos: [420, 120] as Vec, alive: false }, open, fixed(0.5), ev);
    expect(m.state).toBe('idle');
    expect(m.hp).toBe(MOBS.wolf.hp);
    for (let i = 0; i < 600; i++) updateMob(m, 0.1, { pos: [420, 120] as Vec, alive: false }, open, fixed(0.5), ev);
    expect(Math.hypot(m.pos[0] - 400, m.pos[1] - 120)).toBeLessThan(70);        // krąży wokół miejsca walki
  });
  it('calmMob (śmierć gracza): bez zmiany pozycji', () => {
    const m = makeMob(2, 'skeleton', [0, 0], [0, 0]);
    m.state = 'chase'; m.pos = [900, 30];
    calmMob(m);
    expect(m.pos).toEqual([900, 30]);
    expect(m.state).toBe('idle');
  });
});
