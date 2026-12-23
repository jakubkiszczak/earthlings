import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { treeOf } from '../src/data/skills';
import { classActions } from '../src/logic/actions';
import { mountError, mountOf, rideSpeed, saddleDamage } from '../src/logic/mount';
import { cleanPose } from '../src/logic/online';

describe('wierzchowce', () => {
  it('niziołek jeździ na kucyku, półolbrzym na niczym, reszta na koniu – od 25 poziomu', () => {
    expect([mountOf('human'), mountOf('halfling'), mountOf('minotaur'), mountOf('halfgiant')]).toEqual(['horse', 'pony', 'horse', null]);
    expect(mountError('human', 24)).toMatch(/level 25/);
    expect(mountError('halfling', 25)).toBeNull();
    expect(mountError('halfgiant', 99)).toMatch(/half-giant/);
    expect(classActions('halfgiant', 'halfgiant')).not.toContain('mount');
  });
  it('każda rasa ma własne nogi w siodle', () => {
    const rows = (k: string) => (JSON.parse(readFileSync(`assets/art/mounts/${k}.json`, 'utf8')) as { legs: { sizes: string[] } }).legs.sizes;
    for (const r of ['human', 'elf', 'dwarf', 'undead', 'orc', 'minotaur', 'halfling'] as const) expect(rows(mountOf(r)!)).toContain(r);
  });
  it('jazda +15%, kłus 150% prędkości jazdy przez 2 s co 10 s', () => {
    expect(rideSpeed(false)).toBeCloseTo(1.15);
    expect(rideSpeed(true)).toBeCloseTo(1.15 * 1.5);
    expect(BALANCE.mount.canter).toMatchObject({ time: 2, cooldown: 10 });
  });
  it('obrażenia z siodła: 75, 80, 85, 90, 100%; bez umiejętności – brak ataku', () => {
    expect([0, 1, 2, 3, 4, 5].map(saddleDamage)).toEqual([0, 0.75, 0.8, 0.85, 0.9, 1]);
    for (const [c, r] of [['warrior', 'human'], ['warrior', 'minotaur'], ['paladin', 'dwarf'], ['darkknight', 'elf'], ['darkknight', 'undead']] as const)
      expect(treeOf(c, r).find((n) => n.id === 'horseman')?.level).toBe(25);
    for (const c of ['hunter', 'wizard', 'healer'] as const) expect(treeOf(c).some((n) => n.id === 'horseman')).toBe(false);
  });
  it('poza online: tylko 1 (jazda) i 2 (kłus)', () => {
    const p = { t: 1, cx: 1, cy: 1, u: 5, v: 5, h: 0, z: 0, f: 0, a: 'idle', k: 0, boat: false, up: false, hp: 1 };
    expect(cleanPose({ ...p, mt: 2 }, 1280)?.mt).toBe(2);
    expect(cleanPose({ ...p, mt: 7 }, 1280)?.mt).toBeUndefined();
  });
});
