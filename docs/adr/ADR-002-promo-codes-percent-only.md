# ADR-002: Promo codes are percent-only in v1

**Status:** accepted
**Date:** 2026-08-02
**Slug:** promo-codes

## Context

The domain function `calculateTotals(cart, discountPercent)` in `src/cart.ts` already accepts a percentage and does the arithmetic in integer cents with `Math.round`. The PRD asks for a launch-week code `WELCOME10` — 10% off subtotal — and explicitly lists fixed-amount codes ("$5 off") as out of scope.

We could still design the `PromoCode` type as a discriminated union today, anticipating dollar-off codes later:

```ts
type PromoCode =
  | { code: string; kind: 'percent'; percent: number; expired: boolean }
  | { code: string; kind: 'amount';  amountCents: number; expired: boolean };
```

Or we can ship the simpler percent-only shape and refactor if and when the dollar-off feature actually arrives.

## Decision

`PromoCode` is percent-only in v1:

```ts
interface PromoCode {
  readonly code: string;
  readonly percent: number;
  readonly expired: boolean;
}
```

No `kind` discriminant. `calculateTotals` is called with `activeCode?.percent ?? 0`.

We also do **not** defensively re-validate the percent range at the server boundary. `calculateTotals` already throws `CartError('invalid_discount')` for values outside `[0, 100]`; the registry is a source constant reviewed at commit time; duplicating the check produces two places that must agree.

## Alternatives considered

### Ship the discriminated union now

Attractive because the second use case is easy to name — a $5-off code is exactly the kind of thing marketing asks for after WELCOME10 works. The refactor cost when it lands would be non-zero: every consumer of `PromoCode` gains a `switch(kind)`, the API envelope grows a `kind` field, and existing tests need updating.

Rejected because:
- The DESIGN skill's guidance is explicit: name the concrete second use case that justifies the abstraction. We can, but the PRD's out-of-scope list actively says "not this quarter". Speculative abstraction we may not exercise for months.
- The discount math for a dollar-off code is a different function, not a different parameter — `calculateTotals` today rounds a percentage. Adding a fixed-amount branch means either extending `calculateTotals` or adding a sibling function; either way the discriminated union alone doesn't buy us the implementation.
- The refactor when it lands is mechanical (search-replace + one `switch`), touches < 5 files, and the compiler will pull us through every call site. This is exactly the kind of change TypeScript makes cheap.

### Defensively validate `percent` in the /api/cart/promo handler

Attractive because "belt and suspenders" — reject a bad registry entry before it reaches the domain. Rejected because:
- Two checks that must agree. Someone will forget to update one when the range changes and we'll have a bug that only fires in the branch where the checks disagree.
- The domain function's error (`CartError('invalid_discount')`) is already the right shape. If a registry entry is corrupt, a 500 with that code in the logs is a clear signal — this is a bug, not a user error.
- The registry is a source constant with a test file. Code review + `resolveCode` unit tests are the correct place to catch bad entries.

## Consequences

**Good:**
- Simplest possible shape. `PromoCode` is three fields, `resolveCode` is a one-liner, no discriminant to switch on.
- Registry authors cannot invent a new kind of code without an explicit type change — the compiler enforces v1's scope.
- No duplication of the percent-range check.

**Bad:**
- A future dollar-off code is a real (though small) refactor across `promo.ts`, `server.ts`, the API envelope, and tests.
- A corrupt registry entry (`percent: 250`) crashes with a 500 on the first apply attempt rather than a clean 4xx or a boot-time error. Acceptable for a demo; a real product might want boot-time validation of the registry.
- The API response's `promo` object exposes `percent` but not "kind" — if we later ship dollar-off codes, existing clients that hard-code `percent` will break unless we keep the field and add a new one.

**Neutral:**
- The `expired` flag stays a boolean and does not encode "valid until date X" (PRD Q3 assumption). A real product would want a timestamp. Called out in DESIGN residual risk.
