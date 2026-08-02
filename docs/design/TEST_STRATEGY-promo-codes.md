# TEST STRATEGY: Promo codes on the cart

**Slug:** promo-codes
**PRD:** docs/prd/PRD-promo-codes.md
**DESIGN:** docs/design/DESIGN-promo-codes.md
**Date:** 2026-08-02

Every PRD `FR-` id is assigned to exactly one test level below. NFR-8 is included because it defines a concrete API contract (malformed bodies → 400, never 500). CI's `traceability` job will fail the build if any `FR-` id is missing from a test file.

## Coverage matrix

| Id     | Level          | File                              | What it verifies |
|--------|----------------|-----------------------------------|------------------|
| FR-1   | ui-regression  | tests/e2e/promo-codes.spec.ts     | `promo-input` and `promo-apply` visible/enabled on empty cart; empty-string submit fires zero network calls (route counter) |
| FR-2   | ui-regression  | tests/e2e/promo-codes.spec.ts     | Apply WELCOME10 on a TEE-02 cart, assert `discount=$2.60` `total=$23.40`; assert case-insensitive input echoes back canonical casing on `promo-active`; add another item and assert discount recomputes |
| FR-2   | unit           | tests/unit/promo.test.ts          | `resolveCode('welcome10')`, `resolveCode('Welcome10')`, `resolveCode('WELCOME10')` all return the same registry entry with canonical `code: 'WELCOME10'` |
| FR-3   | ui-regression  | tests/e2e/promo-codes.spec.ts     | Apply `BOGUS` on empty state → `promo-error` shows the message; apply `BOGUS` after WELCOME10 was applied → `promo-active` still shows WELCOME10, error also shown |
| FR-4   | integration    | tests/unit/server.test.ts         | Supertest: apply WELCOME10, then apply a second registry entry (test-only fixture — see "Test-only registry access" below); assert `promo.code` is the second entry and totals reflect only its percent, not a sum |
| FR-5   | ui-regression  | tests/e2e/promo-codes.spec.ts     | Apply WELCOME10; click `promo-remove`; assert `promo-active` and `promo-remove` hidden, `discount=$0.00`, `total` back to subtotal; verify `promo-remove` is not in the DOM when no code is active |
| FR-6   | integration    | tests/unit/server.test.ts         | Supertest with an expired fixture entry: POST /promo returns **410**, body `{ code: "expired_code", ... }`; with a valid code active, an expired submission returns 410 AND leaves the active code intact (verify with follow-up GET) |
| FR-7   | unit           | tests/unit/cart.test.ts           | `calculateTotals` with subtotal 333c × 10% → `discountCents: 33`, `totalCents: 300`; subtotal 5c × 10% → `discountCents: 1`, `totalCents: 4` (round-half-up boundary); no field ever non-integer |
| FR-8   | ui-regression  | tests/e2e/promo-codes.spec.ts     | Add item, apply code, click `reset-cart`; assert items empty, `promo-active` hidden, `discount=$0.00`, `total=$0.00` |
| NFR-8  | integration    | tests/unit/server.test.ts         | POST /promo with body `{}` → 400 `invalid_request`; body `{ code: 123 }` → 400 `invalid_request`; body `{ code: "   " }` → 400 `invalid_request`. None returns 500. |

## Assignment summary

- **Unit tests** (pure functions in `src/`, vitest):
  - `tests/unit/promo.test.ts` — FR-2 (registry / case-insensitive resolution + trimming + rejection of internal whitespace as unknown).
  - `tests/unit/cart.test.ts` — FR-7 (rounding at boundary subtotals; add two rows to the existing suite).

- **Integration tests** (supertest against the Express app, vitest):
  - `tests/unit/server.test.ts` — FR-4, FR-6, NFR-8. State-transition assertions where the round-trip matters (multi-request replace, error preserving active code, body-shape validation).

- **UI regression** (Playwright, chromium, serial):
  - `tests/e2e/promo-codes.spec.ts` — FR-1, FR-2 (end-to-end), FR-3, FR-5, FR-8. Every UI assertion uses `page.getByTestId(...)`; no CSS selectors, no visible-text selectors (per CLAUDE.md).

## Edge cases with explicit tests

Called out separately so the builder does not treat them as "already covered by the happy path":

- **Whitespace trimming** — `resolveCode('  welcome10  ')` returns the WELCOME10 entry. Internal whitespace (`'wel come10'`) returns `null` (unknown_code path). Unit tests in `promo.test.ts` (PRD Q2 assumption).
- **Case-insensitive canonical echo** — `resolveCode('welcome10').code === 'WELCOME10'`. Unit test in `promo.test.ts` (FR-2).
- **Rounding boundaries** — 333c and 5c cases in `cart.test.ts` (FR-7).
- **Reset clears both cart AND code** — Playwright asserts both in one flow (FR-8, not two separate specs).
- **Failed apply preserves prior code** — one supertest per rejection reason (unknown → FR-3, expired → FR-6). Both must include a follow-up GET to prove state is intact.
- **DELETE /promo when none active** — quick supertest asserting 200 with `promo: null`. Not called out as a numbered FR but the endpoint contract says idempotent; add one row in `server.test.ts`.

## Test-only registry access

FR-4 needs a second valid registry entry, and FR-6 needs an expired entry — v1 ships with neither. The builder chooses one of:

**Option A (preferred):** export a `__setRegistryForTest(entries: PromoCode[]): () => void` from `src/promo.ts` that returns a restore function. Tests replace the registry, run assertions, restore. This keeps production code unaware of the test path.

**Option B:** import the registry constant and use vitest module mocking (`vi.mock('./promo.js', ...)`). Higher friction, more fragile.

Either is acceptable; A is cleaner. This choice belongs to the builder, not the design — recorded here so the FR-4 / FR-6 rows are not "untestable".

## What is NOT tested and why

- **Load / performance (NFR-1: p95 < 50ms).** In-memory registry lookup, no external calls. Meeting the target is trivially inspectable in code review; a benchmark test would be theatre.
- **Accessibility (NFR-5).** Called out in DESIGN — the input has a `<label>`, the error uses `role="alert"`, remove is a `<button>`. No automated a11y test in v1; manual keyboard walkthrough at review time. If a11y regressions become a pattern, revisit.
- **Browser matrix (NFR-6).** Playwright runs against chromium only, matching the repo's existing config. No matrix expansion for this feature.
- **i18n (NFR-7).** English-only, hardcoded copy. Nothing to test.
- **Registry corruption (bogus percent).** DESIGN + ADR-002 explain why we do not defensively validate; testing that a corrupt registry produces a 500 would be testing the absence of defensive code.

## Traceability check

The CI job `traceability` greps `tests/` for each `FR-<n>:` marker and fails if any is missing. The builder must include the id verbatim in each test's `describe`/`test` name, e.g.:

```ts
test('FR-2: applying a valid code discounts the cart', async () => { ... });
test('FR-3: unknown code returns 404 without changing active code', async () => { ... });
```

`ui_regression_targets` for the builder (implement each as a Playwright spec):
**FR-1, FR-2, FR-3, FR-5, FR-8**.
