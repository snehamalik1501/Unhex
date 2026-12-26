import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {chromium} from 'playwright-core';
import {PrintReport} from './print.jsx';

export async function pdf(source){
  let markup;
  try{
    markup=renderToStaticMarkup(<PrintReport source={source}/>);
  }catch{throw Error('Invalid report')}
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||
    (process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'/usr/bin/chromium')});
  const timeout=setTimeout(()=>browser.close().catch(()=>{}),60000);
  try{
    const page=await browser.newPage({offline:true,javaScriptEnabled:false});
    await page.emulateMedia({media:'print'});
    await page.setContent('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Unhex report</title>'+
      '<style>body{margin:0}</style></head><body>'+markup+'</body></html>');
    return await page.pdf({format:'A4',printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,
      headerTemplate:'<div></div>',footerTemplate:'<div style="display:flex;justify-content:space-between;width:100%;margin:0 16mm;color:#52657c;font:9px Arial"><span>Unhex &nbsp; / &nbsp; Dependency report</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>'});
  }finally{clearTimeout(timeout);await browser.close()}
}
