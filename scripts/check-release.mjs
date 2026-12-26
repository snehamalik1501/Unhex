import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';

const {chromium}=createRequire(new URL('../viewer/package.json',import.meta.url))('playwright-core');
const dir='evidence/week24',text=file=>readFileSync(file,'utf8'),json=file=>JSON.parse(text(file).replace(/^\uFEFF/,''));
const hash=(f,alg='sha256',enc='hex')=>createHash(alg).update(readFileSync(f)).digest(enc);
const save=(name,data)=>writeFileSync(dir+'/'+name,JSON.stringify(data,null,2)+'\n');
const pkg=json('package.json'),cli=json(dir+'/package.json');
assert.ok(pkg.private&&cli.offlineInstall&&cli.version===pkg.version);
const tgz='output/release/'+cli.file;
assert.equal('sha512-'+hash(tgz,'sha512','base64'),cli.integrity);
const imports=json(dir+'/imports.json');
assert.equal(hash('benchmark/week24-labels.json'),imports.labelsHash);
assert.equal(hash('dist/scan.js'),imports.scannerHash);
assert.equal(imports.passes,2);
assert.equal(imports.projects.length,9);
assert.equal(imports.controlled.length,14);
for(const [rows,summary] of [[imports.controlled,imports.summary.fixtures],[imports.projects,imports.summary.external],
  [[...imports.controlled,...imports.projects],imports.summary.combined]]){
  let tp=0,fp=0,fn=0;
  for(const r of rows){
    const missed=r.expected.filter(s=>!r.actual.includes(s)),extra=r.actual.filter(s=>!r.expected.includes(s));
    assert.deepEqual(missed,r.missed);assert.deepEqual(extra,r.extra);
    tp+=r.expected.length-missed.length;fp+=extra.length;fn+=missed.length;
  }
  assert.deepEqual(summary,{tp,fp,fn,precision:tp/(tp+fp),recall:tp/(tp+fn)});
}
const trials=json(dir+'/trials.json');
const outcomes=['unused','used','patch','compiler','flaky'].map(name=>trials[name].comparison.verdict);
assert.deepEqual(outcomes,['no new failures','new failures','no new failures','new failures','inconclusive']);
assert.ok(trials.patch.verified&&trials.flaky.attempts===3&&!trials.flaky.consistent);
assert.equal(Object.values(trials).reduce((n,t)=>n+t.attempts,0),11);
for(const trial of Object.values(trials))for(const pair of trial.pairs??[trial])
  assert.ok(pair.cleanupVerified&&pair.originalUnchanged&&!pair.baselineMismatch);

const licenses=[];
for(const folder of ['','viewer/','storefront/','meter/']){
  for(const [path,entry] of Object.entries(json(folder+'package-lock.json').packages)){
    if(!path)continue;
    assert.ok(entry.license&&entry.version,'Missing metadata for '+path);
    licenses.push({lock:folder+'package-lock.json',path,version:entry.version,license:entry.license});
  }
}
save('licenses.json',licenses);
const files=execFileSync('git',['ls-files','-co','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const local=new Set(),external=new Set();
const secrets=[/-----BEGIN (?:OPENSSH |RSA |EC )?PRIVATE KEY-----/,/\bgh[pousr]_[a-zA-Z0-9]{30,}/,/\bAKIA[A-Z0-9]{16}\b/,
  /\b(?:sk-[A-Za-z0-9_-]{40,}|github_pat_[A-Za-z0-9_]{48,})/,/postgres(?:ql)?:\/\/[^\s'"]+:[^\s'"]+@/,/\b[A-Z]:[\\\/]+Users[\\\/]+[\w.-]+/i];
const html=['viewer/dist/Unhex.html','viewer/dist/Unhex-Demo.html'];
for(const f of [...files,...html]){
  assert.ok(!/(^|\/)(\.env($|\.)|db\.json|.*\.pem$|\.npmrc|id_rsa|node_modules|\.idea)(\/|$)/i.test(f),'Unexpected private file '+f);
  if(/\.(png|mp4|pdf|vsix)$/.test(f))continue;
  const content=text(f);
  for(const pattern of secrets)assert.ok(!pattern.test(content),'Review potential secret or local path in '+f);
  const refs=f.endsWith('.md')?content.matchAll(/\]\(([^)\s]+)\)/g):
    f==='Portfolio.html'?content.matchAll(/(?:href|src|poster)="([^"]+)"/g):[];
  for(const [,ref] of refs){
    if(/^https?:/.test(ref)){external.add(new URL(ref).href);continue}
    const [file,id]=ref.split('#');
    const dest=file?join(dirname(f),decodeURIComponent(file)):f;
    assert.ok(existsSync(dest)||resolve(dest)===resolve(dir,'SHA256SUMS.txt'),'Missing '+ref+' from '+f);
    if(id&&f==='Portfolio.html')assert.ok(text(dest).includes('id="'+id+'"'));
    local.add(dest+'#'+(id??''));
  }
}
const rollback='evidence/week18/rollback.html';
const digest=text('evidence/week18/SHA256SUMS.txt').trim().split(/\s+/)[0];
assert.equal(hash(rollback),digest);
const stage=mkdtempSync(join(tmpdir(),'unhex-rollback-'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
  const page=await browser.newPage({offline:true,viewport:{width:1360,height:920}});
  const errors=[];
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external request')});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(resolve('Portfolio.html')).href);
  await page.waitForFunction(()=>document.querySelector('video').readyState>=1,null,{timeout:15000});
  const duration=await page.locator('video').evaluate(v=>v.duration);
  assert.ok(Math.abs(duration-90)<0.1);
  await page.locator('video').evaluate(async v=>{v.currentTime=88;await v.play();v.pause()});
  assert.ok(await page.evaluate(()=>Array.from(document.images).every(i=>i.complete&&i.naturalWidth)));
  mkdirSync('tmp/week24',{recursive:true});
  await page.screenshot({path:'tmp/week24/portfolio.png'});
  await page.locator('img[src$=".svg"]').screenshot({path:'tmp/week24/diagram.png'});
  for(const width of [360,768,1440]){
    await page.setViewportSize({width,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Portfolio layout overflow at '+width);
  }
  const dest=join(stage,'restored.html');
  copyFileSync(rollback,dest);
  assert.equal(hash(dest),digest);
  await page.goto(pathToFileURL(dest).href);
  await page.locator('.react-flow__edge').first().waitFor();
  assert.equal(await page.locator('.react-flow__node').count(),10);
  await page.getByRole('button',{name:'Table',exact:true}).click();
  await page.getByRole('button',{name:'Direct',exact:true}).click();
  assert.equal(await page.locator('tbody tr').count(),6);
  assert.deepEqual(errors,[]);
  console.log('PASS portfolio, offline assets, video playback at 88 s, widths 360/768/1440 and staged rollback');
  console.log('PASS local link targets',local.size,'external URLs parsed only',external.size,'license records',licenses.length);
}finally{await browser.close();rmSync(stage,{recursive:true,force:true})}
const artifacts=[tgz,...html,rollback,'output/vscode/unhex-0.1.0.vsix','output/pdf/Unhex-lodash.pdf',
  'Portfolio.html',...['architecture.svg','walkthrough.mp4','imports.json','trials.json','licenses.json'].map(f=>dir+'/'+f)];
writeFileSync(dir+'/SHA256SUMS.txt',artifacts.map(f=>hash(f)+'  '+f).join('\n')+'\n');
console.log('PASS matched benchmark counts, trial outcomes, package integrity, file pattern checks and SHA-256 inventory');
