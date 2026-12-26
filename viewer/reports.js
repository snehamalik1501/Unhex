import {health,verifiedPatch} from './health.js';
const str = x => typeof x === 'string' && x.length > 0 && x.length <= 4096;
const list = a => Array.isArray(a) && a.every(str);
const obj = x => x && typeof x === 'object' && !Array.isArray(x);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const date=s=>str(s)&&Number.isFinite(Date.parse(s));
export const metrics=[
  ['rawBytes','Raw bundle','B'],['gzipBytes','Gzip bundle','B'],
  ['runtimePackages','Runtime packages',''],['scanMedianMs','Median scan','ms']
];
export function measurements(data){
  if(!obj(data.before)||!obj(data.after)||!obj(data.savings)||!str(data.revision)||
    typeof data.verified!=='boolean')throw Error();
  if(!data.verified)return {revision:data.revision,rows:[]};
  const rows=metrics.map(([key,label,unit])=>{
    const before=data.before[key],after=data.after[key],delta=data.savings[key];
    if(!count(before)||!count(after)||delta!==before-after)throw Error();
    return {key,label,unit,before,after,delta};
  });
  return {revision:data.revision,rows};
}
function validateAdvisories(a){
  if(!obj(a)||!['available','partial','unavailable','unknown'].includes(a.status)||
    !count(a.total)||!count(a.checked)||a.checked>a.total||!list(a.unknown)||
    (a.checked?!date(a.checkedAt):a.checkedAt!==null)||
    (['available','partial'].includes(a.status)!==!!a.checked)||
    (a.status==='available'&&a.total!==a.checked)||
    !Array.isArray(a.findings)||(!a.checked&&a.findings.length)||!a.findings.every(f=>obj(f)&&
      str(f.name)&&str(f.version)&&str(f.id)&&/^[-\w.]{1,120}$/.test(f.id)&&date(f.modified)&&
      typeof f.details==='boolean'&&list(f.ranges)&&list(f.fixes)))throw Error();
}
export function decode(data) {
  if (!obj(data)) throw Error();
  if(data.savings!==undefined)return [{measurements:measurements(data)}];
  const {target,usage,affected,comparison,unusedCandidates=[],scriptOnly=[],candidate,baseline,unresolved=[]} = data;
  if (!Array.isArray(scriptOnly) || !scriptOnly.every(s=>obj(s) && [s.package,s.script,s.command].every(str))) throw Error();
  if (!list(unusedCandidates) || !list(unresolved)) throw Error();
  if (usage !== undefined && (!Array.isArray(usage) || !usage.every(u=>obj(u) &&
      [u.file,u.package,u.kind,u.imported].every(str) && Number.isSafeInteger(u.line) && u.line>0))) throw Error();
  if (target === undefined && Array.isArray(usage)) {
    const {github,advisories}=data;
    if(advisories!==undefined)validateAdvisories(advisories);
    const summary=health(data);
    if(github!==undefined && (!obj(github) || !str(github.repo) || !/^[\w-]+\/[\w.-]+$/.test(github.repo) ||
      /^\.+$/.test(github.repo.split('/')[1]) || !str(github.revision) || !/^[0-9a-f]{40}$/.test(github.revision) ||
      usage.some(item=>item.file.split('/').some(part=>!part || part==='.' || part==='..')))) throw Error();
    const names = [...new Set([...usage.map(u=>u.package),...unusedCandidates,...scriptOnly.map(s=>s.package)])];
    if(!names.length && (github||advisories||Array.isArray(data.unusedCandidates)))return [{target:'No package imports found',usage:[],github,advisories,health:summary}];
    if (!names.length) throw Error();
    return names.map(name=>({target:name,github,advisories,health:summary,scripts:scriptOnly.filter(s=>s.package===name),usage:usage.filter(u=>u.package===name),unused:unusedCandidates.includes(name)}));
  }
  if (!str(target) || !(affected || comparison || candidate)) throw Error();
  if (affected !== undefined && (!Array.isArray(affected) || affected.length>2000 ||
    !affected.every(a=>obj(a) && str(a.file) && ['direct','indirect'].includes(a.kind) &&
      list(a.path) && a.path.length>=2 && a.path.length<=150 && a.path[0]===a.file && a.path.at(-1)===target))) throw Error();
  if (comparison !== undefined && (!obj(comparison) ||
    (comparison.repeatedFailures!==undefined&&!list(comparison.repeatedFailures)) ||
    !['new failures','no new failures','inconclusive'].includes(comparison.verdict) ||
    ![comparison.newFailures,comparison.preExistingFailures,comparison.limitations].every(list))) throw Error();
  if (candidate !== undefined || comparison || baseline !== undefined) {
    for (const run of [candidate,baseline]) {
      if (!obj(run) || !str(run.build) || !str(run.install)) throw Error();
      if (run.checks !== undefined && (!obj(run.checks) || !Object.values(run.checks).every(str))) throw Error();
      if (run.diagnostic !== undefined && typeof run.diagnostic !== 'string') throw Error();
      if (run.loadedPackages!==undefined&&!list(run.loadedPackages))throw Error();
    }
  }
  if (data.nextStep !== undefined && !str(data.nextStep)) throw Error();
  const simulation=data.profile!==undefined;
  if(simulation&&(!['storefront','meter'].includes(data.profile)||!comparison||![2,3].includes(data.attempts)||
    !str(data.snapshotSha256)||!/^[a-f0-9]{64}$/.test(data.snapshotSha256)||
    data.originalUnchanged!==true||data.cleanupVerified!==true))throw Error();
  if(data.diff!==undefined&&typeof data.diff!=='string')throw Error();
  if(data.advisories!==undefined)validateAdvisories(data.advisories);
  return [{target,usage,affected,comparison,candidate,baseline,unresolved,nextStep:data.nextStep,
    health:health(data),diff:data.diff,verified:verifiedPatch(data),
    simulation:simulation?{profile:data.profile,attempts:data.attempts,hash:data.snapshotSha256}:null,
    patched: typeof data.diff==='string',consistent:data.consistent===true}];
}
