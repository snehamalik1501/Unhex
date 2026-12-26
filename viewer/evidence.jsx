import React,{useState,useEffect} from 'react';
import {BarChart,Bar,ResponsiveContainer,XAxis,YAxis} from 'recharts';

const format=n=>n.toLocaleString('en-US');
export function Savings({data:{rows,revision},demo=false}){
  return <section className="measurements">
    <div className="line"><h2>{demo?'Storefront · Lodash removal':'Measured savings'}</h2>
      <span className="legend"><span>Before</span><span>After</span></span></div>
    {!rows.length?<p>Measurements unavailable · This run was unverified.</p>:
    <div className="metrics">{rows.map(({key,label,unit,before,after,delta})=>{
      const value=n=>format(n)+(unit?' '+unit:'');
      return <article key={key} data-metric={key}>
        <h3>{label}</h3>
        <strong>{value(Math.abs(delta))} {delta>0?(key==='runtimePackages'?'fewer':'less'):delta<0?'more':'change'}</strong>
        <div aria-hidden="true">
          <ResponsiveContainer width="100%" height={50}>
            <BarChart data={[{name:'Before',value:before,fill:'#7389aa'},{name:'After',value:after,fill:'#087b71'}]}
              layout="vertical" margin={{top:4,bottom:4,left:0,right:0}} accessibilityLayer={false}>
              <XAxis type="number" domain={[0,Math.max(before,after,1)]} hide/>
              <YAxis type="category" dataKey="name" hide/>
              <Bar dataKey="value" barSize={11} radius={[0,3,3,0]} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <small>Before {value(before)} · After {value(after)}</small>
      </article>
    })}</div>}
    <div className="foot"><span>Revision <code title={revision}>{revision.slice(0,12)}</code></span><span>One measured change per report. Each chart has its own scale.</span></div>
  </section>
}

function Age({date}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),60000);return ()=>clearInterval(id)},[]);
  const min=Math.floor((now-Date.parse(date))/60000);
  const age=min<0?'check device clock':min<1?'just now':min<60?min+' min ago':min<1440?Math.floor(min/60)+' h ago':Math.floor(min/1440)+' d ago';
  return <time dateTime={date}>Checked {age} · {new Date(date).toLocaleString()}</time>;
}

export function Advisories({data:a}){
  const affected=new Set(a.findings.map(f=>f.name+'@'+f.version)).size;
  return <section className="advisories">
    <div className="line"><h2>OSV advisories</h2><span className={'badge '+(affected?'red':'')}>{
      a.status==='available'?affected+' affected versions':a.status}</span></div>
    <div className="coverage">
      {a.status==='unavailable'?<p>Advisory lookup unavailable. Check your connection and retry the scan.</p>:
       a.status==='unknown'?<p>No eligible npm versions to check.</p>:
       <><Age date={a.checkedAt}/><p>{a.checked} of {a.total} unique npm versions checked, including transitive dependencies.
          {a.status==='partial'?' Incomplete results. Some matches or details may be missing.':
            !affected?' No published matches returned for the checked versions.':''}</p></>}
      {!!a.unknown.length&&<details><summary>Unknown version or unsupported source · {a.unknown.length}</summary><p>{a.unknown.join(', ')}</p></details>}
    </div>
    {!!a.findings.length&&<div className="scroll"><table>
      <thead><tr><th>Locked version</th><th>Advisory</th><th>Affected range</th><th>Published fixes</th><th>Updated</th></tr></thead>
      <tbody>{a.findings.map((f,i)=><tr key={i}>
        <td><code>{f.name}@{f.version}</code></td>
        <td><a href={'https://osv.dev/vulnerability/'+f.id} target="_blank" rel="noopener noreferrer">{f.id}</a></td>
        <td>{f.ranges.join(' or ')||'See locked version'}</td>
        <td>{!f.details?'Unavailable':f.fixes.join(', ')||'None listed'}</td>
        <td>{f.modified.slice(0,10)}</td></tr>)}</tbody>
    </table></div>}
  </section>
}
