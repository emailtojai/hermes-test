import { BOARD_COLS, BOARD_ROWS } from './state.js';
export function placeFood(occupied, rng) {
    const total = BOARD_COLS * BOARD_ROWS;
    if (occupied.length >= total)
        return null;
    const occSet = new Set();
    for (const c of occupied)
        occSet.add(`${c[0]},${c[1]}`);
    const free = [];
    for (let y = 0; y < BOARD_ROWS; y++) {
        for (let x = 0; x < BOARD_COLS; x++) {
            if (!occSet.has(`${x},${y}`))
                free.push([x, y]);
        }
    }
    if (free.length === 0)
        return null;
    const idx = Math.floor(rng() * free.length);
    return free[idx];
}
