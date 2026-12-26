const vscode=require('vscode');
const fs=require('node:fs/promises');
const path=require('node:path');
const {read,local,matches,counts,proposed,graph}=require('./model.cjs');
const {workspace,window,commands,Uri,Range,TreeItem,TreeItemCollapsibleState:State,ThemeIcon}=vscode;
const staleMessage='Stale report. Save your changes and regenerate .unhex/editor.json with the Unhex CLI.';

async function activate(context){
  if(!workspace.isTrusted)return;
  const use=(...items)=>context.subscriptions.push(...items);
  const changes=new vscode.EventEmitter();
  const previews=new Map();
  const panels=new Set();
  let root,report,stale=false,generation=0,serial=0;
  const relative=uri=>path.relative(root,uri.fsPath).split(path.sep).join('/');
  const inReport=uri=>uri.scheme==='file'&&report?.files.some(f=>f.file===relative(uri));
  function children(node){
    if(!report)return [];
    if(!node)return report.packages.map(pkg=>({pkg}));
    if(node.site)return [];
    const {pkg}=node;
    return [...pkg.paths.map(site=>({pkg,site,title:site.kind})),
      ...pkg.references.map(site=>({pkg,site,title:site.imported}))];
  }
  const view=window.createTreeView('unhex.packages',{treeDataProvider:{
    getChildren:children,onDidChangeTreeData:changes.event,
    getTreeItem({pkg,site,title}){
      if(site){
        const item=new TreeItem(site.file+':'+site.line);
        item.description=title;
        item.iconPath=new ThemeIcon(title==='indirect'?'references':'go-to-file');
        item.tooltip=site.path?.join(' → ')??site.imported;
        item.command={command:'unhex.jump',title:'Jump to Source',arguments:[{pkg,site}]};
        return item;
      }
      const item=new TreeItem(pkg.name,pkg.paths.length||pkg.references.length?State.Collapsed:State.None);
      item.iconPath=new ThemeIcon(pkg.unused?'question':'package');
      item.description=counts(pkg)+(pkg.unused?' · unused candidate':'');
      item.tooltip=[pkg.name,pkg.version,counts(pkg)].filter(Boolean).join(' · ');
      item.contextValue=pkg.fixes.length?'fixable':'package';
      return item;
    }
  }});
  use(view,changes);
  function resetViews(){
    for(const panel of [...panels])panel.dispose();
    previews.clear();
  }
  function markStale(){
    if(stale||!report)return;
    stale=true;view.message=staleMessage;resetViews();changes.fire();
    void window.showWarningMessage('Unhex · '+staleMessage);
  }
  async function reload(){
    const ticket=++generation;
    report=undefined;stale=false;resetViews();changes.fire();
    const folders=workspace.workspaceFolders;
    if(!workspace.isTrusted||folders?.length!==1||folders[0].uri.scheme!=='file'){
      view.message='Open one trusted local project folder.';return false;
    }
    view.message='Checking local report…';
    try{
      const folder=await fs.realpath(folders[0].uri.fsPath);
      const data=await read(folder);
      let valid=true;
      for(let i=0;i<data.files.length&&valid;i+=12){
        if(ticket!==generation)return false;
        valid=(await Promise.all(data.files.slice(i,i+12).map(f=>matches(folder,f)))).every(Boolean);
      }
      if(ticket!==generation)return false;
      root=folder;report=data;
      view.message=data.packages.length?undefined:'No dependencies in this report.';
      if(!valid||workspace.textDocuments.some(d=>d.isDirty&&inReport(d.uri)))markStale();
      changes.fire();return !stale;
    }catch(error){
      if(ticket===generation)view.message=error.code==='ENOENT'?
        'Generate .unhex/editor.json from the CLI, then reload the report.':
        'Cannot open report. '+(error instanceof SyntaxError?'Invalid JSON.':error.message);
      return false;
    }
  }
  const watcher=workspace.createFileSystemWatcher('**/.unhex/editor.json');
  const sources=workspace.createFileSystemWatcher('**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,json}');
  const changed=uri=>{if(inReport(uri))markStale()};
  use(watcher,watcher.onDidCreate(reload),watcher.onDidChange(reload),watcher.onDidDelete(reload),
    workspace.onDidChangeWorkspaceFolders(reload),sources,sources.onDidDelete(changed),sources.onDidChange(changed),
    sources.onDidCreate(uri=>{
      if(!report||uri.scheme!=='file')return;
      const file=relative(uri);
      if(!file.startsWith('../')&&!/(^|\/)(node_modules|dist|\.git|\.unhex)\//.test(file)&&/\.[cm]?[jt]sx?$/.test(file))markStale();
    }),
    workspace.onDidChangeTextDocument(e=>{if(e.contentChanges.length)changed(e.document.uri)}));
  function range(s){return new Range(s.line-1,s.column-1,s.endLine-1,s.endColumn-1)}
  function at(doc,pos){
    if(!report||doc.uri.scheme!=='file')return;
    const file=relative(doc.uri);
    for(const pkg of report.packages){
      const site=pkg.imports.find(s=>s.file===file&&range(s).contains(pos));
      if(site)return {pkg,site};
    }
  }
  use(vscode.languages.registerHoverProvider({scheme:'file'},{
    async provideHover(doc,pos){
      if(!workspace.isTrusted||!report)return;
      const match=at(doc,pos);
      if(!match)return;
      if(stale)return new vscode.Hover(staleMessage);
      const {pkg,site}=match;
      const md=new vscode.MarkdownString();
      md.appendMarkdown('**Unhex** · ').appendText(pkg.name+(pkg.version?' @ '+pkg.version:''));
      md.appendMarkdown('\n\n'+counts(pkg)+'\n\n');
      const ref=pkg.references.find(s=>s.file===site.file)??pkg.references[0];
      for(const s of [site,ref].filter(Boolean)){
        const uri=Uri.file(await local(root,s.file)).with({fragment:'L'+s.line});
        const label=(s===site?'Import':'Reference')+' · '+s.file+':'+s.line;
        md.appendMarkdown('['+label.replace(/[\[\]]/g,'\\$&')+']('+uri.toString().replaceAll('(','%28').replaceAll(')','%29')+')  \n');
      }
      if(pkg.fixes.length)md.appendText('Preview available · Unhex: Preview Fix');
      return new vscode.Hover(md,range(site));
    }
  }));
  use(workspace.registerTextDocumentContentProvider('unhex-preview',{
    provideTextDocumentContent:uri=>previews.get(uri.toString())??''
  }));
  async function choose(node,action){
    if(!report)throw Error('Generate a report in a trusted project and reload it.');
    if(stale)throw Error(staleMessage);
    const active=window.activeTextEditor;
    const selected=node?.pkg??(active&&at(active.document,active.selection.active)?.pkg);
    const packages=report.packages.filter(p=>action==='preview'?p.fixes.length:action==='jump'?p.paths.length:true);
    if(!packages.length)throw Error(action==='preview'?'No supported fix in this report.':'No matching packages.');
    if(packages.includes(selected))return selected;
    const items=packages.map(pkg=>({label:pkg.name,description:counts(pkg),pkg}));
    return (items.length===1?items[0]:await window.showQuickPick(items,{placeHolder:'Choose a dependency'}))?.pkg;
  }
  function register(name,fn){
    use(commands.registerCommand('unhex.'+name,async node=>{
      if(!workspace.isTrusted)return;
      try{
        if(name==='reload')return await reload();
        const pkg=await choose(node,name);
        if(pkg&&report?.packages.includes(pkg)&&!stale)return await fn(pkg,node);
      }catch(e){void window.showWarningMessage('Unhex · '+e.message)}
    }));
  }
  register('reload');
  register('jump',async(pkg,node)=>{
    const site=node?.site??pkg.imports[0]??pkg.paths[0];
    if(![...pkg.imports,...pkg.paths,...pkg.references].includes(site))return;
    const uri=Uri.file(await local(root,site.file));
    const line=site.line-1;
    await window.showTextDocument(uri,{selection:new Range(line,0,line,0)});
  });
  register('graph',pkg=>{
    const panel=window.createWebviewPanel('unhex.graph','Imports · '+pkg.name,vscode.ViewColumn.Beside,
      {enableScripts:false,localResourceRoots:[]});
    panels.add(panel);panel.onDidDispose(()=>panels.delete(panel));
    panel.webview.html=graph(pkg);
  });
  register('preview',async pkg=>{
    const choices=pkg.fixes.map(f=>({label:f.file+':'+f.line,description:f.expression,fix:f}));
    const fix=(choices.length===1?choices[0]:await window.showQuickPick(choices))?.fix;
    if(!fix||!report?.packages.includes(pkg)||stale)return;
    const input=report.files.find(i=>i.file===fix.file);
    if(!await matches(root,input)){markStale();return}
    const source=Uri.file(await local(root,fix.file));
    const doc=await workspace.openTextDocument(source);
    if(doc.isDirty||stale)return markStale();
    const next=proposed(doc.getText(),fix);
    const uri=Uri.from({scheme:'unhex-preview',path:'/'+(++serial)+'/'+path.basename(fix.file)});
    previews.set(uri.toString(),next);
    await commands.executeCommand('vscode.diff',source,uri,'Preview only · '+fix.file+':'+fix.line);
  });
  use(workspace.onDidCloseTextDocument(d=>previews.delete(d.uri.toString())));
  await reload();
}
module.exports={activate};
