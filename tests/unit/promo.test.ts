import { describe, test, expect } from 'vitest';

import { resolveCode } from '../../src/promo.js';

describe('resolveCode', () => {
  test('FR-2: resolveCode is case-insensitive and echoes canonical casing', () => {
    for (const input of ['welcome10', 'Welcome10', 'WELCOME10', 'WeLcOmE10']) {
      const resolved = resolveCode(input);
      expect(resolved).not.toBeNull();
      expect(resolved?.code).toBe('WELCOME10');
      expect(resolved?.percent).toBe(10);
      expect(resolved?.expired).toBe(false);
    }
  });

  test('trims leading and trailing whitespace before lookup', () => {
    expect(resolveCode('  welcome10  ')?.code).toBe('WELCOME10');
    expect(resolveCode('\tWELCOME10\n')?.code).toBe('WELCOME10');
  });

  test('rejects a code containing internal whitespace as unknown', () => {
    expect(resolveCode('wel come10')).toBeNull();
    expect(resolveCode('WELCOME 10')).toBeNull();
  });

  test('returns null for a code not in the registry', () => {
    expect(resolveCode('BOGUS')).toBeNull();
  });

  test('returns null for an empty or whitespace-only input', () => {
    expect(resolveCode('')).toBeNull();
    expect(resolveCode('   ')).toBeNull();
  });
});
