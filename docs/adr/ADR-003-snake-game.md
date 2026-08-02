# ADR-003: FR-8 win screen is e2e-testable via a test-env state injector

**Status:** accepted
**Date:** 2026-08-02 | **Slug:** snake-game

## Context

FR-8 requires that filling every cell of the board ends the run with a
distinct "won" outcome that the tests can assert on. The prototype flagged
that reaching 400 cells through real play takes 30-80 seconds of perfect
input at the fastest difficulty, and no Playwright spec can drive that. The
options: unit-test only, cheat URL param, or a domain-level state injector.

FR-8 has three acceptance criteria; two of them ("outcome is `won`", "no food
cell exists") are pure domain assertions that a unit test on the reducer
covers completely. The third ("end screen ... distinguishable ... by a
`data-testid` the tests can assert on") is a UI assertion. If it is
untestable through the UI, either FR-8's third criterion is written wrong or
the design needs a seam.

The PRD is approved and the tester cannot ship coverage that skips an FR
acceptance criterion. The seam is a design decision, and it is contested:
production code should not carry test hooks.

## Decision

`src/snake/index.ts` exports a `__setStateForTest__(partial: Partial<SnakeState>)`
function that the render layer's boot code installs on
`window.__snake_test__` **only if `document.documentElement` has
`data-testenv="true"`**. The attribute is set by an env-guarded snippet at the
top of `snake.html`:

```html
<script>
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
    document.documentElement.setAttribute('data-testenv', 'true');
  }
</script>
```

(Deliberately not read from any injected build variable — the guard is
purely "are we on localhost". This keeps the production surface identical
to the test surface in every other way, so a test that passes locally does
not pass because it was in a special build.)

The e2e spec for FR-8 uses:

```ts
await page.evaluate(() => window.__snake_test__.setStateForTest({
  snake: /* 399 cells */, food: /* the last cell */, score: 396,
}));
await page.keyboard.press('ArrowRight'); // eat the last food
await expect(page.getByTestId('snake-outcome-won')).toBeVisible();
```

## Alternatives considered

### Unit test only; FR-8 has no e2e spec

What it is: cover FR-8 entirely in `tests/unit/snake/reducer.test.ts`,
mark it as unit-only in the coverage matrix, and rely on visual code review
to confirm the `snake-outcome-won` element is rendered correctly.

Why it is attractive: no test hook in production code; no localhost gate to
maintain; smallest possible surface area.

Why we did not choose it: FR-8's third acceptance criterion specifically
names a `data-testid`. It is the tester's job to assert on it. Skipping the
e2e spec means the win screen ships unverified end-to-end, and the traceability
job cannot tell that the "test" for FR-8 is really only asserting reducer
behaviour. Two future bugs — an unrendered outcome element, a CSS
`display:none` on the win pane — would ship with green tests.

### Cheat URL parameter (`?win=1`)

What it is: on load, if `?win=1` is present, `initialState()` returns a
399-cell snake.

Why it is attractive: no `window.*` global, no localhost gate; the injection
point is a URL and the game code parses one query param.

Why we did not choose it: the "cheat" query param ships to real users and
is discoverable. A demo repo should not have a "type this to win" URL —
the demo is meant to demonstrate the pipeline, and a cheat code is
exactly the kind of pipeline-defeating extra that a reviewer would ask to
remove. The localhost gate on the injector keeps the surface off the
public artifact.

### Fast-mode difficulty (`?fast=1` for 5ms ticks)

What it is: an unlisted fourth difficulty that ticks fast enough for
Playwright to reach 400 cells.

Why it is attractive: no injector; the test drives the game the way a player
would.

Why we did not choose it: a spec that plays 400 perfect moves is by
definition a scripted move sequence, not a "test the UI" spec — it is a
30-second unit test wearing a Playwright hat, and it will be flaky on any
CI machine that misses a tick. The state injector runs in one tick.

## Consequences

**Good:**
- FR-8's UI acceptance criterion is honestly testable end-to-end. The
  win screen ships verified.
- The injector is one export and one gated boot-time hook; total added
  surface is under 20 lines.
- The reducer stays pure. `__setStateForTest__` mutates a module-scope
  variable in `index.ts`'s boot glue, not inside the reducer itself.

**Bad:**
- Production code path contains an "if testenv, install hook" branch.
  Even gated, this is a test artefact in shipping code, and it will confuse
  a future reader who does not know the FR-8 story. Mitigation: the ADR
  itself, plus a comment at the injector's install site that points here.
- The localhost gate is not lint-enforced. Someone could remove it and no
  test would fail. Accepted; this is a demo repo and the mitigation cost
  exceeds the risk.

**Neutral:**
- FR-8 is now covered by both a unit test (the reducer path) and an e2e
  test (the render + boot path). Slight redundancy, but each catches a
  different class of regression.
