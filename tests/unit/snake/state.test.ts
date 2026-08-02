import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import {
  initialState,
  mulberry32,
  type SnakeState,
  type Cell,
} from '../../../src/snake/index.js';

const RNG = () => mulberry32(1);

describe('FR-1: initial state', () => {
  it('FR-1: initial state places the snake at (8,10)(9,10)(10,10) with head (10,10) facing right', () => {
    const s: SnakeState = initialState({ rng: RNG() });
    const cells: readonly Cell[] = s.snake;
    expect(cells.length).toBe(3);
    expect(cells[0]).toEqual([8, 10]);
    expect(cells[1]).toEqual([9, 10]);
    expect(cells[2]).toEqual([10, 10]);
    // head is snake[snake.length - 1] per DESIGN
    const head = cells[cells.length - 1];
    expect(head).toEqual([10, 10]);
    expect(s.dir).toBe('right');
  });

  it('FR-1: initial score is 0 and game state is menu', () => {
    const s: SnakeState = initialState({ rng: RNG() });
    expect(s.score).toBe(0);
    expect(s.state).toBe('menu');
  });
});

describe('FR-10: default difficulty on a fresh state', () => {
  it('FR-10: normal is the default selected difficulty on a fresh state', () => {
    const s: SnakeState = initialState({ rng: RNG() });
    expect(s.difficulty).toBe('normal');
  });
});

describe('NFR-12: no new runtime dependencies', () => {
  it('NFR-12: package.json dependencies are unchanged by this feature (static assertion, not a runtime test)', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const pkgPath = resolve(here, '../../../package.json');
    const raw = readFileSync(pkgPath, 'utf8');
    const pkg = JSON.parse(raw) as { dependencies: Record<string, string> };
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['express']);
  });
});
