import { describe, it, expect } from 'vitest';

import {
  addItem,
  removeItem,
  calculateTotals,
  formatCents,
  CartError,
  MAX_QUANTITY_PER_ITEM,
  type CartItem,
} from '../../src/cart.js';

const mug: CartItem = { sku: 'MUG-01', name: 'Enamel mug', priceCents: 1400, quantity: 1 };
const tee: CartItem = { sku: 'TEE-02', name: 'Cotton tee', priceCents: 2600, quantity: 1 };

describe('addItem', () => {
  it('adds a new line to an empty cart', () => {
    expect(addItem([], mug)).toEqual([mug]);
  });

  it('does not mutate the input cart', () => {
    const cart = [mug];
    addItem(cart, tee);
    expect(cart).toEqual([mug]);
  });

  it('merges quantity for a SKU already in the cart', () => {
    const cart = addItem([mug], { ...mug, quantity: 2 });
    expect(cart).toHaveLength(1);
    expect(cart[0].quantity).toBe(3);
  });

  it('rejects quantity below 1', () => {
    expect(() => addItem([], { ...mug, quantity: 0 })).toThrow(CartError);
  });

  it('rejects a negative price', () => {
    expect(() => addItem([], { ...mug, priceCents: -1 })).toThrow(/negative/i);
  });

  it(`rejects exceeding ${MAX_QUANTITY_PER_ITEM} on a new line`, () => {
    expect(() =>
      addItem([], { ...mug, quantity: MAX_QUANTITY_PER_ITEM + 1 }),
    ).toThrow(/Maximum/);
  });

  it('rejects exceeding the limit via a merge', () => {
    const nearLimit = [{ ...mug, quantity: MAX_QUANTITY_PER_ITEM }];
    expect(() => addItem(nearLimit, { ...mug, quantity: 1 })).toThrow(/Maximum/);
  });

  it('allows reaching the limit exactly', () => {
    const cart = addItem([], { ...mug, quantity: MAX_QUANTITY_PER_ITEM });
    expect(cart[0].quantity).toBe(MAX_QUANTITY_PER_ITEM);
  });
});

describe('removeItem', () => {
  it('removes the matching SKU', () => {
    expect(removeItem([mug, tee], 'MUG-01')).toEqual([tee]);
  });

  it('is a no-op for a SKU that is not present', () => {
    expect(removeItem([mug], 'NOPE-99')).toEqual([mug]);
  });
});

describe('calculateTotals', () => {
  it('returns zeroes for an empty cart', () => {
    expect(calculateTotals([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      totalCents: 0,
      itemCount: 0,
    });
  });

  it('sums price times quantity across lines', () => {
    const totals = calculateTotals([
      { ...mug, quantity: 2 },
      { ...tee, quantity: 1 },
    ]);
    expect(totals.subtotalCents).toBe(1400 * 2 + 2600);
    expect(totals.itemCount).toBe(3);
  });

  it('applies a percentage discount', () => {
    const totals = calculateTotals([{ ...mug, quantity: 1 }], 10);
    expect(totals.discountCents).toBe(140);
    expect(totals.totalCents).toBe(1260);
  });

  it('rounds a fractional discount half-up to the nearest cent', () => {
    // 1 cent at 50% would be 0.5 -> rounds to 1
    const totals = calculateTotals([{ ...mug, priceCents: 1, quantity: 1 }], 50);
    expect(totals.discountCents).toBe(1);
  });

  it('rejects a discount outside 0-100', () => {
    expect(() => calculateTotals([], 101)).toThrow(/between 0 and 100/);
    expect(() => calculateTotals([], -1)).toThrow(/between 0 and 100/);
  });

  it('FR-7: 333c subtotal at 10% rounds to 33c discount, 300c total', () => {
    const totals = calculateTotals(
      [{ ...mug, priceCents: 333, quantity: 1 }],
      10,
    );
    expect(totals.subtotalCents).toBe(333);
    expect(totals.discountCents).toBe(33);
    expect(totals.totalCents).toBe(300);
  });

  it('FR-7: 5c subtotal at 10% rounds half-up to 1c discount, 4c total', () => {
    const totals = calculateTotals(
      [{ ...mug, priceCents: 5, quantity: 1 }],
      10,
    );
    expect(totals.subtotalCents).toBe(5);
    expect(totals.discountCents).toBe(1);
    expect(totals.totalCents).toBe(4);
  });
});

describe('formatCents', () => {
  it.each([
    [0, '$0.00'],
    [5, '$0.05'],
    [1400, '$14.00'],
    [123456, '$1234.56'],
  ])('formats %i as %s', (cents, expected) => {
    expect(formatCents(cents)).toBe(expected);
  });
});
