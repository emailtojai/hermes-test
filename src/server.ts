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

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const CATALOG: readonly CartItem[] = [
  { sku: 'MUG-01', name: 'Enamel mug', priceCents: 1400, quantity: 1 },
  { sku: 'TEE-02', name: 'Cotton tee', priceCents: 2600, quantity: 1 },
  { sku: 'CAP-03', name: 'Field cap', priceCents: 3200, quantity: 1 },
];

let cart: CartItem[] = [];

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/api/catalog', (_req, res) => {
    res.json({ items: CATALOG });
  });

  app.get('/api/cart', (_req, res) => {
    res.json({ items: cart, totals: calculateTotals(cart) });
  });

  app.post('/api/cart/items', (req, res) => {
    const { sku, quantity = 1 } = req.body ?? {};
    const product = CATALOG.find((p) => p.sku === sku);

    if (!product) {
      return res.status(404).json({ code: 'unknown_sku', message: 'No such product' });
    }

    try {
      cart = addItem(cart, { ...product, quantity });
      return res.status(201).json({ items: cart, totals: calculateTotals(cart) });
    } catch (err) {
      if (err instanceof CartError) {
        return res.status(409).json({ code: err.code, message: err.message });
      }
      throw err;
    }
  });

  app.delete('/api/cart/items/:sku', (req, res) => {
    cart = removeItem(cart, req.params.sku);
    res.json({ items: cart, totals: calculateTotals(cart) });
  });

  // Test-only reset so Playwright specs start from a known state.
  app.post('/api/cart/reset', (_req, res) => {
    cart = [];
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
