import {Local,live} from './local.jsx';
import React,{useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {PrintReport} from './print.jsx';
import {ReactFlow,Background,Controls,Handle,Position,MarkerType} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './style.css';
import {decode,measurements} from './reports.js';
import {Advisories,Savings} from './evidence.jsx';
import {Health,Patch} from './comparison.jsx';
import {Explanation} from './explanation.jsx';
import {health} from './health.js';

function Box(){return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 2 2 7v10l10 5 10-5V7L12 2ZM2 7l10 5 10-5M12 12v10M7 4.5l10 5"/></svg>}
function Tile({data}) {
  return <div className={'tile '+(data.pkg?'pkg':'')+' '+(data.active?'active':'')}>
    <Handle type="target" position={Position.Left}/>
    <div>{data.pkg?<Box/>:<b className="ts">TS</b>}<strong title={data.name}>{data.name.split('/').pop()}</strong></div>
    <small>{data.kind}</small><Handle type="source" position={Position.Right}/></div>
}
const types={tile:Tile};
function MapView({rows,target,selected,choose}) {
  const nodes=[],edges=[],levels=new Map(),seen=new Set();
  const chain=rows.find(x=>x.file===selected)?.path;
  function insert(name,depth){
    if(seen.has(name)) return;
    seen.add(name);
    const index=levels.get(depth)||0;
    levels.set(depth,index+1);
    nodes.push({id:'n'+nodes.length,type:'tile',position:{x:-depth*261,y:index*106},
      data:{name,pkg:!depth,active:chain?.includes(name),kind:!depth?'Package':depth===1?'Direct import':'Indirect import'}});
  }
  insert(target,0);
  for(const r of rows) r.path.slice().reverse().forEach(insert);
  const ids=new Map(nodes.map(n=>[n.data.name,n.id]));
  const pairs=new Set();
  for(const {path} of rows) for(let i=1;i<path.length;i++){
    const source=ids.get(path[i-1]),to=ids.get(path[i]),id=source+'-'+to;
    if(pairs.has(id))continue;
    pairs.add(id);
    const on=chain?.includes(path[i-1])&&chain?.includes(path[i]);
    const color=on?'#2464d7':'#8498b4';
    edges.push({id,source,target:to,style:{stroke:color,strokeWidth:on?3:1.7},markerEnd:{type:MarkerType.ArrowClosed,color,width:17,height:17}});
  }
  return <div className="canvas"><ReactFlow nodes={nodes} edges={edges} nodeTypes={types} fitView fitViewOptions={{padding:0.09,maxZoom:1.1}} minZoom={0.03}
    nodesDraggable={false} nodesConnectable={false} onNodeClick={(_,node)=>choose(node.data.pkg?'':node.data.name)}>
    <Background gap={18} color="#cbd5e1"/><Controls showInteractive={false}/></ReactFlow></div>
}
function Details({report:r,bundled,compare}){
  const [table,setTable]=useState(false),[selected,choose]=useState('');
  const rows=r.affected, c=r.comparison, path=rows?.find(a=>a.file===selected)?.path;
  const removal=bundled&&r.patched?demo[0]:null;
  const direct=rows?.filter(a=>a.kind==='direct').length;
  const status=c?.verdict??(r.scripts?.length?'Script review':r.unused?'Unused candidate':r.patched?'Patch report':'Report');
  const failures=c?.newFailures??(r.candidate?.diagnostic?[r.candidate.diagnostic]:[]);
  const loc=r.usage??[]; const [detail,show]=useState(null);
  if(r.github){
    const imports=loc.filter(item=>item.kind!=='reference');
    const sites=new Set(imports.map(item=>JSON.stringify([item.file,item.line,item.specifier])));
    const files=new Set(loc.map(item=>item.file));
    return <>
      <div className="title"><h1>{r.target}</h1><span className="badge">{status==='Report'?'Static scan':status}</span></div>
      <section className="sources">
        <h2>Source locations</h2>
        <div className="counts"><div><b>{sites.size}</b> Import sites</div><div><b>{files.size}</b> Files</div></div>
        {r.scripts?.map((script,index)=><p key={index}>Review npm script <code>{script.script}</code> for command <code>{script.command}</code>.</p>)}
        {!loc.length&&<p>No direct source locations found. Check scripts and configuration before removing anything.</p>}
        {loc.map((item,index)=><a key={index} className="loc" target="_blank" rel="noopener noreferrer"
          href={'https://github.com/'+r.github.repo+'/blob/'+r.github.revision+'/'+item.file.split('/').map(encodeURIComponent).join('/')+'#L'+item.line}>
          <code>{item.file}:{item.line}</code><span>{item.kind} · {item.imported}</span></a>)}
      </section>
    </>;
  }
  return <>
    <div className="title"><h1>{r.target}</h1><span className={'badge '+(status==='new failures'?'red':status==='no new failures'?'green':'')}>{status}</span>
    {r.patched&&<small>After patch</small>}</div>
    <section><div className="line"><h2>{r.patched?'Original import chain':'Import chain'}</h2><div className="toggle">{['Graph','Table'].map((v,i)=><button key={v} aria-pressed={table===!!i} onClick={()=>setTable(!!i)}>{v}</button>)}</div></div>
    {!rows?.length?<p className="empty">{rows?'No source paths found for this package.':'Import paths unavailable in this report.'}</p>:table?
      <div className="scroll"><table><thead><tr><th>Source file</th><th>Impact</th><th>Path to package</th></tr></thead><tbody>{rows.map((a,i)=><tr key={i}><td><button onClick={()=>choose(a.file)}>{a.file}</button></td><td>{a.kind}</td><td>{a.path.join(' → ')}</td></tr>)}</tbody></table></div>:
      <MapView {...{rows,target:r.target,selected,choose}}/>}
    {rows?.length>0&&<div className="foot">{path?<><code>{path.join(' → ')}</code><button onClick={()=>choose('')}>Clear trace</button></>:'Select a file to trace its path to the package.'}</div>}</section>
    <div className="grid"><section><h2>Predicted impact</h2>
      {rows?<div className="counts"><div><b>{direct}</b> Direct</div><div><b>{rows.length-direct}</b> Indirect</div></div>:<p>Impact analysis unavailable.</p>}
      {rows?.length>0&&<div className="predictions">
        <h3>{r.patched?'Paths before patch':'Paths to package'}</h3>
        {rows.map((a,i)=><button key={i} onClick={()=>choose(a.file)} aria-pressed={selected===a.file}>
          <small>{a.kind}</small> {a.path.join(' → ')}</button>)}
      </div>}
      {r.scripts?.map((s,i)=><p key={i}>Review npm script <code>{s.script}</code> for command <code>{s.command}</code>.</p>)}
      <h3>Source locations</h3>{loc.length?loc.map((item,index)=>{
        const label=<><code>{item.file}:{item.line}</code> <span>{item.kind} · {item.imported}</span></>;
        return <button key={index} className="loc" onClick={()=>{choose(item.file);show(detail===item?null:item)}}>{label}</button>
      }):<p>{r.usage?'No package references found.':'No line data in this report.'}</p>}
      {detail&&<p className="detail">{detail.file}:{detail.line} · {detail.imported} {typeof detail.enclosingFunction==='string'?' in '+detail.enclosingFunction:' at module scope'}{typeof detail.confidence==='string'?' · '+detail.confidence+' confidence':''}</p>}
      {r.unresolved?.map((v,i)=><p key={i}>Unresolved · {v}</p>)}
      {r.patched&&<Patch report={r} bundled={bundled}/>}</section>
      <section><h2>Observed results</h2>
      {r.simulation&&<div className="safety">
        <strong>{r.simulation.profile} · {r.simulation.attempts} {r.consistent?'consistent runs':'runs with differences'}</strong>
        <div>Original unchanged · Temporary copies removed</div>
        <code title={r.simulation.hash}>SHA-256 {r.simulation.hash.slice(0,16)}…</code>
      </div>}
      {!r.candidate?<p>No removal experiment in this report.</p>:<>
        <table><thead><tr><th>Check</th><th>Baseline</th>{removal&&<th>Removal only</th>}<th>{r.patched?'After patch':'After removal'}</th></tr></thead><tbody>
        {['install','compile','load','tests'].map(k=><tr key={k}><td>{k}</td>{[r.baseline,removal?.candidate,r.candidate].filter(Boolean).map((v,i)=>{
          const val=v.checks?.[k]??(k==='install'?v.install:'unavailable');
          return <td key={i}><span className={'state '+(val==='failed'?'red':val==='passed'?'green':'')}>{val}</span></td>
        })}</tr>)}</tbody></table>
        {removal?.comparison.newFailures.map((f,i)=><p className="error" key={i}>Removal only · {f}</p>)}
        {failures.map((f,i)=><p className="error" key={i}>New failure · {f}</p>)}
        {c?.verdict==='no new failures'&&!failures.length&&<p className="clear">No new failures observed.</p>}
        {!!c?.preExistingFailures.length&&<div className="existing"><h3>Existing failures</h3>
          {c.preExistingFailures.map((v,i)=><div key={i}>{v}
            <small>{c.repeatedFailures?.includes(v)?'Repeated in both versions':r.candidate.checks?.tests==='blocked'?'Candidate tests were blocked':'Present in the baseline'}</small>
          </div>)}</div>}
        {compare&&<button className="compare" onClick={compare}>{bundled?'Compare verified fix':'View saved fix for this snapshot'} →</button>}
        {c?.limitations.map((v,i)=><p key={i}>Limitation · {v}</p>)}</>}
      </section></div>
  </>
}
const examples=EXAMPLES;
const overview=health(examples[0],examples,EXAMPLE_CHECK);
const demo=examples.flatMap(decode).map(r=>({...r,health:overview}));
const sample=measurements(MEASUREMENTS);
function App(){
  const [reports,set]=useState(demo),[index,pick]=useState(0),[file,label]=useState('Storefront demo'),[error,warn]=useState('');
  const input=useRef(); const [busy,setBusy]=useState(false);
  const [raw,source]=useState(null),[printing,print]=useState(false),[generating,generate]=useState(false);
  const [fresh,setFresh]=useState(false);
  const [revision,bump]=useState(0);
  function load(data,name,original=null,liveRun=false){bump(n=>n+1);set(data);pick(0);label(name);source(original);setFresh(liveRun);warn('')}
  async function open(e){
    const f=e.target.files[0]; e.target.value=''; if(!f)return;
    try{if(f.size>5000000)throw Error();const bytes=new Uint8Array(await f.arrayBuffer());const text=new TextDecoder(bytes[0]===255&&bytes[1]===254?"utf-16le":"utf-8",{fatal:true}).decode(bytes);const original=JSON.parse(text.replace(/^\uFEFF/,''));load(decode(original),f.name,original)}
    catch{warn('Unable to open report. Choose a valid Unhex scan, measurement, impact, simulation or patch JSON file under 5 MB.')}
  }
  const report=reports[index];
  const current=reports===demo?examples[index]:raw;
  function download(blob,ext){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    const name=report.measurements?'measurements':current.target??'scan';
    a.download='Unhex-'+name.replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,80)+(report.patched?'-patch':'')+'.'+ext;
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  async function exportPdf(){
    generate(true);warn('');
    try{
      const res=await fetch('/api/export/pdf',{method:'POST',headers:{'Content-Type':'application/json',
        'X-Local-Session':document.querySelector('meta[name="local-session"]').content},body:JSON.stringify(current)});
      if(!res.ok)throw Error((await res.json()).error);
      download(await res.blob(),'pdf');
    }catch(e){warn(e.message||'Use Print to PDF instead.')}
    finally{generate(false)}
  }
  function printPdf(){
    flushSync(()=>print(true));
    window.print();
    print(false);
  }
  const hasFix=report.target==='lodash'&&!report.patched&&report.simulation?.profile==='storefront'&&
    report.simulation.hash===demo[2].simulation.hash&&demo[2].verified;
  function compare(){load(demo,'Storefront demo');pick(2)}
  return <><header><nav><strong><Box/>Unhex</strong><span>Report viewer</span>
    <input type="file" accept=".json" ref={input} hidden onChange={open}/>
    <button disabled={busy} onClick={()=>input.current.click()}>Open JSON report</button></nav></header>
    <main>{live&&<><a className="demo-link" href="/demo" target="_blank" rel="noopener">Open read-only demo</a>
      <Local {...{load,report,reports,warn,busy,setBusy}}/></>}{error&&<p role="alert" className="error">{error}</p>}
    <div className="export-tools"><span className="filename">{file}{reports===demo?' · '+report.target+(report.patched?' + fix':' removal'):''}</span>
      {reports!==demo&&<button disabled={busy} onClick={()=>load(demo,'Storefront demo')}>Restore demo</button>}
      {current&&<>
        <button disabled={busy} onClick={()=>download(new Blob([JSON.stringify(current,null,2)],{type:'application/json'}),'json')}>{fresh?'Save JSON':'Export JSON'}</button>
        <button disabled={busy} onClick={printPdf}>Print to PDF</button>
        {live&&<button className="primary" disabled={busy||generating} onClick={exportPdf}>{generating?'Creating PDF…':'Export PDF'}</button>}
      </>}
    </div>
    {report.github&&<div className="revision">GitHub · {report.github.repo} · <a href={'https://github.com/'+report.github.repo+'/commit/'+report.github.revision} target="_blank" rel="noopener noreferrer">{report.github.revision}</a></div>}
    {report.health&&<Health summary={report.health}/>}
    {report.advisories&&<Advisories data={report.advisories}/>}
    {!report.measurements&&<div className="tabs">{reports.map((r,i)=><button key={i} aria-pressed={i===index} onClick={()=>pick(i)}><Box/>{r.target}{r.patched?' + fix':''}</button>)}</div>}
    {current&&<Explanation key={revision+'-'+index} source={current} target={report.target} live={live}/>}
    {report.measurements?<Savings data={report.measurements}/>:<>
      <Details key={file+index+JSON.stringify(report).length} report={report} bundled={reports===demo} compare={hasFix?compare:null}/>
      {reports===demo&&<Savings data={sample} demo/>}
    </>}
    <footer>{live?'Local dashboard · Simulations run in isolated copies of reviewed projects.':'Offline viewer · Opening a report does not execute project code.'}</footer></main>
    {printing&&<PrintReport source={current}/>}</>
}
createRoot(document.getElementById('root')).render(<App/>);
