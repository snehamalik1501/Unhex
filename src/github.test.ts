import {afterEach,expect,test,vi} from 'vitest';
import {download,githubInput,safePath,scanGithub,virtualScan} from './github.js';

afterEach(()=>{vi.unstubAllGlobals()});
const url='https://github.com/actions/cache';
test.each(['http://github.com/actions/cache','https://github.com.evil.test/a/b',
  'https://github.com/user/..','https://gitlab.com/user/repo','https://github.com/a/b/tree/main',
  'https://github.com/user/repo?token=abc','https://github.com@localhost/a/b'])('rejects %s',input=>{
  expect(()=>githubInput(input)).toThrow(/public repository/);
});
test.each(['../bad','/tmp/test','folder\\name','C:/local','repo//src','repo/./file'])('rejects path %s',file=>{
  expect(()=>safePath(file)).toThrow(/Unsafe/);
});
test('accepts a branch or defaults to HEAD',()=>{
  expect(githubInput(url+'.git/','feature/one')).toEqual({repo:'actions/cache',ref:'feature/one'});
  expect(githubInput(url).ref).toBe('HEAD');
  expect(()=>githubInput(url,'../bad')).toThrow();
});
test('resolves a branch before downloading the exact revision',async()=>{
  const revision='b'.repeat(40);
  const mock=vi.fn().mockResolvedValueOnce(Response.json({sha:revision}))
    .mockResolvedValueOnce(new Response('',{status:404}));
  vi.stubGlobal('fetch',mock);
  await expect(scanGithub(url,'feature/one')).rejects.toThrow(/not found/);
  expect(mock.mock.calls[0][0]).toBe('https://api.github.com/repos/actions/cache/commits/feature%2Fone');
  expect(mock.mock.calls[1][0]).toBe('https://codeload.github.com/actions/cache/zip/'+revision);
});
test.each([429,403])('reports GitHub limit %i',async status=>{
  vi.stubGlobal('fetch',async()=>new Response('',{status}));
  await expect(scanGithub(url,'main')).rejects.toThrow(/limited/);
});
test('rejects oversized archives with and without Content-Length',async()=>{
  vi.stubGlobal('fetch',vi.fn()
    .mockResolvedValueOnce(new Response('tiny',{headers:{'Content-Length':'25000000'}}))
    .mockResolvedValueOnce(new Response('exceeds')));
  await expect(scanGithub(url,'a'.repeat(40))).rejects.toThrow(/size limit/);
  await expect(download(url,4)).rejects.toThrow(/size limit/);
});
test('checks layout before scanning and never invokes package scripts',()=>{
  const files=new Map([['package.json','{"scripts":{"build":"exit 42"}}'],
    ['package-lock.json','{"lockfileVersion":3,"packages":{"":{}}}'],
    ['src/main.ts',"import 'sample'; throw Error('must not run');"]]);
  expect(()=>virtualScan(files)).toThrow(/Missing tsconfig/);
  files.set('tsconfig.json','{"extends":"../tsconfig.json"}');
  expect(()=>virtualScan(files)).toThrow(/standalone/);
  files.set('tsconfig.json','{"include":["src"]}');
  const result=virtualScan(files);
  expect(result.usage[0]).toMatchObject({file:'src/main.ts',package:'sample'});
  expect(result.review[0].reference).toBe('build: exit 42');
  files.set('package.json','{"workspaces":["packages/*"]}');
  expect(()=>virtualScan(files)).toThrow(/Workspaces/);
});
