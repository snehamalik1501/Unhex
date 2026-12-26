import {expect,test} from 'vitest';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {editorReport} from './editor.js';

const model=createRequire(import.meta.url)('../extension/model.cjs');
const root=resolve('storefront');
test('v1 import anchors, source paths and a non-mutating expression preview',async()=>{
  const data=editorReport(root);
  expect(model.validate(data)).toBe(data);
  const pkg=data.packages.find(p=>p.name==='lodash')!;
  expect(model.counts(pkg)).toBe('1 direct · 2 indirect');
  expect(pkg.paths.map(p=>[p.file,p.line])).toEqual([['src/cart.ts',1],['src/checkout.ts',1],['src/storefront.test.ts',2]]);
  expect(pkg.imports[0]).toMatchObject({line:1,column:20,endColumn:28,specifier:'lodash'});
  expect(pkg.references).toContainEqual({file:'src/cart.ts',line:4,imported:'uniq'});
  const cart=join(root,'src/cart.ts'),initial=readFileSync(cart,'utf8');
  expect(model.proposed(initial,pkg.fixes[0])).toContain('return [...new Set(ids)]');
  expect(()=>model.proposed(' '+initial,pkg.fixes[0])).toThrow(/no longer matches/);
  expect(readFileSync(cart,'utf8')).toBe(initial);
  expect(data.packages.find(p=>p.name==='is-number')).toMatchObject({unused:true,paths:[],fixes:[]});
  expect(await Promise.all(data.files.map(file=>model.matches(root,file)))).not.toContain(false);
  expect(JSON.stringify(data)).not.toContain(root.replaceAll('\\','/'));
},90000);

test('reject unexpected versions, unsafe paths and invalid source locations',()=>{
  const file={file:'package.json',sha256:'a'.repeat(64)};
  const data={schemaVersion:1,project:'cart',scope:'local',files:[file],packages:[]};
  expect(()=>model.validate({...data,schemaVersion:2})).toThrow(/version/);
  for(const input of ['../file.ts','a/../../file','C:/secret','a\\b','//server/path','file.ts:stream']){
    expect(()=>model.validate({...data,files:[file,{...file,file:input}]})).toThrow(/Invalid/);
  }
  const pkg={name:'pkg',version:null,unused:false,imports:[],paths:[],references:[],fixes:[]};
  for(const source of [{file:'outside.ts',line:1},{file:'package.json',line:0}]){
    expect(()=>model.validate({...data,packages:[{...pkg,references:[{...source,imported:'a'}]}]})).toThrow(/Invalid/);
  }
  const html=model.graph({...pkg,paths:[{line:1,kind:'direct',path:['<img src=x>','pkg']}]});
  expect(html).toContain('&lt;img src=x&gt;');
  expect(html).not.toContain('<img');
  expect(html).toContain("default-src 'none'");
});

test('a changed or missing file invalidates the saved snapshot',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'unhex-stale-'));
  try{
    const input={file:'a.ts',sha256:'0'.repeat(64)};
    expect(await model.matches(folder,input)).toBe(false);
    writeFileSync(join(folder,input.file),'changed');
    expect(await model.matches(folder,input)).toBe(false);
  }finally{rmSync(folder,{recursive:true,force:true})}
});
