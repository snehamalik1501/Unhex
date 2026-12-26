const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vscode=require('vscode');

exports.run=async function(){
  const {commands,workspace,window,extensions,Uri,Position}=vscode;
  const root=workspace.workspaceFolders[0].uri.fsPath;
  const ext=extensions.getExtension('unhex-local.unhex');
  if(process.env.UNHEX_TEST_MODE==='restricted'){
    assert.equal(workspace.isTrusted,false);
    assert.equal(!!ext?.isActive,false);
    const commandsAvailable=await commands.getCommands(true);
    assert.ok(!commandsAvailable.some(name=>name.startsWith('unhex.')));
    fs.writeFileSync(path.join(root,'restricted.json'),JSON.stringify({trusted:false,commands:0}));
    console.log('PASS Restricted Mode blocks activation and commands');
    return;
  }
  assert.ok(ext,'The packaged extension was not installed');
  assert.equal(path.relative(path.join(path.dirname(root),'extensions'),ext.extensionPath).startsWith('..'),false);
  assert.equal(ext.packageJSON.capabilities.untrustedWorkspaces.supported,false);
  assert.equal(workspace.isTrusted,true);
  await ext.activate();
  const cmd=(id,...args)=>commands.executeCommand(id,...args);
  assert.equal(await cmd('unhex.reload'),true);
  const cart=Uri.file(path.join(root,'src/cart.ts'));
  const editor=await window.showTextDocument(cart);
  const position=new Position(0,22);
  editor.selection=new vscode.Selection(position,position);
  const hover=async()=> (await cmd('vscode.executeHoverProvider',cart,position))
    .flatMap(h=>h.contents.map(md=>md.value??md)).join('\n');
  const text=await hover();
  assert.match(text,/Unhex/);
  assert.match(text,/1 direct · 2 indirect/);
  assert.match(text,/cart\.ts#L1\)/);
  assert.match(text,/cart\.ts#L4\)/);
  console.log('PASS installed hover with import and reference links');
  await cmd('unhex.jump');
  assert.equal(window.activeTextEditor.selection.active.line,0);
  editor.selection=new vscode.Selection(position,position);
  await cmd('unhex.graph');
  const tabs=()=>window.tabGroups.all.flatMap(g=>g.tabs);
  const wait=async predicate=>{
    for(let i=0;i<100;i++){
      const value=predicate();
      if(value)return value;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw Error('Timed out waiting for tab. '+tabs().map(t=>t.label).join(', '));
  };
  const panel=await wait(()=>tabs().find(t=>t.label.includes('Imports · lodash')));
  await window.tabGroups.close(panel);
  await window.showTextDocument(cart);
  await cmd('unhex.preview');
  const diff=await wait(()=>tabs().find(t=>t.input?.modified?.scheme==='unhex-preview'));
  const preview=await workspace.openTextDocument(diff.input.modified);
  assert.match(preview.getText(),/return \[\.\.\.new Set\(ids\)\]/);
  assert.match(fs.readFileSync(cart.fsPath,'utf8'),/return lodash\.uniq\(ids\)/);
  await window.tabGroups.close(diff);
  const visible=await window.showTextDocument(cart);
  await visible.edit(edit=>edit.insert(new Position(4,0),'// unsaved change\n'));
  await wait(()=>visible.document.isDirty);
  assert.match(await hover(),/Stale report/);
  assert.equal(await cmd('unhex.reload'),false);
  await cmd('workbench.action.files.revert');
  assert.equal(await cmd('unhex.reload'),true);
  console.log('PASS source jump, graph, read-only diff, unsaved edit invalidation and reload');
  fs.writeFileSync(path.join(root,'passed.json'),JSON.stringify({hover:text,version:vscode.version}));
};
