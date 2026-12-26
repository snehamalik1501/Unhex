import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const python = (...args)=>process.platform==='win32'
  ? ['wsl.exe','-d','Ubuntu','--exec','python3','-B',...args] : ['python3','-B',...args];
const node = (...args)=>[process.execPath,...args];
const run = ([cmd,...args])=>execFileSync(cmd,args,{encoding:'utf8',stdio:['ignore','pipe','inherit']});
const json = cmd=>JSON.parse(run(cmd));
const mode = process.argv[2] ?? 'all';
assert.ok(['static','trials','all','saved'].includes(mode));
const saved = name=>JSON.parse(readFileSync('evidence/week11/'+name+'.json','utf8'));
let imports, trials;
if(mode==='saved'){
  imports=saved('imports');
  trials=saved('trials');
} else {
  if(mode!=='trials'){
    const dir=mkdtempSync('.benchmark-');
    try{
      run(python('benchmark/fetch.py',dir));
      imports=json(node('benchmark/static.mjs',dir));
    } finally {rmSync(dir,{recursive:true,force:true})}
  }
  if(mode!=='static'){
    trials={};
    for(const [name,cmd] of Object.entries({
      unused:node('dist/cli.js','simulate','storefront','is-number','--json'),
      used:node('dist/cli.js','simulate','storefront','lodash','--json'),
      patch:node('dist/cli.js','patch','storefront','--json'),
      compiler:python('benchmark/controlled.py','compiler'),
      flaky:python('benchmark/controlled.py','flaky')
    })){
      console.error('Running '+name);
      trials[name]=json(cmd);
    }
  }
}
const counts={'new failures':0,'no new failures':0,inconclusive:0};
if(trials){
  for(const trial of Object.values(trials)){
    assert.ok(Object.hasOwn(counts,trial.comparison.verdict));
    counts[trial.comparison.verdict]++;
    for(const pair of trial.pairs??[trial]) assert.ok(pair.originalUnchanged && !pair.baselineMismatch);
  }
  assert.equal(trials.flaky.attempts,3);
  assert.equal(trials.flaky.consistent,false);
  assert.equal(trials.flaky.comparison.verdict,'inconclusive');
  assert.ok(trials.compiler.comparison.newFailures.some(f=>f.includes('TS2307')));
  assert.ok(trials.patch.verified);
}
if(mode==='saved'){
  assert.equal(imports.projects.length,3);
  assert.ok(imports.cases.length>=10);
  const rows=[...imports.cases,...imports.projects];
  let tp=0,fp=0,fn=0;
  for(const row of rows){
    tp+=row.actual.filter(x=>row.expected.includes(x)).length;
    fp+=row.actual.filter(x=>!row.expected.includes(x)).length;
    fn+=row.expected.filter(x=>!row.actual.includes(x)).length;
  }
  assert.deepEqual(imports.summary.combined,{tp,fp,fn,precision:tp/(tp+fp),recall:tp/(tp+fn)});
  console.log(JSON.stringify({imports:imports.summary,removalScenarios:counts},null,2));
} else console.log(JSON.stringify(mode==='static'?imports:mode==='trials'?trials:{imports,trials,counts},null,2));
