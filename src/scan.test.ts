import { expect, test } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan } from './scan.js';

test('resolves bindings and separates ambiguous references', () => {
  const dir = mkdtempSync(join(tmpdir(), 'unhex-'));
  const write = (file:string, data:string) => writeFileSync(join(dir,file),data);
  try {
    write('package.json', JSON.stringify({ dependencies:{ lodash:'*', ghost:'*',unused:'*' },
      scripts:{ build:'ghost build' } }, null, 2));
    write('package-lock.json','{"lockfileVersion":3,"packages":{"":{}}}');
    write('tsconfig.json','{"include":["main.ts"]}');
    write('tool.config.js',"import plugin from 'ghost';");
    write('main.ts', `import { uniq as unique } from 'lodash';
import other from 'lodash-es';
import sub from 'lodash/uniq';
export { x as y } from '@scope/lib/sub';
export * from 'another';
function cart() { return unique([]); }
function shadow(unique: any, require: any) { unique([]); require('ghost'); }
// require('ghost')
const { pick: select } = require('helper');
const name = 'ghost';
import(name);
require(name);
import('literal');
const msg = "require('ghost')";
`);
    const {usage, review, unusedCandidates, scriptOnly} = scan(dir);
    expect(unusedCandidates).toEqual(['unused']);
    expect(scriptOnly).toEqual([{package:'ghost',script:'build',command:'ghost'}]);
    expect(usage.filter(u => u.local === 'unique').map(u => u.line)).toEqual([1,6]);
    expect(usage).toEqual(expect.arrayContaining([
      expect.objectContaining({imported:'uniq',local:'unique',enclosingFunction:'cart',line:6}),
      expect.objectContaining({package:'lodash-es',imported:'default'}),
      expect.objectContaining({package:'lodash',specifier:'lodash/uniq'}),
      expect.objectContaining({package:'@scope/lib',kind:'re-export',imported:'x',local:'y'}),
      expect.objectContaining({package:'another',imported:'*'}),
      expect.objectContaining({package:'helper',kind:'require',imported:'pick',local:'select'}),
      expect.objectContaining({package:'literal',kind:'dynamic import'})
    ]));
    expect(review.map(r => r.reason).sort()).toEqual(['computed import','computed import','configuration','script']);
  } finally { rmSync(dir,{recursive:true,force:true}); }
}, 60000);
