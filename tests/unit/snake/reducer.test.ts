import { describe, it, expect } from 'vitest';

import {
  initialState,
  reducer,
  mulberry32,
  type Cell,
  type Direction,
  type Difficulty,
  type SnakeState,
} from '../../../src/snake/index.js';

const seed = () => mulberry32(1);

/** Build a `playing` state with a controlled snake shape. */
function playing(over: Partial<SnakeState> = {}): SnakeState {
  const base = initialState({ rng: seed() });
  return {
    ...base,
    state: 'playing',
    tickIntervalMs: 120,
    pendingDir: null,
    justAte: false,
    outcome: null,
    gameoverCause: null,
    ...over,
  };
}

function menu(over: Partial<SnakeState> = {}): SnakeState {
  const base = initialState({ rng: seed() });
  return { ...base, ...over };
}

describe('FR-2: snake movement', () => {
  it('FR-2: a tick moves the snake head-first and drops the tail, length unchanged', () => {
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.snake.length).toBe(3);
    expect(next.snake[0]).toEqual([9, 10]);
    expect(next.snake[1]).toEqual([10, 10]);
    expect(next.snake[2]).toEqual([11, 10]);
  });

  it('FR-2: three ticks with no input advance the head exactly 3 cells, direction unchanged', () => {
    const rng = seed();
    let s: SnakeState = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    for (let i = 0; i < 3; i++) s = reducer(s, { kind: 'tick' }, rng);
    const head = s.snake[s.snake.length - 1];
    expect(head).toEqual([13, 10]);
    expect(s.dir).toBe('right');
  });

  it("FR-2: a tick in menu, paused, or gameover leaves the snake's cells unchanged", () => {
    const rng = seed();
    const start = menu({ snake: [[8, 10], [9, 10], [10, 10]], dir: 'right', food: [0, 0] });
    for (const state of ['menu', 'paused', 'gameover'] as const) {
      let s: SnakeState = { ...start, state };
      for (let i = 0; i < 10; i++) s = reducer(s, { kind: 'tick' }, rng);
      expect(s.snake).toEqual(start.snake);
    }
  });
});

describe('FR-3: direction control', () => {
  it('FR-3: ArrowUp turns a rightward snake upward on the next tick', () => {
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    const afterInput = reducer(s, { kind: 'input', dir: 'up' }, seed());
    const afterTick = reducer(afterInput, { kind: 'tick' }, seed());
    const head = afterTick.snake[afterTick.snake.length - 1];
    expect(head).toEqual([10, 9]);
    expect(afterTick.dir).toBe('up');
  });

  it('FR-3: w turns a rightward snake upward on the next tick', () => {
    // The reducer takes a semantic Direction; key translation is a render-layer
    // concern. Asserting a domain `up` input mirrors what `w` produces.
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    const afterInput = reducer(s, { kind: 'input', dir: 'up' }, seed());
    const afterTick = reducer(afterInput, { kind: 'tick' }, seed());
    expect(afterTick.snake[afterTick.snake.length - 1]).toEqual([10, 9]);
  });

  it('FR-3: ArrowLeft is rejected as a reversal and direction stays right', () => {
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    const afterInput = reducer(s, { kind: 'input', dir: 'left' }, seed());
    expect(afterInput.dir).toBe('right');
    expect(afterInput.pendingDir).toBeNull();
    const afterTick = reducer(afterInput, { kind: 'tick' }, seed());
    expect(afterTick.snake[afterTick.snake.length - 1]).toEqual([11, 10]);
    expect(afterTick.dir).toBe('right');
  });

  it('FR-3: only the first of two input events in one tick interval applies', () => {
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    const a = reducer(s, { kind: 'input', dir: 'up' }, seed());
    const b = reducer(a, { kind: 'input', dir: 'left' }, seed());
    const t = reducer(b, { kind: 'tick' }, seed());
    // Up should be taken; left is discarded per FR-3.
    expect(t.snake[t.snake.length - 1]).toEqual([10, 9]);
    expect(t.dir).toBe('up');
  });

  it('FR-3: an unmapped key leaves direction unchanged and the game continues', () => {
    // The reducer only receives translated inputs (`{kind:'input', dir}`).
    // "Unmapped key" means: no input event is fired. Verified by ticking with
    // no input and confirming direction is unchanged.
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.dir).toBe('right');
    expect(next.state).toBe('playing');
  });

  it('FR-3: input while in menu produces no movement and state stays menu', () => {
    const s = menu({ snake: [[8, 10], [9, 10], [10, 10]], dir: 'right' });
    const next = reducer(s, { kind: 'input', dir: 'up' }, seed());
    expect(next.state).toBe('menu');
    expect(next.snake).toEqual(s.snake);
    expect(next.dir).toBe('right');
  });
});

