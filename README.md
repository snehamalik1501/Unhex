# Unhex 2.0.0-rc.1

Inspect npm usage, trace import paths and test dependency removal in disposable storefront copies.

[Local portfolio](Portfolio.html) · [90-second walkthrough](evidence/week24/walkthrough.mp4) · [Setup and rollback](evidence/week24/setup.md) · [Benchmark and test matrix](evidence/week24/README.md) · [Credits](REFERENCES.md)

The Week 24 candidate stays private pending independent reproduction and a licensing decision. Start with the [offline explorer](evidence/week18/rollback.html) to review the sample without installing anything.

## Run from PyCharm

Open this Git checkout and use the PowerShell terminal (Alt+F12). Run these setup commands once on a fresh checkout.

    npm.cmd ci --ignore-scripts
    npm.cmd ci --prefix storefront --ignore-scripts
    npm.cmd ci --prefix meter --ignore-scripts
    npm.cmd ci --prefix viewer --ignore-scripts
    npm.cmd run build
    npm.cmd run prepare:linux

The last command downloads the pinned Linux runtime and prepares an offline package cache. The demo takes several minutes. It runs the unused, used and patched scenarios twice, with a fresh baseline and candidate each time, and exits unsuccessfully if the expected outcomes or original files change.

    npm.cmd run --silent demo

    npm.cmd run viewer

Open viewer/dist/Unhex.html. The three expected outcomes are unchanged, module load failure and unchanged after replacement. See RELEASE.md for the detailed checks.

## Commands

    node dist/cli.js --help
    node dist/cli.js scan storefront
    node dist/cli.js impact storefront lodash
    node dist/cli.js simulate storefront is-number
    node dist/cli.js simulate storefront lodash --json

Append --json to scan, impact or simulate for machine-readable output. The npm shortcuts also work, for example npm.cmd run --silent impact -- lodash --json. The baseline command always prints JSON. Exit 0 means the command produced a report. Inspect comparison.verdict for the removal outcome. Usage and execution errors exit 2. A baseline mismatch exits 1.

The unused package should produce no new failures. The existing legacy delivery estimate failure stays visible. Without lodash the emitted cart module fails to load and the candidate tests are blocked. A blocked suite provides no test verdict.

## Supported environment

Local Git checkout on Windows x64 build 26300, Node 24.18.0, npm 11.16.0. Simulation uses the Ubuntu WSL2 distribution named Ubuntu, tested on Ubuntu 22.04.5 x86_64 with Python 3.10.12, Bubblewrap 0.6.1, prlimit and unprivileged namespaces. Use a non-root account. Python runs inside Ubuntu. The CLI uses the local build in dist. Nothing is published to npm.

Scan and impact read a single npm TypeScript project with package.json, package-lock.json and tsconfig.json. Impact requires npm lockfile v2 or v3. No workspaces or alternative package managers. Only use trusted projects. Simulation is limited to the supplied storefront and meter profiles and their two approved packages. Review unresolved imports and scripts before acting on a report.

## Development notes

Build the CLI, run its checks, then verify the storefront.

    npm.cmd run build
    npm.cmd test
    npm.cmd run baseline

The Week 1 baseline run configuration combines build and baseline when the Shell Script plugin is available. The terminal commands work independently of the plugin.

The CLI builds the storefront and compares all four Vitest names and statuses with storefront/expected.json. The raw storefront test command exits 1 because the legacy delivery estimate deliberately fails. The verifier exits 0 when that exact baseline matches. A missing test or a changed outcome invalidates it.

The checkout calls cartItems, which uses lodash.uniq. The account module is independent. is-number is the unused dependency. The planned removal outcomes in expected.json are predictions for later weeks.

Use only trusted local fixtures. The scan module checks project layout, graph defines the future import graph type, sandbox runs local commands and report compares results. No isolation, dependency analysis or removal is implemented in Week 1.

## Week 2 · Find package usage

From the PyCharm terminal at the project root, run:

    npm.cmd run build
    npm.cmd run --silent scan

For another single npm project use `node dist/cli.js scan <directory>`. The scanner reads the TypeScript project without executing its scripts. It records import bindings, references, re-exports and literal loads. Lines are one-based. Package subpaths retain their full specifier. Review computed loads, npm scripts and root JS/TS configuration strings manually. The unused list covers direct runtime dependencies without observed source usage. It cannot prove removal is safe.

