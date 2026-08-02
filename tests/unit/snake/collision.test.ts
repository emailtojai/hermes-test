import { describe, it, expect } from 'vitest';

import {
  initialState,
  reducer,
  mulberry32,
  type Cell,
  type SnakeState,
  type Direction,
} from '../../../src/snake/index.js';

const RNG = () => mulberry32(1);

/**
 * Build a playing state directly for FR-7 collision cases. The reducer is
 * the observable behaviour under test: `state === 'gameover'` is what the
 * FR asserts on. Food is placed off the snake's path so an incidental eat
 * does not confuse the test.
 */
function playing(
  snake: readonly Cell[],
  dir: Direction,
  food: Cell | null = [0, 0],
  score = 0,
): SnakeState {
  const base = initialState({ rng: RNG() });
  const withFood: SnakeState = { ...base, food };
  return {
    ...withFood,
    state: 'playing',
    snake,
    dir,
    pendingDir: null,
    score,
    tickIntervalMs: 120,
    justAte: false,
    outcome: null,
    gameoverCause: null,
  };
}

describe('FR-7: wall and self collision', () => {
  it('FR-7: a head moving right off (19,10) ends the run with score unchanged', () => {
    const s = playing([[17, 10], [18, 10], [19, 10]], 'right', [0, 0], 4);
    const next = reducer(s, { kind: 'tick' }, RNG());
    expect(next.state).toBe('gameover');
    expect(next.score).toBe(4);
  });

  it('FR-7: a head moving left off (0,10) ends the run', () => {
    const s = playing([[2, 10], [1, 10], [0, 10]], 'left');
    const next = reducer(s, { kind: 'tick' }, RNG());
    expect(next.state).toBe('gameover');
  });

  it('FR-7: a head moving up off (10,0) ends the run', () => {
    const s = playing([[10, 2], [10, 1], [10, 0]], 'up');
    const next = reducer(s, { kind: 'tick' }, RNG());
    expect(next.state).toBe('gameover');
  });

  it('FR-7: a head moving down off (10,19) ends the run', () => {
    const s = playing([[10, 17], [10, 18], [10, 19]], 'down');
    const next = reducer(s, { kind: 'tick' }, RNG());
    expect(next.state).toBe('gameover');
  });

  it('FR-7: a length-5 snake curling into its own third segment ends the run', () => {
    // Tail-first order. Head at (6,6) facing up will enter (6,5) — the third
    // segment counting from tail (index 2). Body: (6,7)->(7,7)->(6,5)->(5,5)... no
    // Construct a curl: head enters an occupied body cell.
    //   tail (6,5) — body (7,5) — (7,6) — (7,7) — head (6,7); moving up: newHead=(6,6)
    //   Wait, that would be free. Simpler: shape where newHead is a body cell.
    //   Snake: [(6,5),(7,5),(7,6),(6,6),(5,6)] (tail-first). Head at (5,6) facing up
    //   -> newHead (5,5). That's free. Try: head facing right -> (6,6). (6,6) IS in body.
    //   Reset to that: dir='right', head at (5,6), newHead=(6,6) which is body[3]. Length 5.
    const snake: readonly Cell[] = [
      [6, 5], // tail — vacates in the non-eating branch
      [7, 5],
      [7, 6],
      [6, 6], // this is the third segment counting from tail (index 3), still occupied after tail drop
      [5, 6], // head
    ];
    const s = playing(snake, 'right', [0, 0]);
    const next = reducer(s, { kind: 'tick' }, RNG());
    expect(next.state).toBe('gameover');
  });

  it('FR-7: a length-4 snake moving into the cell its own tail is vacating survives', () => {
    // Square loop, head at (5,6) facing up, tail at (5,5). Newhead=(5,5),
    // which is the tail — tail vacates first, so the snake lives.
    const snake: readonly Cell[] = [
      [5, 5], // tail
      [6, 5],
      [6, 6],
      [5, 6], // head
    ];
    const s = playing(snake, 'up', [0, 0]);
    const next = reducer(s, { kind: 'tick' }, RNG());
    expect(next.state).toBe('playing');
    expect(next.snake.length).toBe(4);
  });

  it('FR-7: a snake that just ate moving into the cell its suppressed tail would have vacated dies', () => {
    // Same square shape, but food sits on the tail cell — eating suppresses
    // the tail drop, so the tail cell is still occupied when the head enters.
    const snake: readonly Cell[] = [
      [5, 5], // tail — food is here
      [6, 5],
      [6, 6],
      [5, 6], // head
    ];
    const s = playing(snake, 'up', [5, 5]);
    const next = reducer(s, { kind: 'tick' }, RNG());
    expect(next.state).toBe('gameover');
  });
});
