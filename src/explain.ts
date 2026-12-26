// Shared by the CLI, the browser and PDF rendering. Only fixed finding IDs
// can cross the model boundary. Never trust prose embedded in a saved report.
export const findings={
  conflict:['The recorded findings conflict.','The report contains conflicting evidence. Check the original results before acting.'],
  different:['The runs disagreed.','The clean runs produced different results, so the first result is provisional.'],
  mismatch:['The baseline differed from expectations.','The starting project did not reproduce the expected test results.'],
  resolves:['The dependency still resolves.','The candidate still finds the package, so this run cannot establish behavior without it.'],
  missing:['The comparison lacks supporting evidence.','The available fields cannot establish a repeatable removal result.'],
  incomplete:['The comparison was inconclusive.','The recorded verdict leaves the effect of removal unresolved.'],
  load:['Startup failed after the change.','The baseline loaded successfully, but the changed version failed during startup.'],
  compile:['Compilation failed after the change.','The baseline compiled successfully, but the changed version failed to compile.'],
  blocked:['Candidate tests were blocked.','The test suite could not run on the changed version. Its test behavior remains unknown.'],
  regression:['The comparison lists new failures.','The comparison identified failures that were absent from the baseline.'],
  existing:['The baseline already had failures.','Some failures occurred before the change, so they need separate investigation.'],
  repeated:['A baseline failure persisted.','At least one failure in the candidate was already present before the change.'],
  stable:['The comparison found no new failures.','Two consistent comparisons found no additional failures within the checks that ran.'],
  patch:['The report covers a proposed patch.','The candidate includes a code change, so its result describes the patched version.'],
  limitations:['The comparison lists limitations.','Review the limitations recorded for this experiment before using the result.'],
  paths:['Source paths reach this package.','The import graph contains at least one path to the package. Review the callers before removal.'],
  empty:['The graph found no source paths.','The graph found no path to the package. Script and configuration use still needs review.'],
  unresolved:['Some imports are unresolved.','The graph could not resolve every import and may omit callers.'],
  usage:['The scan lists source references.','The static scan recorded package use in the source files. Inspect these sites before changing dependencies.'],
  unused:['The scan flagged an unused candidate.','Static analysis flagged a possible unused dependency. Test removal in a disposable copy.'],
  script:['A project script refers to a package.','A script may depend on a package even when no application file imports it.'],
  static:['Only static evidence is available.','The report contains static findings without a measured removal outcome.'],
  partial:['Advisory coverage is incomplete.','The advisory check does not establish coverage of every version.'],
  advisory:['The scan lists advisory matches.','Review the reported affected versions and test available updates separately.'],
  measured:['The report marks the measurements as verified.','The measurements apply to the recorded revision and should be reproduced before relying on them.'],
  unmeasured:['The measurements are unverified.','The report does not establish reliable savings for this change.'],
  unknown:['There is insufficient evidence.','The supplied report lacks usable impact, scan or comparison data.']
} as const;
export type Code=keyof typeof findings;
export type Claim={code:Code;text:string;sources:string[]};
type RecordValue=Record<string,unknown>;
const obj=(v:unknown):RecordValue=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as RecordValue:{};
const strings=(v:unknown):v is string[]=>Array.isArray(v)&&v.every(x=>typeof x==='string'&&x.length>0);
const verdicts=['new failures','no new failures','inconclusive'];
const phases=['install','compile','load','tests'];