### Storefront comparison

Two scans produced identical JSON. See evidence/scan.json and evidence/knip.json. Both tools identified only is-number. The lodash default import in src/cart.ts line 1 supplies uniq in cartItems on line 4. No disagreements were found.

To repeat the independent dependency check from the project root:

    cd storefront
    ../node_modules/.bin/knip.cmd --include dependencies --reporter json
    cd ..

Knip exits 1 when reporting the expected unused dependency.

## Week 3 · Explain possible impact

In the PyCharm terminal at the project root, run:

    npm.cmd run build
    npm.cmd run --silent impact -- lodash
    npm.cmd run --silent impact -- is-number
    npm.cmd run --silent compare
    npm.cmd test

For another npm project use `node dist/cli.js impact <directory> <package>`. Use the root package name for subpath imports.

The source graph points from importer to dependency. Breadth-first search follows the reverse index to find one shortest path per affected file. Tarjan groups cyclic files across the project, including self-imports. Check unresolved imports before interpreting an empty result.

The storefront checkout reaches lodash through cart. The test file reaches it through checkout. Account has no path to lodash. No source path reaches is-number. The dependency-cruiser comparison found the same three local edges with no unresolved imports. See evidence/impact.json, evidence/unused-impact.json and evidence/edges.json.

Lockfile analysis separately models deleting one direct edge in an npm v2/v3 package map. It follows installed paths, including root development dependencies and present peer and optional dependencies. Retained entries still have a path from the root. Unreachable entries are predictions under the current layout. A fresh npm install can resolve a different tree. No packages are removed by this command.

## Week 4 · Run the removal experiment

From the PyCharm terminal at the project root on Windows, use Ubuntu WSL with Python 3, Bubblewrap and prlimit. Run the first command once or after lockfile changes. It downloads integrity-checked Linux Node 24.18.0 and npm 11.16.0 and warms a dedicated cache under ~/.cache/unhex with lifecycle scripts disabled. No system Node installation changes.

    npm.cmd run prepare:linux
    npm.cmd run build
    npm.cmd run --silent simulate -- is-number
    npm.cmd run --silent simulate -- lodash
    npm.cmd run test:sandbox

Each experiment copies the same reviewed source bytes into two temporary Linux directories. The candidate updates its own manifest and lock with npm uninstall --package-lock-only. Both sides run offline npm ci, require.resolve, TypeScript compilation, loading the profile's emitted entry point and then Vitest if loading succeeded.

Each job runs without root privileges in Bubblewrap with a private network, a cleared environment, no host project or user home mounted, and separate cache copies. Limits include 120 seconds per command, 90 CPU seconds per process, a 768 MiB V8 heap limit, 1024 descriptors and 256 MiB per file. These controls are for trusted fixtures only. The sandbox test writes to disposable sources and lockfiles, then forces an error and a timeout and verifies cleanup.

See evidence/removal-unused.json, evidence/removal-lodash.json and evidence/sandbox-checks.json. The build includes loading dist/checkout.js because the remaining lodash type declarations allow compilation. Loading fails at the cart import without lodash. The original storefront is unchanged.

## Week 5 · Separate new failures from old ones

Run either experiment from the PyCharm terminal. The comparison is included in the terminal report and JSON.

    npm.cmd run --silent simulate -- is-number
    npm.cmd run --silent simulate -- lodash
    npm.cmd run test:comparison

Each command simulating a removal runs two fresh baseline/candidate pairs. If observations disagree, a third pair runs and the verdict stays inconclusive. Check attempts, consistent and comparison.limitations before relying on a verdict. The top-level baseline and candidate describe the first pair.

The comparison identifies tests by relative file and full Vitest name. It compares normalized TypeScript diagnostics and module-load errors separately. preExistingFailures lists baseline failures. repeatedFailures contains failures seen again after removal. newFailures excludes the baseline. A blocked test has no observed outcome.

The checks object separates install, compile, load and tests. A failure can block later checks. A missing, skipped or incomplete test suite is unavailable. Install errors, timeouts and continued package resolution make the verdict inconclusive. A confirmed compiler or load failure is still reported when it blocks downstream tests.

The trusted storefront uses a deliberately failing legacy delivery test. Its failure is expected in both is-number runs. Removing lodash prevents checkout from loading, so the candidate suite cannot run. See evidence/week5-unused.json and evidence/week5-lodash.json.

