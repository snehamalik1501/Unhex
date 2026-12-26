import React from 'react';

export function Health({summary:{total,items}}){
  return <section className="health" aria-label="Project health">
    <div className="line"><h2>Project health</h2>
      <span>Baseline · {total} direct {total===1?'package':'packages'}</span></div>
    {!total?<p>No direct packages declared. Coverage is unavailable.</p>:
    <div className="health-list">{items.map(({title,matches,denominator,covered,note,complement})=>{
      const known=denominator>0&&(covered>0||complement);
      return <div key={title} className="indicator">
        <h3>{title}</h3>
        <div className="fraction">{known?matches.length:'—'} <span>/ {denominator}</span></div>
        <div className="scope">Coverage {covered} / {total}</div>
        <div className="track" aria-hidden="true"><div style={{width:100*covered/total+'%'}}/></div>
        <small>{note}</small>
        {known&&matches.length>0&&<details><summary>View packages</summary>{matches.join(', ')}</details>}
      </div>
    })}</div>}
  </section>
}

function Hunk({text}){
  return <pre>{text.trimEnd().split('\n').map((line,i)=>
    <span key={i} className={/^(--- |\+\+\+ |@@)/.test(line)?'meta':line.startsWith('+')?'addition':line.startsWith('-')?'deletion':''}>{line+'\n'}</span>)}</pre>;
}

export function Patch({report:r,bundled}){
  const [source,...files]=r.diff.split(/\n(?=--- a\/)/);
  return <div className="patch">
    <h3>{r.verified?(bundled?'Verified patch':'Patch verified in supplied report'):'Unverified patch'}</h3>
    {r.verified&&<p>Two consistent runs · Second pass made no changes</p>}
    <Hunk text={source}/>
    {!!files.length&&<details><summary>Other changed files ({files.length})</summary>
      {files.map((text,i)=><Hunk key={i} text={text}/>)}</details>}
  </div>
}