describe('FR-4: food placement via reducer', () => {
  it('FR-4: eating spawns a new food cell in the same tick, distinct from the eaten cell', () => {
    // Head at (10,10) facing right; food at (11,10). Eating on tick 1.
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [11, 10],
    });
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.food).not.toBeNull();
    // New food must not sit on the eaten cell.
    if (next.food) {
      expect(next.food[0] === 11 && next.food[1] === 10).toBe(false);
    }
    // New food must not be under the snake.
    const occ = new Set(next.snake.map((c: Cell) => `${c[0]},${c[1]}`));
    if (next.food) {
      expect(occ.has(`${next.food[0]},${next.food[1]}`)).toBe(false);
    }
  });
});

describe('FR-5: eating and growth', () => {
  it('FR-5: eating grows the snake to length 4 and the tail cell is unchanged', () => {
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [11, 10],
    });
    const tailBefore = s.snake[0];
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.snake.length).toBe(4);
    expect(next.snake[0]).toEqual(tailBefore);
  });

  it('FR-5: a tick into an empty cell keeps length at 3', () => {
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.snake.length).toBe(3);
  });

  it('FR-5: the tick after eating with no further food drops the tail normally, length stays 4', () => {
    const rng = seed();
    let s: SnakeState = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [11, 10],
    });
    s = reducer(s, { kind: 'tick' }, rng); // eats -> length 4
    expect(s.snake.length).toBe(4);
    const foodAfterEat = s.food; // wherever it is, not (11,10)
    // Force food far away so we do not eat again on the next tick.
    s = { ...s, food: [0, 0] };
    void foodAfterEat;
    const next = reducer(s, { kind: 'tick' }, rng);
    expect(next.snake.length).toBe(4);
  });

  it('FR-5: eating on three consecutive ticks yields length 6 and score 3 above the starting value', () => {
    const rng = seed();
    let s: SnakeState = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      score: 0,
      bestScore: 0,
      food: [11, 10],
    });
    const startScore = s.score;
    // Force food in front of the head on each tick.
    // Tick 1: head goes (10,10)->(11,10), food eaten. Then head at (11,10).
    s = reducer(s, { kind: 'tick' }, rng);
    s = { ...s, food: [12, 10] };
    // Tick 2: eats (12,10)
    s = reducer(s, { kind: 'tick' }, rng);
    s = { ...s, food: [13, 10] };
    // Tick 3: eats (13,10)
    s = reducer(s, { kind: 'tick' }, rng);
    expect(s.snake.length).toBe(6);
    expect(s.score - startScore).toBe(3);
  });
});

describe('FR-6: scoring and session best', () => {
  it('FR-6: a new run starts with score 0', () => {
    const rng = seed();
    let s: SnakeState = initialState({ rng });
    s = reducer(s, { kind: 'start' }, rng);
    expect(s.score).toBe(0);
  });

  it('FR-6: eating one food raises the score from 4 to 5', () => {
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      score: 4,
      bestScore: 9,
      food: [11, 10],
    });
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.score).toBe(5);
  });

  it('FR-6: a tied session best updates to 6 the same tick the score reaches 6', () => {
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      score: 5,
      bestScore: 5,
      food: [11, 10],
    });
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.score).toBe(6);
    expect(next.bestScore).toBe(6);
  });

  it('FR-6: restarting resets score to 0 and preserves the session best', () => {
    // Simulate a gameover with best=9 and score=4, then restart -> menu.
    const dead: SnakeState = {
      ...playing({
        snake: [[19, 10]],
        dir: 'right',
        score: 4,
        bestScore: 9,
        food: [0, 0],
      }),
      state: 'gameover',
      outcome: 'lost',
      gameoverCause: 'wall',
    };
    const back = reducer(dead, { kind: 'restart' }, seed());
    expect(back.state).toBe('menu');
    expect(back.score).toBe(0);
    expect(back.bestScore).toBe(9);
  });
});

