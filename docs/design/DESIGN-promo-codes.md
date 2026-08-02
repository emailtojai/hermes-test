# DESIGN: Promo codes on the cart

**Slug:** promo-codes
**PRD:** docs/prd/PRD-promo-codes.md
**Date:** 2026-08-02
**Status:** proposed

## Approach

The cart already computes totals via a pure `calculateTotals(cart, discountPercent)` in `src/cart.ts` that accepts a percentage and rounds with `Math.round`. The percentage-discount math exists; what is missing is a way to (a) name a code, (b) resolve it to a percentage, (c) hold "the active code" alongside the cart, and (d) expose it through the API and UI.

We add a small `promo.ts` module that owns the code registry and resolution logic — pure, no I/O, easy to unit test. The server module gains one piece of state next to `cart` (the active `PromoCode | null`) and two new endpoints: `POST /api/cart/promo` to apply and `DELETE /api/cart/promo` to remove. Every cart endpoint returns an extended envelope `{ items, totals, promo }` so the UI always sees consistent totals plus the active code. `calculateTotals` is called with the resolved percentage; when no code is active it is called with `0` — today's behaviour. Nothing in `cart.ts` changes.

On the client, `public/index.html` grows a promo-code input row below the totals block. It calls the new endpoints, shows an error under the input when the server rejects a code, and shows an applied-code chip with a remove button when a code is active. The rendering logic reuses the existing pattern — every mutation returns the new full state and the UI re-renders from it. No client-side mirror to drift.

## Component map

```
src/cart.ts                    unchanged (calculateTotals already takes discountPercent)
src/promo.ts                   NEW: registry, resolveCode, PromoCode type
src/server.ts                  adds: activeCode state, POST/DELETE /api/cart/promo,
                               extended response envelope { items, totals, promo }
public/index.html              adds: promo input, apply button, active chip,
                               remove button, error line; extends render()
tests/unit/promo.test.ts       NEW: registry + resolveCode + case-insensitive
tests/unit/cart.test.ts        unchanged (discount math already covered)
tests/e2e/promo-codes.spec.ts  NEW: FR-1..FR-8 end-to-end regression
```

```
   +-----------+     apply/remove       +---------------+
   |  browser  | <--------------------> | Express       |
   | index.html|    JSON envelope       | server.ts     |
   +-----------+                        +-------+-------+
                                                |
                                         calls  v
                                        +---------------+
                                        | promo.ts      |  (pure)
                                        | resolveCode() |
                                        +-------+-------+
                                                |
                                         percent v
                                        +---------------+
                                        | cart.ts       |  (pure)
                                        | calculateTotals
                                        +---------------+
```

## Data model

No database. In-memory only, matching the cart's lifetime (PRD NFR-2).

**`PromoCode` (new type in `src/promo.ts`):**

```ts
export interface PromoCode {
  readonly code: string;      // canonical casing as stored in the registry
  readonly percent: number;   // integer 1..100
  readonly expired: boolean;  // FR-6 flag; v1 registry has no expired entries
}
```

**Registry (new, in `src/promo.ts`):**

```ts
const REGISTRY: readonly PromoCode[] = [
  { code: 'WELCOME10', percent: 10, expired: false },
];
```

Hardcoded. Adding an entry is a source change plus a unit-test row — that is the intended workflow per PRD out-of-scope ("no admin API").

**Server state (mutable module-scope, mirrors the existing `cart` variable):**

```ts
let cart: CartItem[] = [];
let activeCode: PromoCode | null = null;
```

No migrations. `scripts/stub.js` `migrate:up` remains a no-op.

## API surface

All cart endpoints (GET, POST /items, DELETE /items/:sku, POST /promo, DELETE /promo) return the same envelope:

```json
{
  "items":  [ { "sku": "TEE-02", "name": "Cotton tee", "priceCents": 2600, "quantity": 1 } ],
  "totals": { "subtotalCents": 2600, "discountCents": 260, "totalCents": 2340, "itemCount": 1 },
  "promo":  { "code": "WELCOME10", "percent": 10 }
}
```

`promo` is `null` when no code is active. Only `code` and `percent` are exposed — the internal `expired` flag is not serialised.

### POST /api/cart/promo — apply a code

Request:
```json
{ "code": "welcome10" }
```

Server behaviour, in order:
1. Body missing, `code` missing, or `code` not a string → **400** `{ "code": "invalid_request", "message": "code is required" }` (NFR-8: malformed bodies never 500).
2. Trim leading/trailing whitespace on `code` (PRD Q2 assumption). Empty after trim → **400** `invalid_request`.
3. Look up trimmed value case-insensitively in the registry via `resolveCode`.
4. Not found → **404** `{ "code": "unknown_code", "message": "That code is not valid." }`. Active code unchanged (FR-3).
5. Found but `expired: true` → **410** `{ "code": "expired_code", "message": "This code has expired." }`. Active code unchanged (FR-6).
6. Otherwise assign `activeCode = <resolved>` (replaces any prior active code — FR-4) and return **200** with the envelope. The `promo.code` field is the canonical registry casing regardless of how the client sent it (FR-2).

