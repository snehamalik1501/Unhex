import {findings,validCodes,validateSelection,type Code} from './explain.js';

// The endpoint and the installed local model are application constants.
// Reports cannot choose a URL, model, tool, prompt or output schema.
const endpoint='http://127.0.0.1:11434/api';
export const model='qwen2.5vl:latest';
export async function localSummary(codes:Code[],request=fetch){
  if(!validCodes(codes))return {status:'rejected' as const};
  const signal=AbortSignal.timeout(90000);
  try{
    const tags=await request(endpoint+'/tags',{redirect:'error',signal});
    if(!tags.ok||!(await tags.json()).models?.some((m:{name:string})=>m.name===model))
      return {status:'unavailable' as const};
    const format={type:'object',additionalProperties:false,required:['summary'],properties:{
      summary:{type:'array',minItems:1,maxItems:Math.min(codes.length,3),items:{
        type:'object',additionalProperties:false,required:['source','style'],properties:{
          source:{type:'string',enum:codes},style:{type:'string',enum:['plain','technical']}
        }
      }}
    }};
    const prompt='Explain a dependency review by choosing up to three distinct facts, most important first. '+
      'Prioritize conflicts and failed checks, then relevant limitations. Select plain wording for context or technical for brevity. '+
      'Use each source once. Return JSON only. Available sources '+JSON.stringify(codes.map(source=>({source,fact:findings[source][0]})));
    const response=await request(endpoint+'/generate',{method:'POST',signal,redirect:'error',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({model,prompt,format,stream:false,
        keep_alive:0,options:{temperature:0,num_ctx:1536,num_predict:150}})});
    if(!response.ok)return {status:'unavailable' as const};
    const value=await response.json();
    if(!value.done||typeof value.response!=='string'||value.response.length>2048)return {status:'rejected' as const};
    let selection;
    try{selection=validateSelection(JSON.parse(value.response),codes)}catch{return {status:'rejected' as const}}
    return selection?{status:'ready' as const,selection}:{status:'rejected' as const};
  }catch{return {status:'unavailable' as const}}
}
