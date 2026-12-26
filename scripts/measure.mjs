import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import esbuild from '../viewer/node_modules/esbuild/lib/main.js';

const sha = buf => createHash('sha256').update(buf).digest('hex');
const git = (...args) => execFileSync('git',args,{encoding:'utf8'}).trim();
const revision = git('rev-parse','HEAD');
const files = git('ls-files','storefront').split('\n');
const snapshot = () => files.map(f => [f,sha(readFileSync(f))]);
const original = snapshot();
const patch = resolve('evidence/week8.patch');
const npm = (cwd,...args) => execFileSync(process.execPath,[process.env.npm_execpath,...args],
  {cwd,encoding:'utf8',timeout:180000,stdio:['ignore','pipe','pipe']}).trim();
const settings = {bundle:true,minify:true,treeShaking:true,platform:'browser',format:'esm',
  target:'es2022',sourcemap:false,legalComments:'none',define:{'process.env.NODE_ENV':'"production"'}};
const entry = "export {checkout} from './src/checkout.ts'; export {account} from './src/account.ts';";
const temp = mkdtempSync(join(tmpdir(),'unhex-measure-'));
const missing = {rawBytes:null,gzipBytes:null,runtimePackages:null,scanMedianMs:null};
const report = {revision,patchSha256:sha(readFileSync(patch)),node:process.version,
  platform:process.platform+'-'+process.arch,esbuild:esbuild.version,settings,entry,gzipLevel:9,
  before:{...missing},after:{...missing},savings:{...missing},errors:[],verified:false};
const names = ['before','after'];
const root = side => join(temp,side,'storefront');
function prepare(side) {
  const dir = join(temp,side);
  for (const f of files) {
    mkdirSync(dirname(join(dir,f)),{recursive:true});
    writeFileSync(join(dir,f),execFileSync('git',['show',revision+':'+f]));
  }
  if(side==='after') execFileSync('git',['apply','--whitespace=nowarn',patch],{cwd:dir});
  const cwd = root(side);
  npm(cwd,'ci','--include=dev','--ignore-scripts','--no-audit','--no-fund','--prefer-offline');
  const installed = npm(cwd,'ls','--all','--omit=dev','--parseable').split(/\r?\n/);
  const packages = [...new Set(installed.filter(p=>resolve(p)!==cwd))].map(p=>{
    const pkg = JSON.parse(readFileSync(join(p,'package.json'),'utf8'));
    return pkg.name+'@'+pkg.version;
  }).sort();
  assert.equal(packages.some(p=>p.startsWith('lodash@')),side==='before');
  report[side].installed = packages;
  report[side].runtimePackages = packages.length;
}
async function bundle(side) {
  const cwd = root(side);
  const options = {...settings,absWorkingDir:cwd,stdin:{contents:entry,resolveDir:cwd,sourcefile:'entry.ts',loader:'ts'},
    write:false,outfile:'app.mjs'};
  const output = async () => {
    const {outputFiles} = await esbuild.build(options);
    assert.equal(outputFiles.length,1);
    return Buffer.from(outputFiles[0].contents);
  };
  const bytes = await output();
  assert.deepEqual(bytes,await output(),'Production builds differed');
  const path = join(cwd,'app.mjs');
  writeFileSync(path,bytes);
  const app = await import(pathToFileURL(path).href);
  assert.equal(app.account('Jo'),'Welcome, Jo');
  for(const ids of [[],['b','a','b'],['x','x'],['é','','é']])
    assert.deepEqual(app.checkout(ids),{items:[...new Set(ids)]});
  Object.assign(report[side],{rawBytes:bytes.length,gzipBytes:gzipSync(bytes,{level:9}).length,
    bundleSha256:sha(bytes),repeatBuildIdentical:true,smokeChecks:5});
}
function scan(side) {
  const start = performance.now();
  const output = execFileSync(process.execPath,['dist/cli.js','scan',root(side),'--json'],
    {encoding:'utf8',timeout:120000});
  const ms = Math.round(performance.now()-start);
  const data = JSON.parse(output);
  assert.equal(data.usage.some(u=>u.package==='lodash'),side==='before');
  assert.ok(data.unusedCandidates.includes('is-number'));
  return ms;
}
let phase = 'setup';
try {
  assert.equal(git('status','--porcelain','--','storefront','evidence/week8.patch'),'');
  report.npm = npm(process.cwd(),'-v');
  for(const side of names) {
    console.error('Building '+side+' migration ...');
    phase = side+' install';
    prepare(side);
    phase = side+' production build';
    await bundle(side);
  }
  phase = 'CLI timing';
  for(const side of names) {
    scan(side);
    report[side].scanSamplesMs=[];
  }
  for(let i=0;i<3;i++) {
    console.error('Timing scan pair '+(i+1)+'/3 ...');
    for(const side of (i%2 ? ['after','before'] : names)) report[side].scanSamplesMs.push(scan(side));
  }
  for(const side of names) report[side].scanMedianMs=[...report[side].scanSamplesMs].sort((a,b)=>a-b)[1];
  for(const key of Object.keys(missing)) report.savings[key]=report.before[key]-report.after[key];
  report.verified=true;
} catch(error) {
  report.errors.push({phase,message:error.message.split('\n')[0].replaceAll(temp,'<temporary>')});
  process.exitCode=1;
} finally {
  rmSync(temp,{recursive:true,force:true,maxRetries:3});
  report.originalUnchanged=JSON.stringify(original)===JSON.stringify(snapshot());
  if(!report.originalUnchanged){report.verified=false;process.exitCode=1;}
}
if(process.argv.includes('--json')) console.log(JSON.stringify(report,null,2));
else {
  console.table(Object.fromEntries(Object.keys(missing).map(k=>[k,Object.fromEntries(
    [...names,'savings'].map(s=>[s,report[s][k]??'unavailable']))])));
  console.log('Savings = before minus after. Scan times are medians of three CLI runs.');
  for(const error of report.errors) console.error(error.phase,error.message);
}
