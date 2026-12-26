import { isDeepStrictEqual } from 'node:util';

export type Results = { build: number; testExit: number; tests: Record<string,string> };
export function matches(actual: Results, expected: Results) {
  return actual.build === expected.build && actual.testExit === expected.testExit &&
    isDeepStrictEqual(actual.tests, expected.tests);
}
