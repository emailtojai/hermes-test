# DESIGN: Snake Game

**Slug:** snake-game | **PRD:** docs/prd/PRD-snake-game.md | **Date:** 2026-08-02
**Prototype:** docs/prototypes/snake-game.html (G1b approved) | **Status:** proposed

## Approach

The snake game is added to this repo the same way the cart already exists: a
pure domain module in `src/` that owns state transitions and knows nothing
about the DOM, plus a thin render layer in `public/` that turns state into
pixels. No server routes, no persistence, no new runtime dependency. The
server's job is to `express.static` the new `snake.html` — the file ADR-001
identifies as the correct rendering approach for a 20×20 grid — and nothing
else.

The domain layer exposes one entry point per event: an `initialState()`
constructor and a pure `reducer(state, event) -> state` where `event` is a
tagged union (`tick`, `input`, `start`, `pause`, `resume`, `restart`,
`selectDifficulty`). State is frozen and never mutated in place; every
transition returns a new object. This is the same discipline `src/cart.ts`
follows for `addItem` / `removeItem`, and it is what makes the FR-9 transition
table testable without a clock: the tester drives ticks by calling
`reducer(state, {kind:'tick'})`, not by waiting.

The render layer is the only thing that touches the clock. It owns a
`setTimeout`-scheduled loop that reads `state.tickIntervalMs`, calls
`reducer(state, {kind:'tick'})`, and re-renders. Keyboard input is captured at
`document`, translated to a domain event, and passed to the same reducer. The
loop is paused by clearing its scheduled timeout — `paused` is a state, so
there is nothing to schedule while paused. `score` is a plain integer; the
repo's integer-cents / `formatCents` convention **does not apply here**, and
this line exists because the PRD asked it be stated explicitly so nobody
"helpfully" converts.

## Component map

New files:

```
src/snake/
  types.ts        state + event + config type definitions (no logic)
  state.ts        initialState(), freshRun(), constants (BOARD_COLS, START_SNAKE, DIFFICULTIES)
  reducer.ts      pure reducer(state, event) -> state
  collision.ts    wall + self collision predicates (used by reducer)
  food.ts         placeFood(occupied, rng) -> Cell | null
  rng.ts          Mulberry32 injectable PRNG (NFR-11, FR-4 seedable)
  index.ts        barrel: re-exports the public API

public/snake.html                 whole front end, inline <script type="module">
                                  imports from a built ESM bundle at /snake/index.js

tests/unit/snake/                 vitest, mirrors src/snake/
  reducer.test.ts collision.test.ts food.test.ts state.test.ts

tests/e2e/snake.spec.ts           Playwright chromium, serial, data-testid only
```

Unchanged: `src/cart.ts`, `src/server.ts`, `public/index.html`,
`tests/unit/cart.test.ts`, `tests/e2e/cart.spec.ts`. `server.ts` already serves
`public/` statically, so `snake.html` becomes reachable at `/snake.html` with
no route added. The `isMain` check flagged in the PRD's Out of band note is
not touched — this feature adds no second server entry point.

Data flow, single tick:

```
    keyboard                scheduler (owns clock)
       |                        |
       v                        v
   translateKey()          setTimeout(state.tickIntervalMs)
       |                        |
       +---{kind:'input'}-------+---{kind:'tick'}---+
                                                   v
                                       reducer(state, event) -- pure
                                                   |
                                                   v
                                              new state
                                                   |
                                                   v
                                       renderBoard(state) -- state -> DOM
                                                   |
                                                   v
                                          DOM grid + HUD
```

The reducer is the only place that reads or writes domain state. The scheduler
is the only place that reads the clock. Rendering is a pure `state -> DOM`
function that touches no other module's internals.

## Data model

No database. No migrations. `npm run migrate:up` remains the stub it already
is. State lives in a single frozen object held by the render layer's module
scope for the tab's lifetime (NFR-4). Reload resets everything, including
`bestScore` (FR-6, Q2 RATIFIED).

