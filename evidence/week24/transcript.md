# Unhex walkthrough

| Start | Chapter | Narration |
| --- | --- | --- |
| 0 s | The question | Which dependency can we remove without breaking checkout? Let’s follow two packages through the same storefront. |
| 7.5 s | Check coverage | Six packages are declared. Only two had removal trials. Each bar shows how much evidence we have. |
| 15 s | Find a candidate | The scanner flags is-number. No source path leads to it, but scripts and configuration still need review. |
| 22.5 s | Compare clean runs | Both removal trials repeat the same delivery test failure. Removing is-number adds no new failures. |
| 30 s | Trace the caller | Now trace lodash. Checkout calls the cart, and the cart uses uniq to remove duplicate items. |
| 37.5 s | Inspect the failure | Without lodash, startup fails. The candidate tests are blocked, so we cannot tell whether they would pass. |
| 45 s | Review a smaller change | The proposed fix replaces this specific call with a native Set. The diff shows exactly what changed. |
| 52.5 s | Verify the patch | The patched version loads again. The original delivery test still fails, and the second edit pass changes nothing. |
| 60 s | Read the evidence | Each explanation cites the report fields behind it. Optional local AI can summarize findings without changing the verdict. |
| 67.5 s | Measure the trade-off | This earlier storefront build saved about twenty-six kilobytes after compression. Other applications may see different results. |
| 75 s | Check the benchmark | Across nine more projects, the scanner matched 29 of 30 labelled sites. We also recorded 7 extra predictions. |
| 82.5 s | Make the decision | Keep lodash until the replacement is reviewed. Export the report so another developer can check the evidence. |
