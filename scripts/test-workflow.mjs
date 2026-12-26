import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {load} from 'js-yaml';

const workflow='.github/workflows/dependency-review.yml';
const spec=load(readFileSync(workflow,'utf8'));
const job=spec.jobs.scan;
assert.deepEqual(spec.permissions,{contents:'read'});
assert.ok(spec.on.pull_request_target);
assert.equal(job.permissions,undefined);
const [checkout,setup,compile,fetchHead,scan,upload]=job.steps;
assert.equal(job.steps.length,6);
assert.equal(checkout.with.ref,'${{ github.event.pull_request.base.sha }}');
assert.equal(checkout.with['persist-credentials'],false);
assert.equal(setup.with['package-manager-cache'],false);
assert.match(upload.uses,/^actions\/upload-artifact@[0-9a-f]{40}$/);
assert.equal(upload.with.path,'dependency-review.json');
assert.equal(upload.with['if-no-files-found'],'error');
assert.equal(compile.run.trim(),'npm ci --ignore-scripts --no-audit --no-fund\nnode node_modules/typescript/bin/tsc --project tsconfig.review.json');
assert.equal(scan.run,'node --max-old-space-size=768 dist/pr.js');

const temp=mkdtempSync(join(tmpdir(),'unhex-workflow-'));
const origin=join(temp,'origin'),runner=join(temp,'runner');
const summary=join(temp,'summary.md');
const read=path=>readFileSync(path,'utf8');
const env={
  PATH:process.env.PATH,HOME:temp,GIT_CONFIG_GLOBAL:join(temp,'empty-config'),GIT_CONFIG_NOSYSTEM:'1',
  GIT_TERMINAL_PROMPT:'0',npm_config_prefer_offline:'true',
  GIT_AUTHOR_DATE:'2026-01-01T00:00:00Z',GIT_COMMITTER_DATE:'2026-01-01T00:00:00Z'
};
for(const key of ['SystemRoot','ComSpec','PATHEXT','TEMP','TMP','APPDATA','LOCALAPPDATA','ProgramFiles'])
  if(process.env[key])env[key]=process.env[key];
const cmd=(cwd,exe,args,extra={})=>execFileSync(exe,args,{
  cwd,env:{...env,...extra},windowsHide:true,encoding:'utf8',timeout:240000,stdio:['ignore','pipe','pipe']
}).trim();
const git=(cwd,...args)=>cmd(cwd,'git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',...args]);
const bash=process.platform==='win32'?resolve(git(temp,'--exec-path'),'../../../bin/bash.exe'):'bash';
const run=(step,extra={})=>cmd(runner,bash,['--noprofile','--norc','-e','-o','pipefail','-c',step.run],extra);

try{
  mkdirSync(origin);
  git(origin,'init','--template=','-qb','base');
  mkdirSync(join(origin,'src'));
  for(const path of ['package.json','package-lock.json','tsconfig.json','tsconfig.review.json',
    'src/pr.ts','src/changes.ts','src/project.ts','src/scan.ts','src/github.ts','src/advisories.ts'])
    copyFileSync(path,join(origin,path));
  git(origin,'add','.');
  git(origin,'commit','-qm','trusted tooling');
  const base=git(origin,'rev-parse','HEAD');
  git(origin,'switch','-qc','fixture');
  const manifest=JSON.parse(read(join(origin,'package.json')));
  const lock=JSON.parse(read(join(origin,'package-lock.json')));
  const name='is-number';
  assert.ok(!Object.hasOwn(manifest.dependencies,name));
  manifest.dependencies[name]='7.0.0';
  lock.packages[''].dependencies[name]='7.0.0';
  lock.packages['node_modules/'+name]={version:'7.0.0'};
  manifest.scripts={preinstall:'node marker.cjs',install:'node marker.cjs',build:'node marker.cjs',test:'node marker.cjs'};
  const write=(path,value)=>writeFileSync(join(origin,path),value);
  write('package.json',JSON.stringify(manifest));
  write('package-lock.json',JSON.stringify(lock));
  write('marker.cjs',"require('node:fs').writeFileSync('EXECUTED','unexpected')");
  write('src/added.ts',"import 'is-number';\n");
  write('.gitattributes','package.json export-ignore\nsrc/added.ts export-ignore\n');
  mkdirSync(join(origin,'dist'));
  write('dist/pr.js',"throw Error('Submitted runner was executed');");
  git(origin,'add','.');
  git(origin,'commit','-qm','fixture head');
  const head=git(origin,'rev-parse','HEAD');
  git(origin,'update-ref','refs/pull/17/head',head);

  git(temp,'clone','--template=','--depth=1','--branch','base','--single-branch',pathToFileURL(origin).href,runner);
  assert.equal(git(runner,'rev-parse','HEAD'),base);
  run(compile);
  console.log('PASS clean base install and compilation using the workflow commands');
  const inputs={PR_NUMBER:'17',READ_TOKEN:'local-fixture',BASE_SHA:base,HEAD_SHA:head};
  run(fetchHead,inputs);
  assert.equal(git(runner,'rev-parse','FETCH_HEAD'),head);
  assert.throws(()=>run(fetchHead,{...inputs,HEAD_SHA:base}),e=>e.status===1);
  assert.equal(git(runner,'rev-parse','HEAD'),base);
  assert.equal(existsSync(join(runner,'marker.cjs')),false);
  console.log('PASS read-only local pull ref, pinned commit checks and stale SHA rejection');
  run(scan,{BASE_SHA:base,HEAD_SHA:head,GITHUB_STEP_SUMMARY:summary});
  const result=JSON.parse(read(join(runner,upload.with.path)));
  assert.equal(result.before.revision,base);
  assert.equal(result.after.revision,head);
  assert.deepEqual(result.changes.added.map(d=>d.name),[name]);
  assert.equal(result.after.importCount,result.before.importCount+1);
  assert.ok(!result.after.unusedCandidates.includes(name));
  assert.match(read(summary),/Added \(1\).*is-number/);
  for(const folder of [origin,runner])assert.equal(existsSync(join(folder,'EXECUTED')),false);
  console.log('PASS tracked files included despite export-ignore, trusted scanner, summary and artifact');
}finally{
  rmSync(temp,{recursive:true,force:true,maxRetries:5});
}
