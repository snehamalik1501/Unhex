#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {pickFolder} from './project.js';
import { checkProject } from './scan.js';
import { run } from './sandbox.js';
import { verifyPatch } from './patch.js';
import { suggest } from './suggest.js';
import { matches } from './report.js';
import { editor } from './editor.js';
import { explainCommand } from './explain-command.js';
import { scanReport, packageReport } from './output.js';

const args = process.argv.slice(2);
const json = args.includes('--json');
const positional = args.filter(a => a !== '--json');
const [command,folder,target] = positional;
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
const help = [
  'Unhex '+version,
  '  unhex patch storefront [--json]',
  '  unhex suggest <project> [--json]',
  '  unhex editor <project> [--json]',
  '  unhex explain <report.json> [package] [--ai] [--json]',
  '  unhex scan --pick [--json]  (Windows folder picker)',
  '  unhex scan <project> [--json]',
  '  unhex impact <project> <package> [--json]',
  '  unhex simulate <storefront|meter> <lodash|is-number> [--json]',
  '  unhex baseline storefront',
  'Simulation runs twice in offline Ubuntu copies of reviewed projects only.'
].join('\n');

async function main() {
  if (command === '--help' || command === '-h') return console.log(help);
  if (command === '--version') return console.log(version);
  if (args[0] === 'explain') return console.log(await explainCommand(args.slice(1)));
  if (!['patch','suggest','scan','impact','simulate','baseline','editor'].includes(command) ||
      positional.length !== (['patch','suggest','scan','baseline','editor'].includes(command) ? 2 : 3) ||
      positional.some((a,i) => !a.trim() || (a.startsWith('-') && !(i===1 && command==='scan' && a==='--pick'))) || args.length > positional.length + Number(json))
    throw Error(help);
  const root = resolve(folder === '--pick' ? pickFolder() : folder);
  if (command === 'patch') return console.log(verifyPatch(root,json));
  if (command === 'editor') return console.log(editor(root,json));
  if (command === 'suggest') return console.log(suggest(root,json));
  if (command === 'scan') return console.log(scanReport(root,json));
  if (command !== 'baseline') return console.log(packageReport(root,target,command==='simulate',json));
  checkProject(root);
  const expected = JSON.parse(readFileSync(resolve(root, 'expected.json'), 'utf8'));
  const npm = (args: string[], allowed = [0]) => process.env.npm_execpath
    ? run(root, process.execPath, [process.env.npm_execpath, ...args], allowed)
    : process.platform === 'win32' ? run(root, 'cmd.exe', ['/d','/c','npm.cmd', ...args], allowed)
    : run(root, 'npm', args, allowed);
  const revision = run(root, 'git', ['rev-parse', 'HEAD']).output;
  const build = npm(['run','build']).code;
  const result = npm(['--silent','test','--','--reporter=json'], [0,1]);
  const data = JSON.parse(result.output);
  const tests: Record<string,string> = {};
  for (const suite of data.testResults) {
    for (const test of suite.assertionResults) {
      const id = test.fullName.trim();
      if (Object.hasOwn(tests, id)) throw Error('Duplicate test: ' + id);
      tests[id] = test.status;
    }
  }
  const actual = { build, testExit: result.code, tests };
  const verified = matches(actual, expected) && data.numTotalTests === Object.keys(tests).length &&
    data.numFailedTests === 1 && !data.numRuntimeErrorTestSuites;
  console.log(JSON.stringify({ revision, node: process.version, npm: npm(['-v']).output,
    ...actual, verified }, null, 2));
  if (!verified) process.exitCode = 1;
}
try { await main(); }
catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (json) console.log(JSON.stringify({error:message}));
  else console.error(message);
  process.exitCode = 2;
}
