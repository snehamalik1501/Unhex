import assert from 'node:assert/strict';
import {once} from 'node:events';
import {execFileSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import pg from 'pg';
import {dashboard} from '../dist/server.js';
import {history,localKey} from '../dist/history.js';
import {historyURL} from '../scripts/history-db.mjs';

const url=historyURL();
assert.ok(url,'Run npm run history:setup first');
const root=realpathSync(mkdtempSync(join(tmpdir(),'unhex-export-')));
const output=process.argv.includes('--samples')?'tmp/pdfs':join(root,'exports');
mkdirSync(output,{recursive:true});
mkdirSync(join(root,'src'));
copyFileSync('storefront/src/cart.ts',join(root,'src/cart.ts'));
for(const name of ['package.json','package-lock.json','tsconfig.json'])copyFileSync('storefront/'+name,join(root,name));
const key=localKey(root),other=localKey(join(root,'another'));
const store=history(url,[root]),read=name=>JSON.parse(readFileSync(name,'utf8'));
const [removal]=read('evidence/week20/storefront.json');
const snapshot=i=>({revision:'test-revision-'+i,direct:removal.inventory,
  report:{usage:removal.usage,inventory:removal.inventory,unusedCandidates:['is-number']}});
let server,browser;
try{
  const rows=[];
  for(let i=0;i<7;i++)rows.push(await store.save(key,'Test project',snapshot(i)));
  const outside=await store.save(other,'Unrelated',snapshot(8));
  server=dashboard([root],0,url);
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('blob:'))errors.push(r.url())});
  await page.goto(origin);
  const token=await page.locator('meta[name=local-session]').getAttribute('content');
  const api=(path,method='GET',data)=>fetch(origin+'/api/'+path,{method,
    headers:{'X-Local-Session':token,'Content-Type':'application/json'},body:JSON.stringify(data)});
  assert.equal((await fetch(origin+'/api/history/'+rows[0].id,{method:'DELETE'})).status,403);
  assert.equal((await api('history/'+outside.id,'DELETE')).status,404);
  assert.equal((await api('history/'+outside.id+'/retention','PUT',{keep:5})).status,404);
  assert.equal((await api('history/'+rows[0].id+'/retention','PUT',{keep:0})).status,400);
  assert.equal((await api('export/pdf','POST',{})).status,400);
  const button=name=>page.getByRole('button',{name,exact:true});
  async function download(stem){
    for(const ext of ['json','pdf']){
      const pending=page.waitForEvent('download',{timeout:65000});
      await button('Export '+ext.toUpperCase()).click();
      const file=await pending;
      await file.saveAs(join(output,stem+'.'+ext));
    }
    return read(join(output,stem+'.json'));
  }
  assert.deepEqual(await download('storefront'),removal);
  const open=async (stem,data)=>{
    await page.locator('input[type=file]').setInputFiles({name:stem+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await page.getByText(stem+'.json',{exact:true}).waitFor();
    assert.deepEqual(await download(stem),data);
  };
  const long=structuredClone(removal);
  long.revision='synthetic-pagination-test';
  long.affected=Array.from({length:42},(_,i)=>{
    const file='src/module-'+i+'/'+'deeply-nested/'.repeat(12)+'unbroken'.repeat(16)+'-end-'+i+'.ts';
    return {file,kind:'indirect',path:[file,'src/cart.ts','lodash']};
  });
  const date='2025-09-29T21:12:31Z';
  long.advisories={status:'partial',checked:1,total:2,unknown:[],checkedAt:date,findings:[
    {name:'lodash',version:'4.17.20',id:'GHSA-29mw-wpgm-hmr9',modified:date,details:true,ranges:['>=4.0.0 <4.17.21'],fixes:['4.17.21']}
  ]};
  await open('long',long);
  await open('measurements',read('evidence/week10.json'));
  await page.getByRole('button',{name:/Scan history/}).click();
  const select=page.getByLabel('Selected scan');
  await select.selectOption(rows[2].id);
  await button('Open selected').click();
  await page.locator('.filename').filter({hasText:'test-revis'}).waitFor();
  assert.equal((await download('saved')).revision,rows[2].revision);
  await button('Delete selected').click();
  await button('Cancel').click();
  assert.ok(await store.load(rows[2].id));
  await button('Delete selected').click();
  await button('Confirm deletion').click();
  await page.getByText('Selected scan deleted.').waitFor();
  assert.equal(await store.load(rows[2].id),null);
  assert.equal((await api('history/'+rows[2].id,'DELETE')).status,404);
  const ids=async()=>(await store.list()).filter(r=>r.project===key).map(r=>r.id);
  const remaining=rows.filter((_,i)=>i!==2).map(r=>r.id).reverse();
  assert.deepEqual(await ids(),remaining);
  await page.getByLabel('Report retention').selectOption('5');
  await button('Save retention').click();
  assert.deepEqual(await ids(),remaining);
  await button('Apply retention').click();
  await page.getByText(/Retention saved/).waitFor();
  assert.deepEqual(await ids(),remaining.slice(0,5));
  const newest=await store.save(key,'Test project',snapshot(9));
  assert.deepEqual(await ids(),[newest.id,...remaining.slice(0,4)]);
  await page.reload();
  await page.getByRole('button',{name:/Scan history/}).click();
  await select.selectOption(newest.id);
  assert.equal(await page.getByLabel('Report retention').inputValue(),'5');
  await page.setViewportSize({width:360,height:800});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal((await api('history/'+newest.id+'/retention','PUT',{keep:null})).status,200);
  await store.save(key,'Test project',snapshot(10));
  assert.equal((await ids()).length,6);
  const check=history(url,[join(root,'another')]);
  try{assert.equal((await check.load(outside.id)).revision,outside.revision)}finally{await check.close()}
  assert.deepEqual(errors,[]);
  console.log('PASS deletion, cancellation, project scope, retention, reload, pruning on save and unlimited history');
  const offline=await browser.newPage({offline:true});
  await offline.goto(pathToFileURL('viewer/dist/Unhex.html').href);
  await offline.emulateMedia({media:'print'});
  await offline.evaluate(()=>{window.print=()=>{
    window.captured={report:document.querySelector('.paper').innerText,hidden:getComputedStyle(document.querySelector('main')).display};
  }});
  await offline.getByRole('button',{name:'Print to PDF'}).click();
  const printed=await offline.evaluate(()=>window.captured);
  assert.equal(printed.hidden,'none');
  assert.match(printed.report,/ERR_MODULE_NOT_FOUND/);
  assert.equal(await offline.locator('.paper').count(),0);
  console.log('PASS offline print layout and return to viewer');
  const bundled=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe');
  const python=process.env.PDF_PYTHON||(existsSync(bundled)?bundled:process.platform==='win32'?'py':'python3');
  execFileSync(python,['scripts/check-pdf.py',output],{stdio:'inherit',windowsHide:true});
}finally{
  await browser?.close();server?.close();await store.close();
  const client=new pg.Client({connectionString:url});
  try{
    await client.connect();
    await client.query('DELETE FROM "ScanRun" WHERE project IN ($1,$2)',[key,other]);
    await client.query('DELETE FROM "ScanRetention" WHERE project IN ($1,$2)',[key,other]);
  }finally{await client.end();rmSync(root,{recursive:true,force:true})}
}
