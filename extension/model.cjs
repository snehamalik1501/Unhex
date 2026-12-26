const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const path=require('node:path');

const label=x=>typeof x==='string'&&x.length>0&&x.length<4096&&!/[\x00-\x1f]/.test(x);
const relative=file=>label(file)&&!/[\\:*?"<>|#%]/.test(file)&&file.split('/').every(s=>s&&s!=='.'&&s!=='..'&&!/[ .]$/.test(s));
const list=(items,valid)=>Array.isArray(items)&&items.every(valid);
const line=n=>Number.isSafeInteger(n)&&n>0&&n<100000000;
function validate(data){
  if(data?.schemaVersion!==1)throw Error('Unsupported Unhex report version. Generate a version 1 report.');
  const invalid=()=>{throw Error('Invalid Unhex report. Regenerate it with the CLI.')};
  if(!label(data.project)||!label(data.scope)||!list(data.files,f=>relative(f?.file)&&/^[a-f0-9]{64}$/.test(f.sha256)))invalid();
  const files=new Set(data.files.map(f=>f.file));
  if(!files.has('package.json')||files.size!==data.files.length)invalid();
  const location=s=>files.has(s?.file)&&line(s.line);
  const names=new Set();
  if(!list(data.packages,p=>{
    if(!label(p?.name)||names.has(p.name)||!/^(@[\w.-]+\/)?[\w.-]+$/.test(p.name))return false;
    names.add(p.name);
    return (p.version===null||label(p.version))&&typeof p.unused==='boolean'&&
      list(p.imports,s=>location(s)&&line(s.column)&&s.endLine===s.line&&line(s.endColumn)&&s.endColumn>s.column&&label(s.specifier))&&
      list(p.references,s=>location(s)&&label(s.imported))&&
      list(p.paths,s=>location(s)&&Array.isArray(s.path)&&s.path.length>=2&&s.path[0]===s.file&&
        s.path.at(-1)===p.name&&s.path.slice(0,-1).every(f=>files.has(f))&&s.kind===(s.path.length===2?'direct':'indirect'))&&
      list(p.fixes,s=>location(s)&&Number.isSafeInteger(s.start)&&s.start>=0&&typeof s.expression==='string'&&
        s.expression.length>0&&typeof s.replacement==='string'&&s.replacement.length>0);
  }))invalid();
  return data;
}
async function local(root,file){
  if(!relative(file))throw Error('Invalid report path.');
  const candidate=path.join(root,file);
  if(await fs.realpath(candidate)!==candidate)throw Error('Linked paths are unsupported.');
  const info=await fs.stat(candidate);
  if(!info.isFile()||info.size>25_000_000)throw Error('Expected a local input under 25 MB.');
  return candidate;
}
async function read(root){
  const file=await local(root,'.unhex/editor.json');
  if((await fs.stat(file)).size>5_000_000)throw Error('Report exceeds 5 MB.');
  return validate(JSON.parse(await fs.readFile(file,'utf8')));
}
async function matches(root,input){
  try{
    const bytes=await fs.readFile(await local(root,input.file));
    return createHash('sha256').update(bytes).digest('hex')===input.sha256;
  }catch{return false}
}
function counts(pkg){
  const direct=pkg.paths.filter(x=>x.kind==='direct').length;
  return direct+' direct · '+(pkg.paths.length-direct)+' indirect';
}
function proposed(original,fix){
  if(original.slice(fix.start,fix.start+fix.expression.length)!==fix.expression)
    throw Error('Source no longer matches this fix. Regenerate the report.');
  return original.slice(0,fix.start)+fix.replacement+original.slice(fix.start+fix.expression.length);
}
function graph(pkg){
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const rows=pkg.paths.map(p=>'<li><b>'+p.kind+'</b>'+p.path.map((n,i)=>
    '<code>'+escape(n)+(i===0?' · '+p.line:'')+'</code>').join('<span>→</span>')+'</li>').join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">'+
    '<style>body{padding:24px;max-width:1000px;margin:auto}h1{margin:10px 0}small{letter-spacing:2px}'+
    'ul{padding:0}li{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:18px 0;border-top:1px solid var(--vscode-panel-border)}'+
    'b{width:65px;text-transform:capitalize}code{padding:8px 10px;border-radius:5px;background:var(--vscode-textCodeBlock-background);overflow-wrap:anywhere}'+
    'code:last-child{background:var(--vscode-button-background);color:var(--vscode-button-foreground)}span{font-size:20px}</style></head>'+
    '<body><small>UNHEX / IMPORT GRAPH</small><h1>'+escape(pkg.name)+'</h1><p>'+counts(pkg)+
    ' · Shortest paths from source files to this package</p>'+(rows?'<ul>'+rows+'</ul>':'<p>No source path found. Check scripts and configuration.</p>')+'</body></html>';
}
module.exports={validate,read,local,matches,counts,proposed,graph};