```ts
// src/snake/types.ts

export type Cell = readonly [x: number, y: number];         // 0 <= x < 20, 0 <= y < 20
export type Direction = 'up' | 'down' | 'left' | 'right';
export type GameState = 'menu' | 'playing' | 'paused' | 'gameover';
export type Outcome = 'lost' | 'won';                       // valid only in 'gameover'
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface SnakeState {
  readonly state: GameState;
  readonly outcome: Outcome | null;                         // set only when state==='gameover'
  readonly snake: readonly Cell[];                          // tail-first; head is snake[snake.length-1]
  readonly dir: Direction;                                  // committed direction (already applied to head)
  readonly pendingDir: Direction | null;                    // FR-3: one turn per tick, later presses discarded
  readonly food: Cell | null;                               // null only in gameover/won (FR-8)
  readonly score: number;                                   // plain integer; NOT cents (see Approach)
  readonly bestScore: number;                               // session-only, in-memory (FR-6, NFR-4)
  readonly difficulty: Difficulty;                          // last selected; persists across restarts within tab
  readonly tickIntervalMs: number;                          // derived from difficulty; snapshot at start of run
  readonly justAte: boolean;                                // FR-5/FR-7: tail was suppressed this tick
  readonly gameoverCause: 'wall' | 'self' | 'won' | null;   // FR-12 render hint
}

export type SnakeEvent =
  | { kind: 'tick' }
  | { kind: 'input'; dir: Direction }                       // arrow/WASD
  | { kind: 'start' }                                       // menu -> playing
  | { kind: 'pause' }                                       // playing -> paused
  | { kind: 'resume' }                                      // paused -> playing
  | { kind: 'restart' }                                     // gameover -> menu
  | { kind: 'selectDifficulty'; value: Difficulty };
```

**Constants** (`src/snake/state.ts`):

```ts
export const BOARD_COLS = 20;
export const BOARD_ROWS = 20;
export const START_SNAKE: readonly Cell[] = [[8,10],[9,10],[10,10]];   // tail-first, head at (10,10)
export const START_DIR: Direction = 'right';
export const TICK_MS: Record<Difficulty, number> = { easy: 200, normal: 120, hard: 80 };
export const DEFAULT_DIFFICULTY: Difficulty = 'normal';
```

**Injectable RNG** (`src/snake/rng.ts`):

```ts
export type Rng = () => number;                             // returns [0, 1)
export function mulberry32(seed: number): Rng { /* ... */ }
```

The render layer instantiates `mulberry32(Date.now() | 0)`. Tests instantiate
`mulberry32(1)` to make food placement deterministic (NFR-11, FR-4 last
acceptance criterion). The seed is not player-facing.

## API surface

**Domain (TypeScript, called only from the render layer):**

```ts
// src/snake/index.ts
export function initialState(opts?: { rng?: Rng; difficulty?: Difficulty }): SnakeState;
export function reducer(state: SnakeState, event: SnakeEvent, rng: Rng): SnakeState;

// Errors: none. The reducer is total — every (state, event) pair is defined.
// Illegal transitions (e.g. ArrowUp in 'menu', Space in 'gameover') return the
// input state unchanged. This is deliberate: FR-9 says "any other input is
// ignored and leaves the state untouched", and throwing would force the render
// layer to filter events, duplicating the truth table.
```

**HTTP:** no new endpoints. Existing:

- `GET /snake.html` — served by the existing `express.static('public')`
  middleware. Response body: the static HTML from step 1. No JSON.
- `GET /healthz` — unchanged; Playwright uses it to know the server is up.

The cart endpoints (`/api/cart*`, `/api/catalog`) are unaffected.

## Primary flow

The main path: player loads the page, picks a difficulty, plays, dies, restarts.

1. Browser requests `/snake.html`. Express static returns the file. The inline
   `<script type="module">` imports the compiled `src/snake/index.js`.
2. Render layer calls `initialState({ rng: mulberry32(Date.now()|0) })`. State
   is `{state:'menu', snake: START_SNAKE, dir:'right', food: <random>, score:0,
   bestScore:0, difficulty:'normal', tickIntervalMs:120, ...}`. Board renders
   at `data-cols="20" data-rows="20"` with the snake and food already placed
   (FR-1's "visible before a run starts").
3. Player clicks the `hard` button → `reducer(state, {kind:'selectDifficulty',
   value:'hard'})`. State's `difficulty` becomes `'hard'`; `tickIntervalMs`
   stays at 120 (only recomputed on `start`, so a mid-menu re-selection cannot
   race with a running loop).
4. Player presses Enter → `reducer(state, {kind:'start'})`. State transitions
   `menu → playing`, `tickIntervalMs` snapshotted to `TICK_MS[difficulty]`,
   the difficulty buttons' `disabled` attribute flips true (FR-10 lock, see
   ADR-002).
