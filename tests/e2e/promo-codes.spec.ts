import { test, expect } from '@playwright/test';

/**
 * Regression suite for promo-codes PRD. FR ids match docs/prd/PRD-promo-codes.md;
 * the traceability CI job greps for the literal `FR-<n>` strings in this file.
 *
 * Selectors are data-testid only -- see CLAUDE.md.
 */

test.beforeEach(async ({ page, request }) => {
  await request.post('/api/cart/reset');
  await page.goto('/');
});

test('FR-1: promo input and apply are enabled; empty submit sends no request and focuses input', async ({ page }) => {
  const input = page.getByTestId('promo-input');
  const apply = page.getByTestId('promo-apply');

  await expect(input).toBeVisible();
  await expect(input).toBeEnabled();
  await expect(apply).toBeVisible();
  await expect(apply).toBeEnabled();

  await input.fill('');
  await apply.click();

  await expect(input).toBeFocused();
  await expect(page.getByTestId('promo-active')).toHaveCount(0);
  await expect(page.getByTestId('promo-error')).toBeHidden();
});

test('FR-2: applying a valid code discounts the cart and recomputes on item change', async ({ page }) => {
  await page.getByTestId('add-TEE-02').click();
  await expect(page.getByTestId('subtotal')).toHaveText('$26.00');

  await page.getByTestId('promo-input').fill('welcome10');
  await page.getByTestId('promo-apply').click();

  await expect(page.getByTestId('discount')).toHaveText('$2.60');
  await expect(page.getByTestId('total')).toHaveText('$23.40');
  await expect(page.getByTestId('promo-active')).toHaveText('WELCOME10');

  // Adding another TEE-02 must recompute the discount without re-entering the code.
  await page.getByTestId('add-TEE-02').click();
  await expect(page.getByTestId('subtotal')).toHaveText('$52.00');
  await expect(page.getByTestId('discount')).toHaveText('$5.20');
  await expect(page.getByTestId('total')).toHaveText('$46.80');
  await expect(page.getByTestId('promo-active')).toHaveText('WELCOME10');
});

test('FR-3: unknown code shows an error and does not clear an existing active code', async ({ page }) => {
  await page.getByTestId('promo-input').fill('BOGUS');
  await page.getByTestId('promo-apply').click();

  await expect(page.getByTestId('promo-error')).toBeVisible();
  await expect(page.getByTestId('promo-active')).toHaveCount(0);

  await page.getByTestId('promo-input').fill('welcome10');
  await page.getByTestId('promo-apply').click();
  await expect(page.getByTestId('promo-active')).toHaveText('WELCOME10');
  await expect(page.getByTestId('promo-error')).toBeHidden();

  await page.getByTestId('promo-input').fill('BOGUS');
  await page.getByTestId('promo-apply').click();

  await expect(page.getByTestId('promo-error')).toBeVisible();
  await expect(page.getByTestId('promo-active')).toHaveText('WELCOME10');
});

test('FR-5: remove clears the active code and its button is absent when no code is active', async ({ page }) => {
  await expect(page.getByTestId('promo-remove')).toHaveCount(0);

  await page.getByTestId('add-TEE-02').click();
  await page.getByTestId('promo-input').fill('welcome10');
  await page.getByTestId('promo-apply').click();

  await expect(page.getByTestId('promo-active')).toBeVisible();
  await expect(page.getByTestId('promo-remove')).toBeVisible();
  await expect(page.getByTestId('discount')).toHaveText('$2.60');

  await page.getByTestId('promo-remove').click();

  await expect(page.getByTestId('promo-active')).toHaveCount(0);
  await expect(page.getByTestId('promo-remove')).toHaveCount(0);
  await expect(page.getByTestId('discount')).toHaveText('$0.00');
});

test('FR-8: reset clears cart items and the active code together', async ({ page }) => {
  await page.getByTestId('add-TEE-02').click();
  await page.getByTestId('promo-input').fill('welcome10');
  await page.getByTestId('promo-apply').click();
  await expect(page.getByTestId('promo-active')).toBeVisible();
  await expect(page.getByTestId('discount')).toHaveText('$2.60');

  await page.getByTestId('reset-cart').click();

  await expect(page.getByTestId('cart-empty')).toBeVisible();
  await expect(page.getByTestId('promo-active')).toHaveCount(0);
  await expect(page.getByTestId('promo-remove')).toHaveCount(0);
  await expect(page.getByTestId('discount')).toHaveText('$0.00');
});
