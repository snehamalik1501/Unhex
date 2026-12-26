import {existsSync,mkdirSync,readFileSync,writeFileSync,cpSync,mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const root=JSON.parse(readFileSync('package.json'));
const lock=JSON.parse(readFileSync('package-lock.json')).packages;
const dir=mkdtempSync(join(tmpdir(),'unhex-rc-'));
const output=resolve('output/release');
const source=join(dir,'source'),test=join(dir,'test');
const npm=(cwd,...args)=>execFileSync(process.execPath,[process.env.npm_execpath,...args,'--offline','--no-fund','--no-audit','--ignore-scripts','--cache',join(dir,'empty-cache')],
  {cwd,windowsHide:true,encoding:'utf8',timeout:120000});
const seen=new Set();
function bundle(name){
  if(seen.has(name))return;
  const key='node_modules/'+name,info=lock[key];
  assert.equal(JSON.parse(readFileSync(key+'/package.json')).version,info.version);
  assert.ok(readdirSync(key).some(f=>/^licen[sc]e/i.test(f)),name);
  seen.add(name);
  cpSync(key,join(source,key),{recursive:true,filter:path=>!path.endsWith('node_modules')});
  for(const child of Object.keys(info.dependencies??{}))bundle(child);
}
try{
  for(const path of [source,test,output])mkdirSync(path,{recursive:true});
  const entry={name:root.name,version:root.version,private:true,type:'module',bin:root.bin,
    engines:root.engines,dependencies:{'ts-morph':root.dependencies['ts-morph']},bundledDependencies:['ts-morph']};
  writeFileSync(join(source,'package.json'),JSON.stringify(entry,null,2));
  writeFileSync(join(source,'README.md'),'# Unhex CLI '+entry.version+'\n\nPrivate offline build. Run node dist/cli.js --help from the installed package. Dashboard development requires the full source checkout. No package scripts run at installation.\n');
  const files=new Set();
  function moduleFile(name){
    if(files.has(name))return;
    files.add(name);
    const path='dist/'+name;
    cpSync(path,join(source,path));
    for(const [,spec] of readFileSync(path,'utf8').matchAll(/from ['"]\.\/([^'"]+\.js)['"]/g))moduleFile(spec);
  }
  moduleFile('cli.js');
  for(const item of root.files.filter(f=>/^(storefront|meter|scripts)\//.test(f))){
    if(item.endsWith('*.ts')){
      const folder=dirnameOfGlob(item);
      for(const file of readdirSync(folder).filter(f=>f.endsWith('.ts')))cpSync(folder+file,join(source,folder,file));
    }else cpSync(item,join(source,item));
  }
  function dirnameOfGlob(pattern){return pattern.slice(0,-4)}
  bundle('ts-morph');
  const [pack]=JSON.parse(npm(source,'pack','--json','--pack-destination',dir));
  const archive=join(dir,pack.filename);
  assert.equal(pack.integrity,'sha512-'+createHash('sha512').update(readFileSync(archive)).digest('base64'));
  for(const name of seen)assert.ok(pack.files.some(({path})=>path.startsWith('node_modules/'+name+'/')&&/\/license(\.\w+)?$/i.test(path)),name);
  npm(test,'install',archive);
  const cwd=join(test,'node_modules/unhex');
  const cli=(...args)=>execFileSync(process.execPath,['dist/cli.js',...args],{cwd,encoding:'utf8',windowsHide:true,timeout:90000});
  assert.equal(cli('--version').trim(),entry.version);
  assert.equal(JSON.parse(cli('impact','storefront','lodash','--json')).affected.length,3);
  assert.deepEqual(JSON.parse(cli('scan','storefront','--json')).unusedCandidates,['is-number']);
  assert.ok(existsSync(join(cwd,'meter/package-lock.json')));
  cpSync(archive,join(output,pack.filename));
  writeFileSync('evidence/week24/package.json',JSON.stringify({file:pack.filename,integrity:pack.integrity,bytes:pack.size,
    offlineInstall:true,version:entry.version,paths:3,unused:['is-number'],bundled:[...seen].sort().map(name=>{
      const {version,license}=lock['node_modules/'+name];return {name,version,license};
    })},null,2)+'\n');
  console.log('PASS verified package, bundled notices, empty-cache offline install, version, scan and three impact paths.');
}finally{rmSync(dir,{recursive:true,force:true,maxRetries:6,retryDelay:300})}
