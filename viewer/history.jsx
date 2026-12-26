import React,{useEffect,useState} from 'react';
import {decode} from './reports.js';

function describe(run){
  const [head,hash]=run.revision.split('+');
  return run.label+' · '+head.slice(0,10)+(hash?'+'+hash:'')+' · '+new Date(run.createdAt).toLocaleString()+' · v'+run.toolVersion;
}
function Version({item}){
  return item?<><code>{item.locked??'Unresolved'}</code><span>{item.requested} · {item.section}</span></>:'—';
}
function Comparison({delta,baseline,current}){
  const rows=[
    ...delta.added.map(after=>({kind:'Added',after})),
    ...delta.removed.map(before=>({kind:'Removed',before})),
    ...delta.changed.map(pair=>({kind:'Changed',...pair}))
  ];
  const revision=run=>run.revision.replace(/^([0-9a-f]{10})[0-9a-f]{30,54}/,'$1');
  return <div className="delta" aria-live="polite">
    <h2>{current.label} · Direct dependencies</h2>
    <p>{delta.added.length} added · {delta.removed.length} removed · {delta.changed.length} changed</p>
    {!rows.length?<p>No direct dependency changes between these scans.</p>:
      <div className="scroll"><table>
        <thead><tr><th>Package</th><th>Change</th>
          <th title={describe(baseline)}>Baseline · {revision(baseline)}</th>
          <th title={describe(current)}>Selected · {revision(current)}</th></tr></thead>
        <tbody>{rows.map(({kind,before,after})=>{
          const name=(before??after).name;
          return <tr key={name}><td><code>{name}</code></td>
            <td><span className={'state '+(kind==='Added'?'green':kind==='Removed'?'red':'')}>{kind}</span></td>
            <td><Version item={before}/></td><td><Version item={after}/></td></tr>;
        })}</tbody>
      </table></div>}
  </div>;
}
export function History({api,load,warn,busy,setBusy,latest}){
  const [runs,setRuns]=useState([]),[status,setStatus]=useState(''),[open,toggle]=useState(false);
  const [before,first]=useState(''),[after,last]=useState(''),[delta,show]=useState(null);
  const [pending,confirm]=useState(''),[keep,setKeep]=useState(''),[notice,notify]=useState('');
  const current=runs.find(r=>r.id===after);
  const previous=runs.filter(r=>r.project===current?.project&&r.id!==after);
  function select(list,id){
    last(id);show(null);confirm('');notify('');
    const index=list.findIndex(r=>r.id===id);
    setKeep(String(list[index]?.keep??''));
    const sibling=r=>r.project===list[index]?.project&&r.id!==id;
    const closest=list.slice(index+1).find(sibling)??list.slice(0,index).reverse().find(sibling);
    first(closest?.id??'');
  }
  useEffect(()=>{
    let active=true;
    api('history').then(({enabled,runs})=>{
      if(!active)return;
      setStatus(enabled?'ready':'off');setRuns(runs);
      select(runs,runs[0]?.id??'');
    }).catch(()=>{if(active)setStatus('unavailable')});
    return ()=>{active=false};
  },[latest]);
  async function request(id,reverse=false){
    setBusy(true);warn('');
    try{
      if(id){
        const row=await api('history/'+id);
        const source={...row.report,revision:row.revision};
        load(decode(source),describe(row),source);
      }else{
        const [from,to]=reverse?[after,before]:[before,after];
        const result=await api('history/compare?before='+from+'&after='+to);
        first(from);last(to);show(result);
      }
    }catch(e){warn(e.message||'Could not load scan history.')}
    finally{setBusy(false)}
  }
  async function apply(){
    setBusy(true);warn('');
    try{
      const path='history/'+after;
      const {count}=pending==='delete'?await api(path,'DELETE'):
        await api(path+'/retention','PUT',{keep:keep?Number(keep):null});
      const {runs:list}=await api('history');
      setRuns(list);
      select(list,list.find(r=>r.id===after)?.id??list.find(r=>r.project===current.project)?.id??list[0]?.id??'');
      notify(pending==='delete'?'Selected scan deleted.':('Retention saved for '+current.label+'. '+count+' older scans deleted.'));
    }catch(e){warn(e.message||'Could not update history.')}
    finally{setBusy(false);confirm('')}
  }
  if(status!=='ready')return status==='unavailable'?<p>History unavailable. Scans can still run.</p>:null;
  const options=items=>items.map(r=><option key={r.id} value={r.id}>{describe(r)}</option>);
  return <div className="history">
    <button aria-expanded={open} onClick={()=>toggle(!open)}>Scan history ({runs.length}) {open?'▴':'▾'}</button>
    <small>Local PostgreSQL · Up to 100 recent scans shown</small>
    {open&&notice&&<p aria-live="polite">{notice}</p>}
    {open&&(!current?<p>Run a local or GitHub scan to save the first report.</p>:<>
      <div className="fields">
        <label>Selected scan<select disabled={busy} value={after} onChange={e=>select(runs,e.target.value)}>{options(runs)}</select></label>
        <button disabled={busy} onClick={()=>request(after)}>Open selected</button>
        <label>Baseline scan<select disabled={busy||!before} value={before} onChange={e=>{first(e.target.value);show(null)}}>
          {before?options(previous):<option value="">Scan this project again</option>}</select></label>
        <button disabled={busy||!before} onClick={()=>request(before)}>Open baseline</button>
      </div>
      <button className="compare" disabled={busy||!before} onClick={()=>request()}>Compare scans</button>
      <button className="danger" disabled={busy} onClick={()=>confirm('delete')}>Delete selected</button>
      <div className="retention">
        <label>Retention for {current.label}
          <select aria-label="Report retention" disabled={busy} value={keep} onChange={e=>{setKeep(e.target.value);confirm('');notify('')}}>
            <option value="">Keep all scans</option>
            {[5,10,25,50,100].map(n=><option key={n} value={n}>Keep latest {n}</option>)}
          </select>
        </label>
        <button disabled={busy||keep===String(current.keep??'')} onClick={()=>confirm('retention')}>Save retention</button>
      </div>
      {pending&&<div className="confirm-history" role="group" aria-label="Confirm history change">
        <p>{pending==='delete'?'Permanently delete '+describe(current)+' from history?':
          keep?'Keep the newest '+keep+' scans for '+current.label+'? Older scans will be permanently deleted now and after each new scan.':
            'Keep all future scans for '+current.label+'?'}</p>
        <button disabled={busy} className="danger" onClick={apply}>{pending==='delete'?'Confirm deletion':'Apply retention'}</button>
        <button disabled={busy} onClick={()=>confirm('')}>Cancel</button>
      </div>}
      {delta&&<><button disabled={busy} onClick={()=>request(null,true)}>Swap scans</button>
        <Comparison delta={delta} baseline={previous.find(r=>r.id===before)} current={current}/></>}
    </>)}
  </div>
}