## Week 7 · Preview a lodash.uniq replacement

Run from the checkout after building. This command is read-only.

    npm.cmd run --silent suggest
    npm.cmd run --silent suggest -- --json
    node dist/cli.js suggest storefront

The scanner resolves the imported symbol against lodash declarations and checks for an available native Set. It accepts explicit strings in dense array literals, including empty arrays, and follows simple, unmodified string-array parameters to visible direct callers. JavaScript Set keeps the first occurrence in insertion order.

In the storefront, checkout forwards its input to cartItems. The visible callers supply dense literals. The preview at src/cart.ts line 4 is [...new Set(ids)]. External callers of exported functions are outside this analysis. Verify their input contract before applying a change.

Sparse arrays, unknown inputs, unsupported calls, shadowed Set and mixed lodash uses produce skip reasons. The scanner is intentionally conservative and may skip valid code, including arrays stored in variables. See evidence/week7-suggestions.json. Week 7 does not edit the storefront or remove the dependency.

## Week 8 · Generate and verify a patch

Run in the project root after the Week 6 setup.

    npm.cmd run build
    npm.cmd run --silent patch
    npm.cmd run --silent patch -- --json

The patch command operates only on the trusted storefront. It rewrites supported cart calls in memory using ts-morph and checks for remaining references before removing the import. Mixed usage stops the operation. A second pass must leave the source identical.

The runner sends the proposed source to two fresh isolated candidate copies. Each is paired with an unchanged baseline. npm removes the direct runtime dependency and updates the lockfile inside each candidate. The command compares the diffs and outcomes from both runs. The existing @types/lodash development dependency stays in place. The output includes the source, manifest and lockfile changes for review. Nothing is applied to the checkout.

Exit 0 means verified, 1 means the experiment did not verify the patch, and 2 means a command error. In the JSON report, secondPassDiff is empty on success. The deliberate legacy delivery estimate failure must still be present.

Review evidence/week8.patch and evidence/week8.json. Check applicability without applying changes with the following command.

    git apply --check evidence/week8.patch

## Week 9 · Offline report viewer

Open viewer/dist/Unhex.html in a desktop browser. The single file includes React, React Flow and two storefront examples. Reviewers need no server, npm installation or access to project code. The demo combines the saved scan, impact and Week 5 experiment records.

Select a package, click a file to trace its import path, or switch to Table. Select a source line to inspect the symbol and enclosing function. Compare direct and indirect impact with baseline and candidate outcomes. Open JSON report reads one local file at a time and replaces the demo. Restore demo returns to the examples.

Use evidence/week9-simulation.json for a complete saved report. Scan, impact, simulation and patch reports are supported up to 5 MB in UTF-8 or BOM-marked UTF-16LE. Older reports may lack source lines, graph paths or experiment results. Missing information is shown as unavailable. No source files are opened or executed.

To rebuild and test from the repository root, use the following commands. The browser test uses Chrome on Windows. Set CHROME_PATH if installed elsewhere.

    npm.cmd ci --prefix viewer
    npm.cmd run viewer
    npm.cmd run test:viewer

To create a fresh report after compiling the CLI, run this command in PowerShell.

    node dist/cli.js simulate storefront lodash --json > report.json

## Week 10 · Measure the storefront migration

From the project root in PyCharm, use the Week 9 viewer dependencies for the pinned esbuild binary. Run npm.cmd ci and npm.cmd ci --prefix viewer first on a fresh checkout.

    npm.cmd run build
    npm.cmd run --silent measure
    npm.cmd run --silent measure -- --json

The runner takes the tracked storefront at HEAD and applies evidence/week8.patch only to a temporary second copy. It requires a clean storefront and patch. Both copies use npm ci with development tools available for scanning. The package count uses npm ls --all --omit=dev --parseable and counts unique installed runtime paths excluding the root.

The fixture has no production page, so the browser bundle exports both checkout and account from one identical entry. Each build uses esbuild 0.25.12 with ES2022, ESM, minification, production mode, tree shaking, no source maps and no legal comments in the measured output. The runner checks two builds per version for byte equality, exercises account and four cart cases, and gzips the entire JavaScript output once at level 9. No package size estimates are added together.