### DELETE /api/cart/promo — remove the active code

- Always **200** with the envelope, `promo: null` (FR-5). Idempotent — removing when none is active is not an error. The client only renders the remove button when a code is active, but the endpoint tolerates the call anyway.

### GET /api/cart

- Same as today plus `promo` in the envelope. `totals.discountCents` reflects the active code's percentage.

### POST /api/cart/items, DELETE /api/cart/items/:sku

- Response envelope now includes `promo` and totals reflect the active code (FR-2: "any subsequent item is added or removed, then the discount is recalculated"). No other change.

### POST /api/cart/reset

- Clears `cart` **and** `activeCode` (FR-8). Still returns **204** (no body change; specs verify by follow-up `GET /api/cart`).

## Primary flow

Applying `WELCOME10` to a $26 cart (one TEE-02):

1. User types `welcome10` into `data-testid="promo-input"` and clicks `promo-apply`.
2. Client: trim; if empty, focus the input and return without any request (FR-1).
3. Client `POST /api/cart/promo { code: "welcome10" }`.
4. Server validates body → trims → `resolveCode("welcome10")` → finds `WELCOME10` (10%, not expired).
5. Server sets `activeCode = { code: "WELCOME10", percent: 10, expired: false }`.
6. Server calls `calculateTotals(cart, 10)` → `{ subtotalCents: 2600, discountCents: 260, totalCents: 2340, itemCount: 1 }`.
7. Server responds **200** with `{ items, totals, promo: { code: "WELCOME10", percent: 10 } }`.
8. Client re-renders: clears any prior `promo-error`, shows `promo-active` chip reading "WELCOME10", shows `promo-remove` button, updates `discount` and `total` cells.

## State transitions

The server holds a single `activeCode: PromoCode | null`. Four transitions:

| From | Event | To | Notes |
|------|-------|----|-------|
| `null` | POST /promo, valid code | `<code>` | FR-2 |
| `null` | POST /promo, unknown | `null` | 404, no state change (FR-3) |
| `null` | POST /promo, expired | `null` | 410, no state change (FR-6) |
| `<A>`  | POST /promo, valid code B | `<B>`  | Replace (FR-4) |
| `<A>`  | POST /promo, unknown | `<A>` | 404, keeps A (FR-3 last bullet) |
| `<A>`  | POST /promo, expired | `<A>` | 410, keeps A (FR-6 last bullet) |
| `<A>`  | DELETE /promo | `null` | FR-5 |
| any    | POST /cart/reset | `null` | FR-8 (cart also cleared) |
| any    | POST or DELETE /items | unchanged | Discount is recomputed against new subtotal (FR-2 third bullet) |

Server restart → `null` (PRD NFR-2, matches cart lifetime today).

## Failure modes

