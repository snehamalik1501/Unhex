import { expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { packageReport } from './output.js';
import { simulate } from './sandbox.js';

vi.mock('./sandbox.js', () => ({simulate:vi.fn()}));
test('terminal distinguishes the old test from a new load error and blocked suite', () => {
  vi.mocked(simulate).mockReturnValue(JSON.parse(readFileSync('evidence/week5-lodash.json','utf8')));
  const text = packageReport(resolve('storefront'),'lodash',true,false);
  expect(text).toContain('src/checkout.ts -> src/cart.ts -> lodash');
  expect(text).toContain('Existing: test: src/storefront.test.ts :: legacy delivery estimate');
  expect(text).toContain('New: load: Error [ERR_MODULE_NOT_FOUND]');
  expect(text).toContain('tests blocked');
  expect(text).toContain('Next: Keep lodash');
},60000);
