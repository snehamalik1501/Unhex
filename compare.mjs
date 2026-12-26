import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { sourceGraph } from './dist/graph.js';

const cwd = resolve('storefront');
const tool = resolve('node_modules/dependency-cruiser/bin/dependency-cruise.mjs');
const { modules } = JSON.parse(execFileSync(process.execPath, [tool, '--no-config',
  '--ts-config', 'tsconfig.json', '--do-not-follow', 'node_modules', '--output-type', 'json', 'src'],
  {cwd, encoding:'utf8'}));
const {graph, unresolved} = sourceGraph(cwd);
const ours = [...graph].flatMap(([file, targets]) =>
  [...targets].filter(t => graph.has(t)).map(t => file + ' -> ' + t)).sort();
const theirs = modules.filter(m => m.source.startsWith('src/')).flatMap(m =>
  m.dependencies.filter(d => d.resolved.startsWith('src/')).map(d => m.source + ' -> ' + d.resolved)).sort();
const missing = theirs.filter(e => !ours.includes(e));
const extra = ours.filter(e => !theirs.includes(e));
const failed = modules.flatMap(m => m.dependencies.filter(d => d.couldNotResolve).map(d => d.module));
console.log(JSON.stringify({unhex:ours, dependencyCruiser:theirs, missing, extra,
  unresolved, cruiserUnresolved:failed},null,2));
if (!ours.length || missing.length || extra.length || unresolved.length || failed.length) process.exitCode = 1;
