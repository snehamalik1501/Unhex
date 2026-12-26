import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,readdirSync,mkdirSync,rmSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {scan} from '../dist/scan.js';

const read=f=>JSON.parse(readFileSync(f,'utf8'));
const labels=read('benchmark/week24-labels.json');
const out='evidence/week24';
mkdirSync(out,{recursive:true});
const key=src=>createHash('sha256').update(src).digest('hex');
function score(rows){
  const sum=k=>rows.reduce((n,r)=>n+r[k],0);
  const tp=sum('tp'),fp=sum('fp'),fn=sum('fn');
  return {tp,fp,fn,precision:tp/(tp+fp),recall:tp/(tp+fn)};
}
function pass(){
  const controlled=JSON.parse(execFileSync(process.execPath,['benchmark/static.mjs','--fixtures-only'],{encoding:'utf8'})).cases;
  const projects=[];
  const dir=mkdtempSync(join(tmpdir(),'unhex-pins-'));
  try{
    for(const [name,[version,sites]] of Object.entries(labels)){
      const prefix=['pg-protocol','pg-cloudflare','tsconfig-paths'].includes(name)?'':'viewer/';
      const source=prefix+'node_modules/'+name;
      const pin=read(prefix+'package-lock.json').packages['node_modules/'+name];
      const pkg=read(source+'/package.json');
      assert.equal(pin.version,version);
      assert.equal(pkg.version,version);
      assert.equal(pkg.name,name);
      assert.match(pin.integrity,/^sha512-/);
      const root=join(dir,name);
      const files=readdirSync(source+'/src',{recursive:true}).filter(f=>/\.tsx?$/.test(f)&&!f.endsWith('.d.ts'))
        .map(f=>'src/'+f.replaceAll('\\','/')).sort();
      assert.ok(files.length);
      const digest=base=>key(JSON.stringify(files.map(file=>[file,key(readFileSync(join(base,file)))])));
      const before=digest(source);
      for(const f of files){
        const dest=join(root,f);
        mkdirSync(dirname(dest),{recursive:true});
        writeFileSync(dest,readFileSync(join(source,f)));
      }
      // Supply only the analysis envelope. Never install or execute package code.
      const manifest={name,version,dependencies:pkg.dependencies??{}};
      for(const [file,value] of Object.entries({'package.json':manifest,
        'package-lock.json':{lockfileVersion:3,packages:{'':manifest}},
        'tsconfig.json':{compilerOptions:{jsx:'preserve',types:[],noLib:true},include:['src']}}))
        writeFileSync(join(root,file),JSON.stringify(value));
      const expected=sites.map(site=>'src/'+site).sort();
      for(const site of expected){
        const [,file,line,spec]=site.match(/^(.+):(\d+) (.+)$/);
        assert.ok(files.includes(file));
        assert.ok(readFileSync(join(root,file),'utf8').split('\n').slice(+line-1,+line+7).join('\n').includes(spec),site);
      }
      const actual=[...new Set(scan(root).usage.filter(u=>u.kind!=='reference').map(u=>u.file+':'+u.line+' '+u.specifier))].sort();
      const missed=expected.filter(x=>!actual.includes(x)),extra=actual.filter(x=>!expected.includes(x));
      assert.equal(digest(root),before);
      assert.equal(digest(source),before);
      projects.push({name,version,integrity:pin.integrity,sourceHash:before,files:files.length,expected,actual,missed,extra,
        tp:expected.length-missed.length,fp:extra.length,fn:missed.length});
    }
  }finally{rmSync(dir,{recursive:true,force:true})}
  return {controlled,projects,summary:{fixtures:score(controlled),external:score(projects),combined:score([...controlled,...projects])}};
}
const first=pass(),second=pass();
assert.deepEqual(first,second,'Repeated scan differed');
const result={passes:2,scannerHash:key(readFileSync('dist/scan.js')),labelsHash:key(readFileSync('benchmark/week24-labels.json')),...first};
writeFileSync(out+'/imports.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result.summary,null,2));
for(const p of result.projects)console.log(p.name,p.files,p.tp,p.fp,p.fn,p.missed,p.extra);
