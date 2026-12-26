# Local setup and recovery

## Start with the offline demo

Extract the entire release ZIP. Open **Portfolio.html** in Chrome or Edge. Select **Explore the demo** to open the reviewed sample. **Open the offline report viewer** opens the three storefront cases. No sign-in, database, model or package installation is required. The release archive includes the viewer build. A fresh Git checkout needs the build below.

## Develop in PyCharm

Open the Unhex folder containing package.json. Use Windows x64 with Node 24.18.0 and npm 11.16.0. In the PyCharm PowerShell terminal, run the following once on a fresh checkout. Initial dependency installation requires either populated npm caches or access to the npm registry.

    npm.cmd ci --ignore-scripts
    npm.cmd ci --prefix viewer --ignore-scripts
    npm.cmd ci --prefix storefront --ignore-scripts
    npm.cmd ci --prefix meter --ignore-scripts
    npm.cmd run build
    npm.cmd run viewer
    npm.cmd run dashboard -- storefront meter

Use [the local dashboard](http://127.0.0.1:4317/) for scans and reports. Stop the service with Ctrl+C before starting another instance on the same port. The **Week 24 portfolio** PyCharm configuration rebuilds the CLI and viewer and starts the dashboard. To view the case study, open Portfolio.html in a browser.

## Optional components

- Live simulations require non-root Ubuntu WSL2, Python 3, Bubblewrap, prlimit and user namespaces. Run `npm.cmd run prepare:linux` once to populate the Linux runtime and npm cache. Preparation may require network access. Execution uses isolated copies of two hash-pinned fixtures.
- History uses local PostgreSQL 18. Run `npm.cmd run history:setup` before starting the dashboard. Keep the data directory and credentials outside the repository.
- PDF export needs Chrome and the installed viewer dependencies. Browser tests honor `CHROME_PATH`. Set `PDF_PYTHON` to a Python with pypdf for the PDF test.
- The VS Code launcher uses the Windows Python launcher and a separate profile. See the [editor guide](../../extension/README.md).
- Local explanation templates run without an AI model. Optional summaries require the installed Ollama model qwen2.5vl:latest. GitHub and OSV are separate opt-in features. The portfolio review does not require them.

## Private CLI trial

Use an empty trial directory. From the extracted root run the following in PowerShell. The tarball contains the CLI and its runtime dependencies. Use the checkout for the dashboard, editor launcher, tests and sandbox preparation.

    $archive = (Resolve-Path .\output\release\unhex-2.0.0-rc.1.tgz).Path
    $trial = Join-Path $env:TEMP ("ds-trial-" + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $trial
    npm.cmd install --prefix $trial --offline --ignore-scripts --no-fund --no-audit $archive
    Push-Location (Join-Path $trial 'node_modules\unhex')
    node dist/cli.js --version
    node dist/cli.js impact storefront lodash
    node dist/cli.js scan storefront
    Pop-Location

Expect 2.0.0-rc.1, one direct and two indirect paths, and is-number as the unused candidate. This trial does not claim to verify live simulation in the standalone installation.

## Integrity and rollback

Compare SHA-256 values against [the artifact manifest](SHA256SUMS.txt) from the project root. Use the original archive bytes for this check. Line-ending conversion or a rebuild can change hashes.

    Get-Content evidence/week24/SHA256SUMS.txt | ForEach-Object {
      $expected, $file = $_ -split '  ', 2
      if ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $expected) { throw $file }
    }

For a viewer recovery, copy [the retained demo](../week18/rollback.html) into a fresh staging directory, compare its hash with [the rollback manifest](../week18/SHA256SUMS.txt), and open it offline. Check ten graph nodes and six rows after choosing **Table** and **Direct**. The release test does this without modifying the live viewer. For the built sample route, `npm.cmd run demo:rollback` also backs up a differing build before restoration.

For CLI recovery, stop the new process and use the previous installation in its own directory. Keep the old package and database backup until verification. No database downgrade or CLI downgrade was performed in this rehearsal.
