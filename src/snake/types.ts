export type Cell = readonly [x: number, y: number];
export type Direction = 'up' | 'down' | 'left' | 'right';
export type GameState = 'menu' | 'playing' | 'paused' | 'gameover';
export type Outcome = 'lost' | 'won';
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface SnakeState {
  readonly state: GameState;
  readonly outcome: Outcome | null;
  readonly snake: readonly Cell[];
  readonly dir: Direction;
  readonly pendingDir: Direction | null;
  readonly food: Cell | null;
  readonly score: number;
  readonly bestScore: number;
  readonly difficulty: Difficulty;
  readonly tickIntervalMs: number;
  readonly justAte: boolean;
  readonly gameoverCause: 'wall' | 'self' | 'won' | null;
}

export type SnakeEvent =
  | { kind: 'tick' }
  | { kind: 'input'; dir: Direction }
  | { kind: 'start' }
  | { kind: 'pause' }
  | { kind: 'resume' }
  | { kind: 'restart' }
  | { kind: 'selectDifficulty'; value: Difficulty };

export type Rng = () => number;
