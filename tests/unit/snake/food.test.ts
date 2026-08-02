import { describe, it, expect } from 'vitest';

import { placeFood } from '../../../src/snake/food.js';
import {
  initialState,
  reducer,
  mulberry32,
  type Cell,
  type SnakeState,
  type SnakeEvent,
} from '../../../src/snake/index.js';

const BOARD_COLS = 20;
const BOARD_ROWS = 20;

function fullBoard(): readonly Cell[] {
  const cells: Cell[] = [];
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      cells.push([x, y]);
    }
  }
  return cells;
}

/** Drive a full run from `menu` on `normal` and collect food positions after each event. */
function runAndCollectFood(events: readonly SnakeEvent[]): (Cell | null)[] {
  const rng = mulberry32(1);
  let state = initialState({ rng });
  const trail: (Cell | null)[] = [state.food ? [state.food[0], state.food[1]] : null];
  for (const ev of events) {
    state = reducer(state, ev, rng);
    trail.push(state.food ? [state.food[0], state.food[1]] : null);
  }
  return trail;
}

describe('FR-4: food placement', () => {
  it('FR-4: exactly one food cell exists after any tick completes', () => {
    const rng = mulberry32(1);
    let state: SnakeState = initialState({ rng });
    state = reducer(state, { kind: 'start' }, rng);
    // Ten ticks; each tick should leave exactly one food on the board.
    for (let i = 0; i < 10; i++) {
      state = reducer(state, { kind: 'tick' }, rng);
      if (state.state !== 'playing') break; // if collision ends run, food may be null on won
      expect(state.food).not.toBeNull();
    }
  });

  it('FR-4: placeFood never returns a cell the snake occupies', () => {
    const rng = mulberry32(1);
    // Try many placements against varied snake shapes.
    for (let trial = 0; trial < 200; trial++) {
      const occupied: Cell[] = [];
      // Fill a random-ish subset — a horizontal strip of increasing length.
      const len = (trial % 30) + 3;
      for (let i = 0; i < len; i++) occupied.push([i, 5]);
      const cell = placeFood(occupied, rng);
      if (cell === null) continue;
      const key = `${cell[0]},${cell[1]}`;
      const occSet = new Set(occupied.map((c) => `${c[0]},${c[1]}`));
      expect(occSet.has(key)).toBe(false);
      expect(cell[0]).toBeGreaterThanOrEqual(0);
      expect(cell[0]).toBeLessThan(BOARD_COLS);
      expect(cell[1]).toBeGreaterThanOrEqual(0);
      expect(cell[1]).toBeLessThan(BOARD_ROWS);
    }
  });

  it('FR-4: the same rng seed and same inputs produce identical food positions across two runs', () => {
    const events: SnakeEvent[] = [
      { kind: 'start' },
      { kind: 'tick' },
      { kind: 'tick' },
      { kind: 'tick' },
      { kind: 'input', dir: 'up' },
      { kind: 'tick' },
      { kind: 'tick' },
      { kind: 'input', dir: 'left' },
      { kind: 'tick' },
      { kind: 'tick' },
      { kind: 'tick' },
    ];
    const a = runAndCollectFood(events);
    const b = runAndCollectFood(events);
    expect(a).toEqual(b);
  });
});

describe('FR-8: board full', () => {
  it('FR-8: placeFood returns null when the snake occupies every cell', () => {
    const rng = mulberry32(1);
    const occupied = fullBoard();
    expect(placeFood(occupied, rng)).toBeNull();
  });
});