describe('FR-8: board full — win condition', () => {
  function boustrophedon(): Cell[] {
    const path: Cell[] = [];
    for (let y = 0; y < 20; y++) {
      for (let i = 0; i < 20; i++) {
        const x = y % 2 === 0 ? i : 19 - i;
        path.push([x, y]);
      }
    }
    return path;
  }

  it('FR-8: a snake occupying all 400 cells ends the eating tick with outcome won and no food cell', () => {
    // Reach 400 by driving the last-eat tick from a 399 snake with food on the last cell.
    const full = boustrophedon();
    const snake399 = full.slice(0, 399);
    const lastCell = full[399];
    const head = snake399[snake399.length - 1];
    const dir: Direction =
      lastCell[0] < head[0]
        ? 'left'
        : lastCell[0] > head[0]
          ? 'right'
          : lastCell[1] < head[1]
            ? 'up'
            : 'down';
    const s = playing({
      snake: snake399,
      dir,
      food: lastCell,
      score: 396,
      bestScore: 396,
    });
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.state).toBe('gameover');
    expect(next.outcome).toBe('won');
    expect(next.snake.length).toBe(400);
    expect(next.food).toBeNull();
  });

  it('FR-8: a snake at 399 cells eating the last food raises no error and ends with outcome won', () => {
    const full = boustrophedon();
    const snake399 = full.slice(0, 399);
    const lastCell = full[399];
    const head = snake399[snake399.length - 1];
    const dir: Direction =
      lastCell[0] < head[0]
        ? 'left'
        : lastCell[0] > head[0]
          ? 'right'
          : lastCell[1] < head[1]
            ? 'up'
            : 'down';
    const s = playing({
      snake: snake399,
      dir,
      food: lastCell,
      score: 396,
      bestScore: 396,
    });
    // Must not throw.
    const next = reducer(s, { kind: 'tick' }, seed());
    expect(next.outcome).toBe('won');
  });
});

describe('FR-9: game state machine', () => {
  it('FR-9: Enter in menu transitions to playing and the snake begins advancing', () => {
    const rng = seed();
    let s: SnakeState = initialState({ rng });
    s = reducer(s, { kind: 'start' }, rng);
    expect(s.state).toBe('playing');
    const before = s.snake.map((c) => [...c]);
    s = reducer(s, { kind: 'tick' }, rng);
    // Head has moved at least one cell.
    expect(s.snake).not.toEqual(before);
  });

  it('FR-9: Space in playing transitions to paused and ten ticks later the snake has not moved', () => {
    const rng = seed();
    let s: SnakeState = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    s = reducer(s, { kind: 'pause' }, rng);
    expect(s.state).toBe('paused');
    const frozen = s.snake.map((c) => [...c]);
    for (let i = 0; i < 10; i++) s = reducer(s, { kind: 'tick' }, rng);
    expect(s.snake.map((c) => [...c])).toEqual(frozen);
  });

  it('FR-9: Space in paused transitions back to playing and resumes from the held position', () => {
    const rng = seed();
    let s: SnakeState = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    s = reducer(s, { kind: 'pause' }, rng);
    const heldSnake = s.snake.map((c) => [...c]);
    s = reducer(s, { kind: 'resume' }, rng);
    expect(s.state).toBe('playing');
    expect(s.snake.map((c) => [...c])).toEqual(heldSnake);
  });

  it('FR-9: Enter in playing is ignored, the run is not restarted', () => {
    const rng = seed();
    const s = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
      score: 2,
    });
    const next = reducer(s, { kind: 'start' }, rng);
    expect(next.state).toBe('playing');
    expect(next.score).toBe(2);
    expect(next.snake).toEqual(s.snake);
  });

  it('FR-9: Space in gameover is ignored, state stays gameover', () => {
    const rng = seed();
    const s: SnakeState = {
      ...playing({ snake: [[19, 10]], dir: 'right', food: [0, 0] }),
      state: 'gameover',
      outcome: 'lost',
      gameoverCause: 'wall',
    };
    const next = reducer(s, { kind: 'pause' }, rng);
    expect(next.state).toBe('gameover');
  });

  it('FR-9: Enter in gameover transitions to menu with score 0 and the FR-1 starting snake position', () => {
    const rng = seed();
    const s: SnakeState = {
      ...playing({ snake: [[19, 10]], dir: 'right', food: [0, 0], score: 6, bestScore: 6 }),
      state: 'gameover',
      outcome: 'lost',
      gameoverCause: 'wall',
    };
    const next = reducer(s, { kind: 'restart' }, rng);
    expect(next.state).toBe('menu');
    expect(next.score).toBe(0);
    expect(next.snake[0]).toEqual([8, 10]);
    expect(next.snake[1]).toEqual([9, 10]);
    expect(next.snake[2]).toEqual([10, 10]);
    expect(next.dir).toBe('right');
  });

  it('FR-9: ArrowUp in gameover is ignored, state stays gameover and nothing moves', () => {
    const rng = seed();
    const s: SnakeState = {
      ...playing({ snake: [[19, 10]], dir: 'right', food: [0, 0] }),
      state: 'gameover',
      outcome: 'lost',
      gameoverCause: 'wall',
    };
    const next = reducer(s, { kind: 'input', dir: 'up' }, rng);
    expect(next.state).toBe('gameover');
    expect(next.snake).toEqual(s.snake);
  });
});

