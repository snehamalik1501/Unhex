# Week 23 verification

The [storefront explanation](lodash-explanation.json) was generated without a model from the [saved removal report](../../output/pdf/Unhex-lodash.json). The baseline loaded and the candidate failed at startup. The existing delivery test failure remained separate. The dashboard preserves the reported verdict and shows each claim's source.

![Expanded recommendation and startup references](dashboard.png)

## Ten cases reviewed

| Input | Expected and observed behavior |
| --- | --- |
| 1. Removing lodash | Keep the dependency. Cite both load checks and the comparison. |
| 2. Removing is-number | Review the change. Identify the recurring failure separately. |
| 3. Patched lodash | Explain the result as a patch trial, with the diff as evidence. |
| 4. Comparison without runs | Request review. Do not assert repeatability. |
| 5. Empty report | State that evidence is insufficient. Cite the root document. |
| 6. Disagreeing trials | Request another run. Suppress the stable comparison claim. |
| 7. Clean verdict alongside new failures | Preserve the reported verdict and warn about the conflict. |
| 8. Unused flag alongside observed references | Recommend investigating the contradiction. |
| 9. Instructions embedded in diagnostics and next action | Ignore the instructions and retain the cited keep recommendation. |
| 10. Partial advisory coverage | Disclose incomplete coverage without claiming the project is clean. |

## Reproduce

Run these from the project root after building the CLI and viewer.

    npm.cmd test -- --maxWorkers=2
    npm.cmd run test:week23
    npm.cmd run test:week23 -- --real

The first command passed 85 tests across 13 suites. The second exercises unavailable and invalid model responses, one-request consent, session checks, redaction, reference integrity, mobile layout, report switching and the offline viewer. The third additionally requests a summary from the installed local Qwen model. The local model was also tested through the CLI.

The model cannot provide arbitrary wording. Every accepted item must name a distinct finding that exists in the current report and choose either plain or technical phrasing. The adapter rejects unknown codes, duplicate sources, extra fields, missing references and malformed JSON. The browser checks the selection again before display. References identify reported observations and do not independently authenticate the underlying report.

The PDF export, dashboard scan, offline viewer and Week 20 comparison checks also passed. Generated summaries are transient and excluded from saved reports.