5. Render layer schedules `setTimeout(loop, state.tickIntervalMs)`.
6. Loop fires: `state = reducer(state, {kind:'tick'}, rng)`; the reducer
   applies `pendingDir` if set (subject to the anti-reversal rule from FR-3),
   advances the head, tests wall/self collision (FR-7 tail-first ordering),
   tests food (FR-5), places a new food if eaten (FR-4), updates score and
   `bestScore` in the same tick (FR-6). Render updates the DOM. Loop
   re-schedules itself using the *current* state's `tickIntervalMs` — which
   never changes mid-run (FR-10) but this keeps the loop honest.
7. Player presses `ArrowUp` → `reducer(state, {kind:'input', dir:'up'})`.
   Reducer sets `pendingDir='up'` (unless `pendingDir` is already set or
   `'up'` is the reversal of `dir` — FR-3). No render needed; the change is
   invisible until the next tick.
8. Snake eventually hits a wall. On that tick the reducer returns
   `{state:'gameover', outcome:'lost', gameoverCause:'wall', snake: <final>,
   food: <last>, ...}`. Render draws the game-over overlay. The loop callback
   sees `state.state !== 'playing'` and does not re-schedule.
9. Player presses Enter → `reducer(state, {kind:'restart'})` → `menu` with a
   fresh snake, fresh food, `score:0`, `bestScore` and `difficulty` preserved
   (FR-6, FR-10 last criteria).

## State machine

The FR-9 transition table is the contract. Encoded in the reducer as a single
`switch(state.state)` with per-state event handling. All non-listed
(state, event) pairs return `state` unchanged.

| From | Event | To | Side effects on state |
|------|-------|-----|-----------------------|
| `menu` | `start` | `playing` | snapshot `tickIntervalMs` from `difficulty` |
| `menu` | `selectDifficulty` | `menu` | update `difficulty` |
| `menu` | `tick` | `menu` | — (loop is not scheduled in menu) |
| `menu` | `input` | `menu` | — (FR-3 last criterion) |
| `playing` | `tick` | `playing` OR `gameover` | move head; test collisions; eat; place food |
| `playing` | `input` | `playing` | set `pendingDir` per FR-3 anti-reversal rule |
| `playing` | `pause` | `paused` | clear `pendingDir` (FR-11: queued input discarded) |
| `playing` | `start` \| `restart` | `playing` | — (ignored per FR-9 acceptance criteria) |
| `paused` | `resume` \| `pause` | `playing` | — (both Space and Enter resume per FR-9) |
| `paused` | `tick` \| `input` | `paused` | — (input ignored: FR-11 "queued input is discarded") |
| `gameover` | `restart` | `menu` | fresh snake+food+score; keep `bestScore`, `difficulty` |
| `gameover` | `tick` \| `input` \| `pause` | `gameover` | — |

Key points enforced in `reducer.ts`:

- **FR-3 anti-reversal.** On `input`, `pendingDir` is set only if
  (a) `pendingDir === null` (one change per tick), AND
  (b) `event.dir` is not the exact opposite of `state.dir`.
- **FR-7 collision order** (the case that gets built wrong, per the prototype).
  Inside the `tick` handler for `playing`:
  1. compute `newHead` from `dir` (using `pendingDir` if set) then clear `pendingDir`.
  2. wall test on `newHead` → gameover(`lost`, cause `wall`) if outside grid.
  3. compute `willEat = (food && newHead == food)`.
  4. compute `newBody`:
     - if `willEat`, `newBody = [...snake, newHead]` (tail suppressed, length +1).
     - else, `newBody = [...snake.slice(1), newHead]` (tail dropped, length same).
  5. self-collision test: does `newHead` appear anywhere in `newBody.slice(0, -1)`?
     If yes → gameover(`lost`, cause `self`). Because the tail is already dropped
     in the non-eating branch, a snake chasing its own tail *survives*; in the
     eating branch the tail is still there and the snake dies. This is exactly
     the shape the prototype visualises as `near-miss-tail` vs `ate-then-tail`.
  6. if `willEat`, `score += 1`; `bestScore = max(bestScore, score)` (FR-6: same tick).
  7. if `willEat`, `newFood = placeFood(newBody, rng)`. `placeFood` returns
     `null` when the snake occupies every cell → gameover(`won`, cause `won`,
     `food:null`) per FR-8.
