import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {satisfies} from 'semver';
import {cycles} from '../../dist/graph.js';

const json=path=>JSON.parse(readFileSync(new URL('../../'+path,import.meta.url),'utf8'));
const evidence=file=>json('evidence/'+file+'.json');
const lock=json('storefront/package-lock.json').packages;
const scan=evidence('week13/storefront');
const measurement=evidence('week10');
assert.ok(measurement.verified && measurement.originalUnchanged);
assert.match(measurement.revision,/^[a-f0-9]{40}$/);
const savings=['rawBytes','gzipBytes','runtimePackages','scanMedianMs'].map((key,i)=>{
  const before=measurement.before[key],after=measurement.after[key];
  assert.ok(Number.isSafeInteger(before)&&Number.isSafeInteger(after)&&before>0&&after>=0);
  assert.equal(before-after,measurement.savings[key]);
  return {label:['Raw bundle','Gzip bundle','Runtime packages','Median scan'][i],unit:['B','B','','ms'][i],before,after};
});
const direct=['lodash','is-number','@types/lodash','@types/node','vitest','typescript'];
const indirect=['undici-types','vite','tinybench'];
assert.deepEqual(Object.keys({...lock[''].dependencies,...lock[''].devDependencies}).sort(),[...direct].sort());
assert.deepEqual(scan.unusedCandidates,['is-number']);
const edges=[['@types/node','undici-types'],['vitest','vite'],['vitest','tinybench']];
for(const [from,to] of edges)assert.ok(Object.hasOwn(lock['node_modules/'+from].dependencies,to));
const paths=evidence('impact').affected.map(row=>row.file);
assert.deepEqual(paths,['src/cart.ts','src/checkout.ts','src/storefront.test.ts']);
assert.ok(measurement.before.installed.includes('lodash@'+lock['node_modules/lodash'].version));
assert.equal(evidence('week5-lodash').candidate.checks.load,'failed');
assert.equal(evidence('week5-unused').comparison.verdict,'no new failures');
assert.equal(evidence('week8').comparison.verdict,'no new failures');
const notes={
  lodash:'cart.ts calls uniq to remove duplicate cart items. Removing lodash without changing that call blocked application loading.',
  'is-number':'No source imports were found. Removal introduced no new test failures. Review scripts and configuration before removing it.',
  '@types/lodash':'Provides TypeScript declarations for lodash. The scanner does not treat missing runtime imports as proof that declarations are unused.',
  '@types/node':'Supplies types for Node.js APIs. It also brings in undici-types.',
  vitest:'Runs the storefront test suite. The delivery estimate test already failed before either removal experiment.',
  typescript:'The build script invokes tsc. Keep this compiler dependency even though there is no runtime import.',
  'undici-types':'Provides HTTP API types through @types/node.',
  vite:'Vitest uses Vite to transform application code for its tests.',
  tinybench:'Benchmarking support pulled in through Vitest.'
};
const items=[...direct,...indirect].map((name,slot)=>{
  const version=lock['node_modules/'+name].version;
  assert.match(version,/^\d+\.\d+\.\d+$/);
  return {name,version,slot,direct:direct.includes(name),dev:!!lock['node_modules/'+name].dev,
    unused:scan.unusedCandidates.includes(name),note:notes[name],
    files:name==='lodash'?paths:name==='vitest'?['src/storefront.test.ts']:[]};
});
// A controlled example for demonstrating cycles without changing the storefront.
const fixture=[
  ['lodash','4.17.20',0,'This exact version matches the advisory used in the Week 16 regression test.'],
  ['cart-kit','1.0.0',4,'This example package imports price-kit, which imports cart-kit in return.'],
  ['price-kit','1.1.0',7,'Moving shared calculations to a separate module would break this example cycle.'],
  ['format-kit','2.0.0',2,'A direct package with no source imports in this fixture.']
].map(([name,version,slot,note])=>({name,version,slot,note,direct:name!=='price-kit',unused:name==='format-kit',files:[]}));

function sample(title,items,edges,initial){
  const graph=new Map(items.map(p=>[p.name,new Set()]));
  for(const [from,to] of edges)graph.get(from).add(to);
  const groups=cycles(graph);
  for(const pkg of items){
    pkg.cycle=groups.find(group=>group.includes(pkg.name))??[];
    pkg.affected=pkg.name==='lodash'&&satisfies(pkg.version,'>=4.0.0 <4.17.21');
    pkg.parents=edges.filter(([,to])=>to===pkg.name).map(([from])=>from);
  }
  return {title,items,initial,edges};
}
export const reports={
  storefront:{...sample('Storefront',items,edges,'lodash'),revision:measurement.revision,savings},
  cycle:sample('Cycle fixture',fixture,[['cart-kit','price-kit'],['price-kit','cart-kit']],'cart-kit')
};
