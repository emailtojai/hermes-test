# Repository conventions

Demo application for exercising the Hermes SDLC pipeline. A small shopping cart:
pure domain logic, a thin Express API, and a static HTML front end.

Nothing here is precious. Break it, revert it, delete the branch.

---

## Stack

- TypeScript 5.5, Node 20, ES modules (`"type": "module"` — **imports need the `.js` extension**, e.g. `import { addItem } from './cart.js'`)
- Express 4 for the API, vanilla HTML/JS for the UI (no framework, no bundler)
- Vitest for unit tests, Playwright (chromium) for regression UI
- In-memory state only. No database, no migrations. `npm run migrate:up` is a stub.

## Layout

```
src/cart.ts        pure domain logic -- no I/O, fully unit tested
src/server.ts      Express app + in-memory cart state
public/index.html  the entire front end, inline script
tests/unit/        vitest, mirrors src/
tests/e2e/         Playwright specs
scripts/stub.js    no-op migrate/deploy/smoke so deploy.yml runs
docs/prd|design|adr|prototypes/   pipeline artifacts land here
```

## Commands

```bash
npm run dev          # tsx watch, http://localhost:3000
npm test             # vitest
npm run test:e2e     # playwright (starts the server itself)
npm run lint
npm run typecheck
npm run build
```

Run `npm run lint && npm run typecheck && npm test` before every commit.

---

## Code conventions

- Named exports only. No default exports.
- **Relative imports must end in `.js`** — NodeNext module resolution. `./cart` fails at runtime; `./cart.js` works. This is the mistake to expect in this repo.
- No `any`. eslint fails the build on it. Use `unknown` and narrow.
- Money is **integer cents**, never floats. `priceCents`, `totalCents`. Format only at the display boundary via `formatCents`.
- Domain errors throw `CartError` with a machine-readable `code`. The API maps `code` to an HTTP status. Never throw bare strings.
- Cart operations are pure: take a readonly array, return a new one. Never mutate an input.
- No `console.log` in `src/` except the server's startup line.

## Testing conventions

- Test behavior, not implementation. A test that mocks the unit under test proves nothing.
- **Playwright selectors are `data-testid` only** via `page.getByTestId()`. Never CSS classes, never visible text. A text selector passes today and breaks on the next copy change — and a test that fails for the wrong reason teaches the team to ignore red.
- Specs run serially (`workers: 1`) because cart state is shared in memory. Every spec starts with `POST /api/cart/reset` in `beforeEach`.
- Never `waitForTimeout`. Await the assertion — Playwright retries `expect` automatically. A fixed sleep is a race condition with a delay in front of it.
- Every `FR-` id from a PRD must appear in at least one test file. CI enforces this in the `traceability` job.
- Name e2e tests after the requirement: `test('FR-2: exceeding the item limit surfaces an error', ...)`.

## Adding a UI element

Every interactive element needs a `data-testid`. Convention: `<verb>-<SKU>` for
per-product controls (`add-MUG-01`, `remove-MUG-01`), `<noun>` or `<noun>-<noun>`
for singletons (`subtotal`, `cart-error`, `item-count`).

## Commits

Conventional commits, one logical change each. Reference the spec:

```
feat(cart): apply promo code discount

Implements FR-1, FR-3 from docs/prd/PRD-promo-codes.md
Refs docs/design/DESIGN-promo-codes.md
```

---

## Rules for automated agents

Enforced by permission rules and hooks, not by good intentions. Listed here so
you know why an action was blocked.

- **You cannot merge.** `gh pr merge` is denied and branch protection blocks it. Report and stop.
- **You cannot modify `.github/workflows/**`.** An agent that can rewrite its own verification has no verification.
- **You cannot force-push.**
- **You cannot read `.env`, `*.pem`, `*.key`, or `secrets/**`.** Config comes from environment variables already in your process.
- **Do not weaken tests to make them pass.** `.skip`, `.only`, `expect.anything()`, and timeout bumps to hide a race are blocked by a hook and flagged in review. Fix the cause.
- **Stop instead of guessing.** If the spec is ambiguous in a way that changes what gets built, say so and stop. A confident wrong implementation costs more than a blocked task.
- **Stay in scope.** "While I was in there" changes make diffs unreviewable.

## Spec artifacts

Every implementation task has artifacts resolved by slug. Read all of them before
writing code:

- `docs/prd/PRD-<slug>.md` — numbered FRs with acceptance criteria
- `docs/design/DESIGN-<slug>.md` — approach plus the test strategy
- `docs/adr/ADR-<nnn>-<slug>.md` — contested decisions

If the PRD or DESIGN is missing, stop. The task body is a summary; these are the
contract.