- **FR-11 pause clears pending input.** On `pause`, `pendingDir` is nulled.
  On `resume` from `paused`, no ghost turn happens.
- **FR-6 best updates the moment score exceeds it.** Not on gameover. The
  reducer applies `bestScore = max(bestScore, score)` unconditionally on the
  eating branch so score==best eating a food shows both incrementing on the
  same tick (the prototype's `best-tie` state).

## Rendering: DOM grid

See ADR-001 for the full argument. Summary: 400 `<div>` cells inside a
CSS-grid container. On each render the render layer diffs `state.snake` and
`state.food` against the previously-rendered set and toggles `data-kind` on
the affected cells only, so a tick touches at most `snake.length + 2` DOM
mutations (head added, tail removed, food moved). The board element carries:

- `data-testid="snake-board"` (FR-12 anchor)
- `data-cols="20"` `data-rows="20"` (FR-1 spec)
- `data-state` = current `GameState` (used by tests to assert transitions)
- `data-outcome` = `lost` | `won` | absent (FR-8 distinguisher)
- `data-snake` = serialised cell list (prototype convention, kept so the tester
  can assert head position without per-cell selectors)
- `data-food` = `"x,y"` or `"none"`
- `data-direction` = current `dir`

Each cell exposes only `data-kind` (`empty` | `body` | `head` | `food` |
`dead`). Cells do NOT carry per-cell testids; asserting individual cell
positions goes through `data-snake` and `data-food`.

## data-testid contract

The prototype enumerated 26 testids. This DESIGN adopts them with three edits
called out for the tester:

**Adopted verbatim:** `snake-board`, `snake-score`, `snake-menu`,
`snake-difficulty`, `snake-difficulty-easy`, `snake-difficulty-normal`,
`snake-difficulty-hard`, `snake-start`, `snake-pause`, `snake-resume`,
`snake-gameover`, `snake-outcome-lost`, `snake-outcome-won`,
`snake-final-score`, `snake-gameover-best`, `snake-restart`, `snake-keymap`.

**Renamed / disambiguated:**

- `snake-best-score` is a **single** element under the HUD, visible in all
  states, showing the session best. The prototype rendered it twice
  (HUD + gameover panel); the gameover panel uses `snake-gameover-best`
  instead. Playwright's `getByTestId` is strict-mode by default and would
  fail with duplicate matches. This resolves the "collapse snake-best-score
  to a single node" open item from the prototype handoff.

**Kept, promoted from instrumentation to FR-12:**

- `snake-length` — length HUD element. Referenced by FR-5 acceptance criteria
  in prose ("length is 4"); testid promoted so the tester does not need to
  read `data-snake` and count.
- `snake-state-label` — text mirror of `data-state`. Redundant with
  `data-state` for tests but useful for humans; kept.

**Dropped from FR-12 (prototype-only, will not ship):**

- `snake-gameover-cause` — the gameover pane shows the outcome (lost/won) via
  `snake-outcome-lost`/`snake-outcome-won`; the wall-vs-self distinction is
  visible in the frozen snake position (FR-7 last criterion) and does not
  need its own text element. `gameoverCause` remains in state for future use
  but is not surfaced.
- `snake-input-log` — debug-only in the prototype.
- `proto-state`, `proto-tick`, `proto-reset`, `proto-scroll-y`, `proto-assert`
  — prototype instrumentation, not shippable.

## Failure modes

Reducer is pure and total, so most failures are UI/scheduling. External calls:
none (no server, no persistence, no network from the page).

| What fails | Detection | Behavior | Retryable | Idempotent | User sees |
|---|---|---|---|---|---|
| Reducer throws (shouldn't; total function) | uncaught error in setTimeout callback | render layer catches, freezes state, sets `data-state="gameover"` with `data-outcome="lost"` and `data-testid="snake-error"` visible; clears scheduled tick | no | yes (reducer is pure) | error banner "Something went wrong. Reload to try again." — required by NFR-10 ("never leave the board with no legal input") |
| `placeFood` cannot find an empty cell but state is not full | `placeFood` returns `null` and `newBody.length < BOARD_COLS*BOARD_ROWS` | reducer treats as gameover(`won`) rather than crash; `data-testid="snake-board"` carries `data-outcome="won"` | no | yes | game-over-won screen. This should be unreachable; treating it as a win is a conservative fallback. |
| `setTimeout` fires late (tab throttled, jank) | drift measured against `performance.now()`; not corrected | tick runs when the browser gets around to it; NFR-2 allows ±25% mean over 100 ticks; no catch-up ticks | no | n/a | slower play. Acceptable per NFR-2. |
| `setTimeout` never fires (page hidden > seconds) | `document.hidden` becomes true | render layer listens to `visibilitychange`; if `state==='playing'` and page hides, dispatch `pause` automatically | n/a | yes | game is paused when they come back; pause overlay visible. Prevents a snake dying during a tab switch — a bug report waiting to be filed. |
| Two `input` events in one tick interval | `pendingDir !== null` when second event arrives | reducer discards the second (FR-3: "later presses in the same tick are discarded, not queued") | n/a | yes | second press has no effect. Documented behaviour. |
| Reversal-onto-neck input | `event.dir` is opposite of `state.dir` | reducer returns state unchanged (FR-3) | n/a | yes | direction stays; snake keeps going |
| Key press during `menu`/`paused`/`gameover` that is not a legal event for that state | reducer's per-state switch | state returned unchanged (FR-9 default) | n/a | yes | nothing happens |
| Board full mid-eat | `placeFood` returns null AND `newBody.length == 400` | gameover(`won`); `food` set to `null`; renderer omits food cell | n/a | yes | win overlay with final score 397 (started at 3) |
| Focus lost from document (blur) | `blur` listener | if `playing`, dispatch `pause` (same rationale as `visibilitychange`); no-op otherwise | n/a | yes | pause overlay |

State-transition failures (illegal transitions) are not modelled as errors —
the reducer returns the input state, which is the FR-9 contract.

## Rendering performance (NFR-1, NFR-2)

- Cell DOM is created once at load (400 `<div>`s), never re-created. A tick
  touches at most `snake.length + 3` cells: previous head → body, new head,
  dropped tail → empty, and food (if it moved). O(snake length) per tick,
  ≤ 400 in the pathological win case.
- `renderBoard` is called once per tick after the reducer. It reads
  `state.snake` and `state.food`, computes the diff against a small
  module-scope "last rendered cells" set, and applies `dataset.kind` writes
  in a single batch (all reads first, then all writes) to keep the browser's
  style/layout invalidation to one pass.
- HUD numbers (`snake-score`, `snake-best-score`, `snake-length`) are updated
  by writing `.textContent` only when the value changed.
- On a 2020-era laptop chrome hits sub-millisecond per tick easily; the
  NFR-1 p95 <16ms budget has one order of magnitude of headroom.

## Rollout and rollback

- No feature flag. The page is at a new URL (`/snake.html`); the existing
  cart page at `/` is unchanged. If the snake feature is broken, users of
  the cart demo are unaffected — the rollback is "do not link to
  /snake.html", or `git revert` the merge commit.
- No migration. `npm run migrate:up` remains a stub. If it stops being a
  stub in the future, this feature adds no schema.
- No server-side state, so no deploy ordering constraint. The static file
  ships with the build; there is no dark-launch phase.
- ESM build: `tsc` already compiles `src/**/*.ts` to `dist/`. The build
  script (`npm run build`) copies `public/` to `dist/public/`. The new
  `snake.html` references `../snake/index.js` (relative to `dist/public/`)
  so the same layout works in dev (`tsx watch`) and prod (`node dist/`).

## Testability notes

**Tester owns the coverage matrix.** This section names the seams designed
for testing and flags the FRs whose design changes how they must be tested,
so `docs/test/COVERAGE-snake-game.md` sees them coming.

**Injectable seams (NFR-11):**

- `reducer(state, event, rng)` takes RNG as a parameter. Unit tests pass
  `mulberry32(1)` and get deterministic food placement.
- `initialState({ rng, difficulty })` accepts overrides. Tests construct any
  shape of state directly, then call `reducer` — no scheduler, no clock, no
  DOM.
- The render layer's tick loop uses `setTimeout` (not `requestAnimationFrame`
  and not a `while (true)` with `await`). Playwright's `page.evaluate` can
  reach the module's exports if we set `window.__snake = { reducer, initialState }`
  under a build-time flag — but the design's expectation is that e2e tests
  drive the game through real key presses and assertions on `data-*`, not
  through injected state. See "FR-8" below for the one exception.

**FRs with awkward testability, called out for the tester:**

- **FR-1 traceability trap.** The CI job in `.github/workflows/ci.yml:67`
  checks FR coverage with `grep -rqF "FR-1"`, and `FR-1` is a substring of
  `FR-10..FR-13`. Any test file that mentions FR-13 (or 10, 11, 12) will
  falsely satisfy the FR-1 check. Two mitigations the tester should apply:
  (1) put `FR-1` in a test file that also contains a genuine FR-1 assertion,
  and (2) do not paste "FR-1 through FR-13" as a range comment. A human
  needs to fix the check to `grep -rqE "\bFR-1\b"`; agents cannot edit
  `.github/workflows/**`.
- **FR-4 seed determinism** is unit-testable through the domain layer
  (`reducer` with `mulberry32(1)`). It is **not** exposed through the UI —
  no `?seed=` query param, no cheat menu. The last acceptance criterion
  ("seeded random source ... same seed and same key presses produce
  identical food positions") is a unit test only.
- **FR-8 win condition is not e2e testable through real play.** Reaching 400
  cells on hard (80ms) is ~32 seconds of perfect play; on easy it is ~80s.
  Playwright specs cannot reach it. The seam: expose a
  `window.__snake_test__.setState(partial)` hook, present **only when a
  `data-testenv="true"` attribute is set on `<html>`** (which happens under
  a build env var the CI job sets, not in production). Test injects a
  399-cell snake with food on the last cell, presses the eating direction,
  and asserts the win overlay. See ADR-003 for the alternative-and-consequences
  argument for a test hook vs unit-test-only vs a "cheat" URL param.
- **FR-6 best updates mid-tick** (score==best, eating): unit-test the reducer.
  e2e is redundant.
- **FR-10 difficulty lock reading.** The prototype's `open-fr10-lock` note
  identified two readings; **this DESIGN commits to reading A**: the
  difficulty buttons carry `disabled` while `state.state !== 'menu'`.
  Playwright's `.click()` refuses to click a disabled element, so the
  matching spec pattern is `expect(button).toBeDisabled()`, NOT
  `button.click(); expect(interval).toBeUnchanged()`. The tester should
  write the assertion, not the click. This is why FR-10 gets ADR-002.
- **NFR-2 tick accuracy** is not the tester's job under this design. The
  render layer measures nothing; the reducer has no clock. If the tester
  wants an NFR-2 spec it is a `performance.now()` sampling test in
  `tests/unit/snake/scheduler.test.ts` using fake timers — but the
  reducer/scheduler split means "does it tick" is a code-review question,
  not a runtime one.
- **NFR-10 zero uncaught exceptions.** Playwright's `page.on('pageerror')`
  gate applied once at the top of `snake.spec.ts` covers this without a
  dedicated spec.

**ui_regression_targets** (the list the tester will read literally): every
FR that is user-visible and reachable through the UI. FR-4 (seed
determinism) and FR-8 (win) are unit-only and NOT in this list. See handoff
metadata at the end.

## Open items the prototype flagged, resolved

The prototype handoff listed four open questions. This DESIGN closes them:

1. **`snake-best-score` duplication** → resolved. Single element in the HUD;
   the gameover panel uses `snake-gameover-best`. Called out in the
   data-testid contract section above.
2. **FR-10 lock reading (A vs B)** → **reading A** (buttons `disabled`).
   Rationale in ADR-002. Tester writes `expect(...).toBeDisabled()`.
3. **FR-8 win screen** → domain-level state injector under a test-env flag.
   Rationale in ADR-003. FR-8 is unit-tested end-to-end and e2e-tested
   through the injector; production builds omit the injector.
4. **FR-7 seventh acceptance criterion (ate-then-tail vs FR-4).** The PRD
   text says: *"a snake that has just eaten (tail suppressed) whose next
   head cell is the cell the tail would otherwise have vacated"*. Under
   FR-4 the food cannot spawn under the snake, so the scenario is not
   reachable in one tick — but this DESIGN's reducer preserves the ordering
   distinction anyway, because it is the correct behaviour for the general
   case (a longer snake curling on itself after an earlier eat). The
   prototype's `ate-then-tail` state exercises exactly this shape without
   FR-4 conflicting. **No PRD change requested.** The reducer is written to
   the ordering rule, and the unit tests will assert it directly through
   constructed state; the acceptance criterion is satisfied by construction
   in the reducer, not by a reachable playthrough.
5. **Four testids not in FR-12**: `snake-length` and `snake-state-label`
   promoted (FR-5 / FR-9 reference them in spirit); `snake-gameover-cause`
   and `snake-input-log` dropped. Called out in the data-testid contract
   section.

## Speculative generality — the abstractions this design deliberately does NOT add

Enumerated so a reader in three months can see what was considered and
rejected, not just what exists.

- **No `renderer` interface** that "supports canvas or DOM". ADR-001 picks
  DOM; a second implementation is speculative until a real second use case
  appears. If canvas is ever needed, the swap is one file (`render.ts`) and
  the data-testid contract on the board container is already stable enough
  to support it.
- **No `input` abstraction** beyond a `translateKey(event) -> SnakeEvent | null`
  helper. There is no plan for gamepad or touch (explicit Out of scope), so
  a `Controller` interface would be one implementation and dead weight.
- **No event bus, no reactive framework, no state library.** The reducer +
  render function is 150 lines total. Any of these would be a new
  dependency (NFR-12 forbids them) and would obscure the transition table
  the tests read.
- **No `Config` object.** Board size, start position, tick intervals are
  module-level `const`s. They are typed and referenced from tests; the
  runtime cost of an "extensible config" is imagined-future weight.

## Residual risk

- **NFR-1 / NFR-2 timing budgets are not enforced by CI.** No performance
  test runs on PRs. A regression that slows the render loop below the
  16ms/tick budget on the target hardware will not be caught by the
  pipeline. Accepted: hitting the budget on a 400-cell DOM grid is
  well-established prior art.
- **Tab-throttling behaviour on `document.hidden`.** The design pauses on
  `visibilitychange`, but browsers may fire the event on modal focus loss
  in ways that surprise players. A test would need per-browser variance
  handling and is out of scope for a demo.
- **FR-8 test-env injector is production-code adjacent.** The injector is
  gated by `data-testenv="true"` on `<html>`, set only by a build-time
  env var. If that gate ever leaks (e.g. someone copies the production
  HTML template into the test one without stripping the attribute) the
  hook ships to users. ADR-003 discusses; the mitigation is a lint check,
  not attempted here.
- **NFR-10 uncaught error handling.** The design catches reducer throws in
  the tick callback but not synchronous throws inside render (e.g. a DOM
  API returning null). Accepted; NFR-10 is asserted by
  `page.on('pageerror')` at the spec level and any such bug fails CI.
- **CI traceability grep bug** — pre-existing, cannot be fixed by agents,
  documented in the PRD's Out of band section. Downstream tester and
  reviewer both need to know.

## Handoff summary

- Artifacts: `docs/design/DESIGN-snake-game.md`,
  `docs/adr/ADR-001-snake-game.md`,
  `docs/adr/ADR-002-snake-game.md`,
  `docs/adr/ADR-003-snake-game.md`.
- Migrations: none.
- ui_regression_targets: FR-1, FR-2, FR-3, FR-5, FR-6, FR-7, FR-9, FR-10,
  FR-11, FR-12, FR-13. (FR-4, FR-8 are unit-only per Testability notes.)
- unit_targets: FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-8, FR-9. Reducer +
  collision + food modules must be tested at the unit level regardless of
  their UI coverage.
- residual_risk: enumerated above.
