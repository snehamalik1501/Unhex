import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {chromium} from 'playwright-core';
import pg from 'pg';
import {historyURL} from '../scripts/history-db.mjs';
import {dashboard} from '../dist/server.js';
import {history,localKey} from '../dist/history.js';

const url=historyURL();
assert.ok(url,'Run npm run history:setup first');
const cwd=realpathSync(mkdtempSync(join(tmpdir(),'unhex-review-')));
const file=name=>join(cwd,name);
const env={...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:file('no-config'),
  GIT_AUTHOR_DATE:'2026-01-01T00:00:00Z',GIT_COMMITTER_DATE:'2026-01-01T00:00:00Z'};
const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=test@example.invalid',...args],
  {cwd,env,windowsHide:true,encoding:'utf8'}).trim();
function fixture(added){
  const dependencies=added?{'is-number':'7.0.0',lodash:'4.17.21'}:{'is-number':'7.0.0'};
  const save=(name,data)=>writeFileSync(file(name),JSON.stringify(data));
  const script='node marker.js';
  save('package.json',{name:'fixture',dependencies,scripts:{install:script,postinstall:script,test:script,build:script}});
  save('package-lock.json',{lockfileVersion:3,packages:{'':{dependencies},
    ...Object.fromEntries(Object.entries(dependencies).map(([name,version])=>['node_modules/'+name,{version}]))}});
  save('tsconfig.json',{include:['main.ts']});
  writeFileSync(file('marker.js'),"require('node:fs').writeFileSync('EXECUTED','unexpected')");
  writeFileSync(file('main.ts'),"import 'is-number'; import './marker.js';");
  git('add','--','main.ts','package.json','package-lock.json','marker.js','tsconfig.json');
  git('commit','-qm',added?'add lodash':'base');
  return git('rev-parse','HEAD');
}

let browser,server;
try{
  git('init','-q','--template=');
  const base=fixture(false);
  server=dashboard([cwd],0,url);
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin);
  const token=await page.locator('meta[name=local-session]').getAttribute('content');
  const api=path=>fetch(origin+'/api/history'+path,{headers:{'X-Local-Session':token}});
  assert.equal((await fetch(origin+'/api/history')).status,403);
  const button=name=>page.getByRole('button',{name,exact:true});
  async function scan(){
    await button('Scan project').click();
    await page.waitForFunction(()=>['Failed','Completed'].includes(document.querySelector('.local [role=status]').textContent),null,{timeout:130000});
    assert.equal(await page.getByRole('alert').count(),0,await page.locator('body').innerText());
  }
  await scan();
  const head=fixture(true);
  await scan();
  await page.reload();
  await page.getByRole('button',{name:/Scan history/}).click();
  await button('Compare scans').click();
  await page.getByText('1 added · 0 removed · 0 changed').waitFor();
  assert.match(await page.locator('.delta').innerText(),/lodash/);
  assert.equal(await page.locator('.delta tbody td').nth(2).innerText(),'—');
  assert.match(await page.locator('.delta tbody td').nth(3).innerText(),/4\.17\.21/);
  await button('Swap scans').click();
  await page.getByText('0 added · 1 removed · 0 changed').waitFor();
  assert.match(await page.locator('.delta tbody td').nth(2).innerText(),/4\.17\.21/);
  await button('Swap scans').click();
  await page.getByText('1 added · 0 removed · 0 changed').waitFor();
  await button('Open baseline').click();
  await page.locator('.filename').filter({hasText:base.slice(0,10)}).waitFor();
  await button('Open selected').click();
  await page.locator('.filename').filter({hasText:head.slice(0,10)}).waitFor();
  await button('lodash').click();
  const {runs}=await (await api('')).json();
  const [second,first]=runs.filter(r=>r.project===localKey(cwd));
  assert.equal(first.revision.split('+')[0],base);
  assert.equal(second.revision.split('+')[0],head);
  assert.ok(Date.parse(second.createdAt));
  assert.equal(second.toolVersion,JSON.parse(readFileSync('package.json')).version);
  assert.equal((await api('/compare?before='+first.id+'&after='+first.id)).status,400);
  assert.equal((await api('/bad-id')).status,404);
  const fresh=history(url,[cwd]),restricted=history(url,[]);
  try{
    assert.equal(await restricted.load(first.id),null);
    assert.ok((await fresh.load(second.id)).report.unusedCandidates.includes('lodash'));
    assert.equal((await fresh.compare(first.id,second.id)).added[0].name,'lodash');
  }finally{await fresh.close();await restricted.close()}
  assert.deepEqual(errors,[]);
  console.log('PASS PostgreSQL persistence, authorized history, two revisions, browser comparison and report reopening');

  const summary=file('summary.md');
  execFileSync(process.execPath,[resolve('dist/pr.js')],{cwd,windowsHide:true,env:{
    ...env,BASE_SHA:base,HEAD_SHA:head,GITHUB_STEP_SUMMARY:summary
  }});
  const artifact=file('dependency-review.json');
  const result=JSON.parse(readFileSync(artifact));
  assert.equal(result.before.revision,base);
  assert.equal(result.after.revision,head);
  assert.deepEqual(result.changes.added.map(d=>d.name),['lodash']);
  assert.match(readFileSync(summary,'utf8'),/Added \(1\).*lodash/);
  assert.equal(existsSync(file('EXECUTED')),false);
  assert.equal(existsSync(file('node_modules')),false);
  const workflow=readFileSync('.github/workflows/dependency-review.yml','utf8');
  assert.match(workflow,/permissions:\s+contents: read\s+jobs:/);
  assert.doesNotMatch(workflow,/write-all|: write|secrets\.|checkout[^\n]*head\.sha/i);
  assert.match(workflow,/npm ci --ignore-scripts/);
  assert.match(workflow,/ref: \$\{\{ github.event.pull_request.base.sha \}\}/);
  assert.equal(workflow.match(/uses: actions\/[\w-]+@[a-f0-9]{40}/g)?.length,3);
  assert.ok(workflow.indexOf('npm ci')<workflow.indexOf('git fetch'));
  if(process.argv.includes('--evidence')){
    mkdirSync('evidence/week17',{recursive:true});
    for(const name of ['dependency-review.json','summary.md'])copyFileSync(file(name),'evidence/week17/'+name);
  }
  console.log('PASS trusted PR scan, one added dependency, no submitted scripts, summary and JSON without GitHub credentials');
}finally{
  await browser?.close();server?.close();
  const db=new pg.Client({connectionString:url});
  try{
    await db.connect();
    await db.query('DELETE FROM "ScanRun" WHERE "project"=$1',[localKey(cwd)]);
  }finally{await db.end();rmSync(cwd,{recursive:true,force:true})}
}
