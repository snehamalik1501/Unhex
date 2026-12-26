# Unhex · Local release candidate 2.0.0-rc.1

[Open the portfolio](../../Portfolio.html) · [Walkthrough](walkthrough.mp4) · [Transcript](transcript.md) · [Architecture](architecture.svg) · [Setup and rollback](setup.md) · [Peer review request](peer-check.md)

## Case study

The sample checkout had a known failing delivery estimate. A simple pass or fail gate would have treated two dependency removals alike. I compared baseline and changed copies on the same input snapshot, then repeated each experiment. The comparison preserves the existing failure and identifies the first newly failing stage.

Removing is-number added no observed failures. Removing lodash broke startup in the cart, blocking the candidate tests. Replacing a supported lodash.uniq call with a native Set restored the original outcomes. The recommendation is to review the patch and remaining usage before merging. The earlier [size measurements](../week10.json) apply to that storefront build only.

[Dependency explorer](screens/overview.png) · [Source trace](screens/trace.png) · [Failure](screens/failure.png) · [Patch comparison](screens/comparison.png) · [Citations](screens/sources.png) · [Cycle example](screens/cycle.png)

## Exact-site benchmark

The Week 24 run used nine installed npm releases and the 14 original controlled cases. Each pass reconstructed the inputs locally. Two passes returned identical labels, predictions, extra sites, misses and fingerprints. The [raw observations](imports.json) include per-project version pins, lockfile integrity values and source-tree hashes. [Labels](../../benchmark/week24-labels.json) were specified before scoring.

| Package | Pinned version | Files | Matched | Extra | Missed |
| --- | --- | ---: | ---: | ---: | ---: |
| pg-protocol | 1.16.1 | 11 | 0 | 0 | 0 |
| pg-cloudflare | 1.4.1 | 2 | 0 | 2 | 0 |
| tsconfig-paths | 4.2.0 | 17 | 3 | 0 | 0 |
| immer | 11.2.15 | 16 | 0 | 0 | 0 |
| react-redux | 9.3.1 | 30 | 24 | 5 | 1 |
| redux | 5.0.1 | 17 | 0 | 0 | 0 |
| redux-thunk | 3.1.0 | 2 | 2 | 0 | 0 |
| reselect | 5.2.0 | 17 | 0 | 0 | 0 |
| tiny-invariant | 1.3.3 | 1 | 0 | 0 | 0 |
| **External total** | | **113** | **29** | **7** | **1** |

External precision was 29/36 (80.56%) and recall was 29/30 (96.67%). The controlled cases contributed 11 correct sites with zero extra or missed sites. Combined precision was 40/47 (85.11%) and recall was 40/41 (97.56%). Zero-positive projects contribute no recall denominator.

### Why the totals differ

- React Redux starts a multiline type import at src/types.ts line 1. The scanner emitted separate binding locations on lines 2–6. This accounts for the one exact-line miss and five extra predictions. The dependency was recognized.
- In pg-cloudflare, src/index.ts lines 1 and 40 refer to the platform module cloudflare:sockets. The npm-only labels exclude this runtime module. Both imports counted as extra.
- The next scanner improvement would distinguish a statement's start from each binding and classify platform specifiers separately. These observations remain in the score.

### Scope and limitations

The unit of evaluation is a unique file, declaration start line and literal external npm specifier. Type-only imports count. Built-ins, relative imports, comments and computed targets are excluded. Files came from the installed packages' src directories, including tests where shipped and excluding declaration files. The harness copied the files into temporary single-project TypeScript configurations with minimal package metadata and no installs or project execution. It checks the sources before and after each scan. These are pinned release source trees, not complete repository checkouts.

Six projects had no positive npm sites and React Redux supplied 25 of 30 labels. The results measure source locations, not removal safety. The three older GitHub Actions repositories remain [historical evidence](../week13/README.md). They were not fetched or pooled into this offline run. A peer has not independently validated these labels.

## Removal benchmark

| Scenario | Clean pairs | Verdict | Decisive observation |
| --- | ---: | --- | --- |
| Remove is-number | 2 | No new failures | Existing delivery failure repeated |
| Remove lodash | 2 | New failures | Startup failed and tests were blocked |
| Replace uniq and remove lodash | 2 | No new failures | Original outcomes, second pass empty |
| Add a controlled type import and remove is-number | 2 | New failures | TS2307 at compilation |
| Deliberately vary the second candidate run | 3 | Inconclusive | Named test results disagreed |

[Raw trials](trials.json) include first-pair observations for the standard repeated experiments and every pair for the controlled variants. The two injected scenarios were created in memory. The original snapshot and cleanup checks passed. All trials used reviewed local fixtures.

Trial revisions identify the base Git commit plus a project fingerprint from the working tree at run time. They predate the release snapshot. The SHA-256 fields identify the tested fixture bytes. The release inventory separately identifies the packaged artifacts.

## Test matrix

| Area | Local verification | Result |
| --- | --- | --- |
| Build and unit suite | Prisma generation, TypeScript, Vitest | 85 tests across 13 suites passed |
| Static analysis | npm run benchmark:week24 | Two identical passes |
| Isolation | test:sandbox and test:comparison | Non-root isolation and cleanup after errors and timeouts, eight comparison tests passed |
| Removal experiments | node benchmark/run.mjs trials | Five scenarios, eleven pairs |
| Explorer and reports | test:viewer, test:week18, test:week20 | Offline graph, filters, mobile, keyboard, three outcomes and patch diff passed |
| Exports and PostgreSQL | test:week21 | Four PDFs read offline and checked against JSON, deletion and retention passed |
| VS Code | test:week22 | Fresh profile installation, Restricted Mode, hover, graph, preview and stale warning passed |
| Explanations and dashboard | test:week23 and test:dashboard | No-model fallback, unsupported claims, local scanning and navigation passed |
| CLI package | npm run release:cli | Empty-cache offline install, package SHA-512 and ten bundled license files verified |
| Recovery | npm run test:week24 | Staged viewer hash, ten graph nodes and six direct rows checked |

## Reproduce the evidence

Build the checkout first and prepare the isolated runner as described in the [setup guide](setup.md). Run one sandbox suite at a time. The benchmark reads the exact sources installed from the root and viewer lockfiles. The media script uses Chrome, local Windows speech synthesis and FFmpeg with H.264 and AAC.

    npm.cmd run benchmark:week24
    node benchmark/run.mjs trials | Out-File -Encoding utf8 evidence/week24/trials.json
    npm.cmd run portfolio:media
    npm.cmd run release:cli
    npm.cmd run test:week24

The final command uses Git's file list in a development checkout. For a downloaded archive use the verification commands in the setup guide. The private CLI package and dashboard build are included in the archive, outside the Git source snapshot.

## Release boundaries

The [license inventory](licenses.json) reflects 707 lockfile entries across the four projects, including repeated packages and platform variants. The [CLI record](package.json) lists the ten bundled packages. The [checksum manifest](SHA256SUMS.txt) covers the release artifacts. File-pattern checks flag common credentials, private keys, database URLs and Windows user paths. They are not a comprehensive secret audit.

External URLs were checked for syntax only. Live GitHub, OSV and model requests were outside this local rehearsal. The project has no selected distribution license. No external publication, production rollback, database downgrade or independent peer reproduction is claimed. A stable release remains pending those relevant decisions and review.
