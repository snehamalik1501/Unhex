import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {dashboard} from '../dist/server.js';

const tmp=()=>{
  const args=['-B','-c',"import pathlib,json;print(json.dumps(sorted(p.name for p in pathlib.Path('/tmp').glob('unhex-*'))))"];
  const win=process.platform==='win32';
  return JSON.parse(execFileSync(win?'wsl.exe':'python3',win?['-d','Ubuntu','--exec','python3',...args]:args,
    {encoding:'utf8',windowsHide:true}));
};
const server=dashboard(['.','storefront','meter'],0);
await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  const token=await page.locator('meta[name=local-session]').getAttribute('content');
  const post=(body,session=token)=>fetch(url+'/api/simulate',{method:'POST',
    headers:{'Content-Type':'application/json','X-Local-Session':session},body:JSON.stringify(body)});
  const valid={project:'1',target:'lodash'};
  assert.equal((await post(valid,'invalid')).status,403);
  assert.equal((await post({...valid,project:'0'})).status,403);
  assert.equal((await post({...valid,target:'vitest'})).status,403);
  for(const extra of [{url:'https://github.com/actions/cache'},{command:'npm test'},{path:'storefront'},
    {profile:'storefront'},{advisories:true},{target:'--help'},{target:'../lodash'},{project:'github:actions/cache'}])
    assert.equal((await post({...valid,...extra})).status,400);
  const button=name=>page.getByRole('button',{name,exact:true});
  const select=page.getByLabel('Approved project');
  const action=button('Simulate Removal');
  const ready=()=>page.waitForFunction(()=>['Failed','Completed','Cancelled'].includes(document.querySelector('.local [role=status]').textContent),null,{timeout:950000});
  await page.getByText(/no trusted simulation profile/).waitFor();
  assert.equal(await action.count(),0);
  await button('Public GitHub').click();
  assert.equal(await action.count(),0);
  await button('Local project').click();
  await select.selectOption('1');
  assert.ok(await action.isDisabled());
  await page.getByPlaceholder('lodash').fill('vitest');
  assert.ok(await action.isDisabled());
  console.log('PASS session, allowlist, unsupported targets, extra inputs, GitHub and read-only project checks');
  const initial=tmp();
  await button('Select lodash for simulation').click();
  await action.click();
  await page.getByText('Running offline checks…',{exact:true}).waitFor({timeout:130000});
  let started=false;
  for(let i=0;i<30&&!started;i++){
    await page.waitForTimeout(300);
    started=tmp().some(name=>!initial.includes(name));
  }
  assert.ok(started,'Runner never created a disposable directory');
  assert.equal((await post(valid)).status,409);
  await button('Cancel job').click();
  await ready();
  assert.equal(await page.locator('.local [role=status]').innerText(),'Cancelled');
  assert.deepEqual(tmp(),initial);
  console.log('PASS cancellation during a real sandbox run and cleanup before releasing job');
  let last;
  for(const [project,profile,target,verdict] of [
    ['1','storefront','lodash','new failures'],['2','meter','lodash','no new failures']
  ]){
    await select.selectOption(project);
    await button('Select '+target+' for simulation').click();
    await action.click();
    await ready();
    assert.equal(await page.locator('.local [role=status]').innerText(),'Completed',await page.locator('body').innerText());
    await page.locator('.safety').waitFor();
    const download=page.waitForEvent('download');
    await button('Save JSON').click();
    last=await (await download).path();
    const report=JSON.parse(readFileSync(last,'utf8'));
    assert.equal(report.profile,profile);
    assert.equal(report.comparison.verdict,verdict);
    assert.equal(report.attempts,2);
    assert.ok(report.consistent&&report.cleanupVerified&&report.originalUnchanged);
    assert.deepEqual(tmp(),initial);
    console.log('PASS dashboard and JSON',profile,target,verdict);
  }
  await page.goto(pathToFileURL('viewer/dist/Unhex.html').href);
  await page.locator('input[type=file]').setInputFiles(last);
  await page.locator('.safety').waitFor();
  assert.equal(await action.count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS offline report display without execution controls');
}finally{await browser.close();server.close()}
