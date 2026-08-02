# PRD: Promo codes on the cart

**Slug:** promo-codes
**Status:** draft
**Author:** analyst (Hermes)
**Date:** 2026-08-01

## Problem

The cart today shows a `discount` line that is always $0.00 — there is no way for
a customer to enter a promo code, and no way for the business to run a promotion.
Marketing wants to launch a launch-week campaign (`WELCOME10`, 10% off subtotal)
and cannot until the cart accepts a code.

The domain layer (`calculateTotals`) already accepts a `discountPercent`
argument, so the domain shape for a percentage discount exists. What is missing
is a way to name codes, resolve a code to a percentage, apply exactly one at a
time, and surface the result end-to-end.

## Users and jobs to be done

- **Shopper.** Enter a code they received in an email, see the discount applied
  to the total, or see a clear reason it did not apply.
- **Marketing operator (not in v1).** Create and expire codes without a code
  deploy. Out of scope — see below.

## In scope

- A single promo-code input on the cart page.
- Applying exactly one code at a time to the current cart.
- Removing / replacing the applied code.
- Resolving a code against a **hardcoded registry** in the server module (v1 has
  a single entry: `WELCOME10` → 10%).
- Persisting the applied code with the in-memory cart for the life of the
  process (same lifetime as the cart itself).
- Reflecting the discount in `subtotalCents` / `discountCents` / `totalCents`
  and in the cart response body.
- Distinct error codes for `unknown_code` and `expired_code` (see FR-6).

## Out of scope

- **Admin UI or API for creating / editing codes.** The registry lives in
  source; changing it is a code change.
- **Per-user, per-order, or usage-count limits.** Every code is available to
  every session, unlimited times.
- **Stacking multiple codes.** Exactly one code active at a time; applying a
  second replaces the first (FR-4).
- **Fixed-amount codes (`$5 off`).** v1 is percentage-only. Adding a dollar-off
  code later is a schema change to the registry entry.
- **Free-shipping codes, BOGO, category restrictions, minimum-subtotal gates.**
- **Case-sensitive codes.** Codes are compared case-insensitively; `welcome10`
  and `WELCOME10` are the same code.
- **Persistence across server restart.** Cart is in-memory today; the applied
  code follows the same lifetime.
- **Analytics / audit log of applied codes.**
- **Localised code names or localised error copy.**

## Functional requirements

### FR-1: Promo-code input on the cart page

The cart page renders a text input and an Apply button below the totals block.
The input accepts a code string; the button submits it to the server.

**Acceptance criteria**
- Given an empty cart, when the page loads, then the promo-code input and Apply
  button are visible and enabled.
- Given the input is empty (or whitespace only), when the user clicks Apply,
  then no request is sent and the input receives focus. No server round-trip
  for empty input.
- The input has `data-testid="promo-input"`; the button has
  `data-testid="promo-apply"`.

### FR-2: Applying a valid code discounts the cart

When the user submits a code that resolves against the registry, the server
records it as the cart's active code and returns updated totals reflecting the
percentage.

**Acceptance criteria**
- Given a cart with subtotal `$26.00` and no active code, when the user applies
  `WELCOME10`, then the response shows `discountCents: 260` and
  `totalCents: 2340`, and the UI shows `Discount $2.60`, `Total $23.40`.
- Given a valid code was applied, when `GET /api/cart` is called, then the
  response body includes `promo: { code: "WELCOME10", percent: 10 }` and totals
  still reflect the discount; the UI's applied-code chip
  (`data-testid="promo-active"`) shows the code.
- Given a valid code was applied, when any subsequent item is added or removed,
  then the discount is recalculated against the new subtotal without the user
  re-entering the code.
- Code comparison is case-insensitive: `welcome10`, `Welcome10`, and `WELCOME10`
  all resolve to the same registry entry. The response echoes the canonical
  (registry) casing.

### FR-3: Rejecting an unknown code

When the user submits a code that does not exist in the registry, no code is
applied and the UI surfaces the reason.

**Acceptance criteria**
- Given no code is currently applied, when the user applies `BOGUS`, then the
  server returns HTTP 404 with body `{ code: "unknown_code", message: ... }`,
  the UI shows the message in `data-testid="promo-error"`, and totals are
  unchanged.
- Given a valid code `WELCOME10` is currently applied, when the user submits an
  unknown code, then the previously applied code remains active and the error
  is shown. A failed apply never removes the existing code.

### FR-4: Replacing the active code

Only one code may be active at a time. Submitting a second valid code replaces
the first.

