# Week 21 verification

Run `npm.cmd run test:week21` after the project and viewer builds, with local PostgreSQL configured. The browser test uses Playwright and local Chrome. The offline PDF check needs Python with pypdf. Set `PDF_PYTHON` to that interpreter if needed. The test creates disposable project records in local PostgreSQL and cleans them up by unique project keys. No remote repository or advisory service is needed.

| Check | Result |
| --- | --- |
| [Storefront PDF](../../output/pdf/Unhex-lodash.pdf) and [source JSON](../../output/pdf/Unhex-lodash.json) | One page. One direct path, two indirect paths, one new loading failure and one existing test failure. All four before-and-after check rows matched. |
| Long-path fixture | Six numbered pages. All 42 synthetic paths survived extraction, including long unbroken filenames. The test verified the OSV link destination and partial coverage. |
| Reopened scan | One page. The saved revision and usage count matched. The PDF identified the missing experiment and measurements. |
| Measurement report | One page. The before, after and savings values matched all four metrics. |
| Standalone viewer | The offline print layout showed only the report and restored the viewer after printing. |
| History | Cancelling deletion preserved the selected record. Confirming removed exactly one of seven test scans. The six others and the unrelated project remained. |
| Retention | A five-scan limit removed the oldest excess run, survived reload and applied to the next save. Turning the limit off allowed a sixth scan. |
| Access controls | A missing session, an unsupported limit and changes outside the approved project scope were rejected. |

The large report uses synthetic paths and advisory data solely to test pagination and links. Run `npm.cmd run test:week21 -- --samples` to keep the four test pairs in `tmp/pdfs` for visual inspection.
