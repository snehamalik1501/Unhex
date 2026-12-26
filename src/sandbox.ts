import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync,realpathSync,lstatSync } from 'node:fs';
import { execFile,spawnSync } from 'node:child_process';

// Week 1 runs trusted local fixtures only. No isolation or package removal.
export function run(cwd: string, command: string, args: string[], allowed = [0]) {
  const result = spawnSync(command, args, {
    cwd, encoding: 'utf8', timeout: 120000, env: { ...process.env, NO_COLOR: '1' }
  });
  if (result.error) throw result.error;
  if (result.status === null || !allowed.includes(result.status))
    throw new Error(result.stdout + result.stderr || command + ' failed');
  return { code: result.status, output: result.stdout.trim() };
}

const project=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const profiles:Record<string,{targets:string[]}>=JSON.parse(readFileSync(resolve(project,'scripts/profiles.json'),'utf8'));

// Scan approval does not grant execution. Python independently verifies all copied bytes.
export function trustedProfile(root:string) {
  const id=Object.keys(profiles).find(name=>/^[a-z][a-z0-9-]*$/.test(name)&&resolve(root)===resolve(project,name));
  if(!id||!lstatSync(root,{throwIfNoEntry:false})?.isDirectory()||realpathSync(root)!==resolve(project,id))return;
  return {id,targets:profiles[id].targets};
}

function invocation(root:string,target:string) {
  const profile=trustedProfile(root);
  if(!profile?.targets.includes(target))throw Error('Project or target is not approved for simulation.');
  const args=['-B','scripts/experiment.py',target,'--profile',profile.id];
  return process.platform==='win32'
    ? {command:'wsl.exe',args:['-d','Ubuntu','--exec','python3',...args]}
    : {command:'python3',args};
}

function parseRun(stdout:string){
  if(!stdout.trim())throw Error('No sandbox response. Check Ubuntu, Bubblewrap and the offline cache.');
  const result=JSON.parse(stdout);
  if(result.error)throw Error(result.error);
  if(!result.originalUnchanged||!result.cleanupVerified||!result.comparison)throw Error('Incomplete simulation evidence.');
  return result;
}

export function simulate(root:string,target:string,patch?:string) {
  const {command,args}=invocation(root,target);
  if(patch!==undefined)args.push('--patch');
  const result=spawnSync(command,args,{cwd:project,input:patch,encoding:'utf8',windowsHide:true,timeout:1200000});
  if(result.error)throw result.error;
  if(result.status!==0&&!result.stdout)throw Error(result.stderr||'Experiment failed');
  return parseRun(result.stdout);
}

export function startSimulation(root:string,target:string) {
  const {command,args}=invocation(root,target);
  let cancel=()=>{};
  const done=new Promise<ReturnType<typeof parseRun>|null>((complete,fail)=>{
    let stopping=false;
    const child=execFile(command,[...args,'--watch'],{
      cwd:project,windowsHide:true,timeout:1200000,maxBuffer:5000000,encoding:'utf8'
    },(error,stdout)=>{
      if(stopping){complete(null);return}
      try{
        const report=parseRun(stdout);
        if(error)throw Error('Simulation process failed.');
        complete(report);
      }catch(err){fail(err)}
    });
    child.stdin?.on('error',()=>{/* Runner may have exited while cancelling. */});
    // Wait for Python to exit its temporary-directory context before releasing the job.
    cancel=()=>{if(!stopping){stopping=true;child.stdin?.end('cancel\n')}};
  });
  return {done,cancel};
}
