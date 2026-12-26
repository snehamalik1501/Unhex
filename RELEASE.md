# Unhex 2.0.0-rc.1

Use the [current setup and rollback guide](evidence/week24/setup.md), [architecture diagram](evidence/week24/architecture.svg), [test matrix and benchmark](evidence/week24/README.md) and [peer review sheet](evidence/week24/peer-check.md). This build is a local release candidate. No packages have been published.

## Archived Week 12 rehearsal · 1.0.0-rc.1

The instructions below describe the earlier Week 12 artifacts.

## Architecture

```mermaid
flowchart TD
    T[TypeScript project] --> S[ts-morph scanner]
    S --> G[Reverse import graph and cycles]
    T --> L[npm lockfile reachability]
    S --> P[Plan in-memory uniq replacement]
    F[Trusted storefront snapshot] --> B[Isolated baseline]
    F --> C[Isolated removal candidate]
    P -->|optional edit| C
    B --> V[Compare builds, module loads and named tests]
    C --> V
    V --> R[Repeat and classify]
    G --> J[CLI and JSON reports]
    L --> J
    R --> J
    J --> U[Offline React Flow viewer]
```

## Install the private tarball

Use Windows x64, Node 24.18.0, npm 11.16.0 and a non-root Ubuntu WSL2 account with Python 3.10, Bubblewrap, prlimit and unprivileged namespaces. Run in PowerShell from the release folder. Initial setup needs network access.

    $archive = (Resolve-Path .\unhex-1.0.0-rc.1.tgz).Path
    New-Item -ItemType Directory trial
    Set-Location trial
    npm.cmd install --ignore-scripts --no-audit --no-fund $archive
    Set-Location node_modules\unhex
    npm.cmd ci --prefix storefront --ignore-scripts --no-audit --no-fund
    npm.cmd run prepare:linux
    node dist/cli.js simulate storefront is-number
    node dist/cli.js simulate storefront lodash
    node dist/cli.js patch storefront

Use the Git checkout for development scripts and the Git-based baseline. Run each command from the indicated directory.

## Test matrix

| Check | Expected evidence |
|---|---|
| Clean install, TypeScript and Vitest | Development tests pass |
| Comparison and sandbox | Timeout cleanup, skipped tests and inconsistent runs handled |
| Remove is-number | Three passes and the existing delivery failure |
| Remove lodash | Cart load fails and tests are blocked |
| Replace uniq and remove lodash | Original test outcomes, package absent, empty second pass |
| Viewer | Open three JSON files, reject malformed JSON and render markup as text |
| Recovery | Restore retained HTML and repeat viewer smoke checks |

Each removal runs two clean pairs. An inconclusive result cannot establish safe removal. The [benchmark method](benchmark/README.md) covers 14 fixtures, three pinned repositories and five removal scenarios. Import assignments can be missed. Scripts need manual review. Only single npm TypeScript projects are supported. Execution is limited to the trusted storefront. The replacement covers verified dense string arrays at visible callers. External callers and custom iterators require review.

## Static hosting and rollback

Serve only Unhex.html as text/html with UTF-8 over HTTPS, or open it offline. Disable directory listing and keep a versioned copy before switching. No server functions or uploads are required. Keep the CLI package, reports and logs private.

To restore the retained baseline locally, run these commands from the release folder.

    New-Item -ItemType Directory -Force stage
    Copy-Item .\rollback\Unhex.html .\stage\index.html -Force
    Get-FileHash .\stage\index.html -Algorithm SHA256

Compare with SHA256SUMS.txt. Open the restored page, trace checkout.ts to lodash and load the samples. For CLI recovery, reinstall the retained tarball in a new directory and repeat the three checks before switching. Keep the previous installation until verification succeeds.
