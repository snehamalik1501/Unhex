import {chromium} from 'playwright-core';
import {dashboard} from '../dist/server.js';
import {advisories} from '../dist/advisories.js';
import {decode} from './reports.js';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const measured=JSON.parse(readFileSync('evidence/week10.json','utf8'));
const folder=mkdtempSync(join(tmpdir(),'unhex-osv-'));
const packages={'':{},'node_modules/lodash':{version:'4.17.20'},
  'node_modules/is-number':{version:'7.0.0'},'node_modules/unknown':{version:'latest'}};
const write=(name,value)=>writeFileSync(join(folder,name),JSON.stringify(value));
write('package.json',{dependencies:{lodash:'4.17.20','is-number':'7.0.0'}});
write('package-lock.json',{lockfileVersion:3,packages});
write('tsconfig.json',{include:['app.ts']});
writeFileSync(join(folder,'app.ts'),"import lodash from 'lodash';");
const server=dashboard([folder],0);
await once(server,'listening');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const open=report=>page.locator('input[type=file]').setInputFiles({
    name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(report))
  });
  const charts=async()=>{
    await page.locator('article path.recharts-rectangle').first().waitFor();
    assert.equal(await page.locator('article').count(),4);
    for(const key of Object.keys(measured.savings)){
      const article=page.locator('[data-metric='+key+']');
      const text=await article.innerText();
      for(const part of ['before','after','savings'])assert.ok(text.includes(measured[part][key].toLocaleString('en-US')));
      const [before,after]=await article.locator('path.recharts-rectangle').evaluateAll(list=>list.map(p=>p.getBBox().width));
      assert.ok(before>0 && Math.abs(after/before-measured.after[key]/measured.before[key])<0.0001);
    }
  };
  await charts();
  const checkbox=page.getByRole('checkbox',{name:/Check advisories/});
  assert.equal(await checkbox.isChecked(),false);
  await checkbox.check();
  await page.getByRole('button',{name:'Scan project'}).click();
  await page.getByText('Completed',{exact:true}).waitFor({timeout:50000});
  assert.equal(await checkbox.isChecked(),false);
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Save JSON'}).click();
  const report=JSON.parse(readFileSync(await (await download).path(),'utf8'));
  assert.equal(report.advisories.status,'available');
  assert.equal(report.advisories.checked,2);
  assert.deepEqual(report.advisories.unknown,['unknown']);
  const id='GHSA-29mw-wpgm-hmr9';
  assert.ok(report.advisories.findings.some(f=>f.id===id && f.version==='4.17.20' && f.fixes.includes('4.17.21')));
  assert.equal(await page.locator('article').count(),0);
  console.log('PASS live OSV lookup, opt-in reset, saved JSON and locked versions');
  await page.goto(pathToFileURL('viewer/dist/Unhex.html').href);
  await page.context().setOffline(true);
  await open(report);
  await page.getByText(id,{exact:true}).waitFor();
  assert.match(await page.locator('.advisories').innerText(),/4\.17\.21/);
  assert.equal(await page.locator('.advisories time').getAttribute('datetime'),report.advisories.checkedAt);
  const offline=await advisories(packages,async()=>{throw Error('offline')});
  await open({...report,advisories:offline});
  await page.getByText(/Advisory lookup unavailable/).waitFor();
  assert.equal(await page.locator('.advisories a').count(),0);
  assert.throws(()=>decode({...measured,savings:{...measured.savings,rawBytes:987654}}));
  await open({...measured,verified:false});
  await page.getByText(/Measurements unavailable/).waitFor();
  await open({...measured,estimates:[{rawBytes:99999},{rawBytes:99999}]});
  await charts();
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(350);
  await charts();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS saved advisory age, offline unavailable, verified chart widths, no added estimates, desktop and mobile');
}finally{
  await browser.close();server.close();
  rmSync(folder,{recursive:true,force:true});
}
