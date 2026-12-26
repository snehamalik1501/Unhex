import { Node, Project, SyntaxKind, SymbolFlags, type Identifier, type SourceFile } from 'ts-morph';
import { join, relative } from 'node:path';
import { checkProject } from './scan.js';

type Finding = {file:string; line:number; expression:string; reason?:string; replacement?:string};
const unknown = 'Expected a verified dense array of strings';
const unsupported = 'Only direct, single-argument lodash.uniq calls are supported';

function references(id: Identifier) {
  return id.findReferencesAsNodes().filter(n => n !== id &&
    !n.getFirstAncestorByKind(SyntaxKind.ImportDeclaration));
}

// Accept literals and unmodified parameters forwarded from known direct calls.
function rejectInput(arg: Node, seen = new Set<Node>()): string | undefined {
  if (Node.isArrayLiteralExpression(arg)) {
    for (const item of arg.getElements()) {
      if (Node.isOmittedExpression(item)) return 'Sparse array contains a hole';
      if (!Node.isStringLiteral(item) && !Node.isNoSubstitutionTemplateLiteral(item))
        return 'Only explicit string elements are supported';
    }
    return;
  }
  if (!Node.isIdentifier(arg)) return unknown;
  const type = arg.getType();
  if (!type.isArray() || !type.getArrayElementType()?.isString()) return unknown;
  const decl = arg.getSymbol()?.getDeclarations()[0];
  if (!Node.isParameterDeclaration(decl) || decl.isRestParameter() || decl.hasInitializer()) return unknown;
  if (seen.has(decl)) return 'Recursive input path';
  const fn = decl.getParent();
  if (!Node.isFunctionDeclaration(fn) || fn.getOverloads().length) return unknown;
  const name = fn.getNameNode();
  if (!name || references(arg).some(n => n !== arg && n !== decl.getNameNode())) return 'Parameter may be mutated or reused';
  const calls = references(name).filter(n => n !== name);
  if (!calls.length) return 'No visible callers to establish array density';
  const index = fn.getParameters().indexOf(decl);
  for (const ref of calls) {
    const call = ref.getParentOrThrow();
    if (!Node.isCallExpression(call) || call.getExpression() !== ref ||
        call.getArguments().some(Node.isSpreadElement)) return 'Indirect or spread caller';
    const input = call.getArguments()[index];
    if (!input) return 'Missing input at a caller';
    const reason = rejectInput(input, new Set([...seen,decl]));
    if (reason) return reason;
  }
}

export function inspect(files: SourceFile[], root: string, edits?: Map<Node,string>) {
  const findings: Finding[] = [];
  function record(n:Node,reason?:string,replacement?:string) {
    if (replacement) edits?.set(n,replacement);
    findings.push({file:relative(root,n.getSourceFile().getFilePath()).replaceAll('\\','/'),
      line:n.getStartLineNumber(),expression:n.getText(),reason,replacement});
  }
  for (const source of files) {
    for (const d of source.getExportDeclarations())
      if (/^lodash(\/|$)/.test(d.getModuleSpecifierValue() ?? '')) record(d,'Re-exported lodash binding');
    for (const c of source.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const a = c.getArguments()[0];
      if (['require','import'].includes(c.getExpression().getText()) && Node.isStringLiteral(a)
          && /^lodash(\/|$)/.test(a.getLiteralText())) record(c,'Dynamic or CommonJS binding');
    }
    for (const d of source.getImportDeclarations()) {
      const spec = d.getModuleSpecifierValue();
      if (!/^lodash(\/|$)/.test(spec)) continue;
      if (spec !== 'lodash' || d.isTypeOnly() || !d.getImportClause()) {
        record(d,'Unsupported lodash import form');
        continue;
      }
      const bindings: [Identifier,boolean][] = [];
      const obj = d.getDefaultImport() ?? d.getNamespaceImport();
      if (obj) bindings.push([obj,false]);
      for (const item of d.getNamedImports()) {
        const id = item.getAliasNode() ?? item.getNameNode();
        if (item.getName() !== 'uniq' || !Node.isIdentifier(id) || item.isTypeOnly())
          record(item,'Other lodash binding or type-only import');
        else bindings.push([id,true]);
      }
      for (const [id,named] of bindings) {
        const refs = references(id);
        if (!refs.length) record(id,'No visible calls to this binding');
        for (const ref of refs) {
          const expr = named ? ref : ref.getParentOrThrow();
          if (!named && (!Node.isPropertyAccessExpression(expr) || expr.getExpression() !== ref ||
              expr.getName() !== 'uniq' || expr.hasQuestionDotToken())) {
            record(expr,'Other lodash member or indirect access');
            continue;
          }
          const call = expr.getParent();
          if (!Node.isCallExpression(call) || call.getExpression() !== expr || call.hasQuestionDotToken()
              || call.getTypeArguments().length || call.getArguments().length !== 1) {
            record(expr,unsupported);
            continue;
          }
          const symbol = expr.getSymbol();
          const original = symbol?.getAliasedSymbol() ?? symbol;
          if (original?.getName() !== 'uniq' || !original.getDeclarations().some(n =>
              /\/node_modules\/(?:@types\/)?lodash\//.test(n.getSourceFile().getFilePath()))) {
            record(call,'Cannot confirm the original lodash.uniq symbol');
            continue;
          }
          const set = call.getSymbolsInScope(SymbolFlags.Value | SymbolFlags.Alias)
            .find(s => s.getName() === 'Set');
          if (!set || set.getDeclarations().some(n =>
              !/\/typescript\/lib\/lib\..*\.d\.ts$/.test(n.getSourceFile().getFilePath()))) {
            record(call,'Native Set is shadowed or unavailable');
            continue;
          }
          const arg = call.getArguments()[0];
          const reason = rejectInput(arg);
          if (reason) record(call,reason);
          else record(call,undefined,'[...new Set('+arg.getText()+')]');
        }
      }
    }
  }
  if (findings.some(f => f.reason)) for (const item of findings) {
    if (!item.reason) item.reason = 'Mixed or unsupported lodash uses remain in this project';
    edits?.clear();
    delete item.replacement;
  }
  return {candidates:findings.filter(f => f.replacement), skipped:findings.filter(f => f.reason),
    scope:'Visible project callers only. External inputs and custom iterators are outside this analysis.'};
}

export function suggest(root:string,json:boolean) {
  checkProject(root);
  const project = new Project({tsConfigFilePath:join(root,'tsconfig.json')});
  const result = inspect(project.getSourceFiles().filter(s => !s.isDeclarationFile()),root);
  if (json) return JSON.stringify(result,null,2);
  return ['LODASH UNIQ  |  read-only preview', ...result.candidates.map(f =>
    f.file+':'+f.line+'  '+f.expression+' -> '+f.replacement),
    ...result.skipped.map(f => 'Skip '+f.file+':'+f.line+'  '+f.expression+'  ('+f.reason+')'),
    result.candidates.length+' candidate(s), '+result.skipped.length+' skipped',result.scope].join('\n');
}
