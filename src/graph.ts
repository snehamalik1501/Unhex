import { join, relative } from 'node:path';
import { Node, Project, SyntaxKind, ts } from 'ts-morph';
import { checkProject, packageName } from './scan.js';
import { lockImpact } from './lock.js';
import { readFileSync } from 'node:fs';

export type Graph = Map<string, Set<string>>;

export function sourceGraph(root: string, existing?:Project, record?:(file:string,target:string,node:Node)=>void) {
  checkProject(root);
  const project = existing??new Project({ tsConfigFilePath: join(root, 'tsconfig.json') });
  const path = (file: string) => relative(root, file).replaceAll('\\','/');
  const files = project.getSourceFiles().filter(s => !s.isDeclarationFile() &&
    !/^(\.\.\/)|node_modules\/|\.config\.[cm]?[jt]s$/.test(path(s.getFilePath())));
  const graph: Graph = new Map(files.map(s => [path(s.getFilePath()), new Set<string>()]));
  const unresolved: string[] = [];
  for (const source of files) {
    const file = path(source.getFilePath());
    const edges = graph.get(file)!;
    function connect(spec: string, node:Node) {
      const target = ts.resolveModuleName(spec, source.getFilePath(),
        project.getCompilerOptions(), ts.sys).resolvedModule;
      const local = target && path(target.resolvedFileName);
      if (local && graph.has(local)) {
        record?.(file,local,node);
        edges.add(local);
      }
      else {
        const pkg = packageName(spec);
        if (pkg) {
          record?.(file,pkg,node);
          edges.add(pkg);
        }
        else if (spec.startsWith('.')) unresolved.push(file + ' -> ' + spec);
      }
    }
    for (const decl of source.getDescendantsOfKind(SyntaxKind.ImportEqualsDeclaration)) {
      const ref = decl.getModuleReference();
      if (!Node.isExternalModuleReference(ref)) continue;
      const arg = ref.getExpression();
      if (Node.isStringLiteral(arg)) connect(arg.getLiteralText(),arg);
    }
    for (const d of source.getImportDeclarations()) connect(d.getModuleSpecifierValue(),d.getModuleSpecifier());
    for (const d of source.getExportDeclarations()) {
      const spec = d.getModuleSpecifierValue();
      if (spec) connect(spec,d.getModuleSpecifier()!);
    }
    for (const call of source.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const fn = call.getExpression();
      if (Node.isIdentifier(fn) && fn.getText() === 'require') {
        if (fn.getSymbol()?.getDeclarations().some(d => !d.getSourceFile().isDeclarationFile())) continue;
      } else if (fn.getKind() !== SyntaxKind.ImportKeyword) continue;
      const arg = call.getArguments()[0];
      if (Node.isStringLiteral(arg) || Node.isNoSubstitutionTemplateLiteral(arg)) connect(arg.getLiteralText(),arg);
      else unresolved.push(file + ':' + call.getStartLineNumber() + ' computed import');
    }
  }
  return { graph, unresolved: unresolved.sort() };
}

// Tarjan's low-link algorithm. Include self-imports as one-member cycles.
export function cycles(graph: Graph) {
  const index = new Map<string,number>(), low = new Map<string,number>();
  const active = new Set<string>(), stack: string[] = [], groups: string[][] = [];
  function visit(v: string) {
    low.set(v,index.size);
    index.set(v,index.size);
    active.add(v);
    stack.push(v);
    for (const w of graph.get(v) ?? []) {
      if (!graph.has(w)) continue;
      if (!index.has(w)) {
        visit(w);
        low.set(v,Math.min(low.get(v)!,low.get(w)!));
      } else if (active.has(w)) low.set(v,Math.min(low.get(v)!,index.get(w)!));
    }
    if (low.get(v) !== index.get(v)) return;
    const group = [];
    do {
      const w = stack.pop()!;
      active.delete(w);
      group.push(w);
    } while (group.at(-1) !== v);
    if (group.length > 1 || graph.get(v)?.has(v)) groups.push(group.sort());
  }
  for (const v of [...graph.keys()].sort()) if (!index.has(v)) visit(v);
  return groups;
}

export function shortestPaths(graph: Graph, target: string) {
  const reverse = new Map<string,string[]>();
  for (const from of [...graph.keys()].sort()) for (const to of graph.get(from)!) {
    if (!reverse.has(to)) reverse.set(to,[]);
    reverse.get(to)!.push(from);
  }
  const queue = [target], paths = new Map([[target,[target]]]);
  for (let i=0; i<queue.length; i++) {
    const to = queue[i];
    for (const from of reverse.get(to) ?? []) {
      if (paths.has(from)) continue;
      paths.set(from,[from,...paths.get(to)!]);
      queue.push(from);
    }
  }
  return queue.slice(1).map(file => {
    const path = paths.get(file)!;
    return {file, kind:path.length === 2 ? 'direct' : 'indirect', path};
  });
}

export function impact(root:string, target:string) {
  const {graph,unresolved} = sourceGraph(root);
  const lock = JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8'));
  return {target, affected:shortestPaths(graph,target), cycles:cycles(graph),
    unresolved, lockfile:lockImpact(lock.packages,target)};
}
