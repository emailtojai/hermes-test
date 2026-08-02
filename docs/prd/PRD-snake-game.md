# PRD: Snake Game

**Slug:** snake-game
**Status:** approved
**Author:** product-manager (Hermes)
**Date:** 2026-08-02
**Approved:** 2026-08-02 by `default` (G1a gate, kanban task `t_48cda4e3`). The
`ASSUMED` answers to Q1, Q2, Q3 and Q5 were ratified as written and are now binding
requirements. Q4 remains open by design — it is the architect's call, not a scope gap.

## Problem

The demo repo has one interactive surface: a shopping cart with three products and
five buttons. Every pipeline run exercises the same shapes — a POST that mutates
in-memory state, a total that re-renders. Nothing in it has a clock, so nothing in
it has a race; nothing in it has a state machine, so no run has ever had to reason
about an illegal transition. The pipeline's weak spots stay invisible because the
demo never touches them.

A snake game is the smallest feature that fixes that. It needs a tick loop, a
four-state machine, input that must be rejected as often as it is accepted, and
collision rules with real edge cases (the tail vacating a cell on the same tick the
head enters it). It is still pure domain logic behind a thin render layer, so it
fits this repo's conventions rather than fighting them.

## Users and jobs to be done

- **Pipeline operator** — wants a feature whose requirements are non-trivial enough
  that a dropped FR shows up in the traceability job instead of hiding in prose.
- **Downstream agents (architect, tester, engineer, reviewer)** — want acceptance
  criteria that name observable outcomes they can assert against without inventing
  a contract of their own.
- **A person clicking the demo** — wants to press an arrow key, watch a snake move,
  die when it deserves to, and see a score worth beating.

## In scope

- Single-player snake on a fixed grid, served by the existing static front end at
  `/snake.html`, reachable from the demo without a build step.
- Pure domain logic for movement, growth, and collision in `src/`, unit tested with
  vitest, consumed by a thin render layer — same split as `src/cart.ts` today.
- Four game states: `menu`, `playing`, `paused`, `gameover`, with every legal
  transition enumerated in FR-9.
- Keyboard controls: arrow keys and WASD to steer, Space to pause/resume, Enter to
  start and to restart.
- Three difficulty levels chosen before a run starts, differing only in tick
  interval.
- Live score during play plus a session-best score.
- Client-side state only. The browser tab owns the run.

## Out of scope

The adjacent things people will assume are included. They are not.

- **Server-side game state.** No `/api/snake` routes, no server tick. The cart's
  in-memory state pattern does not extend to a 120ms loop, and adding it would make
  the Playwright specs order-dependent for no gain.
- **Persistence of any kind.** The best score lives in memory for the tab's
  lifetime. No `localStorage`, no database, no leaderboard. Reload resets it (Q2).
- **Multiplayer, spectating, replays, sharing.**
- **Obstacles, interior walls, portals, power-ups, bonus or timed food.** One snake,
  one food item, four walls.
- **Wrap-around movement.** Hitting a wall ends the run (FR-7). A wrap mode is a
  different game and doubles the collision matrix.
- **Touch, swipe, gamepad, or on-screen D-pad.** Keyboard only — which makes the
  game unplayable on phones. Accepted for a demo (NFR-8).
- **Sound, music, haptics.**
- **Any change to the cart feature.** The snake page is purely additive.
- **Difficulty affecting anything but tick interval** — no growth-rate scaling, no
  shrinking board, no speed-up as the snake grows.
- **Scores expressed in cents or currency.** Score is a plain integer; the repo's
  integer-cents money rule does not apply here.

## Functional requirements

### FR-1: Board and initial state

The game is played on a fixed grid of 20 columns by 20 rows, origin `(0,0)` at the
top-left, `x` increasing right and `y` increasing down. The board is visible before
a run starts with the snake and food already placed, so the player sees what they
are about to control instead of an empty frame. The snake starts 3 cells long, laid
out horizontally at the vertical centre, head at `(10,10)`, facing right. The grid
never resizes during a run.

**Acceptance criteria**

- Given a fresh load of `/snake.html`, when the page has loaded, then the board
  element exposes `data-cols="20"` and `data-rows="20"`.
- Given a fresh load, when the page has loaded, then the snake occupies exactly
  `(8,10) (9,10) (10,10)` with head `(10,10)` and direction `right`.
