import { test, expect } from '@playwright/test';

/**
 * Baseline regression suite. The pipeline's builder adds specs alongside these
 * when a PRD introduces new UI requirements.
 *
 * Selectors are data-testid only -- see CLAUDE.md. A text or class selector
 * passes today and breaks on the next copy change.
 */

test.beforeEach(async ({ page, request }) => {
  await request.post('/api/cart/reset');
  await page.goto('/');
});

test('catalog renders every product', async ({ page }) => {
  await expect(page.getByTestId('add-MUG-01')).toBeVisible();
  await expect(page.getByTestId('add-TEE-02')).toBeVisible();
  await expect(page.getByTestId('add-CAP-03')).toBeVisible();
});

test('empty cart shows the empty state and zero totals', async ({ page }) => {
  await expect(page.getByTestId('cart-empty')).toBeVisible();
  await expect(page.getByTestId('total')).toHaveText('$0.00');
  await expect(page.getByTestId('item-count')).toHaveText('0');
});

test('adding an item updates the cart and the total', async ({ page }) => {
  await page.getByTestId('add-MUG-01').click();

  await expect(page.getByTestId('cart-line-MUG-01')).toBeVisible();
  await expect(page.getByTestId('qty-MUG-01')).toHaveText('×1');
  await expect(page.getByTestId('total')).toHaveText('$14.00');
  await expect(page.getByTestId('cart-empty')).toBeHidden();
});

test('adding the same SKU twice merges into one line', async ({ page }) => {
  await page.getByTestId('add-MUG-01').click();
  await expect(page.getByTestId('qty-MUG-01')).toHaveText('×1');

  await page.getByTestId('add-MUG-01').click();
  await expect(page.getByTestId('qty-MUG-01')).toHaveText('×2');
  await expect(page.getByTestId('total')).toHaveText('$28.00');
});

test('removing an item returns the cart to empty', async ({ page }) => {
  await page.getByTestId('add-TEE-02').click();
  await expect(page.getByTestId('cart-line-TEE-02')).toBeVisible();

  await page.getByTestId('remove-TEE-02').click();
  await expect(page.getByTestId('cart-line-TEE-02')).toBeHidden();
  await expect(page.getByTestId('cart-empty')).toBeVisible();
  await expect(page.getByTestId('total')).toHaveText('$0.00');
});

test('exceeding the per-item limit surfaces an error', async ({ page }) => {
  // Limit is 10; the 11th add must be rejected.
  for (let i = 0; i < 10; i += 1) {
    await page.getByTestId('add-CAP-03').click();
  }
  await expect(page.getByTestId('qty-CAP-03')).toHaveText('×10');

  await page.getByTestId('add-CAP-03').click();
  await expect(page.getByTestId('cart-error')).toBeVisible();
  await expect(page.getByTestId('qty-CAP-03')).toHaveText('×10');
});
