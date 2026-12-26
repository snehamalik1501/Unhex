# Week 17 · Acceptance results

The local integration test saved two scans of a temporary npm project through the dashboard, reloaded the page, compared them, reopened both reports and checked the records through a second Prisma connection. A session without the approved root could not open the local report. The test checked the revision, timestamp and tool version, and rejected comparing a scan with itself.

The fixture adds one unused direct dependency, lodash 4.17.21. The [job summary](summary.md) and [JSON artifact](dependency-review.json) were generated locally from the two temporary commits by the same scanner entry point used in the workflow. The submitted install, postinstall, build and test scripts would write a marker. No marker or node_modules directory was created. The test ran without providing a GitHub token. The hosted GitHub Actions job and artifact upload remain unverified because this checkout has no Git remote.

### Local workflow rehearsal

The `test:workflow` command parsed the workflow YAML and ran the install, compile, fetch and comparison commands in Git Bash against a temporary local remote. The test used a shallow base checkout and a separate pull request ref. A deliberately mismatched SHA stopped the fetch step. The valid run found the added `is-number` package and its import despite `export-ignore` attributes. It generated the summary and JSON at the expected paths. The runner stayed on the trusted base, the submitted scanner replacement was ignored, and no lifecycle marker appeared. This rehearsal used a dummy token and local Git transport. It did not contact the GitHub Actions service.

### Public repository example

Two real scans of actions/cache were also saved to local history. Comparing [v3.3.2](https://github.com/actions/cache/tree/704facf57e6136b1bc63b828d79edcd491f0ee84) with [v4.2.3](https://github.com/actions/cache/tree/5a3ec84eff668545956fd18022155c47e93e2684) identified one addition, `@vercel/ncc` 0.38.3, one removal, `@zeit/ncc` 0.20.5, and three changed direct dependencies.

To regenerate the fixture evidence, run `npm.cmd run test:week17 -- --evidence` in the project root.