- Given a fresh load, when the page has loaded, then the score reads `0` and the
  board's state is `menu`.
- Given any state, when the browser window is resized, then `data-cols` and
  `data-rows` are unchanged.

### FR-2: Snake movement

While the game is `playing` the snake advances one cell in its current direction on
every tick with no input from the player. Movement is head-first: a new head cell
is added in the direction of travel and the tail cell is dropped, so movement alone
never changes length. The snake never stops while playing.

**Acceptance criteria**

- Given a snake at `(8,10) (9,10) (10,10)` facing right, when one tick elapses,
  then the snake occupies `(9,10) (10,10) (11,10)` and its length is still 3.
- Given a `playing` game and no key presses, when three ticks elapse, then the head
  has advanced exactly 3 cells and the direction is unchanged.
- Given state `menu`, `paused`, or `gameover`, when ten tick intervals elapse, then
  the snake's cells are unchanged.

### FR-3: Direction control

The player steers with the arrow keys or WASD. A direction change takes effect on
the next tick, never mid-tick, so the rendered snake is only ever in a position the
domain logic produced. A reversal onto the neck — exactly opposite the current
direction — is rejected and leaves direction unchanged, because accepting it would
kill the snake on its own second segment through no mistake the player could see.
At most one change applies per tick; later presses in the same tick are discarded,
not queued.

**Acceptance criteria**

- Given a `playing` snake facing right, when the player presses ArrowUp and one
  tick elapses, then the head has moved one cell up.
- Given a `playing` snake facing right, when the player presses `w` and one tick
  elapses, then the head has moved one cell up.
- Given a `playing` snake facing right, when the player presses ArrowLeft, then the
  direction is still `right` and the next tick moves the head one cell right.
- Given a `playing` snake facing right, when the player presses ArrowUp then
  ArrowLeft inside one tick interval, then the next tick moves the head one cell up
  and the direction after that tick is `up`.
- Given a `playing` snake, when the player presses an unmapped key such as `q`,
  then direction is unchanged and the game continues.
- Given state `menu`, when the player presses ArrowUp, then no movement occurs and
  the state is still `menu`.

### FR-4: Food placement

Exactly one food item exists on the board at all times during a run. When food is
eaten, a new item appears immediately, in the same tick, on a uniformly random cell
chosen from the cells the snake does not occupy — so food can never spawn under the
snake, which would be uneatable or eaten by accident on the following tick.

**Acceptance criteria**

- Given a `playing` game, when any tick completes, then exactly one food cell exists
  on the board.
- Given the snake occupies a known set of cells, when food is placed, then the food
  cell is not a member of that set.
- Given the snake has just eaten, when the same tick completes, then a new food cell
  exists at a position distinct from the eaten one, unless the board is full
  (FR-8).
- Given a seeded random source, when a run is replayed with the same seed and the
  same key presses, then the food positions are identical. (Enables deterministic
  tests; the seed is not player-facing.)

### FR-5: Eating and growth

When the snake's new head cell after a tick is the food cell, the snake eats: it
grows by one cell and the score increases (FR-6). Growth is observable as the tail
staying put while the head advances — the snake gets one cell longer in place, it
does not jump forward or shift. Food is consumed by the head
only; a body segment passing over food does nothing, which cannot happen given
FR-4's placement rule but is stated so the implementation does not add a check that
changes behaviour.

**Acceptance criteria**

- Given a snake of length 3 whose next head cell is the food cell, when that tick
  elapses, then the snake's length is 4 and its tail cell is unchanged.
- Given a snake of length 3 whose next head cell is empty, when that tick elapses,
  then the snake's length is still 3.
- Given a snake that has just eaten, when the next tick elapses without further
  food, then the tail drops normally and the length stays 4.
- Given a snake that eats on three consecutive ticks, when those ticks elapse, then
  the length is 6 and the score is 3 units above its starting value.

### FR-6: Scoring and session best

Score starts at 0 for every run and increases by 1 for each food eaten. The score is
visible during play and on the game over screen. A session-best score is displayed
alongside it and updates the moment the current score exceeds it — not at game over
— so a player who beats the record sees it happen. The best score survives restarts
within the tab and resets on reload (Q2).

**Acceptance criteria**

