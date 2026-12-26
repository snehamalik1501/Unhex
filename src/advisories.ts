import {valid} from 'semver';

type Entry={name?:string;version?:string;link?:boolean;resolved?:string};
type Locked={name:string;version:string};
type Ref={id:string;modified:string};
type Finding=Locked & Ref & {ranges:string[];fixes:string[];details:boolean};
type Event={introduced?:string;fixed?:string;last_affected?:string;limit?:string};
type RecordData={
  id:string;withdrawn?:string;modified:string;
  affected:{package?:{ecosystem:string;name:string};ranges?:{type:string;events:Event[]}[]}[];
};

function inventory(packages:Record<string,Entry>){
  const unique=new Map<string,Locked>(),unknown=new Set<string>();
  for(const [path,entry] of Object.entries(packages)){
    if(!path)continue;
    const alias=path.split('node_modules/').pop()!;
    const name=entry?.name??alias,version=entry?.version;
    if(!path.startsWith('node_modules/')||typeof name!=='string'||name.length>214||!/^(@[\w.-]+\/)?[\w-][\w.-]*$/.test(name)||
       entry?.link || (entry?.resolved && !/^https:\/\/registry\.npmjs\.org\//.test(entry.resolved)) ||
       typeof version!=='string'||!valid(version)){
      unknown.add((path.startsWith('node_modules/') && alias.slice(0,214))||'Unknown package');
      continue;
    }
    unique.set(name+'@'+version,{name,version});
  }
  return {locked:[...unique.values()],unknown:[...unknown].sort()};
}

// OSV matches the exact version. Only describe ranges for this npm package.
function describe(record:RecordData,match:Locked & Ref):Finding {
  if(record.id!==match.id || record.withdrawn || typeof record.modified!=='string'|| !Number.isFinite(Date.parse(record.modified)))
    throw Error('Inconsistent OSV record');
  const ranges=new Set<string>(),fixes=new Set<string>();
  const entries=record.affected.filter(a=>a.package?.ecosystem==='npm' && a.package.name===match.name);
  if(!entries.length)throw Error('Missing npm record');
  for(const entry of entries)for(const range of entry.ranges??[]){
    if(!['SEMVER','ECOSYSTEM'].includes(range.type))continue;
    let start='';
    for(const e of range.events){
      if(e.introduced!==undefined){start=e.introduced==='0'?'':'>='+e.introduced;continue}
      const end=e.fixed||e.last_affected||e.limit;
      if(!end)continue;
      ranges.add((start+' '+(e.last_affected?'<=':'<')+end).trim());
      if(e.fixed)fixes.add(e.fixed);
      start='';
    }
    if(start)ranges.add(start);
  }
  return {...match,modified:record.modified,details:true,ranges:[...ranges],fixes:[...fixes]};
}

export async function advisories(packages:Record<string,Entry>,request=fetch){
  const {locked,unknown}=inventory(packages);
  const signal=AbortSignal.timeout(20000);
  const findings:Finding[]=[];
  const checkedVersions:(Locked & {affected:boolean})[]=[];
  let checked=0,partial=false;
  const result=(status:'available'|'partial'|'unavailable'|'unknown')=>({
    status,checkedAt:checked?new Date().toISOString():null,total:locked.length,checked,unknown,findings,checkedVersions
  });
  if(!locked.length)return result('unknown');
  async function read(path:string,body?:unknown){
    const response=await request('https://api.osv.dev/v1/'+path,{
      redirect:'error',signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
    });
    if(!response.ok)throw Error('OSV unavailable');
    return response.json();
  }
  const matches:(Locked & Ref)[]=[];
  try{
    for(let i=0;i<Math.min(locked.length,2000);i+=200){
      const batch=locked.slice(i,i+200);
      const {results}=await read('querybatch',{queries:batch.map(({name,version})=>({package:{ecosystem:'npm',name},version}))});
      if(!Array.isArray(results)||results.length!==batch.length)throw Error('Incomplete result');
      for(const [index,row] of results.entries()){
        if(!row || typeof row!=='object' || Array.isArray(row) || Object.keys(row).some(key=>!['vulns','next_page_token'].includes(key)) || row.next_page_token ||
          (row.vulns!==undefined && !Array.isArray(row.vulns)))throw Error('Incomplete result');
        for(const ref of row.vulns??[]){
          if(typeof ref.id!=='string'||!/^[-\w.]{1,120}$/.test(ref.id)||typeof ref.modified!=='string'||!Number.isFinite(Date.parse(ref.modified)))
            throw Error('Invalid advisory');
          matches.push({...batch[index],id:ref.id,modified:ref.modified});
        }
        checkedVersions.push({...batch[index],affected:!!row.vulns?.length});
        checked++;
      }
    }
  }catch{partial=true}
  if(!checked)return result('unavailable');
  const records=new Map<string,RecordData>();
  const ids=[...new Set(matches.map(m=>m.id))].slice(0,80);
  for(let i=0;i<ids.length && !signal.aborted;i+=5){
    await Promise.all(ids.slice(i,i+5).map(async id=>{
      try{records.set(id,await read('vulns/'+id))}catch{partial=true}
    }));
  }
  for(const match of matches.slice(0,500)){
    try{findings.push(describe(records.get(match.id)!,match))}
    catch{partial=true;findings.push({...match,details:false,ranges:[],fixes:[]})}
  }
  return result(partial||checked<locked.length||matches.length>500?'partial':'available');
}
