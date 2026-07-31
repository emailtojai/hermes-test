#!/usr/bin/env node
/**
 * Stubs for migrate / deploy / smoke so deploy.yml runs end to end without
 * real infrastructure. Replace these when you point the pipeline at a real app.
 */
const task = process.argv[2] ?? 'unknown';
const baseUrlFlag = process.argv.indexOf('--base-url');
const baseUrl = baseUrlFlag > -1 ? process.argv[baseUrlFlag + 1] : null;

console.log(`[stub] ${task}${baseUrl ? ` -> ${baseUrl}` : ''}`);

if (task === 'smoke' && process.env.FAIL_SMOKE === '1') {
  console.error('[stub] smoke test failed (FAIL_SMOKE=1)');
  process.exit(1);
}
process.exit(0);
