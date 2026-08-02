# Coverage: snake-game

**Slug:** snake-game | **PRD:** docs/prd/PRD-snake-game.md | **DESIGN:** docs/design/DESIGN-snake-game.md
**Gate:** G2 approved 2026-08-02 by `default` (kanban task `t_db3f0a8e`)

Every FR-id maps to at least one named test below. Levels: `unit` = vitest
against the pure `src/snake/*` modules, no DOM/clock, deterministic via
`mulberry32(1)`; `e2e` = Playwright chromium against `/snake.html`,
`data-testid` selectors only per CLAUDE.md.

Test files (per DESIGN Component map):

```
tests/unit/snake/state.test.ts      FR-1, FR-10 defaults
tests/unit/snake/reducer.test.ts    FR-2, FR-3, FR-5, FR-6, FR-8, FR-9, FR-10, FR-11
tests/unit/snake/collision.test.ts  FR-7
tests/unit/snake/food.test.ts       FR-4, FR-8
tests/e2e/snake.spec.ts             FR-1, FR-2, FR-3, FR-6, FR-7, FR-8, FR-9, FR-10,
                                     FR-11, FR-12, FR-13, NFR-10
```

Note on the FR-1 traceability trap (DESIGN "Testability notes" /
PRD "Out of band"): `grep -rqF "FR-1"` in CI matches inside `FR-10`..`FR-13`
as a substring. This matrix and the specs below deliberately put a genuine,
standalone `FR-1:` test-name assertion in `tests/unit/snake/state.test.ts` and
`tests/e2e/snake.spec.ts` so FR-1 is truly covered independent of the grep bug.
A human still needs to fix the check to `grep -rqE "\bFR-1\b"`; agents cannot
touch `.github/workflows/**`.

## FR-1: Board and initial state

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/state.test.ts | FR-1: initial state places the snake at (8,10)(9,10)(10,10) with head (10,10) facing right |
| unit | tests/unit/snake/state.test.ts | FR-1: initial score is 0 and game state is menu |
| e2e | tests/e2e/snake.spec.ts | FR-1: a fresh load exposes data-cols=20 and data-rows=20 with snake and food already placed |
| e2e | tests/e2e/snake.spec.ts | FR-1: resizing the window leaves data-cols and data-rows unchanged |

## FR-2: Snake movement

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/reducer.test.ts | FR-2: a tick moves the snake head-first and drops the tail, length unchanged |
| unit | tests/unit/snake/reducer.test.ts | FR-2: three ticks with no input advance the head exactly 3 cells, direction unchanged |
| unit | tests/unit/snake/reducer.test.ts | FR-2: a tick in menu, paused, or gameover leaves the snake's cells unchanged |
| e2e | tests/e2e/snake.spec.ts | FR-2: the snake advances every tick while playing with no key presses |

## FR-3: Direction control

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/reducer.test.ts | FR-3: ArrowUp turns a rightward snake upward on the next tick |
| unit | tests/unit/snake/reducer.test.ts | FR-3: w turns a rightward snake upward on the next tick |
| unit | tests/unit/snake/reducer.test.ts | FR-3: ArrowLeft is rejected as a reversal and direction stays right |
| unit | tests/unit/snake/reducer.test.ts | FR-3: only the first of two input events in one tick interval applies |
| unit | tests/unit/snake/reducer.test.ts | FR-3: an unmapped key leaves direction unchanged and the game continues |
| unit | tests/unit/snake/reducer.test.ts | FR-3: input while in menu produces no movement and state stays menu |
| e2e | tests/e2e/snake.spec.ts | FR-3: pressing ArrowUp then ArrowLeft in one tick interval turns the snake up, not left |
| e2e | tests/e2e/snake.spec.ts | FR-3: pressing an unmapped key during play does not change direction |

