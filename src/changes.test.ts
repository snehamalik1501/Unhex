import {test,expect} from 'vitest';
import {compareDirect,directDependencies} from './changes.js';

test('compares declarations and exact locks without including transitive copies',()=>{
  const items=(v:string)=>directDependencies({dependencies:{a:'^1.0.0'},devDependencies:{b:'2'}},{
    packages:{'node_modules/a':{version:v},'node_modules/a/node_modules/c':{version:'3.0.0'}}
  });
  const before=items('1.0.0'),after=items('1.0.1');
  expect(before.map(d=>d.name)).toEqual(['a','b']);
  expect(before[1].locked).toBeNull();
  expect(compareDirect(before,after)).toEqual({added:[],removed:[],changed:[{before:before[0],after:after[0]}]});
  expect(compareDirect(before,after.slice(0,1)).removed).toEqual([before[1]]);
  expect(compareDirect([],before).added).toEqual(before);
});
test('reports a change of dependency section and coalesces optional overrides',()=>{
  const direct=(manifest:object)=>directDependencies({...manifest},{packages:{}});
  const old=direct({devDependencies:{lib:'1'}});
  const next=direct({dependencies:{lib:'1'},optionalDependencies:{lib:'2'}});
  expect(next).toHaveLength(1);
  expect(compareDirect(old,next).changed[0].after).toMatchObject({requested:'2',section:'optionalDependencies'});
});
