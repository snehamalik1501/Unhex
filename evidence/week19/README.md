# Week 19 · Removal simulation results

The [offline matrix](matrix.json) records eight cases using the actual non-root Ubuntu Bubblewrap runner. The four ordinary removals ran twice each. Each controlled fault ran once per app, for twelve clean baseline and candidate pairs in total.

| Project | Used removal | Unused removal | Timed-out build | Offline install failure |
|---|---|---|---|---|
| storefront | lodash failed to load in cart.js | is-number caused no new failures | Inconclusive | Inconclusive |
| meter | is-number failed to load in reading.js | lodash caused no new failures | Inconclusive | Inconclusive |

The storefront baseline had the expected legacy delivery estimate failure. All four meter baseline tests passed. The used removals blocked downstream tests after a confirmed missing-module error. No original input hash changed. Every recorded temporary directory was removed.

The [matrix test](../../scripts/test_profiles.py) substitutes a sleep with a short deadline for the candidate build and directs the candidate install to an empty offline cache. It checks for the npm ENOTCACHED error. Fault controls are confined to tests. The test also checks that modified project content fails the reviewed hash check.

The [Playwright test](../../viewer/week19.test.mjs) verifies that unapproved folders, unsupported targets, arbitrary command fields, GitHub inputs and invalid sessions cannot trigger simulation. It cancels an active experiment, checks for cleanup, runs lodash removals on both projects, downloads JSON and reopens a saved result offline without execution controls.