## FR-4: Food placement

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/food.test.ts | FR-4: exactly one food cell exists after any tick completes |
| unit | tests/unit/snake/food.test.ts | FR-4: placeFood never returns a cell the snake occupies |
| unit | tests/unit/snake/reducer.test.ts | FR-4: eating spawns a new food cell in the same tick, distinct from the eaten cell |
| unit | tests/unit/snake/food.test.ts | FR-4: the same rng seed and same inputs produce identical food positions across two runs |

## FR-5: Eating and growth

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/reducer.test.ts | FR-5: eating grows the snake to length 4 and the tail cell is unchanged |
| unit | tests/unit/snake/reducer.test.ts | FR-5: a tick into an empty cell keeps length at 3 |
| unit | tests/unit/snake/reducer.test.ts | FR-5: the tick after eating with no further food drops the tail normally, length stays 4 |
| unit | tests/unit/snake/reducer.test.ts | FR-5: eating on three consecutive ticks yields length 6 and score 3 above the starting value |
| e2e | tests/e2e/snake.spec.ts | FR-5: snake-length increments by one the tick the snake eats |

## FR-6: Scoring and session best

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/reducer.test.ts | FR-6: a new run starts with score 0 |
| unit | tests/unit/snake/reducer.test.ts | FR-6: eating one food raises the score from 4 to 5 |
| unit | tests/unit/snake/reducer.test.ts | FR-6: a tied session best updates to 6 the same tick the score reaches 6 |
| unit | tests/unit/snake/reducer.test.ts | FR-6: restarting resets score to 0 and preserves the session best |
| e2e | tests/e2e/snake.spec.ts | FR-6: the score display increments live as food is eaten |
| e2e | tests/e2e/snake.spec.ts | FR-6: the game over screen shows the final score and the preserved session best |
| e2e | tests/e2e/snake.spec.ts | FR-6: reloading the page resets the session best to 0 |

## FR-7: Wall and self collision

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/collision.test.ts | FR-7: a head moving right off (19,10) ends the run with score unchanged |
| unit | tests/unit/snake/collision.test.ts | FR-7: a head moving left off (0,10) ends the run |
| unit | tests/unit/snake/collision.test.ts | FR-7: a head moving up off (10,0) ends the run |
| unit | tests/unit/snake/collision.test.ts | FR-7: a head moving down off (10,19) ends the run |
| unit | tests/unit/snake/collision.test.ts | FR-7: a length-5 snake curling into its own third segment ends the run |
| unit | tests/unit/snake/collision.test.ts | FR-7: a length-4 snake moving into the cell its own tail is vacating survives |
| unit | tests/unit/snake/collision.test.ts | FR-7: a snake that just ate moving into the cell its suppressed tail would have vacated dies |
| e2e | tests/e2e/snake.spec.ts | FR-7: hitting a wall ends the run and leaves the snake's final cells rendered on the game over screen |

## FR-8: Board full -- win condition

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/reducer.test.ts | FR-8: a snake occupying all 400 cells ends the eating tick with outcome won and no food cell |
| unit | tests/unit/snake/food.test.ts | FR-8: placeFood returns null when the snake occupies every cell |
| unit | tests/unit/snake/reducer.test.ts | FR-8: a snake at 399 cells eating the last food raises no error and ends with outcome won |
| e2e | tests/e2e/snake.spec.ts | FR-8: winning shows snake-outcome-won, distinguishable from an ordinary loss |

