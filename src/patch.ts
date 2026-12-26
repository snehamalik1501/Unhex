import { Project, type Node, type SourceFile } from 'ts-morph';
import { join } from 'node:path';
import { inspect } from './suggest.js';
import { simulate } from './sandbox.js';
import { targetContext } from './output.js';

export function transform(files: SourceFile[], cart: SourceFile, root: string) {
  const edits = new Map<Node,string>();
  const {skipped} = inspect(files,root,edits);
  if (skipped.length) throw Error(skipped.map(s => s.file+' line '+s.line+': '+s.reason).join('\n'));
  if (!edits.size) return 0;
  if ([...edits.keys()].some(n => n.getSourceFile() !== cart))
    throw Error('Only the bundled cart can be transformed');
  for (const [call,replacement] of [...edits].sort(([a],[b]) => b.getStart()-a.getStart()))
    call.replaceWithText(replacement);

  for (const decl of cart.getImportDeclarations().filter(d => d.getModuleSpecifierValue()==='lodash')) {
    const ids = [decl.getDefaultImport(),decl.getNamespaceImport(),
      ...decl.getNamedImports().map(i => i.getAliasNode() ?? i.getNameNode())];
    for (const id of ids) {
      if (!id) continue;
      if (!('findReferencesAsNodes' in id) || id.findReferencesAsNodes().some(n => n !== id))
        throw Error('Remaining lodash reference prevents import removal');
    }
    decl.remove();
  }
  return edits.size;
}

export function plan(root:string) {
  const project = new Project({tsConfigFilePath:join(root,'tsconfig.json')});
  const files = project.getSourceFiles().filter(f => !f.isDeclarationFile());
  const cart = project.getSourceFileOrThrow(join(root,'src/cart.ts'));
  const before = cart.getFullText();
  const count = transform(files,cart,root);
  if (!count) throw Error('No supported calls to replace');
  const after = cart.getFullText();
  if (transform(files,cart,root) || after !== cart.getFullText())
    throw Error('Second pass changed the source');
  return {before,after,count};
}

export function verifyPatch(root:string,json:boolean) {
  const {before,after,count} = plan(root);
  const result = simulate(root,'lodash',JSON.stringify({before,after}));
  const {candidate,comparison} = result;
  const verified = result.consistent && result.attempts === 2 && result.originalUnchanged &&
    !result.baselineMismatch && result.baseline.resolved === true && candidate.removed &&
    candidate.resolved === false && candidate.build === 'passed' &&
    comparison.verdict === 'no new failures' && comparison.limitations.length === 0 &&
    comparison.repeatedFailures.length === 1 && result.diff.includes('new Set(');
  if (!verified) process.exitCode = 1;
  if (json) return JSON.stringify({...targetContext(root,'lodash'),...result,count,secondPassDiff:'',verified},null,2);
  return [result.diff,'Second pass: empty diff','Verdict: '+comparison.verdict,
    ...comparison.preExistingFailures.map((id:string) => 'Existing: '+id),
    ...comparison.newFailures,...comparison.limitations,
    verified ? 'Verified twice. Original storefront unchanged.' : 'Verification failed.'].join('\n');
}
