import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const old=read('evidence/week11/imports.json');
const current=read(process.argv[2]??'evidence/week13/imports.json');
for(const key of ['cases','projects']){
  assert.equal(current[key].length,old[key].length);
  for(const [i,row] of current[key].entries()){
    const base=old[key][i];
    for(const field of ['name','code','revision','expected']) assert.deepEqual(row[field],base[field]);
    assert.match(row.before,/^[a-f0-9]{64}$/);
    assert.equal(row.before,row.after);
    assert.deepEqual(row.actual,row.expected);
  }
}
assert.deepEqual(current.summary.combined,{tp:69,fp:0,fn:0,precision:1,recall:1});
console.log(JSON.stringify({before:old.summary,after:current.summary,unchangedInputs:17,labelsUnchanged:true},null,2));
