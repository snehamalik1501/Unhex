import {expect,test,vi} from 'vitest';
import {advisories} from './advisories.js';

const packages={
  '':{name:'internal-project'},
  'node_modules/lodash':{version:'4.17.20'},
  'node_modules/duplicate/node_modules/lodash':{version:'4.17.20'},
  'node_modules/alias':{name:'lodash',version:'4.17.21'},
  'node_modules/latest':{version:'latest'},
  'node_modules/local':{version:'1.0.0',resolved:'file:../private'},
  'node_modules/missing':{}
};
const ref={id:'GHSA-29mw-wpgm-hmr9',modified:'2025-09-29T21:12:31Z'};
const batch=()=>Response.json({results:[{vulns:[ref]},{}]});
test('checks exact versions once, keeps nested versions distinct and excludes unknowns',async()=>{
  const request=vi.fn().mockResolvedValueOnce(batch()).mockResolvedValueOnce(Response.json({
    ...ref,affected:['lodash','lodash-es'].map((name,i)=>({
      package:{name,ecosystem:'npm'},ranges:[{type:'SEMVER',events:[{introduced:'4.0.0'},{fixed:i?'5.0.0':'4.17.21'}]}]
    }))
  }));
  const result=await advisories(packages,request);
  expect(request.mock.calls[0][0]).toBe('https://api.osv.dev/v1/querybatch');
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({queries:['4.17.20','4.17.21'].map(version=>({
    version,package:{name:'lodash',ecosystem:'npm'}
  }))});
  expect(request.mock.calls[1][0]).toBe('https://api.osv.dev/v1/vulns/'+ref.id);
  expect(result).toMatchObject({status:'available',total:2,checked:2,unknown:['latest','local','missing'],
    checkedVersions:[{name:'lodash',version:'4.17.20',affected:true},{name:'lodash',version:'4.17.21',affected:false}],
    findings:[{...ref,name:'lodash',version:'4.17.20',details:true,ranges:['>=4.0.0 <4.17.21'],fixes:['4.17.21']}]});
  expect(Date.parse(result.checkedAt!)).toBeGreaterThan(0);
});
test('unknown versions do not trigger a network request',async()=>{
  const request=vi.fn();
  expect(await advisories({'node_modules/demo':{version:'^3.2.1'}},request))
    .toMatchObject({status:'unknown',unknown:['demo'],checkedAt:null});
  expect(request).not.toHaveBeenCalled();
});
test('offline, malformed, paginated and rate-limited results never imply a clean scan',async()=>{
  for(const request of [
    async()=>{throw Error('offline')},async()=>Response.json({results:[]}),
    async()=>Response.json({results:[{next_page_token:'more'},{}]}),
    async()=>new Response('',{status:429})
  ]){
    expect(await advisories(packages,request)).toMatchObject({status:'unavailable',checked:0,checkedAt:null});
  }
});
test('a detail outage preserves matches and marks coverage incomplete',async()=>{
  const request=vi.fn().mockResolvedValueOnce(batch()).mockRejectedValueOnce(Error('offline'));
  expect(await advisories(packages,request)).toMatchObject({status:'partial',findings:[{...ref,details:false,fixes:[]}]});
});
test('an empty advisory result for a checked version is distinct from failure',async()=>{
  const result=await advisories({'node_modules/@scope/pkg':{version:'1.0.0'}},async()=>Response.json({results:[{}]}));
  expect(result).toMatchObject({status:'available',checked:1,total:1,findings:[]});
});
