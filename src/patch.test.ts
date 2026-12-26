import { test, expect } from 'vitest';
import { Project } from 'ts-morph';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { plan, transform } from './patch.js';

const root = resolve('storefront');
test('plans a source-only change in memory and confirms an empty second pass', () => {
  const file = resolve(root,'src/cart.ts');
  const original = readFileSync(file,'utf8');
  const patch = plan(root);
  expect(patch.count).toBe(1);
  expect(patch.before).toBe(original);
  expect(patch.after).toContain('return [...new Set(ids)];');
  expect(patch.after).not.toContain('lodash');
  expect(readFileSync(file,'utf8')).toBe(original);
},60000);

test('other references preserve the entire import and source', () => {
  const project = new Project({tsConfigFilePath:resolve(root,'tsconfig.json')});
  const cart = project.getSourceFileOrThrow(resolve(root,'src/cart.ts'));
  cart.addStatements('export const extra = lodash.map;');
  const text = cart.getFullText();
  expect(() => transform(project.getSourceFiles(),cart,root)).toThrow(/Mixed|Other lodash/);
  expect(cart.getFullText()).toBe(text);
},60000);

test('two calls on one line are each replaced once, preserving unrelated text', () => {
  const project = new Project({tsConfigFilePath:resolve(root,'tsconfig.json')});
  const cart = project.getSourceFileOrThrow(resolve(root,'src/cart.ts'));
  cart.replaceWithText("import {uniq as u} from 'lodash';\nconst a=u(['x']), b=u([]); // u([])\n");
  expect(transform([cart],cart,root)).toBe(2);
  const changed = cart.getFullText();
  expect(changed).toContain("const a=[...new Set(['x'])], b=[...new Set([])]; // u([])");
  expect(transform([cart],cart,root)).toBe(0);
  expect(cart.getFullText()).toBe(changed);
},60000);
