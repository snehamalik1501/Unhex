import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {checkProject,scriptPackages} from './project.js';
export {checkProject};
import { Node, Project, SyntaxKind } from 'ts-morph';
import { relative } from 'node:path';
import { isBuiltin } from 'node:module';

function enclosing(node: Node): string | null {
  for (const p of node.getAncestors()) {
    if (Node.isFunctionDeclaration(p) || Node.isMethodDeclaration(p) ||
        Node.isFunctionExpression(p) || Node.isArrowFunction(p)) {
      const owner = p.getParent();
      return ('getName' in p && p.getName()) ||
        (Node.isVariableDeclaration(owner) || Node.isPropertyAssignment(owner)
          ? owner.getName() : '<anonymous>');
    }
  }
  return null;
}

export function packageName(spec: string) {
  if (!/^(@[^/]+\/)?[\w-]/.test(spec) || isBuiltin(spec)) return null;
  return spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');
}

export function scan(root: string, {manifest,lock}=checkProject(root)) {
  const project = new Project({ tsConfigFilePath: join(root, 'tsconfig.json') });
  return scanProject(project,root,manifest,lock,readFileSync(join(root,'package.json'),'utf8'));
}

export function scanProject(project:Project,root:string,manifest:Record<string,unknown>,lock:unknown,json:string) {
  const dependencies = Object.keys(manifest.dependencies ?? {}).sort();
  project.addSourceFilesAtPaths(join(root, '*.config.{ts,mts,cts,js,mjs,cjs}').replaceAll('\\','/'));
  const usage: { file:string; line:number; package:string; specifier:string; kind:string;
    imported:string; local:string|null; enclosingFunction:string|null; confidence:string }[] = [];
  const review: { file:string; line:number; reason:string; reference:string }[] = [];

  for (const source of project.getSourceFiles()) {
    const file = relative(root, source.getFilePath()).replaceAll('\\','/');
    if (file.startsWith('../') || file.includes('node_modules/') || source.isDeclarationFile()) continue;
    const config = /\.config\.[cm]?[jt]s$/.test(file);
    function flag(n: Node, reason: string, reference: string) {
      review.push({ file, line:n.getStartLineNumber(), reason, reference });
    }
    function add(n: Node, specifier: string, kind: string, imported: string, local: string|null = null) {
      const pkg = packageName(specifier);
      if (!pkg || config) return;
      usage.push({file, line:n.getStartLineNumber(), package:pkg, specifier, kind, imported,
        local, enclosingFunction:enclosing(n), confidence:'high'});
    }
    function binding(id: import('ts-morph').Identifier, spec: string, name: string) {
      add(id, spec, 'import', name, id.getText());
      for (const ref of id.findReferencesAsNodes()) {
        if (ref.getFirstAncestorByKind(SyntaxKind.ImportDeclaration) || ref.getSourceFile() !== source || !Node.isIdentifier(ref)) continue;
        const parent = ref.getParent();
        const member = Node.isPropertyAccessExpression(parent) && parent.getExpression() === ref;
        add(member ? parent : ref, spec, 'reference',
          member && ['default','*'].includes(name) ? parent.getName() : name, id.getText());
      }
    }
    for (const decl of source.getDescendantsOfKind(SyntaxKind.ImportEqualsDeclaration)) {
      const ref = decl.getModuleReference();
      if (!Node.isExternalModuleReference(ref) || config) continue;
      const literal = ref.getExpression();
      if (Node.isStringLiteral(literal) && packageName(literal.getLiteralText()))
        binding(decl.getNameNode(),literal.getLiteralText(),'*');
    }
    for (const decl of source.getImportDeclarations()) {
      const spec = decl.getModuleSpecifierValue();
      if (!packageName(spec) || config) continue;
      const def = decl.getDefaultImport(), ns = decl.getNamespaceImport();
      if (def) binding(def, spec, 'default');
      if (ns) binding(ns, spec, '*');
      for (const item of decl.getNamedImports()) {
        const id = item.getAliasNode() ?? item.getNameNode();
        if (Node.isIdentifier(id)) binding(id, spec, item.getName());
      }
      if (!def && !ns && !decl.getNamedImports().length) add(decl,spec,'import','side-effect');
    }
    for (const decl of source.getExportDeclarations()) {
      const spec = decl.getModuleSpecifierValue();
      if (!spec) continue;
      if (!decl.getNamedExports().length) add(decl,spec,'re-export','*',decl.getNamespaceExport()?.getName() ?? null);
      for (const item of decl.getNamedExports())
        add(item,spec,'re-export',item.getName(),item.getAliasNode()?.getText() ?? item.getName());
    }
    for (const call of source.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const fn = call.getExpression();
      const dynamic = fn.getKind() === SyntaxKind.ImportKeyword;
      if (!dynamic && !(Node.isIdentifier(fn) && fn.getText() === 'require')) continue;
      if (!dynamic && fn.getSymbol()?.getDeclarations().some(d => !d.getSourceFile().isDeclarationFile())) continue;
      const arg = call.getArguments()[0];
      if (!Node.isStringLiteral(arg) && !Node.isNoSubstitutionTemplateLiteral(arg)) {
        flag(call,'computed import',call.getText());
        continue;
      }
      const parent = call.getParent();
      const spec = arg.getLiteralText();
      if (Node.isVariableDeclaration(parent) && Node.isObjectBindingPattern(parent.getNameNode())) {
        const pattern = parent.getNameNode();
        if (Node.isObjectBindingPattern(pattern)) for (const el of pattern.getElements())
          add(el,spec,dynamic ? 'dynamic import':'require',el.getPropertyNameNode()?.getText() ?? el.getName(),el.getName());
      } else add(call,spec,dynamic ? 'dynamic import':'require',
        Node.isPropertyAccessExpression(parent) ? parent.getName() : '*',
        Node.isVariableDeclaration(parent) ? parent.getName() : null);
    }
    if (config) source.forEachDescendant(n => {
      if (Node.isStringLiteral(n) && packageName(n.getLiteralText()) && !/[*?]/.test(n.getLiteralText()))
        flag(n,'configuration',n.getLiteralText());
    });
  }
  for (const [key,value] of Object.entries(manifest.scripts ?? {}))
    review.push({file:'package.json',line:json.slice(0,json.indexOf(JSON.stringify(key),json.indexOf('"scripts"'))).split('\n').length,reason:'script',reference:key + ': ' + value});
  const order = (a:{file:string;line:number}, b:{file:string;line:number}) =>
    a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line;
  usage.sort(order);
  review.sort(order);
  const used = new Set(usage.map(u => u.package));
  const scriptOnly = scriptPackages(manifest,lock,used);
  const reviewPackages = new Set(scriptOnly.map(r=>r.package));
  return {usage, review, scriptOnly, unusedCandidates:dependencies.filter(pkg => !used.has(pkg) && !reviewPackages.has(pkg))};
}
