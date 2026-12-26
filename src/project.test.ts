import {afterEach, beforeEach, expect, test} from 'vitest';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkProject,scan} from './scan.js';
import {sourceGraph} from './graph.js';

let root:string;
const save = (name:string,content:string)=>writeFileSync(join(root,name),content);
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'npm sample '));
  save('package.json','{"name":"demo","dependencies":{"legacy-lib":"1","typescript":"5","tool":"1"},"scripts":{"build":"tsc && my-cli"}}');
  save('package-lock.json','{"lockfileVersion":2,"packages":{"":{},"node_modules/tool":{"bin":{"my-cli":"bin.js"}}}}');
  save('tsconfig.json','{ /* comments supported */ "compilerOptions":{"noLib":true,"types":[]}, "include":["*.ts"] }');
  save('main.ts',"import old = require('legacy-lib'); old.run();\nnamespace N {export const x = 2;} import alias = N.x;");
});
afterEach(()=>rmSync(root,{recursive:true,force:true}));
test('external import assignment, internal alias and script binaries',()=>{
  const result=scan(root);
  expect(result.usage.filter(r=>r.kind==='import').map(r=>[r.package,r.local])).toEqual([['legacy-lib','old']]);
  expect(result.scriptOnly.map(r=>r.command)).toEqual(['my-cli','tsc']);
  expect(result.unusedCandidates).toEqual([]);
  expect([...sourceGraph(root).graph.get('main.ts')!]).toEqual(['legacy-lib']);
});
test.each([
  ['package.json','{','Invalid JSON'],
  ['package.json','{"workspaces":["packages/*"]}','workspaces'],
  ['package-lock.json','{}','lockfile version'],
  ['yarn.lock','','competing'],
  ['npm-shrinkwrap.json','{}','competing'],
  ['tsconfig.json','{','tsconfig.json'],
  ['tsconfig.json','{"references":[{"path":"./lib"}]}','project references']
])('reject unsupported input %s %s',(name,text,msg)=>{
  save(name,text);
  expect(()=>checkProject(root)).toThrow(msg);
});
test('reject files and missing root metadata',()=>{
  expect(()=>checkProject(join(root,'main.ts'))).toThrow('directory');
  rmSync(join(root,'package-lock.json'));
  expect(()=>checkProject(root)).toThrow('Missing package-lock.json');
});
