import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';

export const home=process.env.UNHEX_CODE_HOME||join(process.env.LOCALAPPDATA,'Programs','Microsoft VS Code');
export const exe=join(home,'Code.exe');
const entry=['',...readdirSync(home).filter(n=>/^[0-9a-f]{10}$/.test(n))].map(n=>join(home,n,'resources/app/out/cli.js')).find(existsSync);
const version=JSON.parse(readFileSync('extension/package.json')).version;
export const vsix=resolve('output/vscode/unhex-'+version+'.vsix');
export function install(base,testing=false){
  if(!entry)throw Error('Set UNHEX_CODE_HOME to the local Microsoft VS Code folder.');
  const user=join(base,'data'),extensions=join(base,'extensions');
  mkdirSync(join(user,'User'),{recursive:true});
  const settings=join(user,'User','settings.json');
  if(!existsSync(settings))writeFileSync(settings,JSON.stringify({
    'telemetry.telemetryLevel':'off','update.mode':'none','extensions.autoUpdate':false,
    'extensions.autoCheckUpdates':false,'workbench.startupEditor':'none','chat.disableAIFeatures':true,
    'workbench.enableExperiments':false,'extensions.ignoreRecommendations':true,
    ...(testing?{'security.workspace.trust.startupPrompt':'never'}:{})
  },null,2));
  const args=['--user-data-dir',user,'--extensions-dir',extensions,'--skip-welcome','--skip-release-notes','--disable-updates'];
  function cli(extra){
    return execFileSync(exe,[entry,...args,...extra],{windowsHide:true,encoding:'utf8',timeout:90000,
      env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}});
  }
  console.log(cli(['--install-extension',vsix,'--force']));
  const list=cli(['--list-extensions','--show-versions']);
  if(!list.includes('unhex-local.unhex@'+version))throw Error('Extension missing after installation.');
  console.log('Installed '+list.trim());
  return args;
}
