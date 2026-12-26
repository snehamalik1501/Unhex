# Week 13 · Local scan results

| Dataset | Week 11 correct | Week 13 correct | Before recall | After recall |
|---|---:|---:|---:|---:|
| 14 controlled fixtures | 10/11 | 11/11 | 90.91% | 100% |
| 3 pinned projects | 58/58 | 58/58 | 100% | 100% |
| Combined | 68/69 | 69/69 | 98.55% | 100% |

Precision was 100% in both runs. These are fixed regression cases, including the known miss, so the result does not predict accuracy on unfamiliar repositories. All 17 file-tree fingerprints matched before and after analysis. No external project code ran.

The previously missed TypeScript import assignment now yields legacy-lib. The script-only case maps tsc to typescript and removes it from unused candidates. The [original labels](../../benchmark/labels.json) and [previous observations](../week11/imports.json) are unchanged.

Run the following from the project root to verify saved results or reproduce the scan with network access. PowerShell 5.1 users should use UTF-8 when redirecting JSON for Node.

    node benchmark/compare-labels.mjs
    npm.cmd run --silent benchmark -- static | Out-File -Encoding utf8 week13-repeat.json
    node benchmark/compare-labels.mjs week13-repeat.json

[Full observations](imports.json) · [Metric comparison](comparison.json) · [Storefront example](storefront.json)
