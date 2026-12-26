import express, {type ErrorRequestHandler} from 'express';
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFileSync,realpathSync} from 'node:fs';
import {basename,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkProject,pickFolder} from './project.js';
import {githubInput} from './github.js';
import {history,localKey} from './history.js';
import {startSimulation,trustedProfile} from './sandbox.js';
import {recommendation} from './output.js';
import {validCodes} from './explain.js';
import {localSummary} from './local-ai.js';

type Job = {id:string;status:'running'|'completed'|'failed'|'cancelled';
  report?:unknown; error?:string; historyId?:string; warning?:string; phase?:'sandbox'; cancel?:()=>void};
const home=fileURLToPath(new URL('../',import.meta.url));
const cli=resolve(home,'dist/cli.js');

export function dashboard(paths:string[],port=4317,database?:string) {
  const roots=[...new Set(paths.map(p=>{
    if(!p.trim()) throw Error('Project path cannot be empty');
    checkProject(resolve(p));
    return realpathSync(p);
  }))];
  const projects=roots.map((path,i)=>({id:String(i),name:basename(path),path,
    simulationTargets:trustedProfile(path)?.targets??[]}));
  const jobs=new Map<string,Job>();
  const store=database?history(database,roots):null;
  const token=randomUUID();
  const html=readFileSync(resolve(home,'viewer/dist/Unhex.html'),'utf8')
    .replace("default-src 'none';","default-src 'none'; connect-src 'self';")
    .replace('</head>','<meta name="local-session" content="'+token+'"></head>');
  const app=express();
  app.disable('x-powered-by');
  app.use((req,res,next)=>{
    const host='127.0.0.1:'+req.socket.localPort;
    res.set({'Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});
    if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host) ||
      (req.path!=='/' && req.path!=='/demo' && req.get('X-Local-Session')!==token)){
      res.status(403).json({error:'Invalid local session. Reload the dashboard.'});return;
    }
    next();
  });
  app.get('/',(_,res)=>{res.type('html').send(html)});
  app.get('/demo',(_,res)=>{res.sendFile(resolve(home,'viewer/dist/Unhex-Demo.html'))});
  let printing=false;
  app.post('/api/export/pdf',express.json({limit:5000000}),async(req,res)=>{
    if(printing){res.status(409).json({error:'A PDF is already being generated.'});return}
    printing=true;
    try{
      const {pdf}=await import(new URL('../viewer/dist/pdf.mjs',import.meta.url).href);
      const bytes=await pdf(req.body);
      res.type('application/pdf').attachment('Unhex.pdf').send(bytes);
    }catch(e){
      if(e instanceof Error && e.message==='Invalid report'){
        res.status(400).json({error:'Open a valid report before exporting.'});return;
      }
      res.status(503).json({error:'PDF generation unavailable. Check Chrome or use Print to PDF.'});
    }finally{printing=false}
  });
  app.use(express.json({limit:'4kb'}));
  let explaining=false;
  app.post('/api/explain',async(req,res)=>{
    if(req.body?.optIn!==true||!validCodes(req.body.codes)||Object.keys(req.body).length!==2){
      res.status(400).json({error:'Choose local AI for one report and send only supported finding IDs.'});return;
    }
    if(explaining){res.status(409).json({error:'A summary is already running.'});return}
    explaining=true;
    try{res.json(await localSummary(req.body.codes))}
    finally{explaining=false}
  });
  app.get('/api/projects',(_,res)=>{res.json(projects)});
  const uuid=(s:unknown):s is string=>typeof s==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
  app.get('/api/history',async(_,res)=>{
    res.json({enabled:!!store,runs:store?await store.list():[]});
  });
  app.get('/api/history/compare',async(req,res)=>{
    const {before,after}=req.query;
    const delta=store&&uuid(before)&&uuid(after)?await store.compare(before,after):null;
    if(!delta){res.status(400).json({error:'Choose two different scans of the same approved project.'});return}
    res.json(delta);
  });
  app.get('/api/history/:id',async(req,res)=>{
    const run=store&&uuid(req.params.id)?await store.load(req.params.id):null;
    if(!run){res.status(404).json({error:'Scan unavailable for this project.'});return}
    res.json(run);
  });
  app.delete('/api/history/:id',async(req,res)=>{
    const {id}=req.params;
    if(!store||!uuid(id)||!await store.remove(id)){
      res.status(404).json({error:'Scan unavailable for this project.'});return;
    }
    for(const [key,job] of jobs)if(job.historyId===id)jobs.delete(key);
    res.json({count:1});
  });
  app.put('/api/history/:id/retention',async(req,res)=>{
    const {id}=req.params,keep=req.body?.keep;
    if(![null,5,10,25,50,100].includes(keep)||Object.keys(req.body).length!==1){
      res.status(400).json({error:'Choose a supported retention limit.'});return;
    }
    const result=store&&uuid(id)?await store.retention(id,keep):null;
    if(!result){res.status(404).json({error:'Scan unavailable for this project.'});return}
    res.json(result);
  });
  for(const action of ['scan','impact','github','simulate']){
    const targeted=action==='impact'||action==='simulate';
    app.post('/api/'+action,(req,res)=>{
      const body=req.body;
      const project=projects.find(p=>p.id===body?.project);
      const args:string[]=[];
      const worker=resolve(home,'dist/scan-worker.js');
      if(body?.advisories!==undefined && (targeted||typeof body.advisories!=='boolean')){
        res.status(400).json({error:'Advisories must be enabled explicitly on a scan.'});return;
      }
      const lookup=body?.advisories===true?'osv':'off';
      if(action==='github'){
        try {
          const {ref}=githubInput(body?.url,body?.ref);
          if(Object.keys(body).some(key=>!['url','ref','advisories'].includes(key))) throw Error('Unexpected GitHub scan option.');
          args.push('--max-old-space-size=640',worker,action,body.url,ref,lookup);
        }catch(error){
          res.status(400).json({error:(error as Error).message});return;
        }
      }else if(!project || Object.keys(body).some(k=>k!=='project' && k!==(targeted?'target':'advisories'))){
        res.status(400).json({error:'Select an approved project. Paths are not accepted by the API.'});return;
      }else if(action==='scan')args.push(worker,action,project.path,'',lookup);
      else args.push(cli,'impact',project.path);
      if(targeted){
        const target=body.target;
        if(typeof target!=='string'||target.length>214||!/^(@[\w-][\w.-]*\/)?[\w][\w.-]*$/.test(target)){
          res.status(400).json({error:'Enter an npm package name, for example lodash or @scope/name.'});return;
        }
        if(action==='simulate'&&!project?.simulationTargets.includes(target)){
          res.status(403).json({error:'Only reviewed local project and package pairs can be simulated.'});return;
        }
        args.push(target);
      }
      if([...jobs.values()].some(j=>j.status==='running')){
        res.status(409).json({error:'Another job is running. Finish or cancel it first.'});return;
      }
      if(jobs.size>=20) jobs.delete(jobs.keys().next().value!);
      const job:Job={id:randomUUID(),status:'running'};
      jobs.set(job.id,job);
      if(targeted)args.push('--json');
      const child=execFile(process.execPath,args,{
        cwd:home,windowsHide:true,timeout:120000,maxBuffer:5000000,encoding:'utf8'
      },async(error,stdout)=>{
        delete job.cancel;
        if(job.status==='cancelled')return;
        try {
          const output=JSON.parse(stdout);
          if(error || output.error) throw Error(output.error||'Analysis failed.');
          const report=targeted?output:output.report;
          if(action==='simulate'){
            const simulation=startSimulation(project!.path,body.target);
            job.phase='sandbox';
            job.cancel=simulation.cancel;
            const result=await simulation.done.finally(()=>{delete job.cancel});
            if(!result){job.status='cancelled';return}
            Object.assign(report,result,{nextStep:recommendation(body.target,report.unresolved,result)});
          }
          if(store && !targeted){
            const key=project?localKey(project.path):'github:'+report.github.repo.toLowerCase();
            try{
              const row=await store.save(key,project?.name??report.github.repo,output);
              job.historyId=row.id;
            }catch{job.warning='Scan completed, but history could not be saved. Check PostgreSQL.'}
          }
          job.report=report;job.status='completed';
        }catch(e){
          job.status='failed';
          job.error=error?.killed?'Analysis exceeded the time or output limit.':
            e instanceof SyntaxError?'No usable report. Check project access and size.':String(e);
        }
      });
      job.cancel=()=>{job.status='cancelled';child.kill();};
      res.status(202).json({id:job.id,status:job.status});
    });
  }
  app.get('/api/jobs/:id',(req,res)=>{
    const j=jobs.get(req.params.id);
    if(!j){res.status(404).json({error:'Job not found or expired.'});return}
    res.json({id:j.id,status:j.status,error:j.error,historyId:j.historyId,warning:j.warning,phase:j.phase});
  });
  app.delete('/api/jobs/:id',(req,res)=>{
    const j=jobs.get(req.params.id);
    if(!j){res.status(404).json({error:'Job not found.'});return}
    if(j.status==='running')j.cancel?.();
    res.json({id:j.id,status:j.status});
  });
  app.get('/api/reports/:id',(req,res)=>{
    const j=jobs.get(req.params.id);
    if(!j){res.status(404).json({error:'Report not found.'});return}
    if(j.status!=='completed'){res.status(409).json({error:j.error||'Job is '+j.status});return}
    res.json(j.report);
  });
  app.use((_,res)=>{res.status(404).json({error:'Unknown endpoint.'})});
  const failure:ErrorRequestHandler=(e,_req,res,_next)=>{
    if(_req.path.startsWith('/api/history')){
      res.status(503).json({error:'History unavailable. Check PostgreSQL.'});return;
    }
    res.status(e.status===413?413:400).json({error:'Expected a small JSON request.'});
  };
  app.use(failure);
  const server=app.listen(port,'127.0.0.1');
  server.on('close',()=>{for(const j of jobs.values())j.cancel?.();void store?.close()});
  return server;
}

export function startDashboard(database?:string){
  try{
    const args=process.argv.slice(2);
    const server=dashboard(args.length?args.map(a=>a==='--pick'?pickFolder():a):
      [resolve(home,'storefront'),resolve(home,'meter')],4317,database);
    server.once('listening',()=>console.log('Unhex: http://127.0.0.1:4317  (Ctrl+C to stop)'));
    server.once('error',e=>{console.error(e.message);process.exitCode=1});
  }catch(e){console.error(e instanceof Error?e.message:e);process.exitCode=2}
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))startDashboard();
