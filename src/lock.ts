type Entry = {
  dependencies?: Record<string,string>;
  devDependencies?: Record<string,string>;
  optionalDependencies?: Record<string,string>;
  peerDependencies?: Record<string,string>;
};

// Resolve by installation path so nested copies stay distinct.
export function lockImpact(packages: Record<string,Entry>, target:string) {
  if (!packages?.['']) throw Error('Expected an npm v2 or v3 lockfile');
  function resolve(from:string, name:string): string | undefined {
    while (true) {
      const key = (from ? from + '/' : '') + 'node_modules/' + name;
      if (Object.hasOwn(packages,key)) return key;
      if (!from) return;
      from = from.replace(/(^|\/)node_modules\/(?:@[^/]+\/)?[^/]+$/, '');
      if (from && !from.includes('node_modules/')) from = '';
    }
  }
  function names(key:string) {
    const p = packages[key];
    return Object.keys({...p.dependencies,...p.optionalDependencies,...p.peerDependencies,
      ...(key === '' ? p.devDependencies : {})}).sort();
  }
  function reachable(start:string, omitRootEdge:boolean) {
    const seen = new Set([start]);
    for (const key of seen) for (const name of names(key)) {
      if (omitRootEdge && key === '' && name === target) continue;
      const next = resolve(key,name);
      if (next) seen.add(next);
    }
    return seen;
  }
  if (!names('').includes(target)) return {status:'not a direct dependency'};
  const entry = resolve('',target);
  if (!entry) return {status:'missing lockfile entry'};
  const remaining = reachable('',true);
  const branch = [...reachable(entry,false)].sort();
  return {status:'modeled', targetStillReachable:remaining.has(entry),
    retained:branch.filter(k => remaining.has(k)),
    unreachable:branch.filter(k => !remaining.has(k))};
}
