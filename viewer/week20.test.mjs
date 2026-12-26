import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {dashboard} from '../dist/server.js';
import {health} from './health.js';
import {decode} from './reports.js';

const cases=JSON.parse(readFileSync('evidence/week20/storefront.json','utf8'));
const [broken,unused,patch]=cases;
const scan={inventory:broken.inventory,usage:[],unusedCandidates:['is-number']};
const items=data=>decode(data)[0].health.items;
assert.equal(health({}),null);
assert.equal(health({inventory:[]}).total,0);
assert.deepEqual(items(scan).map(i=>i.covered),[0,2,0,0]);
assert.equal(items(scan)[3].matches.length,6);
assert.deepEqual(items({...broken,consistent:false}).map(i=>i.covered),[0,2,0,0]);
assert.equal(health(broken,[broken,broken,{...unused,snapshotSha256:'other'}]).items[3].covered,1);
assert.equal(items({...broken,comparison:{...broken.comparison,verdict:'inconclusive'}})[3].covered,0);
assert.equal(items(patch)[3].covered,0);
assert.throws(()=>decode({...scan,inventory:[...scan.inventory,scan.inventory[0]]}));
assert.equal(decode({...patch,secondPassDiff:'unexpected'})[0].verified,false);
assert.equal(decode({...patch,consistent:false})[0].verified,false);
assert.equal(decode({...patch,verified:false})[0].verified,false);
const advisories={status:'partial',total:8,checked:2,unknown:[],findings:[],checkedAt:new Date().toISOString(),
  checkedVersions:[{name:'lodash',version:'4.17.20',affected:true},{name:'is-number',version:'7.0.0',affected:true}]};
const checked=items({...scan,advisories})[2];
assert.equal(checked.covered,1);
assert.deepEqual(checked.matches,['is-number']);
assert.equal(items({...scan,advisories:{...advisories,status:'unavailable',checked:0,checkedAt:null,checkedVersions:[]}})[2].covered,0);
console.log('PASS coverage, missing evidence, snapshots, inconclusive trials, direct versions and patch consistency');

const server=dashboard(['storefront'],0);
await once(server,'listening');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  const base='http://127.0.0.1:'+server.address().port;
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base+'/'))errors.push(r.url())});
  const button=name=>page.getByRole('button',{name,exact:true});
  const text=selector=>page.locator(selector).innerText();
  let trial=0;
  const open=async data=>{
    const name='trial-'+(++trial)+'.json';
    await page.locator('input[type=file]').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await page.getByText(name,{exact:true}).waitFor();
  };
  for(const url of [base,pathToFileURL('viewer/dist/Unhex.html').href]){
    if(url!==base)await page.context().setOffline(true);
    await page.goto(url);
    await page.locator('.existing').waitFor();
    assert.deepEqual(await page.locator('.fraction').allInnerTexts(),['1 / 6','1 / 2','0 / 1','4 / 6']);
    assert.deepEqual(await page.locator('.scope').allInnerTexts(),[6,2,1,2].map(n=>'Coverage '+n+' / 6'));
    assert.match(await text('.predictions'),/src\/checkout.ts → src\/cart.ts → lodash/);
    assert.match(await text('.grid .error'),/ERR_MODULE_NOT_FOUND/);
    assert.match(await text('.existing'),/legacy delivery estimate[\s\S]*blocked/);
    await page.locator('.compare').click();
    assert.equal(await page.locator('.patch h3').textContent(),'Verified patch');
    assert.match(await text('.patch > pre .addition'),/new Set\(ids\)/);
    assert.match(await text('.patch pre >> nth=0'),/-  return lodash.uniq/);
    assert.deepEqual(await page.locator('.grid tbody tr').nth(2).locator('td').allInnerTexts(),['Load','Passed','Failed','Passed']);
    assert.match(await text('.existing'),/Repeated/);
    await page.locator('.patch summary').click();
    assert.match(await text('.patch'),/package-lock.json/);
    await page.setViewportSize({width:360,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await button('is-number').click();
    assert.match(await text('.empty'),/No source paths/);
    assert.match(await text('.clear'),/No new failures/);
    assert.match(await text('.existing'),/legacy delivery estimate/);
    assert.equal(await page.locator('.grid .error').count(),0);
    await page.setViewportSize({width:1280,height:900});
    console.log('PASS three outcomes, baseline separation, diff and mobile layout in '+(url===base?'dashboard':'offline viewer'));
  }
  await open({...broken,snapshotSha256:'0'.repeat(64)});
  assert.equal(await page.locator('.compare').count(),0);
  await open(broken);
  await page.locator('.compare').waitFor();
  await open({...patch,verified:false,diff:'+ <b>hello</b>'});
  await page.getByText('Unverified patch',{exact:true}).waitFor();
  assert.equal(await page.locator('.patch b').count(),0);
  await open(scan);
  await page.getByText('No repeatable startup trace',{exact:true}).waitFor();
  assert.deepEqual(await page.locator('.fraction').allInnerTexts(),['— / 6','1 / 2','— / 0','6 / 6']);
  await open({...scan,inventory:[],unusedCandidates:[]});
  await page.getByText(/No direct packages declared/).waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS imported evidence, snapshot matching, escaped diff and unknown coverage');
}finally{
  await browser.close();
  server.close();
}