export function explain(raw:unknown,selected?:string){
  const d=obj(raw),c=obj(d.comparison),base=obj(d.baseline),candidate=obj(d.candidate);
  const b=obj(base.checks),a=obj(candidate.checks);
  const facts:Claim[]=[];
  const add=(code:Code,...sources:string[])=>facts.push({code,text:findings[code][0],sources});
  const verdict=typeof c.verdict==='string'&&verdicts.includes(c.verdict)?c.verdict:null;
  const comparison=d.comparison!==undefined||d.baseline!==undefined||d.candidate!==undefined;
  const patch=typeof d.diff==='string'&&d.diff.length>0;
  const target=typeof d.target==='string'?d.target:selected;
  const evidence=(key:string)=>Object.hasOwn(d,key)?'/'+key:'';
  const paths=Array.isArray(d.affected)&&d.affected.every(x=>{
    const p=obj(x);
    return strings(p.path)&&p.path.length>=2&&p.path[0]===p.file&&p.path.at(-1)===target;
  })?d.affected:null;
  const usage=Array.isArray(d.usage)&&d.usage.every(u=>typeof obj(u).package==='string'&&u.package.length)?d.usage:null;
  const unused=strings(d.unusedCandidates)?d.unusedCandidates:[];
  const scripts=Array.isArray(d.scriptOnly)?d.scriptOnly:[];
  const used=usage?.findIndex(u=>!target||u.package===target)??-1;
  const script=scripts.findIndex(s=>typeof obj(s).package==='string'&&(!target||obj(s).package===target));
  const flagged=unused.findIndex(n=>!target||n===target);
  let action='Gather a complete report before deciding whether to remove this package.';
  let status='insufficient evidence';
  if(comparison){
    const newer=strings(c.newFailures)?c.newFailures:null;
    const prior=strings(c.preExistingFailures)?c.preExistingFailures:null;
    const repeated=strings(c.repeatedFailures)?c.repeatedFailures:null;
    const limits=strings(c.limitations)?c.limitations:null;
    const checks=phases.every(k=>[b[k],a[k]].every(x=>x==='passed'||x==='failed'||x==='blocked'));
    const regression=['compile','load'].find(k=>b[k]==='passed'&&a[k]==='failed');
    const conflict=(verdict==='no new failures'&&(!!newer?.length||!!regression||
      (b.tests==='passed'&&a.tests==='failed')||a.tests==='blocked'||!!limits?.length))||
      (verdict==='new failures'&&(newer?.length===0||phases.every(k=>a[k]==='passed')))||
      (prior&&repeated&&repeated.some(id=>!prior.includes(id)))||
      (prior&&newer&&newer.some(id=>prior.includes(id)))||
      (a.tests==='passed'&&!!repeated?.length)||
      (verdict==='no new failures'&&a.tests==='failed'&&!repeated?.length)||
      (b.tests==='passed'&&!!prior?.length);
    const coherent=d.consistent===true&&d.attempts===2&&d.baselineMismatch===false&&
      base.resolved===true&&candidate.removed===true&&candidate.resolved===false&&
      b.install==='passed'&&a.install==='passed'&&b.compile==='passed'&&b.load==='passed'&&
      (b.tests==='passed'||b.tests==='failed')&&checks&&newer&&prior&&repeated&&limits&&
      d.originalUnchanged!==false&&d.cleanupVerified!==false;
    const clean=coherent&&a.compile==='passed'&&a.load==='passed'&&
      (a.tests==='passed'||(a.tests==='failed'&&!!repeated?.length))&&
      (b.tests==='passed'?prior?.length===0:!!prior?.length);
    if(conflict)add('conflict','/comparison',evidence('baseline'),evidence('candidate'));
    if(d.consistent===false)add('different','/consistent');
    if(d.baselineMismatch===true)add('mismatch','/baselineMismatch');
    if(candidate.resolved===true)add('resolves','/candidate/resolved');
    if(verdict==='inconclusive')add('incomplete','/comparison/verdict');
    else if(!coherent||!verdict||(verdict==='no new failures'&&!clean))
      add('missing',...new Set([evidence('comparison'),evidence('baseline'),evidence('candidate'),
        evidence('attempts'),evidence('consistent'),evidence('baselineMismatch')]));
    if(facts.length){
      status='review required';
      action='Keep the current dependency. Resolve the evidence gaps and repeat the experiment.';
    }else if(verdict==='new failures'){
      status='keep dependency';
      const name=typeof target==='string'&&/^(@[\w.-]+\/)?[\w.-]+$/.test(target)?target:'this dependency';
      action=patch?'Hold the patch and investigate the new failures.':
        'Keep '+name+' until the new failures are fixed. Then repeat the experiment.';
    }else{
      status='review change';
      action=patch?'Review the proposed patch and rerun the full test suite before merging.':
        'Review scripts and configuration before considering removal.';
      add('stable','/comparison/verdict','/comparison/newFailures','/consistent','/attempts','/candidate/checks');
    }
    if(patch)add('patch','/diff');
    if(regression==='load'||regression==='compile')
      add(regression,'/baseline/checks/'+regression,'/candidate/checks/'+regression);
    if(newer?.length)add('regression','/comparison/newFailures');
    if(a.tests==='blocked')add('blocked','/candidate/checks/tests');
    if(prior?.length)add('existing','/comparison/preExistingFailures');
    if(repeated?.some(id=>prior?.includes(id))&&a.tests==='failed')add('repeated','/comparison/preExistingFailures','/comparison/repeatedFailures');
    if(limits?.length)add('limitations','/comparison/limitations');
  }else if(d.savings!==undefined&&typeof d.verified==='boolean'){
    status='measurements';
    add(d.verified?'measured':'unmeasured','/verified',evidence('revision'));
    action='Repeat the measurements on the intended revision before relying on savings.';
  }else if(paths||usage||unused.length||script>=0){
    status='static review';
    add('static',paths?'/affected':usage?'/usage':unused.length?'/unusedCandidates':'/scriptOnly');
    action='Review scripts and configuration, then test changes in a disposable copy.';
  }
  if(flagged>=0)add('unused','/unusedCandidates/'+flagged);
  if(used>=0)add('usage','/usage/'+used);
  if(script>=0)add('script','/scriptOnly/'+script);
  if(paths)add(paths.length?'paths':'empty','/affected');
  if(strings(d.unresolved)&&d.unresolved.length){
    add('unresolved','/unresolved');
    if(!comparison||status==='review change')action='Resolve missing imports before deciding whether to remove the dependency.';
  }
  if(target&&flagged>=0&&(used>=0||script>=0||paths?.length)){
    add('conflict','/unusedCandidates',used>=0?'/usage':script>=0?'/scriptOnly':'/affected');
    status='review required';
    action='Resolve the conflicting usage evidence before changing dependencies.';
  }
  const advisory=obj(d.advisories);
  if(typeof advisory.status==='string'&&['partial','unknown','unavailable'].includes(advisory.status))add('partial','/advisories/status');
  if(Array.isArray(advisory.findings)&&advisory.findings.some(f=>typeof obj(f).id==='string')){
    add('advisory','/advisories/findings');
    if(!comparison)action='Review the affected versions and test available fixes.';
  }
  if(!facts.length)add('unknown','');
  const unique=[...new Map(facts.map(f=>[f.code,f])).values()];
  const reasons=unique.filter(f=>!comparison||!['usage','paths','empty','existing','repeated','blocked','limitations','script','unused','advisory','partial'].includes(f.code));
  const sources=new Set(reasons.flatMap(f=>f.sources));
  if(verdict)sources.add('/comparison/verdict');
  return {verdict,verdictSource:verdict?'/comparison/verdict':null,status,
    recommendation:{text:action,sources:[...sources]},facts:unique};
}

