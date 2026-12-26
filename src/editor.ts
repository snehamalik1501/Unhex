import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,realpathSync,mkdirSync,renameSync,writeFileSync,rmSync,lstatSync} from 'node:fs';
import {join,relative,basename} from 'node:path';
import {Node,Project} from 'ts-morph';
import {checkProject,scanProject} from './scan.js';
import {directDependencies} from './changes.js';
import {sourceGraph,shortestPaths} from './graph.js';
import {inspect} from './suggest.js';

type Site={file:string;line:number;column:number;endLine:number;endColumn:number;specifier:string};
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');

// Coordinates are one-based UTF-16 positions, with an exclusive end.
export function editorReport(root:string){
  root=realpathSync(root);
  const {manifest,lock}=checkProject(root);
  const project=new Project({tsConfigFilePath:join(root,'tsconfig.json')});
  const manifestText=readFileSync(join(root,'package.json'),'utf8');
  const scan=scanProject(project,root,manifest,lock,manifestText);
  const sites=new Map<string,Site[]>();
  const {graph,unresolved}=sourceGraph(root,project,(file,target,node)=>{
    const start=node.getSourceFile().getLineAndColumnAtPos(node.getStart());
    const end=node.getSourceFile().getLineAndColumnAtPos(node.getEnd());
    const site={file,line:start.line,column:start.column,endLine:end.line,endColumn:end.column,
      specifier:node.getText().slice(1,-1)};
    if(!sites.has(target))sites.set(target,[]);
    sites.get(target)!.push(site);
  });
  const rel=(path:string)=>relative(root,path).replaceAll('\\','/');
  const inputs=project.getSourceFiles().filter(f=>{
    const name=rel(f.getFilePath());
    return !name.startsWith('../')&&!name.includes('node_modules/')&&!name.includes(':');
  });
  const names=new Set(['package.json','package-lock.json','tsconfig.json',...inputs.map(f=>rel(f.getFilePath()))]);
  const files=[...names].sort().map(file=>{
    const path=join(root,file);
    if(realpathSync(path)!==path)throw Error('Editor reports cannot include linked files.');
    const bytes=readFileSync(path);
    const source=project.getSourceFile(path);
    if(source&&source.getFullText()!==bytes.toString('utf8').replace(/^\uFEFF/,''))
      throw Error('Source changed while scanning. Save and retry.');
    return {file,sha256:digest(bytes)};
  });
  const edits=new Map<Node,string>();
  const suggestions=inspect(inputs.filter(f=>!f.isDeclarationFile()),root,edits);
  const fixes=[...edits].map(([node,replacement])=>({
    file:rel(node.getSourceFile().getFilePath()),line:node.getStartLineNumber(),
    start:node.getStart(),expression:node.getText(),replacement
  }));
  const inventory=directDependencies(manifest,lock);
  const versions=new Map(inventory.map(d=>[d.name,d.locked]));
  const packages=[...new Set([...versions.keys(),...[...sites.keys()].filter(name=>!graph.has(name))])]
    .sort().map(name=>{
      const paths=shortestPaths(graph,name).map(p=>({
        ...p,line:sites.get(p.path[1])!.find(s=>s.file===p.file)!.line
      }));
      const references=scan.usage.filter(u=>u.package===name&&u.kind==='reference')
        .map(({file,line,imported})=>({file,line,imported}));
      return {name,version:versions.get(name)??null,unused:scan.unusedCandidates.includes(name),
        imports:sites.get(name)??[],references,paths,fixes:name==='lodash'?fixes:[]};
    });
  return {schemaVersion:1,project:basename(root),files,packages,unresolved,scope:suggestions.scope};
}

export function editor(root:string,json:boolean){
  const report=editorReport(root);
  const data=JSON.stringify(report,null,2)+'\n';
  if(Buffer.byteLength(data)>5_000_000)throw Error('Editor report exceeds 5 MB.');
  if(json)return data.trimEnd();
  const directory=join(root,'.unhex');
  mkdirSync(directory,{recursive:true});
  if(lstatSync(directory).isSymbolicLink())throw Error('Linked report folders are unsupported.');
  const tmp=join(directory,randomUUID()+'.tmp');
  try{
    writeFileSync(tmp,data,{flag:'wx'});
    renameSync(tmp,join(directory,'editor.json'));
  }finally{rmSync(tmp,{force:true})}
  return 'Saved .unhex/editor.json · '+report.packages.length+' packages · '+report.files.length+' inputs';
}