| Measurement | Original | Week 8 migration | Before minus after |
|---|---:|---:|---:|
| Minified JavaScript (bytes) | 73,483 | 139 | 73,344 |
| Gzip (bytes) | 26,607 | 123 | 26,484 |
| Runtime package instances | 2 | 1 | 1 |
| Median CLI scan (ms) | 2,439 | 2,316 | 123 |

See evidence/week10.json for raw observations, hashes and versions. Each side gets one warm-up followed by three fresh Node processes in alternating order. Timing includes CLI startup and JSON output, excluding install, build and removal. The ranges overlap, so the measured difference is not evidence of a consistent speedup. The small fixture imported the full lodash default export. These results do not estimate savings in other apps.

A failed measurement exits nonzero, lists the failing phase and leaves unavailable metrics null in JSON. The terminal renders those fields as unavailable. The actual storefront stays unchanged.

## Week 11 · Benchmark

See the [benchmark report](benchmark/README.md) for the pinned revisions, direct-import metrics, missed syntax, five removal outcomes and raw evidence. To verify the saved results without downloading or executing any examples, run:

    npm.cmd run --silent benchmark -- saved

## Week 13 · Scan a local npm project

In the PyCharm terminal, run npm.cmd run build once after updating. Use the Week 13 local scan configuration or run the following command to choose a folder on Windows.

    npm.cmd run --silent pick

For a direct path or JSON output, run one of these commands. Replace the example path with your project folder.

    node dist/cli.js scan "C:\Projects\my-app"
    node dist/cli.js scan --pick --json > local-report.json
    node dist/cli.js impact "C:\Projects\my-app" legacy-lib

The selected folder must contain package.json, npm package-lock.json v2 or v3 and a valid tsconfig.json. Workspaces, project references and competing lockfiles are unsupported. The scanner does not install dependencies, execute npm scripts or edit the selected project. Save redirected output outside the scanned folder. Review script text before sharing reports. Simulation supports the bundled storefront and meter apps. Patching remains limited to storefront.

The scanner recognizes external import assignments such as import lib = require('legacy-lib') and ignores internal namespace aliases. Script-only review uses package names, lockfile bin metadata and a tsc fallback. It is a token heuristic. Shell expansion and custom wrappers can still hide use. Review these entries before considering removal.

See [Week 13 results](evidence/week13/README.md). The older Week 11 reports and tagged release remain historical snapshots.

## Week 14 · Local dashboard and API

Use the Git checkout. On a fresh installation run npm.cmd ci and npm.cmd ci --prefix viewer, then npm.cmd run build and npm.cmd run viewer. Use the PyCharm Week 14 dashboard configuration or start from the project root.

    npm.cmd run dashboard

Visit http://127.0.0.1:4317 and select Scan project. The default approved projects are storefront and meter. Select a package tab and click Analyze impact. Save JSON downloads the current report. Open JSON report also works offline. Review script text before sharing a file.

Stop with Ctrl+C before changing approved projects. Use the Windows picker or pass one or more trusted paths.

    npm.cmd run dashboard -- --pick
    npm.cmd run dashboard -- storefront "C:\Projects\my-app"

GET /api/projects lists approved folders. POST /api/scan accepts {"project":"0"}. POST /api/impact also requires a target package name. GET /api/jobs/:id returns status. DELETE /api/jobs/:id cancels the process. GET /api/reports/:id returns completed CLI JSON.

The UI sends the local session value in X-Local-Session. Only same-origin loopback clients are supported. The API accepts approved IDs, never arbitrary request paths. Approval for static analysis does not grant execution permission. Select trusted projects and TypeScript configurations only.

One analysis runs at a time. Static analysis is limited to 120 seconds and 5 MB output. See Week 19 for simulation limits. The latest 20 jobs are in memory until restart. Run npm.cmd run test:dashboard and npm.cmd run test:viewer for live and offline Chrome checks.

## Week 15 · Scan a public GitHub repository

In the project root, run npm.cmd ci and npm.cmd ci --prefix viewer after a fresh checkout. Then run these commands in PyCharm.

    npm.cmd run build
    npm.cmd run viewer
    npm.cmd run dashboard

Open http://127.0.0.1:4317 and choose **Public GitHub**. Paste https://github.com/actions/cache and enter v4.2.3 to try a pinned example. A blank revision selects HEAD. Branches and tags use the public GitHub commits API. A full 40-character commit ID can go directly to the archive service. GitHub may rate-limit anonymous requests.