**Acceptance criteria**
- Given `WELCOME10` is active, when the user applies another valid code (once
  the registry has a second entry), then the second code becomes active and
  its percentage is used; the first code is no longer reflected in totals.
- The response body's totals reflect exactly one code's discount, never a sum.

### FR-5: Removing the active code

The user can clear the applied code without emptying the cart.

**Acceptance criteria**
- Given a code is active, when the user clicks `data-testid="promo-remove"`,
  then the server clears the active code, the response shows `discountCents: 0`
  and `promo: null`, and the applied-code chip and remove button are hidden.
- Given no code is active, then `data-testid="promo-remove"` is not rendered.

### FR-6: Rejecting an expired code

A code may be marked as expired in the registry. Submitting an expired code
behaves like an unknown code but with a distinguishable error code so the UI
can render a different message.

**Acceptance criteria**
- Given the registry contains an expired code `SUMMER24`, when the user applies
  it, then the server returns HTTP 410 with body
  `{ code: "expired_code", message: "This code has expired" }` and no code is
  applied.
- Given a valid code is currently active, when the user submits an expired
  code, then the active code is unchanged and the expired-code message is
  shown.

Note: v1 ships with no expired entries in the registry; this FR defines the
contract so the registry format supports expiry from day one.

### FR-7: Discount precision follows existing rounding rule

The discount amount is computed in integer cents using the existing
`calculateTotals` rounding rule (half-up to nearest cent via `Math.round`). The
API and UI never handle fractional cents.

**Acceptance criteria**
- Given a cart with subtotal `$3.33` (333 cents) and `WELCOME10` applied, then
  `discountCents` is `33` (33.3 rounded half-up) and `totalCents` is `300`.
- Given a cart with subtotal `$0.05` (5 cents) and `WELCOME10` applied, then
  `discountCents` is `1` (0.5 rounded half-up per `Math.round`) and
  `totalCents` is `4`.
- No response field ever contains a non-integer number.

### FR-8: Reset clears the applied code

The existing `POST /api/cart/reset` endpoint clears cart items and the active
code together.

**Acceptance criteria**
- Given a cart with items and an active code, when `POST /api/cart/reset` is
  called, then the response reflects `items: []`, `discountCents: 0`,
  `promo: null`, and the UI hides the applied-code chip and remove button.

## Non-functional requirements

| id | Category | Requirement | Measurable target |
|----|----------|-------------|-------------------|
| NFR-1 | Performance | Applying a code returns quickly for a cart of ≤ 30 items | p95 < 50ms on the demo host |
| NFR-2 | Data retention | Applied code lives in-process alongside the cart | Cleared on server restart (same as cart today) |
| NFR-3 | Auth / authz | No auth; anyone with access to the demo can apply | N/A (matches current cart) |
| NFR-4 | Audit logging | No audit log of applied codes | N/A in v1 |
| NFR-5 | Accessibility | Promo input, apply button, error, and applied-code chip are keyboard-reachable and announced by screen readers | Input has an associated `<label>`; error uses `role="alert"`; chip's remove is a real `<button>` |
| NFR-6 | Browser support | Same as cart today | Latest Chromium (Playwright runs against chromium) |
| NFR-7 | i18n | English only, hardcoded copy | N/A in v1 |
| NFR-8 | Error budget | Malformed request bodies never 500 | Missing or non-string `code` field returns 400 with `code: "invalid_request"` |

## Open questions

- [ ] **Q1** (blocks FR-3 / FR-6 error copy): what exact wording should the UI
  show for `unknown_code` vs `expired_code`? — `ASSUMED: "That code is not
  valid."` and `"This code has expired."` respectively. Copy is trivially
  changed later.
- [ ] **Q2** (blocks FR-2 whitespace handling): should the server trim
  surrounding whitespace on the submitted code? — `ASSUMED: yes, trim ends;
  reject a code containing internal whitespace as unknown_code.`
- [ ] **Q3** (blocks NFR-1 registry shape): does the registry entry format need
  to distinguish "always valid" from "valid until date X" now, or is a boolean
  `expired` flag enough for v1? — `ASSUMED: boolean flag is enough; FR-6 only
  needs a way to mark a code expired, not scheduled expiry.`

## Out of band

- The current `calculateTotals` already validates `discountPercent` in `[0,100]`
  and throws `CartError('invalid_discount')`. The server layer should never
  send a value outside that range, but if it did the domain would reject it —
  no defensive duplication needed in the API layer.
- The prototype (`docs/prototypes/promo-codes.html`) is a static single-file
  demo with a hardcoded fixture cart; it does not exercise the real API. See
  DESIGN doc for the wire contract.
