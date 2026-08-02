/**
 * Minimal API + static host. Enough surface for Playwright specs to exercise.
 * In-memory state only -- restart clears the cart. That is fine for a demo.
 */
import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  addItem,
  removeItem,
  calculateTotals,
  CartError,
  type CartItem,
} from './cart.js';
import { resolveCode, type PromoCode } from './promo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const CATALOG: readonly CartItem[] = [
  { sku: 'MUG-01', name: 'Enamel mug', priceCents: 1400, quantity: 1 },
  { sku: 'TEE-02', name: 'Cotton tee', priceCents: 2600, quantity: 1 },
  { sku: 'CAP-03', name: 'Field cap', priceCents: 3200, quantity: 1 },
];

let cart: CartItem[] = [];
let activeCode: PromoCode | null = null;

function promoView(code: PromoCode | null): { code: string; percent: number } | null {
  return code === null ? null : { code: code.code, percent: code.percent };
}

function cartResponse() {
  return {
    items: cart,
    totals: calculateTotals(cart, activeCode?.percent ?? 0),
    promo: promoView(activeCode),
  };
}

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/api/catalog', (_req, res) => {
    res.json({ items: CATALOG });
  });

  app.get('/api/cart', (_req, res) => {
    res.json(cartResponse());
  });

  app.post('/api/cart/items', (req, res) => {
    const { sku, quantity = 1 } = req.body ?? {};
    const product = CATALOG.find((p) => p.sku === sku);

    if (!product) {
      return res.status(404).json({ code: 'unknown_sku', message: 'No such product' });
    }

    try {
      cart = addItem(cart, { ...product, quantity });
      return res.status(201).json(cartResponse());
    } catch (err) {
      if (err instanceof CartError) {
        return res.status(409).json({ code: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.delete('/api/cart/items/:sku', (req, res) => {
    cart = removeItem(cart, req.params.sku);
    res.json(cartResponse());
  });

  app.post('/api/cart/promo', (req, res) => {
    const body: unknown = req.body;
    const rawCode =
      body !== null && typeof body === 'object' && 'code' in body
        ? (body as { code: unknown }).code
        : undefined;

    if (typeof rawCode !== 'string') {
      return res
        .status(400)
        .json({ code: 'invalid_request', message: 'code is required' });
    }

    const trimmed = rawCode.trim();
    if (trimmed.length === 0) {
      return res
        .status(400)
        .json({ code: 'invalid_request', message: 'code is required' });
    }

    const resolved = resolveCode(trimmed);
    if (resolved === null) {
      return res
        .status(404)
        .json({ code: 'unknown_code', message: 'That code is not valid.' });
    }
    if (resolved.expired) {
      return res
        .status(410)
        .json({ code: 'expired_code', message: 'This code has expired.' });
    }

    activeCode = resolved;
    return res.status(200).json(cartResponse());
  });

  app.delete('/api/cart/promo', (_req, res) => {
    activeCode = null;
    res.status(200).json(cartResponse());
  });

  // Test-only reset so Playwright specs start from a known state.
  app.post('/api/cart/reset', (_req, res) => {
    cart = [];
    activeCode = null;
    res.status(204).end();
  });

  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  return app;
}

const isMain = process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]));
if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, () => {
    // eslint-disable-next-line no-console
    console.log(`demo app listening on http://localhost:${port}`);
  });
}
