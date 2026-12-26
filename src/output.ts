import { scan, checkProject } from './scan.js';
import { directDependencies } from './changes.js';
import { impact } from './graph.js';
import { simulate } from './sandbox.js';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

function revision(root:string,project:unknown,data:ReturnType<typeof scan>){
  const fingerprint=createHash('sha256').update(JSON.stringify([project,data.usage,data.review])).digest('hex').slice(0,12);
  let head='local';
  try{
    const value=execFileSync('git',['rev-parse','--verify','HEAD'],{
      cwd:root,windowsHide:true,timeout:4000,encoding:'utf8',stdio:['ignore','pipe','ignore']
    }).trim();
    if(/^[a-f0-9]{40,64}$/.test(value))head=value;
  }catch{/* A local project may have no Git history. */}
  return head+'+'+fingerprint;
}

type Run = {checks: Record<string,string>; resolved: boolean|null; issue?:string; phase?:string};
type Experiment = {
  baseline: Run; candidate: Run; attempts:number; consistent:boolean; originalUnchanged:boolean;
  comparison: {verdict:string; preExistingFailures:string[]; newFailures:string[]; limitations:string[]};
};

export function scanReport(root:string, json:boolean, project=checkProject(root)) {
  const data = scan(root,project);
  const nextStep = data.unusedCandidates.length
    ? 'Review scripts and configuration before testing removal of ' + data.unusedCandidates.join(', ') + '.'
    : 'Inspect the impact of a package before removing it.';
  if (json) return JSON.stringify({...data,revision:revision(root,project,data),inventory:directDependencies(project.manifest,project.lock),nextStep},null,2);
  return ['PACKAGE USAGE', ...data.usage.map(u =>
    u.file + ':' + u.line + '  ' + u.kind + '  ' + u.specifier + ' / ' + u.imported +
    (u.enclosingFunction ? ' in ' + u.enclosingFunction : '') + ' [' + u.confidence + ']'),
    ...data.scriptOnly.map(r=>'Review script-only dependency: '+r.package+' ('+r.script+' uses '+r.command+')'),
    'Unused candidates: ' + (data.unusedCandidates.join(', ') || 'none'),
    ...data.review.map(r => 'Review ' + r.file + ':' + r.line + '  ' + r.reference),
    'Next: ' + nextStep].join('\n');
}

export function recommendation(target:string,unresolved:string[],experiment?:Experiment){
  const comparison = experiment?.comparison;
  return comparison?.verdict === 'new failures'
    ? 'Keep ' + target + ' until the new failures are fixed. Then repeat the experiment.'
    : comparison?.verdict === 'inconclusive'
    ? 'Resolve the listed limitations and repeat the experiment.'
    : unresolved.length ? 'Resolve the missing imports before deciding.'
    : experiment ? 'Review scripts and configuration before considering removal.'
    : 'Review the paths and test removal in a disposable copy.';
}

export function targetContext(root:string,target:string,graph=impact(root,target)) {
  const project=checkProject(root);
  const data=scan(root,project);
  return {...graph,revision:revision(root,project,data),usage:data.usage.filter(u=>u.package===target),unusedCandidates:data.unusedCandidates,
    inventory:directDependencies(project.manifest,project.lock)};
}

export function packageReport(root:string,target:string,execute:boolean,json:boolean) {
  const graph = impact(root,target);
  const experiment: Experiment|undefined = execute ? simulate(root,target) : undefined;
  const comparison = experiment?.comparison;
  const nextStep = recommendation(target,graph.unresolved,experiment);
  if (json) return JSON.stringify({...targetContext(root,target,graph),...experiment,nextStep},null,2);
  const lines = [(execute ? 'REMOVAL' : 'IMPACT') + '  ' + target,
    ...graph.affected.map(a => a.kind.padEnd(9) + a.path.join(' -> '))];
  if (!graph.affected.length) lines.push('No source paths found.');
  for (const group of graph.cycles) lines.push('Cycle group: ' + group.join(', '));
  for (const item of graph.unresolved) lines.push('Unresolved: ' + item);
  const lock = graph.lockfile;
  lines.push('Lockfile: ' + (lock.targetStillReachable === undefined ? lock.status :
    (lock.targetStillReachable ? 'still reachable' : 'no remaining path') +
    ' | retained packages: ' + lock.retained!.length));
  if (experiment && comparison) {
    lines.push('Verdict: ' + comparison.verdict + ' (' + experiment.attempts +
      (experiment.consistent ? ' consistent runs)' : ' inconsistent runs)'));
    for (const [name,r] of [['Baseline',experiment.baseline],['Candidate',experiment.candidate]] as const) {
      lines.push(name + ': ' + Object.entries(r.checks).map(([k,v]) => k+' '+v).join(' | '));
      if (r.issue) lines.push(name + ' ' + r.phase + ': ' + r.issue);
    }
    lines.push('Resolves after removal: ' + (experiment.candidate.resolved ?? 'unknown'));
    for (const id of comparison.preExistingFailures) lines.push('Existing: ' + id);
    for (const id of comparison.newFailures) lines.push('New: ' + id);
    for (const item of comparison.limitations) lines.push('Unresolved: ' + item);
    lines.push('Original unchanged: ' + experiment.originalUnchanged);
  }
  return [...lines,'Next: ' + nextStep].join('\n');
}
