import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

import { createApp } from '../../src/server.js';
import { __setRegistryForTest, type PromoCode } from '../../src/promo.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp();
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

beforeEach(async () => {
  const res = await fetch(`${baseUrl}/api/cart/reset`, { method: 'POST' });
  expect(res.status).toBe(204);
});

async function postJson(pathname: string, body: unknown): Promise<Response> {
  return fetch(`${baseUrl}${pathname}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function postRaw(pathname: string, raw: string): Promise<Response> {
  return fetch(`${baseUrl}${pathname}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: raw,
  });
}

describe('POST /api/cart/promo', () => {
  describe('FR-4: replacing the active code', () => {
    let restoreRegistry: (() => void) | null = null;

    afterEach(() => {
      if (restoreRegistry) {
        restoreRegistry();
        restoreRegistry = null;
      }
    });

    test('FR-4: applying a second valid code replaces the first and totals reflect only the second percent', async () => {
      const fixture: PromoCode[] = [
        { code: 'WELCOME10', percent: 10, expired: false },
        { code: 'HALFOFF', percent: 50, expired: false },
      ];
      restoreRegistry = __setRegistryForTest(fixture);

      // Seed a cart with one TEE-02 ($26.00) so the discount is observable.
      const add = await postJson('/api/cart/items', { sku: 'TEE-02' });
      expect(add.status).toBe(201);

      const first = await postJson('/api/cart/promo', { code: 'WELCOME10' });
      expect(first.status).toBe(200);
      const firstBody = (await first.json()) as {
        promo: { code: string; percent: number } | null;
        totals: { subtotalCents: number; discountCents: number; totalCents: number };
      };
      expect(firstBody.promo).toEqual({ code: 'WELCOME10', percent: 10 });
      expect(firstBody.totals.discountCents).toBe(260);
      expect(firstBody.totals.totalCents).toBe(2340);

      const second = await postJson('/api/cart/promo', { code: 'halfoff' });
      expect(second.status).toBe(200);
      const secondBody = (await second.json()) as {
        promo: { code: string; percent: number } | null;
        totals: { subtotalCents: number; discountCents: number; totalCents: number };
      };
      // Canonical casing echoed back; totals reflect only the second code.
      expect(secondBody.promo).toEqual({ code: 'HALFOFF', percent: 50 });
      expect(secondBody.totals.subtotalCents).toBe(2600);
      expect(secondBody.totals.discountCents).toBe(1300);
      expect(secondBody.totals.totalCents).toBe(1300);

      // Confirm state via a follow-up GET -- one code, not a sum.
      const get = await fetch(`${baseUrl}/api/cart`);
      const getBody = (await get.json()) as {
        promo: { code: string; percent: number } | null;
        totals: { discountCents: number };
      };
      expect(getBody.promo).toEqual({ code: 'HALFOFF', percent: 50 });
      expect(getBody.totals.discountCents).toBe(1300);
    });
  });

  describe('FR-6: expired codes', () => {
    let restoreRegistry: (() => void) | null = null;

    afterEach(() => {
      if (restoreRegistry) {
        restoreRegistry();
        restoreRegistry = null;
      }
    });

    test('FR-6: submitting an expired code returns 410 expired_code and does not become active', async () => {
      restoreRegistry = __setRegistryForTest([
        { code: 'SUMMER24', percent: 20, expired: true },
      ]);

      const res = await postJson('/api/cart/promo', { code: 'SUMMER24' });
      expect(res.status).toBe(410);
      const body = (await res.json()) as { code: string; message: string };
      expect(body.code).toBe('expired_code');
      expect(body.message).toBe('This code has expired.');

      const get = await fetch(`${baseUrl}/api/cart`);
      const getBody = (await get.json()) as {
        promo: { code: string; percent: number } | null;
      };
      expect(getBody.promo).toBeNull();
    });

    test('FR-6: an expired submission while a valid code is active leaves the active code intact', async () => {
      restoreRegistry = __setRegistryForTest([
        { code: 'WELCOME10', percent: 10, expired: false },
        { code: 'SUMMER24', percent: 20, expired: true },
      ]);

      const add = await postJson('/api/cart/items', { sku: 'TEE-02' });
      expect(add.status).toBe(201);

      const apply = await postJson('/api/cart/promo', { code: 'WELCOME10' });
      expect(apply.status).toBe(200);

      const expired = await postJson('/api/cart/promo', { code: 'SUMMER24' });
      expect(expired.status).toBe(410);

      const get = await fetch(`${baseUrl}/api/cart`);
      const getBody = (await get.json()) as {
        promo: { code: string; percent: number } | null;
        totals: { discountCents: number };
      };
      expect(getBody.promo).toEqual({ code: 'WELCOME10', percent: 10 });
      expect(getBody.totals.discountCents).toBe(260);
    });
  });

  test('NFR-8: malformed promo request bodies return 400, never 500', async () => {
    const empty = await postJson('/api/cart/promo', {});
    expect(empty.status).toBe(400);
    const emptyBody = (await empty.json()) as { code: string };
    expect(emptyBody.code).toBe('invalid_request');

    const nonString = await postJson('/api/cart/promo', { code: 123 });
    expect(nonString.status).toBe(400);
    const nonStringBody = (await nonString.json()) as { code: string };
    expect(nonStringBody.code).toBe('invalid_request');

    const whitespace = await postJson('/api/cart/promo', { code: '   ' });
    expect(whitespace.status).toBe(400);
    const whitespaceBody = (await whitespace.json()) as { code: string };
    expect(whitespaceBody.code).toBe('invalid_request');

    // Body that is not valid JSON at all -- express.json parser rejects; must not 500.
    const notJson = await postRaw('/api/cart/promo', 'not-json');
    expect(notJson.status).toBeGreaterThanOrEqual(400);
    expect(notJson.status).toBeLessThan(500);
  });
});

describe('DELETE /api/cart/promo', () => {
  test('is idempotent when no code is active: returns 200 with promo: null', async () => {
    const res = await fetch(`${baseUrl}/api/cart/promo`, { method: 'DELETE' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      promo: { code: string; percent: number } | null;
      items: unknown[];
      totals: { discountCents: number };
    };
    expect(body.promo).toBeNull();
    expect(body.totals.discountCents).toBe(0);
  });
});
