# ADR-001: Render the snake board as a DOM grid, not a `<canvas>`

**Status:** accepted
**Date:** 2026-08-02 | **Slug:** snake-game

## Context

FR-12 requires `data-testid` on every asserted UI element and CLAUDE.md forbids
CSS/text selectors in Playwright. The board is 20×20 = 400 cells. The PRD (Q4)
left canvas-vs-DOM open for the architect. The prototype used a DOM grid but
recorded that the choice was made for mock speed, not for a design reason —
this ADR is the design reason.

The rest of the repo carries no framework, no bundler, and no `<canvas>` usage.
Every existing UI assertion goes through `data-testid` on real DOM nodes.
Vitest + Playwright are the whole test surface.

## Decision

The board is a `<div data-testid="snake-board">` containing 400 child `<div
class="c">` cells laid out with CSS Grid. State is exposed on the board's own
attributes (`data-cols`, `data-rows`, `data-state`, `data-outcome`,
`data-snake`, `data-food`, `data-direction`). Cell appearance changes by
toggling `data-kind` (`empty` | `body` | `head` | `food` | `dead`) — DOM
mutations only, no repaint of a canvas element.

## Alternatives considered

### `<canvas>` with 2D context, DOM-adjacent mirror for tests

What it is: a single `<canvas data-testid="snake-board">` drawn imperatively
each tick, with the game state mirrored onto `data-*` attributes on that
canvas element (or a sibling `<div>`) so Playwright can still assert.

Why it is attractive: canvas is the "correct" choice for real-time games, uses
less DOM, and avoids 400 nodes. Redraws are cheap on any GPU-accelerated
browser. Nothing in the FRs actually needs per-cell DOM.

Why we did not choose it: the tests need per-cell truth. The prototype's
convention of putting `data-snake` and `data-food` on the container satisfies
positional assertions, but *appearance* assertions ("the head is drawn in the
head style") become untestable without pixel-diffing, which this repo does
not do. More importantly, this is a demo repo with no other canvas usage —
introducing canvas here means the next engineer has to learn a rendering
paradigm that exists in exactly one file. The 400-node DOM is 400 nodes, not
40,000; it is nothing on any target browser (NFR-8 chromium/latest FF/Safari).

### Table-based grid (`<table><tr><td>`)

What it is: a semantic table with `<td>` cells.

Why it is attractive: rows/columns are baked in; screen readers have some
notion of "row 3, column 4."

Why we did not choose it: NFR-7 explicitly does not claim screen-reader
support for the game, and the semantic weight of `<table>` for a game grid
would mislead assistive tech more than it helps. CSS Grid on divs is the
idiomatic non-semantic layout.

### SVG grid

What it is: one `<svg>` with 400 `<rect>` elements.

Why it is attractive: crisp at any zoom; per-element hit targets and
`data-testid` still work.

Why we did not choose it: same "no other SVG in the repo" reason as canvas.
And the per-cell test surface is exactly the same as DOM divs, so we would
be trading familiarity for zoom crispness that nobody asked for.

## Consequences

**Good:**
- Every existing test-authoring pattern (Playwright + `getByTestId`) works
  without modification.
- Debugging a bug in production is "open DevTools, inspect the cell, see
  which class it has" — no canvas-drawing state to reconstruct mentally.
- NFR-12 satisfied: no new dependency, no new file type, no new build step.
- The board's `data-*` attribute surface is stable enough that a future
  swap to canvas is a `render.ts` swap without touching the tests.

**Bad:**
- 400 DOM nodes is more than a canvas would use. On the target browsers
  this is far below any performance floor, but it is honestly more.
- Cell borders in DOM are drawn per-cell, which is 800 border edges at the
  browser layer vs. one path in canvas. Again — not measurable here.

**Neutral:**
- Style tweaks (colours, cell size) go through CSS, not code. Fine for a
  demo. Would be a slight negative for a game that needs runtime-tunable
  aesthetics; this one does not.
