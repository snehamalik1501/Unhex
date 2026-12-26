import {readFileSync,statSync} from 'node:fs';
import {explain,renderSelection} from './explain.js';
import {localSummary} from './local-ai.js';

export async function explainCommand(args:string[]){
  const json=args.includes('--json'),ai=args.includes('--ai');
  const [file,name,...extra]=args.filter(a=>!a.startsWith('--'));
  if(!file||extra.length||args.length!==1+Number(!!name)+Number(json)+Number(ai))
    throw Error('Use unhex explain <report.json> [package] [--ai] [--json]');
  const stats=statSync(file);
  if(!stats.isFile()||stats.size>5000000)throw Error('Choose one JSON report under 5 MB.');
  let data;
  try{data=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))}
  catch{throw Error('Invalid JSON report.')}
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Choose a single report object.');
  if(name&&data.target!==undefined&&name!==data.target)throw Error('Package does not match the report.');
  const report=explain(data,name);
  const choice=ai?await localSummary(report.facts.map(f=>f.code)):{status:'off' as const};
  const summary=choice.status==='ready'?renderSelection(report,choice.selection):null;
  if(json)return JSON.stringify({...report,ai:{status:choice.status,summary}},null,2);
  const line=(f:{text:string;sources:string[]})=>f.text+' ['+f.sources.map(s=>'#'+s).join(', ')+']';
  return ['Reported verdict · '+(report.verdict??'not recorded')+' [#'+(report.verdictSource??'')+']',
    'Recommendation · '+line(report.recommendation),'Evidence',...report.facts.map(f=>'- '+line(f)),
    ...(summary?['Local AI summary',...summary.map(f=>'- '+line(f))]:
      ai?['Local AI '+choice.status+'. Using the evidence above.']:[])].join('\n');
}
