import { BOARD_COLS, BOARD_ROWS, DEFAULT_DIFFICULTY, START_DIR, START_SNAKE, TICK_MS, } from './state.js';
import { hitsBody, isWall } from './collision.js';
import { placeFood } from './food.js';
const OPPOSITE = {
    up: 'down',
    down: 'up',
    left: 'right',
    right: 'left',
};
const DELTA = {
    up: [0, -1],
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
};
function step(head, dir) {
    const [dx, dy] = DELTA[dir];
    return [head[0] + dx, head[1] + dy];
}
function tickPlaying(state, rng) {
    const effectiveDir = state.pendingDir ?? state.dir;
    const head = state.snake[state.snake.length - 1];
    const newHead = step(head, effectiveDir);
    if (isWall(newHead)) {
        return {
            ...state,
            state: 'gameover',
            outcome: 'lost',
            gameoverCause: 'wall',
            dir: effectiveDir,
            pendingDir: null,
            justAte: false,
        };
    }
    const willEat = state.food !== null
        && state.food[0] === newHead[0]
        && state.food[1] === newHead[1];
    const newBody = willEat
        ? [...state.snake, newHead]
        : [...state.snake.slice(1), newHead];
    const bodyWithoutHead = newBody.slice(0, -1);
    if (hitsBody(newHead, bodyWithoutHead)) {
        return {
            ...state,
            state: 'gameover',
            outcome: 'lost',
            gameoverCause: 'self',
            snake: newBody,
            dir: effectiveDir,
            pendingDir: null,
            justAte: willEat,
        };
    }
    if (willEat) {
        const nextScore = state.score + 1;
        const nextBest = Math.max(state.bestScore, nextScore);
        const total = BOARD_COLS * BOARD_ROWS;
        const boardFull = newBody.length >= total;
        const newFood = boardFull ? null : placeFood(newBody, rng);
        if (newFood === null && boardFull) {
            return {
                ...state,
                state: 'gameover',
                outcome: 'won',
                gameoverCause: 'won',
                snake: newBody,
                food: null,
                dir: effectiveDir,
                pendingDir: null,
                score: nextScore,
                bestScore: nextBest,
                justAte: true,
            };
        }
        return {
            ...state,
            snake: newBody,
            food: newFood,
            dir: effectiveDir,
            pendingDir: null,
            score: nextScore,
            bestScore: nextBest,
            justAte: true,
        };
    }
    return {
        ...state,
        snake: newBody,
        dir: effectiveDir,
        pendingDir: null,
        justAte: false,
    };
}
function freshMenu(state) {
    const snake = START_SNAKE.map((c) => [c[0], c[1]]);
    const difficulty = state.difficulty ?? DEFAULT_DIFFICULTY;
    return {
        state: 'menu',
        outcome: null,
        snake,
        dir: START_DIR,
        pendingDir: null,
        food: state.food,
        score: 0,
        bestScore: state.bestScore,
        difficulty,
        tickIntervalMs: TICK_MS[difficulty],
        justAte: false,
        gameoverCause: null,
    };
}
export function reducer(state, event, rng) {
    switch (state.state) {
        case 'menu': {
            if (event.kind === 'start') {
                return {
                    ...state,
                    state: 'playing',
                    tickIntervalMs: TICK_MS[state.difficulty],
                    pendingDir: null,
                    justAte: false,
                    outcome: null,
                    gameoverCause: null,
                };
            }
            if (event.kind === 'selectDifficulty') {
                return { ...state, difficulty: event.value };
            }
            return state;
        }
        case 'playing': {
            if (event.kind === 'tick')
                return tickPlaying(state, rng);
            if (event.kind === 'input') {
                if (state.pendingDir !== null)
                    return state;
                if (event.dir === OPPOSITE[state.dir])
                    return state;
                if (event.dir === state.dir)
                    return state;
                return { ...state, pendingDir: event.dir };
            }
            if (event.kind === 'pause') {
                return { ...state, state: 'paused', pendingDir: null };
            }
            return state;
        }
        case 'paused': {
            if (event.kind === 'resume' || event.kind === 'pause') {
                return { ...state, state: 'playing' };
            }
            return state;
        }
        case 'gameover': {
            if (event.kind === 'restart') {
                const fresh = freshMenu(state);
                return { ...fresh, food: placeFood(fresh.snake, rng) };
            }
            return state;
        }
        default:
            return state;
    }
}
