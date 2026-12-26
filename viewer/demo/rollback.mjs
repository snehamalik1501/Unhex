import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const checksum=data=>createHash('sha256').update(data).digest('hex');
const folder='evidence/week18';
const copy=readFileSync(folder+'/rollback.html');
const expected=readFileSync(folder+'/SHA256SUMS.txt','utf8').trim().split(/\s+/)[0];
assert.equal(checksum(copy),expected,'The Week 18 rollback copy has changed.');
const target='viewer/dist/Unhex-Demo.html';
mkdirSync('viewer/dist',{recursive:true});
if(existsSync(target)){
  const current=readFileSync(target);
  if(checksum(current)!==expected){
    const backup='viewer/dist/before-rollback-'+checksum(current)+'.html';
    if(!existsSync(backup))writeFileSync(backup,current,{flag:'wx'});
    assert.equal(checksum(readFileSync(backup)),checksum(current));
    console.log('Previous build saved to '+backup);
  }
}
writeFileSync(target,copy);
assert.equal(checksum(readFileSync(target)),expected);
console.log('Restored and verified the Week 18 demo.');