## FR-9: Game state machine

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/reducer.test.ts | FR-9: Enter in menu transitions to playing and the snake begins advancing |
| unit | tests/unit/snake/reducer.test.ts | FR-9: Space in playing transitions to paused and ten ticks later the snake has not moved |
| unit | tests/unit/snake/reducer.test.ts | FR-9: Space in paused transitions back to playing and resumes from the held position |
| unit | tests/unit/snake/reducer.test.ts | FR-9: Enter in playing is ignored, the run is not restarted |
| unit | tests/unit/snake/reducer.test.ts | FR-9: Space in gameover is ignored, state stays gameover |
| unit | tests/unit/snake/reducer.test.ts | FR-9: Enter in gameover transitions to menu with score 0 and the FR-1 starting snake position |
| unit | tests/unit/snake/reducer.test.ts | FR-9: ArrowUp in gameover is ignored, state stays gameover and nothing moves |
| e2e | tests/e2e/snake.spec.ts | FR-9: pressing Enter in menu starts the run |
| e2e | tests/e2e/snake.spec.ts | FR-9: pressing Space during play pauses the run and ten tick intervals later the snake has not moved |
| e2e | tests/e2e/snake.spec.ts | FR-9: clicking Play again from game over returns to the menu |

## FR-10: Difficulty levels

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/state.test.ts | FR-10: normal is the default selected difficulty on a fresh state |
| unit | tests/unit/snake/reducer.test.ts | FR-10: starting on easy snapshots a 200ms tick interval |
| unit | tests/unit/snake/reducer.test.ts | FR-10: starting on hard snapshots an 80ms tick interval |
| unit | tests/unit/snake/reducer.test.ts | FR-10: selectDifficulty while playing is a no-op, tickIntervalMs is unchanged |
| unit | tests/unit/snake/reducer.test.ts | FR-10: difficulty persists across restart from gameover to menu |
| e2e | tests/e2e/snake.spec.ts | FR-10: the menu preselects normal difficulty on a fresh load |
| e2e | tests/e2e/snake.spec.ts | FR-10: the difficulty buttons are disabled once a run starts |
| e2e | tests/e2e/snake.spec.ts | FR-10: a run finished on hard returns to the menu still showing hard selected |

## FR-11: Pause and resume

| Level | Test file | Test name |
|-------|-----------|-----------|
| unit | tests/unit/snake/reducer.test.ts | FR-11: pausing and resuming preserves score, length, direction, and food position |
| unit | tests/unit/snake/reducer.test.ts | FR-11: an input queued during pause is discarded, resume moves in the pre-pause direction |
| e2e | tests/e2e/snake.spec.ts | FR-11: the pause indicator is visible while paused and hidden while playing |
| e2e | tests/e2e/snake.spec.ts | FR-11: resuming continues the same run with the same score and length |

## FR-12: Screens and on-screen controls

| Level | Test file | Test name |
|-------|-----------|-----------|
| e2e | tests/e2e/snake.spec.ts | FR-12: in menu state, snake-menu is visible and snake-gameover and snake-pause are hidden |
| e2e | tests/e2e/snake.spec.ts | FR-12: in playing state, all overlays are hidden and snake-score is visible |
| e2e | tests/e2e/snake.spec.ts | FR-12: in gameover state, snake-gameover is visible showing snake-final-score and snake-best-score |
| e2e | tests/e2e/snake.spec.ts | FR-12: clicking snake-start in menu transitions to playing |
| e2e | tests/e2e/snake.spec.ts | FR-12: clicking snake-restart in gameover transitions to menu |
| e2e | tests/e2e/snake.spec.ts | FR-12: exactly one of snake-menu, snake-pause, snake-gameover is visible, or none while playing |

## FR-13: Input does not scroll or trap the page

| Level | Test file | Test name |
|-------|-----------|-----------|
| e2e | tests/e2e/snake.spec.ts | FR-13: pressing ArrowDown or Space while playing does not scroll the document |
| e2e | tests/e2e/snake.spec.ts | FR-13: pressing Tab while playing moves focus to the next focusable element |
| e2e | tests/e2e/snake.spec.ts | FR-13: Tab in the menu reaches the Start button and the difficulty controls |

## Non-functional requirements