Select a package to view import sites and references. Each location links to the exact commit and line. Save JSON preserves those links when reopened offline. Opening a GitHub link requires network access. No package installation, scripts, removal simulations or edits run on downloaded projects.

POST /api/github uses the existing local session and job endpoints. Its JSON body contains url and optional ref. Only HTTPS github.com repository roots are accepted. Each background process uses a private virtual filesystem and a 640 MiB JavaScript heap limit. Each fetch has a 45-second timeout within the 120-second job limit. Limits are 20 MiB downloaded ZIP, 100 MiB expanded, 12,000 entries, 8 MiB per selected file and 500 characters per path. Symlinks, competing lockfiles, workspaces and projects requiring inherited or referenced tsconfigs are rejected. Use a root package.json, npm v2/v3 package-lock.json and standalone tsconfig.json. This is static analysis without installed dependencies. Missing types and computed imports can limit accuracy.

Run npm.cmd run test:github to compare three pinned dashboard scans to the original source labels. npm.cmd test covers URL, archive, path, layout and mocked GitHub failures.

## Week 16 · Advisory checks and measured savings

After updating dependencies in both folders, run these commands from the project root in PyCharm.

    npm.cmd ci
    npm.cmd ci --prefix viewer
    npm.cmd run build
    npm.cmd run viewer
    npm.cmd run dashboard

Open http://127.0.0.1:4317 and select **Check advisories on the next scan** before scanning a local project or public GitHub repository. This option resets after submission. By default scans make no advisory requests. The local API accepts an optional boolean `advisories` on POST /api/scan and POST /api/github.

