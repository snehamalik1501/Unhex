import React,{useState,useEffect,useRef} from 'react';
import {decode} from './reports.js';
import {History} from './history.jsx';

const token=document.querySelector('meta[name="local-session"]')?.content;
export const live=!!token;
async function api(path,method='GET',body){
  const response=await fetch('/api/'+path,{method,headers:{'X-Local-Session':token,
    ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const value=await response.json();
  if(!response.ok)throw Error(value.error||'Request failed. Restart the local service.');
  return value;
}
export function Local({load,report,reports,warn,busy,setBusy}){
  const [projects,setProjects]=useState([]),[project,select]=useState('0');
  const [status,setStatus]=useState('Ready'),[id,job]=useState(''),[saved,save]=useState(null);
  const [target,change]=useState('');
  const [lookup,setLookup]=useState(false);
  const [latest,refresh]=useState('');
  const [remote,setRemote]=useState(false),[url,setUrl]=useState(''),[ref,setRef]=useState('');
  function switchMode(value){
    setRemote(value);setLookup(false);setStatus('Ready');warn('');save(null);change('');
  }
  const stop=useRef(false);
  const folder=projects.find(p=>p.id===project);
  const approved=folder?.simulationTargets??[];
  useEffect(()=>{api('projects').then(setProjects).catch(e=>warn(e.message))},[]);
  async function start(action){
    stop.current=false;
    setBusy(true);warn('');save(null);setStatus(remote?'Fetching and scanning…':action==='scan'?'Scanning…':
      action==='simulate'?'Preparing simulation…':'Tracing imports…');
    try{
      const body=remote?{url:url.trim(),ref:ref.trim()}:{project,...(action==='scan'?{}:{target:target.trim()})};
      if((action==='scan'||action==='github') && lookup){body.advisories=true;setLookup(false)}
      let j=await api(action,'POST',body);
      job(j.id);
      while(j.status==='running'){
        await new Promise(r=>setTimeout(r,250));
        j=await api('jobs/'+j.id,stop.current?'DELETE':'GET');
        if(j.phase==='sandbox'&&!stop.current)setStatus('Running offline checks…');
      }
      if(j.status==='cancelled'){setStatus('Cancelled');return}
      if(j.status!=='completed')throw Error(j.error||'Analysis failed.');
      const data=await api('reports/'+j.id);
      const projectName=remote?data.github.repo:folder.name;
      const name=projectName+' · '+action;
      const rows=decode(data);
      load(rows,name,data,true);save({rows});
      setStatus('Completed');
      if(j.historyId)refresh(j.historyId);
      if(j.warning)warn(j.warning);
    } catch(e){setStatus('Failed');warn(e.message||'Could not display this report.')}
    finally{setBusy(false);job('')}
  }
  useEffect(()=>{
    if(!saved)return;
    if(saved.rows!==reports){save(null);change('');setStatus('Ready');return}
    change(report.target==='No package imports found'?'':report.target);
  },[report,reports,saved]);
  return <section className="local">
    <div className="line"><div className="toggle">
      <button disabled={busy} aria-pressed={!remote} onClick={()=>switchMode(false)}>Local project</button>
      <button disabled={busy} aria-pressed={remote} onClick={()=>switchMode(true)}>Public GitHub</button>
    </div><span role="status">{status}</span></div>
    {remote?<form className="fields github" onSubmit={event=>{event.preventDefault();start('github')}}>
      <label>Repository URL<input type="url" required disabled={busy} value={url} onChange={event=>setUrl(event.target.value)} placeholder="https://github.com/actions/cache"/></label>
      <label>Branch, tag or commit<input disabled={busy} value={ref} onChange={event=>setRef(event.target.value)} placeholder="Default branch"/></label>
      <button disabled={busy||!url.trim()}>Scan GitHub</button>
    </form>:<div className="fields">
    <label>Approved project<select value={project} disabled={busy} onChange={e=>{select(e.target.value);setLookup(false);change('');save(null);setStatus('Ready');warn('')}}>
      {projects.map(p=><option key={p.id} value={p.id}>{p.name} · {p.path}</option>)}</select></label>
    <button disabled={busy||!projects.length} onClick={()=>start('scan')}>Scan project</button>
    <label>Package<input value={target} placeholder="lodash" disabled={busy} onChange={e=>change(e.target.value)}/></label>
    <button disabled={busy||!target.trim()||!projects.length} onClick={()=>start('impact')}>Analyze impact</button>
    </div>}
    {!remote&&folder&&<div className="simulation">
      {approved.length?<><div><strong>Offline simulation · {folder.name}</strong>
        <p>Compare clean builds and tests in two disposable copies per run. The original stays unchanged.</p>
        <div className="choices"><small>Target</small>{approved.map(name=>
          <button key={name} aria-label={'Select '+name+' for simulation'} aria-pressed={target.trim()===name}
            disabled={busy} onClick={()=>change(name)}>{name}</button>)}</div></div>
        <button className="simulate" disabled={busy||!approved.includes(target.trim())}
          onClick={()=>start('simulate')}>Simulate Removal</button></>:
        <small>Static analysis only. This folder has no trusted simulation profile.</small>}
    </div>}
    <label className="lookup"><input type="checkbox" checked={lookup} disabled={busy} onChange={e=>setLookup(e.target.checked)}/>
      Check advisories on the next scan · Send locked npm package names and versions to OSV.dev</label>
    <div className="line"><small>{remote?'Public npm TypeScript projects only. Scans run in memory with no installs or scripts.':'Scans and impact reports are read-only. Only reviewed local copies can run tests.'}</small>
    {busy&&<button disabled={!id} onClick={()=>{stop.current=true;setStatus('Cancelling…')}}>Cancel job</button>}
    </div>
    <History {...{api,load,warn,busy,setBusy,latest}}/>
  </section>
}
