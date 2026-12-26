import {chromium} from 'playwright-core';
import {mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const dir='evidence/week24',tmp='tmp/week24';
mkdirSync(tmp,{recursive:true});
mkdirSync(dir+'/screens',{recursive:true});
const benchmark=JSON.parse(readFileSync(dir+'/imports.json'));
const {tp,fp,fn}=benchmark.summary.external;
const steps=[
 ['The question','Which dependency can we remove without breaking checkout? Let’s follow two packages through the same storefront.'],
 ['Check coverage','Six packages are declared. Only two had removal trials. Each bar shows how much evidence we have.'],
 ['Find a candidate','The scanner flags is-number. No source path leads to it, but scripts and configuration still need review.'],
 ['Compare clean runs','Both removal trials repeat the same delivery test failure. Removing is-number adds no new failures.'],
 ['Trace the caller','Now trace lodash. Checkout calls the cart, and the cart uses uniq to remove duplicate items.'],
 ['Inspect the failure','Without lodash, startup fails. The candidate tests are blocked, so we cannot tell whether they would pass.'],
 ['Review a smaller change','The proposed fix replaces this specific call with a native Set. The diff shows exactly what changed.'],
 ['Verify the patch','The patched version loads again. The original delivery test still fails, and the second edit pass changes nothing.'],
 ['Read the evidence','Each explanation cites the report fields behind it. Optional local AI can summarize findings without changing the verdict.'],
 ['Measure the trade-off','This earlier storefront build saved about twenty-six kilobytes after compression. Other applications may see different results.'],
 ['Check the benchmark','Across nine more projects, the scanner matched '+tp+' of '+(tp+fn)+' labelled sites. We also recorded '+fp+' extra predictions.'],
 ['Make the decision','Keep lodash until the replacement is reviewed. Export the report so another developer can check the evidence.']
];
const transcript=steps.map(([name,line],i)=>'| '+(7.5*i)+' s | '+name+' | '+line+' |').join('\n');
writeFileSync(dir+'/transcript.md','# Unhex walkthrough\n\n| Start | Chapter | Narration |\n| --- | --- | --- |\n'+transcript+'\n');
writeFileSync(tmp+'/lines.json',JSON.stringify(steps.map(([,line])=>line.replaceAll('is-number','is number').replaceAll('lodash','low dash').replace('uniq','unique'))));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
  const screen=await browser.newPage({viewport:{width:1280,height:1000},offline:true});
  const stage=await browser.newPage({viewport:{width:1440,height:810},offline:true});
  screen.setDefaultTimeout(12000);
  const button=name=>screen.getByRole('button',{name,exact:true});
  const file=name=>pathToFileURL('viewer/dist/Unhex'+name+'.html').href;
  async function snap(name,selector,region){
    await screen.waitForTimeout(420);
    const dest=dir+'/screens/'+name+'.png';
    if(!selector)await screen.screenshot({path:dest,fullPage:true});
    else if(region){
      const b=await screen.locator(selector).first().boundingBox();
      await screen.screenshot({path:dest,clip:{x:b.x,y:Math.max(0,b.y+region[0]),width:b.width,height:region[1]}});
    }else await screen.locator(selector).first().screenshot({path:dest});
    return dest;
  }
  const shots=[];
  await screen.goto(file('-Demo'));
  await screen.locator('.react-flow__edge').first().waitFor();
  await snap('overview');
  shots.push(await snap('storefront','.workspace'));
  await button('Dark theme').click();
  await screen.getByLabel('Sample project').selectOption('cycle');
  await screen.locator('.highlight .node.loop').first().waitFor();
  await snap('cycle');
  await screen.goto(file(''));
  await screen.locator('.tile').first().waitFor();
  shots.push(await snap('health','.health'));
  await button('is-number').click();
  shots.push(await snap('candidate','.title',[-6,244]));
  shots.push(await snap('baseline','.grid'));
  await button('lodash').click();
  await screen.getByText('checkout.ts',{exact:true}).click();
  shots.push(await snap('trace','.title',[0,410]));
  shots.push(await snap('failure','.grid'));
  await button('lodash + fix').click();
  shots.push(await snap('diff','.patch'));
  shots.push(await snap('comparison','.grid'));
  await screen.locator('.reasons > summary').click();
  await screen.locator('.reasons li summary').first().click();
  shots.push(await snap('sources','.explanation'));
  await screen.goto(file('-Demo'));
  await screen.getByLabel('Sample project').selectOption('storefront');
  await button('Savings').click();
  await screen.locator('.bars').waitFor();
  shots.push(await snap('savings','main'));
  const rows=benchmark.projects.map(p=>'<tr><td>'+p.name+'</td><td>'+p.version+'</td><td>'+p.files+'</td><td>'+p.tp+'</td><td>'+p.fp+'</td><td>'+p.fn+'</td></tr>').join('');
  await screen.setContent('<style>body{background:#f5f8fc;color:#152947;font:18px Segoe UI}main{width:1060px;padding:28px 38px;background:#fff}h1{margin:0 0 14px;font-size:28px}table{width:100%;border-collapse:collapse;text-align:right;font-size:18px}th{color:#276861}td,th{padding:8px;border-bottom:1px solid #dce3ee}td:first-child,th:first-child{text-align:left}p{margin:14px 0 0}</style><main><h1>Exact import sites · Two matching runs</h1><table><tr><th>Package</th><th>Pin</th><th>Files</th><th>Matched</th><th>Extra</th><th>Missed</th></tr>'+rows+'</table><p>One multiline React import and two Cloudflare runtime imports explain the discrepancies.</p></main>');
  shots.push(await snap('benchmark','main'));
  await screen.goto(file(''));
  await button('lodash + fix').click();
  const top=await screen.locator('.export-tools').boundingBox();
  const bottom=await screen.locator('.explanation').boundingBox();
  shots.push(await snap('handoff','.export-tools',[0,Math.floor(bottom.y+bottom.height-top.y)+3]));
  for(const [i,[title,line]] of steps.entries()){
    const image=readFileSync(shots[i]).toString('base64');
    await stage.setContent('<style>*{box-sizing:border-box}body{margin:0;background:#0c1e35;color:white;font:22px Segoe UI}header,footer{display:flex;align-items:center;gap:20px;padding:0 58px}header{height:88px}header b{color:#7ee5cc}h1{font-size:31px;margin:0;letter-spacing:-.7px;border-left:1px solid #57718a;padding-left:24px}small{margin-left:auto;font:20px Consolas;color:#96aecb}section{display:flex;align-items:center;justify-content:center;height:560px;background:linear-gradient(115deg,#173955,#135459);overflow:hidden}img{width:1310px;height:512px;object-fit:contain;filter:drop-shadow(0 10px 16px #00142745)}footer{height:154px;font-size:29px;line-height:1.35;padding:0 100px}aside{height:8px;background:#69dcc3}</style><header><b>Unhex</b><h1>'+title+'</h1><small>'+String(i+1).padStart(2,'0')+' / 12</small></header><section><img src="data:image/png;base64,'+image+'"></section><footer>'+line+'</footer><aside style="width:'+((i+1)/12*100)+'%"></aside>');
    await stage.locator('img').evaluate(el=>el.decode());
    await stage.screenshot({path:tmp+'/frame'+i+'.png'});
  }
  copyFileSync(tmp+'/frame11.png',tmp+'/frame12.png');
}finally{await browser.close()}
execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File','scripts/narrate.ps1'],{windowsHide:true,stdio:'inherit'});
const ff=(args,options={})=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{windowsHide:true,...options});
const audio=steps.map((_,i)=>{
  const f=tmp+'/'+i+'.wav',raw=readFileSync(f);
  const bytesPerSec=raw.readUInt32LE(raw.indexOf('fmt ')+16);
  const seconds=raw.readUInt32LE(raw.indexOf('data')+4)/bytesPerSec;
  assert.ok(seconds>1&&seconds<13);
  const pcm=ff(['-i',f,'-af','atempo='+Math.max(1,seconds/6.85)+',adelay=200,apad','-t','7.5','-ar','24000','-ac','1','-f','s16le','pipe:1']);
  assert.equal(pcm.length,360000);
  return pcm;
});
writeFileSync(tmp+'/voice.pcm',Buffer.concat(audio));
ff(['-framerate','2/15','-i',tmp+'/frame%d.png','-f','s16le','-ar','24000','-ac','1','-i',tmp+'/voice.pcm',
  '-t','90','-vf','fps=24,format=yuv420p','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-c:a','aac','-b:a','96k','-movflags','+faststart',dir+'/walkthrough.mp4'],{stdio:'inherit'});
console.log('Created 12 captioned chapters and local narration.');
