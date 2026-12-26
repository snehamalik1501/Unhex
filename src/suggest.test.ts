import { expect, test } from 'vitest';
import { Project } from 'ts-morph';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { inspect, suggest } from './suggest.js';

const root = resolve('storefront');
const lodash = createRequire(resolve(root,'package.json'))('lodash');
const project = new Project({tsConfigFilePath:resolve(root,'tsconfig.json')});
function analyse(text:string) {
  const file = project.createSourceFile(resolve(root,'src/example.ts'),text,{overwrite:true});
  return inspect([file],root);
}
const prefix = "import lib from 'lodash'; ";
test('follows the actual cart and checkout callers', () => {
  const report = JSON.parse(suggest(root,true));
  expect(report.skipped).toEqual([]);
  expect(report.candidates).toEqual([{file:'src/cart.ts',line:4,expression:'lodash.uniq(ids)',
    replacement:'[...new Set(ids)]'}]);
},60000);

test('aliases work and unrelated shadowed names are ignored', () => {
  const report = analyse("import {uniq as distinct} from 'lodash'; distinct(['x']); function f(distinct:any){distinct(3)}");
  expect(report.candidates.map(f => f.replacement)).toEqual(["[...new Set(['x'])]"]);
  expect(report.skipped).toEqual([]);
},60000);

test.each([
  ["lib.uniq(['x',,'y'])",'hole'],
  ["lib.uniq([2])",'string'],
  ["declare const ids:any; lib.uniq(ids)",'dense'],
  ["declare const ids:unknown; lib.uniq(ids)",'dense'],
  ["function f(ids:string[]){return lib.uniq(ids)}",'callers'],
  ["function f(ids:string[]){delete ids[0]; return lib.uniq(ids)} f(['a'])",'mutated'],
  ["lib.uniq([], 1)",'single-argument'],
  ["lib.uniq?.([])",'single-argument'],
  ["lib.uniqBy([], String)",'Other lodash'],
  ["lib.uniq([]); lib.map([],String)",'Mixed'],
  ["const Set = class {}; lib.uniq([])",'shadowed'],
])('rejects %s', (code,reason) => {
  const report = analyse(prefix+code);
  expect(report.candidates).toEqual([]);
  expect(report.skipped.length).toBeGreaterThan(0);
  expect(report.skipped.every(f => f.reason && !f.replacement)).toBe(true);
  expect(report.skipped.map(f => f.reason).join(' ')).toContain(reason);
},60000);

test.each([ {ids:[]}, {ids:['a','a']}, {ids:['z','a','b','a','z']}, {ids:['','é','é','E']} ])
('native result matches lodash for $ids', ({ids}) => {
  expect([...new Set(ids)]).toEqual(lodash.uniq(ids));
});