| What fails | Detection | Behavior | Retryable | Idempotent | User sees |
|---|---|---|---|---|---|
| Body not JSON / not an object | `express.json()` middleware throws SyntaxError | Express default 400 handler | Yes (fix client) | Yes | Generic 400; UI shows "That code is not valid." (client treats any 4xx that isn't 404/410/invalid_request as generic error) |
| `code` field missing/non-string | Explicit check at handler entry | 400 `invalid_request` | Yes | Yes | UI shows nothing (client blocks empty submit; only reachable via direct API call) |
| Code empty after trim | Handler check post-trim | 400 `invalid_request` | Yes | Yes | Same as above |
| Code unknown | `resolveCode` returns `null` | 404 `unknown_code`; active code unchanged | Yes (try a different code) | Yes | `promo-error`: "That code is not valid." |
| Code expired | `resolveCode` returns entry with `expired: true` | 410 `expired_code`; active code unchanged | No (code will never work) | Yes | `promo-error`: "This code has expired." |
| Registry corrupt (percent out of range) | `calculateTotals` throws `CartError('invalid_discount')` | Server catches, 500 with generic body (should not happen — registry is a source constant) | No | N/A | UI shows generic error; ADR-002 explains why we do not defensively re-validate |
| Client double-clicks Apply | Server processes both requests sequentially; second overwrites `activeCode` with the same value | 200 both times | Yes | Yes | Same as single click |
| DELETE /promo when none active | Handler proceeds anyway; `activeCode` stays `null` | 200 with `promo: null` | Yes | Yes | Nothing (button only rendered when active) |
| Concurrent apply from two tabs | Both requests handled; last write wins (single-process Node, no locking needed for in-memory) | 200 both times | Yes | Effectively (state converges) | Whichever call landed second — matches how the cart itself works today |

Two external calls total (POST and DELETE /promo). No retries, no timeouts, no downstream — this is an in-process registry lookup.

## Test strategy

Every PRD `FR-` id appears in this table exactly once. CI's `traceability` job fails the build if any id is missing.

| FR | Level | Where | Notes |
|----|-------|-------|-------|
| FR-1 | ui-regression | tests/e2e/promo-codes.spec.ts | Input + button rendered/enabled on empty cart; empty submit sends no request (asserted via network mock counter) |
| FR-2 | ui-regression | tests/e2e/promo-codes.spec.ts | Apply WELCOME10 on a TEE-02 cart, assert `discount`/`total` cells; assert case-insensitive; assert discount recomputes on add/remove item |
| FR-2 | unit | tests/unit/promo.test.ts | `resolveCode('welcome10')` → canonical `WELCOME10`; `resolveCode('Welcome10')` → same |
| FR-3 | ui-regression | tests/e2e/promo-codes.spec.ts | Apply `BOGUS`, assert `promo-error` visible; apply BOGUS while WELCOME10 active, assert active chip still shows WELCOME10 |
| FR-4 | integration | tests/unit/server.test.ts | Supertest: apply WELCOME10, then apply a second registry entry (test-only fixture added to registry via a spy or by exposing a `__setRegistryForTest`), assert `promo.code` is the second and totals reflect only its percent |
| FR-5 | ui-regression | tests/e2e/promo-codes.spec.ts | Apply then click `promo-remove`; assert chip and remove button hidden, `discount` back to `$0.00` |
| FR-6 | integration | tests/unit/server.test.ts | Supertest: with an expired fixture entry, POST /promo returns 410 and body `code: "expired_code"`; while a valid code is active, an expired submission leaves the active code intact |
| FR-7 | unit | tests/unit/cart.test.ts | Existing suite already covers `Math.round` half-up; add two rows: subtotal 333c × 10% → 33c discount → 300c total; subtotal 5c × 10% → 1c discount → 4c total |
| FR-8 | ui-regression | tests/e2e/promo-codes.spec.ts | Apply code, add item, POST /cart/reset via UI reset button, assert cart empty and `promo-active` chip hidden and discount `$0.00` |
| NFR-8 | integration | tests/unit/server.test.ts | Supertest: POST /promo with `{}`, `{ code: 123 }`, `{ code: "   " }` — each returns 400 `invalid_request`, never 500 |

`ui_regression_targets` (Playwright specs the builder must implement literally): **FR-1, FR-2, FR-3, FR-5, FR-8**.

`unit_targets`: **FR-2 (registry casing), FR-7 (rounding)**.

`integration_targets` (supertest, `tests/unit/server.test.ts` — pattern already used in this repo): **FR-4, FR-6, NFR-8**.

Edge cases explicitly covered:
- Trim leading/trailing whitespace, reject internal whitespace as unknown (PRD Q2) — unit test in `promo.test.ts`.
- Case-insensitive resolution returning canonical casing (FR-2) — unit test.
- Rounding at 5-cent and 333-cent subtotals (FR-7) — unit test in `cart.test.ts`.
- Reset clears both cart and code (FR-8) — Playwright.
- Failed apply preserves prior active code (FR-3, FR-6) — supertest.

## Rollout and rollback

No feature flag. In-memory demo — deploy is the same as any other change to `src/`.

**Deploy:** merge to main → the existing GitHub Actions workflow builds and (per `deploy.yml`) invokes `scripts/stub.js` (no-op). No migrations to order.

**Rollback:** revert the merge commit; server restarts with the previous binary; the cart module was untouched so nothing about existing cart behavior changes.

Manual verification after deploy:
1. `curl -X POST http://localhost:3000/api/cart/items -H 'content-type: application/json' -d '{"sku":"TEE-02"}'`
2. `curl -X POST http://localhost:3000/api/cart/promo -H 'content-type: application/json' -d '{"code":"welcome10"}'` → expect `totalCents: 2340`.
3. `curl -X POST http://localhost:3000/api/cart/promo -H 'content-type: application/json' -d '{"code":"BOGUS"}'` → expect 404 `unknown_code`.

## Residual risk

Deliberately not solved in this design:

- **No test-only registry mutation API.** FR-4 requires a "second valid code" but the v1 registry has only WELCOME10. The integration test relies on adding a second entry to the registry constant in a test fixture (e.g. importing and re-declaring for the test), OR the builder may add a tiny test-only `__setRegistryForTest` export. Both are acceptable — this is called out here so the builder does not treat FR-4 as untestable and skip it.
- **No per-user, per-session, or usage-count limits.** Same code, same session, unlimited applications. PRD out of scope.
- **No admin API to add/expire codes.** Registry is a source constant; changing it is a code change. PRD out of scope.
- **No persistence.** Applied code lost on server restart. PRD NFR-2.
- **No stacking / combining codes.** Second apply replaces first. PRD FR-4.
- **No fixed-amount ($5 off) codes.** Registry shape is percent-only. Adding a dollar-off variant later is a schema migration on the `PromoCode` type — non-breaking to the API envelope, but a real design change.
- **No audit log.** Applied codes are not recorded anywhere. PRD NFR-4.
- **Registry percent bounds not defensively re-validated.** If a maintainer adds a bogus entry (percent = 250), `calculateTotals` throws and the server 500s. See ADR-002 for why we accept this over defensive duplication.

## Related ADRs

- `docs/adr/ADR-001-promo-codes-registry-shape.md` — Why an in-source constant registry vs. a JSON file or DB.
- `docs/adr/ADR-002-promo-codes-percent-only.md` — Why v1 is percent-only, and the migration path if dollar-off codes are added later.
