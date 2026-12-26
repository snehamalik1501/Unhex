import React,{useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {Network,Table2,Box,Boxes,PackageOpen,ShieldAlert,HardDrive,Search,ChevronDown,LayoutGrid,
 Moon,Sun,Link2,Check,GitCommitHorizontal,Repeat2,FileCode2,X,Info,ChartNoAxesColumn,BookOpen,
 FileText,FolderGit2} from 'lucide-react';
import {MapView,Mark} from './Map.jsx';

const samples=REPORTS;
const pages=[['explorer','Explorer',LayoutGrid],['savings','Savings',ChartNoAxesColumn],['notes','Report notes',BookOpen]];
const counts=(r,fn)=>r.items.filter(fn).length;
const size=n=>(n/1024).toFixed(1)+' KiB';
const number=n=>n.toLocaleString('en-US');
function Metrics({report:r}){
  const gzip=r.savings?.[1];
  return <div className="metrics grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
    {[
      [Boxes,'Direct packages',counts(r,p=>p.direct),'blue'],
      [PackageOpen,'Unused candidates',counts(r,p=>p.unused),'gold'],
      [ShieldAlert,'Affected packages',counts(r,p=>p.affected),'rose'],
      [HardDrive,'Gzip savings',gzip?size(gzip.before-gzip.after):'Unmeasured','green']
    ].map(([Icon,name,value,tone])=><article key={name} className="panel flex items-center gap-4">
      <span className={'metric-icon '+tone}><Icon size={23}/></span>
      <div><span className="label">{name}</span><div className={'metric-value '+(value==='Unmeasured'?'na':'')}>{value}
        {tone==='rose'&&<small>of 1 checked</small>}</div></div>
    </article>)}
  </div>
}

function Details({p,report:r,go}){
  if(!p)return <aside className="panel details"><h2>Package details</h2><p>Choose a matching package to see its details.</p></aside>;
  const status=p.unused?'Unused candidate':p.affected?'Affected':p.cycle.length?'In cycle':p.files.length?'In use':p.direct?'Declared':'Transitive';
  return <aside className="panel details" aria-label="Package details" aria-live="polite">
    <div className="flex items-center gap-2"><Box size={19}/><h2>Package details</h2></div>
    <div className="identity flex items-center gap-3">
      <Mark name={p.name}/><div><h3>{p.name}</h3><span className="version">v{p.version}</span></div>
    </div>
    <div className="flex flex-wrap gap-2">
      <span className={'tag '+(p.direct?'blue':'slate')}>{p.direct?'Direct':'Indirect'}</span>
      <span className={'tag '+(p.unused?'gold':p.cycle.length||p.affected?'rose':'green')}>{status}</span>
    </div>
    <p>{p.note}</p>
    <dl>
      <div><dt>Dependency</dt><dd>{p.dev?'Development':'Runtime'}</dd></div>
      <div><dt>Required by</dt><dd>{[...(p.direct?[r.title]:[]),...p.parents].join(', ')}</dd></div>
      <div><dt>Advisory check</dt><dd>{p.name!=='lodash'?'Not checked':p.affected?'1 match':'0 matches'}</dd></div>
    </dl>
    {!!p.files.length&&<div className="paths">
      <h4>Source impact</h4>
      {p.files.map((path,i)=><div key={path} className="flex items-center gap-2">
        <FileCode2 size={16}/><span>{path.split('/').pop()}</span><small>{i?'Indirect':'Direct'}</small>
      </div>)}
    </div>}
    {p.cycle.length>0&&<div className="notice"><Repeat2 size={17}/> {p.cycle.join(' ↔ ')}</div>}
    {p.affected&&<div className="notice">GHSA-29mw-wpgm-hmr9 · Fixed in 4.17.21 for this advisory.</div>}
    {p.name==='lodash'&&r.savings&&<button className="soft flex items-center justify-center gap-2" onClick={()=>go('savings')}><ChartNoAxesColumn size={17}/>View measured savings</button>}
  </aside>
}

function Table({visible,choose,selected}){
  return <div className="table-wrap">
    <table><thead><tr><th>Package</th><th>Version</th><th>Type</th><th>Status</th></tr></thead>
      <tbody>{visible.map(p=><tr key={p.name} className={selected===p?'picked':''}>
        <td><button className="flex items-center gap-2" aria-pressed={selected===p} onClick={()=>choose(p)}><Mark name={p.name}/>{p.name}</button></td>
        <td>{p.version}</td><td>{p.direct?'Direct':'Indirect'}</td>
        <td>{p.cycle.length?'Cycle':p.unused?'Unused':p.affected?'Affected':p.files.length?'In use':'—'}</td></tr>)}</tbody>
    </table>
  </div>
}

function Findings({r}){
  if(!r.savings)return <section className="panel reading"><h2>No measured savings</h2><p>The cycle fixture is a static example. Select Storefront to see verified measurements.</p></section>;
  return <section className="panel reading">
    <h2>Replacing lodash in the storefront</h2>
    <p>The revised cart uses a native Set for unique items. These measurements compare the same production entry point before and after the patch.</p>
    <div className="bars grid gap-6 sm:grid-cols-2">{r.savings.map(({label,unit,before,after})=><div key={label}>
      <h3>{label}</h3>
      {[before,after].map((n,i)=><div key={i}>
        <div className="flex justify-between"><span>{i?'After':'Before'}</span><b>{number(n)} {unit}</b></div>
        <div className="track"><div style={{width:(100*n/before)+'%',background:i?'var(--green)':'var(--accent)'}}/></div>
      </div>)}
      <strong>{number(before-after)} {unit} {unit?'less':'fewer'}</strong></div>)}</div>
    <p>Gzip level 9. Scan times are medians of three runs. Each metric has its own scale. The differences describe one patch and cannot be added together.</p>
  </section>
}

function Notes(){
  return <section className="panel reading notes">
    <h2>About these reports</h2>
    <p>This read-only demo runs on your device. Each view uses a fixed sample. It never scans folders, runs package scripts or sends data to a service.</p>
    <h3>Storefront</h3>
    <p>All six direct packages from the npm lockfile are shown, plus three selected indirect packages. A direct package is declared by the project. An indirect package is pulled in by another dependency. The map shows a subset of the full lockfile.</p>
    <h3>Unused candidates</h3>
    <p>The scan found no source imports of is-number. Its removal introduced no new failures. The legacy delivery estimate test already failed in the baseline. A missing import alone does not prove safe removal.</p>
    <h3>Advisory coverage</h3>
    <p>Only lodash is checked, against one saved advisory, GHSA-29mw-wpgm-hmr9. Its affected range starts at 4.0.0 and ends before 4.17.21. Zero matches does not establish that all packages are safe.</p>
    <h3>Cycle fixture</h3>
    <p>This synthetic example uses a two-package cycle and an older lodash version. Select it from the sample menu and toggle cycle highlighting to inspect the loop.</p>
    <h3>Keyboard controls</h3>
    <p>Press / to search and Escape to clear the query. Use Tab to reach a package and Enter or Space to select it. The table provides the same package details without panning.</p>
  </section>
}

function initialState(){
  const params=new URLSearchParams(location.hash.slice(1));
  const sample=params.get('sample')==='cycle'?'cycle':'storefront';
  const one=(key,options,fallback)=>options.includes(params.get(key))?params.get(key):fallback;
  return {sample,page:one('page',pages.map(a=>a[0]),'explorer'),pkg:one('pkg',samples[sample].items.map(i=>i.name),samples[sample].initial),
    view:one('view',['graph','table'],innerWidth<760?'table':'graph'),filter:one('filter',['All','Direct','Indirect'],'All'),
    highlight:params.get('cycles')!=='off'};
}
function App(){
  const [state,set]=useState(initialState),[query,search]=useState(''),[copied,copy]=useState('');
  const [dark,theme]=useState(()=>{try{return localStorage.getItem('ds-demo-theme')==='dark'}catch{return false}});
  const input=useRef(),{sample,page,pkg,view,filter,highlight}=state;
  const r=samples[sample];
  const visible=r.items.filter(p=>(filter==='All'||(filter==='Direct')===p.direct)&&p.name.toLowerCase().includes(query.toLowerCase().trim()));
  const selected=visible.find(p=>p.name===pkg)??visible[0];
  const update=patch=>set(s=>({...s,...patch}));
  const choose=p=>update({pkg:p.name});
  function go(page){search('');update({page})}
  function switchSample(value){
    search('');update({sample:value,pkg:samples[value].initial,filter:'All',highlight:true});
  }
  useEffect(()=>{
    document.documentElement.dataset.theme=dark?'dark':'light';
    try{localStorage.setItem('ds-demo-theme',dark?'dark':'light')}catch{}
  },[dark]);
  useEffect(()=>{
    const keys=e=>{
      if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&input.current&&document.activeElement!==input.current){e.preventDefault();input.current.focus()}
      if(e.key==='Escape')search('');
    };
    const restore=()=>{set(initialState());search('')};
    window.addEventListener('keydown',keys);window.addEventListener('hashchange',restore);
    return ()=>{window.removeEventListener('keydown',keys);window.removeEventListener('hashchange',restore)}
  },[]);
  const hash=new URLSearchParams({sample,page,view,filter,pkg:selected?.name??pkg,cycles:highlight?'on':'off'}).toString();
  useEffect(()=>{try{history.replaceState(null,'','#'+hash)}catch{}},[hash]);
  async function share(){
    const url=(location.protocol==='file:'?'http://127.0.0.1:4317/demo':location.origin+location.pathname)+'#'+hash;
    try{await navigator.clipboard.writeText(url);copy('Copied')}catch{copy('Copy manually');window.prompt('Local demo link',url)}
    setTimeout(()=>copy(''),2200);
  }
  const cycleCount=r.items.filter(p=>p.cycle.length).length;
  return <>
    <header><div className="shell flex items-center">
      <div className="brand flex items-center gap-2"><span><Boxes size={24}/></span>Unhex</div>
      <nav className="flex">{pages.map(([id,label,Icon])=><button key={id} aria-current={page===id?'page':undefined} onClick={()=>go(id)}><Icon size={17}/>{label}</button>)}</nav>
      <div className="actions flex items-center gap-3">
        <button className="icon" title="Toggle theme" aria-label="Dark theme" aria-pressed={dark} onClick={()=>theme(!dark)}>{dark?<Sun size={20}/>:<Moon size={20}/>}</button>
        <button className="copy" title="Link for this device, excluding search text" onClick={share}>{copied?<Check size={16}/>:<Link2 size={17}/>}{copied||'Copy link'}</button>
      </div>
    </div></header>
    <main className="shell">
      <div className="heading flex items-center justify-between gap-3 flex-wrap">
        <div><h1>{page==='explorer'?'Dependency overview':page==='savings'?'Measured savings':'Report notes'}</h1>
          <div className="subtitle flex items-center gap-2"><FileText size={15}/>{sample==='cycle'?'Synthetic example':'package-lock.json'}
            {r.revision&&<><span>·</span><GitCommitHorizontal size={17}/><code>{r.revision.slice(0,8)}</code></>}
            <span>·</span> Read-only sample</div>
        </div>
        <label className="sample panel"><FolderGit2 size={18}/><select aria-label="Sample project" value={sample} onChange={e=>switchSample(e.target.value)}>
          {Object.entries(samples).map(([key,s])=><option value={key} key={key}>{s.title}</option>)}
        </select><ChevronDown size={16}/></label>
      </div>
      {page==='notes'?<Notes/>:page==='savings'?<Findings r={r}/>:<>
        <Metrics report={r}/>
        <div className="workspace grid gap-5">
          <section className="panel explorer">
            <div className="bar flex justify-between items-center gap-3">
              <div className="flex items-center gap-2"><h2>Dependency map</h2><span className="total">{visible.length}</span></div>
              <div className="toggle flex">{[['graph','Graph',Network],['table','Table',Table2]].map(([id,title,Icon])=>
                <button key={id} aria-pressed={view===id} onClick={()=>update({view:id})}><Icon size={16}/>{title}</button>)}</div>
            </div>
            <div className="tools flex items-center gap-3">
              <div className="search flex items-center gap-2"><Search size={17}/><input type="search" ref={input} aria-label="Search packages" value={query} placeholder="Search packages" onChange={e=>search(e.target.value)}/>
              {query?<button aria-label="Clear search" onClick={()=>{search('');input.current.focus()}}><X size={16}/></button>:<kbd>/</kbd>}</div>
              <div className="filters flex">{['All','Direct','Indirect'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>update({filter:f})}>{f}</button>)}</div>
              {cycleCount>0&&<button className="cyclebutton" aria-pressed={highlight} title="Highlight cycles" aria-label="Highlight cycles" onClick={()=>update({highlight:!highlight})}><Repeat2 size={17}/></button>}
            </div>
            {!visible.length?<div className="canvas empty"><Search/><h3>No matching packages</h3><button className="soft" onClick={()=>{search('');update({filter:'All'})}}>Reset filters</button></div>:
             view==='graph'?<MapView report={r} {...{visible,selected,choose,highlight}}/>:<Table {...{visible,choose,selected}}/>}
            <div className="legend flex items-center gap-4 flex-wrap">
              <span><i/>Direct</span><span><i/>Indirect</span><span><i/>Unused</span>
              <span className="cycles"><Repeat2 size={15}/>{cycleCount?'1 cycle':'No cycles'}</span>
            </div>
          </section>
          <Details p={selected} report={r} go={go}/>
        </div>
        <footer className="flex gap-2 items-center"><Info size={16}/>{r.savings?'All 6 direct packages and 3 selected indirect packages.':'Synthetic packages illustrate a dependency cycle.'} Advisory coverage is limited to one lodash advisory.</footer>
      </>}
    </main>
  </>
}
createRoot(document.querySelector('#app')).render(<App/>);

