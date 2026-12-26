import { test, expect } from 'vitest';
import { matches } from './report.js';

const baseline = { build: 0, testExit: 1, tests: { old: 'failed', cart: 'passed' } };
test('recognizes the known failure regardless of order', () => {
  expect(matches({ ...baseline, tests: { cart: 'passed', old: 'failed' } }, baseline)).toBe(true);
});
test('rejects missing and changed results', () => {
  expect(matches({ ...baseline, tests: { old: 'failed' } }, baseline)).toBe(false);
  expect(matches({ ...baseline, tests: { old: 'passed', cart: 'failed' } }, baseline)).toBe(false);
});
