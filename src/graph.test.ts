import { expect, test } from 'vitest';
import { resolve } from 'node:path';
import { cycles, impact, shortestPaths, type Graph } from './graph.js';
import { lockImpact } from './lock.js';

test('storefront paths exclude account and distinguish unused package', () => {
  const root = resolve('storefront');
  const result = impact(root,'lodash');
  expect(result.unresolved).toEqual([]);
  expect(result.affected.map(a => a.path)).toEqual([
    ['src/cart.ts','lodash'],
    ['src/checkout.ts','src/cart.ts','lodash'],
    ['src/storefront.test.ts','src/checkout.ts','src/cart.ts','lodash']
  ]);
  expect(impact(root,'is-number').affected).toEqual([]);
}, 60000);

test('Tarjan marks cycles and self-loops, BFS takes the shorter branch once', () => {
  const graph: Graph = new Map([
    ['a',new Set(['b','c'])], ['b',new Set(['a','d'])],
    ['c',new Set(['pkg'])], ['d',new Set(['c'])], ['self',new Set(['self'])]
  ]);
  expect(cycles(graph)).toEqual([['a','b'],['self']]);
  const paths = shortestPaths(graph,'pkg');
  expect(paths).toHaveLength(4);
  expect(paths.find(p => p.file === 'a')?.path).toEqual(['a','c','pkg']);
  expect(shortestPaths(graph,'missing')).toEqual([]);
});

test('shared transitives survive, private nested copies do not', () => {
  const result = lockImpact({
    '':{dependencies:{a:'1',b:'1'}},
    'node_modules/a':{dependencies:{shared:'1',private:'1'}},
    'node_modules/b':{dependencies:{shared:'1'}},
    'node_modules/shared':{dependencies:{leaf:'1'}},
    'node_modules/leaf':{},
    'node_modules/a/node_modules/private':{}
  },'a');
  expect(result.retained).toEqual(['node_modules/leaf','node_modules/shared']);
  expect(result.unreachable).toEqual(['node_modules/a','node_modules/a/node_modules/private']);
});

test('a second path can retain the target itself', () => {
  const result = lockImpact({
    '':{dependencies:{a:'1',b:'1'}},
    'node_modules/a':{dependencies:{b:'1'}},
    'node_modules/b':{dependencies:{a:'1'}}
  },'a');
  expect(result.targetStillReachable).toBe(true);
  expect(result.unreachable).toEqual([]);
});