- Given a new run, when the run starts, then the score displays `0`.
- Given a score of 4, when the snake eats one food, then the score displays `5`.
- Given a session best of 5 and a current score of 5, when the snake eats one food,
  then both the score and the session best display `6`.
- Given a session best of 9, when a new run starts, then the score displays `0` and
  the session best still displays `9`.
- Given a session best of 9 and a run that ends at 4, when the game over screen
  appears, then it shows score `4` and best `9`.
- Given any state, when the page is reloaded, then the session best displays `0`.

### FR-7: Wall and self collision

A run ends when the snake's next head cell would be outside the grid, or would be a
cell the snake still occupies after this tick's tail movement. The ordering matters:
the tail vacates its cell before the head is tested, so a snake moving into the cell
its own tail is leaving survives. A snake of length 3 or more can collide with
itself; a shorter one cannot. On collision the state becomes `gameover`, the tick
loop stops, and the snake is left rendered in its final position rather than cleared,
so the player can see what killed them.

**Acceptance criteria**

- Given a snake whose head is at `(19,10)` facing right, when one tick elapses, then
  the state is `gameover` and the score is unchanged.
- Given a snake whose head is at `(0,10)` facing left, when one tick elapses, then
  the state is `gameover`.
- Given a snake whose head is at `(10,0)` facing up, when one tick elapses, then the
  state is `gameover`.
- Given a snake whose head is at `(10,19)` facing down, when one tick elapses, then
  the state is `gameover`.
- Given a snake of length 5 curled so that its next head cell is its own third
  segment, when one tick elapses, then the state is `gameover`.
- Given a snake of length 4 whose next head cell is the cell its tail vacates on
  this tick, when one tick elapses, then the state is still `playing` and the snake
  is intact.
- Given a snake that has just eaten (tail suppressed) whose next head cell is the
  cell the tail would otherwise have vacated, when one tick elapses, then the state
  is `gameover`.
- Given state `gameover`, when the game over screen is shown, then the snake's final
  cells are still rendered on the board.

### FR-8: Board full — win condition

If the snake grows to occupy every cell on the board there is nowhere to place food
and nowhere to move. The run ends in a distinct terminal outcome labelled as a win,
not a crash and not an ordinary game over, so the maximum score is a reachable
result rather than an exception.

**Acceptance criteria**

- Given a snake occupying all 400 cells, when the eating tick completes, then the
  state is `gameover` with outcome `won` and no food cell exists.
- Given outcome `won`, when the end screen renders, then it is distinguishable from
  an ordinary loss by a `data-testid` the tests can assert on.
- Given a snake occupying 399 cells with food on the last one, when the snake eats,
  then no error is raised and the outcome is `won`.

### FR-9: Game state machine

The game has exactly four states and no others: `menu`, `playing`, `paused`,
`gameover`. Only the transitions in this table are legal; any other input is ignored
and leaves the state untouched. The board exposes its current state so the UI and the
tests read the same source of truth.

| From | Input | To |
|------|-------|-----|
| `menu` | Enter, or click Start | `playing` |
| `menu` | difficulty selection | `menu` (selection recorded) |
| `playing` | Space | `paused` |
| `playing` | wall or self collision | `gameover` (outcome `lost`) |
| `playing` | board full | `gameover` (outcome `won`) |
| `paused` | Space, or click Resume | `playing` |
| `paused` | Enter | `playing` (same run, resumed — not a restart) |
| `gameover` | Enter, or click Play again | `menu` |

Restarting from `gameover` returns to `menu` rather than straight into a run, so the
player can change difficulty between attempts without reloading.

**Acceptance criteria**

- Given state `menu`, when the player presses Enter, then the state is `playing` and
  the snake begins advancing.
- Given state `playing`, when the player presses Space, then the state is `paused`
  and ten tick intervals later the snake has not moved.
- Given state `paused`, when the player presses Space, then the state is `playing`
  and the snake resumes from the position it held while paused.
- Given state `playing`, when the player presses Enter, then the state is still
  `playing` and the run is not restarted.
- Given state `gameover`, when the player presses Space, then the state is still
  `gameover`.
- Given state `gameover`, when the player presses Enter, then the state is `menu`,
  the score displays `0`, and the snake is back at its FR-1 starting position.
- Given state `gameover`, when the player presses ArrowUp, then the state is still
  `gameover` and nothing moves.

