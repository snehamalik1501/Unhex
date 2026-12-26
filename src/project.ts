import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ts } from 'ts-morph';

export function pickFolder() {
  if (process.platform !== 'win32') throw Error('Supply a folder path on this platform.');
  const dialog = [
    'Add-Type -AssemblyName System.Windows.Forms',
    '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
    '$d.Description = "Select an npm project with package-lock.json and tsconfig.json"',
    '$d.ShowNewFolderButton = $false',
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    'try { if ($d.ShowDialog() -eq "OK") { [Console]::Write($d.SelectedPath) } } finally { $d.Dispose() }'
  ].join('; ');
  const p = spawnSync('powershell.exe',['-NoProfile','-STA','-Command',dialog],{encoding:'utf8',windowsHide:true});
  if (p.error || p.status !== 0) throw Error('Folder picker unavailable. Supply the project path directly.');
  if (!p.stdout.trim()) throw Error('Selection cancelled. No project scanned.');
  return p.stdout.trim();
}

export function checkProject(root:string) {
  if (!root.trim() || !statSync(root,{throwIfNoEntry:false})?.isDirectory())
    throw Error('Select an existing project directory.');
  const has = (name:string) => existsSync(join(root,name));
  for (const name of ['package.json','package-lock.json','tsconfig.json']) {
    if (!statSync(join(root,name),{throwIfNoEntry:false})?.isFile())
      throw Error('Missing '+name+'. Select the npm project root.');
  }
  function read(name:string) {
    try {
      const value = JSON.parse(readFileSync(join(root,name),'utf8').replace(/^\uFEFF/,''));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error();
      return value;
    } catch { throw Error('Invalid JSON object in '+name); }
  }
  const manifest = read('package.json');
  if (manifest.workspaces || (manifest.packageManager && !/^npm@/.test(manifest.packageManager)) ||
      ['npm-shrinkwrap.json','yarn.lock','pnpm-lock.yaml','bun.lock','bun.lockb'].some(has))
    throw Error('Select one npm project without workspaces or competing lockfiles.');
  const lock = read('package-lock.json');
  if (![2,3].includes(lock.lockfileVersion) || !lock.packages?.[''] || typeof lock.packages[''] !== 'object')
    throw Error('Expected npm lockfile version 2 or 3 with a root package.');
  const config = ts.readConfigFile(join(root,'tsconfig.json'),ts.sys.readFile);
  if (config.error) throw Error('Invalid tsconfig.json: '+ts.flattenDiagnosticMessageText(config.error.messageText,' '));
  const parsed = ts.parseJsonConfigFileContent(config.config,ts.sys,root);
  if (parsed.projectReferences?.length) throw Error('TypeScript project references are unsupported. Select a single project.');
  if (parsed.errors.length) throw Error('tsconfig.json: '+ts.flattenDiagnosticMessageText(parsed.errors[0].messageText,' '));
  return {manifest,lock};
}

export function scriptPackages(manifest:any,lock:any,used:Set<string>) {
  const results: {package:string;script:string;command:string}[] = [];
  const direct = Object.keys({...manifest.dependencies,...manifest.devDependencies}).sort();
  for (const pkg of direct) {
    if (used.has(pkg)) continue;
    const bin = lock.packages['node_modules/'+pkg]?.bin;
    const commands = new Set([pkg,...(typeof bin==='string' ? [pkg.split('/').pop()!] : Object.keys(bin??{}))]);
    if (pkg==='typescript') commands.add('tsc');
    for (const [script,value] of Object.entries(manifest.scripts??{})) {
      const tokens = String(value).split(/[\s;&|()"'<>]+/).map(t=>t.replace(/^.*[\\/]/,'').replace(/\.cmd$/i,''));
      for (const command of commands) if (tokens.includes(command) || tokens.includes(pkg) && command===pkg)
        results.push({package:pkg,script,command});
    }
  }
  return results;
}
