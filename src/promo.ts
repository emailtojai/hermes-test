/**
 * Promo-code registry and resolution. Pure -- no I/O.
 *
 * The registry is an in-source constant (ADR-001). Resolution is
 * case-insensitive, trims leading/trailing whitespace, and rejects any code
 * containing internal whitespace as unknown (PRD Q2). The canonical registry
 * casing is preserved and echoed back to the client (FR-2).
 */

export interface PromoCode {
  readonly code: string;
  readonly percent: number;
  readonly expired: boolean;
}

const DEFAULT_REGISTRY: readonly PromoCode[] = [
  { code: 'WELCOME10', percent: 10, expired: false },
];

let REGISTRY: readonly PromoCode[] = DEFAULT_REGISTRY;

export function resolveCode(input: string): PromoCode | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  if (/\s/.test(trimmed)) return null;

  const upper = trimmed.toUpperCase();
  const found = REGISTRY.find((entry) => entry.code.toUpperCase() === upper);
  return found ?? null;
}

/**
 * Swap the registry for a test. Returns a restore function that puts the
 * default registry back. Production code paths never call this.
 */
export function __setRegistryForTest(entries: readonly PromoCode[]): () => void {
  const prior = REGISTRY;
  REGISTRY = entries;
  return () => {
    REGISTRY = prior;
  };
}