| NFR | Level | Test file | Test name | Notes |
|-----|-------|-----------|-----------|-------|
| NFR-1 | GAP | -- | -- | Tick-to-paint p95 <16ms needs a performance rig (real browser frame timing under load). Per DESIGN "Testability notes", not the tester's job under this design; no CI perf test exists. Accepted risk, documented in DESIGN residual risk. |
| NFR-2 | GAP | -- | -- | Tick interval accuracy (±25% over 100 ticks) requires sampling `performance.now()` against fake/real timers around the render-layer scheduler, which the DESIGN explicitly places outside reducer-level testability ("a code-review question, not a runtime one"). Declared gap; a future `tests/unit/snake/scheduler.test.ts` with fake timers could close it if the scheduler is extracted as a testable unit. |
| NFR-3 | N/A | -- | -- | No concurrency surface (client-side single player). PRD marks N/A. |
| NFR-4 | unit | tests/unit/snake/reducer.test.ts | NFR-4: restart and reload both produce an in-memory-only state with no storage/cookie writes (covered by FR-6's restart/reload assertions; no separate test needed) | Folded into FR-6 coverage above. |
| NFR-5 | N/A | -- | -- | No accounts/authz surface. PRD marks N/A. |
| NFR-6 | N/A | -- | -- | No logging/telemetry surface to test; enforced by lint (`no-console`) not by this suite. |
| NFR-7 | e2e | tests/e2e/snake.spec.ts | NFR-7: every control is reachable and operable by keyboard (covered by FR-13's Tab tests); state changes are announced in text via snake-state-label, not colour alone | Folded into FR-13 Tab-reachability tests plus one assertion on snake-state-label text. |
| NFR-8 | N/A | -- | -- | Playwright chromium is the CI gate per NFR-8; cross-browser (Firefox/Safari) is not automated in this repo and is an accepted manual-check gap. |
| NFR-9 | GAP | -- | -- | No locale/i18n surface exists to assert against; N/A by design (English-only, hardcoded strings). |
| NFR-10 | e2e | tests/e2e/snake.spec.ts | NFR-10: zero uncaught page errors during a full play-through, pause, and game-over sequence | Global `page.on('pageerror')` assertion at the top of the spec file per DESIGN's Testability notes. |
| NFR-11 | unit | tests/unit/snake/reducer.test.ts | NFR-11: the reducer is drivable tick-by-tick with an injected rng and no wall-clock wait (covered structurally -- every reducer test in this matrix calls reducer(state, event, mulberry32(1)) directly) | Structural property of the whole unit suite; not a single isolated test. |
| NFR-12 | unit | tests/unit/snake/state.test.ts | NFR-12: package.json dependencies are unchanged by this feature (static assertion, not a runtime test) | See Gaps -- more honestly a build-time/review check than a vitest case; listed here for traceability completeness. |

## Gaps

| FR/NFR | Why untestable in this suite | Accepted risk |
|--------|-------------------------------|----------------|
| NFR-1 | Tick-to-paint latency (p95 <16ms) needs real frame-timing instrumentation on a target laptop; Playwright/vitest cannot assert paint latency meaningfully in CI. | DESIGN residual risk already accepts this: "no performance test runs on PRs." |
| NFR-2 | Tick interval accuracy (±25% over 100 ticks) belongs to the render-layer scheduler, which DESIGN deliberately keeps untested at the reducer level ("a code-review question, not a runtime one"). | Declared gap in DESIGN Testability notes; would need `tests/unit/snake/scheduler.test.ts` with fake timers as a future addition, not committed here. |
| NFR-8 (partial) | Firefox/Safari desktop are named as supported surfaces but only Chromium runs in this repo's Playwright config. | Manual cross-browser smoke check only; automating a second browser project is a CI infra change outside this task's scope. |
| NFR-9 | No i18n/locale switch exists in the product to exercise; there is nothing to assert. | N/A by design, not a real gap -- listed for completeness since the PRD's NFR table includes it. |

No FR (functional requirement) is a gap. FR-1 through FR-13 are all mapped to
at least one unit or e2e test above.
