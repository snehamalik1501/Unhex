import {execFileSync} from 'node:child_process';
import {appendFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {safePath,scanInput,virtualScan} from './github.js';
import {directDependencies,compareDirect} from './changes.js';

// Raw blobs preserve committed bytes even when .gitattributes excludes files from exports.
export function revisionFiles(cwd:string,revision:string){
  if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Expected a full Git commit SHA');
  const options={cwd,windowsHide:true,timeout:45000};
  const list=execFileSync('git',['--no-replace-objects','ls-tree','-rlz','--full-tree',revision],
    {...options,maxBuffer:8*1024*1024});
  const entries=new TextDecoder('utf-8',{fatal:true}).decode(list).split('\0');
  if(entries.pop()!==''||entries.length>12000)throw Error('Invalid or oversized Git tree');
  const selected:{file:string;oid:string;size:number}[]=[];
  let total=0;
  for(const entry of entries){
    const match=/^100(?:644|755) blob ([a-f0-9]{40}) +(\d+)\t([\s\S]+)$/.exec(entry);
    if(!match)throw Error('Only regular Git files are supported');
    const [,oid,length,path]=match;
    const file=safePath(path),size=Number(length);
    if(!scanInput(file,size))continue;
    total+=size;
    if(total>100*1024*1024)throw Error('Git scan inputs exceed 100 MiB');
    selected.push({file,oid,size});
  }
  if(!selected.length)throw Error('No supported project files');
  const bytes=execFileSync('git',['--no-replace-objects','cat-file','--batch'],{
    ...options,input:selected.map(item=>item.oid+'\n').join(''),maxBuffer:total+selected.length*80
  });
  const files=new Map<string,string>();
  let offset=0;
  for(const {file,oid,size} of selected){
    const header=oid+' blob '+size+'\n';
    const start=offset+header.length,end=start+size;
    if(bytes.toString('ascii',offset,start)!==header||bytes[end]!==10)throw Error('Incomplete Git blob');
    files.set(file,bytes.toString('utf8',start,end).replace(/^\uFEFF/,''));
    offset=end+1;
  }
  if(offset!==bytes.length)throw Error('Unexpected Git output');
  return files;
}

function inspect(cwd:string,revision:string){
  const files=revisionFiles(cwd,revision);
  const report=virtualScan(files);
  const direct=directDependencies(JSON.parse(files.get('package.json')!),JSON.parse(files.get('package-lock.json')!));
  return {revision,direct,unusedCandidates:report.unusedCandidates,
    importCount:report.usage.filter(u=>u.kind!=='reference').length,reviewCount:report.review.length};
}

// Only names that fit this allowlist enter Markdown. All other PR text stays in JSON.
function names(items:{name:string}[]){
  if(!items.length)return 'none';
  return items.slice(0,30).map(({name})=>/^(@[\w.-]+\/)?[\w-][\w.-]{0,213}$/.test(name)&&name.length<=214?
    '`'+name+'`':'(see artifact)').join(', ')+(items.length>30?' …':'');
}
export async function checkPR(cwd:string,base:string,head:string,artifact:string,summary:string){
  const before=inspect(cwd,base);
  const after=inspect(cwd,head);
  const changes=compareDirect(before.direct,after.direct);
  const lines=['## Unhex dependency review','',
    '`'+base+'` → `'+head+'`','',
    'Direct packages: '+before.direct.length+' → '+after.direct.length,'',
    '- Added ('+changes.added.length+'): '+names(changes.added),
    '- Removed ('+changes.removed.length+'): '+names(changes.removed),
    '- Changed ('+changes.changed.length+'): '+names(changes.changed.map(item=>item.after)),
    '- Unused candidates in head: '+after.unusedCandidates.length,'',
    'Static analysis only. Review scripts and configuration before removal.',''];
  writeFileSync(artifact,JSON.stringify({before,after,changes},null,2)+'\n');
  appendFileSync(summary,lines.join('\n'));
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {BASE_SHA,HEAD_SHA,GITHUB_STEP_SUMMARY}=process.env;
  if(!BASE_SHA||!HEAD_SHA||!GITHUB_STEP_SUMMARY)throw Error('Missing PR inputs');
  try{await checkPR(process.cwd(),BASE_SHA,HEAD_SHA,'dependency-review.json',GITHUB_STEP_SUMMARY)}
  catch{
    appendFileSync(GITHUB_STEP_SUMMARY,'## Unhex scan unavailable\nCheck the two commits, file limits and npm project layout.\n');
    process.exitCode=1;
  }
}
