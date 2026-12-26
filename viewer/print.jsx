import React from 'react';
import {decode} from './reports.js';
import {explain} from '../src/explain.ts';

const css=`
@page{size:A4;margin:17mm 16mm 19mm}
@media print{#root>header,#root>main{display:none!important}html,body{background:white!important;margin:0!important}}
.paper{font:10pt/1.43 "Segoe UI",Arial,sans-serif;color:#152e4c;overflow-wrap:anywhere;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.paper *{box-sizing:border-box}
.paper .mast{display:flex;justify-content:space-between;align-items:center;padding-bottom:8pt;border-bottom:2pt solid #136f73}
.paper .mast b{font-size:14pt;letter-spacing:-.35pt}
.paper .eyebrow{font-size:8pt;color:#106562;letter-spacing:1.25pt;text-transform:uppercase;font-weight:700}
.paper h1{font-size:22pt;line-height:1.16;letter-spacing:-.5pt;margin:13pt 0 5pt}
.paper h2{font-size:12pt;letter-spacing:-.15pt;margin:12pt 0 4pt;color:#16375f;break-after:avoid}
.paper p{font:inherit;color:inherit;margin:3pt 0}
.paper .sub{font-size:9pt;color:#4a617a}
.paper .numbers{display:flex;background:#eff5fa;border-radius:5pt;margin:11pt 0;break-inside:avoid}
.paper .numbers div{flex:1;padding:8pt 10pt;color:#435a76;font-size:9pt}
.paper .numbers strong{display:block;font-size:16pt;color:#14385c}
.paper .entry{border-top:.65pt solid #d7e2ed;padding:5pt 0;break-inside:avoid}
.paper .entry b{font-size:9pt;margin-right:6pt;color:#275881}
.paper .entry code{font:9pt/1.4 Consolas,monospace}
.paper .action{background:#e7f7f4;border-left:3pt solid #147570;padding:8pt 11pt;margin:10pt 0 5pt;break-inside:avoid}
.paper .action p{margin:2pt 0 0}
.paper table{width:100%;border-collapse:collapse;font:inherit;table-layout:fixed;margin:3pt 0 7pt}
.paper td,.paper th{font:inherit;text-align:left;padding:4pt 7pt;border-bottom:.6pt solid #d3deea;text-transform:none}
.paper th{font-weight:bold;color:#34506b;background:#edf3fa}
.paper tr{break-inside:avoid}
.paper .failed{color:#a02a35;font-weight:bold}.paper .passed{color:#11674d}
.paper a{color:#12589d}.paper .muted{color:#556782;font-size:9pt}
.paper .failure{color:#912733}.paper .group{break-inside:avoid}
`;

