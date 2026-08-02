import type { Cell, Difficulty, Direction, Rng, SnakeState } from './types.js';
import { mulberry32 } from './rng.js';
import { placeFood } from './food.js';

export const BOARD_COLS = 20;
export const BOARD_ROWS = 20;
export const START_SNAKE: readonly Cell[] = [
  [8, 10],
  [9, 10],
  [10, 10],
];
export const START_DIR: Direction = 'right';
export const TICK_MS: Record<Difficulty, number> = { easy: 200, normal: 120, hard: 80 };
export const DEFAULT_DIFFICULTY: Difficulty = 'normal';

export function initialState(opts?: { rng?: Rng; difficulty?: Difficulty }): SnakeState {
  const rng = opts?.rng ?? mulberry32(1);
  const difficulty = opts?.difficulty ?? DEFAULT_DIFFICULTY;
  const snake = START_SNAKE.map((c) => [c[0], c[1]] as Cell);
  const food = placeFood(snake, rng);
  return {
    state: 'menu',
    outcome: null,
    snake,
    dir: START_DIR,
    pendingDir: null,
    food,
    score: 0,
    bestScore: 0,
    difficulty,
    tickIntervalMs: TICK_MS[difficulty],
    justAte: false,
    gameoverCause: null,
  };
}
