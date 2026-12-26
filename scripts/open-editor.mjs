import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {exe,install} from './vscode.mjs';

const base=join(process.env.LOCALAPPDATA,'Unhex','vscode-week22');
const args=install(base);
if(!process.argv.includes('--install-only')){
  const env={...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  const child=spawn(exe,[...args,'--new-window',resolve('storefront'),'--goto',resolve('storefront/src/cart.ts')+':1:22'],
    {detached:true,stdio:'ignore',env});
  child.unref();
}
