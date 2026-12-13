import { describe, it, expect } from 'vitest';
import { newCrew, canBoard, board, leave, helmsman } from '../src/logic/boarding';

describe('wsiadanie do łodzi', () => {
  it('właściciel wsiada do swojej łodzi i steruje', () => {
    const b = newCrew('Ann');
    expect(board(b, 'Ann').ok).toBe(true);
    expect(helmsman(b)).toBe('Ann');
    expect(canBoard(b, 'Ann').ok).toBe(false);
  });
  it('do cudzej łodzi 1-osobowej nie da się wsiąść', () => {
    const b = newCrew('Ann', 1);
    board(b, 'Ann');
    expect(canBoard(b, 'Bob', ['Ann']).ok).toBe(false);
  });
  it('cudza łódź 2-osobowa: tylko drużyna właściciela i dopiero po nim', () => {
    const b = newCrew('Ann', 2);
    expect(canBoard(b, 'Bob', []).ok).toBe(false);                 // nie w drużynie
    const r = canBoard(b, 'Bob', ['Ann']);
    expect(r.ok).toBe(false);                                       // właściciel jeszcze nie wsiadł
    if (!r.ok) expect(r.reason).toMatch(/owner must get in first/);
    board(b, 'Ann');
    expect(board(b, 'Bob', ['Ann']).ok).toBe(true);
    expect(helmsman(b)).toBe('Ann');
    expect(canBoard(b, 'Cid', ['Ann']).ok).toBe(false);             // pełna
  });
  it('wysiadka właściciela wysadza całą załogę, pasażer wysiada sam', () => {
    const b = newCrew('Ann', 3);
    board(b, 'Ann'); board(b, 'Bob', ['Ann']); board(b, 'Cid', ['Ann']);
    expect(leave(b, 'Cid')).toEqual(['Cid']);
    expect(leave(b, 'Ann')).toEqual(['Ann', 'Bob']);
    expect(helmsman(b)).toBeNull();
  });
});