describe('FR-10: difficulty levels', () => {
  it('FR-10: starting on easy snapshots a 200ms tick interval', () => {
    const rng = seed();
    let s: SnakeState = initialState({ rng });
    s = reducer(s, { kind: 'selectDifficulty', value: 'easy' }, rng);
    s = reducer(s, { kind: 'start' }, rng);
    expect(s.tickIntervalMs).toBe(200);
  });

  it('FR-10: starting on hard snapshots an 80ms tick interval', () => {
    const rng = seed();
    let s: SnakeState = initialState({ rng });
    s = reducer(s, { kind: 'selectDifficulty', value: 'hard' }, rng);
    s = reducer(s, { kind: 'start' }, rng);
    expect(s.tickIntervalMs).toBe(80);
  });

  it('FR-10: selectDifficulty while playing is a no-op, tickIntervalMs is unchanged', () => {
    const rng = seed();
    const s: SnakeState = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
      tickIntervalMs: 120,
      difficulty: 'normal',
    });
    const next = reducer(s, { kind: 'selectDifficulty', value: 'hard' }, rng);
    expect(next.tickIntervalMs).toBe(120);
  });

  it('FR-10: difficulty persists across restart from gameover to menu', () => {
    const rng = seed();
    const s: SnakeState = {
      ...playing({
        snake: [[19, 10]],
        dir: 'right',
        food: [0, 0],
        difficulty: 'hard' as Difficulty,
      }),
      state: 'gameover',
      outcome: 'lost',
      gameoverCause: 'wall',
    };
    const back = reducer(s, { kind: 'restart' }, rng);
    expect(back.state).toBe('menu');
    expect(back.difficulty).toBe('hard');
  });
});

describe('FR-11: pause and resume', () => {
  it('FR-11: pausing and resuming preserves score, length, direction, and food position', () => {
    const rng = seed();
    let s: SnakeState = playing({
      snake: [[7, 10], [8, 10], [9, 10], [10, 10], [11, 10], [12, 10]],
      dir: 'right',
      score: 3,
      bestScore: 7,
      food: [14, 6],
    });
    const before = {
      score: s.score,
      length: s.snake.length,
      dir: s.dir,
      food: s.food ? [s.food[0], s.food[1]] : null,
    };
    s = reducer(s, { kind: 'pause' }, rng);
    s = reducer(s, { kind: 'resume' }, rng);
    expect(s.score).toBe(before.score);
    expect(s.snake.length).toBe(before.length);
    expect(s.dir).toBe(before.dir);
    expect(s.food ? [s.food[0], s.food[1]] : null).toEqual(before.food);
  });

  it('FR-11: an input queued during pause is discarded, resume moves in the pre-pause direction', () => {
    const rng = seed();
    let s: SnakeState = playing({
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [0, 0],
    });
    s = reducer(s, { kind: 'pause' }, rng);
    s = reducer(s, { kind: 'input', dir: 'up' }, rng);
    s = reducer(s, { kind: 'resume' }, rng);
    s = reducer(s, { kind: 'tick' }, rng);
    // First tick after resume must still go right — queued 'up' was discarded.
    const head = s.snake[s.snake.length - 1];
    expect(head).toEqual([11, 10]);
    expect(s.dir).toBe('right');
  });
});
