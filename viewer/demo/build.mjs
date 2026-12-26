import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {reports} from './data.mjs';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
mkdirSync('dist',{recursive:true});
const read=file=>readFileSync(file,'utf8');
execFileSync(process.execPath,['node_modules/@tailwindcss/cli/dist/index.mjs','-i','demo/theme.css','-o','dist/demo.css','--minify'],{windowsHide:true});
const output=await build({absWorkingDir:process.cwd(),entryPoints:['demo/App.jsx'],bundle:true,minify:true,write:false,metafile:true,
  define:{REPORTS:JSON.stringify(reports),'process.env.NODE_ENV':'"production"'},legalComments:'inline'});
const js=output.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const inter=readFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2').toString('base64');
const css=read('node_modules/@xyflow/react/dist/style.css')+read('dist/demo.css');
const used=new Set(['@fontsource-variable/inter','tailwindcss']);
for(const file of Object.keys(output.metafile.inputs)){
  if(!file.startsWith('node_modules/')){
    if(!['demo/App.jsx','demo/Map.jsx','<define:REPORTS>'].includes(file))throw Error('Unexpected application module '+file);
    continue;
  }
  const parts=file.split('node_modules/').at(-1).split('/');
  used.add(parts.slice(0,parts[0].startsWith('@')?2:1).join('/'));
}
const licenses=[...used].sort().map(pkg=>{
  const prefix='node_modules/'+pkg+'/';
  const name=['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT','LICENSE-MIT.txt','LICENSE.MD'].find(f=>existsSync(prefix+f));
  return name?pkg+'\n'+read(prefix+name):pkg;
}).join('\n\n').replaceAll('--','—');
const html='<!doctype html><html lang="en"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">'+
  '<title>Unhex · Dependency explorer</title><link rel="icon" href="data:,">'+
  '<style>@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,'+inter+') format("woff2")}'+css+'</style></head>'+
  '<body><div id="app"></div><script>'+js+'</script><!-- '+licenses+' --></body></html>';
if(/([a-z]:[\\/]+Users[\\/]|\/home\/|\/Users\/|\/api\/jobs|local-session|postgres(?:ql)?:\/\/|gh[pousr]_[a-z0-9]{30,}|BEGIN PRIVATE KEY|UNHEX_DATABASE_URL)/i.test(html))throw Error('Unexpected local data in demo');
writeFileSync('dist/Unhex-Demo.html',html);
console.log('Static demo',Buffer.byteLength(html),'bytes · SHA-256',createHash('sha256').update(html).digest('hex'));
