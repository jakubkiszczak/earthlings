import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance';
import { balloonHp, hitBalloon, newBalloon } from '../src/logic/balloon';
import { makeBandit, makeMob, seeded, updateMob, type MobEvent } from '../src/logic/combat';

const open = () => true;
describe('balon pod ostrzałem', () => {
  it('bomba raz na 30 sekund', () => { expect(BALANCE.balloon.bomb.every).toBe(30); });
  it('strzelający atakuje balon, reszta traci go z oczu', () => {
    const go = (archer: boolean) => {
      const m = makeBandit(1, [0, 0], [0, 0], [0, 20], 0, archer), out: MobEvent[] = [], rng = seeded(3);
      m.state = 'chase';
      for (let i = 0; i < 80; i++) updateMob(m, 0.05, { pos: [120, 0], alive: true, flying: true, h: 300 }, open, rng, out, () => 48);
      return { out, m };
    };
    expect(go(true).out.some((e) => e.type === 'shoot')).toBe(true);
    const club = go(false);
    expect(club.out.filter((e) => e.type !== 'respawn')).toHaveLength(0);
    expect(club.m.state).not.toBe('chase');
    const worm = makeMob(2, 'worm', [0, 0], [0, 0]), out: MobEvent[] = [];
    for (let i = 0; i < 40; i++) updateMob(worm, 0.05, { pos: [200, 0], alive: true, flying: true }, open, seeded(1), out);
    expect(out.some((e) => e.type === 'shoot')).toBe(true);
  });
  it('powłoka traci zdrowie i w końcu balon spada', () => {
    const b = newBalloon('balloon1', [0, 0], 0), max = balloonHp('balloon1');
    expect(b.hp).toBe(max);
    hitBalloon(b, max - 1);
    expect(b.hp).toBe(1);
    hitBalloon(b, 50);
    expect(b.hp).toBe(0);
  });
});
