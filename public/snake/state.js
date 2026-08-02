import { mulberry32 } from './rng.js';
import { placeFood } from './food.js';
export const BOARD_COLS = 20;
export const BOARD_ROWS = 20;
export const START_SNAKE = [
    [8, 10],
    [9, 10],
    [10, 10],
];
export const START_DIR = 'right';
export const TICK_MS = { easy: 200, normal: 120, hard: 80 };
export const DEFAULT_DIFFICULTY = 'normal';
export function initialState(opts) {
    const rng = opts?.rng ?? mulberry32(1);
    const difficulty = opts?.difficulty ?? DEFAULT_DIFFICULTY;
    const snake = START_SNAKE.map((c) => [c[0], c[1]]);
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
