# Week 18 · Local demo

The [offline copy](rollback.html) and the [local preview](http://127.0.0.1:4317/demo) show the same reviewed examples. No hosting account, public deployment or database is needed to open the HTML file.

## Evidence

- Storefront has six direct packages and one unused candidate, is-number. Three selected indirect dependencies give the graph context. The package data comes from the storefront lockfile, [scan](../week13/storefront.json), [source paths](../impact.json) and removal experiments.
- The [measured patch](../week10.json) cut the gzip bundle from 26,607 bytes to 123 bytes. The dashboard displays the 26,484-byte difference as 25.9 KiB. These savings apply to replacing lodash, not to removing is-number.
- Both reports check just lodash against the saved Week 16 advisory GHSA-29mw-wpgm-hmr9. The storefront version 4.18.1 is outside its range. The synthetic cycle fixture includes version 4.17.20, which matches. This is not a complete vulnerability scan.
- The cycle fixture is synthetic. The existing graph algorithm identifies the two-package loop between cart-kit and price-kit.

## Reproduce

After building the CLI and viewer, run `npm.cmd run test:week18`. Playwright uses installed Chrome or the executable specified by CHROME_PATH. The test checks the local route against the standalone file, authenticated API isolation, desktop and mobile layout, keyboard navigation, graph and table selection, search, filters, themes, saved links, cycle highlights, measurements and offline operation. It rejects unexpected requests and page errors.

Run `npm.cmd run demo:rollback` to verify the [checksum](SHA256SUMS.txt) and restore the HTML file under viewer/dist. The command saves a differing current file first.
