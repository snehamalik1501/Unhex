# Week 15 · Public GitHub scans

The Chrome dashboard test loaded each repository through the local API, checked the resolved revision, compared the direct imports under src/ against Week 13 labels, downloaded the JSON and reopened it to check the first source link.

| Repository | Requested revision | Matched sites | First source link |
|---|---|---:|---|
| actions/cache | v4.2.3 | 7/7 | [restoreImpl.ts](https://github.com/actions/cache/blob/5a3ec84eff668545956fd18022155c47e93e2684/src/restoreImpl.ts#L1) |
| actions/checkout | 11bd71901bbe5b1630ceea73d27597364c9af683 | 26/26 | [git-auth-helper.ts](https://github.com/actions/checkout/blob/11bd71901bbe5b1630ceea73d27597364c9af683/src/git-auth-helper.ts#L2) |
| actions/setup-node | 49933ea5288caeca8642d1e84afbd3f7d6820020 | 25/25 | [authutil.ts](https://github.com/actions/setup-node/blob/49933ea5288caeca8642d1e84afbd3f7d6820020/src/authutil.ts#L4) |

All 58 reference sites matched. This sample covers three related projects. No downloaded project dependencies were installed or scripts executed. The dashboard rejected an invalid host. Unit tests used simulated responses for HTTP 403/429, branch resolution and oversized downloads. Unsafe paths and unsupported layouts were tested with controlled inputs.

Run npm.cmd test, npm.cmd run test:github, npm.cmd run test:dashboard and npm.cmd run test:viewer after building the CLI and viewer. The live GitHub test requires internet access and Chrome.
