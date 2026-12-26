import React,{useState} from 'react';
import {explain,renderSelection} from '../src/explain.ts';

function Sources({claim}){
  return <details className="citations"><summary>{claim.sources.length===1?'Source':'Sources · '+claim.sources.length}</summary>
    {claim.sources.map((s,i)=><code key={i}>#{s}</code>)}
  </details>
}
function Claims({items}){
  return <ul>{items.map(f=><li key={f.code}><span>{f.text}</span><Sources claim={f}/></li>)}</ul>
}

export function Explanation({source,target,live}){
  const report=explain(source,target);
  const [state,set]=useState({status:'off'});
  async function request(){
    set({status:'loading'});
    try{
      const res=await fetch('/api/explain',{method:'POST',headers:{'Content-Type':'application/json',
        'X-Local-Session':document.querySelector('meta[name="local-session"]').content},
        body:JSON.stringify({optIn:true,codes:report.facts.map(f=>f.code)})});
      if(!res.ok)throw Error();
      const result=await res.json();
      if(result.status==='unavailable')throw Error();
      const items=result.status==='ready'?renderSelection(report,result.selection):null;
      set(items?{status:'ready',items}:{status:'rejected'});
    }catch{set({status:'unavailable'})}
  }
  return <section className="explanation" aria-label="Evidence and recommendation">
    <div className="explain-head"><h2>Recommendation</h2>
      {report.verdict&&<span>Reported verdict · <b>{report.verdict}</b> <code>#/comparison/verdict</code></span>}
    </div>
    <div className="advice">{report.recommendation.text}<Sources claim={report.recommendation}/></div>
    <details className="reasons" open={report.status==='review required'}>
      <summary>Review evidence ({report.facts.length})</summary>
      <Claims items={report.facts}/>
    </details>
    {live&&<div className="ai-row">
      <div><strong>Optional local AI</strong>
        <p>For this request only, Qwen in Ollama selects and orders approved explanations. Only finding categories are shared. The verdict and files stay unchanged.</p></div>
      <button disabled={state.status==='loading'} onClick={request}>{state.status==='loading'?'Summarizing…':'Summarize with local AI'}</button>
    </div>}
    <div aria-live="polite">
      {state.status==='ready'&&<div className="ai-result"><h3>Local AI summary</h3><Claims items={state.items}/></div>}
      {state.status==='rejected'&&<p>Unsupported model response rejected. The original evidence is still available.</p>}
      {state.status==='unavailable'&&<p>Local AI unavailable. The recommendation and evidence are still available.</p>}
    </div>
  </section>
}
