# Week 20 storefront evidence

[Saved results](storefront.json) come from two clean baseline and candidate pairs for each change. All three used the same storefront snapshot. Each result confirmed cleanup and an unchanged original. The baseline already failed the legacy delivery estimate test.

| Change | Predicted import paths | Load | Tests | New failures |
| --- | --- | --- | --- | --- |
| Remove lodash | 1 direct, 2 indirect | Failed in dist/cart.js | Blocked | Missing lodash |
| Remove is-number | None found | Passed | Existing failure repeated | None |
| Replace lodash.uniq with Set and remove lodash | Same three original paths | Passed | Existing failure repeated | None |

The patch includes the cart, manifest and lockfile. A second transformation made no further edits. Blocked tests leave the prior failure unconfirmed in that candidate.

## Reading coverage

The demo counts six unique direct declarations including four development dependencies. Each coverage bar shows the count evaluated out of those six. The four measures overlap and have no combined score.

| Indicator | Result | Coverage | Interpretation |
| --- | --- | --- | --- |
| Loaded at startup | 1 / 6 | 6 / 6 | The Node load hook observed lodash while loading the baseline checkout entry point. This excludes test and build processes and does not exercise lazy paths. |
| Unused candidates | 1 / 2 | 2 / 6 | The static scanner checks runtime dependencies for references and script use. It flagged is-number. |
| Advisory-affected | 0 / 1 | 1 / 6 | The saved Week 16 exercise checks lodash 4.18.1 against GHSA-29mw-wpgm-hmr9 only. Other advisories and packages remain unchecked. |
| Unverified removals | 4 / 6 | 2 / 6 | Both runtime removals produced repeatable verdicts, including the failed removal. None of the four development dependencies had a conclusive removal trial. |

Only the bundled comparison combines multiple experiments. One live or imported result covers its own target. Patch trials are separate from removal-only trials. An em dash means there is no applicable measurement. Static reports have no startup trace. Optional advisory lookups count matching direct names and locked versions with completed checks, including partial batches. Legacy reports without an inventory omit the summary.

Run `npm.cmd run test:week20` to check the local dashboard and offline viewer against these samples. The tests also cover zero declarations, incomplete observations, mismatched snapshots, partial advisory data, unverified patches, imported text and a 360-pixel viewport.
