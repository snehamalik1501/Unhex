import {chromium} from 'playwright-core';
import {dashboard} from '../../dist/server.js';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const server=dashboard(['storefront'],0);
await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port+'/demo';
const file=resolve('viewer/dist/Unhex-Demo.html');
const html=readFileSync(file,'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
  const result=await fetch(url);
  assert.equal(result.status,200);
  assert.equal(await result.text(),html);
  assert.ok(html.includes("connect-src 'none'"));
  assert.doesNotMatch(html,/X-Local-Session|local-session|\/api\/(scan|history|github)|postgresql:|[A-Z]:[\\/]Users/i);
  assert.equal((await fetch(new URL('/api/history',url))).status,403);
  const errors=[],outbound=[];
  async function page(width,offline=false){
    const p=await browser.newPage({viewport:{width,height:900},offline});
    p.setDefaultTimeout(9000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{
      if(!r.isNavigationRequest()||![url,pathToFileURL(file).href].includes(r.url().split('#')[0]))outbound.push(r.url().slice(0,100));
    });
    return p;
  }
  const p=await page(1360);
  const button=name=>p.getByRole('button',{name,exact:true});
  const search=p.getByRole('searchbox'),details=p.locator('.identity h3');
  const project=p.getByLabel('Sample project');
  await p.goto(url);
  await p.locator('.react-flow__edge').first().waitFor();
  assert.equal(await p.locator('.react-flow__node').count(),10);
  assert.deepEqual(await p.locator('.metric-value').allTextContents(),['6','1','0of 1 checked','25.9 KiB']);
  assert.equal(await p.locator('input[type=file]').count(),0);
  await p.keyboard.press('/');
  assert.ok(await search.evaluate(el=>document.activeElement===el));
  await p.keyboard.type('no-such-package');
  await p.getByText('No matching packages').waitFor();
  await p.keyboard.press('Escape');
  await p.getByRole('button',{name:/^is-number 7/}).waitFor();
  for(let i=0;i<20;i++){
    await p.keyboard.press('Tab');
    if(await p.evaluate(()=>document.activeElement.dataset.id==='is-number'))break;
  }
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.id),'is-number');
  await p.keyboard.press('Enter');
  await p.waitForFunction(()=>document.querySelector('.identity h3')?.textContent==='is-number');
  await button('Table').click();
  await button('Direct').click();
  assert.equal(await p.locator('tbody tr').count(),6);
  await button('Indirect').click();
  assert.equal(await p.locator('tbody tr').count(),3);
  await search.fill('VITE');
  assert.equal(await p.locator('tbody tr').count(),1);
  await button('vite').press('Space');
  assert.equal(await details.innerText(),'vite');
  const saved=p.url();
  await p.reload();
  assert.equal(await details.innerText(),'vite');
  assert.equal(await p.locator('tbody tr').count(),3);
  assert.ok(!saved.includes('VITE'));
  await button('Dark theme').click();
  await p.reload();
  await p.waitForSelector('html[data-theme=dark]');
  await button('Graph').click();
  await project.selectOption('cycle');
  await p.locator('.highlight .node.loop').first().waitFor();
  assert.equal(await p.locator('.node.loop').count(),2);
  assert.ok((await p.locator('.metric-value').allTextContents())[2].startsWith('1'));
  await button('Highlight cycles').click();
  assert.equal(await p.locator('.highlight .node.loop').count(),0);
  await button('Highlight cycles').press('Enter');
  await p.locator('[data-id="lodash"]').click();
  await p.getByText(/GHSA-29mw-wpgm-hmr9/).waitFor();
  await button('Savings').click();
  await p.getByText('No measured savings').waitFor();
  await project.selectOption('storefront');
  const metrics=JSON.parse(readFileSync('evidence/week10.json','utf8'));
  for(const [i,key] of Object.keys(metrics.savings).entries()){
    const row=await p.locator('.bars>div').nth(i).innerText();
    for(const side of ['before','after','savings'])assert.ok(row.includes(metrics[side][key].toLocaleString('en-US')));
  }
  await button('Report notes').click();
  await p.getByText('Advisory coverage',{exact:true}).waitFor();
  console.log('PASS local route, data isolation, package counts, filters, keyboard, cycle toggle, saved view, themes and measurements');
  const mobile=await page(390,true);
  await mobile.goto(pathToFileURL(file).href);
  await mobile.locator('table').waitFor();
  await mobile.getByRole('button',{name:'vitest',exact:true}).click();
  assert.equal(await mobile.locator('.identity h3').innerText(),'vitest');
  await mobile.getByRole('button',{name:'Graph',exact:true}).click();
  await mobile.locator('.react-flow__edge').first().waitFor();
  for(const width of [390,320,768,1024,1440]){
    await mobile.setViewportSize({width,height:850});
    await mobile.waitForTimeout(420);
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
    assert.equal(await mobile.locator('.react-flow__node').count(),10);
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(outbound,[]);
  console.log('PASS offline HTML, mobile selection, 320–1440 px, no extra requests or page errors');
}finally{await browser.close();server.close()}