export type Explanation=ReturnType<typeof explain>;
export function validCodes(v:unknown):v is Code[]{
  return Array.isArray(v)&&v.length>0&&v.length<=Object.keys(findings).length&&new Set(v).size===v.length&&
    v.every(key=>typeof key==='string'&&Object.hasOwn(findings,key));
}

// A model may select, order and phrase existing findings only. No model prose,
// URLs, edits, source pointers or verdicts are ever accepted.
export function validateSelection(value:unknown,codes:Code[]){
  const rows=obj(value).summary;
  if(Object.keys(obj(value)).length!==1||!Array.isArray(rows)||!rows.length||rows.length>3)return null;
  const seen=new Set<Code>();
  const result:{source:Code;style:'plain'|'technical'}[]=[];
  for(const row of rows){
    const {source,style}=obj(row);
    if(Object.keys(obj(row)).length!==2||typeof source!=='string'||!codes.includes(source as Code)||
      seen.has(source as Code)||(style!=='plain'&&style!=='technical'))return null;
    seen.add(source as Code);
    result.push({source:source as Code,style});
  }
  return {summary:result};
}
export function renderSelection(report:Explanation,selection:unknown):Claim[]|null{
  const accepted=validateSelection(selection,report.facts.map(f=>f.code));
  if(!accepted)return null;
  return accepted.summary.map(({source,style})=>{
    const fact=report.facts.find(f=>f.code===source)!;
    return {...fact,text:findings[source][style==='plain'?1:0]};
  });
}