The lookup sends unique npm names and exact versions from package-lock.json, including nested and development dependencies, to [OSV](https://google.github.io/osv.dev/post-v1-querybatch/). Check that sharing package names is appropriate for your project. The request excludes source, paths and registry credentials. Matching IDs are used to retrieve [advisory details](https://google.github.io/osv.dev/get-v1-vulns/) for the same npm package. Published fixes apply to individual advisories. Review all matching records before choosing an upgrade.

The report shows the lookup age and each advisory's last modification date. **Save JSON** retains this snapshot. Reopening it offline displays the saved results without contacting OSV. A new failed lookup shows **Unavailable**. Unsupported sources, links and missing or invalid versions appear separately. An empty match list only describes the versions OSV checked. The lookup allows 20 seconds, up to 2,000 unique versions, 80 detailed records and 500 matches. An incomplete lookup is marked partial or unavailable.

**Restore demo** displays the measured storefront change from [Week 10](evidence/week10.json). Use **Open JSON report** to view another report from `npm.cmd run --silent measure -- --json`. Recharts displays raw and gzip bytes, runtime package count and median scan time on separate scales. Each difference must equal before minus after. Unverified runs have no charts. Static scans have no bundle measurements and the viewer never sums overlapping package estimates.

Run `npm.cmd test` for deterministic cases and `npm.cmd run test:week16` for the live OSV and offline Chrome checks. See [Week 16 results](evidence/week16/README.md).

## Week 17 · Scan history and pull request checks

The PyCharm configuration **Week 17 scan history** starts the local dashboard. After a fresh checkout, install the root and viewer dependencies as in Week 16. The equivalent setup in PowerShell is

    npm.cmd run history:setup
    npm.cmd run build
    npm.cmd run viewer
    npm.cmd run dashboard

The setup script uses the installed PostgreSQL 18 tools. Set `UNHEX_PG_BIN` to the bin directory for a different installation. It creates a dedicated cluster on 127.0.0.1 port 55437, generates local credentials and applies the Prisma migration. Data and credentials are kept outside the repository in `%LOCALAPPDATA%\Unhex\history-v1`. Keep that directory private. Stop the dashboard with Ctrl+C and use `npm.cmd run history:stop` to stop only this cluster. Running `npm.cmd run dashboard` starts it again. Without the setup step, the dashboard still supports scans with in-memory reports.

### Compare two scans

Local and GitHub scans save automatically. Impact jobs and opened files stay out of history. Reports can include script text, file names and advisory information. The newest 100 accessible runs appear in **Scan history**. A local folder must be approved at startup to reopen its reports. GitHub reports are accessible across sessions on this local dashboard.

Choose **Selected scan** and a **Baseline scan** for the same project, then **Compare scans**. The dashboard suggests the previous scan of the project when available. Read across the table from baseline to selected, or use **Swap scans** to reverse the comparison. Each version cell shows the locked version above the declared range and dependency section. A dash means the package was absent. **Unresolved** means there was no exact root lock entry. You can open either saved report without reinstalling or fetching anything. Changes include direct runtime, development, optional and peer dependencies. Transitive-only updates are excluded.

Each row stores the report, direct dependency snapshot, timestamp, tool version and revision. For GitHub, the revision is the resolved commit. Local revisions use Git HEAD when available plus a fingerprint of the manifest, lock, usage and review records. That fingerprint describes the scan inputs and findings, not every byte in the working tree.

### Pull request checks

The [workflow](.github/workflows/dependency-review.yml) must be present on the trusted base before it can review incoming changes. It uses `pull_request_target` with only `contents: read`. It installs the trusted base lockfile with lifecycle scripts disabled and compiles the scanner before fetching the submitted Git objects. It verifies both SHAs and reads tracked files into memory using [git ls-tree](https://git-scm.com/docs/git-ls-tree) and [git cat-file](https://git-scm.com/docs/git-cat-file). The submitted revision is never checked out, installed, built or tested. The only token passed into a shell step is for fetching the PR ref. The scanner uses no token, cache, database or repository secrets.

The job produces a Markdown summary and a seven-day JSON artifact. It does not post comments or modify the PR. The scanner expects a single npm TypeScript project at the root. It rejects symlinks, submodules, trees with over 12,000 files, selected files over 8 MiB and more than 100 MiB of selected content. Reading raw Git objects keeps tracked files in scope even when `export-ignore` excludes them from archives.

Run `npm.cmd run test:week17` after setup and both builds. It uses a temporary two-commit fixture, Chrome and the local database, and cleans up its own test records. Run `npm.cmd run test:workflow` to rehearse the workflow shell steps against a temporary local Git remote using Git Bash. The rehearsal installs trusted base dependencies in a disposable checkout and may need npm registry access. It does not require a GitHub account. See the [acceptance results](evidence/week17/README.md).

## Week 18 · Read-only local demo

In PyCharm select **Week 18 offline demo** to build and open the standalone HTML. To use the saved version immediately, open [the offline copy](evidence/week18/rollback.html) in a browser. No service is needed. The dashboard also offers **Open read-only demo** at [127.0.0.1:4317/demo](http://127.0.0.1:4317/demo).

From a fresh checkout with Node.js installed, run these commands in the PyCharm terminal.

    npm.cmd ci
    npm.cmd ci --prefix viewer
    npm.cmd run build
    npm.cmd run viewer
    npm.cmd run dashboard

The demo bundles React, Tailwind CSS, React Flow, icons, fonts and reviewed report fields into `viewer/dist/Unhex-Demo.html`. It never imports local history or contacts an API. **Copy link** creates a loopback URL for this device. It records the sample, section, graph or table view, filter, selected package and cycle setting. It omits search text and private file paths. A copied link requires the local dashboard to be running.

Press **/** to search, **Escape** to clear the search and **Tab** followed by **Enter** to select a package. Switch to **Cycle fixture** to view a dependency loop or open **Savings** in Storefront for the verified measurements. Read [coverage, checks and rollback instructions](evidence/week18/README.md) before presenting the demo.

## Week 19 · Local removal simulator

In PyCharm, choose **Week 19 removal simulator**. If the project is already built, use `npm.cmd run dashboard` in the project root instead. Open [the local dashboard](http://127.0.0.1:4317/), select **Local project**, choose **storefront** or **meter** and select a target in **Offline simulation**. Click **Simulate Removal**. The results compare install, compilation, loading and tests, separate existing failures from new ones and show the original snapshot hash and cleanup status. Use **Save JSON** to retain the result. Simulations are not added to scan history.

| Reviewed project | Used dependency | Unused candidate |
|---|---|---|
| Storefront checkout | lodash | is-number |
| Meter readings | is-number | lodash |

Run the same experiments in the terminal with these examples.

    npm.cmd run simulate -- lodash
    npm.cmd run simulate:meter -- lodash
    node dist/cli.js simulate meter is-number --json

The existing Ubuntu WSL setup requires a non-root account, Bubblewrap, prlimit and the prepared Linux tools and npm cache. A fresh machine needs the earlier setup step `npm.cmd run prepare:linux` with network access. It prepares the pinned tools and cache for both fixtures. Simulations use offline npm with lifecycle scripts disabled. If the cache is missing, the simulator does not fall back to online installation.

### Execution policy

The [profiles](scripts/profiles.json) list the approved project IDs, package names, reviewed checksums, commands and expected test suites. Only those exact bundled directories are eligible. The Python runner verifies the copied inputs against the reviewed SHA-256 digest after normalizing CRLF and verifies the original bytes again after each pair. Changes to reviewed inputs require another review. Project scripts and request parameters cannot supply simulation commands.

The dashboard accepts `POST /api/simulate` with just a local project ID from `GET /api/projects` and a package from its `simulationTargets` list. For example, the default storefront accepts `{"project":"0","target":"lodash"}`. The session and same-origin checks also apply to this endpoint. GitHub scans, the standalone viewer and the Week 18 demo do not enable execution. Adding a folder to the dashboard for scanning does not add a trusted profile.

Each pair uses separate Linux worktrees and cache copies. The non-root sandbox isolates the network and filesystem, clears the environment and limits CPU time, open files, file size and Node heap. Each command has a 120-second wall limit and the runner has a 15-minute deadline. Cancellation during the sandbox phase requests shutdown and waits for the runner to exit. Two clean pairs run normally. A disagreement triggers a third pair and an inconclusive verdict. Review scripts and configuration even after a result of no new failures.

### Verify

    npm.cmd run test:profiles
    npm.cmd run test:week19
    npm.cmd run test:sandbox
    npm.cmd run test:comparison

Run the profile matrix and browser checks separately so the cancellation test can observe its own temporary directories. See [the Week 19 results](evidence/week19/README.md).

## Week 20 · Project health and fix comparison

In PyCharm, run **Week 20 project health** and open [the local dashboard](http://127.0.0.1:4317/). Scroll to **Storefront demo**. Choose **lodash** to see why removal breaks startup, then **Compare verified fix** to compare the baseline, removal and patch. Expand **Other changed files** for the manifest and lockfile. Select **is-number** to inspect a removal with no new failures. **Restore demo** returns from a scan or imported report.

The [offline viewer](viewer/dist/Unhex.html) contains the same comparison. A live storefront lodash simulation links to the saved fix only for the matching snapshot. This opens the demo and leaves the original source untouched. Imported reports describe their own evidence. They cannot run a patch.

See [how coverage is calculated](evidence/week20/README.md). To repeat the experiments on the prepared offline runner and rebuild the comparison, stop the dashboard and run these commands from the project root.

    npm.cmd run build
    npm.cmd run evidence:week20
    npm.cmd --prefix viewer run build
    npm.cmd run test:week20
    npm.cmd run dashboard

To check the saved cases without repeating the sandbox runs, use only the viewer build and Week 20 test after compiling the project.

## Week 21 · Report exports and history

Run **Week 21 reports and history** in PyCharm. It starts the local PostgreSQL instance, applies pending migrations, builds the viewer and starts [the dashboard](http://127.0.0.1:4317/). Stop any previous dashboard using port 4317 before launching it.

### Download a report

Choose a storefront example, run an analysis or open a JSON file. For a saved scan, expand **Scan history**, choose a scan and click **Open selected**. Export buttons apply to the displayed report. Changing the history dropdown alone leaves the current report open.

- **Export PDF** renders an A4 report using local Chrome with networking disabled. Set `CHROME_PATH` if Chrome is installed elsewhere. **Print to PDF** opens the browser print dialog and also works in the standalone offline viewer.
- **Export JSON** downloads the report for reopening. The button reads **Save JSON** after a new analysis. A scan exports all packages. Each removal or patch example exports its own case.
- The PDF shows the revision or snapshot when available, records missing evidence and links to OSV entries only when the source contains findings. Opening an external link requires a network connection. Exporting does not perform lookups. The separate demo measurements and unrelated simulations are excluded.

View the [example PDF](output/pdf/Unhex-lodash.pdf) and [matching JSON](output/pdf/Unhex-lodash.json).

### Manage saved scans

**Delete selected** asks for confirmation before permanently deleting one scan. **Report retention** applies to the selected project. **Keep all scans** is the default. A confirmed limit keeps the newest 5, 10, 25, 50 or 100 scans, removes older ones immediately and applies on future saves. Switching back to unlimited cannot restore deleted scans. The history menu displays up to 100 recent scans across approved projects.

History stores static scans. Deletion leaves downloaded files and the currently displayed copy alone. Export anything you need before confirming. See the [Week 21 verification notes](evidence/week21/README.md).

## Week 22 · VS Code extension

In PyCharm select **Week 22 VS Code extension** and click Run. This builds the CLI, writes a storefront editor report, packages the local [VSIX](output/vscode/unhex-0.1.0.vsix) and opens the example in a separate VS Code profile. Your usual VS Code profile stays unchanged. The dashboard and PostgreSQL can stay closed.

### Try the storefront

1. Review VS Code's workspace trust prompt. The extension is disabled in Restricted Mode. Use a trusted local copy for this demo.
2. Open **Explorer → Unhex · Packages**. Expand **lodash** to see one direct path and two indirect paths. Select any location to jump to the corresponding import or reference.
3. Hover over the quoted `lodash` in `src/cart.ts` on line 1. Follow the reference link to `uniq` on line 4.
4. With the cursor inside the quoted import, press **Ctrl+Shift+P** and run **Unhex: Open Dependency Graph**. Use **Unhex: Preview Fix** to inspect the read-only expression diff. Review remaining imports, package declarations and tests before considering a change.
5. After edits, save and regenerate the snapshot. For the example run `npm.cmd run editor:report` from the Unhex root. If necessary, run **Unhex: Reload Report**. Reload only reads the existing file.

### Use another local project

Run `node dist/cli.js editor "C:\path\to\project"` from the built Unhex root. Open that project folder in the dedicated profile. The extension reads a single local npm TypeScript project at a time. The normal scan and impact JSON formats remain separate. The editor report contains source locations and snippets, so keep it private.

The launcher uses Windows, Python 3 via `py` and local VS Code. Set `UNHEX_CODE_HOME` to the directory containing `Code.exe` for an alternate installation. To install manually in a profile you choose, use **Extensions: Install from VSIX**. See the [extension guide](extension/README.md) and [Week 22 checks](evidence/week22/README.md).

## Week 23 · Cited explanations

In PyCharm choose **Week 23 evidence explanations** and run it when port 4317 is free. Open [the local dashboard](http://127.0.0.1:4317/), choose **lodash** and expand **Review evidence**. Expand **Sources** on a claim to see its JSON pointers. For example, `#/candidate/checks/load` identifies the changed version's startup check. A lone `#` refers to the whole report when evidence is absent.

The recommendation comes from structured fields. The original verdict remains visible even if the evidence conflicts. Imported instructions and diagnostic prose cannot set the recommendation. PDF exports use the same rules. The standalone HTML viewer provides the rule-based explanation offline.

### Optional local summary

Select **Summarize with local AI** for a single request. This uses the already installed `qwen2.5vl:latest` in Ollama at `127.0.0.1:11434`. There is no automatic model download, external provider or automatic edit. The browser sends approved finding IDs to the dashboard. The model sees only those categories and fixed descriptions. It picks up to three findings and chooses a wording style for each. Unhex checks the response and attaches the original citations. Missing or unsupported responses leave the explanation intact. Changing the report clears the summary.

### CLI

    npm.cmd run explain
    npm.cmd run explain -- --ai
    node dist/cli.js explain output/pdf/Unhex-lodash.json --json
    node dist/cli.js explain evidence/scan.json lodash

Use a single JSON report under 5 MB. The optional package argument selects a package within a scan. Only `--ai` enables the model for a CLI invocation. [See the ten review cases and sample output](evidence/week23/README.md).

## Week 24 · Portfolio and release rehearsal

Open [Portfolio.html](Portfolio.html) from the extracted archive to watch the walkthrough and explore the data. For development, use **Week 24 portfolio** in PyCharm. The [test matrix](evidence/week24/README.md) links the raw counts, misses, screenshots and reproduction commands. Use `npm.cmd run release:cli` to build the private offline CLI and `npm.cmd run test:week24` to check the local artifacts. The CLI archive in output/release is separate from the dashboard checkout.
