import {chromium} from 'playwright-core';
import {dashboard} from '../dist/server.js';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const {projects}=JSON.parse(readFileSync('evidence/week13/imports.json','utf8'));
const server=dashboard(['storefront'],0);
await once(server,'listening');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const button=name=>page.getByRole('button',{name,exact:true});
  await button('Public GitHub').click();
  const url=page.getByLabel('Repository URL');
  const ref=page.getByLabel('Branch, tag or commit');
  async function run(){
    await button('Scan GitHub').click();
    await page.waitForFunction(()=>['Completed','Failed'].includes(document.querySelector('.local [role=status]').textContent),null,{timeout:130000});
  }
  await url.fill('https://example.com/actions/cache');
  await run();
  assert.match(await page.getByRole('alert').innerText(),/public repository URL/);
  for(const project of projects){
    const repo='actions/'+project.name;
    await url.fill('https://github.com/'+repo);
    await ref.fill(project.name==='cache'?'v4.2.3':project.revision);
    await run();
    if(await page.getByRole('alert').count())throw Error(await page.getByRole('alert').innerText());
    assert.equal(await page.locator('.revision a').innerText(),project.revision);
    const download=page.waitForEvent('download');
    await button('Save JSON').click();
    const file=await download;
    const data=JSON.parse(readFileSync(await file.path(),'utf8'));
    assert.equal(data.github.repo,repo);
    assert.equal(data.github.revision,project.revision);
    const sites=[...new Set(data.usage.filter(item=>item.kind!=='reference' && item.file.startsWith('src/'))
      .map(item=>item.file+':'+item.line+' '+item.specifier))].sort();
    assert.deepEqual(sites,project.expected);
    const first=data.usage[0];
    const link='https://github.com/'+repo+'/blob/'+project.revision+'/'+first.file+'#L'+first.line;
    assert.equal(await page.locator('a.loc').first().getAttribute('href'),link);
    await page.locator('input[type=file]').setInputFiles(await file.path());
    await page.getByRole('button',{name:'Save JSON'}).waitFor({state:'hidden'});
    assert.equal(await page.locator('a.loc').first().getAttribute('href'),link);
    console.log('PASS',repo,project.revision,sites.length,'labelled imports',link);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close()}
