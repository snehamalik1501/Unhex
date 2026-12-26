import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1320,height:940},offline:true});
 const errors=[];
 page.setDefaultTimeout(6000);
 page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 await page.goto(pathToFileURL(resolve('dist/Unhex.html')).href);
 const button=name=>page.getByRole('button',{name,exact:true});
 const body=()=>page.locator('body').innerText();
 await page.locator('.tile').first().waitFor();
 await page.waitForTimeout(500);
 if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT,fullPage:true});
 assert.equal(await page.locator('.tile').count(),4);
 await page.getByText('checkout.ts',{exact:true}).click();
 assert.match(await body(),/src\/checkout.ts → src\/cart.ts → lodash/);
 await button('Table').click();
 assert.equal(await page.locator('.scroll tbody tr').count(),3);
 await button('is-number').click();
 assert.match(await body(),/no new failures/i);
 await button('lodash').click();
 await page.locator('.loc').last().click();
 assert.match(await body(),/uniq in cartItems/);
 const open=f=>page.locator('input').setInputFiles(f);
 await open({name:'PowerShell.json',mimeType:'application/json',buffer:Buffer.from('\ufeff'+JSON.stringify({target:'<b>text</b>',affected:[]}),'utf16le')});
 await page.getByText('<b>text</b>',{exact:true}).first().waitFor();
 assert.equal(await page.locator('h1 b').count(),0);
 for(const name of ['week9-simulation','week9-impact','scan','impact','week5-lodash','week8']){
   await open('../evidence/'+name+'.json');
   await page.getByText(name+'.json',{exact:true}).waitFor();
 }
 assert.match(await body(),/After patch/);
 await open('../evidence/week13/storefront.json');
 await button('typescript').click();
 assert.match(await body(),/Review npm script build for command tsc/);
 await open({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"affected":42}')});
 await page.getByRole('alert').waitFor();
 await button('Restore demo').click();
 await page.setViewportSize({width:390,height:844});
 await button('Table').click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
 console.log('PASS offline graph, trace, table, package switching, four file formats, invalid input and mobile layout');
} finally {await browser.close()}
