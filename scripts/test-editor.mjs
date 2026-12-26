import {execFileSync} from 'node:child_process';
import {join,resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,readFileSync,copyFileSync,mkdirSync,rmSync,existsSync} from 'node:fs';
import {exe,install} from './vscode.mjs';
import model from '../extension/model.cjs';
import assert from 'node:assert/strict';

const base=mkdtempSync(join(tmpdir(),'unhex-week22-'));
const folder=join(base,'storefront');
const input='.unhex/editor.json';
try{
  testProfile();
}finally{rmSync(base,{recursive:true,force:true,maxRetries:10,retryDelay:300})}

function testProfile(){
  const report=model.validate(JSON.parse(readFileSync(join('storefront',input))));
  for(const file of [input,...report.files.map(f=>f.file)]){
    const out=join(folder,file);
    mkdirSync(dirname(out),{recursive:true});
    copyFileSync(join('storefront',file),out);
  }
  console.log('Isolated profile under '+base);
  const args=install(base,true);
  const host=resolve('scripts/editor-host');
  const env={...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  for(const mode of ['restricted','trusted']){
    // Only the generated test fixture is launched with trust prompts disabled.
    execFileSync(exe,[...args,'--new-window','--disable-gpu',...(mode==='trusted'?['--disable-workspace-trust']:[]),
      '--extensionDevelopmentPath='+host,'--extensionTestsPath='+join(host,'index.cjs'),folder],
      {windowsHide:true,timeout:120000,stdio:'inherit',env:{...env,UNHEX_TEST_MODE:mode}});
    assert.ok(existsSync(join(folder,mode==='restricted'?'restricted.json':'passed.json')),mode+' tests did not finish');
  }
  const result=JSON.parse(readFileSync(join(folder,'passed.json')));
  console.log('PASS VS Code '+result.version+' · packaged extension verified in a new profile');
}