const text=x=>typeof x==='string'&&x.trim()?x:null;
const phases=['install','compile','load','tests'];
function Numbers({items}){
  return <div className="numbers">{items.map(([label,value])=><div key={label}><strong>{value??'—'}</strong>{label}</div>)}</div>
}
function Entries({items,title}){
  return items?.length?<><h2>{title}</h2>{items.map((item,i)=><div key={i} className="entry">{item}</div>)}</>:null;
}
function Table({columns,rows}){
  return <table><thead><tr>{columns.map(s=><th key={s}>{s}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{row.map((value,j)=><td key={j} className={['passed','failed'].includes(value)?value:''}>{value}</td>)}</tr>)}</tbody></table>
}
export function PrintReport({source:d}){
  const [r]=decode(d);
  const a=r.advisories??(r.measurements?undefined:d.advisories),c=r.comparison,paths=r.affected;
  const scan=!d.target&&!r.measurements;
  const revision=text(d.github?.revision)??text(d.revision)??text(d.snapshotSha256);
  const measured=r.measurements?.rows;
  const direct=paths?.filter(x=>x.kind==='direct').length;
  const title=r.measurements?'Measured savings':scan?(text(d.github?.repo)??'Dependency scan'):
    (r.patched?'Patch review':c?'Removal review':'Impact review')+' · '+r.target;
  const limits=[...(c?.limitations??[]),...(r.unresolved??[]).map(s=>'Unresolved import · '+s)];
  if(!revision)limits.push('No revision or snapshot was recorded.');
  if(!r.measurements&&!paths)limits.push('Impact paths were not analyzed.');
  if(!r.candidate&&!r.measurements)limits.push('No baseline and candidate experiment was recorded.');
  if(!measured?.length)limits.push('Measurements unavailable. No verified savings were included.');
  if(!a)limits.push('Advisories were not checked in this report.');
  else{
    if(a.status!=='available')limits.push('Advisory coverage is '+a.status+'.');
    if(a.unknown.length)limits.push('Unsupported or unknown versions · '+a.unknown.join(', '));
  }
  if(c&&!r.consistent)limits.push('Repeatability was not confirmed.');
  if(r.patched&&!r.verified)limits.push('Patch verification is incomplete.');
  const next=explain(d).recommendation;
  return <div className="paper"><style>{css}</style>
    <div className="mast"><b>Unhex</b><span className="eyebrow">Dependency report</span></div>
    <h1>{title}</h1>
    <p className="sub">Revision · {revision??'Unavailable'}</p>
    {text(d.snapshotSha256)&&d.snapshotSha256!==revision&&<p className="sub">Snapshot · {d.snapshotSha256}</p>}
    {c&&<p><b>{c.verdict}</b>{r.simulation&&' · '+r.simulation.profile+' · '+r.simulation.attempts+' runs'}{r.patched&&r.verified?' · Patch verified in report':''}</p>}
    {!measured&&<Numbers items={scan?[
      ['Direct packages',d.inventory?.length],['Usage records',d.usage.length],['Unused candidates',d.unusedCandidates?.length],['Advisory findings',a?.checked?a.findings.length:null]
    ]:[['Direct paths',direct],['Indirect paths',paths?paths.length-direct:null],['New failures',c?.newFailures.length],['Existing failures',c?.preExistingFailures.length]]}/>}
    <div className="action"><div className="eyebrow">Recommended next action</div><p>{next.text}</p>
      <div className="muted">{next.sources.map(s=>'#'+s).join(' · ')}</div></div>
    {r.candidate&&<div className="group"><h2>Before and after</h2>
      <Table columns={['Check','Baseline',r.patched?'After patch':'After removal']} rows={phases.map(k=>[k,...[r.baseline,r.candidate].map(v=>v.checks?.[k]??(k==='install'?v.install:'Unavailable'))])}/></div>}
    <Entries title="New failures" items={c?.newFailures.map((s,i)=><span className="failure" key={i}>{s}</span>)}/>
    <Entries title="Existing failures" items={c?.preExistingFailures.map(s=>s+(c.repeatedFailures?.includes(s)?' · repeated':r.candidate?.checks?.tests==='blocked'?' · candidate tests blocked':''))}/>
    {paths&&<><h2>Affected paths · {paths.length}</h2>
      {!paths.length&&<p>No source paths found.</p>}
      {paths.map((x,i)=><div key={i} className="entry"><b>{i+1} · {x.kind}</b><code>{x.path.join(' → ')}</code></div>)}</>}
    {scan&&<><Entries title="Unused candidates" items={d.unusedCandidates}/>
      <Entries title="Script-only packages" items={d.scriptOnly?.map(s=>s.package+' · '+s.script+' · '+s.command)}/></>}
    {!!measured?.length&&<><h2>Verified measurements</h2><Table columns={['Metric','Before','After','Savings']} rows={measured.map(m=>[m.label,...[m.before,m.after,m.delta].map(n=>String(n)+' '+m.unit)])}/></>}
    {a&&<><h2>OSV advisories · {a.status}</h2>
      <p>{a.checked} of {a.total} locked versions checked{a.checkedAt?' · '+a.checkedAt:''}</p>
      {a.findings.map((f,i)=><div className="entry" key={i}><b>{f.name}@{f.version}</b>
        <a href={'https://osv.dev/vulnerability/'+f.id}>{f.id}</a>
        <div className="muted">Published fixes · {f.fixes.join(', ')||(f.details?'None listed':'Unavailable')}</div></div>)}</>}
    <Entries title="Limitations" items={limits}/>
    {scan&&<Entries title={'Source locations · '+d.usage.length} items={d.usage.map((u,i)=><React.Fragment key={i}><b>{u.package}</b><code>{u.file}:{u.line}</code> · {u.kind} · {u.imported}</React.Fragment>)}/>}
  </div>
}
