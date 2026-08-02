# ADR-002: FR-10 difficulty lock reads as `disabled` buttons, not silently-ignored clicks

**Status:** accepted
**Date:** 2026-08-02 | **Slug:** snake-game

## Context

FR-10 requires that once a run starts, the selected difficulty "cannot be
changed" for the remainder of the run. The wording only requires
`tickIntervalMs` not to change; it does not say the UI must reject the click.
The prototype handoff flagged two readings:

- **A.** The difficulty buttons carry `disabled` during
  `playing`/`paused`/`gameover`. The click is impossible.
- **B.** The buttons look live and the click is silently ignored by the
  reducer.

Both satisfy the letter of FR-10. They differ observably: Playwright's
`page.click()` refuses to click a disabled element, so a spec written for B
will fail under A, and vice versa. The tester needs one answer before writing
the spec.

## Decision

**Reading A.** The three difficulty buttons carry the `disabled` attribute
whenever `state.state !== 'menu'`. On `state === 'menu'` the buttons are
enabled. The reducer accepts `selectDifficulty` only in `menu` and returns
the state unchanged otherwise (belt-and-braces — even if the UI somehow
delivered the event, the reducer would drop it).

The corresponding test pattern is:

```ts
// FR-10: difficulty locked during play
await page.getByTestId('snake-start').click();
await expect(page.getByTestId('snake-difficulty-hard')).toBeDisabled();
```

## Alternatives considered

### Reading B: silently-ignored click on a live-looking button

What it is: buttons stay visually enabled during a run; clicking them fires
`selectDifficulty` events which the reducer drops.

Why it is attractive: no state-driven DOM attribute; the buttons render the
same regardless of state, keeping render simpler; the reducer's "illegal
events are no-ops" guarantee already covers it.

Why we did not choose it: a live-looking button that does nothing is a bug
report waiting to be filed. The player who is losing at hard and clicks
"easy" mid-run and sees no effect will assume the game is broken, not that
the game is enforcing a rule. NFR-7 asks for state changes "announced in
text, not colour alone" — the `disabled` state is a text/behaviour signal
that reading B does not provide.

### Reading C: hide the difficulty control entirely during play

What it is: the whole `snake-difficulty` group has `hidden` set when
`state.state !== 'menu'`.

Why it is attractive: unambiguous; the control is not present, so it cannot
be clicked or misread.

Why we did not choose it: the FR-10 last acceptance criterion asserts the
difficulty "persists across restarts within the session", which means the
player wants to see which difficulty is selected on the gameover screen
before restarting. Hiding the group removes that affordance. Disabled
buttons still show `aria-pressed` on the active one, which is the correct
visual for "this is the current selection, and you cannot change it right
now."

## Consequences

**Good:**
- The Playwright test is one assertion (`toBeDisabled`), not a
  click-then-check-nothing-happened pattern that is inherently flaky.
- Player intent is clear from the button state.
- Accessibility: screen readers announce "button, disabled", which
  correctly communicates the state.

**Bad:**
- The render layer has to update `button.disabled` on every state
  transition into or out of `menu`. Trivial in practice; a `data-locked`
  toggle on the `snake-difficulty` container plus CSS
  `[data-locked="true"] button { ... }` handles the visual and the
  attribute in one write.

**Neutral:**
- The reducer's `selectDifficulty`-in-non-menu no-op is now defence in
  depth. It stays because the reducer is meant to be total, but it will
  never fire under this UI.
