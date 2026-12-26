// Coverage uses the direct declarations in this report. Only the bundled
// storefront comparison combines multiple runs of the same reviewed snapshot.
const sections=['dependencies','devDependencies','optionalDependencies','peerDependencies'];
const named=x=>typeof x==='string'&&x.length>0&&x.length<=4096;
const key=p=>JSON.stringify([p.name,p.version]);
function stable(r){
  return r.attempts===2 && r.consistent===true && r.originalUnchanged===true &&
    r.cleanupVerified===true && r.baselineMismatch===false && r.baseline?.resolved===true &&
    r.candidate?.removed===true && r.candidate.resolved===false;
}
export function verifiedPatch(r){
  const c=r.comparison;
  return stable(r) && r.verified===true && r.secondPassDiff==='' && r.target==='lodash' &&
    r.diff?.includes('new Set(') && r.candidate.build==='passed' &&
    ['install','compile','load'].every(k=>r.candidate.checks?.[k]==='passed') &&
    c?.verdict==='no new failures' && !c.limitations.length && !c.newFailures.length &&
    c.preExistingFailures.length===1 && c.repeatedFailures?.length===1 &&
    c.repeatedFailures[0]===c.preExistingFailures[0] && r.candidate.checks.tests==='failed';
}
export function health(data,trials=[data],exampleCheck){
  const {inventory,unusedCandidates,baseline,advisories}=data;
  if(inventory===undefined)return null;
  if(!Array.isArray(inventory)||inventory.some(p=>!named(p?.name)||!sections.includes(p.section)||
      !(p.locked===null||named(p.locked))))throw Error('Invalid inventory');
  const names=inventory.map(p=>p.name), total=names.length;
  if(new Set(names).size!==total)throw Error('Duplicate declaration');
  const runtime=inventory.filter(p=>p.section==='dependencies').map(p=>p.name);
  const observed=data.consistent===true && data.attempts===2 && data.baselineMismatch===false &&
    baseline?.checks?.load==='passed' && Array.isArray(baseline.loadedPackages);
  const loaded=new Set(observed?baseline.loadedPackages:[]);
  const candidates=new Set(unusedCandidates??[]);
  const tested=new Set(trials.filter(r=>stable(r)&&r.diff===undefined&&
    r.snapshotSha256===data.snapshotSha256&&['new failures','no new failures'].includes(r.comparison?.verdict))
    .map(r=>r.target));
  const missing=names.filter(n=>!tested.has(n));
  const versions=exampleCheck?[exampleCheck]:advisories?.checkedVersions??[];
  if(!Array.isArray(versions)||versions.some(v=>!named(v?.name)||!named(v.version)||typeof v.affected!=='boolean')||
    (!exampleCheck&&versions.length&&versions.length!==advisories.checked))throw Error('Invalid coverage');
  const checked=new Map(versions.map(v=>[key(v),v.affected]));
  if(checked.size!==versions.length)throw Error('Duplicate advisory check');
  const screened=inventory.filter(p=>checked.has(key({name:p.name,version:p.locked})));
  const affected=screened.filter(p=>checked.get(key({name:p.name,version:p.locked}))).map(p=>p.name);
  return {total,items:[
    {title:'Loaded at startup',matches:names.filter(n=>loaded.has(n)),denominator:total,
      covered:observed?total:0,note:observed?'Baseline entry point only':'No repeatable startup trace'},
    {title:'Unused candidates',matches:runtime.filter(n=>candidates.has(n)),denominator:runtime.length,
      covered:unusedCandidates?runtime.length:0,note:'Runtime declarations only'},
    {title:'Advisory-affected',matches:affected,denominator:screened.length,covered:screened.length,
      note:exampleCheck?'Lodash · GHSA-29mw-wpgm-hmr9 only':screened.length?'Exact versions checked by OSV':'No direct versions checked'},
    {title:'Unverified removals',matches:missing,denominator:total,covered:total-missing.length,
      note:'No conclusive removal trial',complement:true}
  ]};
}
