import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';

const reports=[];
for(const target of ['lodash','is-number','patch']){
  const patch=target==='patch';
  console.log('Checking storefront / '+target);
  const args=patch?['patch','storefront']:['simulate','storefront',target];
  const report=JSON.parse(execFileSync(process.execPath,['dist/cli.js',...args,'--json'],
    {encoding:'utf8',windowsHide:true,timeout:1200000}));
  const {baseline,candidate,comparison}=report;
  assert.equal(report.consistent,true);
  assert.equal(report.attempts,2);
  assert.equal(report.baselineMismatch,false);
  assert.equal(report.originalUnchanged && report.cleanupVerified,true);
  assert.deepEqual(baseline.loadedPackages,['lodash']);
  assert.deepEqual(comparison.preExistingFailures,['test: src/storefront.test.ts :: legacy delivery estimate']);
  if(target==='lodash'){
    assert.equal(candidate.checks.load,'failed');
    assert.match(comparison.newFailures[0],/Cannot find package 'lodash'/);
    assert.equal(comparison.verdict,'new failures');
  }else{
    assert.equal(comparison.verdict,'no new failures');
    assert.deepEqual(comparison.repeatedFailures,comparison.preExistingFailures);
    assert.deepEqual(candidate.loadedPackages,patch?[]:['lodash']);
  }
  if(patch)assert.equal(report.verified,true);
  if(reports.length){
    assert.equal(reports[0].snapshotSha256,report.snapshotSha256);
    assert.deepEqual(reports[0].inventory,report.inventory);
  }
  delete candidate.diagnostic;
  reports.push(report);
}
mkdirSync('evidence/week20',{recursive:true});
writeFileSync('evidence/week20/storefront.json',JSON.stringify(reports,null,2)+'\n');
console.log('All three cases reproduced on '+reports[0].snapshotSha256);
