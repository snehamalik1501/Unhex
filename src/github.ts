import {fromBufferPromise} from 'yauzl';
import {InMemoryFileSystemHost, Project, ts} from 'ts-morph';
import {scanProject} from './scan.js';
import {advisories} from './advisories.js';
import {directDependencies} from './changes.js';

const archiveLimit = 20 * 1024 * 1024;
const expandedLimit = 100 * 1024 * 1024;
const commitPattern = /^[a-f0-9]{40}$/i;

export function githubInput(url:unknown, ref:unknown='') {
  const match = typeof url==='string' && url.match(/^https:\/\/github\.com\/([a-zA-Z0-9-]{1,39})\/([\w.-]{1,100}?)\/?$/);
  const name = match && match[2].replace(/\.git$/i,'');
  if(!match || !name || /^\.+$/.test(name))
    throw Error('Enter a public repository URL such as https://github.com/actions/cache');
  if(typeof ref!=='string' || ref.length>150 || (ref && !/^[\w-][\w./-]*$/.test(ref)) ||
      ref.includes('..') || ref.includes('//') || ref.endsWith('/'))
    throw Error('Enter a branch, tag or full commit SHA, or leave the revision blank.');
  return {repo:match[1]+'/'+name,ref:ref || 'HEAD'};
}

export async function download(url:string,limit:number) {
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(45000),
    headers:{'User-Agent':'Unhex-static-scanner'}});
  if(response.status===429 || response.status===403)
    throw Error('GitHub limited or denied this request. Wait before retrying or check public access.');
  if(response.status===404) throw Error('Public repository or revision not found.');
  if(!response.ok || !response.body) throw Error('GitHub request failed (HTTP '+response.status+').');
  const chunks:Buffer[]=[];
  let bytes=0;
  if(Number(response.headers.get('content-length'))>limit){
    await response.body.cancel();
    throw Error('GitHub download exceeds the size limit.');
  }
  try {
    for await(const chunk of response.body){
      bytes+=chunk.length;
      if(bytes>limit) throw Error('GitHub download exceeds the size limit.');
      chunks.push(Buffer.from(chunk));
    }
  } finally {if(!response.body.locked) await response.body.cancel().catch(()=>{});}
  return Buffer.concat(chunks);
}

export function safePath(path:string) {
  if(path.length>500 || /[\\:\x00-\x1f]/.test(path) ||
     path.split('/').some(part=>!part || part==='.' || part==='..'))
    throw Error('Unsafe or excessively long archive path.');
  return path;
}

export function scanInput(file:string,size:number) {
  if(file.split('/').some(part=>part==='node_modules'||part==='.git'))return false;
  if(/^(yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|npm-shrinkwrap\.json)$/.test(file))
    throw Error('Only one npm lockfile is supported.');
  if(!/^(package(-lock)?|tsconfig)\.json$/.test(file) && !/\.[cm]?[jt]sx?$/.test(file))return false;
  if(size>8*1024*1024)throw Error('Individual source or metadata file exceeds 8 MiB.');
  return true;
}

export async function readArchive(buffer:Buffer,revision:string) {
  const zip=await fromBufferPromise(buffer,{strictFileNames:true});
  const files=new Map<string,string>();
  let total=0, count=0, root='';
  try{
    if(zip.comment!==revision) throw Error('Archive revision did not match the requested commit.');
    for await(const entry of zip.eachEntry()){
      total+=entry.uncompressedSize;
      if(++count>12000 || total>expandedLimit) throw Error('Archive exceeds 12,000 entries or 100 MiB expanded.');
      const parts=safePath(entry.fileName.replace(/\/$/,'')).split('/');
      root ||= parts[0];
      if(parts.shift()!==root || (entry.externalFileAttributes>>>16 & 0xf000)===0xa000)
        throw Error('Multiple root directories or symbolic links are unsupported.');
      if(entry.fileName.endsWith('/')) continue;
      const file=parts.join('/');
      if(!file || files.has(file)) throw Error('Invalid or duplicate archive entry.');
      if(!scanInput(file,entry.uncompressedSize))continue;
      const stream=await zip.openReadStreamPromise(entry);
      const chunks:Buffer[]=[];
      for await(const chunk of stream)chunks.push(chunk);
      files.set(file,Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    }
    return files;
  } finally {zip.close();}
}

export function virtualScan(files:Map<string,string>){
  function required(name:string){
    const text=files.get(name);
    if(!text)throw Error('Missing '+name+' at the repository root. Select a single npm TypeScript project.');
    return text;
  }
  const json=required('package.json');
  const manifest=JSON.parse(json);
  const lock=JSON.parse(required('package-lock.json'));
  if(manifest.workspaces || (manifest.packageManager && !/^npm@/.test(manifest.packageManager)))
    throw Error('Workspaces and other package managers are unsupported.');
  if(![2,3].includes(lock.lockfileVersion) || !lock.packages?.[''])
    throw Error('Expected npm lockfile version 2 or 3.');
  const {config,error}=ts.parseConfigFileTextToJson('tsconfig.json',required('tsconfig.json'));
  if(error || !config || config.extends || config.references?.length)
    throw Error('Use a standalone tsconfig.json without extends or project references.');
  const fileSystem=new InMemoryFileSystemHost();
  for(const [path,text] of files) fileSystem.writeFileSync('/repo/'+safePath(path),text);
  const project=new Project({fileSystem,tsConfigFilePath:'/repo/tsconfig.json'});
  if(!project.getSourceFiles().some(source=>!source.isDeclarationFile()))
    throw Error('No supported source files in the root TypeScript project.');
  return scanProject(project,'/repo',manifest,lock,json);
}

export async function scanGithub(url:string,reference:string,includeAdvisories=false){
  const {repo,ref}=githubInput(url,reference);
  let revision=ref.toLowerCase();
  if(!commitPattern.test(ref)){
    const bytes=await download('https://api.github.com/repos/'+repo+'/commits/'+encodeURIComponent(ref),5*1024*1024);
    revision=JSON.parse(bytes.toString()).sha;
    if(!commitPattern.test(revision)) throw Error('Could not resolve this GitHub revision.');
  }
  const archive=await download('https://codeload.github.com/'+repo+'/zip/'+revision,archiveLimit);
  const files=await readArchive(archive,revision);
  const report=virtualScan(files);
  const checks=includeAdvisories?await advisories(JSON.parse(files.get('package-lock.json')!).packages):undefined;
  const direct=directDependencies(JSON.parse(files.get('package.json')!),JSON.parse(files.get('package-lock.json')!));
  return {...report,github:{repo,revision,ref},advisories:checks,direct};
}
