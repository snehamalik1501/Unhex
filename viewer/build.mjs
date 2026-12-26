import {build} from 'esbuild';
import {satisfies} from 'semver';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const read = n => JSON.parse(readFileSync('../evidence/'+n+'.json','utf8'));
const examples=read('week20/storefront');
assert.deepEqual(examples.map(r=>r.target),['lodash','is-number','lodash']);
for(const r of examples){
  assert.equal(r.snapshotSha256,examples[0].snapshotSha256);
  assert.deepEqual(r.inventory,examples[0].inventory);
  assert.deepEqual(r.baseline.loadedPackages,examples[0].baseline.loadedPackages);
}
const version=examples[0].inventory.find(p=>p.name==='lodash').locked;
const exampleCheck={name:'lodash',version,affected:satisfies(version,'>=4.0.0 <4.17.21')};
const result = await build({entryPoints:['main.jsx'],bundle:true,minify:true,write:false,outdir:'dist',
  define:{EXAMPLES:JSON.stringify(examples),EXAMPLE_CHECK:JSON.stringify(exampleCheck),MEASUREMENTS:JSON.stringify(read('week10')),'process.env.NODE_ENV':'"production"'},legalComments:'inline'});
const notices = Object.keys(JSON.parse(readFileSync('package-lock.json','utf8')).packages)
  .filter(p=>p && !p.includes('playwright') && !p.includes('esbuild'))
  .flatMap(p=>['LICENSE','LICENSE.md','LICENSE.txt'].filter(f=>existsSync(p+'/'+f)).map(f=>
    p+'\n'+readFileSync(p+'/'+f,'utf8'))).join('\n\n').replaceAll('--','—');
const get = ext => result.outputFiles.find(f=>f.path.endsWith(ext)).text;
mkdirSync('dist',{recursive:true});
await build({entryPoints:['pdf.jsx'],bundle:true,platform:'node',format:'esm',packages:'external',outfile:'dist/pdf.mjs'});
writeFileSync('dist/Unhex.html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>Unhex · Report viewer</title><style>${get('.css')}</style></head>
<body><div id="root"></div><script>${get('.js').replace(/<\/script/gi,'<\\/script')}</script></body><!-- ${notices} --></html>`);
