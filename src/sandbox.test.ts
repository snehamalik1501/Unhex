import {expect,test} from 'vitest';
import {resolve} from 'node:path';
import {simulate,startSimulation,trustedProfile} from './sandbox.js';

test('only canonical bundled folders receive their reviewed targets',()=>{
  expect(trustedProfile(resolve('storefront'))).toEqual({id:'storefront',targets:['lodash','is-number']});
  expect(trustedProfile(resolve('meter'))).toEqual({id:'meter',targets:['is-number','lodash']});
  for(const path of ['.','viewer','other/storefront','../meter','github:actions/cache']){
    expect(trustedProfile(resolve(path))).toBeUndefined();
    expect(()=>simulate(resolve(path),'lodash')).toThrow(/not approved/);
  }
});
test.each(['vitest','--help','../lodash','lodash;exit',''])('denies unlisted simulation target %s',target=>{
  expect(()=>startSimulation(resolve('meter'),target)).toThrow(/not approved/);
});