### FR-10: Difficulty levels

Three difficulty levels are selectable in the `menu` state: easy (tick every 200ms),
normal (120ms), hard (80ms). Normal is preselected on load. Difficulty affects the
tick interval and nothing else. The selected level cannot be changed once a run
starts — a mid-run change would let the player dodge a collision by slowing time —
and it persists across restarts within the session.

**Acceptance criteria**

- Given a fresh load, when the menu renders, then `normal` is the selected
  difficulty.
- Given the menu with `easy` selected, when the run starts, then the snake advances
  one cell per 200ms ±30ms.
- Given the menu with `hard` selected, when the run starts, then the snake advances
  one cell per 80ms ±30ms.
- Given a `playing` run started on `normal`, when the player activates the `hard`
  control, then the tick interval is unchanged for the remainder of the run.
- Given a run played on `hard` that ends, when the player returns to `menu`, then
  `hard` is still the selected difficulty.

### FR-11: Pause and resume

Pausing freezes the run: no ticks, no movement, no score change, and queued input is
discarded so the snake does not lurch on resume. A pause indicator is visible while
paused. Resuming continues the same run with the same score, length, direction, and
food position.

**Acceptance criteria**

- Given a `playing` run at score 3 with a snake of length 6, when the player pauses
  and resumes, then score is 3, length is 6, direction is unchanged, and the food is
  in the same cell.
- Given a `paused` run, when the player presses ArrowUp then resumes, then the first
  tick after resume moves the head in the pre-pause direction.
- Given a `paused` run, when the pause indicator is queried, then it is visible.
- Given a `playing` run, when the pause indicator is queried, then it is hidden.

### FR-12: Screens and on-screen controls

Each state renders its own screen over the board: a menu with a Start button and the
difficulty selector, the playing HUD with score and best, a pause overlay, and a game
over screen with final score, best, outcome (won or lost), and a Play again button.
Every interactive element and every asserted value carries a `data-testid` per
CLAUDE.md, so specs never select on copy. Exactly one screen is visible at a time.

**Acceptance criteria**

- Given state `menu`, when the page renders, then `snake-menu` is visible and
  `snake-gameover` and `snake-pause` are hidden.
- Given state `playing`, when the page renders, then `snake-menu`, `snake-pause`, and
  `snake-gameover` are all hidden and `snake-score` is visible.
- Given state `gameover`, when the page renders, then `snake-gameover` is visible and
  shows `snake-final-score` and `snake-best-score`.
- Given state `menu`, when the player clicks `snake-start`, then the state is
  `playing`.
- Given state `gameover`, when the player clicks `snake-restart`, then the state is
  `menu`.
- Given any state, when the screens are queried, then exactly one of `snake-menu`,
  `snake-pause`, `snake-gameover` is visible, or none of them when `playing`.

### FR-13: Input does not scroll or trap the page

Arrow keys and Space scroll a page by default. While the game is `playing` or
`paused`, those keys are consumed by the game and do not scroll the document. Keys
the game does not use are never intercepted, so Tab still moves focus and browser
shortcuts still work.

**Acceptance criteria**

- Given a `playing` game on a page tall enough to scroll, when the player presses
  ArrowDown or Space, then the document scroll position is unchanged.
- Given a `playing` game, when the player presses Tab, then focus moves to the next
  focusable element.
- Given state `menu`, when the player presses Tab repeatedly, then the Start button
  and the difficulty controls are reachable by keyboard.

## Non-functional requirements

