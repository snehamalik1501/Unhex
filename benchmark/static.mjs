import {createHash} from 'node:crypto';
import { statSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { scan } from '../dist/scan.js';
import { cycles,sourceGraph } from '../dist/graph.js';
import { lockImpact } from '../dist/lock.js';

const read = f=>JSON.parse(readFileSync(f,'utf8'));
const pins=read('benchmark/labels.json');
const fixtures=[
  ['alias',"import {uniq as distinct} from 'lodash'; distinct([])",['lodash']],
  ['cycle',"import './peer'; import x from 'alpha'",['alpha']],
  ['literal dynamic',"void import('lazy')",['lazy']],
  ['computed dynamic',"const lib='lazy'; void import(lib)",[]],
  ['script only','export const id=1',[]],
  ['shared dependency',"import 'left';\nimport 'right'",['left','right']],
  ['shadowed require',"function f(require:any){require('ghost')}",[]],
  ['re-export',"export {x as y} from '@scope/mod/sub'",['@scope/mod/sub']],
  ['commonjs',"const {x:y}=require('common')",['common']],
  ['comments and builtins',"// import 'ghost'\nimport fs from 'node:fs'",[]],
  ['subpath',"import uniq from 'lodash/uniq'",['lodash/uniq']],
  ['similar names',"import 'lodash-es'",['lodash-es']],
  ['TS import assignment',"import lib = require('legacy-lib'); lib.run()",['legacy-lib']],
  ['mixed bindings',"import {a,b} from 'two'",['two']]
];
const dir=mkdtempSync(join(tmpdir(),'unhex-labels-'));
const key=(file,line,spec)=>file+':'+line+' '+spec;
function fingerprint(root){
  const hash=createHash('sha256');
  for(const file of readdirSync(root,{recursive:true}).sort()){
    const path=join(root,file);
    if(statSync(path).isFile()) hash.update(JSON.stringify(file)).update(createHash('sha256').update(readFileSync(path)).digest());
  }
  return hash.digest('hex');
}
function evaluate(name,root,expected){
  const before=fingerprint(root);
  const report=scan(root);
  const actual=[...new Set(report.usage.filter(u=>u.kind!=='reference').map(u=>key(u.file,u.line,u.specifier)))].sort();
  const missed=expected.filter(x=>!actual.includes(x));
  const extra=actual.filter(x=>!expected.includes(x));
  const after=fingerprint(root);
  assert.equal(after,before,name+' changed during scan');
  if(name==='script only'){
    assert.deepEqual(report.unusedCandidates,[]);
    assert.deepEqual(report.scriptOnly,[{package:'typescript',script:'build',command:'tsc'}]);
  }
  return {name,before,after,scriptOnly:report.scriptOnly,expected:expected.sort(),actual,missed,extra,tp:actual.length-extra.length,fp:extra.length,fn:missed.length};
}
function score(rows){
  const sum=k=>rows.reduce((n,r)=>n+r[k],0);
  const tp=sum('tp'),fp=sum('fp'),fn=sum('fn');
  return {tp,fp,fn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null};
}
const cases=[],projects=[];
try{
  for(const [name,code,specs] of fixtures){
    const root=join(dir,String(cases.length));
    mkdirSync(join(root,'src'),{recursive:true});
    const save=(file,value)=>writeFileSync(join(root,file),typeof value==='string'?value:JSON.stringify(value));
    const pkg={name:'fixture',version:'1.0.0',dependencies:{},scripts:{}};
    if(name==='script only'){pkg.scripts.build='tsc';pkg.dependencies.typescript='5.9.3'}
    const packages={'':pkg};
    if(name==='shared dependency'){
      pkg.dependencies={left:'1',right:'1'};
      for(const p of ['left','right']) packages['node_modules/'+p]={dependencies:{shared:'1'}};
      packages['node_modules/shared']={};
    }
    save('package.json',pkg);
    save('package-lock.json',{lockfileVersion:3,packages});
    save('tsconfig.json',{compilerOptions:{types:[],noLib:true},include:['src']});
    save('src/main.ts',code);
    if(name==='cycle') save('src/peer.ts',"import './main'");
    const row=evaluate(name,root,specs.map((s,i)=>key('src/main.ts',i+1,s)));
    if(name==='cycle'){
      row.cycles=cycles(sourceGraph(root).graph);
      assert.deepEqual(row.cycles,[['src/main.ts','src/peer.ts']]);
    }
    if(name==='shared dependency'){
      row.retained=lockImpact(packages,'left').retained;
      assert.deepEqual(row.retained,['node_modules/shared']);
    }
    if(['computed dynamic','script only'].includes(name)){
      row.review=scan(root).review;
      assert.equal(row.review[0].reason,name==='script only'?'script':'computed import');
    }
    cases.push({...row,code});
  }
  for(const [name,pin] of Object.entries(process.argv[2]==='--fixtures-only'?{}:pins)){
    const root=resolve(process.argv[2],name);
    assert.equal(readFileSync(join(root,'REVISION'),'utf8').trim(),pin.revision);
    const lock=read(join(root,'package-lock.json'));
    assert.ok([2,3].includes(lock.lockfileVersion)&&lock.packages['']);
    const expected=[];
    for(const [file,labels] of Object.entries(pin.files)){
      for(const item of labels.split(' ')){
        const [line,id]=item.split(':');
        const spec=['uuid','js-yaml','semver'].includes(id)?id:'@actions/'+id;
        expected.push(key('src/'+file+'.ts',line,spec));
      }
    }
    projects.push({...evaluate(name,root,expected),revision:pin.revision,lockfileVersion:lock.lockfileVersion,
      files:readdirSync(join(root,'src'),{recursive:true}).filter(x=>x.endsWith('.ts')).length});
  }
  const summary={controlled:score(cases),external:score(projects),combined:score([...cases,...projects])};
  console.log(JSON.stringify({summary,cases,projects},null,2));
}finally{rmSync(dir,{recursive:true,force:true})}
