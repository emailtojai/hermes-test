/**
 * Shopping cart logic. Pure functions, no I/O -- the easy half to unit test.
 *
 * This exists so the pipeline has something real to reason about: a small
 * domain with obvious extension points (discounts, quantity limits, currency)
 * that a PRD can plausibly ask to change.
 */

export interface CartItem {
  readonly sku: string;
  readonly name: string;
  /** Price in minor units (cents). Never use floats for money. */
  readonly priceCents: number;
  readonly quantity: number;
}

export interface CartTotals {
  readonly subtotalCents: number;
  readonly discountCents: number;
  readonly totalCents: number;
  readonly itemCount: number;
}

export class CartError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = 'CartError';
  }
}

export const MAX_QUANTITY_PER_ITEM = 10;

/**
 * Add an item, merging with any existing line for the same SKU.
 * Returns a new array; never mutates the input.
 */
export function addItem(cart: readonly CartItem[], item: CartItem): CartItem[] {
  if (item.quantity < 1) {
    throw new CartError('Quantity must be at least 1', 'invalid_quantity');
  }
  if (item.priceCents < 0) {
    throw new CartError('Price cannot be negative', 'invalid_price');
  }

  const existing = cart.find((line) => line.sku === item.sku);
  if (!existing) {
    if (item.quantity > MAX_QUANTITY_PER_ITEM) {
      throw new CartError(
        `Maximum ${MAX_QUANTITY_PER_ITEM} per item`,
        'quantity_limit',
      );
    }
    return [...cart, item];
  }

  const merged = existing.quantity + item.quantity;
  if (merged > MAX_QUANTITY_PER_ITEM) {
    throw new CartError(
      `Maximum ${MAX_QUANTITY_PER_ITEM} per item`,
      'quantity_limit',
    );
  }

  return cart.map((line) =>
    line.sku === item.sku ? { ...line, quantity: merged } : line,
  );
}

export function removeItem(cart: readonly CartItem[], sku: string): CartItem[] {
  return cart.filter((line) => line.sku !== sku);
}

/**
 * Percentage discount, 0-100. Rounds half-up to the nearest cent.
 */
export function calculateTotals(
  cart: readonly CartItem[],
  discountPercent = 0,
): CartTotals {
  if (discountPercent < 0 || discountPercent > 100) {
    throw new CartError('Discount must be between 0 and 100', 'invalid_discount');
  }

  const subtotalCents = cart.reduce(
    (sum, line) => sum + line.priceCents * line.quantity,
    0,
  );
  const discountCents = Math.round((subtotalCents * discountPercent) / 100);

  return {
    subtotalCents,
    discountCents,
    totalCents: subtotalCents - discountCents,
    itemCount: cart.reduce((n, line) => n + line.quantity, 0),
  };
}

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
