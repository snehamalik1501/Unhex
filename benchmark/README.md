# Week 11 benchmark

The scanner found 68 of 69 hand-labelled direct import sites with zero extra predictions. The five removal scenarios produced two new failures, two unchanged baselines and one inconclusive verdict. These are separate measures. A static path alone cannot establish a runtime failure.

## Import accuracy

| Input | Files or cases | Correct | Extra | Missed |
|---|---:|---:|---:|---:|
| Controlled fixtures | 14 cases | 10 | 0 | 1 |
| [actions/cache](https://github.com/actions/cache/tree/5a3ec84eff668545956fd18022155c47e93e2684) | 10 files | 7 | 0 | 0 |
| [actions/checkout](https://github.com/actions/checkout/tree/11bd71901bbe5b1630ceea73d27597364c9af683) | 17 files | 26 | 0 | 0 |
| [actions/setup-node](https://github.com/actions/setup-node/tree/49933ea5288caeca8642d1e84afbd3f7d6820020) | 16 files | 25 | 0 | 0 |

Precision is 68 / (68 + 0) = 100%. Recall is 68 / (68 + 1) = 98.55%. Controlled recall alone is 10 / 11 = 90.91%. The three repositories share the GitHub Actions ecosystem. Their mostly conventional imports limit generalization.

The scanner under test is the Week 10 build at 0f78d07. We inspected src/**/*.ts and labelled third-party module loads by file, line and exact specifier before scoring. Multiple bindings at one site count once. The fixtures include named aliases, scoped re-exports, subpaths, CommonJS, dynamic imports, cycles, shared dependencies, comments and shadowing. Relative imports, Node built-ins, script invocations and computed targets without literal specifiers are outside the direct-import denominator. The computed case must still appear in review. Files omitted from the external label map have zero expected sites. The label shorthand expands to @actions/ except uuid, semver and js-yaml.

The fetcher checks each GitHub archive revision, extracts source and project metadata only, and discards the temporary files after static analysis. npm lockfile versions are 2 for cache and 3 for checkout and setup-node. No dependencies were installed in the external projects and none of their code was run. A second scan reproduced the same results.

### Missed case

    import lib = require('legacy-lib'); lib.run()

TypeScript represents this as an ImportEqualsDeclaration with an ExternalModuleReference. The scanner visits ES imports and call expressions. This syntax reaches neither handler. The miss remains visible in the benchmark. Before trusting unused candidates in older TypeScript projects, inspect import assignments manually. A follow-up fix should handle external import assignments and distinguish internal namespace aliases.

### Cross-checks

On a reviewed two-file cycle, dependency-cruiser 16.10.4 marked both main → peer and peer → main circular. Unhex identified one strongly connected component containing both files. A separate lockfile assertion retained shared when left was removed because right still required it.

In the small script-only comparison with typescript 5.9.3 installed, Knip 5.70.2 reported no unused dependency. Unhex listed typescript as a candidate and surfaced build: tsc separately. Its source-only candidate rule does not map binaries back to packages. Keep TypeScript for the build. This disagreement is outside import-site scoring.

## Removal outcomes

Each row counts one reviewed scenario. Eleven clean baseline/candidate pairs were executed, including the third attempt for the deliberately inconsistent case. The legacy delivery failure is present in every baseline.

| Scenario | Pairs | Classification | Observation |
|---|---:|---|---|
| Remove is-number | 2 | Unchanged | Same four test outcomes |
| Remove lodash | 2 | New failure | Cart cannot load, tests blocked |
| Replace uniq and remove lodash | 2 | Unchanged | Checkout loads, original failure remains |
| Remove is-number with metadata type import | 2 | New failure | TS2307 before loading |
| Remove is-number with injected test instability | 3 | Inconclusive | Account test passed, failed, then passed |

The last two fixtures are controlled variants in memory. The compiler case enables JSON module resolution. The flaky case deliberately injects an environment flag only in the second candidate test command. Its failure is not attributed to package removal. No storefront files were edited. Unchanged means no new observed failure within the fixture checks.

## Reproduce

Use the root README setup including Ubuntu WSL, the Linux cache and npm.cmd run build. Run at the repository root.

    npm.cmd run --silent benchmark -- saved
    npm.cmd run --silent benchmark -- static
    npm.cmd run --silent benchmark -- trials

Saved mode checks the committed raw data offline. Static mode requires GitHub access. Trials mode takes several minutes and only uses the trusted local fixtures. Omit the mode to run both suites. The outputs are JSON on standard output.

- [Hand labels and revisions](labels.json)
- [Raw import predictions, labels and misses](../evidence/week11/imports.json)
- [Removal reports and controlled pair results](../evidence/week11/trials.json)
