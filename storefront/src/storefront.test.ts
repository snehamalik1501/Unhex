import { test, expect } from 'vitest';
import { checkout } from './checkout.js';
import { account } from './account.js';

test('checkout preserves first occurrence', () => {
  expect(checkout(['b', 'a', 'b']).items).toEqual(['b', 'a']);
});
test('empty cart stays empty', () => {
  expect(checkout([]).items).toEqual([]);
});
test('account shows the customer', () => {
  expect(account('Jo')).toBe('Welcome, Jo');
});
test('legacy delivery estimate', () => {
  // Deliberate pre-existing regression for comparison in later experiments.
  expect(3).toBe(2);
});
