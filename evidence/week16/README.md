# Week 16 · Acceptance checks

## Advisory checks

The browser test creates a temporary project with public npm test data. It requests advisory checks once, saves the scan, then opens it offline. The live lookup matched lodash 4.17.20 to [GHSA-29mw-wpgm-hmr9](https://osv.dev/vulnerability/GHSA-29mw-wpgm-hmr9), including the affected range and the advisory's 4.17.21 fix. Additional advisories may apply to that release. The lookup also checked is-number 7.0.0 and skipped the non-exact version `latest`.

Deterministic tests use a single advisory to distinguish an affected version from a version outside that advisory's range. They cover duplicate installations, npm aliases, scoped packages, missing versions, unsupported sources, missing details, failed requests, rate limits and incomplete results. A simulated offline request displays **Unavailable**. A saved successful lookup keeps its original timestamp.

## Storefront comparison

[Source measurements](../week10.json) · revision 0e9cb31066dc0a0b53d938914aa00d0e88b1fc5f

| Metric | Before | After | Difference |
|---|---:|---:|---:|
| Raw bundle (bytes) | 73,483 | 139 | 73,344 |
| Gzip bundle (bytes) | 26,607 | 123 | 26,484 |
| Runtime packages | 2 | 1 | 1 |
| Median scan (ms) | 2,439 | 2,316 | 123 |

The browser test compares labels and SVG bar proportions to the saved measurements at desktop and mobile widths. It rejects inconsistent differences, hides unverified charts and ignores hypothetical overlapping package estimates. Timings describe this recorded run only.

## Reproduce

Build the CLI and viewer, then run `npm.cmd test` and `npm.cmd run test:week16` from the repository root. The live test requires Chrome and network access to OSV. Use `CHROME_PATH` for a non-default browser location.
