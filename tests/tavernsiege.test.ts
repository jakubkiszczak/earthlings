import { describe, expect, it } from 'vitest';
import { CARDS, DECK, RULES, aiMove, canPlay, damage, maxStake, newGame, payout, play, stakesFor, type Side } from '../src/logic/tavernsiege';

const seq = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const side = (): Side => ({ tower: 20, wall: 10, res: { wood: 5, iron: 5, mana: 5 }, prod: { wood: 2, iron: 2, mana: 2 }, hand: [] });

describe('Tavern Siege', () => {
  it('start: wieża 20, mur 10, zasoby 5 + produkcja gracza, po 6 kart', () => {
    const g = newGame(seq(1));
    expect(g.turn).toBe(0);
    expect(g.sides[0]).toMatchObject({ tower: 20, wall: 10, res: { wood: 7, iron: 7, mana: 7 } });
    expect(g.sides[1].res.wood).toBe(5);
    expect(g.sides.map((s) => s.hand.length)).toEqual([6, 6]);
    expect(DECK.every((id) => CARDS[id])).toBe(true);
  });

  it('obrażenia: najpierw mur, potem wieża; balon omija mur', () => {
    const s = side();
    damage(s, 8); expect([s.wall, s.tower]).toEqual([2, 20]);
    damage(s, 8); expect([s.wall, s.tower]).toEqual([0, 14]);
    const m = side(), f = side();
    CARDS.balloon.apply(m, f); expect([f.wall, f.tower]).toEqual([10, 14]);
    CARDS.bite.apply(m, f); expect([f.tower, m.tower]).toEqual([9, 25]);
  });

  it('zagranie płaci koszt, dobiera kartę i oddaje turę (z produkcją rywala); odrzucenie bez kosztu', () => {
    const g = newGame(seq(2));
    g.sides[0].hand = ['palisade', 'masons', 'catapult', 'ram', 'ale', 'brawl'];
    expect(play(g, 0)).toBe(true);
    expect(g.sides[0]).toMatchObject({ wall: 18, res: { wood: 2 } });
    expect(g.sides[0].hand.length).toBe(6);
    expect(g.turn).toBe(1);
    expect(g.sides[1].res.wood).toBe(7);
    g.sides[1].hand[0] = 'minotaur';
    expect(canPlay(g.sides[1], 'minotaur')).toBe(false);
    expect(play(g, 0)).toBe(false);
    expect(play(g, 0, true)).toBe(true);
    expect(g.sides[1].res.iron).toBe(7);
  });

  it('„Play again” – ta sama strona gra dalej; wygrana: wieża 50 / wieża rywala 0 / 100 zasobu', () => {
    const g = newGame(seq(3));
    g.sides[0].hand[0] = 'ladder';
    play(g, 0);
    expect(g.turn).toBe(0);
    g.sides[1].tower = 5; g.sides[0].res.iron = 20; g.sides[0].hand[0] = 'minotaur'; g.sides[1].wall = 0;
    play(g, 0);
    expect(g.winner).toBe(0);
    const h = newGame(seq(4));
    h.sides[0].tower = 46; h.sides[0].hand[0] = 'masons';
    play(h, 0);
    expect(h.winner).toBe(0);
    expect(RULES.winRes).toBe(100);
  });

  it('AI (poziom 4) wybiera dozwolony ruch; mecz AI vs AI się kończy', () => {
    const rng = seq(7), g = newGame(rng);
    for (let i = 0; i < 400 && g.winner == null; i++) {
      const m = aiMove(g, rng, 4);
      expect(play(g, m.index, m.discard)).toBe(true);
    }
    expect(g.winner).not.toBeNull();
  });

  it('zakład: wygrana = 2 × stawka − 5% karczmy, limit stawek wg poziomu i złota', () => {
    expect(payout(100)).toBe(190);
    expect(maxStake()).toBe(25);
    expect(maxStake('players')).toBe(1000);
    expect(stakesFor(60)).toEqual([5, 10, 25]);
    expect(stakesFor(9, 'players')).toEqual([5]);
    expect(stakesFor(1e6, 'players').at(-1)).toBe(1000);
  });
});
