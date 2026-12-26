export type Direct={name:string;section:string;requested:string;locked:string|null};

export function directDependencies(manifest:Record<string,unknown>,lock:{packages:Record<string,{version?:string}>}){
  const byName=new Map<string,Direct>();
  for(const section of ['peerDependencies','devDependencies','dependencies','optionalDependencies']){
    for(const [name,requested] of Object.entries(manifest[section]??{})){
      const version=lock.packages['node_modules/'+name]?.version;
      if(typeof requested!=='string')throw Error('Invalid dependency declaration');
      byName.set(name,{name,section,requested,locked:typeof version==='string'?version:null});
    }
  }
  return [...byName.values()].sort((a,b)=>a.name.localeCompare(b.name));
}

export function compareDirect(before:Direct[],after:Direct[]){
  const previous=new Map(before.map(d=>[d.name,d]));
  const current=new Set(after.map(d=>d.name));
  const changed:{before:Direct;after:Direct}[]=[];
  for(const next of after){
    const old=previous.get(next.name);
    if(old && (old.locked!==next.locked||old.requested!==next.requested||old.section!==next.section))
      changed.push({before:old,after:next});
  }
  return {
    added:after.filter(d=>!previous.has(d.name)),
    removed:before.filter(d=>!current.has(d.name)),
    changed
  };
}
