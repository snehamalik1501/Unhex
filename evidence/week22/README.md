# Week 22 · Local extension verification

The local VSIX is [unhex-0.1.0.vsix](../../output/vscode/unhex-0.1.0.vsix). The CLI and VS Code communicate through a file. The extension has no network client, task runner, shell command or write operation. It needs neither a dashboard session nor database access.

## Acceptance checks

Run `npm.cmd run build` followed by `npm.cmd run test:week22` in the project root. The test regenerates the storefront report and VSIX. It installs the packaged extension into an isolated temporary profile and launches VS Code twice on a disposable copy. A test host drives the installed extension through VS Code commands. The normal launcher honors workspace trust.

| Check | Observed result |
| --- | --- |
| Local installation | VS Code 1.148.0 listed unhex-local.unhex version 0.1.0 in a fresh extension directory. |
| Restricted Mode | The test workspace was untrusted. The extension stayed inactive and registered no commands. |
| Import hover | The language provider returned one direct path and two indirect paths. File links targeted cart.ts lines 1 and 4. |
| Navigation | Jump to Source selected the import. Indirect locations point to checkout.ts line 1 and storefront.test.ts line 2. |
| Graph and preview | A script-free graph tab opened. The virtual diff showed the Set replacement and the original file still contained lodash.uniq. |
| Stale data | An unsaved edit changed hover output to a stale warning. Reload rejected dirty input. Reverting and reloading restored the report. |
| Regression checks | All 72 tests across 12 suites passed. Unit checks include invalid versions, invalid paths, escaped graph content, changed bytes, missing files and mismatched previews. |

## Editor JSON version 1

Use `node dist/cli.js editor storefront --json` for stdout, or omit `--json` to replace `.unhex/editor.json` atomically. The report has a 5 MB limit. The extension validates the version, source locations and paths, then checks listed file hashes. The file reader accepts regular local files up to 25 MB and rejects linked paths. The standalone report contains no absolute workspace root.

- `schemaVersion` is the integer 1. `project` is the folder name.
- `files` lists relative paths and SHA-256 hashes for source inputs, the manifest, lockfile and TypeScript configuration.
- `packages` contains names, locked versions, unused candidate flags, import spans, references, shortest paths and previewable suggestions. Graph counts describe distinct affected files.
- Import lines and columns use one-based UTF-16 coordinates with an exclusive end. Fix offsets are zero-based. A preview replaces one exact matching expression in memory.
- `unresolved` records unresolved graph edges. `scope` describes limits of the suggestion analysis.

The CLI supports a narrow lodash.uniq replacement. A preview leaves the import and dependency declarations unchanged and provides no independent guarantee of a verified removal. Regenerate after adding source files, changing compiler settings or changing dependency versions.
