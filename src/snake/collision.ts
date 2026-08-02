import type { Cell } from './types.js';
import { BOARD_COLS, BOARD_ROWS } from './state.js';

export function isWall(cell: Cell): boolean {
  const [x, y] = cell;
  return x < 0 || x >= BOARD_COLS || y < 0 || y >= BOARD_ROWS;
}

export function hitsBody(head: Cell, body: readonly Cell[]): boolean {
  for (const c of body) {
    if (c[0] === head[0] && c[1] === head[1]) return true;
  }
  return false;
}
