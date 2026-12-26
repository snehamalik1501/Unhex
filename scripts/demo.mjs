import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const git = (...args) => execFileSync('git',args,{encoding:'utf8'}).trim();
const revision = git('rev-parse','HEAD');
function snapshot() {
  return git('ls-files','storefront').split('\n').map(file =>
    [file,createHash('sha256').update(readFileSync(file)).digest('hex')]);
}
const before = snapshot();
assert.ok(before.length && !git('status','--porcelain','--','storefront'));
function cli(command,...args) {
  return execFileSync(process.execPath,['dist/cli.js',command,'storefront',...args],{encoding:'utf8'});
}
const json = (cmd,...args) => JSON.parse(cli(cmd,...args,'--json'));
try {
  console.log('Unhex demo at '+revision);
  const scan = json('scan');
  assert.deepEqual(scan.unusedCandidates,['is-number']);
  assert.ok(scan.usage.some(u => u.package==='lodash' && u.imported==='uniq'));
  console.log('Unused candidate: '+scan.unusedCandidates[0]);
  let digest;
  for (const target of ['is-number','lodash']) {
    const used = target==='lodash';
    console.log(cli('impact',target));
    const graph = json('impact',target);
    assert.deepEqual(graph.unresolved,[]);
    if (used) {
      assert.deepEqual(graph.affected[1].path,['src/checkout.ts','src/cart.ts','lodash']);
      assert.ok(!graph.affected.some(a => a.file==='src/account.ts'));
    } else assert.deepEqual(graph.affected,[]);
    console.log('Running two clean baseline and removal pairs for '+target+' ...');
    const r = json('simulate',target);
    assert.deepEqual(r.affected,graph.affected);
    assert.ok(r.consistent && r.attempts===2 && r.originalUnchanged && !r.baselineMismatch);
    digest ??= r.snapshotSha256;
    assert.equal(r.snapshotSha256,digest);
    assert.equal(r.baseline.resolved,true);
    assert.equal(r.candidate.resolved,false);
    assert.equal(r.candidate.removed,true);
    assert.equal(r.candidate.install,'passed');
    assert.notEqual(r.baseline.lockSha256,r.candidate.lockSha256);
    const c = r.comparison;
    assert.deepEqual(c.preExistingFailures,['test: src/storefront.test.ts :: legacy delivery estimate']);
    assert.equal(c.verdict,used?'new failures':'no new failures');
    if (used) {
      assert.equal(c.newFailures.length,1);
      assert.match(c.newFailures[0],/ERR_MODULE_NOT_FOUND.*lodash.*cart.js/);
      assert.equal(r.candidate.checks.tests,'blocked');
    } else {
      assert.deepEqual(c.newFailures,[]);
      assert.deepEqual(r.baseline.tests,r.candidate.tests);
      assert.deepEqual(c.repeatedFailures,c.preExistingFailures);
    }
    console.log(JSON.stringify({target,attempts:r.attempts,consistent:r.consistent,
      snapshot:digest,checks:r.candidate.checks,...c,nextStep:r.nextStep},null,2));
  }
  console.log('Verifying the native replacement twice ...');
  const patch = json('patch');
  assert.equal(patch.snapshotSha256,digest);
  assert.ok(patch.verified && patch.consistent && patch.originalUnchanged);
  assert.equal(patch.secondPassDiff,'');
  assert.deepEqual(patch.candidate.tests,patch.baseline.tests);
  console.log(JSON.stringify({scenario:'Replace uniq and remove lodash',...patch.comparison},null,2));
} finally {
  assert.deepEqual(snapshot(),before);
  assert.equal(git('status','--porcelain','--','storefront'),'');
  assert.equal(git('rev-parse','HEAD'),revision);
}
console.log('PASS: all three verdicts repeated and original storefront unchanged.');
