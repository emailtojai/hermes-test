# ADR-001: Promo-code registry as an in-source constant

**Status:** accepted
**Date:** 2026-08-02
**Slug:** promo-codes

## Context

The PRD's registry needs to (a) map a code string to a percentage, (b) mark a code as expired, and (c) be case-insensitive. It also explicitly says there is no admin UI in v1 — changing a code is a code change.

There are three natural places to keep that mapping: an in-source constant array, a JSON file on disk loaded at boot, or a database table. The database option is the "obvious right answer" for a real product; this is a demo whose cart itself lives in memory.

## Decision

The registry is an in-source constant in `src/promo.ts`:

```ts
const REGISTRY: readonly PromoCode[] = [
  { code: 'WELCOME10', percent: 10, expired: false },
];
```

Codes are added by editing that array and shipping a change. `resolveCode(input)` is a pure function over it.

## Alternatives considered

### JSON file loaded at boot (`data/promo-codes.json`)

Attractive because it separates "content" from "code" — marketing could in theory edit a JSON file without a TypeScript refactor. Rejected because:
- The PRD out-of-scope explicitly says no admin API. If the workflow is still "commit and deploy", a JSON file adds a filesystem read and a parse step with nothing gained.
- The type system stops working at the file boundary. A typo in the JSON (`"percemt"`) crashes at runtime; the same typo in the TS constant fails `tsc`.
- No test benefit — unit tests would need to either read the same file or mock it.

### Database table (SQLite / Postgres)

The realistic long-term answer. Rejected for v1 because:
- The demo cart is in-memory; adding a database for one table is a much bigger architectural change than this feature warrants.
- The PRD's NFR-2 explicitly ties applied-code lifetime to cart lifetime, i.e. "same as the cart today" — an in-memory registry matches that.
- Every future feature that wants persistence (audit log, per-user limits, stacking) will need a database, and that is the point at which the registry should also move. Doing it in v1 pre-pays a cost we may not incur.

### Environment variables (`PROMO_WELCOME10=10`)

Rejected quickly. Impossible to represent structured fields (`expired` flag), and 12-factor is not the constraint here.

## Consequences

**Good:**
- Compile-time safety: `PromoCode` is a real TypeScript type; malformed entries fail `tsc`.
- Zero infrastructure: no file I/O, no DB, no migrations.
- Trivially testable: `resolveCode` is a pure function over an exported registry constant.
- Matches the repo's existing shape: the `CATALOG` in `src/server.ts` is exactly this pattern.

**Bad:**
- Adding a code requires a deploy. Marketing cannot self-serve.
- The registry percent range is not defensively re-validated at server boundary — a maintainer adding `percent: 250` will crash `calculateTotals`. See ADR-002.
- If FR-4 ("replace with second valid code") is ever tested in isolation, the test needs a second registry entry — either a test-only fixture or a `__setRegistryForTest` export. Called out in DESIGN residual risk.

**Neutral:**
- Case-insensitive matching is handled inside `resolveCode`, not by normalising registry keys — this keeps the canonical registry casing intact (`WELCOME10`, not `welcome10`) for echoing back to the client per FR-2.