| id | Category | Requirement | Measurable target |
|----|----------|-------------|-------------------|
| NFR-1 | Performance | Tick-to-paint latency: a tick's state change must be on screen before the next tick | p95 < 16ms per rendered frame on a 2020-era laptop; no dropped ticks over a 60s run |
| NFR-2 | Performance | Tick interval accuracy — the game must not drift audibly slower than its difficulty | measured mean interval within ±25% of nominal over 100 ticks |
| NFR-3 | Load | Concurrency | N/A — client-side single player, no server state, no shared resource |
| NFR-4 | Data retention | Game state and best score | in-memory for the tab's lifetime only; nothing written to disk, cookies, or storage |
| NFR-5 | Authz | Access control | N/A — no accounts, no per-user data, page is public like the rest of the demo |
| NFR-6 | Audit logging | Event logging | N/A — no `console.log` in `src/` per CLAUDE.md; no telemetry, no analytics |
| NFR-7 | Accessibility | Keyboard operability and non-colour signalling | every control reachable and operable by keyboard; state changes announced in text, not colour alone; food and snake distinguishable in greyscale. **Not** WCAG 2.1 AA overall — a grid game is not screen-reader playable and we are not claiming otherwise |
| NFR-8 | Browser/device support | Target surface | latest Chrome (Playwright chromium is the gate) + current Firefox/Safari desktop. Mobile explicitly unsupported — keyboard-only controls, no touch (see Out of scope) |
| NFR-9 | i18n | Localisation | N/A — English only, hardcoded strings, no locale switch. Numbers rendered with `toString()`, no locale formatting |
| NFR-10 | Error budget | Uncaught exceptions during play | zero uncaught errors in the console across the full e2e suite; a thrown error must never leave the board in a state with no legal input |
| NFR-11 | Testability | Determinism | the domain layer must be drivable tick-by-tick from tests with an injectable random source and no reliance on wall-clock sleeps (CLAUDE.md forbids `waitForTimeout`) |
| NFR-12 | Bundle | No new runtime dependencies | `package.json` `dependencies` unchanged; vanilla JS/HTML per repo convention |

## Open questions

Q1, Q2, Q3 and Q5 were closed at the G1a gate on 2026-08-02: the reviewer approved
the PRD with the `ASSUMED` answers intact, so each assumption below is now a
**RATIFIED** decision and binds FR-1, FR-6, FR-9 and FR-10 respectively. Downstream
agents should treat them as requirements, not as latitude. Q4 is genuinely still open
and belongs to DESIGN.

- [x] **Q1** (blocked FR-1) — **RATIFIED: 20×20 cells.** Is 20×20 the right board,
      or should it match a canvas pixel size the designer prefers? Small enough to
      fill in a demo, large enough that self-collision is reachable.
- [x] **Q2** (blocked FR-6) — **RATIFIED: no persistence — in-memory for the tab
      only.** Should the best score survive a reload via `localStorage`? It should
      not: persistence makes the serial e2e specs order-dependent unless they clear
      storage, and CLAUDE.md's specs already share in-memory state. No `localStorage`
      in the implementation.
- [x] **Q3** (blocked FR-9) — **RATIFIED: `gameover` + Enter returns to `menu`.**
      Not an immediate restart. Going via the menu is one extra keystroke and buys the
      player a difficulty change between attempts; the FR-9 transition table already
      encodes this.
- [ ] **Q4** (blocks FR-12) — **STILL OPEN, for the architect.** Canvas or DOM grid
      for rendering? **Deliberately not assumed.** This is a design decision; the acceptance criteria are written
      against `data-testid` and `data-cols`/`data-rows`, both of which either approach
      can satisfy. Architect decides in DESIGN-snake-game.
- [x] **Q5** (blocked FR-10) — **RATIFIED: three fixed levels only** (200 / 120 /
      80 ms per FR-10), no speed-up-as-you-grow. Progressive speed would change the
      collision test matrix materially and stays in Out of scope.

## Out of band

- The traceability CI job (`.github/workflows/ci.yml:67`) greps `FR-<n>` ids out of
  changed PRDs and requires each to appear somewhere under `tests/`. `FR-1` is a
  substring of `FR-10` through `FR-13`, so a bare `grep -F "FR-1"` passes on an
  `FR-13` test. The job uses `\bFR-[0-9]+\b` for extraction but plain `grep -rqF` for
  the check — so FR-1 can be reported covered when only FR-10 has a test. This PRD is
  the first in the repo to cross ten FRs and therefore the first to expose it. Not
  this feature's problem, and agents cannot edit `.github/workflows/**` anyway, but
  someone should fix the check to `grep -rqE "\bFR-1\b"`.
- `src/server.ts:75`'s `isMain` check compares `import.meta.url` against
  `basename(process.argv[1])`. Adding a second entry point later (e.g. a `snake.ts`
  script) would make that check ambiguous. Not needed for this feature, which adds no
  server code.
- The cart's `formatCents` / integer-cents convention does not apply to score. Worth
  the architect stating that explicitly in DESIGN so nobody helpfully converts the
  score to cents.
